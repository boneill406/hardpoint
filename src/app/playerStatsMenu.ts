import type { Faction } from '../sim/vehicles/Faction';
import type { HardpointSize } from '../sim/vehicles/VehicleDef';
import type { MenuContent, MenuPicture, MenuRow, MenuTable } from '../ui/MenuScreen';
import type { PlayerStats, UtilityTotals, WeaponTotals } from './PlayerStats';
import { bestOf, bestVehicle, type Records } from './records';
import type { KillCount } from './RunStats';

/** The page's three screens, in order. */
export const STATS_PAGES = ['Overview', 'Records', 'Kills', 'Weapons'] as const;
export type StatsPage = (typeof STATS_PAGES)[number];

/** What the page needs from the game: pictures, names and sizes. */
export interface StatsLook {
  /** A vehicle's picture, in a side's colors, with a note under or after it; none for a kind the game no longer has. */
  readonly picture: (vehicle: string, note: string, side: Faction) => MenuPicture[];
  /** A vehicle's name as the player knows it. */
  readonly nameOf: (vehicle: string) => string;
  readonly weakestFirst: (kills: readonly KillCount[]) => KillCount[];
  /** A weapon's size; undefined for one that isn't mounted on a vehicle (a soldier's). */
  readonly sizeOf: (weapon: string) => HardpointSize | undefined;
  /** The maps, in order: a record's map by name. */
  readonly maps: readonly { readonly id: string; readonly name: string }[];
}

const NONE = '—';

/** The Player stats page (player stats plan): what `PlayerStats` holds, as the menu's tables. */
export function playerStatsContent(
  stats: PlayerStats,
  records: Records,
  page: StatsPage,
  look: StatsLook,
  back: string,
  selected?: number,
): MenuContent {
  const pages = {
    Overview: () => overview(stats, look),
    Records: () => recordTables(records, look),
    Kills: () => kills(stats, look),
    Weapons: () => weapons(stats),
  };
  const tables = pages[page]();
  const items = [...STATS_PAGES, back];
  return {
    title: 'PLAYER STATS',
    tables,
    lines: ['Kept in this browser'],
    items,
    columns: items.length,
    selected: selected ?? STATS_PAGES.indexOf(page),
  };
}

function overview(stats: PlayerStats, look: StatsLook): MenuTable[] {
  const vehicles = ranked(stats.vehicles, (seconds) => [seconds]);
  const vehicle = vehicles[0];
  const gun = (size: HardpointSize): string => {
    const ofSize = Object.entries(stats.weapons).filter(([name]) => look.sizeOf(name) === size);
    const best = favorite(Object.fromEntries(ofSize), (gun) => [gun.kills, gun.damage]);
    return best === undefined ? NONE : `${best[0]} · ${count(best[1].kills, 'kill')}`;
  };
  const utility = favorite(stats.utilities, (used) => [used.kills, used.used]);
  return [
    {
      heading: 'Matches',
      lead: ['Played for', durationLabel(stats.seconds)],
      rows: [
        ['Played', whole(stats.played)],
        ['Won', whole(stats.won)],
        ['Lost', whole(stats.lost)],
        ['Left', whole(Math.max(0, stats.played - stats.won - stats.lost))],
      ],
    },
    {
      heading: 'Fighting',
      rows: [
        ['Kills', whole(stats.kills)],
        ['Deaths', withPart(stats.deaths, stats.selfInflicted, 'self-inflicted')],
        ['Damage dealt', whole(stats.dealt)],
        ['Damage taken', whole(stats.taken)],
      ],
    },
    {
      heading: 'Favorites',
      rows: [
        [
          'Vehicle',
          vehicle === undefined
            ? NONE
            : { pictures: look.picture(vehicle[0], look.nameOf(vehicle[0]), 'player') },
        ],
        ['Heavy weapon', gun('large')],
        ['Medium weapon', gun('medium')],
        ['Light weapon', gun('small')],
        [
          'Utility',
          utility === undefined ? NONE : `${utility[0]} · ${whole(utility[1].used)} used`,
        ],
      ],
    },
    {
      heading: 'Vehicles',
      rows: orNone(vehicles.map(([name, seconds]) => [look.nameOf(name), durationLabel(seconds)])),
    },
  ];
}

