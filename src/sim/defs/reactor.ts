import type { ReactorDef } from '../vehicles/Reactor';

/**
 * Every chassis's reactor unless its def says otherwise (walker spike,
 * weapons design §10 Energy): 100 energy, refilling at 25/s once nothing has
 * drawn for 0.5 s; run dry, it locks until it is back to 30%. Upgrade cards
 * will raise the capacity.
 */
export const DEFAULT_REACTOR: ReactorDef = {
  capacity: 100,
  refillPerSecond: 25,
  refillDelay: 0.5,
  rearmAt: 0.3,
};
