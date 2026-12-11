import type { Reactor } from '../../vehicles/Reactor';
import type { ReactorLimiterDef } from '../WeaponDef';
import type { FireLimiter, LimiterStatus } from './FireLimiter';

/**
 * An energy weapon's gate (walker spike, weapons design §3): it fires while
 * its vehicle's shared `Reactor` isn't locked, and each tick it fires it
 * draws `drawPerSecond` × the tick. The pool, not this limiter, holds the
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
    return this.reactor.canDraw;
  }

  onFired(): void {
    this.reactor.draw(this.def.drawPerSecond * this.tick);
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
