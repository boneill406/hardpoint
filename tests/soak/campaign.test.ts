import { describe, expect, it } from 'vitest';
import { generateFloor } from '../../src/sim/arena/generateFloor';
import { Rng } from '../../src/sim/core/Rng';
import { Simulation } from '../../src/sim/core/Simulation';
import { NAV_GRID } from '../../src/sim/defs/ai';
import { ALLIES } from '../../src/sim/defs/allies';
import { CAMPAIGN, CAMPAIGN_FLOOR } from '../../src/sim/defs/campaign';
import { CampaignMode, type CampaignDoors } from '../../src/sim/modes/CampaignMode';
import { RapierPhysicsWorld } from '../../src/sim/physics/RapierPhysicsWorld';
import { Vehicle } from '../../src/sim/vehicles/Vehicle';
import { TestBench } from '../../src/sim/debug/TestBench';
import { createExplorer } from './explorer';
import { createPilot } from './pilots';

// Whole campaigns, room by room, five waves each, by a pilot who can't be
// destroyed, with allies: every room must be reachable and winnable, and no
// one may be outside the room being fought over. In `npm test`, a floor of
// three rooms; `CAMPAIGN_SEEDS=4 npx vitest run tests/soak/campaign.test.ts`
// plays whole floors of ten (about 2 min each); `CAMPAIGN_DOORS=open` with open doors.

const env = import.meta.env as Readonly<Record<string, string | undefined>>;
const WHOLE = env.CAMPAIGN_SEEDS !== undefined;
const SEEDS = Array.from({ length: Number(env.CAMPAIGN_SEEDS ?? 1) }, (_, i) => i + 1);
const PLAN = WHOLE ? CAMPAIGN_FLOOR : { ...CAMPAIGN_FLOOR, rooms: 3 };
const MAX_TICKS = 60 * 60 * 60;

const RULES: readonly CampaignDoors[] = WHOLE
  ? [env.CAMPAIGN_DOORS === 'open' ? 'open' : 'shut']
  : ['shut', 'open'];
const CASES = RULES.flatMap((doors) => SEEDS.map((seed) => [seed, doors] as const));

describe('soak: whole campaigns', () => {
  it.each(CASES)(
    'seed %i, doors %s: every room can be reached and held',
    async (seed, doors) => {
      const floor = generateFloor(new Rng(seed), PLAN, NAV_GRID);
      const tough = { ...CAMPAIGN.player, health: 1e9 };
      const mode = new CampaignMode({ ...CAMPAIGN, player: tough }, floor, {
        playerId: 1,
        allies: ALLIES,
        doors,
      });
      const physics = await RapierPhysicsWorld.create();
      const bench = new TestBench({ gates: CAMPAIGN, waves: mode, cards: mode });
      const sim = new Simulation({ seed, physics, arena: floor.arena, mode, bench });
      const picks = new Rng(seed * 7 + 1);
      const played: string[] = [];
      const pilot = createPilot('hunter', seed);
      const explore = createExplorer();
      const problems: string[] = [];
      let tick = 0;
      try {
        for (; tick < MAX_TICKS && mode.outcome === undefined; tick++) {
          const player = sim.world
            .ofType(Vehicle)
            .find((vehicle) => vehicle.faction === 'player' && vehicle.piloted);
          if (player === undefined) {
            break;
          }
          const map = mode.mapStatus;
          const between = map.phase === 'exploring';
          const command = between
            ? explore(sim, { floor, clearedRooms: map.clearedRooms }, player)
            : pilot.decide(tick, player, sim.queries);
          // Cards: a different one each time, so every kind is played.
          const offer = mode.status.offers.find((o) => o.player === 1 && o.picked === undefined);
          const pick = offer?.cards[picks.int(0, offer.cards.length - 1)];
          if (pick !== undefined) {
            played.push(pick.id);
          }
          const actions =
            pick === undefined ? [] : [{ kind: 'pickCard', player: 1, card: pick.id } as const];
          sim.tick(new Map([[1, command]]), actions);
          const after = mode.mapStatus;
          // With doors open, the fight may spread over every room held.
          if (after.phase === 'fighting' && doors === 'shut') {
            const room = floor.rooms[after.room];
            const here = sim.world.ofType(Vehicle).filter((v) => !sim.world.isRemoving(v.id));
            for (const vehicle of here) {
              const { x, z } = vehicle.transform.position.sub(
                room?.center ?? player.transform.position,
              );
              if (Math.abs(x) > PLAN.room.width / 2 || Math.abs(z) > PLAN.room.depth / 2) {
                problems.push(`tick ${tick}: ${vehicle.def.name} outside room ${after.room}`);
              }
            }
          }
          sim.events.flush();
        }
      } finally {
        sim.dispose();
      }
      expect(problems.slice(0, 5)).toEqual([]);
      expect(mode.status).toMatchObject({ phase: 'victory', conquered: mode.status.fights });
      expect(played).toHaveLength(mode.status.fights - 1); // a card after every room but the last
      if (WHOLE) {
        console.log(
          `seed ${seed}: ${(tick / 3600).toFixed(1)} min of play; cards ${played.join(', ')}`,
        );
      }
    },
    WHOLE ? 600_000 : 120_000,
  );
});
