import type { TankLook } from '../../../sim/vehicles/VehicleDef';

/**
 * How a damaged tank, the player's included (P28), shows its health (P5,
 * Brendan: damage stages on the tank, so health reads without always-on bars). Below half health its
 * engine deck smokes light gray; below a quarter the smoke turns thick and
 * black, and sparks fly from all over the hull while it smolders. Each
 * effect starts at a clearly visible rate at its threshold and builds as
 * health falls. Rates are per second.
 */
export const DAMAGE_LOOK = {
  // Each stage starts clearly visible (Brendan, P6b: the faint starts didn't read).
  // One puff at a time on a steady beat (`steadyPuffs`), so they join into one plume (P6g).
  smoke: { below: 0.5, from: 8, to: 14 },
  // Below this the smoke turns thick and black (Brendan, P6c: 50% and 25% looked alike).
  heavySmokeBelow: 0.25,
  // Many small sparks from all over the hull, not bigger ones (Brendan, P6c).
  sparks: { below: 0.25, from: 6, to: 12 },
  smolder: { below: 0.25, from: 6, to: 12 },
} as const;

/**
 * Where a damaged vehicle's smoke and embers come out (P6e, P38): its engine,
 * `forward` × hull length ahead of center (negative = behind), within `across`
 * u of the middle and `along` u fore and aft, `height` u up. With `apart`, it
 * is two vents, that far (u) either side of the middle.
 */
export interface DamageVent {
  readonly forward: number;
  readonly across: number;
  readonly apart?: number;
  readonly along: number;
  readonly height: number;
}

const REAR_DECK: DamageVent = { forward: -0.38, across: 0.26, along: 0.1, height: 0.82 };
/** The player's tank: the slatted intakes either side of its plain engine hatch (P67, Brendan). */
const TWIN_INTAKES: DamageVent = {
  forward: -0.33,
  across: 0.11,
  apart: 0.38,
  along: 0.16,
  height: 0.82,
};
/** The Humvee's engine is in front, under the hood (Brendan, P38). */
const HOOD: DamageVent = { forward: 0.27, across: 0.2, along: 0.12, height: 0.6 };

export function damageVent(look: TankLook | undefined): DamageVent {
  if (look === 'scout') {
    return HOOD;
  }
  return look === 'medium' ? TWIN_INTAKES : REAR_DECK;
}

export interface DamageEffects {
  readonly smokePerSecond: number;
  /** Light gray smoke while damaged; thick black once badly damaged. */
  readonly heavySmoke: boolean;
  readonly sparksPerSecond: number;
  readonly smolderPerSecond: number;
}

/** Effect rates for a tank at `healthFraction` (0..1). */
export function damageEffects(healthFraction: number): DamageEffects {
  const health = Math.min(1, Math.max(0, healthFraction));
  return {
    smokePerSecond: ramp(health, DAMAGE_LOOK.smoke),
    heavySmoke: health < DAMAGE_LOOK.heavySmokeBelow,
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

/**
 * How many puffs are due this frame at `perSecond`, on a steady beat rather
 * than by chance, so a plume has no clumps or gaps (P6g, Brendan: "disparate
 * patches"). `carry` is the fraction of a puff owed from earlier frames.
 */
export function steadyPuffs(
  carry: number,
  perSecond: number,
  seconds: number,
): { readonly count: number; readonly carry: number } {
  const owed = carry + perSecond * seconds;
  const count = Math.floor(owed);
  return { count, carry: owed - count };
}
