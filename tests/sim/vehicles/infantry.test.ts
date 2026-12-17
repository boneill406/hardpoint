import { describe, expect, it } from 'vitest';
import type { ArenaDef } from '../../../src/sim/arena/ArenaDef';
import type { WeaponDef } from '../../../src/sim/combat/WeaponDef';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { angleDelta } from '../../../src/sim/core/angles';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { RIFLE_AI } from '../../../src/sim/defs/ai';
import { FLAME_SQUAD, GUN_SQUAD, RIFLE_SQUAD, ROCKET_TEAM } from '../../../src/sim/defs/enemies';
import { FLAME_SOLDIER, RIFLEMAN } from '../../../src/sim/defs/infantry';
import { Squad } from '../../../src/sim/ai/Squad';
import { placeEnemy } from '../../../src/sim/modes/placeEnemy';
import type { EnemyDef } from '../../../src/sim/modes/WaveDef';
import { aiDebugOf } from '../../../src/sim/vehicles/controllers/AiDebug';
import { INSURGENT_TANK, PLAYER_TANK } from '../../../src/sim/defs/vehicles';
import {
  EMP_LAUNCHER,
  HEAVY_ROCKET,
  LIGHT_CANNON,
  MACHINE_GUN,
  MINE_LAYER,
} from '../../../src/sim/defs/weapons';
import { Hazard } from '../../../src/sim/hazards/Hazard';
import { Mine } from '../../../src/sim/hazards/Mine';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import type { Controller } from '../../../src/sim/vehicles/controllers/Controller';
import { InfantryController } from '../../../src/sim/vehicles/controllers/InfantryController';
import type { Faction } from '../../../src/sim/vehicles/Faction';
import { Vehicle } from '../../../src/sim/vehicles/Vehicle';
import { IDLE_COMMAND, type VehicleCommand } from '../../../src/sim/vehicles/VehicleCommand';
import type { VehicleDef } from '../../../src/sim/vehicles/VehicleDef';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';
import { drive } from './testVehicles';

const OPEN: ArenaDef = {
  name: 'Field',
  width: 50,
  depth: 50,
  wall: { thickness: 1, height: 2 },
  playerStart: { position: Vec2.ZERO, heading: 0 },
  gates: [],
  pillars: [],
  crates: [],
};

interface Field {
  readonly sim: Simulation;
  readonly hits: SimEvents['Hit'][];
  readonly shots: SimEvents['ShotFired'][];
  readonly add: (
    def: VehicleDef,
    faction: Faction,
    at: Vec2,
    how?: VehicleCommand | Controller,
  ) => Vehicle;
  readonly run: (ticks: number, each?: () => void) => void;
}

async function field(arena: Partial<ArenaDef> = {}): Promise<Field> {
  const sim = new Simulation({
    seed: 1,
    physics: await RapierPhysicsWorld.create(),
    arena: { ...OPEN, ...arena },
  });
  const hits: SimEvents['Hit'][] = [];
  const shots: SimEvents['ShotFired'][] = [];
  sim.events.on('Hit', (hit) => hits.push(hit));
  sim.events.on('ShotFired', (shot) => shots.push(shot));
  return {
    sim,
    hits,
    shots,
    add: (def, faction, at, how = IDLE_COMMAND) => {
      const vehicle = createVehicle(def, {
        transform: { position: at, heading: 0 },
        faction,
        controller: 'decide' in how ? how : new ScriptedController(() => how),
      });
      sim.world.add(vehicle);
      return vehicle;
    },
    run: (ticks, each) => {
      for (let i = 0; i < ticks; i++) {
        sim.tick(new Map());
        sim.events.flush();
        each?.();
      }
    },
  };
}

/** The player's tank firing `weapon` from its main mount at `aim` the whole time. */
function shooter(weapon: WeaponDef): VehicleDef {
  return { ...PLAYER_TANK, maxRecoil: 'high', loadout: { main: { ...weapon, spread: 0 } } };
}
const fireAt = (aimPoint: Vec2): VehicleCommand => ({
  ...IDLE_COMMAND,
  aimPoint,
  firePrimary: true,
});

