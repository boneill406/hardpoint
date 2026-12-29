import { describe, expect, it } from 'vitest';
import {
  challengeProgress,
  challengesContent,
  settleChallenges,
  type ChallengeFacts,
} from '../../src/app/challenges';
import { NO_STATS } from '../../src/app/PlayerStats';
import { NO_RECORDS, withRun } from '../../src/app/records';
import { parseUnlocks, serializeUnlocks } from '../../src/app/unlocks';
import { CHALLENGES, type ChallengeDef } from '../../src/sim/defs/challenges';
import { PLAYER_VEHICLES } from '../../src/sim/defs/playerVehicles';
import { WEAPON_COSTS } from '../../src/sim/defs/unlocks';
import { HEAVY_TANK, SCOUT } from '../../src/sim/defs/vehicles';

const NOTHING: ChallengeFacts = { stats: NO_STATS, records: NO_RECORDS };
const challenge = (id: string): ChallengeDef => {
  const found = CHALLENGES.find((candidate) => candidate.id === id);
  if (found === undefined) {
    throw new Error(`no challenge ${id}`);
  }
  return found;
};

describe('challenges', () => {
  it('pays each once, however often it is asked, and remembers across visits', () => {
    const facts = { ...NOTHING, stats: { ...NO_STATS, kills: 30, runOver: 25 } };
    const first = settleChallenges({ stars: 1, bought: [] }, facts);
    expect(first.done.map(({ id }) => id)).toEqual(['kills-25', 'run-over-25']);
    expect(first.unlocks.stars).toBe(1 + 2 + 3);
    const reloaded = parseUnlocks(serializeUnlocks(first.unlocks));
    expect(settleChallenges(reloaded, facts).done).toEqual([]);
  });

  it('measures runs from the records: any vehicle, a named one, with a partner', () => {
    const run = { mode: 'waves', coop: false, map: 'a', vehicle: 'Scout', best: 6 } as const;
    const facts = { ...NOTHING, records: withRun(NO_RECORDS, run) };
    expect(challengeProgress(challenge('waves-5'), facts)).toBe(5); // never past its count
    expect(challengeProgress(challenge('waves-scout'), facts)).toBe(5);
    expect(challengeProgress(challenge('waves-heavy'), facts)).toBe(0);
    expect(challengeProgress(challenge('waves-coop'), facts)).toBe(0);
    expect(challengeProgress(challenge('maps-5'), facts)).toBe(1);
  });

  it('names only vehicles the game has, each id once, and pays under half of what is for sale', () => {
    expect(new Set(CHALLENGES.map(({ id }) => id)).size).toBe(CHALLENGES.length);
    const drivable = PLAYER_VEHICLES.map(({ vehicle }) => vehicle.name);
    for (const { goal } of CHALLENGES) {
      if (goal.kind === 'waves' && goal.vehicle !== undefined) {
        expect(drivable).toContain(goal.vehicle);
      }
      if (goal.kind === 'kills' && goal.enemy !== undefined) {
        expect([HEAVY_TANK.name, SCOUT.name]).toContain(goal.enemy);
      }
    }
    const sum = (numbers: number[]): number => numbers.reduce((a, b) => a + b, 0);
    const forSale =
      sum(Object.values(WEAPON_COSTS)) + sum(PLAYER_VEHICLES.map(({ price }) => price));
    expect(sum(CHALLENGES.map(({ stars }) => stars))).toBeLessThan(forSale / 2);
  });

  it('lists what is left with how far along it is, and what is done', () => {
    const facts = { ...NOTHING, stats: { ...NO_STATS, kills: 30 } };
    const { unlocks } = settleChallenges({ stars: 0, bought: [] }, facts);
    const [toDo, done] = challengesContent(unlocks, facts, 'Back').tables ?? [];
    expect(toDo?.rows[0]).toEqual(['Destroy 250 enemies', '30 / 250 · 5 ★']);
    expect(done?.rows).toEqual([['Destroy 25 enemies', '+2 ★']]);
  });
});
