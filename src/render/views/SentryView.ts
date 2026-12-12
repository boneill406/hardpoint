import {
  Color3,
  MeshBuilder,
  Quaternion,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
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
import type { EntityView, FrameTiming } from './EntityView';
import { deployScale } from './sentryMotion';
import { SentryLamp } from './SentryLamp';
import { heatGlow } from './tank/tankMotion';

/**
 * Proportions (u; Brendan: smaller than a tank, on 3–4 legs, a small
 * swiveling turret with one barrel). The barrel sits at the height MG
 * tracers fly (`FLIGHT_HEIGHT.tracer`, 0.82), so shots leave its tip.
 */
const BODY = {
  /** Three legs, splayed out from under the hub to feet this far from the center. */
  legs: 3,
  legDiameter: 0.07,
  hubAttach: { radius: 0.12, height: 0.5 },
  footRadius: 0.48,
  foot: { diameter: 0.16, height: 0.05 },
  hub: { diameter: 0.42, height: 0.2, y: 0.52 },
  turret: { width: 0.36, height: 0.22, depth: 0.42, y: 0.74 },
  gunHeight: 0.82,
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
 * tip is the sim's muzzle. It unfolds as it's set down, recoils and glows
 * with heat like a tank's gun. Its lamp is green, red while it has a target,
 * and blinks faster and faster over its last seconds before it shuts down. Read-only, like every view; no silhouette
 * (only your own tank and visible enemies get one).
 */
export class SentryView implements EntityView {
  private readonly root: TransformNode;
  private readonly turret: TransformNode;
  private readonly gun: TransformNode;
  private readonly armor: StandardMaterial;
  private readonly steel: StandardMaterial;
  private readonly barrel: StandardMaterial;
  private readonly lamp: StandardMaterial;
  private readonly mount: WeaponMount | undefined;
  private readonly gunRest: number;
  private readonly recoilShape: { readonly kick: number; readonly returnTime: number };
  private recoilAge = Number.POSITIVE_INFINITY;
  private flashAge = Number.POSITIVE_INFINITY;
  private age = 0;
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

    this.buildStand(scene, name);
    this.turret = new TransformNode(`${name}-turret`, scene);
    this.turret.parent = this.root;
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
    this.root.scaling.setAll(deployScale(0));
  }

  hitFlash(): void {
    this.flashAge = 0;
  }

  recoil(): void {
    this.recoilAge = 0;
  }

  update(transform: Transform, frame: FrameTiming): void {
    this.age += frame.seconds;
    this.recoilAge += frame.seconds;
    this.flashAge += frame.seconds;
    this.root.position = toBabylonPosition(transform.position);
    this.root.rotation.y = toBabylonRotationY(transform.heading);
    this.root.scaling.setAll(deployScale(this.age));
    const { turret } = this.vehicle;
    const aim = lerpAngle(turret.previousHeading, turret.heading, frame.alpha);
    this.turret.rotation.y = toBabylonRotationY(wrapAngle(aim - transform.heading));
    this.gun.position.z =
      this.gunRest +
      recoilOffset(this.recoilAge, this.recoilShape.kick, this.recoilShape.returnTime);

    const flash = HIT_FLASH.strength * hitFlash(this.flashAge, HIT_FLASH.duration);
    this.armor.emissiveColor.set(flash, flash, flash);
    this.steel.emissiveColor.set(flash, flash, flash);
    const [r, g, b] = heatGlow(this.heat());
    this.barrel.emissiveColor.set(flash + r, flash + g, flash + b);
    // The controller aims only while it has an enemy in sight and range.
    const locked = this.vehicle.command.aimPoint !== undefined;
    const lit = this.blinker.update(this.vehicle.lifetime.fraction, frame.seconds);
    const color = locked ? LAMP_COLORS.locked : LAMP_COLORS.watching;
    this.lamp.emissiveColor.copyFrom(color.scale(lit ? 1 : LAMP_OFF));
  }

  dispose(): void {
    this.root.dispose(false, true);
  }

  private heat(): number {
    for (const status of this.mount?.weapon.describe() ?? []) {
      if (status.kind === 'heat') {
        return status.heat;
      }
    }
    return 0;
  }

  /** The tripod: legs from under the hub out to foot pads on the floor, and the hub. */
  private buildStand(scene: Scene, name: string): void {
    const { hubAttach, footRadius } = BODY;
    for (let leg = 0; leg < BODY.legs; leg++) {
      // One leg straight back, two splayed forward.
      const angle = Math.PI + (leg * 2 * Math.PI) / BODY.legs;
      const out = new Vector3(Math.sin(angle), 0, Math.cos(angle));
      const top = out.scale(hubAttach.radius).add(new Vector3(0, hubAttach.height, 0));
      const bottom = out.scale(footRadius).add(new Vector3(0, BODY.foot.height, 0));
      const span = top.subtract(bottom);
      const strut = MeshBuilder.CreateCylinder(
        `${name}-leg-${leg}`,
        { height: span.length(), diameter: BODY.legDiameter, tessellation: 6 },
        scene,
      );
      const midpoint = bottom.add(span.scale(0.5));
      this.part(strut, midpoint.x, midpoint.y, midpoint.z, this.steel);
      strut.rotationQuaternion = new Quaternion();
      Quaternion.FromUnitVectorsToRef(Vector3.Up(), span.normalize(), strut.rotationQuaternion);
      const foot = MeshBuilder.CreateCylinder(
        `${name}-foot-${leg}`,
        { height: BODY.foot.height, diameter: BODY.foot.diameter, tessellation: 8 },
        scene,
      );
      this.part(foot, bottom.x, BODY.foot.height / 2, bottom.z, this.steel);
    }
    const hub = MeshBuilder.CreateCylinder(
      `${name}-hub`,
      { height: BODY.hub.height, diameter: BODY.hub.diameter, tessellation: 12 },
      scene,
    );
    this.part(hub, 0, BODY.hub.y, 0, this.armor);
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
