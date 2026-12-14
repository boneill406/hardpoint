/**
 * How a damaged enemy tank shows its health (P5, Brendan: damage stages on
 * the tank, so health reads without always-on bars). Below half health its
 * engine deck smokes; below a quarter it also sparks and smolders. Each
 * effect starts at a clearly visible rate at its threshold and builds as
 * health falls. Rates are per second.
 */
export const DAMAGE_LOOK = {
  // Each stage starts clearly visible (Brendan, P6b: the faint starts didn't read).
  smoke: { below: 0.5, from: 5, to: 10 },
  sparks: { below: 0.25, from: 1.5, to: 3.5 },
  smolder: { below: 0.25, from: 6, to: 12 },
} as const;

export interface DamageEffects {
  readonly smokePerSecond: number;
  readonly sparksPerSecond: number;
  readonly smolderPerSecond: number;
}

/** Effect rates for a tank at `healthFraction` (0..1). */
export function damageEffects(healthFraction: number): DamageEffects {
  const health = Math.min(1, Math.max(0, healthFraction));
  return {
    smokePerSecond: ramp(health, DAMAGE_LOOK.smoke),
    sparksPerSecond: ramp(health, DAMAGE_LOOK.sparks),
    smolderPerSecond: ramp(health, DAMAGE_LOOK.smolder),
  };
}

/** 0 at or above `below`; from `from` just under it, rising linearly to `to` at no health. */
function ramp(
  health: number,
  stage: { readonly below: number; readonly from: number; readonly to: number },
): number {
  if (health >= stage.below) {
    return 0;
  }
  const depth = (stage.below - health) / stage.below;
  return stage.from + (stage.to - stage.from) * depth;
}
