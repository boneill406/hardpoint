import { describe, expect, it } from 'vitest';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { RIFLEMAN } from '../../../src/sim/defs/infantry';
import { PLAYER_TANK } from '../../../src/sim/defs/vehicles';
import { stopAtHulls } from '../../../src/sim/vehicles/stopAtHulls';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import type { VehicleDef } from '../../../src/sim/vehicles/VehicleDef';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';
import type { Vehicle } from '../../../src/sim/vehicles/Vehicle';

const DT = 1 / 60;

function at(def: VehicleDef, position: Vec2): Vehicle {
  return createVehicle(def, {
    transform: { position, heading: 0 },
    faction: 'insurgent',
    controller: new ScriptedController(() => IDLE_COMMAND),
  });
}

// The tank's hull is 2.4 long: its front is at z = 1.2. The soldier's body is 0.5 across.
const TANK = at(PLAYER_TANK, Vec2.ZERO);

describe('stopAtHulls', () => {
  it('a soldier walking into a hull stops at its side', () => {
    const soldier = at(RIFLEMAN, new Vec2(0, 1.46));
    const velocity = stopAtHulls(soldier, new Vec2(0, -3), [soldier, TANK], DT);
    expect(1.46 + velocity.z * DT).toBeGreaterThanOrEqual(1.45 - 1e-9);
  });

  it('he slides along it, and walks away from it freely', () => {
    const soldier = at(RIFLEMAN, new Vec2(0, 1.45));
    const along = stopAtHulls(soldier, new Vec2(2, -2), [TANK], DT);
    expect(along.x).toBeCloseTo(2);
    expect(along.z).toBeCloseTo(0);
    expect(stopAtHulls(soldier, new Vec2(0, 3), [TANK], DT)).toEqual(new Vec2(0, 3));
  });

  it('other soldiers never stop him', () => {
    const soldier = at(RIFLEMAN, Vec2.ZERO);
    const friend = at(RIFLEMAN, new Vec2(0, 0.3));
    expect(stopAtHulls(soldier, new Vec2(0, 3), [friend], DT)).toEqual(new Vec2(0, 3));
  });
});
