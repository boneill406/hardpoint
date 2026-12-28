import { describe, expect, it } from 'vitest';
import { Prop } from '../../../src/sim/arena/Prop';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';
import { SLICE_ARENA } from '../../../src/sim/defs/arenas';
import { GUN_SQUAD, LIGHT, RIFLE_SQUAD, ROCKET_TEAM } from '../../../src/sim/defs/enemies';
import { closestPointOnHull } from '../../../src/sim/combat/splash';
import type { AllyDef, EnemyDef } from '../../../src/sim/modes/WaveDef';
import { INSURGENT_TANK, PLAYER_TANK } from '../../../src/sim/defs/vehicles';
import { WRECKS } from '../../../src/sim/defs/wrecks';
import { Health } from '../../../src/sim/combat/Health';
import { SLICE_WAVES } from '../../../src/sim/defs/waves';
import type { WaveSurvivalDef } from '../../../src/sim/modes/WaveDef';
import { WaveSurvivalMode } from '../../../src/sim/modes/WaveSurvivalMode';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { Vehicle } from '../../../src/sim/vehicles/Vehicle';
import { PlayerController } from '../../../src/sim/vehicles/controllers/PlayerController';
import { TestBench } from '../../../src/sim/debug/TestBench';
import { ENDLESS_WAVES } from '../../../src/sim/defs/waves';
import { ALLIES } from '../../../src/sim/defs/allies';
import { unitPower } from '../../../src/sim/modes/drawAllies';
import { seconds } from '../physics/overlap';

// M5-1 against real Rapier on the slice arena. The player is made unkillable;
// tests destroy enemies by removing them, the same path a fatal hit takes.

/** Every wave's first lineup only, so these tests know what comes: 1, 2, 3, 4, 5 tanks. */
const FIRST_LINEUPS: WaveSurvivalDef = {
  ...SLICE_WAVES,
  waves: SLICE_WAVES.waves.map((wave) => ({ ...wave, lineups: wave.lineups.slice(0, 1) })),
};

const BANNER = seconds(SLICE_WAVES.timing.banner);

interface Spawn {
  readonly tick: number;
  readonly id: number;
  readonly position: Vec2;
  readonly heading: number;
}

class Run {
  readonly spawns: Spawn[] = [];
  readonly log: string[] = [];
  readonly ended: SimEvents['RunEnded'][] = [];
  readonly warnings: { tick: number; gate: string; count: number }[] = [];
  readonly breathers: SimEvents['BreatherStarted'][] = [];
  tick = 0;

  constructor(
    readonly simulation: Simulation,
    readonly mode: WaveSurvivalMode,
  ) {
    const { events } = simulation;
    events.on('EntitySpawned', ({ id }) => {
      const entity = simulation.world.get(id);
      if (entity instanceof Vehicle && entity.faction === 'insurgent') {
        const { position, heading } = entity.transform;
        this.spawns.push({ tick: this.tick, id, position, heading });
      }
    });
    events.on('WaveStarted', ({ wave }) => this.log.push(`${this.tick} start ${wave}`));
    events.on('GateWarning', ({ gate, count }) =>
      this.warnings.push({ tick: this.tick, gate, count }),
    );
    events.on('BreatherStarted', (breather) => this.breathers.push(breather));
    events.on('WaveCleared', ({ wave }) => this.log.push(`${this.tick} cleared ${wave}`));
    events.on('RunEnded', (ended) => {
      this.ended.push(ended);
      this.log.push(`${this.tick} ended ${ended.outcome}`);
    });
  }

  /** Runs `ticks` ticks, delivering events after each; `each` runs before every tick. */
  step(ticks: number, each?: () => void): void {
    for (let i = 0; i < ticks; i++) {
      each?.();
      this.simulation.tick(new Map());
      this.tick++;
      this.simulation.events.flush();
    }
  }

  enemies(): Vehicle[] {
    return this.simulation.world.ofType(Vehicle).filter((v) => v.faction === 'insurgent');
  }

  /** Destroys every enemy now on the field (removed at the end of the next tick). */
  killEnemies(): void {
    for (const enemy of this.enemies()) {
      this.simulation.world.remove(enemy.id);
    }
  }

  spawnsAfter(tick: number): Spawn[] {
    return this.spawns.filter((spawn) => spawn.tick > tick);
  }
}

