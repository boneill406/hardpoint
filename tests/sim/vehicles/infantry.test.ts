import { describe, expect, it } from 'vitest';
import type { ArenaDef } from '../../../src/sim/arena/ArenaDef';
import type { WeaponDef } from '../../../src/sim/combat/WeaponDef';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { RIFLE_AI } from '../../../src/sim/defs/ai';
import { RIFLE_SQUAD, SQUAD_RIFLES } from '../../../src/sim/defs/infantry';
import { INSURGENT_TANK, PLAYER_TANK } from '../../../src/sim/defs/vehicles';
import {
  EMP_LAUNCHER,
  HEAVY_CANNON,
  HEAVY_ROCKET,
  MACHINE_GUN,
  MINE_LAYER,
} from '../../../src/sim/defs/weapons';
import { Hazard } from '../../../src/sim/hazards/Hazard';
import { Mine } from '../../../src/sim/hazards/Mine';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import type { Controller } from '../../../src/sim/vehicles/controllers/Controller';
import { InfantryController } from '../../../src/sim/vehicles/controllers/InfantryController';
import type { Faction } from '../../../src/sim/vehicles/Faction';
import type { Infantry } from '../../../src/sim/vehicles/Infantry';
import type { Vehicle } from '../../../src/sim/vehicles/Vehicle';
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
const IN_SQUAD = RIFLE_SQUAD.infantry?.soldiers.length ?? 0;
const PER_SOLDIER = RIFLE_SQUAD.health / IN_SQUAD;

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

