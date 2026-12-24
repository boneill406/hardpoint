import type { FloorDef } from '../arena/FloorDef';
import type { LineupDef } from './WaveDef';

/**
 * How hard a fight is, as the armor it is expected to cost (P63): 60 means
 * about 60 of the player's 100.
 *
 * Enemies are taken as beaten one at a time in order of arrival. Each does its
 * damage from when it arrives until its turn is over, so more enemies, tougher
 * ones and less time between them all raise the score, and it is one sum. The
 * two numbers per enemy (`ThreatDef`) were fitted to fights played by the soak
 * pilot; `tests/soak/fightScore.test.ts` checks they still hold.
 */
export function fightScore(lineup: LineupDef): number {
  const arrivals = lineup
    .flatMap(({ at, enemies }) => enemies.map(({ threat }) => ({ at, threat })))
    .sort((a, b) => a.at - b.at);
  let busyUntil = 0;
  let score = 0;
  for (const { at, threat } of arrivals) {
    busyUntil = Math.max(busyUntil, at) + threat.secondsToBeat;
    score += threat.damagePerSecond * (busyUntil - at);
  }
  return score;
}

/**
 * The lineup with every group there from the start: how a room's fight
 * arrives when its enemies stand in it as its doors shut (room arrivals
 * plan), so it is scored, and generated, for that.
 */
export function allAtOnce(lineup: LineupDef): LineupDef {
  return lineup.map((group) => ({ ...group, at: 0 }));
}

/** How hard a whole floor is: its rooms' difficulties added up. */
export function floorDifficulty(floor: Pick<FloorDef, 'rooms'>): number {
  return floor.rooms.reduce((sum, room) => sum + room.difficulty, 0);
}