async function startRun(
  options: {
    def?: WaveSurvivalDef;
    seed?: number;
    startWave?: number;
    playerHealth?: number;
    start?: Vec2;
    partners?: readonly number[];
    crowd?: number;
    allies?: AllyDef;
  } = {},
): Promise<Run> {
  const mode = new WaveSurvivalMode(
    {
      ...(options.def ?? FIRST_LINEUPS),
      player: { ...PLAYER_TANK, health: options.playerHealth ?? 1e9 },
    },
    {
      playerId: 1,
      ...(options.startWave === undefined ? {} : { startWave: options.startWave }),
      ...(options.partners === undefined ? {} : { partners: options.partners }),
      ...(options.crowd === undefined ? {} : { crowd: options.crowd }),
      ...(options.allies === undefined ? {} : { allies: options.allies }),
    },
  );
  const simulation = new Simulation({
    seed: options.seed ?? 1,
    physics: await RapierPhysicsWorld.create(),
    arena:
      options.start === undefined
        ? SLICE_ARENA
        : { ...SLICE_ARENA, playerStart: { position: options.start, heading: 0 } },
    mode,
    bench: new TestBench({ gates: SLICE_WAVES, waves: mode, boosts: mode, invincible: false }),
  });
  const run = new Run(simulation, mode);
  simulation.events.flush();
  return run;
}

function gateOf(spawn: Spawn): string {
  const gate = SLICE_ARENA.gates.find(
    (g) => Math.abs(g.heading - spawn.heading) < 1e-9 && spawn.position.distanceTo(g.position) < 4,
  );
  return gate?.name ?? 'none';
}

describe('WaveSurvivalMode: a wave', () => {
  it('starts with the player at the start and the wave 1 banner; the tank emerges when the banner ends', async () => {
    const run = await startRun();
    const player = run.simulation.world.ofType(Vehicle).find((v) => v.faction === 'player');
    expect(player?.transform.position).toEqual(SLICE_ARENA.playerStart.position);
    expect(run.mode.status).toMatchObject({ phase: 'banner', wave: 1, waves: 5, enemiesLeft: 1 });
    run.step(BANNER - 1);
    expect(run.spawns).toEqual([]);
    run.step(1);
    expect(run.spawns).toHaveLength(1);
    expect(run.mode.status.phase).toBe('fighting');
    run.simulation.dispose();
  });

  it('a lone tank appears 2.5 u inside a gate, centered, facing into the arena', async () => {
    const run = await startRun();
    run.step(BANNER);
    const [spawn] = run.spawns;
    const gate = SLICE_ARENA.gates.find((g) => g.name === (spawn && gateOf(spawn)));
    if (spawn === undefined || gate === undefined) throw new Error('no spawn at a gate');
    expect(spawn.position.distanceTo(gate.position)).toBeCloseTo(SLICE_WAVES.slots.inset, 9);
    expect(spawn.heading).toBe(gate.heading);
    run.simulation.dispose();
  });

  it('is cleared only when every enemy it spawned is gone; unspawned tanks count as left', async () => {
    const run = await startRun({ startWave: 2 });
    expect(run.mode.status.enemiesLeft).toBe(2);
    run.step(BANNER + 1);
    run.killEnemies();
    run.step(1);
    // The first is gone, the second (at 4 s) hasn't come yet: not cleared.
    expect(run.mode.status).toMatchObject({ phase: 'fighting', enemiesLeft: 1 });
    run.step(seconds(4));
    expect(run.spawns).toHaveLength(2);
    expect(run.log.some((line) => line.includes('cleared'))).toBe(false);
    run.killEnemies();
    run.step(1);
    expect(run.log.at(-1)).toMatch(/cleared 2$/);
    expect(run.mode.status.phase).toBe('cleared');
    run.simulation.dispose();
  });

  it('after "cleared" (1.5 s) and the breather (5 s) the next wave starts', async () => {
    const run = await startRun();
    run.step(BANNER + 1);
    run.killEnemies();
    run.step(1);
    const clearedAt = run.tick;
    run.step(seconds(1.5));
    expect(run.mode.status).toMatchObject({ phase: 'breather', secondsLeft: 5 });
    run.step(seconds(5));
    expect(run.log).toContain(`${clearedAt + seconds(6.5)} start 2`);
    expect(run.mode.status).toMatchObject({ phase: 'banner', wave: 2, enemiesLeft: 2 });
    run.simulation.dispose();
  });
});

