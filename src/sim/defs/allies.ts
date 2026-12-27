import type { EnemyDef } from '../modes/WaveDef';
import { LIGHT, RIFLE_SQUAD } from './enemies';

/**
 * Computer allies in a wave run (Brendan, 2026-12-26): a light tank and a
 * squad of riflemen on your side, the enemies' own kinds and AI, in your
 * colors. Destroyed, a unit is back at the next checkpoint (every fifth wave).
 * `?allies=off` leaves them out.
 */
export const ALLIES: readonly EnemyDef[] = [LIGHT, RIFLE_SQUAD];
