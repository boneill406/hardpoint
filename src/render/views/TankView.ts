import type { Scene } from '@babylonjs/core';
import { lerpAngle, wrapAngle } from '../../sim/core/angles';
import { TICK_SECONDS } from '../../sim/core/time';
import type { Transform } from '../../sim/core/Transform';
import { Vec2 } from '../../sim/core/Vec2';
import type { Vehicle } from '../../sim/vehicles/Vehicle';
import { toBabylonPosition, toBabylonRotationY } from '../coords';
import type { EntityView, FrameTiming } from './EntityView';
import { PrimitiveTankModel } from './tank/PrimitiveTankModel';
import type { TankModel } from './tank/TankModel';
import { TankSilhouette, type SilhouetteStyle } from './tank/TankSilhouette';
import { HIT_FLASH, RECOIL } from '../vfx/effects';
import { hitFlash, recoilOffset } from '../vfx/firingMotion';
import type { TransformNode } from '@babylonjs/core';

interface GunRecoil {
  readonly node: TransformNode;
  readonly rest: number;
  readonly recoil: { readonly kick: number; readonly returnTime: number };
  age: number;
}
import {
  pitchTarget,
  stepPitchSpring,
  treadBlur,
  treadSpeeds,
  type SpringState,
} from './tank/tankMotion';

/**
 * A tank on screen (M2-6). Places the model at the interpolated transform, and
 * animates what the sim's motion implies but doesn't model: treads scrolling
 * at their true speeds and the hull pitching on its suspension. Reads the
 * vehicle, never writes it (CLAUDE.md rule 4).
 */
export class TankView implements EntityView {
  private readonly model: TankModel;
  /** How far (u) each track surface has travelled; drives the tread scroll. */
  private leftDistance = 0;
  private rightDistance = 0;
  private pitch: SpringState = { angle: 0, velocity: 0 };
  /** Per gun: its resting position along the barrel, its recoil, and seconds since it last fired. */
  private readonly guns = new Map<string, GunRecoil>();
  private flashAge = Number.POSITIVE_INFINITY;
  private readonly silhouette: TankSilhouette | undefined;

  constructor(
    scene: Scene,
    name: string,
    private readonly vehicle: Vehicle,
    silhouette: SilhouetteStyle = 'off',
  ) {
    this.model = new PrimitiveTankModel(scene, name, vehicle.def, vehicle.faction);
    this.silhouette =
      silhouette === 'off'
        ? undefined
        : new TankSilhouette(scene, this.model.root, silhouette, vehicle.faction);
    for (const mount of vehicle.mounts) {
      const node = this.model.guns[mount.hardpoint.id];
      if (node !== undefined) {
        this.guns.set(mount.hardpoint.id, {
          node,
          rest: node.position.z,
          recoil: RECOIL[mount.weapon.def.barrel.look],
          age: Number.POSITIVE_INFINITY,
        });
      }
    }
  }

  /** This tank just took damage (`Hit`, M6-1b): glow white-hot for a moment. */
  hitFlash(): void {
    this.flashAge = 0;
  }

  /** The gun on `hardpoint` just fired (`ShotFired`, M6-2a): kick it back. */
  recoil(hardpoint: string): void {
    const gun = this.guns.get(hardpoint);
    if (gun !== undefined) {
      gun.age = 0;
    }
  }

  update(transform: Transform, frame: FrameTiming): void {
    this.model.root.position = toBabylonPosition(transform.position);
    this.model.root.rotation.y = toBabylonRotationY(transform.heading);
    this.aimTurret(transform.heading, frame.alpha);
    this.animateTreads(frame.seconds);
    this.animatePitch(frame.seconds);
    this.animateRecoil(frame.seconds);
    this.animateFlash(frame.seconds);
    this.showHeat();
  }

  /** Barrels glow with their weapon's heat (the MG, M6-4); weapons without heat stay cold. */
  private showHeat(): void {
    for (const mount of this.vehicle.mounts) {
      const heat = mount.weapon.describe().find((status) => status.kind === 'heat');
      this.model.setGunHeat(mount.hardpoint.id, heat?.kind === 'heat' ? heat.heat : 0);
    }
  }

  /** Half the distance between the track centrelines (u): where tread marks are laid (M6-4). */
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

  /** Each gun slides back along its barrel after a shot and eases home (render-only; barrels stay rigid in the sim). */
  private animateRecoil(frameSeconds: number): void {
    for (const gun of this.guns.values()) {
      gun.age += frameSeconds;
      gun.node.position.z =
        gun.rest + recoilOffset(gun.age, gun.recoil.kick, gun.recoil.returnTime);
    }
  }

  /** Show this tank through cover this frame (M6-7b): the player always, enemies in the player's sight. */
  setSilhouetteVisible(visible: boolean): void {
    this.silhouette?.setVisible(visible);
  }

  dispose(): void {
    this.silhouette?.dispose();
    this.model.dispose();
  }

  /**
   * The sim's turret heading is in world terms (stabilised); the model's turret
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
    this.leftDistance += speeds.left * frameSeconds;
    this.rightDistance += speeds.right * frameSeconds;

    const { leftTread, rightTread, treadPeriod } = this.model;
    leftTread.scrollTo(this.leftDistance);
    rightTread.scrollTo(this.rightDistance);
    leftTread.setBlur(treadBlur(speeds.left, frameSeconds, treadPeriod));
    rightTread.setBlur(treadBlur(speeds.right, frameSeconds, treadPeriod));
  }

  /** Acceleration over the last tick (stable, unlike per-frame differences) tips the hull. */
  private animatePitch(frameSeconds: number): void {
    const forward = Vec2.fromHeading(this.vehicle.transform.heading);
    const change = this.vehicle.linearVelocity.sub(this.vehicle.previousLinearVelocity);
    const acceleration = change.dot(forward) / TICK_SECONDS;
    this.pitch = stepPitchSpring(this.pitch, pitchTarget(acceleration), frameSeconds);
    this.model.hull.rotation.x = this.pitch.angle;
  }
}