describe('WaveSurvivalMode: spawn groups and gates', () => {
  it('a one-gate pair comes out side by side at one gate, 2.4 u apart, both facing in', async () => {
    const run = await startRun({ startWave: 3 });
    run.step(BANNER);
    const [a, b] = run.spawns;
    if (a === undefined || b === undefined) throw new Error('pair not spawned');
    expect(gateOf(a)).toBe(gateOf(b));
    expect(a.position.distanceTo(b.position)).toBeCloseTo(SLICE_WAVES.slots.spacing, 9);
    expect(a.heading).toBe(b.heading);
    run.simulation.dispose();
  });

  it('a spread group of three uses all three gates at once', async () => {
    const run = await startRun({ startWave: 4 });
    run.step(BANNER);
    expect(new Set(run.spawns.map(gateOf))).toEqual(new Set(['left', 'right', 'top']));
    run.simulation.dispose();
  });

  it("a later group comes from a gate the wave hasn't used yet", async () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const run = await startRun({ seed, startWave: 2 });
      run.step(BANNER + seconds(4));
      const [first, second] = run.spawns;
      if (first === undefined || second === undefined) throw new Error('missing spawns');
      expect(gateOf(second)).not.toBe(gateOf(first));
      run.simulation.dispose();
    }
  });

  it('gates come from the seed: the same seed repeats them, different seeds vary', async () => {
    const firstGate = async (seed: number): Promise<string> => {
      const run = await startRun({ seed });
      run.step(BANNER);
      const spawn = run.spawns[0];
      run.simulation.dispose();
      return spawn === undefined ? 'none' : gateOf(spawn);
    };
    expect(await firstGate(7)).toBe(await firstGate(7));
    const gates = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      gates.add(await firstGate(seed));
    }
    expect(gates.size).toBeGreaterThan(1);
  });
});

describe('WaveSurvivalMode: squads arrive spread out (P2b)', () => {
  /** Who came out, where they stood the tick they did. */
  interface Arrived {
    readonly vehicle: Vehicle;
    readonly transform: { readonly position: Vec2; readonly heading: number };
  }
  const arrival = async (enemies: readonly EnemyDef[]): Promise<Arrived[]> => {
    const def: WaveSurvivalDef = {
      ...SLICE_WAVES,
      waves: [{ lineups: [[{ at: 0, enemies, from: 'one-gate' }]], repair: 0 }],
    };
    const run = await startRun({ def });
    let arrived: Arrived[] = [];
    run.step(BANNER + seconds(3), () => {
      if (arrived.length === 0 && run.enemies().length > 0) {
        arrived = run
          .enemies()
          .map((vehicle) => ({ vehicle, transform: { ...vehicle.transform } }));
      }
    });
    run.simulation.dispose();
    return arrived;
  };
  const soldiers = (all: readonly Arrived[]): Arrived[] =>
    all.filter(({ vehicle }) => vehicle.infantry !== undefined);
  const closest = (men: readonly Arrived[]): number =>
    Math.min(
      ...men.flatMap((a, i) =>
        men.slice(i + 1).map((b) => a.transform.position.distanceTo(b.transform.position)),
      ),
    );

  it.each([
    ['five riflemen alone', [RIFLE_SQUAD]],
    ['riflemen beside a light tank', [LIGHT, RIFLE_SQUAD]],
    ['two squads side by side', [ROCKET_TEAM, GUN_SQUAD]],
  ])('%s: no two men within 1.2 u, none under a hull or by a wall', async (_, enemies) => {
    const all = await arrival(enemies);
    const men = soldiers(all);
    const expected = enemies.reduce((n, e) => n + (e.followers?.length ?? -1) + 1, 0);
    expect(men.length).toBe(expected);
    expect(closest(men)).toBeGreaterThanOrEqual(1.2);
    for (const man of men) {
      const { x, z } = man.transform.position;
      expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThanOrEqual(25 - 0.4);
      for (const tank of all.filter(({ vehicle }) => vehicle.infantry === undefined)) {
        const { hull } = tank.vehicle.def;
        const nearest = closestPointOnHull(hull, tank.transform, man.transform.position);
        expect(nearest.distanceTo(man.transform.position)).toBeGreaterThanOrEqual(0.4);
      }
    }
  });
});

describe('WaveSurvivalMode: lineups (M7-2b)', () => {
  const fightOf = async (seed: number): Promise<string> => {
    const run = await startRun({ def: SLICE_WAVES, seed, startWave: 3 });
    const announced = run.mode.status.enemiesLeft;
    run.step(BANNER + seconds(9));
    const names = run.enemies().map((enemy) => enemy.def.name);
    // A whole squad counts as one enemy.
    const left = run.mode.status.enemiesLeft;
    run.simulation.dispose();
    expect(left).toBe(announced);
    return names.join(', ');
  };

  it('runs differ, each fielding one whole lineup; the same seed repeats it', async () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      seen.add(await fightOf(seed));
    }
    expect(seen).toEqual(
      new Set([
        'Light tank, Light tank, Light tank',
        'Scout, Scout, Light tank, Light tank',
        'Heavy tank, Light tank',
        'Light tank, Machine gunner, Sergeant, Rifleman, Rifleman, Rocket soldier, Sergeant, Rifleman',
        'Rocket soldier, Sergeant, Rifleman, Light tank, Light tank',
      ]),
    );
    expect(await fightOf(5)).toBe(await fightOf(5));
  });
});

