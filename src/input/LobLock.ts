import { lobFlightTime, type FlightArc } from '../sim/combat/landing';
import { angleDelta } from '../sim/core/angles';
import type { EntityId } from '../sim/core/Entity';
import type { Vec2 } from '../sim/core/Vec2';

/** Tuning for the lob lock (`LOB_LOCK` in bindings.ts). */
export interface LobLockDef {
  /** An enemy within this angle of the look (rad) is locked... */
  readonly cone: number;
  /** ...and kept until this far off it, so two side by side don't swap back and forth. */
  readonly keepCone: number;
  /** Enemies this far (u) past the weapon's reach, or inside its shortest, are still locked: they may be on their way. */
  readonly slack: number;
  /** Seconds over which a target's speed is evened out, so the mark doesn't twitch with every correction it steers. */
  readonly steady: number;
}

/** An enemy a lob may lock onto. */
export interface LobTarget {
  readonly id: EntityId;
  readonly position: Vec2;
  readonly velocity: Vec2;
}

/** A locked enemy and where to drop the shot so it meets them. */
export interface LobLead {
  readonly id: EntityId;
  readonly point: Vec2;
}

/** Rounds of "how long to there, so where will it be": each one closes most of what is left. */
const LEAD_ROUNDS = 5;

/**
 * Sets a lobbed shot's distance for you in the chase and first-person views
 * (Brendan, 2026-12-31: too slow to set by hand against moving targets): locks
 * onto the enemy nearest the way you look, cover or not, and aims where it
 * will be when the shot lands if it keeps going as it is. It can still dodge
 * by turning. Pure, unit-tested.
 */
export class LobLock {
  private held: { readonly id: EntityId; readonly velocity: Vec2 } | undefined;

  constructor(private readonly def: LobLockDef) {}

  /** `stopAt`: how far along a straight drive a target gets before it runs into something. */
  update(
    heading: number,
    from: Vec2,
    targets: readonly LobTarget[],
    arc: FlightArc,
    seconds: number,
    stopAt: (target: LobTarget, to: Vec2) => Vec2 = (_, to) => to,
  ): LobLead | undefined {
    const target = this.pick(heading, from, targets, arc);
    if (target === undefined) {
      this.held = undefined;
      return undefined;
    }
    const before = this.held?.id === target.id ? this.held.velocity : target.velocity;
    const blend = Math.min(1, Math.max(0, seconds) / this.def.steady);
    const velocity = before.lerp(target.velocity, blend);
    this.held = { id: target.id, velocity };
    let point = target.position;
    for (let i = 0; i < LEAD_ROUNDS; i++) {
      const flight = lobFlightTime(arc, point.distanceTo(from));
      point = target.position.add(velocity.scale(flight));
    }
    return { id: target.id, point: stopAt(target, point) };
  }

  private pick(
    heading: number,
    from: Vec2,
    targets: readonly LobTarget[],
    arc: FlightArc,
  ): LobTarget | undefined {
    const { cone, keepCone, slack } = this.def;
    let best: LobTarget | undefined;
    let bestOff = Infinity;
    for (const target of targets) {
      const offset = target.position.sub(from);
      const range = offset.length();
      if (range === 0 || range > arc.maxRange + slack || range < arc.minRange - slack) {
        continue;
      }
      const off = Math.abs(angleDelta(heading, offset.heading()));
      if (target.id === this.held?.id && off <= keepCone) {
        return target;
      }
      if (off <= cone && off < bestOff) {
        best = target;
        bestOff = off;
      }
    }
    return best;
  }
}
