import { Color3, MeshBuilder, StandardMaterial, TransformNode } from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import { lerpAngle, wrapAngle } from '../../sim/core/angles';
import type { Transform } from '../../sim/core/Transform';
import type { Faction } from '../../sim/vehicles/Faction';
import type { Vehicle } from '../../sim/vehicles/Vehicle';
import type { WeaponMount } from '../../sim/combat/WeaponMount';
import { toBabylonPosition, toBabylonRotationY } from '../coords';
import { RENDER_GROUP } from '../renderGroups';
import { castShadow } from '../shadows';
import { gunRecoil, HIT_FLASH } from '../vfx/effects';
import { hitFlash, recoilOffset } from '../vfx/firingMotion';
import { fadeModel } from '../fog/fadeModel';
import type { EntityView, FrameTiming } from './EntityView';
import { SENTRY_GUN_HEIGHT } from './muzzlePose';
import { LEG_LENGTH, SENTRY_LEGS, sentryPose } from './sentryMotion';
import { SentryController } from '../../sim/vehicles/controllers/SentryController';
import { SentryLamp } from './SentryLamp';
import { BarrelHeat } from './tank/guns/BarrelHeat';

/**
 * Proportions (u; Brendan: smaller than a tank, on 3–4 legs, a small
 * swiveling turret with one barrel). The barrel sits at the height MG
 * tracers fly (`FLIGHT_HEIGHT.tracer`, 0.82), so shots leave its tip.
 */
const BODY = {
  /** Three legs (`SENTRY_LEGS` sets their hinge, length and fold). */
  legs: 3,
  legDiameter: 0.07,
  foot: { diameter: 0.16, height: SENTRY_LEGS.footHeight },
  hub: { diameter: 0.42, height: 0.2, y: 0.52 },
  turret: { width: 0.36, height: 0.22, depth: 0.42, y: 0.74 },
  gunHeight: SENTRY_GUN_HEIGHT,
  lamp: { diameter: 0.07, y: 0.87, back: -0.12 },
} as const;

const COLORS: Readonly<Record<Faction, { readonly armor: Color3; readonly steel: Color3 }>> = {
  player: { armor: Color3.FromHexString('#526345'), steel: Color3.FromHexString('#3c4642') },
  insurgent: { armor: Color3.FromHexString('#8a6a3e'), steel: Color3.FromHexString('#4a4640') },
};

/** The status lamp: green while it's watching, red while it has a target (Brendan). */
const LAMP_COLORS = {
  watching: new Color3(0.35, 1, 0.45),
  locked: new Color3(1, 0.18, 0.12),
} as const;
/** How bright the lamp is between blinks, so it never vanishes. */
const LAMP_OFF = 0.12;

/**
 * A deployed sentry (walker spike): a tripod with a hub on top, and a turret
 * that swivels with the sim's turret heading, carrying the machine gun, whose
 * tip is the sim's muzzle. It lands folded and unfolds in step with the sim's
 * setup time (`sentryPose`), then recoils and glows
 * with heat like a tank's gun. Its lamp is green, red while it has a target,
 * and blinks faster and faster over its last seconds before it shuts down. Read-only, like every view; no silhouette
 * (only your own tank and visible enemies get one).
 */
export class SentryView implements EntityView {
  private readonly root: TransformNode;
  /** Everything above the legs' hinges: rides up and down as the legs unfold. */
  private readonly body: TransformNode;
  private readonly legs: TransformNode[] = [];
  private readonly turretLift: TransformNode;
  private readonly turret: TransformNode;
  private readonly gun: TransformNode;
  private readonly armor: StandardMaterial;
  private readonly steel: StandardMaterial;
  private readonly barrel: StandardMaterial;
  private readonly barrelHeat: BarrelHeat;
  private readonly lamp: StandardMaterial;
  private readonly mount: WeaponMount | undefined;
  private readonly gunRest: number;
  private readonly recoilShape: { readonly kick: number; readonly returnTime: number };
  private recoilAge = Number.POSITIVE_INFINITY;
  private flashAge = Number.POSITIVE_INFINITY;
  private readonly blinker = new SentryLamp();

