import type { FireLimiter, LimiterStatus } from './FireLimiter';

/**
 * Semi-auto (the grenade launcher): one shot per pull. After a shot the
 * weapon fires again only once the trigger has been released, however long
 * it's held; holding is how a grenade is kept live (`WeaponDef.grenade`).
 */
export class SemiLimiter implements FireLimiter {
  private armed = true;

  canFire(): boolean {
    return this.armed;
  }

  onFired(): void {
    this.armed = false;
  }

  update(_dt: number, triggerHeld: boolean): void {
    if (!triggerHeld) {
      this.armed = true;
    }
  }

  describe(): LimiterStatus {
    return { kind: 'semi', armed: this.armed };
  }

  snapshot(): Readonly<Record<string, number>> {
    return { armed: this.armed ? 1 : 0 };
  }
}
