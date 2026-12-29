/** localStorage: this browser's bests. */
export const RECORDS_KEY = 'hardpoint.records';

/**
 * This browser's bests (garage plan step 6): waves cleared in one run, by map
 * and vehicle, and campaign rooms held, by vehicle. Flat numbers that only go
 * up, so a match can be saved again and again as it goes (`withRun`).
 */
export type Records = Readonly<Record<string, number>>;

export const NO_RECORDS: Records = {};

/** One run as records count it. */
export interface RunForRecords {
  readonly mode: 'waves' | 'campaign';
  /** Two players: kept apart, since two are stronger than one. */
  readonly coop: boolean;
  /** The map's id (`MapCard.id`); ignored in the campaign, whose floor is new each time. */
  readonly map: string;
  /** What you drove (`VehicleDef.name`). */
  readonly vehicle: string;
  /** Waves cleared, or rooms held. */
  readonly best: number;
}

type RunKey = Omit<RunForRecords, 'best'>;

const keyOf = ({ mode, coop, map, vehicle }: RunKey): string =>
  [mode, coop ? 'coop' : 'solo', mode === 'waves' ? map : 'floor', vehicle].join('/');

/** `records` with this run in them. */
export function withRun(records: Records, run: RunForRecords): Records {
  const key = keyOf(run);
  return run.best > (records[key] ?? 0) ? { ...records, [key]: run.best } : records;
}

/** The best over every record that matches `like`; what it leaves out may be anything. 0: none yet. */
export function bestOf(records: Records, like: Partial<RunKey>): number {
  return Math.max(0, ...matching(records, like).map(({ best }) => best));
}

/** How many different maps have a best of at least `waves`. */
export function mapsWith(records: Records, waves: number): number {
  const maps = matching(records, { mode: 'waves' }).filter(({ best }) => best >= waves);
  return new Set(maps.map(({ map }) => map)).size;
}

/** The vehicle of the best run that matches `like`; undefined with none. */
export function bestVehicle(records: Records, like: Partial<RunKey>): string | undefined {
  const [first] = matching(records, like).sort((a, b) => b.best - a.best);
  return first?.vehicle;
}

function matching(records: Records, like: Partial<RunKey>): RunForRecords[] {
  return Object.entries(records)
    .flatMap(([key, best]) => {
      const run = runOf(key, best);
      return run === undefined ? [] : [run];
    })
    .filter(
      (run) =>
        (like.mode === undefined || run.mode === like.mode) &&
        (like.coop === undefined || run.coop === like.coop) &&
        (like.map === undefined || run.map === like.map) &&
        (like.vehicle === undefined || run.vehicle === like.vehicle),
    );
}

function runOf(key: string, best: number): RunForRecords | undefined {
  const [mode, players, map, vehicle] = key.split('/');
  if ((mode !== 'waves' && mode !== 'campaign') || map === undefined || vehicle === undefined) {
    return undefined;
  }
  return { mode, coop: players === 'coop', map, vehicle, best };
}

/** What was saved, read back; anything unreadable is left out. */
export function parseRecords(text: string | null): Records {
  try {
    const data: unknown = JSON.parse(text ?? 'null');
    if (typeof data !== 'object' || data === null) {
      return NO_RECORDS;
    }
    return Object.fromEntries(
      Object.entries(data).filter(
        (entry): entry is [string, number] =>
          typeof entry[1] === 'number' &&
          Number.isFinite(entry[1]) &&
          runOf(entry[0], entry[1]) !== undefined,
      ),
    );
  } catch {
    return NO_RECORDS;
  }
}
