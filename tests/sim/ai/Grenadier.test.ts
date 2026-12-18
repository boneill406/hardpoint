import { describe, expect, it } from 'vitest';
import { Grenadier } from '../../../src/sim/ai/Grenadier';
import type { GrenadeAiDef } from '../../../src/sim/ai/InfantryAiDef';
import { Squad } from '../../../src/sim/ai/Squad';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { SERGEANT_AI } from '../../../src/sim/defs/ai';
import { SERGEANT } from '../../../src/sim/defs/infantry';
import { FakeWorld, fakeVehicle, type FakeVehicle } from './fakeWorld';

function grenadeAi(): GrenadeAiDef {
  if (SERGEANT_AI.grenade === undefined) {
    throw new Error('the sergeant has grenades');
  }
  return SERGEANT_AI.grenade;
}
const GRENADE = grenadeAi();

interface Scene {
  readonly world: FakeWorld;
  readonly squad: Squad;
  readonly me: FakeVehicle;
  readonly tank: FakeVehicle;
  readonly grenadier: Grenadier;
}

/** A sergeant at the origin and your tank `at`, in a squad of his own. */
function scene(at: Vec2): Scene {
  const world = new FakeWorld();
  const me = world.add({ ...fakeVehicle(1, 'insurgent', Vec2.ZERO), def: SERGEANT });
  const tank = world.add(fakeVehicle(2, 'player', at));
  return {
    world,
    squad: new Squad(SERGEANT_AI.squad),
    me,
    tank,
    grenadier: new Grenadier(GRENADE),
  };
}

/** Watches the tank for `seconds` (60 ticks a second) from `tick`; the tick after. */
function watchFor(s: Scene, seconds: number, tick = 0): number {
  const end = tick + seconds * 60;
  for (let t = tick; t < end; t++) s.grenadier.watch(s.tank, t);
  return end;
}

/** One of the squad sees the tank where it is, at `tick`. */
function sight(s: Scene, tick: number): void {
  s.squad.sense(s.world, s.me, s.tank, tick, false, true);
}

describe('Grenadier: when a sergeant throws (P3)', () => {
  it('at a tank he sees that has sat still 2 s in his range, there', () => {
    const s = scene(new Vec2(0, 7));
    const early = watchFor(s, 1.5);
    expect(s.grenadier.choose(s.me, s.tank, s.world, s.squad, true, early)).toBeUndefined();
    const later = watchFor(s, 0.6, early);
    expect(s.grenadier.choose(s.me, s.tank, s.world, s.squad, true, later)).toEqual(new Vec2(0, 7));
  });

  it('not at one that keeps moving, however slowly it adds up', () => {
    const s = scene(new Vec2(0, 7));
    let tick = 0;
    for (; tick < 60 * 4; tick++) {
      // 0.8 u/s: more than 1 u in any 2 s.
      s.tank.transform = { position: new Vec2(tick * (0.8 / 60) - 1.6, 7), heading: 0 };
      s.grenadier.watch(s.tank, tick);
    }
    expect(s.grenadier.choose(s.me, s.tank, s.world, s.squad, true, tick)).toBeUndefined();
  });

  it('not nearer than 4 u or further than 9 u', () => {
    for (const z of [3, 10]) {
      const s = scene(new Vec2(0, z));
      const tick = watchFor(s, 3);
      expect(s.grenadier.choose(s.me, s.tank, s.world, s.squad, true, tick)).toBeUndefined();
    }
  });

  it('out of sight, where the squad last saw it, if that was within 4 s', () => {
    const s = scene(new Vec2(2, 6));
    sight(s, 0);
    s.tank.transform = { position: new Vec2(0, 6), heading: 0 };
    expect(s.grenadier.choose(s.me, s.tank, s.world, s.squad, false, 60 * 3)).toEqual(
      new Vec2(2, 6),
    );
    expect(s.grenadier.choose(s.me, s.tank, s.world, s.squad, false, 60 * 5)).toBeUndefined();
  });

  it('not where cover its arc cannot clear would stop it short', () => {
    const s = scene(new Vec2(0, 7));
    s.world.lobbed = (_shooter, aim) => aim.scale(0.6);
    const tick = watchFor(s, 3);
    expect(s.grenadier.choose(s.me, s.tank, s.world, s.squad, true, tick)).toBeUndefined();
  });

  it('not with a friend near where it would land, nor before the next grenade is ready', () => {
    const s = scene(new Vec2(0, 7));
    const tick = watchFor(s, 3);
    const friend = s.world.add(fakeVehicle(3, 'insurgent', new Vec2(1.5, 7)));
    expect(s.grenadier.choose(s.me, s.tank, s.world, s.squad, true, tick)).toBeUndefined();
    friend.transform = { position: new Vec2(6, 7), heading: 0 };
    s.me.utilityReload = 0.5;
    expect(s.grenadier.choose(s.me, s.tank, s.world, s.squad, true, tick)).toBeUndefined();
    s.me.utilityReload = 1;
    expect(s.grenadier.choose(s.me, s.tank, s.world, s.squad, true, tick)).toEqual(new Vec2(0, 7));
  });
});