describe('WaveSurvivalMode: the end of a run', () => {
  it('the player being destroyed ends the run in defeat, and nothing spawns after', async () => {
    const run = await startRun();
    const player = run.simulation.world.ofType(Vehicle).find((v) => v.faction === 'player');
    if (player === undefined) throw new Error('no player');
    run.step(30);
    run.simulation.world.remove(player.id);
    run.step(1);
    expect(run.ended).toEqual([{ outcome: 'defeat', wave: 1 }]);
    expect(run.mode.outcome).toBe('defeat');
    run.step(seconds(10));
    expect(run.spawns).toEqual([]);
    expect(run.ended).toHaveLength(1);
    run.simulation.dispose();
  });

  it('clearing the last wave wins at once (no breather)', async () => {
    const run = await startRun({ startWave: 5 });
    run.step(BANNER + seconds(20), () => run.killEnemies());
    expect(run.ended).toEqual([{ outcome: 'victory', wave: 5 }]);
    expect(run.mode.status.phase).toBe('victory');
    run.simulation.dispose();
  });

  it('a whole run, every enemy destroyed as it arrives: five waves of 1–4 vehicles, then victory', async () => {
    const run = await startRun();
    run.step(seconds(110), () => run.killEnemies());
    expect(run.ended).toEqual([{ outcome: 'victory', wave: 5 }]);
    const starts = run.log
      .filter((line) => line.includes('start'))
      .map((l) => Number(l.split(' ')[0]));
    const perWave = starts.map(
      (from, i) =>
        run.spawns.filter((s) => s.tick >= from && s.tick < (starts[i + 1] ?? Infinity)).length,
    );
    expect(perWave).toEqual([1, 2, 3, 4, 4]);
    run.simulation.dispose();
  });

  it('the same seed gives the same run, event for event', async () => {
    const play = async (): Promise<string[]> => {
      const run = await startRun({ seed: 3 });
      run.step(seconds(60), () => {
        if (run.tick % 90 === 0) run.killEnemies();
      });
      run.simulation.dispose();
      const spawns = run.spawns.map((s) => `${s.tick} ${s.position.x},${s.position.z}`);
      return [...run.log, ...spawns];
    };
    expect(await play()).toEqual(await play());
  });

  it('rejects a start wave outside 1–5', () => {
    expect(() => new WaveSurvivalMode(SLICE_WAVES, { playerId: 1, startWave: 0 })).toThrow();
    expect(() => new WaveSurvivalMode(SLICE_WAVES, { playerId: 1, startWave: 6 })).toThrow();
  });
});

/** Where a lone tank comes out of `name`: 2.5 u inside, centered. */
function gateSpot(name: string): Vec2 {
  const gate = SLICE_ARENA.gates.find((g) => g.name === name);
  if (gate === undefined) throw new Error(`no gate ${name}`);
  return gate.position.add(Vec2.fromHeading(gate.heading).scale(SLICE_WAVES.slots.inset));
}

/** Parks an idle player-side tank on a gate's spawn spot (the player counts as a blocker too). */
function block(run: Run, name: string): number {
  return run.simulation.world.add(
    createVehicle(PLAYER_TANK, {
      transform: { position: gateSpot(name), heading: 0 },
      faction: 'player',
      controller: new ScriptedController(() => IDLE_COMMAND),
    }),
  ).id;
}

const WARNING = seconds(SLICE_WAVES.timing.warning);