  constructor(
    scene: Scene,
    name: string,
    private readonly vehicle: Vehicle,
  ) {
    const colors = COLORS[vehicle.faction];
    this.root = new TransformNode(name, scene);
    this.armor = material(scene, `${name}-armor`, colors.armor);
    this.steel = material(scene, `${name}-steel`, colors.steel);
    this.barrel = material(scene, `${name}-barrel`, colors.steel);
    this.lamp = material(scene, `${name}-lamp`, Color3.Black());
    this.lamp.disableLighting = true;

    this.body = new TransformNode(`${name}-body`, scene);
    this.body.parent = this.root;
    this.buildStand(scene, name);
    this.turretLift = new TransformNode(`${name}-turret-lift`, scene);
    this.turretLift.parent = this.body;
    this.turret = new TransformNode(`${name}-turret`, scene);
    this.turret.parent = this.turretLift;
    this.turret.position.z = vehicle.def.turret.pivotForward;
    this.mount = vehicle.mounts[0];
    const forward = this.mount?.hardpoint.at.forward ?? 0;
    const barrelLength = this.mount?.weapon.def.barrel.length ?? 0.4;
    const barrelRadius = this.mount?.weapon.def.barrel.radius ?? 0.05;
    this.gun = new TransformNode(`${name}-gun`, scene);
    this.gun.parent = this.turret;
    this.gunRest = forward + barrelLength;
    this.gun.position.set(0, BODY.gunHeight, this.gunRest);
    this.recoilShape =
      this.mount === undefined ? { kick: 0, returnTime: 1 } : gunRecoil(this.mount.weapon.def);
    this.buildTurret(scene, name, barrelLength, barrelRadius);
    this.barrelHeat = new BarrelHeat(scene);
    this.barrelHeat.paint(this.gun, [this.barrel]);
    this.pose(0);
  }

  hitFlash(): void {
    this.flashAge = 0;
  }

  recoil(): void {
    this.recoilAge = 0;
  }

  update(transform: Transform, frame: FrameTiming): void {
    this.recoilAge += frame.seconds;
    this.flashAge += frame.seconds;
    this.root.position = toBabylonPosition(transform.position);
    this.root.rotation.y = toBabylonRotationY(transform.heading);
    const lampOn = this.pose(this.setupProgress(frame.alpha));
    const { turret } = this.vehicle;
    const aim = lerpAngle(turret.previousHeading, turret.heading, frame.alpha);
    this.turret.rotation.y = toBabylonRotationY(wrapAngle(aim - transform.heading));
    this.gun.position.z =
      this.gunRest +
      recoilOffset(this.recoilAge, this.recoilShape.kick, this.recoilShape.returnTime);

    const flash = HIT_FLASH.strength * hitFlash(this.flashAge, HIT_FLASH.duration);
    this.armor.emissiveColor.set(flash, flash, flash);
    this.steel.emissiveColor.set(flash, flash, flash);
    this.barrelHeat.set(this.heat());
    this.barrel.emissiveColor.set(flash, flash, flash);
    // The controller aims only while it has an enemy in sight and range.
    const locked = this.vehicle.command.aimPoint !== undefined;
    const lit = this.blinker.update(this.vehicle.lifetime.fraction, frame.seconds);
    const color = locked ? LAMP_COLORS.locked : LAMP_COLORS.watching;
    // Knocked out by an EMP, the lamp goes dark, like a mine's (Brendan).
    const dark = !lampOn || this.vehicle.disabled.active;
    this.lamp.emissiveColor.copyFrom(dark ? Color3.Black() : color.scale(lit ? 1 : LAMP_OFF));
  }

  /** 0 … 1 through the sim's setup time, smoothed between ticks with `alpha`. */
  private setupProgress(alpha: number): number {
    const controller = this.vehicle.controller;
    if (!(controller instanceof SentryController) || controller.setupTicks === 0) {
      return 1;
    }
    const done = controller.setupDone;
    const between = done < controller.setupTicks ? alpha : 0;
    return Math.min(1, (done + between) / controller.setupTicks);
  }

