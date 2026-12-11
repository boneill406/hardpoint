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
import type { EntityView, FrameTiming } from './EntityView';
import { TankSilhouette, type SilhouetteStyle } from './tank/TankSilhouette';

/** Placeholder proportions (u). The arm guns sit at the height shots fly (`FLIGHT_HEIGHT`, ~0.85). */
const BODY = {
  hipHeight: 1.25,
  hips: { width: 1.1, height: 0.35, depth: 0.7 },
  leg: { diameter: 0.28, spread: 0.45 },
  foot: { width: 0.4, height: 0.12, depth: 0.7 },
  torso: { width: 1.2, height: 0.75, depth: 0.95, above: 0.5 },
  arm: { width: 0.32, height: 0.55, depth: 0.7 },
  gunHeight: 0.85,
} as const;

/** Colour a gun glows: the HMG with heat, the missile pod while charging and firing a salvo. */
const GUN_GLOW = [1, 0.45, 0.1] as const;

/**
 * 0 … 1: how hot the gun is, or, for the missile pod, how big the salvo being
 * charged is. Taps (a volley of one) never glow (Brendan); a salvo keeps its
 * glow while it fires, then it goes out.
 */
function gunGlow(mount: WeaponMount, previous: number): number {
  for (const status of mount.weapon.describe()) {
    if (status.kind === 'heat') {
      return status.heat * 0.8;
    }
    if (status.kind === 'charge') {
      if (status.phase === 'charging') {
        return status.volley >= 2 ? status.volley / status.rounds.length : 0;
      }
      return status.phase === 'firing' ? previous : 0;
    }
  }
  return 0;
}

const COLOURS: Readonly<Record<Faction, Color3>> = {
  player: new Color3(0.36, 0.42, 0.33),
  insurgent: new Color3(0.5, 0.32, 0.24),
};

interface Gun {
  readonly node: TransformNode;
  readonly mount: WeaponMount;
  /** Its own copy of the body material, so it can glow on its own (heat, missile charge). */
  readonly material: StandardMaterial;
  /** Last frame's glow (the pod holds it through a salvo). */
  glow: number;
  readonly rest: number;
  readonly recoil: { readonly kick: number; readonly returnTime: number };
  age: number;
}

/**
 * Walker spike, step 1: a stand-in mech built from boxes, so the walker can be
 * played before its real model (step 2) and procedural legs (step 3). The root
 * follows the hips (the vehicle's heading); the torso turns with the sim's
 * turret heading, carrying both arm guns, whose tips are the sim's muzzles.
 * Legs are static columns for now. Read-only, like every view.
 */
export class WalkerView implements EntityView {
  private readonly root: TransformNode;
  private readonly torso: TransformNode;
  private readonly material: StandardMaterial;
  private readonly guns = new Map<string, Gun>();
  private readonly silhouette: TankSilhouette | undefined;
  private flashAge = Number.POSITIVE_INFINITY;

  constructor(
    scene: Scene,
    name: string,
    private readonly vehicle: Vehicle,
    silhouette: SilhouetteStyle = 'off',
  ) {
    this.root = new TransformNode(name, scene);
    this.material = new StandardMaterial(`${name}-mat`, scene);
    this.material.diffuseColor = COLOURS[vehicle.faction];
    this.material.specularColor = new Color3(0.15, 0.15, 0.15);

    this.buildLegs(scene, name);
    this.torso = new TransformNode(`${name}-torso`, scene);
    this.torso.parent = this.root;
    this.torso.position.z = vehicle.def.turret.pivotForward;
    this.buildTorso(scene, name);

    this.silhouette =
      silhouette === 'off'
        ? undefined
        : new TankSilhouette(scene, this.root, silhouette, vehicle.faction);
  }

  hitFlash(): void {
    this.flashAge = 0;
  }

  recoil(hardpoint: string): void {
    const gun = this.guns.get(hardpoint);
    if (gun !== undefined) {
      gun.age = 0;
    }
  }

  setSilhouetteVisible(visible: boolean, inSmoke = false): void {
    this.silhouette?.setVisible(visible, inSmoke);
  }

