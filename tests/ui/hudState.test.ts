import { describe, expect, it } from 'vitest';
import { Vec2 } from '../../src/sim/core/Vec2';
import { ScriptedController } from '../../src/sim/debug/ScriptedController';
import { AUTOCANNON, LIGHT_CANNON, RAILGUN, SWARM_LAUNCHER } from '../../src/sim/defs/weapons';
import { PLAYER_TANK, WALKER } from '../../src/sim/defs/vehicles';
import { IDLE_COMMAND } from '../../src/sim/vehicles/VehicleCommand';
import type { Vehicle } from '../../src/sim/vehicles/Vehicle';
import { createVehicle } from '../../src/sim/vehicles/VehicleFactory';
import { hudState } from '../../src/ui/hudState';

function playerTank(): Vehicle {
  return createVehicle(PLAYER_TANK, {
    transform: { position: Vec2.ZERO, heading: 0 },
    faction: 'player',
    controller: new ScriptedController(() => IDLE_COMMAND),
  });
}

const TICK = 1 / 60;

describe('hudState', () => {
  it('a fresh tank: full armor, cannon ready, MG cold (re-arm marker at 30%), 3 mines', () => {
    const state = hudState(playerTank());
    expect(state.armor).toEqual({ current: 100, max: 100, fraction: 1, critical: false });
    expect(state.weapons).toEqual([
      {
        kind: 'reload',
        name: 'Light cannon',
        slot: 'primary',
        progress: 1,
        ready: true,
        planted: true,
      },
      {
        kind: 'heat',
        name: 'Machine gun',
        slot: 'secondary',
        heat: 0,
        overheated: false,
        rearmAt: 0.3,
      },
      {
        kind: 'charge',
        source: 'stock',
        name: 'Mine layer',
        slot: 'utility',
        phase: 'idle',
        volley: 0,
        armed: [false, false, false],
        rounds: [1, 1, 1],
        loaded: 3,
        reloading: false,
      },
    ]);
  });

  it('armor at or below 30% is critical (the bar pulses, GDD §7)', () => {
    const tank = playerTank();
    tank.health.damage(69);
    expect(hudState(tank).armor.critical).toBe(false);
    tank.health.damage(1);
    expect(hudState(tank).armor).toMatchObject({ current: 30, fraction: 0.3, critical: true });
  });

  it('the cannon bar empties on firing and refills over the reload', () => {
    const tank = playerTank();
    const [cannon] = tank.mounts;
    if (cannon === undefined) throw new Error('setup');
    cannon.weapon.update(TICK, true);
    expect(cannon.weapon.tryFire()).toBe(true);
    expect(hudState(tank).weapons[0]).toMatchObject({ progress: 0, ready: false });
    const half =
      LIGHT_CANNON.limiters[0]?.kind === 'reload' ? LIGHT_CANNON.limiters[0].seconds / 2 : 0;
    for (let t = 0; t < half - 1e-9; t += TICK) {
      cannon.weapon.update(TICK, false);
    }
    const gauge = hudState(tank).weapons[0];
    expect(gauge?.kind === 'reload' ? gauge.progress : -1).toBeCloseTo(0.5, 1);
  });

  it('the MG bar shows heat and the overheated state', () => {
    const tank = playerTank();
    const mg = tank.mounts[1];
    if (mg === undefined) throw new Error('setup');
    // Trigger held 2.6 s: 30 rounds (one per 5 ticks) overheat it at 2.5 s; it has cooled a little since.
    for (let i = 0; i < 156; i++) {
      mg.weapon.update(TICK, true);
      mg.weapon.tryFire();
    }
    const gauge = hudState(tank).weapons[1];
    expect(gauge).toMatchObject({ kind: 'heat', overheated: true });
    expect(gauge?.kind === 'heat' ? gauge.heat : 0).toBeGreaterThan(0.9);
  });
});

