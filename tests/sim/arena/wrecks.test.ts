import { describe, expect, it } from 'vitest';
import type { ArenaDef } from '../../../src/sim/arena/ArenaDef';
import { Prop } from '../../../src/sim/arena/Prop';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { RIFLEMAN } from '../../../src/sim/defs/infantry';
import { HEAVY_TANK, INSURGENT_TANK, PLAYER_TANK, SCOUT } from '../../../src/sim/defs/vehicles';
import { MACHINE_GUN, SENTRY } from '../../../src/sim/defs/weapons';
import { WRECKS } from '../../../src/sim/defs/wrecks';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import type { Vehicle } from '../../../src/sim/vehicles/Vehicle';
import { IDLE_COMMAND, type VehicleCommand } from '../../../src/sim/vehicles/VehicleCommand';
import type { VehicleDef } from '../../../src/sim/vehicles/VehicleDef';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';
import { seconds } from '../physics/overlap';
import { CANNON_TANK, drive, TEST_CANNON } from '../vehicles/testVehicles';

// Wrecks plan W1, against real Rapier: a destroyed tank or Humvee leaves a
// wreck on its footprint, cover worn down like a barricade, 12 at most.

const ROOM: ArenaDef = {
  name: 'Yard',
  width: 60,
  depth: 60,
  wall: { thickness: 1, height: 2 },
  playerStart: { position: Vec2.ZERO, heading: 0 },
  gates: [],
  pillars: [],
  crates: [],
};

interface Yard {
  readonly simulation: Simulation;
  readonly left: SimEvents['WreckLeft'][];
  readonly burnt: SimEvents['WreckBurntOut'][];
  readonly hits: SimEvents['BarricadeHit'][];
  readonly impacts: SimEvents['ProjectileImpact'][];
}

async function yard(wrecks = true): Promise<Yard> {
  const simulation = new Simulation({
    seed: 1,
    physics: await RapierPhysicsWorld.create(),
    arena: ROOM,
    wrecks,
  });
  const left: Yard['left'] = [];
  const burnt: Yard['burnt'] = [];
  const hits: Yard['hits'] = [];
  const impacts: Yard['impacts'] = [];
  simulation.events.on('WreckLeft', (event) => left.push(event));
  simulation.events.on('WreckBurntOut', (event) => burnt.push(event));
  simulation.events.on('BarricadeHit', (event) => hits.push(event));
  simulation.events.on('ProjectileImpact', (event) => impacts.push(event));
  return { simulation, left, burnt, hits, impacts };
}

function place(
  { simulation }: Yard,
  def: VehicleDef,
  position: Vec2,
  heading = 0,
  command: VehicleCommand = IDLE_COMMAND,
): Vehicle {
  return simulation.world.add(
    createVehicle(def, {
      transform: { position, heading },
      faction: def === CANNON_TANK || def === PLAYER_TANK ? 'player' : 'insurgent',
      controller: new ScriptedController(() => command),
    }),
  );
}

/** Stands in for a fatal hit: health to 0, removed at the end of the next tick. */
function kill({ simulation }: Yard, vehicle: Vehicle): void {
  vehicle.health.damage(vehicle.health.max);
  simulation.world.remove(vehicle.id);
}

function run({ simulation }: Yard, duration: number): void {
  for (let i = 0; i < Math.max(1, seconds(duration)); i++) {
    simulation.tick(new Map());
    simulation.events.flush();
  }
}

function wrecks({ simulation }: Yard): Prop[] {
  return simulation.world.ofType(Prop).filter((prop) => prop.kind === 'wreck');
}

