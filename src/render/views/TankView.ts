import type { Scene } from '@babylonjs/core';
import { lerpAngle, wrapAngle } from '../../sim/core/angles';
import { TICK_SECONDS } from '../../sim/core/time';
import type { Transform } from '../../sim/core/Transform';
import { Vec2 } from '../../sim/core/Vec2';
import type { Vehicle } from '../../sim/vehicles/Vehicle';
import type { VehicleDef } from '../../sim/vehicles/VehicleDef';
import { toBabylonPosition, toBabylonRotationY } from '../coords';
import { burnStrength } from '../vfx/tankFire';
import { BurnGlow } from './BurnGlow';
import { fadeModel } from '../fog/fadeModel';
import type { EntityView, FrameTiming } from './EntityView';
import { gunHeight, stepPitch, tiltedMuzzle, wantedPitch, type MuzzlePose } from './muzzlePose';
import { PrimitiveTankModel } from './tank/PrimitiveTankModel';
import type { TankModel } from './tank/TankModel';
import { TankSilhouette, type SilhouetteStyle } from './tank/TankSilhouette';
import { gunRecoil, HIT_FLASH, HULL_KICK, visualScaleOf } from '../vfx/effects';
import type { WeaponMount } from '../../sim/combat/WeaponMount';
import { hitFlash, recoilOffset } from '../vfx/firingMotion';

interface GunRecoil {
  readonly mount: WeaponMount;
  /** Height (u) of its axis when level. */
  readonly height: number;
  /** How far up it is tipped (rad): a lobbing gun, P35. */
  pitch: number;
  readonly recoil: { readonly kick: number; readonly returnTime: number };
  age: number;
}
import {
  pitchTarget,
  clusterAngle,
  stepPitchSpring,
  treadBlur,
  treadSpeeds,
  type SpringState,
} from './tank/tankMotion';

/** Front wheels: how fast they swing to a new angle (per s), and the speed (u/s) below which they hold. */
const STEERING = { rate: 12, minSpeed: 0.4 };

/**
 * A tank on screen (M2-6). Places the model at the interpolated transform, and
 * animates what the sim's motion implies but doesn't model: treads scrolling
 * at their true speeds and the hull pitching on its suspension. Reads the
 * vehicle, never writes it (CLAUDE.md rule 4).
 */
export class TankView implements EntityView {
  private readonly model: TankModel;
  /** How far (u) each track surface has traveled; drives the tread scroll. */
  private leftDistance = 0;
  private rightDistance = 0;
  /** How sharply it is turning, smoothed (rad per u): the front wheels' angle. */
  private curvature = 0;
  private pitch: SpringState = { angle: 0, velocity: 0 };
  /** Side-to-side rock (Babylon `rotation.z`); only a gun firing sideways sets it going. */
  private roll: SpringState = { angle: 0, velocity: 0 };
  /** Per gun: its resting position along the barrel, its recoil, and seconds since it last fired. */
  private readonly guns = new Map<string, GunRecoil>();
  private flashAge = Number.POSITIVE_INFINITY;
  private readonly burnGlow = new BurnGlow();
  private readonly silhouette: TankSilhouette | undefined;

  constructor(
    scene: Scene,
    name: string,
    private readonly vehicle: Vehicle,
    silhouette: SilhouetteStyle = 'off',
  ) {
    this.model = new PrimitiveTankModel(scene, name, fittedDef(vehicle), vehicle.faction);
    this.silhouette =
      silhouette === 'off'
        ? undefined
        : new TankSilhouette(scene, this.model.root, silhouette, vehicle.faction);
    for (const mount of vehicle.mounts) {
      if (this.model.guns[mount.hardpoint.id] !== undefined) {
        this.guns.set(mount.hardpoint.id, {
          mount,
          height: gunHeight(vehicle.def, mount.hardpoint, mount.weapon.def),
          pitch: wantedPitch(vehicle, mount),
          recoil: gunRecoil(mount.weapon.def),
          age: Number.POSITIVE_INFINITY,
        });
      }
    }
  }

  /** This tank just took damage (`Hit`, M6-1b): glow white-hot for a moment. */
  hitFlash(): void {
    this.flashAge = 0;
  }

  /**
   * The gun on `hardpoint` just fired (`ShotFired`, M6-2a): kick it back, and
   * rock the hull away from where it points (`HULL_KICK`; render-only, the
   * sim's tank doesn't move).
   */
  recoil(hardpoint: string): void {
    const gun = this.guns.get(hardpoint);
    if (gun === undefined) {
      return;
    }
    gun.age = 0;
    const { def } = gun.mount.weapon;
    const kick = HULL_KICK[def.barrel.look] * visualScaleOf(def) ** 2;
    if (kick === 0) {
      return;
    }
    // Where the gun points, relative to the hull: 0 = straight ahead, +π/2 = right.
    const relative = this.vehicle.mountFacing(gun.mount) - this.vehicle.transform.heading;
    // Firing ahead lifts the nose (negative rotation.x); firing right lifts the right side (positive rotation.z).
    this.pitch = { ...this.pitch, velocity: this.pitch.velocity - kick * Math.cos(relative) };
    this.roll = { ...this.roll, velocity: this.roll.velocity + kick * Math.sin(relative) };
  }

  update(transform: Transform, frame: FrameTiming): void {
    this.model.root.position = toBabylonPosition(transform.position);
    this.model.root.rotation.y = toBabylonRotationY(transform.heading);
    this.aimTurret(transform.heading, frame.alpha);
    this.animateTreads(frame.seconds);
    this.animatePitch(frame.seconds);
    this.animateGuns(frame.seconds);
    this.animateFlash(frame.seconds);
    this.model.setBurning(
      this.burnGlow.update(burnStrength(this.vehicle.burning.secondsLeft), frame.seconds),
    );
    this.showHeat();
    this.animateSpin(frame.alpha);
  }

