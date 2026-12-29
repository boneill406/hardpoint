import { describe, expect, it } from 'vitest';
import { angleDelta, degToRad } from '../../../../src/sim/core/angles';
import { Vec2 } from '../../../../src/sim/core/Vec2';
import type { AiDef } from '../../../../src/sim/ai/AiDef';
import { HEAVY_AI, INSURGENT_AI } from '../../../../src/sim/defs/ai';
import { LIGHT_TANK_CANNON } from '../../../../src/sim/defs/enemyWeapons';
import { AiController } from '../../../../src/sim/vehicles/controllers/AiController';
import { IDLE_COMMAND, type VehicleCommand } from '../../../../src/sim/vehicles/VehicleCommand';
import { FakeWorld, fakeVehicle, type FakeVehicle } from '../../ai/fakeWorld';

const ENGAGE = INSURGENT_AI.engage;

interface Scene {
  readonly world: FakeWorld;
  readonly ai: AiController;
  readonly me: FakeVehicle;
  readonly player: FakeVehicle;
  tick: number;
  decide(): VehicleCommand;
}

/** An insurgent at `from` and the player at the origin, facing +z. */
function scene(from = new Vec2(0, 15), def: AiDef = INSURGENT_AI, world = new FakeWorld()): Scene {
  const player = world.add(fakeVehicle(1, 'player', Vec2.ZERO));
  const me = world.add(fakeVehicle(2, 'insurgent', from, Math.PI));
  const ai = new AiController(def);
  const s: Scene = {
    world,
    ai,
    me,
    player,
    tick: 0,
    decide: () => ai.decide({ tick: s.tick++, commands: new Map(), vehicle: me, world }),
  };
  return s;
}

/** Puts the tank on its chosen spot, facing the target, turret on target, and lets it notice. */
function arriveAndEngage(s: Scene): void {
  s.decide();
  const spot = s.ai.debug.spot;
  if (spot === undefined) throw new Error('no spot');
  const facing = s.player.transform.position.sub(spot).heading();
  s.me.transform = { position: spot, heading: facing };
  s.me.turret.heading = facing;
  s.decide();
}