  update(transform: Transform, frame: FrameTiming): void {
    this.root.position = toBabylonPosition(transform.position);
    this.root.rotation.y = toBabylonRotationY(transform.heading);
    const { turret } = this.vehicle;
    const aim = lerpAngle(turret.previousHeading, turret.heading, frame.alpha);
    this.torso.rotation.y = toBabylonRotationY(wrapAngle(aim - transform.heading));
    for (const gun of this.guns.values()) {
      gun.age += frame.seconds;
      gun.node.position.z =
        gun.rest + recoilOffset(gun.age, gun.recoil.kick, gun.recoil.returnTime);
    }
    this.flashAge += frame.seconds;
    const flash = HIT_FLASH.strength * hitFlash(this.flashAge, HIT_FLASH.duration);
    this.material.emissiveColor.set(flash, flash, flash);
    for (const gun of this.guns.values()) {
      const glow = gunGlow(gun.mount, gun.glow);
      gun.glow = glow;
      const [r, g, b] = GUN_GLOW;
      gun.material.emissiveColor.set(flash + glow * r, flash + glow * g, flash + glow * b);
    }
  }

  dispose(): void {
    this.silhouette?.dispose();
    // Disposes every part's material too, the guns' own copies included.
    this.root.dispose(false, true);
  }

  private buildLegs(scene: Scene, name: string): void {
    for (const side of [-1, 1]) {
      const x = side * BODY.leg.spread;
      const leg = MeshBuilder.CreateCylinder(
        `${name}-leg-${side}`,
        { height: BODY.hipHeight, diameter: BODY.leg.diameter, tessellation: 8 },
        scene,
      );
      this.part(leg, x, BODY.hipHeight / 2, 0);
      const foot = MeshBuilder.CreateBox(`${name}-foot-${side}`, BODY.foot, scene);
      this.part(foot, x, BODY.foot.height / 2, 0.1);
    }
    const hips = MeshBuilder.CreateBox(`${name}-hips`, BODY.hips, scene);
    this.part(hips, 0, BODY.hipHeight, 0);
  }

  private buildTorso(scene: Scene, name: string): void {
    const torso = MeshBuilder.CreateBox(`${name}-chest`, BODY.torso, scene);
    this.part(torso, 0, BODY.hipHeight + BODY.torso.above, 0, this.torso);
    for (const mount of this.vehicle.mounts) {
      const { hardpoint } = mount;
      const { barrel } = mount.weapon.def;
      const arm = MeshBuilder.CreateBox(`${name}-arm-${hardpoint.id}`, BODY.arm, scene);
      this.part(
        arm,
        hardpoint.at.right,
        BODY.gunHeight,
        hardpoint.at.forward - BODY.arm.depth / 2,
        this.torso,
      );

      // The gun node's origin is the muzzle tip; the barrel extends back from it to the arm.
      const gun = new TransformNode(`${name}-gun-${hardpoint.id}`, scene);
      gun.parent = this.torso;
      gun.position.set(hardpoint.at.right, BODY.gunHeight, hardpoint.at.forward + barrel.length);
      const tube = MeshBuilder.CreateCylinder(
        `${name}-barrel-${hardpoint.id}`,
        { height: barrel.length, diameter: barrel.radius * 2, tessellation: 10 },
        scene,
      );
      tube.rotation.x = Math.PI / 2;
      this.part(tube, 0, 0, -barrel.length / 2, gun);
      const material = this.material.clone(`${name}-gun-${hardpoint.id}-mat`);
      tube.material = material;
      this.guns.set(hardpoint.id, {
        node: gun,
        mount,
        material,
        glow: 0,
        rest: gun.position.z,
        recoil: gunRecoil(mount.weapon.def),
        age: Number.POSITIVE_INFINITY,
      });
    }
  }

  private part(
    mesh: Mesh,
    x: number,
    y: number,
    z: number,
    parent: TransformNode = this.root,
  ): void {
    mesh.parent = parent;
    mesh.position.set(x, y, z);
    mesh.material = this.material;
    mesh.isPickable = false;
    mesh.renderingGroupId = RENDER_GROUP.tanks;
    castShadow(mesh);
  }
}