  /** Barrels turn with the sim's (the chain gun, P32, P51): one to the top per shot. */
  private animateSpin(alpha: number): void {
    for (const [hardpoint, gun] of this.guns) {
      const status = gun.mount.weapon.describe().find((entry) => entry.kind === 'spin');
      if (status?.kind === 'spin') {
        this.model.spinGun(hardpoint, clusterAngle(status, alpha), status.spin);
      }
    }
  }

  /** Barrels glow with their weapon's heat (the MG, M6-4); weapons without heat stay cold. */
  private showHeat(): void {
    for (const mount of this.vehicle.mounts) {
      const heat = mount.weapon.describe().find((status) => status.kind === 'heat');
      this.model.setGunHeat(mount.hardpoint.id, heat?.kind === 'heat' ? heat.heat : 0);
    }
  }

  /** Half the distance between the track centerlines (u): where tread marks are laid (M6-4). */
  get trackOffset(): number {
    return this.model.halfTrackSpacing;
  }

  private animateFlash(frameSeconds: number): void {
    if (this.flashAge > HIT_FLASH.duration) {
      return;
    }
    this.flashAge += frameSeconds;
    this.model.setFlash(HIT_FLASH.strength * hitFlash(this.flashAge, HIT_FLASH.duration));
  }

  /**
   * Each gun slides back along its barrel after a shot and eases home, and a
   * lobbing one tips up to its arc (render-only; barrels stay rigid and level
   * in the sim).
   */
  private animateGuns(frameSeconds: number): void {
    for (const [hardpoint, gun] of this.guns) {
      gun.age += frameSeconds;
      gun.pitch = stepPitch(gun.pitch, wantedPitch(this.vehicle, gun.mount), frameSeconds);
      const recoil = recoilOffset(gun.age, gun.recoil.kick, gun.recoil.returnTime);
      this.model.poseGun(hardpoint, recoil, gun.pitch);
    }
  }

  muzzlePose(hardpoint: string): MuzzlePose | undefined {
    const gun = this.guns.get(hardpoint);
    return gun && tiltedMuzzle(gun.height, gun.mount.weapon.def.barrel.length, gun.pitch);
  }

  /** Show this tank through cover this frame (M6-7b): the player always, enemies in the player's sight. */
  setSilhouetteVisible(visible: boolean, inSmoke = 0): void {
    this.silhouette?.setVisible(visible, inSmoke);
  }

  setShown(amount: number): void {
    fadeModel(this.model.root, amount);
  }

  dispose(): void {
    this.silhouette?.dispose();
    this.model.dispose();
  }

  /**
   * The sim's turret heading is in world terms (stabilized); the model's turret
   * sits on the hull, so it gets the difference from the drawn hull heading.
   */
  private aimTurret(hullHeading: number, alpha: number): void {
    const { turret } = this.vehicle;
    const world = lerpAngle(turret.previousHeading, turret.heading, alpha);
    this.model.turret.rotation.y = toBabylonRotationY(wrapAngle(world - hullHeading));
  }

  /** Speeds come from the sim's motion after physics: a pinned or shoved tank's tracks don't turn. */
  private animateTreads(frameSeconds: number): void {
    const forward = Vec2.fromHeading(this.vehicle.transform.heading);
    const speeds = treadSpeeds(
      this.vehicle.linearVelocity.dot(forward),
      this.vehicle.angularVelocity,
      this.model.halfTrackSpacing,
    );
    this.animateSteering(this.vehicle.linearVelocity.dot(forward), frameSeconds);
    this.leftDistance += speeds.left * frameSeconds;
    this.rightDistance += speeds.right * frameSeconds;

    const { leftTread, rightTread, treadPeriod } = this.model;
    leftTread.scrollTo(this.leftDistance);
    rightTread.scrollTo(this.rightDistance);
    leftTread.setBlur(treadBlur(speeds.left, frameSeconds, treadPeriod));
    rightTread.setBlur(treadBlur(speeds.right, frameSeconds, treadPeriod));
  }

  /** Front wheels follow the curve it is really driving; near a standstill they stay as they were. */
  private animateSteering(forwardSpeed: number, frameSeconds: number): void {
    if (Math.abs(forwardSpeed) > STEERING.minSpeed) {
      const curvature = this.vehicle.angularVelocity / forwardSpeed;
      const blend = 1 - Math.exp(-STEERING.rate * frameSeconds);
      this.curvature += (curvature - this.curvature) * blend;
    }
    this.model.steer(this.curvature);
  }

  /** Acceleration over the last tick (stable, unlike per-frame differences) tips the hull. */
  private animatePitch(frameSeconds: number): void {
    const forward = Vec2.fromHeading(this.vehicle.transform.heading);
    const change = this.vehicle.linearVelocity.sub(this.vehicle.previousLinearVelocity);
    const acceleration = change.dot(forward) / TICK_SECONDS;
    this.pitch = stepPitchSpring(this.pitch, pitchTarget(acceleration), frameSeconds);
    this.model.hull.rotation.x = this.pitch.angle;
    this.roll = stepPitchSpring(this.roll, 0, frameSeconds);
    this.model.hull.rotation.z = this.roll.angle;
  }
}

/** The vehicle's def with the guns it carries now, which the weapon picker may have changed. */
function fittedDef(vehicle: Vehicle): VehicleDef {
  const loadout = vehicle.mounts.map((mount) => [mount.hardpoint.id, mount.weapon.def] as const);
  return { ...vehicle.def, loadout: Object.fromEntries(loadout) };
}
