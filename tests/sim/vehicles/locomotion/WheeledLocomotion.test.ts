import { describe, expect, it } from 'vitest';
import { TICK_SECONDS } from '../../../../src/sim/core/time';
import { Vec2 } from '../../../../src/sim/core/Vec2';
import type { MotionState } from '../../../../src/sim/vehicles/locomotion/Locomotion';
import { WheeledLocomotion } from '../../../../src/sim/vehicles/locomotion/WheeledLocomotion';
import type { VehicleCommand } from '../../../../src/sim/vehicles/VehicleCommand';
import type { WheeledLocomotionDef } from '../../../../src/sim/vehicles/VehicleDef';
import { drive } from '../testVehicles';

const DEF: WheeledLocomotionDef = {
  kind: 'wheeled',
  topSpeed: 6,
  reverseFactor: 0.5,
  accelTime: 0.5,
  stopTime: 0.25,
  shiftTime: 0.2,
  turnRate: 2,
  turnAccelTime: 0.1,
  turnRadius: 2,
  grip: 60,
};

function run(command: VehicleCommand, ticks: number): MotionState & { position: Vec2 } {
  const locomotion = new WheeledLocomotion(DEF);
  let state = { heading: 0, linearVelocity: Vec2.ZERO, angularVelocity: 0, position: Vec2.ZERO };
  for (let i = 0; i < ticks; i++) {
    const { linear, angular } = locomotion.step(command, state, TICK_SECONDS);
    state = {
      heading: state.heading + angular * TICK_SECONDS,
      linearVelocity: linear,
      angularVelocity: angular,
      position: state.position.add(linear.scale(TICK_SECONDS)),
    };
  }
  return state;
}

describe('WheeledLocomotion', () => {
  it('cannot turn on the spot', () => {
    expect(run(drive(0, 1), 120).heading).toBe(0);
  });

  it('turns while rolling, and faster the faster it goes, up to its turn rate', () => {
    expect(run(drive(0.25, 1), 60).angularVelocity).toBeCloseTo(1.5 / DEF.turnRadius, 1);
    expect(run(drive(1, 1), 60).angularVelocity).toBeCloseTo(DEF.turnRate, 6);
  });

  it('never turns tighter than its turning circle', () => {
    for (const throttle of [0.3, 0.6, 1]) {
      const { linearVelocity, angularVelocity } = run(drive(throttle, 1), 90);
      const radius = linearVelocity.length() / angularVelocity;
      expect(radius).toBeGreaterThanOrEqual(DEF.turnRadius * 0.97);
    }
  });

  it('turn means the way the nose swings, in reverse too', () => {
    expect(run(drive(-1, 1), 60).heading).toBeGreaterThan(0);
    expect(run(drive(-1, 1), 60).linearVelocity.dot(Vec2.fromHeading(0))).toBeLessThan(0);
  });
});
