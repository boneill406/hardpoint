import { Quaternion, Vector3 } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import { RagdollWorld } from '../../../src/render/ragdoll/RagdollWorld';
import type { ThrownPart } from '../../../src/render/ragdoll/ThrownPart';
import { Arena } from '../../../src/sim/arena/Arena';
import { Prop } from '../../../src/sim/arena/Prop';
import { EventBus } from '../../../src/sim/core/EventBus';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { World } from '../../../src/sim/core/World';
import { SLICE_ARENA } from '../../../src/sim/defs/arenas';

const HALF = new Vector3(0.3, 0.15, 0.5);

function crates(): Prop[] {
  const world = new World(new EventBus<SimEvents>());
  const size = { width: 1.5, depth: 1.5 };
  world.add(new Prop({ position: new Vec2(0, 5), heading: 0 }, 'crate', size, true));
  return world.all().filter((entity): entity is Prop => entity instanceof Prop);
}

/** A turret's worth of steel dropped flat from `y` over the crate. */
function drop(physics: RagdollWorld, x: number): ThrownPart {
  return physics.throwPart({
    half: HALF,
    position: new Vector3(x, 2, 5),
    rotation: Quaternion.Identity(),
    velocity: Vector3.Zero(),
    spin: Vector3.Zero(),
  });
}

const heightOf = (part: ThrownPart): number => part.pose(1).getTranslation().y;
function play(physics: RagdollWorld, seconds: number): void {
  for (let i = 0; i < seconds * 60; i++) physics.step(1 / 60);
}

describe('a part thrown off a wreck', () => {
  it('falls to the floor when what it came to rest on is destroyed, not left in the air', async () => {
    const physics = await RagdollWorld.load(new Arena(SLICE_ARENA));
    physics.syncProps(crates());
    const part = drop(physics, 0);
    play(physics, 9);
    expect(part.asleep).toBe(true);
    expect(heightOf(part)).toBeGreaterThan(1);
    physics.syncProps([]);
    expect(part.asleep).toBe(false);
    play(physics, 9);
    expect(part.asleep).toBe(true);
    expect(heightOf(part)).toBeCloseTo(HALF.y, 1);
    physics.clear();
  });

  it('lying elsewhere stays asleep; one whose wreck is gone never comes back', async () => {
    const physics = await RagdollWorld.load(new Arena(SLICE_ARENA));
    const empty = physics.system.GetNumBodies();
    physics.syncProps(crates());
    const away = drop(physics, 6);
    const gone = drop(physics, 0);
    play(physics, 9);
    gone.remove();
    physics.syncProps([]);
    expect(away.asleep).toBe(true);
    expect(gone.asleep).toBe(true);
    expect(physics.system.GetNumBodies()).toBe(empty);
    physics.clear();
  });
});
