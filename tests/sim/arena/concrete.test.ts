import { describe, expect, it } from 'vitest';
import type { ArenaDef, ConcretePiece } from '../../../src/sim/arena/ArenaDef';
import { Prop } from '../../../src/sim/arena/Prop';
import { strewCover } from '../../../src/sim/arena/strewCover';
import { Rng } from '../../../src/sim/core/Rng';
import { Simulation } from '../../../src/sim/core/Simulation';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { CONCRETE } from '../../../src/sim/defs/concrete';
import { WAVE_ARENA } from '../../../src/sim/defs/arenas';
import { PLAYER_TANK } from '../../../src/sim/defs/vehicles';
import { LIGHT_CANNON } from '../../../src/sim/defs/weapons';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { IDLE_COMMAND, type VehicleCommand } from '../../../src/sim/vehicles/VehicleCommand';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';
import { seconds } from '../physics/overlap';

// Concrete plan: barriers and wall blocks, worn by hits harder than concrete.

const barrier: ConcretePiece = {
  kind: 'concreteBarrier',
  box: { center: new Vec2(0, 8), width: 2.4, depth: 0.6 },
};
const wall = (x: number): ConcretePiece => ({
  kind: 'concreteWall',
  box: { center: new Vec2(x, 8), width: 1.5, depth: 0.7 },
});

function room(concrete: readonly ConcretePiece[]): ArenaDef {
  return {
    name: 'Yard',
    width: 40,
    depth: 40,
    wall: { thickness: 1, height: 2 },
    playerStart: { position: Vec2.ZERO, heading: 0 },
    gates: [],
    pillars: [],
    crates: [],
    concrete,
  };
}

async function yard(
  concrete: readonly ConcretePiece[],
  command: VehicleCommand,
): Promise<{ simulation: Simulation; hits: SimEvents['BarricadeHit'][] }> {
  const simulation = new Simulation({
    seed: 1,
    physics: await RapierPhysicsWorld.create(),
    arena: room(concrete),
  });
  const hits: SimEvents['BarricadeHit'][] = [];
  simulation.events.on('BarricadeHit', (event) => hits.push(event));
  simulation.world.add(
    createVehicle(PLAYER_TANK, {
      transform: { position: Vec2.ZERO, heading: 0 },
      faction: 'player',
      controller: new ScriptedController(() => command),
    }),
  );
  return { simulation, hits };
}

function run(simulation: Simulation, duration: number): void {
  for (let i = 0; i < seconds(duration); i++) {
    simulation.tick(new Map());
    simulation.events.flush();
  }
}

const concreteOf = (simulation: Simulation): Prop[] =>
  simulation.world.ofType(Prop).filter((prop) => prop.kind !== 'wreck');

describe('concrete', () => {
  it('stands as props of its own kind, each with its health', async () => {
    const { simulation } = await yard([barrier, wall(-6), wall(-4.5)], IDLE_COMMAND);
    run(simulation, 0.1);
    const props = concreteOf(simulation);
    expect(props.map((prop) => prop.kind)).toEqual([
      'concreteBarrier',
      'concreteWall',
      'concreteWall',
    ]);
    expect(props.map((prop) => prop.health?.current)).toEqual([40, 60, 60]);
    simulation.dispose();
  });

  it('machine-gun rounds never scratch it', async () => {
    const { simulation, hits } = await yard([barrier], { ...IDLE_COMMAND, fireSecondary: true });
    run(simulation, 3);
    expect(hits).toEqual([]);
    expect(concreteOf(simulation)[0]?.health?.current).toBe(40);
    simulation.dispose();
  });

  it('the light cannon loses its hardness on each hit: a barrier goes in two shots', async () => {
    const { simulation, hits } = await yard([barrier], { ...IDLE_COMMAND, firePrimary: true });
    run(simulation, 6);
    expect(hits[0]?.damage).toBe(LIGHT_CANNON.damage - CONCRETE.hardness);
    expect(hits.filter((hit) => hit.destroyed)).toHaveLength(1);
    expect(hits).toHaveLength(2);
    expect(concreteOf(simulation)).toEqual([]);
    simulation.dispose();
  });

  it('a wall goes a block at a time: shot through, the blocks beside it stand', async () => {
    const blocks = [wall(-1.5), wall(0), wall(1.5)];
    const { simulation, hits } = await yard(blocks, { ...IDLE_COMMAND, firePrimary: true });
    run(simulation, 7);
    expect(hits.filter((hit) => hit.destroyed)).toHaveLength(1);
    const left = concreteOf(simulation).map((prop) => prop.transform.position.x);
    expect(left).toEqual([-1.5, 1.5]);
    simulation.dispose();
  });
});

describe('concrete in strewn cover', () => {
  const area = { center: Vec2.ZERO, width: 46, depth: 46 };

  it('lays walls as blocks end to end, all inside the room', () => {
    let walls = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const cover = strewCover(new Rng(seed), area, [], WAVE_ARENA.cover);
      for (const { box } of cover.concrete) {
        expect(Math.abs(box.center.x) + box.width / 2).toBeLessThanOrEqual(23);
        expect(Math.abs(box.center.z) + box.depth / 2).toBeLessThanOrEqual(23);
      }
      const blocks = cover.concrete.filter((piece) => piece.kind === 'concreteWall');
      walls += blocks.length;
      for (const { box } of blocks) {
        const length = Math.max(box.width, box.depth);
        expect(length).toBeCloseTo(CONCRETE.pieces.concreteWall.length);
        const touching = blocks.filter(
          ({ box: other }) => other !== box && other.center.distanceTo(box.center) < length + 1e-6,
        );
        expect(touching.length).toBeGreaterThanOrEqual(1);
      }
    }
    expect(walls).toBeGreaterThan(0);
  });

  it('without concrete in its def, lays none', () => {
    const plain = { ...WAVE_ARENA.cover, concrete: undefined };
    const cover = strewCover(new Rng(7), area, [], plain);
    expect(cover.concrete).toEqual([]);
    expect(cover.concreteSpots).toBe(0);
    expect(cover.pillars.length + cover.crates.length).toBeGreaterThan(0);
  });
});
