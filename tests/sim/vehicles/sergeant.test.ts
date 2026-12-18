import { describe, expect, it } from 'vitest';
import { Squad } from '../../../src/sim/ai/Squad';
import type { ArenaDef } from '../../../src/sim/arena/ArenaDef';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { SERGEANT_AI } from '../../../src/sim/defs/ai';
import { FLAME_SQUAD, GUN_SQUAD, RIFLE_SQUAD, ROCKET_TEAM } from '../../../src/sim/defs/enemies';
import { HAND_GRENADE, POCKET, RIFLEMAN, SERGEANT } from '../../../src/sim/defs/infantry';
import { PLAYER_GRENADE, PLAYER_SOLDIER } from '../../../src/sim/defs/playerSoldier';
import { PLAYER_TANK } from '../../../src/sim/defs/vehicles';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import type { Controller } from '../../../src/sim/vehicles/controllers/Controller';
import { aiDebugOf } from '../../../src/sim/vehicles/controllers/AiDebug';
import { InfantryController } from '../../../src/sim/vehicles/controllers/InfantryController';
import type { Faction } from '../../../src/sim/vehicles/Faction';
import type { Vehicle } from '../../../src/sim/vehicles/Vehicle';
import { IDLE_COMMAND, type VehicleCommand } from '../../../src/sim/vehicles/VehicleCommand';
import type { VehicleDef } from '../../../src/sim/vehicles/VehicleDef';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';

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
  /** Grenades thrown, with the tick each left his hand. */
  readonly throws: (SimEvents['ShotFired'] & { readonly tick: number })[];
  readonly warnings: SimEvents['ShotTelegraphed'][];
  readonly blasts: SimEvents['Explosion'][];
  readonly add: (
    def: VehicleDef,
    faction: Faction,
    at: Vec2,
    how?: VehicleCommand | Controller,
    heading?: number,
  ) => Vehicle;
  readonly run: (ticks: number, each?: () => void) => void;
}

