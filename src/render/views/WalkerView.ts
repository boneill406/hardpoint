import type { Scene } from '@babylonjs/core';
import { lerpAngle, wrapAngle } from '../../sim/core/angles';
import { TICK_SECONDS } from '../../sim/core/time';
import type { Transform } from '../../sim/core/Transform';
import { Vec2 } from '../../sim/core/Vec2';
import type { WeaponMount } from '../../sim/combat/WeaponMount';
import type { Vehicle } from '../../sim/vehicles/Vehicle';
import { toBabylonPosition, toBabylonRotationY } from '../coords';
import { gunRecoil, HIT_FLASH } from '../vfx/effects';
import { hitFlash, recoilOffset } from '../vfx/firingMotion';
import { burnStrength } from '../vfx/tankFire';
import { BurnGlow } from './BurnGlow';
import { fadeModel } from '../fog/fadeModel';
import type { EntityView, FrameTiming } from './EntityView';
import { gunHeight, stepPitch, tiltedMuzzle, wantedPitch, type MuzzlePose } from './muzzlePose';
import type { FittedGun } from './tank/guns/FittedGun';
import { TankSilhouette, type SilhouetteStyle } from './tank/TankSilhouette';
import { clusterAngle, pitchTarget, stepPitchSpring, type SpringState } from './tank/tankMotion';
import type { Footfall } from './walker/LegGait';
import { WalkerModel } from './walker/WalkerModel';

/** A walker leans into its walk more than a tank pitches on its tracks. */
const LEAN = 2.2;

/**
 * 0 … 1: how hot the gun is, or, for the missile pod, how big the salvo being
 * charged is. Taps (a volley of one) never glow (Brendan); a salvo keeps its
 * glow while it fires, then it goes out.
 */
function gunGlow(mount: WeaponMount, previous: number): number {
  for (const status of mount.weapon.describe()) {
    if (status.kind === 'heat') {
      return status.heat;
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

interface Gun {
  readonly model: FittedGun;
  readonly mount: WeaponMount;
  /** Last frame's glow (the pod holds it through a salvo). */
  glow: number;
  /** Height (u) of its axis when level. */
  readonly height: number;
  /** How far up it is tipped (rad): a lobbing gun, P35. */
  pitch: number;
  readonly recoil: { readonly kick: number; readonly returnTime: number };
  age: number;
}

/**
 * A walker on screen (walker plan, steps 2 and 3). The pelvis follows the
 * sim's hips, the torso turns with the sim's turret heading carrying both arm
 * guns, and the legs keep up on their own (`LegRig`). Read-only, like every view.
 */
export class WalkerView implements EntityView {
  private readonly model: WalkerModel;
  private readonly guns = new Map<string, Gun>();
  private readonly silhouette: TankSilhouette | undefined;
  private lean: SpringState = { angle: 0, velocity: 0 };
  private flashAge = Number.POSITIVE_INFINITY;
  private readonly burnGlow = new BurnGlow();
  private footfalls: Footfall[] = [];
  private lastPosition = Vec2.ZERO;

  constructor(
    scene: Scene,
    name: string,
    private readonly vehicle: Vehicle,
    silhouette: SilhouetteStyle = 'off',
  ) {
    this.model = new WalkerModel(scene, name, vehicle.mounts, vehicle.faction, vehicle.def.livery);
    for (const mount of vehicle.mounts) {
      const model = this.model.guns.get(mount.hardpoint.id);
      if (model !== undefined) {
        this.guns.set(mount.hardpoint.id, {
          model,
          mount,
          glow: 0,
          height: gunHeight(vehicle.def, mount.hardpoint, mount.weapon.def),
          pitch: wantedPitch(vehicle, mount),
          recoil: gunRecoil(mount.weapon.def),
          age: Number.POSITIVE_INFINITY,
        });
      }
    }
    this.silhouette =
      silhouette === 'off'
        ? undefined
        : new TankSilhouette(scene, this.model.root, silhouette, vehicle.faction);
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

  muzzlePose(hardpoint: string): MuzzlePose | undefined {
    const gun = this.guns.get(hardpoint);
    return gun && tiltedMuzzle(gun.height, gun.mount.weapon.def.barrel.length, gun.pitch);
  }

  setSilhouetteVisible(visible: boolean, inSmoke = 0): void {
    this.silhouette?.setVisible(visible, inSmoke);
  }

  /** The feet that came down since this was last asked, for their dust and prints. */
  takeFootfalls(): readonly Footfall[] {
    const taken = this.footfalls;
    this.footfalls = [];
    return taken;
  }

  update(transform: Transform, frame: FrameTiming): void {
    const { vehicle, model } = this;
    const { position, heading } = transform;
    const { linearVelocity: velocity, angularVelocity } = vehicle;
    // Paused, or in a hit-stop: the sim keeps its velocity but the hips stand still, so the feet must too.
    const held = velocity.length() > 0 && position.distanceTo(this.lastPosition) === 0;
    this.lastPosition = position;
    const seconds = held ? 0 : frame.seconds;
    const hips = { position, heading, velocity, angularVelocity };
    this.footfalls.push(...model.legs.update(hips, seconds));
    model.pelvis.position = toBabylonPosition(position, model.legs.height);
    model.pelvis.rotation.y = toBabylonRotationY(heading);
    const { turret } = vehicle;
    const aim = lerpAngle(turret.previousHeading, turret.heading, frame.alpha);
    model.torso.rotation.y = toBabylonRotationY(wrapAngle(aim - heading));
    this.leanIntoWalk(heading, frame.seconds);
    this.animateGuns(frame);
    this.flashAge += frame.seconds;
    model.setGlow(
      HIT_FLASH.strength * hitFlash(this.flashAge, HIT_FLASH.duration),
      this.burnGlow.update(burnStrength(vehicle.burning.secondsLeft), frame.seconds),
    );
  }

  setShown(amount: number): void {
    fadeModel(this.model.root, amount);
  }

  dispose(): void {
    this.silhouette?.dispose();
    this.model.dispose();
  }

  /** The whole upper body tips back as it sets off and forward as it stops. */
  private leanIntoWalk(heading: number, seconds: number): void {
    const change = this.vehicle.linearVelocity.sub(this.vehicle.previousLinearVelocity);
    const acceleration = change.dot(Vec2.fromHeading(heading)) / TICK_SECONDS;
    this.lean = stepPitchSpring(this.lean, LEAN * pitchTarget(acceleration), seconds);
    this.model.pelvis.rotation.x = this.lean.angle;
  }

  private animateGuns({ seconds, alpha }: FrameTiming): void {
    for (const gun of this.guns.values()) {
      gun.age += seconds;
      const { kick, returnTime } = gun.recoil;
      gun.pitch = stepPitch(gun.pitch, wantedPitch(this.vehicle, gun.mount), seconds);
      const { previousSwing, swing } = gun.mount;
      const drawnSwing = previousSwing + (swing - previousSwing) * alpha;
      gun.model.place(recoilOffset(gun.age, kick, returnTime), gun.pitch, drawnSwing);
      gun.glow = gunGlow(gun.mount, gun.glow);
      gun.model.setHeat(gun.glow);
      const status = gun.mount.weapon.describe().find((entry) => entry.kind === 'spin');
      if (status?.kind === 'spin') {
        gun.model.spin(clusterAngle(status, alpha), status.spin);
      }
    }
  }
}
