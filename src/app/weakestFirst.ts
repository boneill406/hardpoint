import type { SoldierKit } from '../sim/vehicles/InfantryDef';
import type { VehicleDef } from '../sim/vehicles/VehicleDef';
import type { KillCount } from './RunStats';

/**
 * How dangerous each soldier is in practice (Brendan's pick): a rifleman
 * least, then the sergeant (P3), the machine gunner, the rocket soldier, and the flamer, whose
 * fuel goes up as well. Every soldier counts below every vehicle.
 */
const SOLDIER_RANK: Readonly<Record<SoldierKit, number>> = {
  rifle: 0,
  sergeant: 1,
  'machine-gun': 2,
  rocket: 3,
  flamer: 4,
};

/**
 * The summary's kills, weakest kind first: soldiers by `SOLDIER_RANK`, then
 * vehicles by health; ties by name. Kinds it doesn't know go last.
 */
export function weakestFirst(
  kills: readonly KillCount[],
  defOf: (vehicle: string) => VehicleDef | undefined,
): KillCount[] {
  const strength = (vehicle: string): readonly number[] => {
    const def = defOf(vehicle);
    if (def === undefined) {
      return [2, 0, 0];
    }
    const kit = def.infantry?.kit;
    return kit === undefined ? [1, def.health, 0] : [0, SOLDIER_RANK[kit], def.health];
  };
  return [...kills].sort((a, b) => {
    const [x, y] = [strength(a.vehicle), strength(b.vehicle)];
    const order = x.findIndex((value, i) => value !== y[i]);
    return order < 0 ? a.vehicle.localeCompare(b.vehicle) : (x[order] ?? 0) - (y[order] ?? 0);
  });
}
