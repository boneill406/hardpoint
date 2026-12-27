import { describe, expect, it } from 'vitest';
import { generateFloor } from '../../src/sim/arena/generateFloor';
import { Rng } from '../../src/sim/core/Rng';
import { Simulation } from '../../src/sim/core/Simulation';
import { NAV_GRID } from '../../src/sim/defs/ai';
import {
  FLAME_SQUAD,
  GUN_SQUAD,
  HEAVY,
  LIGHT,
  RIFLE_SQUAD,
  ROCKET_TEAM,
  SCOUT_CAR,
} from '../../src/sim/defs/enemies';
import { ROOM_FLOOR, ROOM_RUN } from '../../src/sim/defs/rooms';
import { allAtOnce, fightScore } from '../../src/sim/modes/fightScore';
import { RoomClearMode } from '../../src/sim/modes/RoomClearMode';
import type { EnemyDef, LineupDef, SpawnGroupDef } from '../../src/sim/modes/WaveDef';
import { RapierPhysicsWorld } from '../../src/sim/physics/RapierPhysicsWorld';
import { Vehicle } from '../../src/sim/vehicles/Vehicle';
import { createExplorer } from './explorer';
import { createPilot, type PilotKind } from './pilots';

// Does the difficulty score (P63) still match what fights cost? Each is played
// in generated rooms by the soak pilot, and its average damage compared with
// its score. A few quick tries in `npm test` only catch big changes;
// `FIGHT_TRIES=60 npx vitest run tests/soak/fightScore.test.ts` measures
// properly and prints the numbers. If it fails after a balance change, refit
// the threats in `defs/enemies.ts`.

const env = import.meta.env as Readonly<Record<string, string | undefined>>;
const TRIES = Number(env.FIGHT_TRIES ?? 6);
const ENDLESS = 1e6;

const group = (at: number, ...enemies: EnemyDef[]): SpawnGroupDef => ({
  at,
  enemies,
  from: enemies.length > 2 ? 'spread' : 'one-gate',
});
const FIGHTS: Readonly<Record<string, LineupDef>> = {
  '2 light': [group(0, LIGHT, LIGHT)],
  '3 light, 1 light': [group(0, LIGHT, LIGHT, LIGHT), group(6, LIGHT)],
  heavy: [group(0, HEAVY)],
  '2 scouts, heavy, light': [group(0, SCOUT_CAR, SCOUT_CAR), group(6, HEAVY), group(10, LIGHT)],
  'heavy, 2 light, 2 scouts': [
    group(0, HEAVY),
    group(8, LIGHT, LIGHT),
    group(16, SCOUT_CAR, SCOUT_CAR),
  ],
};

/**
 * Fights with men on foot are played by the pilot who aims like a person, whom
 * tanks cost about this many times their score (T-186).
 */
const SHAKY_COST = 1.45;
const ON_FOOT: Readonly<Record<string, LineupDef>> = {
  '2 light, for comparison': [group(0, LIGHT, LIGHT)],
  '2 rifle squads': [group(0, RIFLE_SQUAD, RIFLE_SQUAD)],
  '2 rocket teams': [group(0, ROCKET_TEAM, ROCKET_TEAM)],
  '2 machine guns': [group(0, GUN_SQUAD, GUN_SQUAD)],
  '2 flame squads': [group(0, FLAME_SQUAD, FLAME_SQUAD)],
  'heavy, rifle squad': [group(0, HEAVY), group(8, RIFLE_SQUAD)],
};

describe('soak: the difficulty score matches what fights cost', () => {
  it.each(Object.entries(FIGHTS))(
    '%s',
    (name, lineup) => compare(name, lineup, 'hunter', 1),
    600_000,
  );

  it.each(Object.entries(ON_FOOT))(
    '%s',
    (name, lineup) => compare(name, lineup, 'shaky', SHAKY_COST),
    600_000,
  );
});

/** Holds a fight's average damage to its score, times what this pilot pays over it. */
async function compare(
  name: string,
  lineup: LineupDef,
  pilot: PilotKind,
  cost: number,
): Promise<void> {
  let total = 0;
  for (let seed = 1; seed <= TRIES; seed++) {
    total += await damageTaken(lineup, seed, pilot);
  }
  const measured = total / TRIES / cost;
  // Rooms whose enemies stand in them as the doors shut fight them all at once.
  const score = fightScore(ROOM_RUN.arrival === 'inRoom' ? allAtOnce(lineup) : lineup);
  if (env.FIGHT_TRIES !== undefined) {
    console.log(`${name}: score ${score.toFixed(0)}, measured ${measured.toFixed(0)}`);
  }
  // Single tries differ by half; more of them may be held to less.
  const slack = TRIES >= 30 ? 0.3 : 0.5;
  expect(Math.abs(measured - score)).toBeLessThan(8 + slack * score);
}

/** Plays one fight in a floor of one room, by a pilot who can't be destroyed. */
async function damageTaken(lineup: LineupDef, seed: number, kind: PilotKind): Promise<number> {
  const floor = generateFloor(new Rng(seed * 7919), { ...ROOM_FLOOR, rooms: 2 }, NAV_GRID);
  const mode = new RoomClearMode(
    { ...ROOM_RUN, player: { ...ROOM_RUN.player, health: ENDLESS } },
    floor,
    { playerId: 1, fight: lineup },
  );
  const physics = await RapierPhysicsWorld.create();
  const sim = new Simulation({ seed, physics, arena: floor.arena, mode });
  const pilot = createPilot(kind, seed);
  const explore = createExplorer();
  const player = (): Vehicle | undefined =>
    sim.world.ofType(Vehicle).find((vehicle) => vehicle.faction === 'player');
  try {
    for (let tick = 0; tick < 4 * 60 * 60 && mode.outcome === undefined; tick++) {
      const tank = player();
      if (tank === undefined) {
        break;
      }
      const command =
        mode.status.phase === 'exploring'
          ? explore(sim, { floor: mode.floor, clearedRooms: mode.status.clearedRooms }, tank)
          : pilot.decide(tick, tank, sim.queries);
      sim.tick(new Map([[1, command]]));
      sim.events.flush();
    }
    return ENDLESS - (player()?.health.current ?? 0);
  } finally {
    sim.dispose();
  }
}