describe('shooting soldiers', () => {
  const ahead = new Vec2(0, 10);
  /** Three in a row, one behind the other, and a tank behind them. */
  async function column(weapon: WeaponDef): Promise<Field & { fallen: () => number }> {
    const made = await field();
    const men = [8, 10, 12].map((z) => made.add(RIFLEMAN, 'insurgent', new Vec2(0, z)));
    made.add(INSURGENT_TANK, 'insurgent', new Vec2(0, 16));
    made.add(shooter(weapon), 'player', Vec2.ZERO, fireAt(new Vec2(0, 16)));
    return {
      ...made,
      fallen: () => men.filter(({ id }) => made.sim.world.get(id) === undefined).length,
    };
  }

  it('a shell goes through all of them and hits the tank behind at full strength', async () => {
    const { run, hits, fallen, sim } = await column(LIGHT_CANNON);
    run(30);
    expect(fallen()).toBe(3);
    const tank = sim.world.ofType(Vehicle).find(({ def }) => def === INSURGENT_TANK);
    const hit = hits.find(({ target }) => target === tank?.id);
    expect(hit?.damage).toBeCloseTo(LIGHT_CANNON.damage * 1.5); // from behind: it faces away
  });

  it('a machine gun bullet stops at the first', async () => {
    const { run, fallen, hits } = await column(MACHINE_GUN);
    while (fallen() === 0) run(1);
    expect(new Set(hits.map(({ target }) => target)).size).toBe(1);
  });

  it('a rocket goes off on the first and catches those near him', async () => {
    const { add, run, sim } = await field();
    const men = [-1, 0, 1].map((x) => add(RIFLEMAN, 'insurgent', new Vec2(x, 10)));
    add(shooter(HEAVY_ROCKET), 'player', Vec2.ZERO, fireAt(ahead));
    run(90);
    expect(men.filter(({ id }) => sim.world.get(id) !== undefined)).toEqual([]);
  });

  it('a blast that just misses keeps him down for a moment', async () => {
    const { add, run, sim } = await field();
    const { splash, deploy } = MINE_LAYER;
    if (splash === undefined || deploy === undefined) throw new Error('No mine');
    const near = add(RIFLEMAN, 'insurgent', new Vec2(splash.radius + 0.6, 0));
    const far = add(RIFLEMAN, 'insurgent', new Vec2(splash.radius + 3, 0));
    const mine = new Mine(deploy.mine, 'player', { splash, weapon: MINE_LAYER.name });
    sim.world.add(new Hazard(Vec2.ZERO, 99, mine));
    mine.trip();
    run(3);
    expect(near.pinned).toBe(true);
    expect(far.pinned).toBe(false);
  });

  it("his own side's shots hit him like anyone's", async () => {
    const { add, run, hits } = await field();
    const man = add(RIFLEMAN, 'insurgent', new Vec2(0, 5));
    add(shooter(LIGHT_CANNON), 'insurgent', Vec2.ZERO, fireAt(ahead));
    run(30);
    expect(hits.some(({ target, destroyed }) => target === man.id && destroyed)).toBe(true);
  });

  it('a flamer shot down goes up, taking the man beside him and singeing a tank', async () => {
    const { add, run, hits, sim } = await field();
    const blasts: string[] = [];
    sim.events.on('Explosion', ({ weapon }) => blasts.push(weapon));
    add(FLAME_SOLDIER, 'insurgent', new Vec2(0, 8));
    const mate = add(RIFLEMAN, 'insurgent', new Vec2(0.9, 8));
    const far = add(RIFLEMAN, 'insurgent', new Vec2(6, 8));
    const tank = add(INSURGENT_TANK, 'insurgent', new Vec2(-2, 8));
    add(shooter(MACHINE_GUN), 'player', Vec2.ZERO, fireAt(new Vec2(0, 8)));
    run(90);
    expect(blasts).toEqual(['Fuel tank']);
    const fuel = hits.filter(({ weapon }) => weapon === 'Fuel tank');
    expect(fuel.find(({ target }) => target === mate.id)?.destroyed).toBe(true);
    const singed = fuel.find(({ target }) => target === tank.id);
    expect(singed?.destroyed).toBe(false);
    expect(tank.burning.active).toBe(true);
    expect(fuel.some(({ target }) => target === far.id)).toBe(false);
  });

  it('nobody hides behind a soldier: he blocks no sight', async () => {
    const { add, run, sim } = await field();
    const viewer = add(PLAYER_TANK, 'player', Vec2.ZERO);
    add(RIFLEMAN, 'insurgent', new Vec2(0, 5));
    const tank = add(INSURGENT_TANK, 'insurgent', ahead);
    run(1);
    const sight = { viewer: viewer.id, target: tank.id };
    expect(sim.queries.lineOfSight(Vec2.ZERO, ahead, sight)).toBe(true);
  });
});

