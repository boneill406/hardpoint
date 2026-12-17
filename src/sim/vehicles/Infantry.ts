import type { Health } from '../combat/Health';
import type { InfantryDef } from './InfantryDef';
import type { HullDef } from './VehicleDef';

/** Slack for float drift in summed tick times. */
const TIME_EPSILON = 1e-9;

/**
 * What makes a `Vehicle` a squad (infantry plan): how many soldiers its health
 * still stands for, how much room they take, and whether they are pinned.
 */
export class Infantry {
  private pinLeft = 0;

  constructor(
    readonly def: InfantryDef,
    private readonly health: Health,
  ) {}

  /** Health one soldier stands for: the most a single direct hit can take. */
  get soldierHealth(): number {
    return this.health.max / this.def.soldiers.length;
  }

  /** Soldiers still standing. A wounded one counts. */
  get standing(): number {
    return Math.ceil(this.health.current / this.soldierHealth - 1e-9);
  }

  /** The circle the standing soldiers fill: it closes in as they fall, so shots don't hit where nobody is. */
  get footprint(): HullDef {
    const alive = this.def.soldiers.slice(0, Math.max(1, this.standing));
    const reach = Math.max(...alive.map(({ forward, right }) => Math.hypot(forward, right)));
    const width = 2 * (reach + this.def.soldierRadius);
    return { shape: 'circle', length: width, width };
  }

  get pinned(): boolean {
    return this.pinLeft > TIME_EPSILON;
  }

  pin(): void {
    this.pinLeft = this.def.pinSeconds;
  }

  step(dt: number): void {
    this.pinLeft = Math.max(0, this.pinLeft - dt);
  }

  snapshot(): Readonly<Record<string, number>> {
    return { pinLeft: this.pinLeft };
  }
}
