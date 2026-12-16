import type { DrivingDef } from './AiDef';

/** How a scout fights (M7-2b3): never stops, circles its target with its gun on it. */
export interface ScoutAiDef {
  readonly kind: 'scout';
  readonly driving: DrivingDef;
  readonly circle: CircleDef;
  readonly gun: ScoutGunDef;
}

/** Distances in u, angles in rad, times in s. */
export interface CircleDef {
  /** Distances from the target to circle at, preferred first. */
  readonly radii: readonly number[];
  /** How far round to aim for next, preferred first. */
  readonly strides: readonly number[];
  /** A stretch may be this many times longer by road than in a straight line; beyond that it turns back. */
  readonly maxDetour: number;
  /** Picks the next point this often, and whenever it gets to one. */
  readonly replanInterval: number;
}

export interface ScoutGunDef {
  readonly range: number;
  readonly tolerance: number;
  /** Once the trigger is held, keep holding within `tolerance` × this. */
  readonly holdSlack: number;
  readonly aimLead: number;
  readonly allyCheckRadius: number;
}
