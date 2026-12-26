import { describe, expect, it } from 'vitest';
import type { ArenaDef } from '../../../src/sim/arena/ArenaDef';
import type { WeaponDef } from '../../../src/sim/combat/WeaponDef';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { angleDelta } from '../../../src/sim/core/angles';
import { PLAYER_SOLDIER } from '../../../src/sim/defs/playerSoldier';
import type { InfantryAiDef } from '../../../src/sim/ai/InfantryAiDef';
import { GUNNER_AI, INSURGENT_AI, RIFLE_AI } from '../../../src/sim/defs/ai';
import { FLAME_SQUAD, GUN_SQUAD, RIFLE_SQUAD, ROCKET_TEAM } from '../../../src/sim/defs/enemies';
import { FLAME_SOLDIER, MACHINE_GUNNER, RIFLEMAN } from '../../../src/sim/defs/infantry';
import { Squad } from '../../../src/sim/ai/Squad';
import { openGround } from '../../../src/sim/modes/openGround';
import { placeEnemy } from '../../../src/sim/modes/placeEnemy';
import { Prop } from '../../../src/sim/arena/Prop';
import type { EnemyDef } from '../../../src/sim/modes/WaveDef';
import { aiDebugOf } from '../../../src/sim/vehicles/controllers/AiDebug';
import { INSURGENT_TANK, PLAYER_TANK } from '../../../src/sim/defs/vehicles';
import {
  EMP_LAUNCHER,
  FLAME_PROJECTOR,
  FLAMETHROWER,
  HEAVY_ROCKET,
  LIGHT_CANNON,
  MACHINE_GUN,
  MINE_LAYER,
} from '../../../src/sim/defs/weapons';
import { Hazard } from '../../../src/sim/hazards/Hazard';
import { Mine } from '../../../src/sim/hazards/Mine';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import type { Controller } from '../../../src/sim/vehicles/controllers/Controller';
import { AiController } from '../../../src/sim/vehicles/controllers/AiController';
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

