import { CHALLENGES, type ChallengeDef } from '../sim/defs/challenges';
import type { MenuContent, MenuRow } from '../ui/MenuScreen';
import type { PlayerStats } from './PlayerStats';
import { bestOf, mapsWith, type Records } from './records';
import type { Unlocks } from './unlocks';

/** What challenges are measured from: everything this browser has kept. */
export interface ChallengeFacts {
  readonly stats: PlayerStats;
  readonly records: Records;
}

/** How far along `challenge` is, up to its count. */
export function challengeProgress(challenge: ChallengeDef, facts: ChallengeFacts): number {
  return Math.min(challenge.goal.count, Math.floor(reached(challenge, facts)));
}

function reached({ goal }: ChallengeDef, { stats, records }: ChallengeFacts): number {
  switch (goal.kind) {
    case 'kills':
      return goal.enemy === undefined ? stats.kills : (stats.enemies[goal.enemy] ?? 0);
    case 'runOver':
      return stats.runOver;
    case 'utilityKills':
      return Object.values(stats.utilities).reduce((sum, { kills }) => sum + kills, 0);
    case 'weapons':
      return Object.values(stats.weapons).filter(({ kills }) => kills > 0).length;
    case 'waves':
      return bestOf(records, {
        mode: 'waves',
        ...(goal.vehicle === undefined ? {} : { vehicle: goal.vehicle }),
        ...(goal.coop === undefined ? {} : { coop: true }),
      });
    case 'maps':
      return mapsWith(records, goal.waves);
    case 'rooms':
      return bestOf(records, { mode: 'campaign' });
  }
}

/** The challenges done but not yet paid, and `unlocks` with their stars. */
export function settleChallenges(
  unlocks: Unlocks,
  facts: ChallengeFacts,
): { readonly unlocks: Unlocks; readonly done: readonly ChallengeDef[] } {
  const paid = unlocks.challenges ?? [];
  const done = CHALLENGES.filter(
    (challenge) =>
      !paid.includes(challenge.id) && challengeProgress(challenge, facts) >= challenge.goal.count,
  );
  if (done.length === 0) {
    return { unlocks, done };
  }
  return {
    unlocks: {
      ...unlocks,
      stars: unlocks.stars + done.reduce((sum, { stars }) => sum + stars, 0),
      challenges: [...paid, ...done.map(({ id }) => id)],
    },
    done,
  };
}

/** "Challenge done: Road rage +3 ★", for the summary and the main menu. */
export function challengeLine({ name, stars }: ChallengeDef): string {
  return `Challenge done: ${name} +${stars} ★`;
}

/** The Challenges page: those still to do with how far along each is, then those done. */
export function challengesContent(
  unlocks: Unlocks,
  facts: ChallengeFacts,
  back: string,
): MenuContent {
  const paid = new Set(unlocks.challenges ?? []);
  const toDo = CHALLENGES.filter(({ id }) => !paid.has(id));
  const done = CHALLENGES.filter(({ id }) => paid.has(id));
  const doing = (challenge: ChallengeDef): MenuRow => {
    const now = challengeProgress(challenge, facts).toLocaleString('en-US');
    const count = challenge.goal.count.toLocaleString('en-US');
    return [challenge.text, `${now} / ${count} · ${challenge.stars} ★`];
  };
  return {
    title: 'CHALLENGES',
    lines: ['Each pays its stars once'],
    tables: [
      ...(toDo.length === 0 ? [] : [{ heading: 'To do', rows: toDo.map(doing) }]),
      ...(done.length === 0
        ? []
        : [
            {
              heading: `Done (${done.length} of ${CHALLENGES.length})`,
              rows: done.map(({ text, stars }): MenuRow => [text, `+${stars} ★`]),
            },
          ]),
    ],
    items: [back],
  };
}