describe('AiController: Advance', () => {
  it('picks a firing spot on the rings with sight of the player, and drives toward it', () => {
    const s = scene();
    const command = s.decide();
    const spot = s.ai.debug.spot;
    expect(s.ai.debug.state).toBe('advance');
    expect(spot).toBeDefined();
    const range = spot?.distanceTo(s.player.transform.position) ?? 0;
    expect(ENGAGE.rings.some((ring) => Math.abs(ring - range) < 1e-9)).toBe(true);
    // Facing the spot already (heading π, spot below it): drive.
    expect(command.throttle).toBeGreaterThan(0);
  });

  it('on the way in, it aims and fires at a player it can see within range (M7-2)', () => {
    const s = scene(new Vec2(0, 15));
    s.me.turret.heading = Math.PI; // on target
    const command = s.decide();
    expect(command.throttle).toBeGreaterThan(0);
    expect(command.aimPoint).toEqual(s.player.transform.position);
    expect(command.firePrimary).toBe(true);
    expect(command.fireSecondary).toBe(true); // a heavy's machine gun follows the same turret
  });

  it('on the way in, it holds fire out of range, out of sight or with an ally in the way', () => {
    const far = scene(new Vec2(0, ENGAGE.maxRange + 2));
    far.me.turret.heading = Math.PI;
    expect(far.decide().firePrimary).toBe(false);

    const blind = scene(new Vec2(0, 15));
    blind.me.turret.heading = Math.PI;
    blind.world.sight = () => false;
    expect(blind.decide().firePrimary).toBe(false);

    const blocked = scene(new Vec2(0, 15));
    blocked.me.turret.heading = Math.PI;
    blocked.world.add(fakeVehicle(3, 'insurgent', new Vec2(0, 7)));
    const command = blocked.decide();
    expect(command.throttle).toBeGreaterThan(0);
    expect(command.firePrimary).toBe(false);
  });

  it('with `fireOnMove` off, the gun points along the path until it stops', () => {
    const def = { ...INSURGENT_AI, engage: { ...ENGAGE, fireOnMove: false } };
    const s = scene(new Vec2(0, 15), def);
    s.me.turret.heading = Math.PI;
    const command = s.decide();
    expect(command.firePrimary).toBe(false);
    expect(command.aimPoint).toBeDefined();
    expect(command.aimPoint).not.toEqual(s.player.transform.position);
  });

  it('the nearest spot wins: from straight above, the 12 u spot straight above the player', () => {
    const s = scene(new Vec2(0, 15));
    s.decide();
    expect(s.ai.debug.spot?.x).toBeCloseTo(0, 9);
    expect(s.ai.debug.spot?.z).toBeCloseTo(12, 9);
  });

  it('on reaching the spot with sight of the player, it engages', () => {
    const s = scene();
    arriveAndEngage(s);
    expect(s.ai.debug.state).toBe('engage');
  });

  it('on reaching the spot without sight, it repositions instead', () => {
    const s = scene();
    s.decide();
    const spot = s.ai.debug.spot;
    if (spot === undefined) throw new Error('no spot');
    s.me.transform = { position: spot, heading: Math.PI };
    s.world.sight = (from) => from.distanceTo(spot) > 0.5; // blind from exactly here
    s.decide();
    expect(s.ai.debug.state).toBe('reposition');
  });

  it('with no route because it is already about where it wants to be, it fights from there (M7-4a)', () => {
    // Just short of its spot, in the same nav cell: no waypoints between them.
    const s = scene(new Vec2(0.4, 12.4));
    s.world.findPath = () => [];
    s.decide();
    s.decide();
    expect(s.ai.debug.state).toBe('engage');
  });

  it('with no route and no sight of the player, it keeps looking for another spot (M7-4a)', () => {
    const s = scene(new Vec2(0.4, 12.4));
    s.decide();
    const first = s.ai.debug.spot;
    s.world.findPath = () => [];
    s.world.sight = (from) => from.distanceTo(new Vec2(0, 12)) > 3;
    for (let i = 0; i < 60; i++) s.decide();
    expect(s.ai.debug.spot).not.toEqual(first);
  });

  it('with nobody to fight it idles', () => {
    const s = scene();
    s.player.health.depleted = true;
    expect(s.decide()).toEqual(IDLE_COMMAND);
    expect(s.ai.debug.state).toBe('idle');
  });
});

describe('AiController: a heavy stands its ground (M7-2b)', () => {
  it('with the player close and in sight, stops and turns to face them instead of driving to a spot', () => {
    const s = scene(new Vec2(0, 6), HEAVY_AI);
    s.me.transform = { ...s.me.transform, heading: 0 }; // the player is right behind it
    for (let i = 0; i < 60; i++) {
      const command = s.decide();
      expect(s.ai.debug.state).toBe('engage');
      expect(command.throttle).toBe(0);
      expect(Math.abs(command.turn)).toBe(1);
    }
  });

  it('close but out of sight, it goes looking; a light tank always picks a spot', () => {
    const blind = scene(new Vec2(0, 6), HEAVY_AI);
    blind.world.sight = (from) => from.distanceTo(new Vec2(0, 6)) > 1;
    blind.decide();
    expect(blind.ai.debug.state).toBe('advance');
    const light = scene(new Vec2(0, 6));
    light.decide();
    expect(light.ai.debug.state).toBe('advance');
  });
});

