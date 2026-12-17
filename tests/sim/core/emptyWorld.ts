import type { SimQueries } from '../../../src/sim/core/SimQueries';

/** A `SimQueries` with nothing in it, for controller tests that don't look at the world. */
export const EMPTY_WORLD: SimQueries = {
  vehicles: () => [],
  vehicle: () => undefined,
  lineOfSight: () => true,
  firstVehicleHit: () => undefined,
  firstHitPoint: () => undefined,
  findPath: (_from, to) => [to],
  fires: () => [],
  navGrid: undefined,
  footGrid: undefined,
};
