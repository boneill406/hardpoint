import { describe, expect, it } from 'vitest';
import {
  bestOf,
  bestVehicle,
  mapsWith,
  NO_RECORDS,
  parseRecords,
  withRun,
  type Records,
  type RunForRecords,
} from '../../src/app/records';

const run = (map: string, best: number, vehicle = 'Player tank', coop = false): RunForRecords => ({
  mode: 'waves',
  coop,
  map,
  vehicle,
  best,
});
const after = (...runs: RunForRecords[]): Records => runs.reduce(withRun, NO_RECORDS);

describe('records', () => {
  it('only go up, by map, vehicle and players', () => {
    const records = after(
      run('a', 5),
      run('a', 3),
      run('a', 7, 'Scout'),
      run('b', 2, 'Scout', true),
    );
    expect(bestOf(records, { map: 'a' })).toBe(7);
    expect(bestOf(records, { map: 'a', vehicle: 'Player tank' })).toBe(5);
    expect(bestOf(records, { coop: true })).toBe(2);
    expect(bestOf(records, { mode: 'campaign' })).toBe(0);
    expect(bestVehicle(records, { map: 'a' })).toBe('Scout');
    expect(bestVehicle(records, { map: 'c' })).toBeUndefined();
  });

  it('counts the maps with enough waves cleared, each once', () => {
    const records = after(run('a', 5), run('a', 5, 'Scout'), run('b', 3), run('c', 2));
    expect(mapsWith(records, 3)).toBe(2);
  });

  it('reads back what it saved, and nothing unreadable', () => {
    const records = after(run('a', 5));
    expect(parseRecords(JSON.stringify(records))).toEqual(records);
    expect(parseRecords(JSON.stringify({ ...records, odd: 3, 'waves/solo/a/x': 'no' }))).toEqual(
      records,
    );
    expect(parseRecords('not json')).toEqual(NO_RECORDS);
  });
});