describe('AiController: Engage', () => {
  it('stops, and turns its hull until the player is within 15° of the nose', () => {
    const s = scene();
    arriveAndEngage(s);
    // Hull turned 40° away from the player: it turns back (sign toward the player).
    const facing = s.me.transform.heading;
    s.me.transform = { ...s.me.transform, heading: facing + degToRad(40) };
    const turning = s.decide();
    expect(turning.throttle).toBe(0);
    expect(Math.sign(turning.turn)).toBe(Math.sign(angleDelta(s.me.transform.heading, facing)));
    s.me.transform = { ...s.me.transform, heading: facing + degToRad(10) };
    expect(s.decide().turn).toBe(0);
  });

  it('fires only when the turret is on target and the player is in sight', () => {
    const s = scene();
    arriveAndEngage(s);
    const onTarget = s.me.turret.heading;
    s.me.turret.heading = onTarget + degToRad(10);
    expect(s.decide().firePrimary).toBe(false);
    s.me.turret.heading = onTarget;
    expect(s.decide().firePrimary).toBe(true);
    s.world.sight = () => false;
    expect(s.decide().firePrimary).toBe(false);
  });

  it('once holding the trigger, keeps holding through small aim drift (up to 3 × 2°), so a windup survives tracking', () => {
    const s = scene();
    arriveAndEngage(s);
    const onTarget = s.me.turret.heading;
    expect(s.decide().firePrimary).toBe(true);
    s.me.turret.heading = onTarget + degToRad(5);
    expect(s.decide().firePrimary).toBe(true);
    s.me.turret.heading = onTarget + degToRad(7);
    expect(s.decide().firePrimary).toBe(false);
    // Not holding any more: back to the strict 2° to start again.
    s.me.turret.heading = onTarget + degToRad(5);
    expect(s.decide().firePrimary).toBe(false);
  });

  it('holds fire while an ally is in the line of fire, and fires once it moves out (M4-6)', () => {
    const s = scene();
    arriveAndEngage(s);
    const midway = s.me.transform.position.lerp(s.player.transform.position, 0.5);
    const ally = s.world.add(fakeVehicle(3, 'insurgent', midway));
    expect(s.decide().firePrimary).toBe(false);
    expect(s.ai.debug.allyInLine).toBe(true);
    ally.transform = { ...ally.transform, position: midway.add(new Vec2(5, 0)) };
    expect(s.decide().firePrimary).toBe(true);
    expect(s.ai.debug.allyInLine).toBe(false);
  });

  it('an ally driving into the line mid-windup makes it release the trigger (cancelling the shot)', () => {
    const s = scene();
    arriveAndEngage(s);
    expect(s.decide().firePrimary).toBe(true);
    const midway = s.me.transform.position.lerp(s.player.transform.position, 0.5);
    s.world.add(fakeVehicle(3, 'insurgent', midway));
    expect(s.decide().firePrimary).toBe(false);
  });

  it('an ally beyond the player, or a vehicle of another side in between, does not stop it firing', () => {
    const s = scene();
    arriveAndEngage(s);
    const toPlayer = s.player.transform.position.sub(s.me.transform.position);
    s.world.add(fakeVehicle(3, 'insurgent', s.player.transform.position.add(toPlayer.scale(0.5))));
    expect(s.decide().firePrimary).toBe(true);
    s.world.add(fakeVehicle(4, 'player', s.me.transform.position.add(toPlayer.scale(0.5))));
    expect(s.decide().firePrimary).toBe(true);
  });

  it('an ally just off the line still counts: the check is as wide as the spread, not a thin ray', () => {
    const s = scene();
    arriveAndEngage(s);
    const midway = s.me.transform.position.lerp(s.player.transform.position, 0.5);
    const across = Vec2.fromHeading(s.me.turret.heading + Math.PI / 2);
    // Fake hulls are 1 u discs: 1.2 u off the line misses a thin ray but not the 0.3 u check.
    s.world.add(fakeVehicle(3, 'insurgent', midway.add(across.scale(1.2))));
    expect(s.decide().firePrimary).toBe(false);
  });

  it('leads a moving player by half its travel during the flight (M7-2)', () => {
    const s = scene();
    arriveAndEngage(s);
    s.player.linearVelocity = new Vec2(5, 0);
    const { aimPoint } = s.decide();
    const { speed } = LIGHT_TANK_CANNON.projectile;
    const flight = s.player.transform.position.distanceTo(s.me.turretPivot()) / speed;
    expect(aimPoint?.x).toBeCloseTo(5 * flight * 0.5, 9);
    expect(aimPoint?.z).toBeCloseTo(s.player.transform.position.z, 9);
  });

  it('after 1.5 s without sight, it repositions to a new spot at least 3 u away', () => {
    const s = scene();
    arriveAndEngage(s);
    const engagedAt = s.me.transform.position;
    // Blind from where it stands; every other spot can still see.
    s.world.sight = (from) => from.distanceTo(engagedAt) > 0.5;
    const lostTicks = ENGAGE.lostSightTime * 60;
    for (let i = 0; i < lostTicks - 1; i++) {
      s.decide();
      expect(s.ai.debug.state).toBe('engage');
    }
    s.decide();
    expect(s.ai.debug.state).toBe('reposition');
    s.decide();
    expect(s.ai.debug.state).toBe('advance');
    expect(s.ai.debug.spot?.distanceTo(engagedAt)).toBeGreaterThanOrEqual(ENGAGE.minMove);
  });

  it('when the player gets behind it within 8 u, it repositions rather than turning its rear to them', () => {
    const s = scene();
    arriveAndEngage(s);
    const { position, heading } = s.me.transform;
    s.player.transform = {
      position: position.add(Vec2.fromHeading(heading + Math.PI).scale(5)),
      heading: 0,
    };
    s.decide();
    expect(s.ai.debug.state).toBe('reposition');
  });

  it('when the player drives out of range, it repositions to close in', () => {
    const s = scene();
    arriveAndEngage(s);
    s.player.transform = { position: new Vec2(0, -19), heading: 0 };
    s.decide();
    expect(s.ai.debug.state).toBe('reposition');
  });
});

