import { Vector3 } from '@babylonjs/core';
import type { ParticleSystem } from '@babylonjs/core';
import { toBabylonPosition } from '../coords';
import type { Vec2 } from '../../sim/core/Vec2';

/** One place to emit at this frame (`Vfx.scatter`). */
export interface ScatterSpot {
  readonly position: Vec2;
  /** u above the floor. */
  readonly height: number;
  /** Particles start anywhere within this many u of `position`, on the floor plane (0: at it). */
  readonly radius: number;
  /** 0 … 1: the chance it emits this frame (a dying fire flickers out). */
  readonly chance: number;
}

/**
 * One particle system emitting at many places each frame (walker spike: every
 * droplet of a flame projector's stream, every napalm patch). Unlike the
 * pooled bursts, which move one emitter per burst, the places are queued and
 * each new particle takes the next one (`startPositionFunction`, as
 * `ShellTrails` does), so 50 droplets cost one system and one draw call.
 */
export class Scatter {
  private pending: Vector3[] = [];

  constructor(
    private readonly system: ParticleSystem,
    /** Particles per spot per frame. */
    private readonly count: number,
  ) {
    system.startPositionFunction = (_world, position): void => {
      const next = this.pending.shift();
      if (next !== undefined) {
        position.copyFrom(next);
      }
    };
  }

  /** This frame's places; replaces whatever last frame queued but didn't emit. */
  emit(spots: readonly ScatterSpot[]): void {
    this.pending = [];
    for (const spot of spots) {
      if (Math.random() >= spot.chance) {
        continue;
      }
      for (let i = 0; i < this.count; i++) {
        this.pending.push(this.placeIn(spot));
      }
    }
    this.system.manualEmitCount = this.pending.length;
  }

  clear(): void {
    this.pending = [];
    this.system.reset();
  }

  dispose(): void {
    this.system.dispose(false);
  }

  /** A random point of the spot's disc (uniform over its area). */
  private placeIn(spot: ScatterSpot): Vector3 {
    const at = toBabylonPosition(spot.position, spot.height);
    if (spot.radius <= 0) {
      return at;
    }
    const distance = spot.radius * Math.sqrt(Math.random());
    const angle = Math.random() * Math.PI * 2;
    return at.add(new Vector3(Math.cos(angle) * distance, 0, Math.sin(angle) * distance));
  }
}
