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

  it('closes its cells on the nav grid, and a tank driving into it stops against it or pushes it, never through', async () => {
    const at = await yard();
    kill(at, place(at, INSURGENT_TANK, new Vec2(0, 8)));
    run(at, 0);
    expect(at.simulation.navGrid?.isOpenAt(new Vec2(0, 8))).toBe(false);
    const driver = place(at, PLAYER_TANK, new Vec2(0, 2), 0, drive(1));
    run(at, 3);
    const wreck = wrecks(at)[0];
    const touching = (PLAYER_TANK.hull.length + INSURGENT_TANK.hull.length) / 2;
    const gap = (wreck?.transform.position.z ?? 0) - driver.transform.position.z;
    expect(gap).toBeGreaterThan(touching - 0.05);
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

describe('shoving wrecks (wrecks plan W6)', () => {
  /** A wreck of `wreckDef` 8 u ahead of a `driverDef` that drives at it from the origin. */
  async function shove(wreckDef: VehicleDef, driverDef: VehicleDef, duration: number) {
    const at = await yard();
    kill(at, place(at, wreckDef, new Vec2(0, 8)));
    run(at, 0);
    const driver = place(at, driverDef, Vec2.ZERO, 0, drive(1));
    run(at, duration);
    const wreck = wrecks(at)[0];
    if (wreck === undefined) throw new Error('no wreck');
    return { at, driver, wreck, moved: wreck.transform.position.z - 8 };
  }

  it('a tank pushing steadily slides a lighter wreck at about half its speed', async () => {
    const { at, wreck, moved } = await shove(INSURGENT_TANK, PLAYER_TANK, 3);
    // About 1 s to reach it, then 2 s of pushing at roughly 3 u/s.
    expect(moved).toBeGreaterThan(3.5);
    expect(moved).toBeLessThan(8);
    expect(Math.abs(wreck.transform.position.x)).toBeLessThan(0.5);
    at.simulation.dispose();
  });

  it("the AI's grids follow a shoved wreck: its old place opens, its new one closes", async () => {
    const { at, wreck } = await shove(INSURGENT_TANK, PLAYER_TANK, 3);
    const grid = at.simulation.navGrid;
    expect(grid?.isOpenAt(new Vec2(0, 7))).toBe(true);
    expect(grid?.isOpenAt(wreck.transform.position)).toBe(false);
    at.simulation.dispose();
  });

  it('a heavy wreck moves slowly for a medium tank, and hardly at all for a scout', async () => {
    const medium = await shove(HEAVY_TANK, PLAYER_TANK, 3);
    const scout = await shove(HEAVY_TANK, SCOUT, 3);
    const light = await shove(INSURGENT_TANK, PLAYER_TANK, 3);
    expect(medium.moved).toBeLessThan(light.moved / 2);
    expect(scout.moved).toBeLessThan(0.6);
    expect(scout.moved).toBeGreaterThan(0);
    for (const run of [medium, scout, light]) run.at.simulation.dispose();
  });

  it('a ram at full speed knocks it on a little, and it comes to rest within a second', async () => {
    const at = await yard();
    kill(at, place(at, INSURGENT_TANK, new Vec2(0, 14)));
    run(at, 0);
    let throttle = 1;
    at.simulation.world.add(
      createVehicle(PLAYER_TANK, {
        transform: { position: Vec2.ZERO, heading: 0 },
        faction: 'player',
        controller: new ScriptedController(() => ({ ...IDLE_COMMAND, throttle })),
      }),
    );
    const wreck = wrecks(at)[0];
    if (wreck === undefined) throw new Error('no wreck');
    while (wreck.transform.position.z <= 14.001) run(at, 1 / 60);
    run(at, 2 / 60);
    throttle = -1;
    run(at, 1);
    throttle = 0;
    const rest = wreck.transform.position.z;
    run(at, 2);
    expect(rest - 14).toBeGreaterThan(0.2);
    expect(rest - 14).toBeLessThan(1.5);
    expect(wreck.transform.position.z).toBeCloseTo(rest, 2);
    at.simulation.dispose();
  });

  it('a wreck nothing touches stays where it was left', async () => {
    const at = await yard();
    kill(at, place(at, INSURGENT_TANK, new Vec2(3, 8), 0.4));
    run(at, 5);
    const wreck = wrecks(at)[0];
    expect(wreck?.transform.position).toEqual(new Vec2(3, 8));
    expect(wreck?.transform.heading).toBeCloseTo(0.4, 6);
    at.simulation.dispose();
  });

  it("a soldier walking into it is stopped, and can't push it", async () => {
    const at = await yard();
    kill(at, place(at, INSURGENT_TANK, new Vec2(0, 5)));
    run(at, 0);
    const man = place(at, RIFLEMAN, Vec2.ZERO, 0, { ...IDLE_COMMAND, move: new Vec2(0, 1) });
    run(at, 4);
    expect(man.transform.position.z).toBeLessThan(5 - INSURGENT_TANK.hull.length / 2);
    expect(wrecks(at)[0]?.transform.position).toEqual(new Vec2(0, 5));
    at.simulation.dispose();
  });

  it('the same pushes give the same places', async () => {
    const first = await shove(INSURGENT_TANK, PLAYER_TANK, 3);
    const second = await shove(INSURGENT_TANK, PLAYER_TANK, 3);
    expect(second.at.simulation.snapshot()).toEqual(first.at.simulation.snapshot());
    first.at.simulation.dispose();
    second.at.simulation.dispose();
  });

  it("one shoved fast onto a soldier crushes him, and the kill is the shoving tank's", async () => {
    const at = await yard();
    const hits: SimEvents['Hit'][] = [];
    at.simulation.events.on('Hit', (event) => hits.push(event));
    kill(at, place(at, INSURGENT_TANK, new Vec2(0, 8)));
    run(at, 0);
    const man = place(at, RIFLEMAN, new Vec2(0, 8 + INSURGENT_TANK.hull.length / 2 + 0.4));
    const driver = place(at, PLAYER_TANK, Vec2.ZERO, 0, drive(1));
    run(at, 3);
    expect(at.simulation.world.get(man.id)).toBeUndefined();
    expect(hits.find((hit) => hit.target === man.id)).toMatchObject({
      attacker: driver.id,
      weapon: 'Run over',
      destroyed: true,
    });
    at.simulation.dispose();
  });

  /** A line of cover across the yard at z = 0, with gaps 4 u wide at each `gaps` x. */
  function fence(gaps: readonly number[]): ArenaDef {
    const edges = [-30, ...gaps.flatMap((x) => [x - 2, x + 2]), 30];
    const pillars = [];
    for (let i = 0; i < edges.length; i += 2) {
      const [from, to] = [edges[i] ?? 0, edges[i + 1] ?? 0];
      pillars.push({ center: new Vec2((from + to) / 2, 0), width: to - from, depth: 1 });
    }
    return { ...ROOM, pillars };
  }

  async function fenced(gaps: readonly number[]): Promise<Yard> {
    const simulation = new Simulation({
      seed: 1,
      physics: await RapierPhysicsWorld.create(),
      arena: fence(gaps),
    });
    return { simulation, left: [], burnt: [], hits: [], impacts: [] };
  }

  it('a tank with no way round plans its way through a wreck, to shove it aside', async () => {
    const at = await fenced([0]);
    const hunter = place(at, PLAYER_TANK, new Vec2(0, -10));
    expect(
      at.simulation.queries.findPath(new Vec2(0, -10), new Vec2(0, 10), hunter.id)?.at(-1),
    ).toEqual(new Vec2(0, 10));
    kill(at, place(at, INSURGENT_TANK, Vec2.ZERO, Math.PI / 2));
    run(at, 0);
    expect(at.simulation.navGrid?.isOpenAt(Vec2.ZERO)).toBe(false);
    const path = at.simulation.queries.findPath(new Vec2(0, -10), new Vec2(0, 10), hunter.id);
    expect(path?.at(-1)).toEqual(new Vec2(0, 10));
    at.simulation.dispose();
  });

  it('with a way round, it goes round', async () => {
    const at = await fenced([0, 12]);
    const hunter = place(at, PLAYER_TANK, new Vec2(0, -10));
    kill(at, place(at, INSURGENT_TANK, Vec2.ZERO, Math.PI / 2));
    run(at, 0);
    const path = at.simulation.queries.findPath(new Vec2(0, -10), new Vec2(0, 10), hunter.id) ?? [];
    expect(path.at(-1)).toEqual(new Vec2(0, 10));
    expect(path.some((point) => point.x > 8)).toBe(true);
    at.simulation.dispose();
  });

  it("soldiers, who can't shove, find no way through", async () => {
    const at = await fenced([0]);
    kill(at, place(at, INSURGENT_TANK, Vec2.ZERO, Math.PI / 2));
    run(at, 0);
    const man = place(at, RIFLEMAN, new Vec2(0, -10));
    const path = at.simulation.queries.findPath(new Vec2(0, -10), new Vec2(0, 10), man.id);
    expect(path?.at(-1)?.distanceTo(new Vec2(0, 10)) ?? Infinity).toBeGreaterThan(5);
    at.simulation.dispose();
  });
});
