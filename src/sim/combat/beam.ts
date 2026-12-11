import type { WeaponDef } from './WeaponDef';

/**
 * How strong a beam is `distance` u from its emitter (walker spike, the
 * laser; Brendan: weaker the further it goes): full out to `fullTo`, falling
 * evenly to `farFraction` at `farAt`, and `farFraction` beyond. Damage uses it
 * where the beam touches; the render fades the beam along its length with it.
 */
export function beamIntensity(beam: NonNullable<WeaponDef['beam']>, distance: number): number {
  const { fullTo, farAt, farFraction } = beam.falloff;
  if (distance <= fullTo) {
    return 1;
  }
  if (distance >= farAt) {
    return farFraction;
  }
  const t = (distance - fullTo) / (farAt - fullTo);
  return 1 + (farFraction - 1) * t;
}
