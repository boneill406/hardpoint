import { degToRad } from '../core/angles';
import type { ArmorDef } from '../combat/ArmorDef';

// Armor tuning (GDD §3, §5). Player and insurgent share one profile in the slice.

/**
 * A deployed sentry (walker spike): round, so no face is stronger than
 * another; every hit counts in full (barrel as a tank's).
 */
export const SENTRY_ARMOR: ArmorDef = {
  front: 1,
  side: 1,
  rear: 1,
  barrel: 0.65,
  frontArc: degToRad(45),
  rearArc: degToRad(45),
  faceRule: 'struck',
};

/**
 * front ×0.65, side ×1.0, rear ×1.5, ±45° arcs. With the light cannon's 25
 * damage an insurgent (50 health) takes 4 front, 2 side or 2 rear hits, the
 * rear one 37.5 (GDD §5; Brendan 2026-12-13: rear was ×1.25 with 60 health).
 */
export const TANK_ARMOR: ArmorDef = {
  front: 0.65,
  side: 1.0,
  rear: 1.5,
  barrel: 0.65,
  frontArc: degToRad(45),
  rearArc: degToRad(45),
  // Brendan's pick at the M3 check: the face the shell hit. `?armor=direction` still switches back.
  faceRule: 'struck',
};
