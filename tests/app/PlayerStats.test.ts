import { describe, expect, it } from 'vitest';
import { MatchTally } from '../../src/app/MatchTally';
import {
  addTotals,
  matchTotals,
  NO_STATS,
  parseStats,
  serializeStats,
  type MatchFacts,
} from '../../src/app/PlayerStats';
import type { RunStatsSummary } from '../../src/app/RunStats';

const TANK = 'Player tank';
const facts = (over: Partial<MatchFacts> = {}): MatchFacts => ({
  vehicle: TANK,
  outcome: undefined,
  timeOnly: false,
  ...over,
});

const run = (kills: number, seconds = 60): RunStatsSummary => ({
  wavesCleared: 1,
  seconds,
  kills,
  killsByVehicle: [{ vehicle: 'Scout', count: kills }],
  defeatedBy: undefined,
  weapons: [
    { weapon: 'Light cannon', fired: 10, hit: 6, landed: 5, damage: 100, kills },
    { weapon: 'Machine gun', fired: 0, hit: 0, landed: 0, damage: 0, kills: 0 },
  ],
  deployables: [{ weapon: 'Mine layer', used: 2, damage: 0, kills: 0 }],
  damageTaken: 40,
  damageDealt: 100,
  runOver: 0,
  deaths: 1,
  selfInflicted: 1,
  friendlyKills: [{ vehicle: 'Rifleman', count: 1 }],
  friendlyDamage: 12,
});

describe('PlayerStats', () => {
  it('two matches add up, by unit, weapon, utility and vehicle', () => {
    const first = matchTotals(run(3), facts({ outcome: 'victory' }));
    const both = addTotals(first, matchTotals(run(2, 30), facts({ outcome: 'defeat' })));
    expect(both).toMatchObject({
      played: 2,
      won: 1,
      lost: 1,
      kills: 5,
      seconds: 90,
      deaths: 2,
      selfInflicted: 2,
    });
    expect(both.enemies).toEqual({ Scout: 5 });
    expect(both.allies).toEqual({ Rifleman: 2 });
    expect(both.vehicles).toEqual({ [TANK]: 90 });
    expect(both.weapons).toEqual({
      'Light cannon': { fired: 20, landed: 10, damage: 200, kills: 5 }, // the gun never fired is left out
    });
    expect(both.utilities).toEqual({ 'Mine layer': { used: 4, damage: 0, kills: 0 } });
  });

  it('a match that was never started counts for nothing; one that ends neither way is only played', () => {
    expect(matchTotals(run(0, 0), facts())).toEqual(NO_STATS);
    expect(matchTotals(run(1), facts())).toMatchObject({ played: 1, won: 0, lost: 0 });
  });

  it('the sandbox and playtest matches add their time only', () => {
    const time = matchTotals(run(9), facts({ timeOnly: true, outcome: 'victory' }));
    expect(time).toEqual({ ...NO_STATS, seconds: 60, vehicles: { [TANK]: 60 } });
  });

  it('reads back what it wrote; damaged or older saves keep what can be read', () => {
    const stats = matchTotals(run(3), facts());
    expect(parseStats(serializeStats(stats))).toEqual(stats);
    expect(parseStats(null)).toEqual(NO_STATS);
    expect(parseStats('{"kills":')).toEqual(NO_STATS);
    const odd = parseStats(
      '{"kills":7,"deaths":"x","weapons":{"Laser":{"kills":2}},"allies":[1],"seconds":-4}',
    );
    expect(odd).toEqual({
      ...NO_STATS,
      kills: 7,
      weapons: { Laser: { fired: 0, landed: 0, damage: 0, kills: 2 } },
    });
  });
});

describe('MatchTally', () => {
  it('saving a match again adds only what is new', () => {
    const tally = new MatchTally();
    let saved = tally.save(NO_STATS, matchTotals(run(1, 10), facts()));
    saved = tally.save(saved, matchTotals(run(3, 20), facts()));
    saved = tally.save(saved, matchTotals(run(3, 20), facts({ outcome: 'defeat' })));
    expect(saved).toEqual(matchTotals(run(3, 20), facts({ outcome: 'defeat' })));
  });

  it('two tabs saving in turn both count', () => {
    const [one, two] = [new MatchTally(), new MatchTally()];
    let saved = one.save(NO_STATS, matchTotals(run(1, 10), facts()));
    saved = two.save(saved, matchTotals(run(5, 10), facts()));
    saved = one.save(saved, matchTotals(run(2, 20), facts()));
    expect(saved).toMatchObject({ played: 2, kills: 7, seconds: 30 });
  });

  it('a match that turns into a playtest half way takes back all but its time', () => {
    const tally = new MatchTally();
    let saved = tally.save(NO_STATS, matchTotals(run(4, 10), facts()));
    saved = tally.save(saved, matchTotals(run(50, 20), facts({ timeOnly: true })));
    expect(saved).toMatchObject({ played: 0, kills: 0, taken: 0, seconds: 20 });
  });
});
