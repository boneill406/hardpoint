import { describe, expect, it } from 'vitest';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { ArenaDef } from '../../../src/sim/arena/ArenaDef';
import { Prop } from '../../../src/sim/arena/Prop';
import { ALLIES } from '../../../src/sim/defs/allies';
import { SLICE_ARENA } from '../../../src/sim/defs/arenas';
import { WAVE_MAP_NAMES, WAVE_MAPS } from '../../../src/sim/defs/waveMaps';
import { openGround } from '../../../src/sim/modes/openGround';
import { CARDS } from '../../../src/sim/defs/cards';
import { PLAYER_TANK } from '../../../src/sim/defs/vehicles';
import { AUTOCANNON, GRENADE_LAUNCHER } from '../../../src/sim/defs/weapons';
import { playerVehicleById } from '../../../src/sim/defs/playerVehicles';
import { armedVehicle } from '../../../src/sim/vehicles/armedVehicle';
import { cardApplies, cardAt } from '../../../src/sim/modes/boons';
import type { CardDef } from '../../../src/sim/modes/CardDef';
import type { GameMode, ModeContext } from '../../../src/sim/modes/GameMode';
import { Team } from '../../../src/sim/modes/Team';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { Vehicle } from '../../../src/sim/vehicles/Vehicle';

/** A mode that only hands out its context, so a test can drive a `Team` inside a real world. */
class Probe implements GameMode {
  context: ModeContext | undefined;
  readonly outcome = undefined;
  start(context: ModeContext): void {
    this.context = context;
  }
  update(context: ModeContext): void {
    this.context = context;
  }
}

async function world(
  arena: ArenaDef = SLICE_ARENA,
): Promise<{ sim: Simulation; context: ModeContext }> {
  const probe = new Probe();
  const physics = await RapierPhysicsWorld.create();
  const sim = new Simulation({ seed: 1, physics, arena, mode: probe });
  if (probe.context === undefined) {
    throw new Error('no context');
  }
  return { sim, context: probe.context };
}

const card = (id: string): CardDef => {
  const found = CARDS.find((candidate) => candidate.id === id);
  if (found === undefined) {
    throw new Error(`no card ${id}`);
  }
  return cardAt(found, 1);
};

const start = SLICE_ARENA.playerStart;

