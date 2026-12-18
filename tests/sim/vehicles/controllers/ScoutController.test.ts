import { describe, expect, it } from 'vitest';
import type { BoxDef } from '../../../../src/sim/arena/ArenaDef';
import { angleDelta, degToRad } from '../../../../src/sim/core/angles';
import { Vec2 } from '../../../../src/sim/core/Vec2';
import { SCOUT_AI } from '../../../../src/sim/defs/ai';
import { IDLE_COMMAND, type VehicleCommand } from '../../../../src/sim/vehicles/VehicleCommand';
import { ScoutController } from '../../../../src/sim/vehicles/controllers/ScoutController';
import { FakeWorld, fakeVehicle, type FakeVehicle } from '../../ai/fakeWorld';

interface Scene {
  readonly world: FakeWorld;
  readonly scout: ScoutController;
  readonly me: FakeVehicle;
  readonly player: FakeVehicle;
  decide(): VehicleCommand;
}

/** A scout at `from` facing +z, the player at the origin. */
function scene(from = new Vec2(6.5, 0), id = 2, cover: readonly BoxDef[] = []): Scene {
  const world = new FakeWorld(cover);
  const player = world.add(fakeVehicle(1, 'player', Vec2.ZERO));
  const me = world.add(fakeVehicle(id, 'insurgent', from));
  const scout = new ScoutController(SCOUT_AI);
  let tick = 0;
  const decide = (): VehicleCommand =>
    scout.decide({ tick: tick++, commands: new Map(), vehicle: me, world });
  return { world, scout, me, player, decide };
}

/** Which way round the player its next point is: positive = clockwise from above. */
function wayRound(s: Scene): number {
  const spot = s.scout.debug.spot ?? Vec2.ZERO;
  return angleDelta(s.me.transform.position.heading(), spot.heading());
}

/** Every road is a long way round, so it finds no way round the player either way. */
function noWayRound(s: Scene): void {
  s.world.findPath = (from, to) => [from.add(new Vec2(0, 30)), to];
}

const NEAREST_CIRCLE = Math.min(...SCOUT_AI.circle.radii);

