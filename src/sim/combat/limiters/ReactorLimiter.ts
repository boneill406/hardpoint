import type { Reactor } from '../../vehicles/Reactor';
import type { ReactorLimiterDef } from '../WeaponDef';
import type { FireLimiter, LimiterStatus } from './FireLimiter';

/** Slack for float drift, so five 20s always come out of a full 100. */
const ENERGY_EPSILON = 1e-6;

/**
 * An energy weapon's gate (walker spike, weapons design §3): it fires while
 * its vehicle's shared `Reactor` isn't locked, and each tick it fires it
 * draws `drawPerSecond` × the tick plus `drawPerShot`. A weapon with a
 * per-shot cost fires only while the pool holds all of it (Brendan: a plasma
 * bolt at 4% was a free shot); a beam fires on whatever is left, and running
 * the pool dry locks it. The pool, not this limiter, holds the
 * state, so two energy weapons on one vehicle compete for it.
 */
export class ReactorLimiter implements FireLimiter {
  private tick = 0;

  constructor(
    private readonly def: ReactorLimiterDef,
    private readonly reactor: Reactor,
  ) {}

  update(dt: number): void {
    this.tick = dt;
  }

  canFire(): boolean {
    const cost = this.def.drawPerShot ?? 0;
    return this.reactor.canDraw && this.reactor.energy + ENERGY_EPSILON >= cost;
  }

  onFired(): void {
    const { drawPerSecond = 0, drawPerShot = 0 } = this.def;
    this.reactor.draw(drawPerSecond * this.tick + drawPerShot);
  }

  describe(): LimiterStatus {
    return {
      kind: 'reactor',
      energy: this.reactor.fraction,
      locked: this.reactor.locked,
      rearmAt: this.reactor.def.rearmAt,
    };
  }

  snapshot(): Readonly<Record<string, number>> {
    return {};
  }
}