describe('hudState, missile pod (walker spike)', () => {
  it('shows the pod as pips: all loaded, then a volley of 3 after half the charge', () => {
    const walker = createVehicle(WALKER, {
      transform: { position: Vec2.ZERO, heading: 0 },
      faction: 'player',
      controller: new ScriptedController(() => IDLE_COMMAND),
    });
    const pod = () => hudState(walker).weapons.find((gauge) => gauge.slot === 'secondary');
    expect(pod()).toMatchObject({ kind: 'charge', name: 'Missile pod', phase: 'idle', loaded: 6 });
    walker.mounts[1]?.weapon.update(1 / 60, true); // starts charging
    walker.mounts[1]?.weapon.update(1.5, true);
    expect(pod()).toMatchObject({ kind: 'charge', phase: 'charging', volley: 3 });
  });

  it('keeps each pip in place: a fired round refills where it was, and the volley is armed from the left', () => {
    const walker = createVehicle(WALKER, {
      transform: { position: Vec2.ZERO, heading: 0 },
      faction: 'player',
      controller: new ScriptedController(() => IDLE_COMMAND),
    });
    const weapon = walker.mounts[1]?.weapon;
    const pod = () => hudState(walker).weapons.find((gauge) => gauge.slot === 'secondary');
    // A tap: press, release, and the leftmost round fires.
    weapon?.update(1 / 60, true);
    weapon?.update(1 / 60, false);
    weapon?.tryFire();
    weapon?.update(0.5, false);
    const after = pod();
    expect(after?.kind === 'charge' ? after.rounds.map((round) => round >= 1) : []).toEqual([
      false,
      true,
      true,
      true,
      true,
      true,
    ]);
    // Charging 2 now arms the next two from the left, skipping the empty one.
    weapon?.update(1 / 60, true);
    weapon?.update(1, true);
    const charging = pod();
    expect(charging?.kind === 'charge' ? charging.armed : []).toEqual([
      false,
      true,
      true,
      false,
      false,
      false,
    ]);
  });
  it('mines empty left to right (Brendan, P16): the spent ones on the left', () => {
    const tank = playerTank();
    const layer = tank.mounts.find((mount) => mount.hardpoint.trigger === 'utility');
    if (layer === undefined) throw new Error('setup');
    const mines = (): readonly number[] => {
      const gauge = hudState(tank).weapons.find((weapon) => weapon.slot === 'utility');
      return gauge?.kind === 'charge' ? gauge.rounds.map((r) => (r >= 1 ? 1 : 0)) : [];
    };
    for (let used = 0; used < 1;) {
      layer.weapon.update(TICK, false);
      layer.weapon.update(TICK, true);
      if (layer.weapon.tryFire()) used++;
    }
    expect(mines()).toEqual([0, 1, 1]);
  });

  it('autocannon pips: loaded from the left, then refilled one by one left to right over the reload', () => {
    const tank = createVehicle(
      { ...PLAYER_TANK, loadout: { main: AUTOCANNON } },
      {
        transform: { position: Vec2.ZERO, heading: 0 },
        faction: 'player',
        controller: new ScriptedController(() => IDLE_COMMAND),
      },
    );
    const [gun] = tank.mounts;
    if (gun === undefined) throw new Error('setup');
    const pips = (): readonly number[] => {
      const gauge = hudState(tank).weapons[0];
      return gauge?.kind === 'charge' ? gauge.rounds.map((r) => Math.round(r * 100) / 100) : [];
    };
    // Two rounds out of six: the four left are on the left.
    for (let shots = 0; shots < 2;) {
      gun.weapon.update(TICK, true);
      if (gun.weapon.tryFire()) shots++;
    }
    expect(pips()).toEqual([1, 1, 1, 1, 0, 0]);
    for (let shots = 2; shots < 6;) {
      gun.weapon.update(TICK, true);
      if (gun.weapon.tryFire()) shots++;
    }
    // Half the 2.5 s reload: three pips back, the rest still empty.
    for (let i = 0; i < 75; i++) gun.weapon.update(TICK, false);
    expect(pips()).toEqual([1, 1, 1, 0, 0, 0]);
    // A quarter of a pip further on, the fourth is part filled.
    for (let i = 0; i < 6; i++) gun.weapon.update(TICK, false);
    expect(pips()).toEqual([1, 1, 1, 0.24, 0, 0]);
    expect(hudState(tank).weapons[0]).toMatchObject({ reloading: true });
    // Reload done: all six back and no longer reloading (the pips light up together).
    for (let i = 0; i < 69; i++) gun.weapon.update(TICK, false);
    expect(pips()).toEqual([1, 1, 1, 1, 1, 1]);
    expect(hudState(tank).weapons[0]).toMatchObject({ reloading: false, loaded: 6 });
  });
});

describe('hudState, railgun (walker spike)', () => {
  it('ready, then the bar fills with the charge ("Charging"), then empties and refills over the recharge', () => {
    const tank = createVehicle(
      { ...PLAYER_TANK, loadout: { main: RAILGUN } },
      {
        transform: { position: Vec2.ZERO, heading: 0 },
        faction: 'player',
        controller: new ScriptedController(() => IDLE_COMMAND),
      },
    );
    const [gun] = tank.mounts;
    if (gun === undefined) throw new Error('setup');
    const gauge = (): unknown => hudState(tank).weapons[0];
    expect(gauge()).toMatchObject({ progress: 1, ready: true, charging: false });
    for (let i = 0; i < 37; i++) gun.weapon.update(TICK, true);
    expect(gauge()).toMatchObject({ ready: true, charging: true });
    expect((gauge() as { progress: number }).progress).toBeCloseTo(0.5, 9);
    let fired = false;
    while (!fired) {
      gun.weapon.update(TICK, true);
      fired = gun.weapon.tryFire();
    }
    // Half the 3.5 s recharge.
    for (let i = 0; i < 105; i++) gun.weapon.update(TICK, false);
    expect(gauge()).toMatchObject({ ready: false, charging: false });
    const { progress } = gauge() as { progress: number };
    expect(progress).toBeCloseTo(0.5, 1);
  });
});

describe('hudState, swarm launcher (walker spike)', () => {
  it('the pod’s pips: while held, the group that will fire lights; after it, those six refill', () => {
    const tank = createVehicle(
      { ...PLAYER_TANK, loadout: { main: SWARM_LAUNCHER } },
      {
        transform: { position: Vec2.ZERO, heading: 0 },
        faction: 'player',
        controller: new ScriptedController(() => IDLE_COMMAND),
      },
    );
    const [launcher] = tank.mounts;
    if (launcher === undefined) throw new Error('setup');
    const gauge = (): unknown => hudState(tank).weapons[0];
    expect(gauge()).toMatchObject({ kind: 'charge', phase: 'idle', loaded: 18 });
    launcher.weapon.update(TICK, true);
    const held = gauge() as { phase: string; armed: boolean[] };
    expect(held.phase).toBe('charging');
    // Nothing painted: one group of six.
    expect(held.armed.filter(Boolean)).toHaveLength(6);
    for (let i = 0; i < 20; i++) {
      launcher.weapon.update(TICK, false);
      launcher.weapon.tryFire();
    }
    const after = gauge() as { loaded: number; rounds: number[] };
    expect(after.loaded).toBe(12);
    // Fired a tick apart: each of the six is a little behind the one before; the rest stay full.
    expect(after.rounds[0]).toBeGreaterThan(after.rounds[5] ?? 1);
    expect(after.rounds[6]).toBe(1);
  });
});