describe('WaveSurvivalMode: gate warnings and blocked gates (M5-2)', () => {
  it('nothing comes out of a gate the player is near, even with the others blocked (P65)', async () => {
    const left = SLICE_ARENA.gates.find((gate) => gate.name === 'left');
    if (left === undefined) throw new Error('no left gate');
    const near = left.position.add(Vec2.fromHeading(left.heading).scale(7)); // past `clearance`, inside `playerDistance`
    for (let seed = 1; seed <= 12; seed++) {
      const run = await startRun({ seed, startWave: 2, start: near });
      run.step(BANNER + seconds(6));
      expect(run.spawns.length).toBeGreaterThan(0);
      expect(run.spawns.map(gateOf)).not.toContain('left');
      run.simulation.dispose();
    }
    const run = await startRun({ start: near });
    const blockers = [block(run, 'right'), block(run, 'top')];
    run.step(BANNER + seconds(3));
    expect(run.spawns).toEqual([]);
    blockers.forEach((id) => run.simulation.world.remove(id));
    run.step(WARNING + 1);
    expect(run.spawns).toHaveLength(1);
    run.simulation.dispose();
  });

  it("a group's gate glows 1 s before its tanks come out of that gate", async () => {
    const run = await startRun();
    run.step(BANNER);
    const [warning] = run.warnings;
    const [spawn] = run.spawns;
    if (warning === undefined || spawn === undefined) throw new Error('no warning or spawn');
    expect(warning).toMatchObject({ tick: BANNER - WARNING, count: 1 });
    expect(spawn.tick).toBe(BANNER);
    expect(gateOf(spawn)).toBe(warning.gate);
    run.simulation.dispose();
  });

  it('a spread group warns all three gates together; a pair warns its one gate with count 2', async () => {
    const spread = await startRun({ startWave: 4 });
    spread.step(BANNER);
    const first = spread.warnings.filter((w) => w.tick === BANNER - WARNING);
    expect(new Set(first.map((w) => w.gate))).toEqual(new Set(['left', 'right', 'top']));
    spread.simulation.dispose();
    const pair = await startRun({ startWave: 3 });
    pair.step(BANNER);
    expect(pair.warnings[0]).toMatchObject({ count: 2 });
    pair.simulation.dispose();
  });

  it('a gate blocked when its tanks are due: they warn at another free gate and come out 1 s later', async () => {
    const run = await startRun();
    run.step(BANNER - WARNING + 1);
    const warned = run.warnings[0]?.gate ?? 'none';
    block(run, warned);
    run.step(WARNING);
    expect(run.spawns).toEqual([]);
    const rerouted = run.warnings[1];
    expect(rerouted?.gate).not.toBe(warned);
    run.step(WARNING);
    const [spawn] = run.spawns;
    expect(spawn === undefined ? 'none' : gateOf(spawn)).toBe(rerouted?.gate);
    run.simulation.dispose();
  });

  it('a barricade stood up in a gate blocks it: no tank appears inside it', async () => {
    const run = await startRun();
    run.step(BANNER - WARNING + 1);
    const warned = run.warnings[0]?.gate ?? 'none';
    const place = { position: gateSpot(warned), heading: 0 };
    run.simulation.world.add(new Prop(place, 'barricade', { width: 3, depth: 0.5 }, false));
    run.step(WARNING);
    expect(run.spawns).toEqual([]);
    expect(run.warnings[1]?.gate).not.toBe(warned);
    run.simulation.dispose();
  });

  it('a wreck in a gate blocks it as a barricade does, and burns out after 10 s, so the gate opens (wrecks plan W1)', async () => {
    const run = await startRun();
    const size = { width: INSURGENT_TANK.hull.width, depth: INSURGENT_TANK.hull.length };
    const wreck = run.simulation.world.add(
      new Prop({ position: gateSpot('top'), heading: 0 }, 'wreck', size, false, {
        health: new Health(30),
      }),
    );
    ['left', 'right'].forEach((name) => block(run, name));
    const burnt: number[] = [];
    run.simulation.events.on('WreckBurntOut', () => burnt.push(run.tick));
    run.step(BANNER + seconds(3));
    expect(run.spawns).toEqual([]);
    run.step(seconds(WRECKS.gateBurnout));
    expect(burnt).toHaveLength(1);
    expect(burnt[0]).toBeGreaterThanOrEqual(seconds(WRECKS.gateBurnout));
    expect(run.simulation.world.get(wreck.id)).toBeUndefined();
    run.step(WARNING + 2);
    expect(run.spawns.map(gateOf)).toEqual(['top']);
    run.simulation.dispose();
  });

  it('with every gate blocked it waits; once one clears it warns there and spawns after 1 s', async () => {
    const run = await startRun();
    const blockers = ['left', 'right', 'top'].map((name) => block(run, name));
    run.step(BANNER + seconds(3));
    expect(run.spawns).toEqual([]);
    expect(run.warnings).toEqual([]);
    expect(run.mode.status.enemiesLeft).toBe(1);
    const top = blockers[2];
    if (top === undefined) throw new Error('setup');
    run.simulation.world.remove(top);
    run.step(2);
    expect(run.warnings.map((w) => w.gate)).toEqual(['top']);
    run.step(WARNING);
    expect(run.spawns.map(gateOf)).toEqual(['top']);
    run.simulation.dispose();
  });
});

