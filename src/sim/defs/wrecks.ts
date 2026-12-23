/** How wrecks behave (wrecks plan W1, Brendan 2026-12-23). */
export interface WrecksDef {
  /** A wreck's health as a share of its vehicle's (light tank 30, heavy 60, Humvee 15). */
  readonly healthShare: number;
  /** Wrecks standing at once; one more takes the oldest away (D1). */
  readonly most: number;
  /** Seconds a wreck may block a gate's spawn spots before it burns out, so no gate is shut for good. */
  readonly gateBurnout: number;
}

export const WRECKS: WrecksDef = {
  healthShare: 0.5,
  most: 12,
  gateBurnout: 10,
};
