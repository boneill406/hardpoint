import { describe, expect, it } from 'vitest';
import type { WeaponDef } from '../../../src/sim/combat/WeaponDef';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { INSURGENT_TANK, PLAYER_TANK } from '../../../src/sim/defs/vehicles';
import { FLAME_PROJECTOR, MINE_LAYER } from '../../../src/sim/defs/weapons';
import { FirePatch } from '../../../src/sim/hazards/FirePatch';
import { Hazard } from '../../../src/sim/hazards/Hazard';
import { Mine, type MineDef, type SplashDef } from '../../../src/sim/hazards/Mine';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import type { VehicleDef } from '../../../src/sim/vehicles/VehicleDef';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';

// Weapons design §10, deployables: mines (walker spike).

const TOUGH: VehicleDef = { ...INSURGENT_TANK, health: 1000 };
function mineParts(): { mine: MineDef; splash: SplashDef } {
  const mine = MINE_LAYER.deploy?.mine;
  const splash = MINE_LAYER.splash;
  if (mine === undefined || splash === undefined) {
    throw new Error('The mine layer lays mines with a blast');
  }
  return { mine, splash };
}
const { mine: MINE, splash: SPLASH } = mineParts();
/** Ticks before a mine arms (1 s). */
const ARM_TICKS = 60;

interface Setup {
  /** Whether the player holds the utility trigger on each tick. */
  readonly utility?: (tick: number) => boolean;
  readonly layer?: WeaponDef;
  /** Insurgents parked here: heading π/2 (side-on) unless given. */
  readonly enemies?: readonly { readonly at: Vec2; readonly heading?: number }[];
  /** The player's mines, laid at the start. */
  readonly mines?: readonly Vec2[];
  /** Burning napalm patches, lit at the start (by the player). */
  readonly fires?: readonly Vec2[];
}

interface Run {
  readonly simulation: Simulation;
  readonly shots: SimEvents['ShotFired'][];
  readonly hits: SimEvents['Hit'][];
  /** The tick each mine went off on. */
  readonly detonations: { readonly tick: number; readonly mine: number }[];
  readonly run: (ticks: number) => void;
}

async function field(setup: Setup): Promise<Run> {
  const simulation = new Simulation({
    seed: 1,
    physics: await RapierPhysicsWorld.create(),
    arena: {
      name: 'Field',
      width: 40,
      depth: 40,
      wall: { thickness: 1, height: 2 },
      playerStart: { position: Vec2.ZERO, heading: 0 },
      gates: [],
      pillars: [],
      crates: [],
    },
    populate: (sim) => {
      const loadout = { ...PLAYER_TANK.loadout, rear: setup.layer ?? MINE_LAYER };
      sim.world.add(
        createVehicle(
          { ...PLAYER_TANK, loadout },
          {
            transform: { position: Vec2.ZERO, heading: 0 },
            faction: 'player',
            controller: new ScriptedController((tick) => ({
              ...IDLE_COMMAND,
              fireUtility: setup.utility?.(tick) ?? false,
            })),
          },
        ),
      );
      for (const { at, heading } of setup.enemies ?? []) {
        sim.world.add(
          createVehicle(TOUGH, {
            transform: { position: at, heading: heading ?? Math.PI / 2 },
            faction: 'insurgent',
            controller: new ScriptedController(() => IDLE_COMMAND),
          }),
        );
      }
      const patch = FLAME_PROJECTOR.napalm?.patch;
      for (const at of setup.fires ?? []) {
        if (patch !== undefined) {
          sim.world.add(new Hazard(at, 1, new FirePatch(patch, FLAME_PROJECTOR.burn)));
        }
      }
      for (const at of setup.mines ?? []) {
        const mine = new Mine(MINE, 'player', { splash: SPLASH, weapon: MINE_LAYER.name });
        sim.world.add(new Hazard(at, 1, mine));
      }
    },
  });
  const shots: SimEvents['ShotFired'][] = [];
  const hits: SimEvents['Hit'][] = [];
  const detonations: { tick: number; mine: number }[] = [];
  let tick = 0;
  simulation.events.on('ShotFired', (shot) => shots.push(shot));
  simulation.events.on('Hit', (hit) => hits.push(hit));
  simulation.events.on('MineDetonated', ({ mine }) => detonations.push({ tick, mine }));
  const run = (ticks: number): void => {
    for (let i = 0; i < ticks; i++, tick++) {
      simulation.tick(new Map());
      simulation.events.flush();
    }
  };
  return { simulation, shots, hits, detonations, run };
}

const minesOf = (simulation: Simulation): Hazard[] =>
  simulation.world.ofType(Hazard).filter((hazard) => hazard.mine !== undefined);

/** Taps of the utility trigger: one tick down on each listed tick. */
const taps =
  (...ticks: number[]) =>
  (tick: number): boolean =>
    ticks.includes(tick);