describe('AiController: smarter enemies (M7-2b1b)', () => {
  const always: AiDef = {
    ...INSURGENT_AI,
    engage: { ...ENGAGE, hide: { ...ENGAGE.hide, chance: 1 } },
  };
  /** A pillar between the player (origin) and the ground behind it, beside an insurgent at (0, 10). */
  const PILLAR = { center: new Vec2(4, 8), width: 2, depth: 2 };

  /** Engaged at (0, 10); points right of x = 2.5 are out of the player's sight. */
  function besideCover(def: AiDef): Scene {
    const s = scene(new Vec2(0, 10), def, new FakeWorld([PILLAR]));
    s.world.sight = (from) => from.x < 2.5;
    s.decide(); // its spot is right here
    s.me.turret.heading = Math.PI;
    s.decide();
    expect(s.ai.debug.state).toBe('engage');
    return s;
  }

  it('after a shot it drives out of sight, waits for the reload, then comes out to fight', () => {
    const s = besideCover(always);
    s.me.mainGunReload = 0;
    s.decide();
    expect(s.ai.debug.state).toBe('cover');
    const spot = s.ai.debug.spot;
    if (spot === undefined) throw new Error('no cover spot');
    expect(spot.x).toBeGreaterThan(2.5 + ENGAGE.hide.halfWidth);
    s.me.transform = { ...s.me.transform, position: spot };
    for (let i = 0; i < 60; i++) {
      expect(s.decide().throttle).toBeCloseTo(0);
      expect(s.ai.debug.state).toBe('cover');
    }
    s.me.mainGunReload = 1;
    s.decide();
    expect(s.ai.debug.state).toBe('advance');
  });

  it('comes out the way it went in, and stops as soon as it sees the target', () => {
    const s = besideCover(always);
    const firedFrom = s.me.transform.position;
    s.me.mainGunReload = 0;
    s.decide();
    s.me.transform = { ...s.me.transform, position: s.ai.debug.spot ?? Vec2.ZERO };
    for (let i = 0; i < 60; i++) s.decide();
    s.me.mainGunReload = 1;
    s.decide();
    expect(s.ai.debug.spot).toEqual(firedFrom);
    // Half way there it can see: no need to show more of itself.
    s.me.transform = { ...s.me.transform, position: new Vec2(2.4, 10) };
    s.decide();
    expect(s.ai.debug.state).toBe('engage');
  });

  it('backs into cover that is behind it, keeping its front toward the player', () => {
    const s = besideCover(always);
    s.me.transform = { ...s.me.transform, heading: -Math.PI / 2 }; // cover is off to its right
    s.me.mainGunReload = 0;
    let throttle = 0;
    for (let i = 0; i < 30; i++) throttle = Math.min(throttle, s.decide().throttle);
    expect(throttle).toBeLessThan(0);
  });

  it('never stays in cover past the time limit, even if its gun never reloads', () => {
    const s = besideCover(always);
    s.me.mainGunReload = 0;
    s.decide();
    const spot = s.ai.debug.spot ?? Vec2.ZERO;
    s.me.transform = { ...s.me.transform, position: spot };
    for (let i = 0; i < ENGAGE.hide.maxTime * 60; i++) s.decide();
    expect(s.ai.debug.state).not.toBe('cover');
  });

  it('with nowhere to hide, or for a heavy, a shot changes nothing', () => {
    const open = scene(new Vec2(0, 10), always);
    open.decide();
    open.decide();
    open.me.mainGunReload = 0;
    open.decide();
    expect(open.ai.debug.state).toBe('engage');
    const heavy = besideCover(HEAVY_AI);
    heavy.me.mainGunReload = 0;
    heavy.decide();
    expect(heavy.ai.debug.state).toBe('engage');
  });

  it('with an ally already fighting the player, it goes round to the side instead of the nearest spot', () => {
    const s = scene(new Vec2(0, 15));
    s.world.list.length = 0;
    s.world.add(s.player);
    s.world.add(fakeVehicle(1.5, 'insurgent', new Vec2(0, 10)));
    s.world.add(s.me);
    s.decide();
    const spot = s.ai.debug.spot ?? Vec2.ZERO;
    expect(Math.abs(spot.heading())).toBeGreaterThan(degToRad(60));
  });

  it('the first to arrive does the pinning: it takes the nearest spot', () => {
    const s = scene(new Vec2(0, 15));
    s.world.add(fakeVehicle(3, 'insurgent', new Vec2(10, 0)));
    s.decide();
    expect(s.ai.debug.spot?.z).toBeCloseTo(12, 6);
  });

  it('a heavy keeps driving at the player it is facing, and stops close up or when something is ahead', () => {
    const s = scene(new Vec2(0, 10), HEAVY_AI);
    expect(s.decide().throttle).toBe(1);
    s.world.firstHitPoint = () => new Vec2(0, 8);
    expect(s.decide().throttle).toBe(0);
    s.world.firstHitPoint = () => undefined;
    s.me.transform = { ...s.me.transform, position: new Vec2(0, 4) };
    expect(s.decide().throttle).toBe(0);
  });

  it('when its barrel is blocked on the way round to the player, it moves after a second', () => {
    const s = scene();
    arriveAndEngage(s);
    s.me.turret.heading += degToRad(60); // and there it stays
    for (let i = 0; i < ENGAGE.gunBlockedTime * 60 - 1; i++) s.decide();
    expect(s.ai.debug.state).toBe('engage');
    for (let i = 0; i < 3 && s.ai.debug.state === 'engage'; i++) s.decide();
    expect(s.ai.debug.state).toBe('reposition');
  });
});

