import { describe, expect, it } from 'vitest';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { CARDS } from '../../../src/sim/defs/cards';
import { PLAYER_VEHICLES, STARTING_VEHICLE } from '../../../src/sim/defs/playerVehicles';
import { STARTING_WEAPONS } from '../../../src/sim/defs/unlocks';
import { WEAPONS } from '../../../src/sim/defs/weapons';
import { cardApplies } from '../../../src/sim/modes/boons';
import { armedVehicle } from '../../../src/sim/vehicles/armedVehicle';
import type { VehicleDef } from '../../../src/sim/vehicles/VehicleDef';
import { MAX_VEHICLE_SPEED } from '../../../src/sim/vehicles/VehicleDef';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';

const speed = ({ locomotion }: VehicleDef): number =>
  locomotion.kind === 'static' ? 0 : locomotion.topSpeed;

describe('player vehicles', () => {
  it('each can be built, carrying only weapons everyone starts with', () => {
    for (const { vehicle } of PLAYER_VEHICLES) {
      const built = createVehicle(vehicle, {
        transform: { position: Vec2.ZERO, heading: 0 },
        faction: 'player',
        controller: new ScriptedController(() => IDLE_COMMAND),
      });
      expect(built.mounts.length).toBe(vehicle.hardpoints.length);
      const starting = STARTING_WEAPONS.map((id) => WEAPONS[id]);
      Object.values(vehicle.loadout).forEach((weapon) => expect(starting).toContain(weapon));
    }
  });

  it('is a choice, not an upgrade: none beats the medium tank at both armor and speed', () => {
    const tank = PLAYER_VEHICLES.find(({ id }) => id === STARTING_VEHICLE)?.vehicle;
    for (const { id, vehicle, price } of PLAYER_VEHICLES) {
      if (tank === undefined || id === STARTING_VEHICLE) {
        expect(price).toBe(0);
        continue;
      }
      expect(price).toBeGreaterThan(0);
      expect(vehicle.health > tank.health && speed(vehicle) >= speed(tank)).toBe(false);
      expect(speed(vehicle)).toBeLessThan(MAX_VEHICLE_SPEED);
    }
  });

  it('each can be offered weapon cards in the campaign', () => {
    const weaponCards = CARDS.filter(({ effect }) => effect.kind === 'weapon');
    for (const { vehicle } of PLAYER_VEHICLES) {
      expect(weaponCards.filter((card) => cardApplies(card, vehicle)).length).toBeGreaterThan(3);
    }
  });

  it('keeps its own gun where a weapon asked for is unknown, too big or kicks too hard', () => {
    const scout = PLAYER_VEHICLES.find(({ id }) => id === 'scout')?.vehicle;
    if (scout === undefined) {
      throw new Error('no scout');
    }
    const armed = (main: string): string | undefined =>
      armedVehicle(scout, { main }).loadout.main?.name;
    expect(armed('heavy-mg')).toBe('Heavy machine gun');
    expect(['nope', 'railgun', 'light-cannon'].map(armed)).toEqual(Array(3).fill('Machine gun'));
  });
});
