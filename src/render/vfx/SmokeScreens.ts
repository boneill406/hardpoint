import type { EntityId } from '../../sim/core/Entity';
import type { Vec2 } from '../../sim/core/Vec2';
import type { ScatterSpot } from './Scatter';
import { SMOKE_CANISTER } from './SmokeCanisters';

/**
 * How a smoke screen is emitted (walker spike). The puffs are the
 * `smokeScreen` particle effect, the same kind of smoke as shell trails and
 * wreck columns (Brendan: match the smoke used elsewhere). Sizes in u, times in s.
 */
export const SMOKE_SCREEN = {
  /** Nothing until the canister bursts overhead (`SMOKE_CANISTER.seconds`). */
  delay: SMOKE_CANISTER.seconds,
  /** Puffs a second at full strength (Brendan: too thin at 70, then still see-through at 120). */
  rate: 150,
  /** Seconds for the emitting area to spread from the middle to the full radius (Brendan: too slow; was 0.8). */
  spreadSeconds: 0.35,
  /** × the radius: puffs start within this (their size carries them to the edge). */
  reach: 0.8,
  /** Heights puffs start at (u). */
  heights: [0.3, 1.3],
  /**
   * Emission stops once the sim has thinned it below this, and the puffs
   * already out fade together. (Tapering the rate instead left sparse new
   * puffs popping in and fading: see-through splotches, Brendan.)
   */
  stopBelow: 0.6,
} as const;

/** A smoke screen this frame (walker spike). */
export interface DrawnSmoke {
  readonly id: EntityId;
  readonly position: Vec2;
  /** u: its full radius. */
  readonly radius: number;
  /** 1 thick … 0 gone (the sim's thinning). */
  readonly strength: number;
}

/**
 * Where each smoke screen puts out puffs this frame (walker spike): spread
 * evenly over its disc, which grows from the middle as it forms, and fewer as
 * the sim thins it. Continuous emission keeps the cloud billowing; puffs alive
 * when it ends fade out on their own. Render-only state: each screen's age.
 * Cosmetic randomness (T-150).
 */
export class SmokeScreens {
  private readonly ages = new Map<EntityId, number>();
  private readonly carry = new Map<EntityId, number>();

  /** This frame's puff spots for every screen. */
  spots(drawn: readonly DrawnSmoke[], frameSeconds: number): ScatterSpot[] {
    for (const id of [...this.ages.keys()]) {
      if (!drawn.some((smoke) => smoke.id === id)) {
        this.ages.delete(id);
        this.carry.delete(id);
      }
    }
    const spots: ScatterSpot[] = [];
    for (const smoke of drawn) {
      const total = (this.ages.get(smoke.id) ?? 0) + frameSeconds;
      this.ages.set(smoke.id, total);
      const age = total - SMOKE_SCREEN.delay;
      if (age <= 0) {
        continue;
      }
      const rate = smoke.strength >= SMOKE_SCREEN.stopBelow ? SMOKE_SCREEN.rate : 0;
      const wanted = rate * frameSeconds + (this.carry.get(smoke.id) ?? 0);
      const count = Math.floor(wanted);
      this.carry.set(smoke.id, wanted - count);
      const grown = Math.min(1, age / SMOKE_SCREEN.spreadSeconds);
      const reach = smoke.radius * SMOKE_SCREEN.reach * Math.sqrt(grown);
      for (let i = 0; i < count; i++) {
        const [low, high] = SMOKE_SCREEN.heights;
        spots.push({
          position: smoke.position,
          height: low + Math.random() * (high - low),
          radius: reach,
          chance: 1,
        });
      }
    }
    return spots;
  }

  clear(): void {
    this.ages.clear();
    this.carry.clear();
  }
}
