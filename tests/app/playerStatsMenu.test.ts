import { NO_RECORDS, withRun } from '../../src/app/records';
import { describe, expect, it } from 'vitest';
import { vehicleNamed } from '../../src/app/knownVehicles';
import { NO_STATS, type PlayerStats } from '../../src/app/PlayerStats';
import {
  durationLabel,
  playerStatsContent,
  STATS_PAGES,
  type StatsLook,
  type StatsPage,
} from '../../src/app/playerStatsMenu';
import { ALLIES } from '../../src/sim/defs/allies';
import type { MenuValue } from '../../src/ui/MenuScreen';

const SIZES = { Mortar: 'large', Railgun: 'large', Autocannon: 'medium' } as const;
const look: StatsLook = {
  picture: (vehicle, note) => [{ src: '', width: 1, height: 1, name: vehicle, note }],
  nameOf: (vehicle) => vehicle,
  weakestFirst: (kills) => [...kills],
  sizeOf: (weapon) => (SIZES as Record<string, 'large' | 'medium'>)[weapon],
  maps: [{ id: 'alcoves', name: 'Alcoves' }],
};
const row = (stats: Partial<PlayerStats>, page: StatsPage, label: string): MenuValue | undefined =>
  playerStatsContent({ ...NO_STATS, ...stats }, NO_RECORDS, page, look, 'Back')
    .tables?.flatMap((table) => [...(table.lead === undefined ? [] : [table.lead]), ...table.rows])
    .find(([name]) => name === label)?.[1];
const gun = (kills: number, damage: number) => ({ fired: 4, landed: 2, damage, kills });

describe('Player stats page', () => {
  it('shows time played as days, hours, minutes and seconds', () => {
    expect(row({}, 'Overview', 'Played for')).toBe('0d 0h 0m 0s');
    expect(durationLabel(2 * 86400 + 3 * 3600 + 4 * 60 + 5.9)).toBe('2d 3h 4m 5s');
  });

  it('self-inflicted deaths and soldiers run over are shown inside their totals, not beside them', () => {
    expect(row({ deaths: 27, selfInflicted: 3 }, 'Overview', 'Deaths')).toBe(
      '27 (3 self-inflicted)',
    );
    expect(row({}, 'Overview', 'Deaths')).toBe('0');
    const stats = { enemies: { Rifleman: 9 }, runOver: 2 };
    expect(row(stats, 'Kills', 'Destroyed')).toMatchObject({ text: '9 (2 run over)' });
  });

  it('a match neither won nor lost was left', () => {
    expect(row({ played: 5, won: 1, lost: 2 }, 'Overview', 'Left')).toBe('2');
  });

  it('the favorite gun of each size has the most kills, ties by damage; none used is a dash', () => {
    const weapons = { Mortar: gun(3, 50), Railgun: gun(3, 80), Autocannon: gun(9, 10) };
    expect(row({ weapons }, 'Overview', 'Heavy weapon')).toBe('Railgun · 3 kills');
    expect(row({ weapons }, 'Overview', 'Medium weapon')).toBe('Autocannon · 9 kills');
    expect(row({ weapons }, 'Overview', 'Light weapon')).toBe('—');
  });

  it('the favorite utility goes by kills, then times used; the vehicle by time in it', () => {
    const smoke = { used: 9, damage: 0, kills: 0 };
    const emp = { used: 4, damage: 0, kills: 0 };
    const mines = { used: 1, damage: 30, kills: 1 };
    expect(row({ utilities: { emp, smoke } }, 'Overview', 'Utility')).toBe('smoke · 9 used');
    expect(row({ utilities: { smoke, mines } }, 'Overview', 'Utility')).toBe('mines · 1 used');
    expect(row({ vehicles: { Scout: 5, Walker: 60 } }, 'Overview', 'Vehicle')).toMatchObject({
      pictures: [{ name: 'Walker' }],
    });
  });

  it('kills are by unit with pictures, enemies and allies apart', () => {
    const stats = { enemies: { Scout: 1200, Rifleman: 2 }, allies: { Scout: 1 } };
    expect(row(stats, 'Kills', 'Destroyed')).toMatchObject({
      text: '1,202 (0 run over)',
      pictures: [{ note: '×1,200' }, { note: '×2' }],
    });
    expect(row(stats, 'Kills', 'Allies destroyed')).toMatchObject({ text: '1' });
  });

  it('weapons show kills, damage and accuracy, best first', () => {
    const weapons = { Mortar: gun(1, 50), Railgun: gun(3, 80) };
    expect(row({ weapons }, 'Weapons', 'Mortar')).toBe('1 kill · 50 damage · 50% accuracy');
    const [table] =
      playerStatsContent({ ...NO_STATS, weapons }, NO_RECORDS, 'Weapons', look, 'Back').tables ??
      [];
    expect(table?.rows.map(([name]) => name)).toEqual(['Railgun', 'Mortar']);
  });

  it('Records shows the best on each map, what it was done in, and co-op apart', () => {
    const run = { mode: 'waves', coop: false, map: 'alcoves', vehicle: 'Scout', best: 7 } as const;
    const records = withRun(withRun(NO_RECORDS, run), { ...run, coop: true, best: 1 });
    const { tables } = playerStatsContent(NO_STATS, records, 'Records', look, 'Back');
    expect(tables?.map(({ rows }) => rows)).toEqual([
      [['Alcoves', `7 waves · ${look.nameOf('Scout')}`]],
      [['Alcoves', `1 wave · ${look.nameOf('Scout')}`]],
    ]);
  });

  it('every page opens with nothing counted yet', () => {
    for (const page of STATS_PAGES) {
      expect(playerStatsContent(NO_STATS, NO_RECORDS, page, look, 'Back').items).toHaveLength(5);
    }
  });

  it('every unit that fights has a picture to look up', () => {
    const units = ALLIES.kinds.flatMap(({ unit }) => [unit, ...(unit.followers ?? [])]);
    for (const { vehicle } of units) {
      expect(vehicleNamed(vehicle.name)?.name).toBe(vehicle.name);
    }
  });
});
