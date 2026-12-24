import { degToRad } from '../core/angles';

/** How wrecks behave (wrecks plan W1, Brendan 2026-12-23). */
export interface WrecksDef {
  /** A wreck's health as a share of its vehicle's (light tank 30, heavy 60, Humvee 15). */
  readonly healthShare: number;
  /** Wrecks standing at once; one more takes the oldest away (D1). */
  readonly most: number;
  /** Seconds a wreck may block a gate's spawn spots before it burns out, so no gate is shut for good. */
  readonly gateBurnout: number;
  /**
   * A wreck's mass as a share of its vehicle's (W6, Brendan: "lighter" than 3):
   * a tank shoves it as it would a tank this heavy.
   */
  readonly massFactor: number;
  /** How fast a shoved wreck comes to rest once nothing pushes it (1/s). */
  readonly damping: number;
  /** A wreck that has moved this far (u) or turned this much (radians) since the AI's grids were built has them rebuilt. */
  readonly regrid: { readonly distance: number; readonly turn: number };
  /** A wreck shoved faster than `speed` (u/s) that presses `depth` (u) into a soldier crushes him, as a tank would. */
  readonly crush: { readonly speed: number; readonly depth: number };
}

export const WRECKS: WrecksDef = {
  healthShare: 0.5,
  most: 12,
  gateBurnout: 10,
  massFactor: 1.5,
  damping: 6,
  regrid: { distance: 0.5, turn: degToRad(10) },
  crush: { speed: 1, depth: 0.1 },
};
