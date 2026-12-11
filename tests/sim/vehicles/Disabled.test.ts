import { describe, expect, it } from 'vitest';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { TICK_SECONDS } from '../../../src/sim/core/time';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { PLAYER_TANK } from '../../../src/sim/defs/vehicles';
import { Disabled } from '../../../src/sim/vehicles/Disabled';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';

/** A tank driving flat out for 1 s, disabled at `factor` or not: its speed then. */
function speedAfterASecond(factor?: number): number {
  const tank = createVehicle(PLAYER_TANK, {
    transform: { position: Vec2.ZERO, heading: 0 },
    faction: 'insurgent',
    controller: new ScriptedController(() => IDLE_COMMAND),
  });
  tank.assignId(1);
  if (factor !== undefined) {
    tank.disabled.apply(4, factor);
  }
  tank.applyCommand({ ...IDLE_COMMAND, throttle: 1 });
  for (let i = 0; i < 60; i++) {
    tank.drive(TICK_SECONDS);
  }
  const { vx, vz } = tank.snapshot();
  return Math.hypot(vx, vz);
}

describe('Disabled (EMP)', () => {
  it('lasts its seconds, then ends', () => {
    const disabled = new Disabled();
    expect(disabled.active).toBe(false);
    disabled.apply(2.5);
    disabled.step(2.4);
    expect(disabled.active).toBe(true);
    disabled.step(0.1);
    expect(disabled.active).toBe(false);
  });

  it('drives at half speed while disabled at 0.5', () => {
    expect(speedAfterASecond(0.5)).toBeCloseTo(speedAfterASecond() / 2, 3);
  });

  it('a second EMP refreshes the time left; it never stacks', () => {
    const disabled = new Disabled();
    disabled.apply(2.5);
    disabled.step(1);
    disabled.apply(2.5);
    expect(disabled.secondsLeft).toBeCloseTo(2.5, 9);
  });
});