describe('AiController: smoke (P69)', () => {
  /** Smoke from here on: only lines that look through smoke are clear, but for `hidden` places. */
  const smokeFalls = (s: Scene, hidden: (from: Vec2) => boolean = () => false): void => {
    s.world.sight = (from, _to, line) => line?.throughSmoke === true && !hidden(from);
  };
  /** Runs `ticks` decisions, the turret following the aim each time. */
  const track = (s: Scene, ticks: number): VehicleCommand[] =>
    Array.from({ length: ticks }, () => {
      const command = s.decide();
      if (command.aimPoint !== undefined) {
        s.me.turret.heading = command.aimPoint.sub(s.me.turretPivot()).heading();
      }
      return command;
    });
  const shots = (commands: readonly VehicleCommand[]): number =>
    commands.filter((command) => command.firePrimary).length;

  it('a heavy stands and keeps firing at where it last saw the player, never driving in', () => {
    const s = scene(new Vec2(0, 10), HEAVY_AI);
    track(s, 5);
    smokeFalls(s);
    track(s, 30);
    s.player.transform = { position: new Vec2(6, 0), heading: 0 }; // moved off, unseen
    const commands = track(s, 300);
    expect(s.ai.debug.state).toBe('blind');
    expect(commands.every((command) => command.throttle === 0)).toBe(true);
    expect(shots(commands)).toBeGreaterThan(200);
    for (const { aimPoint } of commands) {
      expect(aimPoint?.length()).toBeLessThanOrEqual(HEAVY_AI.engage.smoke.scatter + 1e-9);
    }
  });

  it('hit by a shot out of the smoke, it aims where the shot came from', () => {
    const s = scene(new Vec2(0, 10), HEAVY_AI);
    track(s, 5);
    smokeFalls(s);
    track(s, 30);
    const moved = new Vec2(6, 0);
    s.player.transform = { position: moved, heading: 0 };
    s.me.health.current -= 10;
    const [command] = track(s, 1);
    expect(command?.aimPoint?.distanceTo(moved)).toBeLessThanOrEqual(1.5 + 1e-9);
  });

  it('a light tank backs behind cover and holds its fire, but shoots back when hit', () => {
    const cover = { center: new Vec2(0, 8), width: 3, depth: 1.5 };
    const s = scene(new Vec2(3, 10), INSURGENT_AI, new FakeWorld([cover]));
    track(s, 5);
    const behind = (from: Vec2): boolean => Math.abs(from.x) < 1.6 && from.z > 9;
    smokeFalls(s, behind);
    const hiding = track(s, 60);
    expect(s.ai.debug.state).toBe('blind');
    expect(behind(s.ai.debug.spot ?? Vec2.ZERO)).toBe(true);
    expect(hiding.slice(25).some(({ throttle, turn }) => throttle !== 0 || turn !== 0)).toBe(true);
    expect(shots(hiding.slice(25))).toBe(0);
    s.me.health.current -= 10;
    expect(shots(track(s, 60))).toBeGreaterThan(0);
  });

  it('with no cover near, a light tank stands and fires like the heavy', () => {
    const s = scene(new Vec2(0, 10));
    track(s, 5);
    smokeFalls(s);
    const commands = track(s, 120).slice(30);
    expect(commands.every((command) => command.throttle === 0)).toBe(true);
    expect(shots(commands)).toBeGreaterThan(0);
  });

  it('goes back to fighting as soon as it sees the player again', () => {
    const s = scene(new Vec2(0, 10), HEAVY_AI);
    track(s, 5);
    smokeFalls(s);
    track(s, 60);
    s.world.sight = () => true;
    track(s, 2);
    expect(s.ai.debug.state).toBe('engage');
  });

  it('only smoke counts: behind a wall it goes looking as before, and never fires', () => {
    const s = scene(new Vec2(0, 10), HEAVY_AI);
    track(s, 5);
    s.world.sight = () => false;
    const commands = track(s, 200);
    expect(shots(commands.slice(1))).toBe(0);
    expect(s.ai.debug.state).not.toBe('blind');
  });
});