describe('mines (real Rapier)', () => {
  it('a press lays one mine 1.5 u behind the hull; holding it lays no more', async () => {
    const { simulation, run } = await field({ utility: (tick) => tick < 30 });
    run(40);
    const mines = minesOf(simulation);
    expect(mines).toHaveLength(1);
    expect(mines[0]?.transform.position.x).toBeCloseTo(0, 6);
    expect(mines[0]?.transform.position.z).toBeCloseTo(-1.5, 6);
    simulation.dispose();
  });

  it('four charges, then nothing until one comes back 15 s after the first was used', async () => {
    const { simulation, shots, run } = await field({
      utility: taps(0, 10, 20, 30, 40, 50, 361, 891, 900),
    });
    run(910);
    expect(shots.map((shot) => shot.weapon)).toEqual(Array(5).fill('Mine layer'));
    simulation.dispose();
  });

  it('your own tank never sets your mine off', async () => {
    const { simulation, detonations, run } = await field({ utility: taps(0) });
    run(ARM_TICKS * 3);
    expect(detonations).toEqual([]);
    expect(minesOf(simulation)).toHaveLength(1);
    simulation.dispose();
  });

  it('arms after 1 s: an enemy beside it sets it off then, not before', async () => {
    // Side-on 1.8 u behind the mine: its hull's near edge is 1 u away.
    const { simulation, detonations, run } = await field({
      utility: taps(0),
      enemies: [{ at: new Vec2(0, -3.3) }],
    });
    run(ARM_TICKS + 5);
    expect(detonations).toHaveLength(1);
    expect(detonations[0]?.tick).toBeGreaterThanOrEqual(ARM_TICKS - 1);
    expect(detonations[0]?.tick).toBeLessThanOrEqual(ARM_TICKS + 1);
    simulation.dispose();
  });

  it('an enemy outside the trigger radius does not set it off', async () => {
    const { simulation, detonations, run } = await field({
      utility: taps(0),
      enemies: [{ at: new Vec2(0, -4.5) }],
    });
    run(ARM_TICKS * 2);
    expect(detonations).toEqual([]);
    simulation.dispose();
  });

  it('its blast hurts the enemy and its own layer, both credited to the layer', async () => {
    const { simulation, hits, run } = await field({
      utility: taps(0),
      enemies: [{ at: new Vec2(0, -3.3) }],
    });
    run(ARM_TICKS + 5);
    const blast = hits.filter((hit) => hit.weapon === 'Mine layer');
    expect(blast.map((hit) => hit.target).sort()).toEqual([1, 2]);
    expect(blast.every((hit) => hit.attacker === 1 && hit.splash === true)).toBe(true);
    simulation.dispose();
  });

  it('a fifth mine on the field fizzles the oldest, quietly', async () => {
    const plenty: WeaponDef = {
      ...MINE_LAYER,
      limiters: [{ kind: 'semi' }, { kind: 'stock', charges: 10, rechargeSeconds: 6 }],
    };
    const { simulation, detonations, run } = await field({
      layer: plenty,
      utility: taps(0, 10, 20, 30, 40),
    });
    run(35);
    const firstFour = minesOf(simulation).map((mine) => mine.id);
    expect(firstFour).toHaveLength(4);
    // A fifth, on tick 40.
    run(10);
    const now = minesOf(simulation).map((mine) => mine.id);
    expect(now).toHaveLength(4);
    expect(now).not.toContain(firstFour[0]);
    expect(now.slice(0, 3)).toEqual(firstFour.slice(1));
    expect(detonations).toEqual([]);
    simulation.dispose();
  });

  it('a mine within a blast goes off a tick later, so they chain', async () => {
    const { simulation, detonations, run } = await field({
      mines: [new Vec2(6, 0), new Vec2(7.8, 0)],
      // Heading 0: hull 1.6 wide, its right side 1 u from the first mine and 2.8 u from the second.
      enemies: [{ at: new Vec2(4.2, 0), heading: 0 }],
    });
    run(ARM_TICKS + 5);
    expect(detonations).toHaveLength(2);
    const [first, second] = detonations;
    expect((second?.tick ?? 0) - (first?.tick ?? 0)).toBe(1);
    simulation.dispose();
  });

  it('burning napalm touching a mine sets it off, armed or not, a tick later', async () => {
    const { simulation, detonations, run } = await field({
      mines: [new Vec2(6, 0), new Vec2(-6, 0)],
      fires: [new Vec2(6.5, 0)],
    });
    run(5);
    expect(detonations).toHaveLength(1);
    expect(detonations[0]?.tick).toBe(1);
    expect(minesOf(simulation)).toHaveLength(1);
    simulation.dispose();
  });

  it('the AI paths round enemy mines it can see, but its own side drives straight', async () => {
    const row = [-2, -1, 0, 1, 2].map((x) => new Vec2(x, 0));
    const { simulation, run } = await field({
      mines: row,
      enemies: [{ at: new Vec2(0, -8), heading: 0 }],
    });
    run(1);
    const enemy = simulation.queries.findPath(new Vec2(0, -6), new Vec2(0, 8), 2) ?? [];
    expect(enemy.length).toBeGreaterThan(0);
    expect(Math.max(...enemy.map((point) => Math.abs(point.x)))).toBeGreaterThan(3.4);
    // The mines are the player's: they never go off under the player, so its path ignores them.
    const own = simulation.queries.findPath(new Vec2(0, -6), new Vec2(0, 8), 1) ?? [];
    expect(Math.max(...own.map((point) => Math.abs(point.x)))).toBeLessThan(1);
    simulation.dispose();
  });
});