describe('driving through soldiers', () => {
  const start = new Vec2(0, -6);

  it('an enemy tank is not slowed, hurts nobody, and the soldier ends up beside its path', async () => {
    const alone = await field();
    const free = alone.add(PLAYER_TANK, 'player', start, drive(1));
    alone.run(150);
    const { add, run, hits } = await field();
    const soldier = add(RIFLEMAN, 'insurgent', new Vec2(0.2, 2));
    const tank = add(PLAYER_TANK, 'player', start, drive(1));
    run(150);
    expect(tank.transform.position.z).toBeCloseTo(free.transform.position.z, 6);
    expect(hits).toEqual([]);
    expect(Math.abs(soldier.transform.position.x)).toBeGreaterThan(1);
  });

  it('pins it: no moving or firing until it gets up again', async () => {
    const { add, run, shots } = await field();
    const soldier = add(RIFLEMAN, 'insurgent', new Vec2(0.2, 2), fireAt(new Vec2(0, 20)));
    const tank = add(PLAYER_TANK, 'player', start, drive(1));
    while (!soldier.pinned) run(1);
    let pinnedTicks = 0;
    let firedDown = 0;
    while (soldier.pinned && pinnedTicks < 600) {
      shots.length = 0;
      run(1);
      pinnedTicks++;
      // Back up on this very tick, he may shoot.
      firedDown += soldier.pinned ? shots.length : 0;
    }
    expect(firedDown).toBe(0);
    expect(pinnedTicks).toBeGreaterThanOrEqual((RIFLEMAN.infantry?.pinSeconds ?? 0) * 60 - 1);
    expect(tank.transform.position.z).toBeGreaterThan(5);
    run(90);
    expect(shots.length).toBeGreaterThan(0);
  });

  it('its own tanks only make it step aside', async () => {
    const { add, run } = await field();
    const soldier = add(RIFLEMAN, 'insurgent', new Vec2(0.2, 2));
    add(INSURGENT_TANK, 'insurgent', start, drive(1));
    let pinned = false;
    run(240, () => (pinned ||= soldier.pinned));
    expect(pinned).toBe(false);
    expect(Math.abs(soldier.transform.position.x)).toBeGreaterThan(1);
  });

  it('a gun barrel swings over soldiers instead of stopping against them', async () => {
    const { add, run } = await field();
    add(RIFLEMAN, 'insurgent', new Vec2(2, 0));
    const tank = add(PLAYER_TANK, 'player', Vec2.ZERO, {
      ...IDLE_COMMAND,
      aimPoint: new Vec2(0, -10),
    });
    run(240);
    expect(Math.abs(tank.turret.heading)).toBeCloseTo(Math.PI, 2);
  });

  it('a wall stops him', async () => {
    const { add, run } = await field();
    const walker = add(RIFLEMAN, 'insurgent', Vec2.ZERO, { ...IDLE_COMMAND, move: new Vec2(0, 1) });
    run(900);
    expect(walker.transform.position.z).toBeCloseTo(25 - RIFLEMAN.hull.width / 2, 1);
  });
});

describe('what soldiers shrug off', () => {
  it('a mine waits for a tank, but its blast still hurts them', async () => {
    const { add, run, sim, hits } = await field();
    const { splash, deploy } = MINE_LAYER;
    if (splash === undefined || deploy === undefined) throw new Error('No mine');
    const soldier = add(RIFLEMAN, 'insurgent', Vec2.ZERO);
    const mine = new Mine(deploy.mine, 'player', { splash, weapon: MINE_LAYER.name });
    sim.world.add(new Hazard(new Vec2(0.5, 0), 99, mine));
    run(180);
    expect(hits).toEqual([]);
    mine.trip();
    run(2);
    expect(sim.world.get(soldier.id)).toBeUndefined();
  });

  it('an EMP does nothing to them', async () => {
    const { add, run, sim } = await field();
    const soldier = add(RIFLEMAN, 'insurgent', new Vec2(0, 8));
    const bursts: number[] = [];
    sim.events.on('EmpBurst', ({ struck }) => bursts.push(struck.length));
    add({ ...PLAYER_TANK, loadout: { rear: EMP_LAUNCHER } }, 'player', Vec2.ZERO, {
      ...IDLE_COMMAND,
      aimPoint: new Vec2(0, 8),
      fireUtility: true,
    });
    run(150);
    expect(bursts[0]).toBe(0);
    expect(soldier.disabled.active).toBe(false);
  });
});

