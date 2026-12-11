import type { EntityId } from '../core/Entity';
import type { WeaponDef } from './WeaponDef';

/**
 * Target painting for one swarm launcher (walker spike, weapons design §10
 * rockets). While its trigger is held with the rack loaded, each enemy the
 * simulation finds in the paint cone builds up time; after `paintSeconds` in
 * it without a break it is painted (at most `maxTargets`; painted stays
 * painted until release, even out of the cone). Letting go hands the painted
 * list to the volley: one group of rockets (`groupSize`) per target, in the
 * order they were painted (Brendan).
 */
export class Painter {
  private readonly timers = new Map<EntityId, number>();
  private readonly painted: EntityId[] = [];
  private volley: EntityId[] = [];
  private next = 0;
  private painting = false;

  constructor(
    private readonly paint: NonNullable<WeaponDef['paint']>,
    /** Rockets per group: each painted target gets one group. */
    private readonly groupSize: number,
  ) {}

  /** Groups the release that just happened fires: one per painted target (0 if none). */
  get volleyTargets(): number {
    return this.volley.length;
  }

  /** Targets painted so far this hold (the view marks them). */
  get targets(): readonly EntityId[] {
    return this.painted;
  }

  /**
   * One tick. `painting`: the trigger is held and the rack is loaded. `seen`:
   * the enemies in the cone and in sight this tick. When painting stops, the
   * painted targets become the volley's.
   */
  /** Returns true on the tick painting stops (the release): the volley's targets are set. */
  update(dt: number, painting: boolean, seen: readonly EntityId[]): boolean {
    if (!painting) {
      const released = this.painting;
      if (released) {
        this.release();
      }
      this.painting = false;
      return released;
    }
    this.painting = true;
    for (const id of [...this.timers.keys()]) {
      if (!seen.includes(id)) {
        this.timers.delete(id);
      }
    }
    for (const id of seen) {
      if (this.painted.includes(id) || this.painted.length >= this.paint.maxTargets) {
        continue;
      }
      const time = (this.timers.get(id) ?? 0) + dt;
      if (time + 1e-9 >= this.paint.paintSeconds) {
        this.painted.push(id);
        this.timers.delete(id);
      } else {
        this.timers.set(id, time);
      }
    }
    return false;
  }

  /** The target for the volley's next rocket: its group's; undefined if nothing was painted. */
  nextTarget(): EntityId | undefined {
    if (this.volley.length === 0) {
      return undefined;
    }
    const target = this.volley[Math.floor(this.next / this.groupSize) % this.volley.length];
    this.next++;
    return target;
  }

  snapshot(): Readonly<Record<string, number>> {
    return {
      painted: this.painted.length,
      volley: this.volley.length,
      next: this.next,
      painting: this.painting ? 1 : 0,
    };
  }

  private release(): void {
    this.volley = [...this.painted];
    this.next = 0;
    this.painted.length = 0;
    this.timers.clear();
  }
}