function playerOf(run: Run): Vehicle {
  const player = run.simulation.world.ofType(Vehicle).find((v) => v.faction === 'player');
  if (player === undefined) throw new Error('no player');
  return player;
}

/** Clears wave 1 (its one tank removed as it arrives) and runs to the start of the breather. */
function clearFirstWave(run: Run): void {
  run.step(BANNER + 1);
  run.killEnemies();
  run.step(1 + seconds(SLICE_WAVES.timing.cleared));
}

describe('WaveSurvivalMode: breather (M5-3)', () => {
  it("when the breather starts the player gets the wave's repair (20 % of max) once", async () => {
    const run = await startRun({ playerHealth: 100 });
    playerOf(run).health.damage(50);
    clearFirstWave(run);
    expect(run.mode.status.phase).toBe('breather');
    expect(playerOf(run).health.current).toBe(70);
    expect(run.breathers).toEqual([
      { wave: 1, seconds: 5, repaired: 20, healthNow: 70, vehicle: playerOf(run).id },
    ]);
    run.step(seconds(3));
    expect(playerOf(run).health.current).toBe(70);
    run.simulation.dispose();
  });

  it('the repair is capped at max armor, and reports what it really added', async () => {
    const run = await startRun({ playerHealth: 100 });
    playerOf(run).health.damage(5);
    clearFirstWave(run);
    expect(playerOf(run).health.current).toBe(100);
    expect(run.breathers[0]).toMatchObject({ repaired: 5, healthNow: 100 });
    run.simulation.dispose();
  });

  it('counts down 5 s with nothing spawning, then wave 2 begins', async () => {
    const run = await startRun({ playerHealth: 100 });
    clearFirstWave(run);
    const before = run.spawns.length;
    expect(run.mode.status.secondsLeft).toBe(5);
    run.step(seconds(2));
    expect(run.mode.status.secondsLeft).toBe(3);
    expect(run.warnings.filter((w) => w.tick > run.tick - seconds(2))).toEqual([]);
    run.step(seconds(3));
    expect(run.spawns.length).toBe(before);
    expect(run.mode.status).toMatchObject({ phase: 'banner', wave: 2 });
    run.simulation.dispose();
  });
});

describe('WaveSurvivalMode: co-op (ADR-0010)', () => {
  function tankOf(run: Run, playerId: number): Vehicle | undefined {
    return run.simulation.world
      .ofType(Vehicle)
      .find((v) => v.controller instanceof PlayerController && v.controller.playerId === playerId);
  }

  it('each player gets a tank of their own, side by side at the start', async () => {
    const run = await startRun({ partners: [2] });
    const first = tankOf(run, 1);
    const second = tankOf(run, 2);
    if (first === undefined || second === undefined) throw new Error('missing a tank');
    expect(first.transform.position.distanceTo(SLICE_ARENA.playerStart.position)).toBeLessThan(
      0.01,
    );
    expect(second.transform.position.distanceTo(first.transform.position)).toBeCloseTo(4, 1);
    expect(second.transform.heading).toBeCloseTo(first.transform.heading, 1);
    run.simulation.dispose();
  });

  it("one player's tank destroyed doesn't end the run; they come back at the breather, at full armor", async () => {
    const run = await startRun({ partners: [2], playerHealth: 100 });
    const second = tankOf(run, 2);
    if (second === undefined) throw new Error('no second tank');
    run.step(30);
    run.simulation.world.remove(second.id);
    run.step(1);
    expect(run.ended).toEqual([]);
    expect(tankOf(run, 2)).toBeUndefined();
    clearFirstWave(run);
    expect(run.mode.status.phase).toBe('breather');
    const back = tankOf(run, 2);
    expect(back?.health.current).toBe(100);
    expect(back?.id).not.toBe(second.id);
    expect(run.breathers.map(({ vehicle }) => vehicle).sort()).toEqual(
      [tankOf(run, 1)?.id, back?.id].sort(),
    );
    run.simulation.dispose();
  });

  it('the run is lost only when every tank is gone', async () => {
    const run = await startRun({ partners: [2] });
    run.step(30);
    const first = tankOf(run, 1);
    const second = tankOf(run, 2);
    if (first === undefined || second === undefined) throw new Error('missing a tank');
    run.simulation.world.remove(first.id);
    run.step(1);
    expect(run.ended).toEqual([]);
    run.simulation.world.remove(second.id);
    run.step(1);
    expect(run.ended).toEqual([{ outcome: 'defeat', wave: 1 }]);
    run.simulation.dispose();
  });
});

