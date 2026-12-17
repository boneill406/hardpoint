import type { KillCount } from './RunStats';

/**
 * The summary's kills, weakest kind first (Brendan): by how much health each
 * kind has (`healthOf`), then by name. Kinds it doesn't know go last.
 */
export function weakestFirst(
  kills: readonly KillCount[],
  healthOf: (vehicle: string) => number | undefined,
): KillCount[] {
  const health = (vehicle: string): number => healthOf(vehicle) ?? Number.POSITIVE_INFINITY;
  return [...kills].sort(
    (a, b) => health(a.vehicle) - health(b.vehicle) || a.vehicle.localeCompare(b.vehicle),
  );
}
