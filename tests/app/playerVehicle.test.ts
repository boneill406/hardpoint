import { describe, expect, it } from 'vitest';
import { CHASSIS, playerVehicle } from '../../src/app/playerVehicle';
import { Vec2 } from '../../src/sim/core/Vec2';
import { HEAVY_TANK, PLAYER_TANK } from '../../src/sim/defs/vehicles';
import { PlayerController } from '../../src/sim/vehicles/controllers/PlayerController';
import { createVehicle } from '../../src/sim/vehicles/VehicleFactory';

describe('playerVehicle (P31)', () => {
  it.each(CHASSIS)('%s: the player can drive it, and no gun of theirs winds up', (chassis) => {
    const vehicle = createVehicle(playerVehicle(chassis), {
      transform: { position: Vec2.ZERO, heading: 0 },
      faction: 'player',
      controller: new PlayerController(1),
    });
    const limiters = vehicle.mounts.flatMap((mount) => mount.weapon.def.limiters);
    expect(vehicle.mounts.some((mount) => mount.hardpoint.trigger === 'primary')).toBe(true);
    expect(limiters.some((limiter) => limiter.kind === 'windup')).toBe(false);
  });

  it("is otherwise the enemy's own vehicle, whose guns still warn", () => {
    const heavy = playerVehicle('heavy');
    expect({ ...heavy, loadout: HEAVY_TANK.loadout }).toEqual(HEAVY_TANK);
    expect(heavy.loadout.main?.damage).toBe(HEAVY_TANK.loadout.main?.damage);
    expect(HEAVY_TANK.loadout.main?.limiters.some((l) => l.kind === 'windup')).toBe(true);
  });

  it("the player's own tank is untouched", () => {
    expect(playerVehicle('tank')).toBe(PLAYER_TANK);
  });
});