describe('WaveSurvivalMode: endless waves', () => {
  const ENDLESS: WaveSurvivalDef = { ...FIRST_LINEUPS, endless: ENDLESS_WAVES };

  /** Removes every enemy as it comes until the wave is over. */
  function clearWave(run: Run): void {
    for (let i = 0; i < seconds(120); i++) {
      const { phase } = run.mode.status;
      if (phase !== 'banner' && phase !== 'fighting') {
        return;
      }
      run.step(1, () => run.killEnemies());
    }
    throw new Error('the wave never cleared');
  }

  it('after wave 5 the run stops at a checkpoint: armor full, a fallen partner back, no victory', async () => {
    const run = await startRun({ def: ENDLESS, startWave: 5, partners: [2], playerHealth: 100 });
    const tanks = () =>
      run.simulation.world.ofType(Vehicle).filter((v) => v.controller instanceof PlayerController);
    const [first, second] = tanks();
    if (first === undefined || second === undefined) throw new Error('missing a tank');
    first.health.damage(60);
    run.simulation.world.remove(second.id);
    clearWave(run);
    expect(run.mode.status.phase).toBe('checkpoint');
    expect(run.ended).toEqual([]);
    expect(tanks().map((tank) => tank.health.current)).toEqual([100, 100]);
    run.step(seconds(30));
    expect(run.mode.status.phase).toBe('checkpoint'); // it waits for the players
    run.simulation.dispose();
  });

  it('keeping going brings a generated wave 6 harder than wave 5; ending is a victory', async () => {
    const run = await startRun({ def: ENDLESS, startWave: 5 });
    clearWave(run);
    run.simulation.tick(new Map(), [{ kind: 'checkpoint', keepGoing: true }]);
    run.simulation.events.flush();
    expect(run.mode.status.phase).toBe('breather');
    run.step(seconds(SLICE_WAVES.timing.breather) + 1);
    expect(run.mode.status).toMatchObject({ phase: 'banner', wave: 6, endless: true });
    expect(run.mode.status.enemiesLeft).toBeGreaterThan(0);

    const stop = await startRun({ def: ENDLESS, startWave: 5 });
    clearWave(stop);
    stop.simulation.tick(new Map(), [{ kind: 'checkpoint', keepGoing: false }]);
    stop.simulation.events.flush();
    expect(stop.ended).toEqual([{ outcome: 'victory', wave: 5 }]);
    run.simulation.dispose();
    stop.simulation.dispose();
  });

  it('in co-op each wave brings half as many enemies again', async () => {
    const solo = await startRun({ startWave: 4 });
    const pair = await startRun({ startWave: 4, crowd: 1.5 });
    expect(pair.mode.status.enemiesLeft).toBe(Math.round(solo.mode.status.enemiesLeft * 1.5));
    solo.simulation.dispose();
    pair.simulation.dispose();
  });
});