/** Your bests: waves cleared on each map and rooms held, alone and (where there are any) with another player. */
function recordTables(records: Records, look: StatsLook): MenuTable[] {
  const line = (label: string, like: Parameters<typeof bestOf>[1], what: string): MenuRow[] => {
    const best = bestOf(records, like);
    const vehicle = bestVehicle(records, like);
    return best === 0 || vehicle === undefined
      ? []
      : [[label, `${count(best, what)} · ${look.nameOf(vehicle)}`]];
  };
  const table = (coop: boolean): MenuRow[] => [
    ...look.maps.flatMap(({ id, name }) => line(name, { mode: 'waves', coop, map: id }, 'wave')),
    ...line('Campaign', { mode: 'campaign', coop }, 'room'),
  ];
  const together = table(true);
  return [
    { heading: 'Best runs: waves cleared, rooms held', rows: orNone(table(false)) },
    ...(together.length === 0 ? [] : [{ heading: 'With another player', rows: together }]),
  ];
}

function kills(stats: PlayerStats, look: StatsLook): MenuTable[] {
  const gallery = (
    label: string,
    byKind: PlayerStats['enemies'],
    side: Faction,
    textOf: (total: number) => string = whole,
  ): MenuRow => {
    const kinds = Object.entries(byKind)
      .filter(([, kindCount]) => kindCount > 0)
      .map(([vehicle, kindCount]) => ({ vehicle, count: kindCount }));
    const total = kinds.reduce((sum, kind) => sum + kind.count, 0);
    const pictures = look
      .weakestFirst(kinds)
      .flatMap((kind) => look.picture(kind.vehicle, `×${whole(kind.count)}`, side));
    return [label, { text: textOf(total), pictures, labeled: true }];
  };
  return [
    {
      heading: 'Enemies',
      rows: [
        gallery('Destroyed', stats.enemies, 'insurgent', (total) =>
          withPart(total, stats.runOver, 'run over'),
        ),
      ],
    },
    {
      heading: 'Friendly fire',
      rows: [
        gallery('Allies destroyed', stats.allies, 'player'),
        ['Damage to allies', whole(stats.friendlyDamage)],
      ],
    },
  ];
}

function weapons(stats: PlayerStats): MenuTable[] {
  const gun = ({ kills: made, damage, fired, landed }: WeaponTotals): string => {
    const accuracy = fired > 0 ? ` · ${Math.round((landed / fired) * 100)}% accuracy` : '';
    return `${count(made, 'kill')} · ${whole(damage)} damage${accuracy}`;
  };
  const utility = ({ used, kills: made, damage }: UtilityTotals): string =>
    [
      `${whole(used)} used`,
      count(made, 'kill'),
      ...(damage > 0 ? [`${whole(damage)} damage`] : []),
    ].join(' · ');
  const guns = ranked(stats.weapons, (of) => [of.kills, of.damage]);
  const utilities = ranked(stats.utilities, (of) => [of.kills, of.used]);
  return [
    { heading: 'Weapons', rows: orNone(guns.map(([name, of]) => [name, gun(of)])) },
    { heading: 'Utilities', rows: orNone(utilities.map(([name, of]) => [name, utility(of)])) },
  ];
}

const orNone = (rows: readonly MenuRow[]): readonly MenuRow[] =>
  rows.length > 0 ? rows : [['None yet', NONE]];

/** Entries best first by `score`'s first number, ties by its next, then by name; ones scoring nothing left out. */
function ranked<T>(
  entries: Readonly<Record<string, T>>,
  score: (of: T) => readonly number[],
): [string, T][] {
  return Object.entries(entries)
    .filter(([, of]) => score(of).some((value) => value > 0))
    .sort(([a, x], [b, y]) => {
      const [xs, ys] = [score(x), score(y)];
      const differs = xs.findIndex((value, i) => value !== ys[i]);
      return differs < 0 ? a.localeCompare(b) : (ys[differs] ?? 0) - (xs[differs] ?? 0);
    });
}

/** The favorite: the best of `ranked` (L3), or undefined with none used yet. */
function favorite<T>(
  entries: Readonly<Record<string, T>>,
  score: (of: T) => readonly number[],
): [string, T] | undefined {
  return ranked(entries, score)[0];
}

/** "0d 1h 2m 3s". */
export function durationLabel(seconds: number): string {
  const total = Math.floor(Math.max(0, seconds));
  const [days, hours, minutes] = [
    Math.floor(total / 86400),
    Math.floor(total / 3600) % 24,
    Math.floor(total / 60) % 60,
  ];
  return `${days}d ${hours}h ${minutes}m ${total % 60}s`;
}

/** "27 (3 self-inflicted)": a part shown inside its total, so nobody adds them up. */
const withPart = (total: number, part: number, what: string): string =>
  total > 0 ? `${whole(total)} (${whole(part)} ${what})` : whole(total);

const whole = (value: number): string => Math.round(value).toLocaleString('en-US');
const count = (value: number, what: string): string =>
  `${whole(value)} ${what}${Math.round(value) === 1 ? '' : 's'}`;