async function field(arena: Partial<ArenaDef> = {}): Promise<Field> {
  const sim = new Simulation({
    seed: 1,
    physics: await RapierPhysicsWorld.create(),
    arena: { ...OPEN, ...arena },
  });
  const made = {
    hits: [] as SimEvents['Hit'][],
    throws: [] as (SimEvents['ShotFired'] & { readonly tick: number })[],
    warnings: [] as SimEvents['ShotTelegraphed'][],
    blasts: [] as SimEvents['Explosion'][],
  };
  sim.events.on('Hit', (hit) => made.hits.push(hit));
  sim.events.on('ShotFired', (shot) => {
    if (shot.hardpoint === POCKET) made.throws.push({ ...shot, tick: sim.tickCount });
  });
  sim.events.on('ShotTelegraphed', (warning) => {
    if (warning.hardpoint === POCKET) made.warnings.push(warning);
  });
  sim.events.on('Explosion', (blast) => made.blasts.push(blast));
  return {
    sim,
    ...made,
    add: (def, faction, at, how = IDLE_COMMAND, heading = 0) => {
      const vehicle = createVehicle(def, {
        transform: { position: at, heading },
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

const TOUGH_TANK: VehicleDef = { ...PLAYER_TANK, health: 1000 };

/** A sergeant on his own squad, at `at`. */
function sergeant(made: Field, at: Vec2, squad = new Squad(SERGEANT_AI.squad)): Vehicle {
  return made.add(SERGEANT, 'insurgent', at, new InfantryController(SERGEANT_AI, squad));
}

/** Throws one grenade toward `aimPoint`: holds the trigger until it has gone. */
const throwAt = (aimPoint: Vec2): VehicleCommand => ({
  ...IDLE_COMMAND,
  aimPoint,
  fireUtility: true,
});

describe('the hand grenade (P3)', () => {
  it('comes down no further than 9 u from him, after a 1 s warning', async () => {
    const made = await field();
    const man = made.add(SERGEANT, 'insurgent', Vec2.ZERO, throwAt(new Vec2(0, 20)));
    made.run(30);
    expect(made.warnings).toHaveLength(1);
    expect(made.throws).toHaveLength(0);
    made.run(60 * 4);
    expect(made.throws).toHaveLength(1);
    const blast = made.blasts[0];
    expect(blast?.weapon).toBe(HAND_GRENADE.name);
    // Rolls a little past where it comes down, no more.
    const distance = blast?.point.distanceTo(man.transform.position) ?? 0;
    expect(distance).toBeGreaterThan(8);
    expect(distance).toBeLessThan(10);
  });

  it('drops a soldier where it lands and dents a tank there, without breaking it', async () => {
    const made = await field();
    // Let go once it has gone: a tap, so the short fuse.
    const tap = new ScriptedController((tick) =>
      tick < 70 ? throwAt(new Vec2(0, 0.2)) : IDLE_COMMAND,
    );
    made.add(SERGEANT, 'insurgent', new Vec2(0, -6), tap);
    const soldier = made.add(RIFLEMAN, 'player', new Vec2(0, 0.5));
    const tank = made.add(PLAYER_TANK, 'player', new Vec2(-1.6, 1.5));
    made.run(60 * 4);
    expect(made.sim.world.get(soldier.id)).toBeUndefined();
    const dented = made.hits.filter((hit) => hit.target === tank.id);
    expect(dented.length).toBeGreaterThan(0);
    expect(tank.health.current).toBeLessThan(tank.health.max);
    expect(tank.health.current).toBeGreaterThan(tank.health.max - 11);
  });

  it('your soldier throws his at once: no warning, one every few seconds', async () => {
    expect(PLAYER_SOLDIER.loadout[POCKET]).toBe(PLAYER_GRENADE);
    const made = await field();
    const press = { ...throwAt(new Vec2(0, 6)) };
    let held = true;
    made.add(
      PLAYER_SOLDIER,
      'player',
      Vec2.ZERO,
      new ScriptedController(() => (held ? press : IDLE_COMMAND)),
    );
    made.run(1);
    held = false;
    made.run(1);
    expect(made.throws).toHaveLength(1);
    expect(made.warnings).toHaveLength(0);
  });
});

describe('the sergeant (P3)', () => {
  const stateOf = (man: Vehicle): string => aiDebugOf(man.controller)?.state ?? '';

  it('one in every squad: leading the rifles, a rifleman in the others', () => {
    expect(RIFLE_SQUAD.vehicle).toBe(SERGEANT);
    for (const squad of [ROCKET_TEAM, GUN_SQUAD, FLAME_SQUAD]) {
      const men = [squad, ...(squad.followers ?? [])];
      expect(men.filter((man) => man.vehicle === SERGEANT)).toHaveLength(1);
    }
    expect(SERGEANT.health).toBeGreaterThan(RIFLEMAN.health);
  });

  it('throws at a tank that sits still in his range, with the warning first', async () => {
    const made = await field();
    // Off to one side of its gun, which points up the field.
    const man = sergeant(made, new Vec2(5, 5));
    made.add(TOUGH_TANK, 'player', Vec2.ZERO);
    let wound = false;
    made.run(60 * 5, () => {
      wound ||= stateOf(man) === 'throw';
    });
    expect(wound).toBe(true);
    expect(made.warnings.length).toBeGreaterThan(0);
    expect(made.throws.length).toBeGreaterThan(0);
    const blast = made.blasts.find((one) => one.weapon === HAND_GRENADE.name);
    expect(blast?.point.distanceTo(Vec2.ZERO)).toBeLessThan(2);
  });

  it('never at one on the move', async () => {
    const made = await field();
    sergeant(made, new Vec2(0, 7));
    // Back and forth across his front, 6 u each way.
    let ticks = 0;
    const weave = new ScriptedController(() => {
      ticks++;
      const out = Math.floor(ticks / 90) % 2 === 0;
      return { ...IDLE_COMMAND, throttle: out ? 1 : -1 };
    });
    made.add(TOUGH_TANK, 'player', new Vec2(-3, 0), weave, Math.PI / 2);
    made.run(60 * 8);
    expect(made.throws).toHaveLength(0);
  });

  it('one at a time: never a second before the first has long gone off', async () => {
    const made = await field();
    sergeant(made, new Vec2(5, 5));
    made.add(TOUGH_TANK, 'player', Vec2.ZERO);
    made.run(60 * 20);
    expect(made.throws.length).toBeGreaterThanOrEqual(2);
    const ticks = made.throws.map((shot) => shot.tick);
    for (let i = 1; i < ticks.length; i++) {
      expect((ticks[i] ?? 0) - (ticks[i - 1] ?? 0)).toBeGreaterThanOrEqual(60 * 8);
    }
  });

  it('not with one of his own beside you', async () => {
    const made = await field();
    sergeant(made, new Vec2(5, 5));
    // One of his side, standing by your tank (held there by the test).
    made.add(RIFLEMAN, 'insurgent', new Vec2(-1.8, 0.5));
    made.add(TOUGH_TANK, 'player', Vec2.ZERO);
    made.run(60 * 6);
    expect(made.throws).toHaveLength(0);
  });

  it('a tank that drives behind a crate still gets one, on it', async () => {
    const crate = { center: new Vec2(0, 3.2), width: 9, depth: 1 };
    const made = await field({ crates: [crate] });
    const man = sergeant(made, new Vec2(0, 7.5));
    // Drives in from his right along the far side of the crate, and stops behind it.
    const hide: Controller = {
      decide: ({ vehicle }) => ({
        ...IDLE_COMMAND,
        throttle: vehicle.transform.position.x > 0.3 ? 0.6 : 0,
      }),
    };
    made.add(TOUGH_TANK, 'player', new Vec2(6, 0.5), hide, -Math.PI / 2);
    made.run(60 * 8);
    expect(made.throws.length).toBeGreaterThan(0);
    const blast = made.blasts.find((one) => one.weapon === HAND_GRENADE.name);
    // Past the crate's far face, by the tank.
    expect(blast?.point.z ?? 99).toBeLessThan(crate.center.z - crate.depth / 2);
    expect(man.health.current).toBe(man.health.max);
  });
});