describe('Team', () => {
  it('a player brings their own vehicle: it stands where their tank stood, and they come back in it', async () => {
    const { sim, context } = await world();
    const team = new Team(PLAYER_TANK, [1, 2], undefined);
    team.seatAll(context, start);
    const [, tank] = team.standing(context);
    const scout = armedVehicle(playerVehicleById('scout')?.vehicle ?? PLAYER_TANK, {
      main: 'heavy-mg',
    });
    team.drive(context, 2, scout);
    const [first, second] = team.standing(context);
    expect(first?.def).toBe(PLAYER_TANK);
    expect(second?.def).toBe(scout);
    expect(sim.world.get(tank?.id ?? -1)).toBeUndefined();
    const at = tank?.transform.position;
    expect(at && second?.transform.position.distanceTo(at)).toBeLessThan(1);
    sim.world.remove(second?.id ?? -1);
    sim.tick(new Map());
    team.seatAll(context, start);
    expect(team.standing(context)[1]?.def).toBe(scout);
    sim.dispose();
  });

  it("raises a player's armor and swaps their gun now, and keeps both when they come back", async () => {
    const { sim, context } = await world();
    const team = new Team(PLAYER_TANK, [1, 2], undefined);
    team.seatAll(context, start);
    const [first] = team.standing(context);
    first?.health.damage(30);
    team.playCard(context, 1, card('armor'), start);
    team.playCard(context, 1, card('autocannon'), start);
    expect(first?.health.max).toBeCloseTo(110);
    expect(first?.health.current).toBeCloseTo(80); // what was missing stays missing
    expect(first?.mounts.find((m) => m.hardpoint.id === 'main')?.weapon.def.name).toBe(
      AUTOCANNON.name,
    );
    if (first !== undefined) {
      sim.world.remove(first.id);
    }
    sim.tick(new Map());
    team.seatAll(context, start);
    const back = team.standing(context).find((v) => v.id !== team.standing(context)[1]?.id);
    expect(back?.health.max).toBeCloseTo(110);
    expect(back?.mounts.find((m) => m.hardpoint.id === 'main')?.weapon.def.name).toBe(
      AUTOCANNON.name,
    );
    // The other player's tank is untouched.
    expect(team.tankOf(2)).toBe(PLAYER_TANK);
  });

  it('brings in a unit for a squad card, and toughens every ally for field armor', async () => {
    const { context } = await world();
    const team = new Team(PLAYER_TANK, [1], undefined);
    team.seatAll(context, start);
    team.playCard(context, 1, card('squad-rifles'), start);
    expect(team.allyGroups).toHaveLength(1);
    const members = team.allyVehicles(context);
    const before = members.map((member) => member.health.max);
    team.playCard(context, 1, card('ally-armor'), start);
    members.forEach((member, i) => expect(member.health.max).toBeCloseTo((before[i] ?? 0) * 1.15));
    team.playCard(context, 1, card('ally-tank'), start);
    const tank = team.allyVehicles(context).find((v) => v.def.name !== members[0]?.def.name);
    expect(tank).toBeInstanceOf(Vehicle);
    expect(tank && tank.health.max / tank.def.health).toBeCloseTo(1.15);
  });

  it("keeps a player's picked gun through their cards and when they come back, and offers cards for it", async () => {
    const { sim, context } = await world();
    const team = new Team(PLAYER_TANK, [1], undefined);
    team.seatAll(context, start);
    const tank = team.standing(context)[0];
    if (tank === undefined) {
      throw new Error('no tank');
    }
    const mainOf = (vehicle: Vehicle | undefined): string | undefined =>
      vehicle?.mounts.find((m) => m.hardpoint.id === 'main')?.weapon.def.name;
    // The picker's refit, as the simulation hands it to the team.
    tank.refit('main', team.fitting(tank.id, 'main', GRENADE_LAUNCHER));
    expect(cardApplies(card('grenade-launcher'), team.tankOf(1))).toBe(false);
    team.playCard(context, 1, card('armor'), start);
    team.playCard(context, 1, card('reload'), start);
    expect(mainOf(tank)).toBe(GRENADE_LAUNCHER.name);
    sim.world.remove(tank.id);
    sim.tick(new Map());
    team.seatAll(context, start);
    expect(mainOf(team.standing(context)[0])).toBe(GRENADE_LAUNCHER.name);
    // Someone else's vehicle is fitted as asked, and kept by no one.
    expect(team.fitting(999, 'main', AUTOCANNON)).toBe(AUTOCANNON);
  });
});

describe('Team: where allies are put down', () => {
  it.each(WAVE_MAP_NAMES)(
    'on %s, players and allies of every tier stand on open floor inside the walls',
    async (map) => {
      const arena = WAVE_MAPS[map];
      const { sim, context } = await world(arena);
      for (let run = 0; run < 12; run++) {
        const team = new Team(PLAYER_TANK, [1, 2], ALLIES);
        team.seatAll(context, arena.playerStart);
        team.reinforce(context, 1 + (run % 4), arena.playerStart);
        const units = context.world.ofType(Vehicle);
        expect(units.length).toBeGreaterThan(2);
        const open = openGround(context.arena, context.world.ofType(Prop), []);
        const misplaced = units.filter((unit) => !open(unit.transform.position));
        expect(misplaced.map((unit) => [unit.def.name, unit.transform.position])).toEqual([]);
        units.forEach((unit) => context.world.remove(unit.id));
      }
      sim.dispose();
    },
  );
});
