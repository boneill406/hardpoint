import type { WeaponDef } from '../sim/combat/WeaponDef';

/** What a shot that only hits what it touches is marked with (u). */
const TOUCH = 0.7;

/** How far from its landing a lobbed shot is felt (u): its blast, its pulse, or its splash of burning fuel. */
export function blastRadius(def: WeaponDef): number {
  return def.splash?.radius ?? def.emp?.radius ?? def.napalm?.douseRadius ?? TOUCH;
}