describe('AiController: shooting cover away', () => {
  /** Hunting a player it can't see, its gun on where they are; `cover` is what a shot would meet. */
  function hunting(cover: Vec2 | undefined): Scene {
    const s = scene(new Vec2(0, 15));
    s.me.turret.heading = Math.PI;
    s.world.sight = () => false;
    s.world.breakable = cover;
    return s;
  }
  const fired = (s: Scene, ticks: number): boolean[] =>
    Array.from({ length: ticks }, () => s.decide().firePrimary);

  it('fires at the crate its target has been hiding behind, while it drives round', () => {
    const s = hunting(new Vec2(0, 2));
    const wait = Math.round((ENGAGE.breach?.after ?? 0) * 60);
    expect(fired(s, wait - 1)).not.toContain(true); // not at every step behind a crate
    s.decide();
    const command = s.decide();
    expect(command.firePrimary).toBe(true);
    expect(command.fireSecondary).toBe(false); // a machine gun breaks nothing
    expect(command.aimPoint).toEqual(s.player.transform.position);
  });

  it('leaves cover that is far from its target, or that it cannot break', () => {
    expect(fired(hunting(new Vec2(0, 9)), 120)).not.toContain(true);
    expect(fired(hunting(undefined), 120)).not.toContain(true);
  });

  it('holds fire with one of its own in the way', () => {
    const s = hunting(new Vec2(0, 2));
    s.world.add(fakeVehicle(3, 'insurgent', new Vec2(0, 7)));
    expect(fired(s, 120)).not.toContain(true);
  });
});