/** Stands there. */
const fireless = IDLE_COMMAND;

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

  /** A soldier who always, or never, jumps in time. */
  const nerve = (chance: number): VehicleDef => {
    const { infantry } = RIFLEMAN;
    if (infantry === undefined) throw new Error('A rifleman is a soldier');
    return { ...RIFLEMAN, infantry: { ...infantry, dive: { ...infantry.dive, chance } } };
  };
  const ahead = new Vec2(0.2, 2);

  it.each(['insurgent', 'player'] as const)(
    'a tank kills an %s soldier it catches, and is not slowed',
    async (side) => {
      const alone = await field();
      const free = alone.add(PLAYER_TANK, 'player', start, drive(1));
      alone.run(150);
      const { sim, add, run, hits } = await field();
      const man = add(nerve(0), side, ahead);
      const tank = add(PLAYER_TANK, 'player', start, drive(1));
      run(150);
      expect(tank.transform.position.z).toBeCloseTo(free.transform.position.z, 6);
      expect(hits).toHaveLength(1);
      expect(hits[0]).toMatchObject({ target: man.id, weapon: 'Run over', destroyed: true });
      expect(sim.world.get(man.id)).toBeUndefined();
    },
  );

  it('an invincible soldier (playtesting, ?invincible=on) is run over but stays in the fight', async () => {
    const { sim, add, run, hits } = await field();
    const man = add({ ...nerve(0), invincible: true }, 'player', ahead);
    add(PLAYER_TANK, 'player', start, drive(1));
    run(150);
    expect(hits[0]).toMatchObject({ target: man.id, weapon: 'Run over', destroyed: false });
    expect(sim.world.get(man.id)).toBe(man);
    expect(man.health.current).toBe(1);
  });

  it('one who jumps in time lands beside its path, unhurt', async () => {
    const { add, run, hits } = await field();
    const man = add(nerve(1), 'insurgent', ahead);
    const tank = add(PLAYER_TANK, 'player', start, drive(1));
    run(150);
    expect(tank.transform.position.z).toBeGreaterThan(5);
    expect(hits).toEqual([]);
    expect(Math.abs(man.transform.position.x)).toBeGreaterThan(1);
  });

  it('on the ground after a jump, he is caught by the next one', async () => {
    const { add, run, hits } = await field();
    const man = add(nerve(1), 'insurgent', ahead);
    add(PLAYER_TANK, 'player', start, drive(1));
    while (!man.pinned) run(1);
    run(40);
    const beside = man.transform.position.add(new Vec2(0, -2.2));
    add(PLAYER_TANK, 'player', beside, drive(1));
    run(60);
    expect(hits.some(({ target, destroyed }) => target === man.id && destroyed)).toBe(true);
  });

  it('a tank standing still hurts nobody', async () => {
    const { add, run, hits } = await field();
    add(nerve(0), 'insurgent', new Vec2(0, 1.4));
    add(PLAYER_TANK, 'player', Vec2.ZERO);
    run(60);
    expect(hits).toEqual([]);
  });

  it('jumping pins him: no moving or firing until he gets up again', async () => {
    const { add, run, shots } = await field();
    const man = add(nerve(1), 'insurgent', ahead, fireAt(new Vec2(0, 20)));
    add(PLAYER_TANK, 'player', start, drive(1));
    while (!man.pinned) run(1);
    let pinnedTicks = 0;
    let firedDown = 0;
    while (man.pinned && pinnedTicks < 600) {
      shots.length = 0;
      run(1);
      pinnedTicks++;
      // Back up on this very tick, he may shoot.
      firedDown += man.pinned ? shots.length : 0;
    }
    expect(firedDown).toBe(0);
    expect(pinnedTicks).toBeGreaterThanOrEqual((RIFLEMAN.infantry?.pinSeconds ?? 0) * 60 - 1);
    run(90);
    expect(shots.length).toBeGreaterThan(0);
  });

  it('a tank of his own side stops for one its crew can see', async () => {
    const { add, run, hits } = await field();
    const man = add(nerve(0), 'insurgent', new Vec2(0, 3));
    add(INSURGENT_TANK, 'insurgent', start, new AiController(INSURGENT_AI));
    add({ ...PLAYER_TANK, health: 1000 }, 'player', new Vec2(0, 22));
    run(60 * 10);
    expect(hits.filter(({ target, weapon }) => target === man.id && weapon === 'Run over')).toEqual(
      [],
    );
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

  it('soldiers fight from places of their own, close to their team, and never past your tank', async () => {
    const made = await field();
    const men = place(made, RIFLE_SQUAD, new Vec2(0, 20));
    const tank = made.add({ ...PLAYER_TANK, health: 1000 }, 'player', new Vec2(0, -5));
    const teams = [men.slice(0, 3), men.slice(3)];
    let widest = 0;
    let moved = 0;
    let furthest = Number.NEGATIVE_INFINITY;
    made.run(60 * 25, () => {
      for (const team of teams) {
        const places = team.map((man) => man.transform.position);
        widest = Math.max(widest, ...places.flatMap((a) => places.map((b) => a.distanceTo(b))));
      }
      const past = men.map((man) => tank.transform.position.z - man.transform.position.z);
      furthest = Math.max(furthest, ...past);
      const going = men.filter((man) => stateOf(man) === 'advance').length;
      if (going > 0 && going < men.length) moved++;
    });
    // Up to a leash either side of the team's ground, plus a bound to the next.
    expect(widest).toBeGreaterThan(2.5);
    expect(widest).toBeLessThan(RIFLE_AI.squad.leash * 2 + 8);
    expect(moved).toBeGreaterThan(60);
    // In contact from 21 u, they fight from their side of you (P2a); before, the flank team went round.
    expect(furthest).toBeLessThan(-RIFLE_AI.squad.minRange + 1);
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

  it('one walks out of the way of a tank creeping up on him', async () => {
    const { add, run, hits } = await field();
    const squad = new Squad(RIFLE_AI.squad);
    const man = add(
      RIFLEMAN,
      'insurgent',
      new Vec2(0.3, 5),
      new InfantryController(RIFLE_AI, squad),
    );
    add(PLAYER_TANK, 'player', Vec2.ZERO, drive(0.3));
    run(180);
    expect(hits.filter(({ target }) => target === man.id)).toEqual([]);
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

  it.each([
    ['napalm', FLAME_PROJECTOR],
    ['a flamethrower', FLAMETHROWER],
  ])('they keep out of %s', async (_name, weapon) => {
    const made = await field();
    const men = place(made, RIFLE_SQUAD, new Vec2(0, 18));
    // Sweeps the ground between them the whole time, without aiming at anyone.
    const sweep = new ScriptedController((tick) => fireAt(new Vec2(6 * Math.sin(tick / 40), 9)));
    made.add({ ...shooter(weapon), health: 1000 }, 'player', new Vec2(0, 2), sweep);
    made.run(60 * 20);
    expect(men.filter((man) => man.health.depleted)).toEqual([]);
  });

  it('one standing by fire as it is lit runs from it', async () => {
    const made = await field();
    const man = made.add(
      RIFLEMAN,
      'insurgent',
      new Vec2(2.2, 12),
      new InfantryController(RIFLE_AI, new Squad(RIFLE_AI.squad)),
    );
    const lob = fireAt(new Vec2(0, 12));
    made.add(shooter(FLAME_PROJECTOR), 'player', Vec2.ZERO, lob);
    const spots: Vec2[] = [];
    made.run(60 * 4, () => {
      for (const hazard of made.sim.world.ofType(Hazard)) spots.push(hazard.transform.position);
    });
    expect(spots.length).toBeGreaterThan(0);
    expect(man.health.depleted).toBe(false);
    const near = Math.min(...spots.map((spot) => spot.distanceTo(man.transform.position)));
    expect(near).toBeGreaterThan(0.9);
  });

  it('behind cover they stand flat against it, and come out no further than they must', async () => {
    const crates = [-4, 0, 4].map((x) => ({
      center: new Vec2(x, 12),
      width: 1.4,
      depth: 1.4,
    }));
    const made = await field({ crates });
    const men = place(made, RIFLE_SQUAD, new Vec2(0, 17));
    made.add({ ...PLAYER_TANK, health: 1000 }, 'player', Vec2.ZERO);
    const gapTo = (man: Vehicle): number =>
      Math.min(
        ...crates.map(({ center }) => {
          const { x, z } = man.transform.position.sub(center);
          return Math.hypot(Math.max(0, Math.abs(x) - 0.7), Math.max(0, Math.abs(z) - 0.7));
        }),
      );
    const gaps: number[] = [];
    const settled = new Map<number, number>();
    made.run(60 * 30, () => {
      for (const man of men) {
        // Settled there for half a second, not just arriving.
        const ticks = stateOf(man) === 'cover' ? (settled.get(man.id) ?? 0) + 1 : 0;
        settled.set(man.id, ticks);
        if (ticks > 30) gaps.push(gapTo(man));
      }
    });
    expect(gaps.length).toBeGreaterThan(60);
    expect(Math.max(...gaps)).toBeLessThan(0.45);
  });

  it('one behind a corner ducks when your gun comes round to him', async () => {
    const turnsOut = async (aim: 'at him' | 'away'): Promise<number> => {
      const made = await field({
        crates: [{ center: new Vec2(0, 12), width: 1.4, depth: 1.4 }],
      });
      const squad = new Squad(RIFLE_AI.squad);
      const man = made.add(
        RIFLEMAN,
        'insurgent',
        new Vec2(0, 14),
        new InfantryController(RIFLE_AI, squad),
      );
      const watch = new ScriptedController(() => ({
        ...IDLE_COMMAND,
        aimPoint: aim === 'at him' ? man.transform.position : new Vec2(0, -20),
      }));
      made.add({ ...PLAYER_TANK, health: 1000 }, 'player', Vec2.ZERO, watch);
      let exposed = 0;
      made.run(60 * 20, () => (exposed += stateOf(man) === 'engage' ? 1 : 0));
      return exposed;
    };
    expect(await turnsOut('at him')).toBeLessThan(0.6 * (await turnsOut('away')));
  });

  it('a rifleman fires short bursts and changes his magazine; a gunner holds on till his gun overheats', async () => {
    const longest = async (def: VehicleDef, ai: InfantryAiDef): Promise<number[]> => {
      const made = await field();
      const brain = new InfantryController(ai, new Squad(ai.squad));
      const man = made.add(def, 'insurgent', new Vec2(0, 12), brain);
      made.add({ ...PLAYER_TANK, health: 5000 }, 'player', Vec2.ZERO, fireless);
      const bursts = [0];
      let lastShot = 0;
      let spent = 0;
      let before = 0;
      made.run(60 * 15, () => {
        spent += man.gunSpent ? 1 : 0;
        if (made.shots.length > before) {
          const now = made.sim.tickCount;
          if (now - lastShot > 12) bursts.push(0);
          bursts[bursts.length - 1] = (bursts.at(-1) ?? 0) + 1;
          lastShot = now;
          before = made.shots.length;
        }
      });
      return [Math.max(...bursts), spent];
    };
    const [rifle = 0, changing = 0] = await longest(RIFLEMAN, RIFLE_AI);
    const [gun = 0, cooling = 0] = await longest(MACHINE_GUNNER, GUNNER_AI);
    expect(rifle).toBeLessThanOrEqual(4);
    expect(changing).toBeGreaterThan(0);
    expect(gun).toBeGreaterThan(20);
    expect(cooling).toBeGreaterThan(0);
  });

  it('seen on a long run, one breaks for the nearest cover on his way', async () => {
    const made = await field({
      crates: [
        { center: new Vec2(-3, 18), width: 1.4, depth: 1.4 },
        { center: new Vec2(0, 10), width: 1.4, depth: 1.4 },
      ],
    });
    const brain = new InfantryController(RIFLE_AI, new Squad(RIFLE_AI.squad));
    const man = made.add(RIFLEMAN, 'insurgent', new Vec2(-4, 23), brain);
    made.add({ ...PLAYER_TANK, health: 1000 }, 'player', Vec2.ZERO, fireless);
    let first: Vec2 | undefined;
    made.run(60 * 12, () => {
      if (stateOf(man) === 'cover') first ??= man.transform.position;
    });
    expect(first?.distanceTo(new Vec2(-3, 18))).toBeLessThan(2);
  });

  it('gets round a tank that parks across his way', async () => {
    const made = await field();
    const brain = new InfantryController(RIFLE_AI, new Squad(RIFLE_AI.squad));
    const man = made.add(RIFLEMAN, 'insurgent', new Vec2(0, 23), brain);
    made.add({ ...PLAYER_TANK, health: 1000 }, 'player', new Vec2(0, -20), fireless);
    made.run(60);
    const from = man.transform.position;
    const way = aiDebugOf(brain)?.spot?.sub(from).normalize() ?? Vec2.ZERO;
    // Turned so its long side is across the line he is walking.
    const tank = createVehicle(INSURGENT_TANK, {
      transform: { position: from.add(way.scale(2.2)), heading: way.heading() + Math.PI / 2 },
      faction: 'insurgent',
      controller: new ScriptedController(() => fireless),
    });
    made.sim.world.add(tank);
    made.run(60 * 5);
    expect(man.transform.position.sub(from).dot(way)).toBeGreaterThan(5);
  });

  it('napalm landing beside one makes him dive clear, and get up again', async () => {
    const made = await field();
    const man = made.add(RIFLEMAN, 'insurgent', new Vec2(1.7, 12));
    made.add(shooter(FLAME_PROJECTOR), 'player', Vec2.ZERO, {
      ...fireAt(new Vec2(0, 12)),
    });
    while (!man.pinned && made.sim.tickCount < 200) made.run(1);
    expect(man.pinned).toBe(true);
    expect(man.isLeaping).toBe(true);
    made.run(60);
    expect(man.transform.position.x).toBeGreaterThan(3);
    expect(man.pinned).toBe(false);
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

describe('contact: a squad never runs past you (P2a)', () => {
  const place = (made: Field, squad: EnemyDef, at: Vec2): Vehicle[] =>
    placeEnemy(squad, { position: at, heading: Math.PI }).map((man) => {
      made.sim.world.add(man);
      return man;
    });
  const stateOf = (man: Vehicle): string => aiDebugOf(man.controller)?.state ?? '';
  const squadOf = (man: Vehicle): Squad => (man.controller as InfantryController).squad;
  const alive = (made: Field, men: readonly Vehicle[]): Vehicle[] =>
    men.filter((man) => made.sim.world.get(man.id) !== undefined);
  const middle = (men: readonly Vehicle[]): Vec2 =>
    men
      .reduce((sum, man) => sum.add(man.transform.position), Vec2.ZERO)
      .scale(1 / Math.max(1, men.length));
  /** Runs until the squad is in contact; the tick it began. */
  const untilContact = (made: Field, squad: Squad, most: number): number => {
    while (!squad.inContact(made.sim.tickCount) && made.sim.tickCount < most) made.run(1);
    return made.sim.tickCount;
  };

  it('walking in from out of range, they stop and fire within 1 s of seeing your tank in range', async () => {
    const made = await field();
    // Abreast, 1.6 u apart, 22 to 24 u off: out of their range, and well off to the side of your gun.
    const squad = new Squad(RIFLE_AI.squad);
    const men = [-2, -1, 0, 1, 2].map((i) => {
      const brain = new InfantryController(RIFLE_AI, squad, i < 1 ? 'base' : 'flank');
      return made.add(RIFLEMAN, 'insurgent', new Vec2(16 + i * 1.13, 16.5 - i * 1.13), brain);
    });
    made.add({ ...PLAYER_TANK, health: 1000 }, 'player', Vec2.ZERO, fireless);
    const began = untilContact(made, squad, 60 * 10);
    expect(squad.inContact(began)).toBe(true);
    // Contact came when they were in range: before, they were walking.
    expect(men.some((man) => stateOf(man) === 'advance')).toBe(true);
    const from = men.map((man) => man.transform.position);
    const ids = new Set(men.map((man) => man.id));
    let fired = false;
    made.sim.events.on('ShotFired', ({ shooter }) => {
      if (ids.has(shooter)) fired = true;
    });
    made.run(60);
    expect(fired).toBe(true);
    // One in range stands where he is; one just out of it steps in to a place of his own, a few u.
    const moved = men.map((man, i) => man.transform.position.distanceTo(from[i] ?? Vec2.ZERO));
    expect(Math.min(...moved)).toBeLessThan(1);
    expect(Math.max(...moved)).toBeLessThan(3);
  });

  it('under your gun from beyond their range, they fight from near where they were', async () => {
    const made = await field();
    const men = place(made, RIFLE_SQUAD, new Vec2(0, 23));
    made.add({ ...PLAYER_TANK, health: 1000 }, 'player', Vec2.ZERO, {
      ...IDLE_COMMAND,
      aimPoint: new Vec2(0, 23),
    });
    const squad = squadOf(men[0] as Vehicle);
    const began = untilContact(made, squad, 60 * 10);
    expect(began).toBeLessThan(5);
    const teams = [men.slice(0, 3), men.slice(3)];
    const wereAt = teams.map((team) => middle(alive(made, team)));
    const { leash, contact } = RIFLE_AI.squad;
    const most = (contact?.reach ?? 0) + leash + 0.5;
    let furthest = 0;
    made.run(60 * 5, () => {
      teams.forEach((team, t) => {
        for (const man of alive(made, team)) {
          const spot = aiDebugOf(man.controller)?.spot;
          if (spot !== undefined) furthest = Math.max(furthest, spot.distanceTo(wereAt[t] ?? spot));
        }
      });
    });
    expect(made.sim.tickCount - began).toBe(60 * 5);
    expect(furthest).toBeGreaterThan(0);
    expect(furthest).toBeLessThan(most);
  });

  it('lasts while any of them sees you, and ends 5 s after none has', async () => {
    const made = await field();
    const men = place(made, RIFLE_SQUAD, new Vec2(0, 15));
    const tank = made.add({ ...PLAYER_TANK, health: 1000 }, 'player', Vec2.ZERO, fireless);
    const squad = squadOf(men[0] as Vehicle);
    untilContact(made, squad, 60);
    made.run(60 * 3);
    expect(squad.inContact(made.sim.tickCount)).toBe(true);
    // Gone from their sight altogether.
    made.sim.world.remove(tank.id);
    made.run(60 * 5 - 10);
    expect(squad.inContact(made.sim.tickCount)).toBe(true);
    made.run(20);
    expect(squad.inContact(made.sim.tickCount)).toBe(false);
  });
});

describe('arrival: spread out, into cover (P2b)', () => {
  /** A squad put down as a gate would: in ranks, on open ground. */
  const arrive = (made: Field, squad: EnemyDef, at: Vec2): Vehicle[] => {
    const { world, arena } = made.sim;
    const isOpen =
      arena === undefined
        ? undefined
        : openGround(arena, world.ofType(Prop), world.ofType(Vehicle));
    return placeEnemy(squad, { position: at, heading: Math.PI }, isOpen).map((man) => {
      world.add(man);
      return man;
    });
  };
  /** Ticks until every man has fired or is in cover (or is gone); Infinity if one never is. */
  const settled = (made: Field, men: readonly Vehicle[], most: number): number => {
    const done = new Set<number>();
    const ids = new Set(men.map((man) => man.id));
    made.sim.events.on('ShotFired', ({ shooter }) => {
      if (ids.has(shooter)) done.add(shooter);
    });
    for (let tick = 1; tick <= most; tick++) {
      made.run(1);
      for (const man of men) {
        const state = aiDebugOf(man.controller)?.state;
        const gone = made.sim.world.get(man.id) === undefined;
        if (gone || state === 'cover' || state === 'peek') done.add(man.id);
      }
      if (done.size === men.length) return tick;
    }
    return Number.POSITIVE_INFINITY;
  };
  const crates = [-4, 0, 4].map((x) => ({ center: new Vec2(x, 11), width: 1.2, depth: 1.2 }));

  it.each([
    ['riflemen', RIFLE_SQUAD],
    ['machine gunners', GUN_SQUAD],
    ['rockets', ROCKET_TEAM],
  ])(
    '%s arriving in sight of your tank: each fires or is in cover within 3 s',
    async (_, squad) => {
      for (const cover of [[], crates]) {
        const made = await field({ crates: cover });
        // Your gun off to one side: aimed at, they would step out of its way instead.
        const aside = { ...IDLE_COMMAND, aimPoint: new Vec2(20, 0) };
        made.add({ ...PLAYER_TANK, health: 1000 }, 'player', Vec2.ZERO, aside);
        const men = arrive(made, squad, new Vec2(0, 15));
        expect(settled(made, men, 60 * 3)).toBeLessThanOrEqual(60 * 3);
        made.sim.dispose();
      }
    },
  );
});

describe('bounding: one team moves while the other fires (P2c)', () => {
  const stateOf = (man: Vehicle): string => aiDebugOf(man.controller)?.state ?? '';
  const inPlace = (state: string): boolean => ['engage', 'peek', 'cover'].includes(state);
  const shooting = (state: string): boolean => state === 'engage' || state === 'peek';

  it('a man leaves his place only while one of the other team is shooting', async () => {
    const crates = [-5, -1.5, 2, 5.5].flatMap((x) => [
      { center: new Vec2(x, 9), width: 1.2, depth: 1.2 },
      { center: new Vec2(x + 1.5, 12), width: 1.2, depth: 1.2 },
    ]);
    const made = await field({ crates });
    const aside = { ...IDLE_COMMAND, aimPoint: new Vec2(20, 0) };
    made.add({ ...PLAYER_TANK, health: 1000 }, 'player', Vec2.ZERO, aside);
    const men = placeEnemy(RIFLE_SQUAD, { position: new Vec2(0, 16), heading: Math.PI });
    men.forEach((man) => made.sim.world.add(man));
    const teamOf = (man: Vehicle): string =>
      (man.controller as unknown as { readonly team: string }).team;
    let was = men.map(stateOf);
    const unguarded: string[] = [];
    let moves = 0;
    made.run(60 * 30, () => {
      const now = men.map(stateOf);
      men.forEach((man, i) => {
        if (!inPlace(was[i] ?? '') || now[i] !== 'advance') return;
        moves++;
        const theirs = men.filter(
          (other) => teamOf(other) !== teamOf(man) && made.sim.world.get(other.id) !== undefined,
        );
        const covered =
          theirs.length === 0 || theirs.some((other) => shooting(was[men.indexOf(other)] ?? ''));
        if (!covered) unguarded.push(`${made.sim.tickCount} ${man.id} from ${was[i]}`);
      });
      was = now;
    });
    expect(moves).toBeGreaterThan(3);
    expect(unguarded).toEqual([]);
  });
});

describe('shooting on the run (P2c)', () => {
  /** How far apart his shots go (rad): the widest pair, each measured from where he aimed. */
  const spreadOf = async (running: boolean): Promise<number> => {
    const made = await field();
    const aimPoint = new Vec2(0, 20);
    const man = made.add(
      RIFLEMAN,
      'insurgent',
      Vec2.ZERO,
      new ScriptedController((tick) => ({
        ...IDLE_COMMAND,
        aimPoint,
        firePrimary: true,
        // Back and forth across, flat out, a second each way.
        ...(running ? { move: new Vec2(Math.floor(tick / 60) % 2 === 0 ? 1 : -1, 0) } : {}),
      })),
    );
    const offsets: number[] = [];
    made.sim.events.on('ShotFired', ({ shooter, origin, heading }) => {
      if (shooter === man.id && made.sim.tickCount > 30) {
        offsets.push(angleDelta(aimPoint.sub(origin).heading(), heading));
      }
    });
    made.run(60 * 30);
    made.sim.dispose();
    expect(offsets.length).toBeGreaterThan(40);
    return Math.max(...offsets) - Math.min(...offsets);
  };

  it("a running soldier's shots spread about 2.5 times as wide as a standing one's", async () => {
    const standing = await spreadOf(false);
    const running = await spreadOf(true);
    expect(running / standing).toBeGreaterThan(2.1);
    expect(running / standing).toBeLessThan(2.9);
  });

  it('your own soldier pays the same for running and gunning', () => {
    expect(PLAYER_SOLDIER.infantry?.movingSpread).toEqual(RIFLEMAN.infantry?.movingSpread);
    expect(PLAYER_SOLDIER.infantry?.movingSpread?.times).toBe(2.5);
  });
});
