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
 * damage an insurgent (60 health) takes 4 front, 3 side or 2 rear hits, the
 * rear ones 37.5 (GDD §5; Brendan 2026-12-13: rear was ×1.25).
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

/** The scout (M7-2b3): thin all round; 2 light cannon hits, or 1 from behind (30 health). */
export const SCOUT_ARMOR: ArmorDef = {
  ...TANK_ARMOR,
  front: 1,
  side: 1,
  rear: 1.25,
  barrel: 1,
};

/**
 * The heavy tank (M7-2b): thick in front, fair sides, weak behind. With
 * the light cannon (25) and 120 health: 10 front hits, 6 side, 4 rear, so
 * going round it halves the work (Brendan asked for 8–10 in front, not 14;
 * it was 9 and 5, which felt a little weak).
 */
export const HEAVY_ARMOR: ArmorDef = {
  ...TANK_ARMOR,
  front: 0.48,
  side: 0.85,
  barrel: 0.48,
};
