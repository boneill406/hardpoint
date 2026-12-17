import type { EntityId } from '../core/Entity';

/** A burning weapon's afterburn (`WeaponDef.burn`). */
export interface BurnDef {
  /** Seconds a tank keeps burning after the flame last touched it. */
  readonly seconds: number;
  /** Damage per second while it burns (before the armor multiplier). */
  readonly perSecond: number;
}

/** This tick's burn damage, and who set the fire (credited with the damage and any kill). */
export interface BurnTick {
  readonly amount: number;
  readonly attacker: EntityId;
}

/**
 * A tank on fire (flamers, weapons design §10): each flame tick refreshes it
 * (it never stacks), and once the flame has moved off it keeps burning for
 * `seconds` at `perSecond`. In the flame, only the flame's own damage applies.
 */
export class Burning {
  private left = 0;
  private perSecond = 0;
  private attacker: EntityId = 0;
  private ignitedThisTick = false;

  /** A flame touched the tank this tick. */
  ignite(burn: BurnDef, attacker: EntityId): void {
    this.left = burn.seconds;
    this.perSecond = burn.perSecond;
    this.attacker = attacker;
    this.ignitedThisTick = true;
  }

  /** Whether it's on fire: the view draws flames on it. */
  get active(): boolean {
    return this.left > 0;
  }

  /** Until the fire goes out, if nothing lights it again: the view lets it die down. */
  get secondsLeft(): number {
    return this.left;
  }

  /** Advances one tick, after this tick's flames: the burn damage due, if any. */
  step(dt: number): BurnTick | undefined {
    if (this.ignitedThisTick) {
      this.ignitedThisTick = false;
      return undefined;
    }
    if (this.left <= 0) {
      return undefined;
    }
    const seconds = Math.min(dt, this.left);
    this.left = Math.max(0, this.left - dt);
    return { amount: this.perSecond * seconds, attacker: this.attacker };
  }

  snapshot(): Readonly<Record<string, number>> {
    return { left: this.left, perSecond: this.perSecond, attacker: this.attacker };
  }
}