  /** Places the body, legs and turret for this point of the unfold; true once the lamp is on. */
  private pose(progress: number): boolean {
    const pose = sentryPose(progress);
    this.body.position.y = pose.hingeHeight - SENTRY_LEGS.standHeight;
    for (const leg of this.legs) {
      // Negative pitch swings a down-pointing leg out along the hinge's facing.
      leg.rotation.x = -pose.legAngle;
    }
    this.turretLift.position.y = pose.turretOffset;
    return pose.lampOn;
  }

  setShown(amount: number): void {
    fadeModel(this.root, amount);
  }

  dispose(): void {
    this.root.dispose(false, true);
    this.barrelHeat.dispose();
  }

  private heat(): number {
    for (const status of this.mount?.weapon.describe() ?? []) {
      if (status.kind === 'heat') {
        return status.heat;
      }
    }
    return 0;
  }

  /**
   * The tripod: each leg hinges under the hub, one straight back and two
   * splayed forward; its strut hangs down from the hinge with a foot pad at the
   * end, and `pose` swings it.
   */
  private buildStand(scene: Scene, name: string): void {
    for (let index = 0; index < BODY.legs; index++) {
      const angle = Math.PI + (index * 2 * Math.PI) / BODY.legs;
      const hinge = new TransformNode(`${name}-hinge-${index}`, scene);
      hinge.parent = this.body;
      hinge.position.set(
        Math.sin(angle) * SENTRY_LEGS.hingeOut,
        SENTRY_LEGS.standHeight,
        Math.cos(angle) * SENTRY_LEGS.hingeOut,
      );
      hinge.rotation.y = angle;
      const strut = MeshBuilder.CreateCylinder(
        `${name}-leg-${index}`,
        { height: LEG_LENGTH, diameter: BODY.legDiameter, tessellation: 6 },
        scene,
      );
      this.part(strut, 0, -LEG_LENGTH / 2, 0, this.steel, hinge);
      const foot = MeshBuilder.CreateCylinder(
        `${name}-foot-${index}`,
        { height: BODY.foot.height, diameter: BODY.foot.diameter, tessellation: 8 },
        scene,
      );
      this.part(foot, 0, -LEG_LENGTH, 0, this.steel, hinge);
      this.legs.push(hinge);
    }
    const hub = MeshBuilder.CreateCylinder(
      `${name}-hub`,
      { height: BODY.hub.height, diameter: BODY.hub.diameter, tessellation: 12 },
      scene,
    );
    this.part(hub, 0, BODY.hub.y, 0, this.armor, this.body);
  }

  /** The turret block, the barrel (its tip is the gun node's origin, at the sim's muzzle) and the lamp. */
  private buildTurret(scene: Scene, name: string, length: number, radius: number): void {
    const { turret, lamp } = BODY;
    const block = MeshBuilder.CreateBox(`${name}-turret-block`, turret, scene);
    this.part(block, 0, turret.y, 0, this.armor, this.turret);
    const ring = MeshBuilder.CreateCylinder(
      `${name}-turret-ring`,
      { height: 0.06, diameter: turret.width * 0.9, tessellation: 12 },
      scene,
    );
    this.part(ring, 0, turret.y - turret.height / 2 - 0.02, 0, this.steel, this.turret);
    const tube = MeshBuilder.CreateCylinder(
      `${name}-barrel`,
      { height: length, diameter: radius * 2, tessellation: 10 },
      scene,
    );
    tube.rotation.x = Math.PI / 2;
    this.part(tube, 0, 0, -length / 2, this.barrel, this.gun);
    const light = MeshBuilder.CreateSphere(
      `${name}-lamp`,
      { diameter: lamp.diameter, segments: 6 },
      scene,
    );
    this.part(light, 0, lamp.y, lamp.back, this.lamp, this.turret);
  }

  private part(
    mesh: Mesh,
    x: number,
    y: number,
    z: number,
    look: StandardMaterial,
    parent: TransformNode = this.root,
  ): void {
    mesh.parent = parent;
    mesh.position.set(x, y, z);
    mesh.material = look;
    mesh.isPickable = false;
    mesh.renderingGroupId = RENDER_GROUP.tanks;
    castShadow(mesh);
  }
}

function material(scene: Scene, name: string, color: Color3): StandardMaterial {
  const result = new StandardMaterial(name, scene);
  result.diffuseColor = color;
  result.specularColor = new Color3(0.15, 0.15, 0.15);
  return result;
}
