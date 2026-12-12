import type { LocomotionDef } from '../../../src/sim/vehicles/VehicleDef';

/** A def's locomotion, for tests that read its speeds: throws for one that doesn't move (a sentry). */
export function movingLocomotion(
  def: LocomotionDef,
): Exclude<LocomotionDef, { readonly kind: 'static' }> {
  if (def.kind === 'static') {
    throw new RangeError('static locomotion has no speeds');
  }
  return def;
}