describe('WaveSurvivalMode: computer allies', () => {
  const ENDLESS: WaveSurvivalDef = { ...FIRST_LINEUPS, endless: ENDLESS_WAVES };
  const allies = (run: Run): Vehicle[] =>
    run.simulation.world.ofType(Vehicle).filter((v) => run.mode.isAlly(v.id));

  function clearWave(run: Run): void {
    for (let i = 0; i < seconds(120); i++) {
      const { phase } = run.mode.status;
      if (phase !== 'banner' && phase !== 'fighting') {
        return;
      }
      run.step(1, () => run.killEnemies());
    }
    throw new Error('the wave never cleared');
  }

  /** Allies of only these kinds, at these limits. */
  const only = (
    kinds: { unit: EnemyDef; fromTier: number }[],
    first: number,
    perTier: number,
  ): AllyDef => ({ kinds, power: { first, perTier }, mostUnits: 6 });

  it('start as squads behind you on your side within the first power limit, driven by the AI, counting for nothing in the wave', async () => {
    const run = await startRun({ allies: ALLIES });
    const units = allies(run);
    expect(units.length).toBeGreaterThan(0);
    for (const unit of units) {
      expect(unit.faction).toBe('player');
      expect(unit.infantry).toBeDefined(); // squads only in waves 1 to 5
      expect(unit.controller instanceof PlayerController).toBe(false);
      expect(unit.transform.position.z).toBeLessThan(SLICE_ARENA.playerStart.position.z);
    }
    expect(run.mode.status.enemiesLeft).toBe(1); // wave 1's one tank
    run.simulation.dispose();
  });

  it('a destroyed ally is made up for at the checkpoint, not at a breather', async () => {
    const tanks = only([{ unit: LIGHT, fromTier: 1 }], unitPower(LIGHT), 0);
    const run = await startRun({ def: ENDLESS, startWave: 4, allies: tanks });
    const [tank] = allies(run);
    if (tank === undefined) throw new Error('no ally');
    run.simulation.world.remove(tank.id);
    run.step(1);
    clearWave(run); // wave 4
    run.step(seconds(10));
    expect(run.mode.status.wave).toBe(5);
    expect(allies(run)).toEqual([]);
    clearWave(run); // wave 5: the checkpoint
    expect(run.mode.status.phase).toBe('checkpoint');
    const back = allies(run);
    expect(back).toHaveLength(1);
    expect(back[0]?.id).not.toBe(tank.id);
    run.simulation.dispose();
  });

  it("allies left standing don't keep the run going once your tank is gone", async () => {
    const run = await startRun({ allies: ALLIES });
    run.step(30);
    run.simulation.world.remove(playerOf(run).id);
    run.step(1);
    expect(run.ended).toEqual([{ outcome: 'defeat', wave: 1 }]);
    run.simulation.dispose();
  });

  it('grow at each checkpoint: the survivors stay and the next limit is topped up, with kinds the tier allows', async () => {
    // Tier 1: one rifle squad (15.2 of 16). Tier 2: 23, so 7.8 left: only a light tank fits.
    const grow = only(
      [
        { unit: RIFLE_SQUAD, fromTier: 1 },
        { unit: LIGHT, fromTier: 2 },
      ],
      16,
      7,
    );
    const run = await startRun({ def: ENDLESS, startWave: 5, allies: grow });
    const tanks = () => allies(run).filter((v) => v.infantry === undefined);
    const squad = allies(run).map((v) => v.id);
    expect(squad).toHaveLength(1 + (RIFLE_SQUAD.followers?.length ?? 0));
    expect(tanks()).toEqual([]);
    clearWave(run);
    expect(run.mode.status.phase).toBe('checkpoint');
    expect(tanks()).toHaveLength(1);
    expect(allies(run).filter((v) => squad.includes(v.id))).toHaveLength(squad.length);

    run.simulation.dispose();
  });
});

describe('WaveSurvivalMode: boosts (boosts plan)', () => {
  const ENDLESS: WaveSurvivalDef = { ...FIRST_LINEUPS, endless: ENDLESS_WAVES };
  const boost = (run: Run, id: string, player = 1): void => {
    run.simulation.tick(new Map(), [{ kind: 'boost', player, boost: id }]);
    run.tick++;
    run.simulation.events.flush();
  };
  const allies = (run: Run): Vehicle[] =>
    run.simulation.world
      .ofType(Vehicle)
      .filter((v) => v.faction === 'player' && !(v.controller instanceof PlayerController));
  const player = (run: Run): Vehicle => {
    const tank = run.simulation.world
      .ofType(Vehicle)
      .find((v) => v.controller instanceof PlayerController);
    if (tank === undefined) throw new Error('no player tank');
    return tank;
  };

  it('an ally boost brings its unit at the start; a second boost from the same player does nothing', async () => {
    const run = await startRun();
    const before = allies(run).length;
    boost(run, 'boost-light-tank');
    const after = allies(run);
    expect(after).toHaveLength(before + 1);
    expect(after.at(-1)?.def.name).toBe(LIGHT.vehicle.name);
    boost(run, 'boost-heavy-tank');
    expect(allies(run)).toHaveLength(before + 1);
    run.simulation.dispose();
  });

  it('a buff boost works on your tank for the match: thicker armor raises its max', async () => {
    const run = await startRun({ playerHealth: 100 });
    boost(run, 'boost-armor');
    expect(player(run).health.max).toBeCloseTo(120, 6);
    expect(player(run).health.current).toBeCloseTo(120, 6);
    run.simulation.dispose();
  });

  it('the head start moves a fresh run on to wave 6, with its allies; the waves skipped were never cleared', async () => {
    const run = await startRun({ def: ENDLESS, allies: ALLIES });
    const alliesBefore = allies(run).length;
    boost(run, 'boost-head-start');
    expect(run.mode.status).toMatchObject({ phase: 'banner', wave: 6 });
    expect(allies(run).length).toBeGreaterThan(alliesBefore);
    expect(run.log.filter((line) => line.includes('cleared'))).toEqual([]);
    run.simulation.dispose();
  });

  it('the head start does nothing once wave 1 is under way', async () => {
    const run = await startRun({ def: ENDLESS });
    run.step(BANNER + 1);
    boost(run, 'boost-head-start');
    expect(run.mode.status.wave).toBe(1);
    run.simulation.dispose();
  });
});