describe('ScoutController', () => {
  it('heads for a point part of the way round the player, and keeps rolling', () => {
    const s = scene();
    for (let i = 0; i < 20; i++) expect(s.decide().throttle).toBeGreaterThan(0);
    const spot = s.scout.debug.spot ?? Vec2.ZERO;
    expect(SCOUT_AI.circle.radii.some((r) => Math.abs(r - spot.length()) < 1e-9)).toBe(true);
    expect(Math.abs(wayRound(s))).toBeGreaterThan(degToRad(30));
  });

  it('two scouts from the same gate go round opposite ways', () => {
    const [a, b] = [scene(undefined, 2), scene(undefined, 3)];
    a.decide();
    b.decide();
    expect(Math.sign(wayRound(a))).toBe(-Math.sign(wayRound(b)));
  });

  it('turns back when the road onward is a long way round', () => {
    const s = scene();
    s.decide();
    const first = Math.sign(wayRound(s));
    s.world.findPath = (from, to) =>
      Math.sign(angleDelta(from.heading(), to.heading())) === first
        ? [from.add(new Vec2(0, 30)), to]
        : [to];
    for (let i = 0; i < 31; i++) s.decide();
    expect(Math.sign(wayRound(s))).toBe(-first);
  });

  it('keeps its gun on the player while driving, and fires when on target', () => {
    const s = scene();
    s.me.turret.heading = -Math.PI / 2;
    const command = s.decide();
    expect(command.aimPoint).toEqual(Vec2.ZERO);
    expect(command.firePrimary).toBe(true);
    expect(command.throttle).toBeGreaterThan(0);
  });

  it('holds fire off target, out of sight, out of range, or with an ally in the way', () => {
    const off = scene();
    off.me.turret.heading = 0;
    expect(off.decide().firePrimary).toBe(false);

    const blind = scene();
    blind.me.turret.heading = -Math.PI / 2;
    blind.world.sight = () => false;
    expect(blind.decide().firePrimary).toBe(false);

    const far = scene(new Vec2(SCOUT_AI.gun.range + 2, 0));
    far.me.turret.heading = -Math.PI / 2;
    expect(far.decide().firePrimary).toBe(false);

    const blocked = scene();
    blocked.me.turret.heading = -Math.PI / 2;
    blocked.world.add(fakeVehicle(5, 'insurgent', new Vec2(3, 0)));
    expect(blocked.decide().firePrimary).toBe(false);
    expect(blocked.scout.debug.allyInLine).toBe(true);
  });

  it('wedged, it keeps trying to back out however often it happens', () => {
    const s = scene();
    let reversing = 0;
    let late = 0;
    for (let i = 0; i < 60 * 30; i++) {
      const back = s.decide().throttle < 0; // the test never moves it
      reversing += back ? 1 : 0;
      late += back && i > 60 * 20 ? 1 : 0;
    }
    expect(reversing).toBeGreaterThan(0);
    expect(late).toBeGreaterThan(0);
  });

  it('when smoke hides the player it charges through where it last saw them, firing (P69)', () => {
    const s = scene(new Vec2(8, 0));
    s.me.turret.heading = -Math.PI / 2;
    s.decide();
    s.world.sight = (_from, _to, line) => line?.throughSmoke === true;
    let shots = 0;
    for (let i = 0; i < 90; i++) {
      const command = s.decide();
      const aim = command.aimPoint ?? Vec2.ZERO;
      s.me.turret.heading = aim.sub(s.me.transform.position).heading();
      shots += command.firePrimary ? 1 : 0;
    }
    expect(shots).toBeGreaterThan(40);
    // Out the other side of the player, not round them.
    expect(s.scout.debug.spot?.x).toBeCloseTo(-SCOUT_AI.rush.beyond, 6);
    expect(s.scout.debug.spot?.z).toBeCloseTo(0, 6);
    s.world.sight = () => true;
    for (let i = 0; i < 31; i++) s.decide();
    expect(
      SCOUT_AI.circle.radii.some((r) => Math.abs(r - (s.scout.debug.spot?.length() ?? 0)) < 1e-6),
    ).toBe(true);
  });

  it('with no way round, it closes in only as far as its nearest circle', () => {
    const s = scene(new Vec2(15, 0));
    noWayRound(s);
    expect(s.decide().throttle).toBeGreaterThan(0);
    expect(s.scout.debug.spot?.x).toBeCloseTo(NEAREST_CIRCLE, 6);
    expect(s.scout.debug.spot?.z).toBeCloseTo(0, 6);
  });

  it('with no way round and already too close, it backs out to its circle, not onto the player (soak seed 21)', () => {
    const s = scene(new Vec2(2.5, 0));
    noWayRound(s);
    s.decide();
    expect(s.scout.debug.spot?.x).toBeCloseTo(NEAREST_CIRCLE, 6);
    expect(s.scout.debug.spot?.z).toBeCloseTo(0, 6);
  });

  it('with no way round and already on its circle, it drives on round it rather than park where it is', () => {
    const s = scene(new Vec2(NEAREST_CIRCLE, 0));
    noWayRound(s);
    expect(s.decide().throttle).toBeGreaterThan(0);
    const spot = s.scout.debug.spot ?? Vec2.ZERO;
    expect(spot.distanceTo(new Vec2(NEAREST_CIRCLE, 0))).toBeGreaterThan(
      SCOUT_AI.driving.arriveRadius,
    );
    expect(SCOUT_AI.circle.radii.some((r) => Math.abs(r - spot.length()) < 1e-6)).toBe(true);
  });

  it('with no way round and cover straight in on its nearest circle, it takes the next open spot on its circles', () => {
    const crate = { center: new Vec2(NEAREST_CIRCLE, 0), width: 2, depth: 2 };
    const s = scene(new Vec2(15, 0), 2, [crate]);
    noWayRound(s);
    s.decide();
    const spot = s.scout.debug.spot ?? Vec2.ZERO;
    expect(SCOUT_AI.circle.radii.some((r) => Math.abs(r - spot.length()) < 1e-6)).toBe(true);
    expect(s.world.navGrid.isOpenAt(spot)).toBe(true);
    expect(spot.x).toBeGreaterThan(crate.center.x + crate.width / 2);
  });

  it('with nobody to fight it idles', () => {
    const s = scene();
    s.player.health.depleted = true;
    expect(s.decide()).toEqual(IDLE_COMMAND);
    expect(s.scout.debug.state).toBe('idle');
  });
});