describe('a squad at war', () => {
  const place = (made: Field, squad: EnemyDef, at: Vec2): Vehicle[] =>
    placeEnemy(squad, { position: at, heading: Math.PI }).map((man) => {
      made.sim.world.add(man);
      return man;
    });
  const stateOf = (man: Vehicle): string => aiDebugOf(man.controller)?.state ?? '';

  it('soldiers fight from places of their own, close to their team, and the two teams from different sides', async () => {
    const made = await field();
    const men = place(made, RIFLE_SQUAD, new Vec2(0, 20));
    const tank = made.add({ ...PLAYER_TANK, health: 1000 }, 'player', new Vec2(0, -5));
    const teams = [men.slice(0, 3), men.slice(3)];
    let apart = 0;
    let widest = 0;
    let moved = 0;
    made.run(60 * 25, () => {
      const at = men.map((man) => man.transform.position);
      for (const team of teams) {
        const places = team.map((man) => man.transform.position);
        widest = Math.max(widest, ...places.flatMap((a) => places.map((b) => a.distanceTo(b))));
      }
      const round = at.map((place) => place.sub(tank.transform.position).heading());
      apart = Math.max(apart, ...round.map((h) => Math.abs(angleDelta(h, round[0] ?? 0))));
      const going = men.filter((man) => stateOf(man) === 'advance').length;
      if (going > 0 && going < men.length) moved++;
    });
    // Up to a leash either side of the team's ground, plus a bound to the next.
    expect(widest).toBeGreaterThan(2.5);
    expect(widest).toBeLessThan(RIFLE_AI.squad.leash * 2 + 8);
    expect(moved).toBeGreaterThan(60);
    expect(apart).toBeGreaterThan(Math.PI / 3);
  });

  it('they cover each other: once in position, someone is always shooting', async () => {
    const made = await field();
    const men = place(made, RIFLE_SQUAD, new Vec2(0, 14));
    made.add({ ...PLAYER_TANK, health: 1000 }, 'player', Vec2.ZERO);
    made.run(60 * 6);
    let quiet = 0;
    let longest = 0;
    made.run(60 * 25, () => {
      quiet = men.some((man) => stateOf(man) === 'engage') ? 0 : quiet + 1;
      longest = Math.max(longest, quiet);
    });
    expect(longest).toBeLessThan(60);
  });

  it('beside cover, they duck behind it and come up again', async () => {
    const made = await field({
      crates: [-4, -1.5, 1, 3.5].map((x) => ({
        center: new Vec2(x, 10),
        width: 1.4,
        depth: 1.4,
        heading: 0,
      })),
    });
    const men = place(made, RIFLE_SQUAD, new Vec2(0, 16));
    made.add(PLAYER_TANK, 'player', Vec2.ZERO);
    const ducked = new Set<number>();
    const cameBack = new Set<number>();
    made.run(60 * 30, () => {
      for (const man of men) {
        if (stateOf(man) === 'cover') ducked.add(man.id);
        if (stateOf(man) === 'engage' && ducked.has(man.id)) cameBack.add(man.id);
      }
    });
    expect(ducked.size).toBeGreaterThan(1);
    expect(cameBack.size).toBeGreaterThan(1);
  });

  it('one jumps out of the way of a tank coming at him before it gets there', async () => {
    const { add, run } = await field();
    const squad = new Squad(RIFLE_AI.squad);
    const man = add(
      RIFLEMAN,
      'insurgent',
      new Vec2(0.3, 8),
      new InfantryController(RIFLE_AI, squad),
    );
    add(PLAYER_TANK, 'player', Vec2.ZERO, drive(1));
    let pinned = false;
    let furthest = 0;
    run(150, () => {
      pinned ||= man.pinned;
      furthest = Math.max(furthest, Math.abs(man.transform.position.x));
    });
    expect(pinned).toBe(false);
    expect(furthest).toBeGreaterThan(1);
  });

  it.each([
    ['rifles', RIFLE_SQUAD, 'Rifle'],
    ['rocket team', ROCKET_TEAM, 'Shoulder rocket'],
    ['machine gun', GUN_SQUAD, 'Machine gun'],
    ['flame squad', FLAME_SQUAD, 'Flamethrower'],
  ])('the %s hurts a tank that ignores it, but not at once', async (_name, squad, weapon) => {
    const made = await field();
    place(made, squad, new Vec2(0, 14));
    const tank = made.add({ ...PLAYER_TANK, health: 1000 }, 'player', Vec2.ZERO);
    made.run(60 * 20);
    const taken = made.hits.filter(({ target }) => target === tank.id);
    expect(taken.some((hit) => hit.weapon === weapon)).toBe(true);
    const total = taken.reduce((sum, { damage }) => sum + damage, 0);
    expect(total).toBeGreaterThan(10);
    // The machine gunner's gun is as good as yours: don't sit still in front of it.
    expect(total).toBeLessThan(squad === GUN_SQUAD ? 170 : 90);
  });

  it('plays out the same twice', async () => {
    const play = async (): Promise<string> => {
      const made = await field();
      place(made, RIFLE_SQUAD, new Vec2(0, 15));
      place(made, ROCKET_TEAM, new Vec2(6, 15));
      const command = { ...fireAt(new Vec2(0, 20)), throttle: 0.6 };
      made.add(PLAYER_TANK, 'player', new Vec2(0, -8), command);
      made.run(900);
      return JSON.stringify(made.sim.snapshot());
    };
    expect(await play()).toBe(await play());
  });
});