async function field(): Promise<Field> {
  const sim = new Simulation({
    seed: 1,
    physics: await RapierPhysicsWorld.create(),
    arena: OPEN,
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

function soldiers(squad: Vehicle): Infantry {
  if (squad.infantry === undefined) {
    throw new Error('Not a squad');
  }
  return squad.infantry;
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

describe('a squad on foot', () => {
  const ahead = new Vec2(0, 10);

  it('its def matches the circle its soldiers fill', async () => {
    const { add } = await field();
    expect(add(RIFLE_SQUAD, 'insurgent', ahead).hull.width).toBeCloseTo(RIFLE_SQUAD.hull.width, 2);
  });

  it('a direct hit fells one soldier, however big the shell', async () => {
    const { add, run, hits } = await field();
    const squad = add(RIFLE_SQUAD, 'insurgent', ahead);
    add(shooter(HEAVY_CANNON), 'player', Vec2.ZERO, fireAt(ahead));
    run(30);
    expect(hits.map((hit) => hit.damage)).toEqual([PER_SOLDIER]);
    expect(soldiers(squad).standing).toBe(IN_SQUAD - 1);
  });

  it('the machine gun wipes it out before a second cannon shell would be loaded twice over', async () => {
    const { add, run, sim } = await field();
    const squad = add(RIFLE_SQUAD, 'insurgent', ahead);
    add(shooter(MACHINE_GUN), 'player', Vec2.ZERO, fireAt(ahead));
    run(110);
    expect(sim.world.get(squad.id)).toBeUndefined();
  });

  it('a rocket landing on it catches the whole squad, not only the soldier it struck', async () => {
    const { add, run, hits, sim } = await field();
    const squad = add(RIFLE_SQUAD, 'insurgent', ahead);
    add(shooter(HEAVY_ROCKET), 'player', Vec2.ZERO, fireAt(ahead));
    run(90);
    expect(hits.some((hit) => hit.splash === true && hit.target === squad.id)).toBe(true);
    expect(sim.world.get(squad.id)).toBeUndefined();
  });

  it('closes in as soldiers fall, so a shot past the last one misses', async () => {
    const { add, run, hits } = await field();
    const squad = add(RIFLE_SQUAD, 'insurgent', ahead);
    squad.health.damage(PER_SOLDIER * (IN_SQUAD - 1));
    run(1);
    expect(soldiers(squad).standing).toBe(1);
    const beside = new Vec2(0.7, 0);
    add(shooter(MACHINE_GUN), 'player', beside, fireAt(beside.add(ahead)));
    run(60);
    expect(hits).toEqual([]);
  });

  it("fallen soldiers' rifles fall silent: two of five left fire two shots in five", async () => {
    const { add, run, shots } = await field();
    const squad = add(RIFLE_SQUAD, 'insurgent', Vec2.ZERO, fireAt(ahead));
    run(180);
    const full = shots.length;
    squad.health.damage(PER_SOLDIER * 3);
    shots.length = 0;
    run(180);
    expect(shots.length / full).toBeGreaterThan(0.35);
    expect(shots.length / full).toBeLessThan(0.55);
  });
});

describe('driving through a squad', () => {
  const start = new Vec2(0, -6);

  it('an enemy tank is not slowed, hurts nobody, and the squad ends up beside its path', async () => {
    const alone = await field();
    const free = alone.add(PLAYER_TANK, 'player', start, drive(1));
    alone.run(150);
    const { add, run, hits } = await field();
    const squad = add(RIFLE_SQUAD, 'insurgent', new Vec2(0.2, 2));
    const tank = add(PLAYER_TANK, 'player', start, drive(1));
    run(150);
    expect(tank.transform.position.z).toBeCloseTo(free.transform.position.z, 6);
    expect(hits).toEqual([]);
    expect(Math.abs(squad.transform.position.x)).toBeGreaterThan(1);
  });

  it('pins it: no moving or firing until it gets up again', async () => {
    const { add, run, shots } = await field();
    const squad = add(RIFLE_SQUAD, 'insurgent', new Vec2(0.2, 2), fireAt(new Vec2(0, 20)));
    const tank = add(PLAYER_TANK, 'player', start, drive(1));
    while (!squad.pinned) run(1);
    shots.length = 0;
    let pinnedTicks = 0;
    while (squad.pinned && pinnedTicks < 600) {
      run(1);
      pinnedTicks++;
    }
    expect(shots).toEqual([]);
    expect(pinnedTicks).toBeGreaterThanOrEqual((RIFLE_SQUAD.infantry?.pinSeconds ?? 0) * 60 - 1);
    expect(tank.transform.position.z).toBeGreaterThan(5);
    run(90);
    expect(shots.length).toBeGreaterThan(0);
  });

  it('its own tanks only make it step aside', async () => {
    const { add, run } = await field();
    const squad = add(RIFLE_SQUAD, 'insurgent', new Vec2(0.2, 2));
    add(INSURGENT_TANK, 'insurgent', start, drive(1));
    let pinned = false;
    run(240, () => (pinned ||= squad.pinned));
    expect(pinned).toBe(false);
    expect(Math.abs(squad.transform.position.x)).toBeGreaterThan(1);
  });

  it('a gun barrel swings over soldiers instead of stopping against them', async () => {
    const { add, run } = await field();
    add(RIFLE_SQUAD, 'insurgent', new Vec2(2, 0));
    const tank = add(PLAYER_TANK, 'player', Vec2.ZERO, {
      ...IDLE_COMMAND,
      aimPoint: new Vec2(0, -10),
    });
    run(240);
    expect(Math.abs(tank.turret.heading)).toBeCloseTo(Math.PI, 2);
  });

  it('squads do not walk through walls or each other', async () => {
    const { add, run } = await field();
    const walker = add(RIFLE_SQUAD, 'insurgent', Vec2.ZERO, {
      ...IDLE_COMMAND,
      move: new Vec2(0, 1),
    });
    const other = add(RIFLE_SQUAD, 'insurgent', new Vec2(0, 23));
    run(900);
    const gap = walker.transform.position.distanceTo(other.transform.position);
    expect(gap).toBeGreaterThan(RIFLE_SQUAD.hull.width - 0.1);
    expect(other.transform.position.z).toBeLessThan(25 - RIFLE_SQUAD.hull.width / 2 + 0.05);
  });
});

describe('what soldiers shrug off', () => {
  it('a mine waits for a tank, but its blast still hurts them', async () => {
    const { add, run, sim, hits } = await field();
    const { splash, deploy } = MINE_LAYER;
    if (splash === undefined || deploy === undefined) throw new Error('No mine');
    const squad = add(RIFLE_SQUAD, 'insurgent', Vec2.ZERO);
    const mine = new Mine(deploy.mine, 'player', { splash, weapon: MINE_LAYER.name });
    sim.world.add(new Hazard(new Vec2(0.5, 0), 99, mine));
    run(180);
    expect(hits).toEqual([]);
    mine.trip();
    run(2);
    expect(sim.world.get(squad.id)).toBeUndefined();
  });

  it('an EMP does nothing to them', async () => {
    const { add, run, sim } = await field();
    const squad = add(RIFLE_SQUAD, 'insurgent', new Vec2(0, 8));
    const bursts: number[] = [];
    sim.events.on('EmpBurst', ({ struck }) => bursts.push(struck.length));
    add({ ...PLAYER_TANK, loadout: { rear: EMP_LAUNCHER } }, 'player', Vec2.ZERO, {
      ...IDLE_COMMAND,
      aimPoint: new Vec2(0, 8),
      fireUtility: true,
    });
    run(150);
    expect(bursts[0]).toBe(0);
    expect(squad.disabled.active).toBe(false);
  });
});

describe('the rifle squad at war', () => {
  it('walks into range, stops, warns, shoots, then moves to another spot', async () => {
    const { add, run, shots, sim, hits } = await field();
    const controller = new InfantryController(RIFLE_AI);
    const squad = add(RIFLE_SQUAD, 'insurgent', new Vec2(0, 20), controller);
    const tank = add(PLAYER_TANK, 'player', new Vec2(0, -5));
    const warnings: number[] = [];
    sim.events.on('ShotTelegraphed', ({ shooter: id }) => warnings.push(id));
    const stops: Vec2[] = [];
    let before = '';
    run(60 * 30, () => {
      const { state } = controller.debug;
      if (state === 'engage' && before !== 'engage') stops.push(squad.transform.position);
      before = state;
    });
    expect(stops.length).toBeGreaterThan(2);
    expect(stops[0]?.distanceTo(stops[1] ?? Vec2.ZERO)).toBeGreaterThan(2);
    expect(warnings.length).toBeGreaterThan(2);
    expect(shots.every(({ weapon }) => weapon === SQUAD_RIFLES.name)).toBe(true);
    // Chip damage: a tank that ignores one for half a minute is scratched, not dead.
    const taken = hits
      .filter((hit) => hit.target === tank.id)
      .reduce((sum, h) => sum + h.damage, 0);
    expect(taken).toBeGreaterThan(5);
    expect(taken).toBeLessThan(60);
  });

  it('plays out the same twice', async () => {
    const play = async (): Promise<string> => {
      const { add, run, sim } = await field();
      add(RIFLE_SQUAD, 'insurgent', new Vec2(0, 15), new InfantryController(RIFLE_AI));
      add(RIFLE_SQUAD, 'insurgent', new Vec2(6, 15), new InfantryController(RIFLE_AI));
      add(PLAYER_TANK, 'player', new Vec2(0, -8), { ...fireAt(new Vec2(0, 20)), throttle: 0.6 });
      run(900);
      return JSON.stringify(sim.snapshot());
    };
    expect(await play()).toBe(await play());
  });
});