describe('wrecks (wrecks plan W1)', () => {
  it('a destroyed tank leaves a wreck on its footprint and heading, with half its health and what it was', async () => {
    const at = await yard();
    const tank = place(at, INSURGENT_TANK, new Vec2(3, 5), 0.7);
    const id = tank.id;
    kill(at, tank);
    run(at, 0);
    expect(at.simulation.world.get(id)).toBeUndefined();
    const [wreck] = wrecks(at);
    expect(wreck?.transform.position.distanceTo(new Vec2(3, 5))).toBeLessThan(1e-6);
    expect(wreck?.transform.heading).toBeCloseTo(0.7, 6);
    expect(wreck?.size).toEqual({
      width: INSURGENT_TANK.hull.width,
      depth: INSURGENT_TANK.hull.length,
    });
    expect(wreck?.health?.max).toBe(30);
    expect(wreck?.wreck).toMatchObject({ vehicle: id, def: INSURGENT_TANK, faction: 'insurgent' });
    expect(at.left).toHaveLength(1);
    expect(at.left[0]).toMatchObject({ wreck: wreck?.id, vehicle: id });
    expect(at.left[0]?.heading).toBeCloseTo(0.7, 6);
    at.simulation.dispose();
  });

  it('each tank and the Humvee leaves one at half its health: player 50, heavy 60, Humvee 15', async () => {
    const at = await yard();
    const defs = [PLAYER_TANK, HEAVY_TANK, SCOUT];
    const tanks = defs.map((def, i) => place(at, def, new Vec2(i * 6 - 6, 0)));
    tanks.forEach((tank) => kill(at, tank));
    run(at, 0);
    expect(wrecks(at).map((wreck) => wreck.health?.max)).toEqual([50, 60, 15]);
    expect(WRECKS.healthShare).toBe(0.5);
    at.simulation.dispose();
  });

  it('soldiers and sentries leave none; nor does a vehicle removed with health left, nor any with wrecks off', async () => {
    const at = await yard();
    kill(at, place(at, RIFLEMAN, new Vec2(-4, 0)));
    kill(at, place(at, SENTRY, new Vec2(4, 0)));
    at.simulation.world.remove(place(at, INSURGENT_TANK, new Vec2(0, 6)).id);
    run(at, 0);
    expect(wrecks(at)).toEqual([]);
    at.simulation.dispose();

    const off = await yard(false);
    kill(off, place(off, INSURGENT_TANK, new Vec2(0, 6)));
    run(off, 0);
    expect(wrecks(off)).toEqual([]);
    expect(off.left).toEqual([]);
    off.simulation.dispose();
  });

  it('machine gun rounds wear it down 2 at a time; at 0 it is gone and the rounds fly on', async () => {
    const at = await yard();
    kill(at, place(at, INSURGENT_TANK, new Vec2(0, 8)));
    run(at, 0);
    const [wreck] = wrecks(at);
    if (wreck === undefined) throw new Error('no wreck');
    // Off-center, so the rounds miss the shooter's own cannon barrel line.
    place(at, CANNON_TANK, new Vec2(0.4, 0), 0, { ...IDLE_COMMAND, fireSecondary: true });
    run(at, 6);
    const onWreck = at.hits.filter((hit) => hit.barricade === wreck.id);
    expect(onWreck.length).toBe(15);
    expect(onWreck.every((hit) => hit.damage === 2)).toBe(true);
    expect(onWreck.at(-1)).toMatchObject({ destroyed: true, healthLeft: 0 });
    expect(at.simulation.world.get(wreck.id)).toBeUndefined();
    expect(at.impacts.at(-1)?.target).toBeUndefined();
    at.simulation.dispose();
  });

  it('stops a tank driving into it, and closes its cells on the nav grid', async () => {
    const at = await yard();
    kill(at, place(at, INSURGENT_TANK, new Vec2(0, 8)));
    run(at, 0);
    expect(at.simulation.navGrid?.isOpenAt(new Vec2(0, 8))).toBe(false);
    const driver = place(at, PLAYER_TANK, new Vec2(0, 2), 0, drive(1));
    run(at, 3);
    const touching = (PLAYER_TANK.hull.length + INSURGENT_TANK.hull.length) / 2;
    expect(8 - driver.transform.position.z).toBeGreaterThan(touching - 0.05);
    at.simulation.dispose();
  });

  it('blocks sight like a crate', async () => {
    const at = await yard();
    expect(at.simulation.queries.lineOfSight(new Vec2(0, 2), new Vec2(0, 14))).toBe(true);
    kill(at, place(at, INSURGENT_TANK, new Vec2(0, 8)));
    run(at, 0);
    run(at, 0);
    expect(at.simulation.queries.lineOfSight(new Vec2(0, 2), new Vec2(0, 14))).toBe(false);
    at.simulation.dispose();
  });

  it('past 12 the oldest burns out: a 13th wreck takes the first one away', async () => {
    const at = await yard();
    const row = (i: number): Vec2 => new Vec2(-24 + i * 4, 10);
    const first = Array.from({ length: 12 }, (_, i) => place(at, INSURGENT_TANK, row(i)));
    first.forEach((tank) => kill(at, tank));
    run(at, 0);
    expect(wrecks(at)).toHaveLength(12);
    expect(at.burnt).toEqual([]);
    const oldest = wrecks(at)[0];
    kill(at, place(at, INSURGENT_TANK, new Vec2(0, -10)));
    run(at, 0);
    expect(wrecks(at)).toHaveLength(WRECKS.most);
    expect(at.burnt.map((burnt) => burnt.wreck)).toEqual([oldest?.id]);
    expect(wrecks(at).some((wreck) => wreck.id === oldest?.id)).toBe(false);
    at.simulation.dispose();
  });

  it('the same seed and commands give the same wrecks', async () => {
    const play = async (): Promise<string> => {
      const at = await yard();
      place(at, INSURGENT_TANK, new Vec2(0, 8), 2);
      place(at, CANNON_TANK, new Vec2(0.4, 0), 0, {
        ...IDLE_COMMAND,
        firePrimary: true,
        fireSecondary: true,
      });
      run(at, 4);
      const left = JSON.stringify(at.left);
      at.simulation.dispose();
      return left;
    };
    const once = await play();
    expect(once).not.toBe('[]');
    expect(await play()).toBe(once);
  });

  it('remembers its killing blow at full force (W3): the shell that finishes a tank on 1 health is still a shell', async () => {
    const shell = await yard();
    const target = place(shell, INSURGENT_TANK, new Vec2(0, 8), Math.PI);
    target.health.damage(target.health.max - 1);
    place(shell, CANNON_TANK, new Vec2(0, 0), 0, { ...IDLE_COMMAND, firePrimary: true });
    // Until it is a wreck: the next shells would shoot that apart.
    for (let tick = 0; tick < seconds(2) && shell.left.length === 0; tick++) {
      run(shell, 0);
    }
    const [left] = shell.left;
    expect(left?.death.force).toBeGreaterThan(TEST_CANNON.damage * 0.5);
    expect(left?.death.blast).toBe(false);
    expect(left?.death.point.distanceTo(new Vec2(0, 8))).toBeLessThan(INSURGENT_TANK.hull.length);
    expect(wrecks(shell)[0]?.wreck?.death).toEqual(left?.death);
    shell.simulation.dispose();

    const rounds = await yard();
    const chipped = place(rounds, INSURGENT_TANK, new Vec2(0.4, 8), Math.PI);
    chipped.health.damage(chipped.health.max - 1);
    place(rounds, CANNON_TANK, new Vec2(0.4, 0), 0, { ...IDLE_COMMAND, fireSecondary: true });
    run(rounds, 2);
    expect(rounds.left[0]?.death.force).toBeLessThan(MACHINE_GUN.damage * 2);
    expect(rounds.left[0]?.death.force).toBeGreaterThan(1);
    rounds.simulation.dispose();
  });

  it('a vehicle removed with no hit (a test, a script) leaves a wreck of no force', async () => {
    const at = await yard();
    kill(at, place(at, INSURGENT_TANK, new Vec2(0, 8)));
    run(at, 0);
    expect(at.left[0]?.death).toMatchObject({ force: 0, blast: false });
    at.simulation.dispose();
  });

  it('remembers how fast it was going when it died (W3): a thrown track lies by a tank killed in place', async () => {
    const at = await yard();
    const standing = place(at, INSURGENT_TANK, new Vec2(-6, 0));
    const driving = place(at, INSURGENT_TANK, new Vec2(6, -10), 0, drive(1));
    run(at, 2);
    kill(at, standing);
    kill(at, driving);
    run(at, 0);
    const [still, moving] = wrecks(at);
    expect(still?.wreck?.speed).toBeCloseTo(0, 6);
    expect(moving?.wreck?.speed).toBeGreaterThan(1);
    at.simulation.dispose();
  });
});
