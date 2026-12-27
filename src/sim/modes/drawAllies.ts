import type { Rng } from '../core/Rng';
import type { AllyDef, EnemyDef } from './WaveDef';

/** Waves per ally tier: a new arrival at each checkpoint (Brendan: "in multiples of 5"). */
export const WAVES_PER_ALLY_TIER = 5;

/** A unit's power: how hard it fights, as an enemy's threat measures it (armor it would cost you). */
export function unitPower(unit: EnemyDef): number {
  return unit.threat.secondsToBeat * unit.threat.damagePerSecond;
}

/** The tier (1-based) of 1-based wave `wave`. */
export function allyTier(wave: number): number {
  return Math.floor((wave - 1) / WAVES_PER_ALLY_TIER) + 1;
}

/** The allies' power limit in `tier`. */
export function allyPowerLimit(def: AllyDef, tier: number): number {
  return def.power.first + def.power.perTier * (tier - 1);
}

/**
 * A random arrival of allies spending at most `budget` power, up to `room`
 * units: each pick one of the kinds this tier allows that still fits, with
 * the simulation's `Rng`, until none does. So the same budget comes as a
 * few strong units one run and many small ones the next.
 */
export function drawAllies(
  rng: Rng,
  def: AllyDef,
  tier: number,
  budget: number,
  room: number,
): EnemyDef[] {
  const allowed = def.kinds.filter((kind) => kind.fromTier <= tier).map((kind) => kind.unit);
  const drawn: EnemyDef[] = [];
  let left = budget;
  while (drawn.length < room) {
    const fits = allowed.filter((unit) => unitPower(unit) <= left);
    if (fits.length === 0) {
      break;
    }
    const unit = rng.pick(fits);
    drawn.push(unit);
    left -= unitPower(unit);
  }
  return drawn;
}
