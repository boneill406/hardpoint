import type { EntityId } from '../sim/core/Entity';
import type { Vec2 } from '../sim/core/Vec2';

/** Continuous damage (flames, burning) gathered for one damage number. */
export interface TalliedDamage {
  readonly target: EntityId;
  /** Where the latest tick of it landed. */
  readonly point: Vec2;
  readonly damage: number;
}

interface Running {
  point: Vec2;
  damage: number;
  age: number;
}

/**
 * Sums damage that arrives every tick (a flamethrower's 0.5 a tick) per target
 * and hands it out as one number every `interval` seconds, so the damage
 * numbers show "+4" a few times a second instead of sixty "0.5"s. Pure: the
 * caller shows the numbers.
 */
export class DamageTally {
  private readonly running = new Map<EntityId, Running>();

  constructor(private readonly interval = 0.25) {}

  add(target: EntityId, point: Vec2, damage: number): void {
    const running = this.running.get(target);
    if (running === undefined) {
      this.running.set(target, { point, damage, age: 0 });
      return;
    }
    running.point = point;
    running.damage += damage;
  }

  /** Once per frame: the totals whose interval is up, which then start again. */
  update(frameSeconds: number): TalliedDamage[] {
    const due: TalliedDamage[] = [];
    for (const [target, running] of this.running) {
      running.age += frameSeconds;
      if (running.age + 1e-9 >= this.interval) {
        due.push({ target, point: running.point, damage: running.damage });
        this.running.delete(target);
      }
    }
    return due;
  }
}
