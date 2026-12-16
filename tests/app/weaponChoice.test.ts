import { describe, expect, it } from 'vitest';
import {
  fittedWeaponId,
  nextWeaponId,
  refitsFor,
  refitsForChoice,
  shownWeapons,
  slotsFor,
} from '../../src/app/weaponChoice';
import { Vec2 } from '../../src/sim/core/Vec2';
import { EventBus } from '../../src/sim/core/EventBus';
import type { SimEvents } from '../../src/sim/core/SimEvents';
import { World } from '../../src/sim/core/World';
import { ScriptedController } from '../../src/sim/debug/ScriptedController';
import { PLAYER_TANK, WALKER } from '../../src/sim/defs/vehicles';
import { LIGHT_CANNON, MINE_LAYER, MISSILE_POD } from '../../src/sim/defs/weapons';
import { IDLE_COMMAND } from '../../src/sim/vehicles/VehicleCommand';
import type { Vehicle } from '../../src/sim/vehicles/Vehicle';
import type { VehicleDef } from '../../src/sim/vehicles/VehicleDef';
import { createVehicle } from '../../src/sim/vehicles/VehicleFactory';

function build(def: VehicleDef): Vehicle {
  const vehicle = createVehicle(def, {
    transform: { position: Vec2.ZERO, heading: 0 },
    faction: 'player',
    controller: new ScriptedController(() => IDLE_COMMAND),
  });
  new World(new EventBus<SimEvents>()).add(vehicle); // gives it an id
  return vehicle;
}

describe('weapon picker choices (walker spike)', () => {
  it('deployables go only in utility; guns only in primary or secondary', () => {
    expect(slotsFor(MINE_LAYER)).toEqual(['utility']);
    expect(slotsFor(LIGHT_CANNON)).toEqual(['primary', 'secondary']);
    const tank = build(PLAYER_TANK);
    expect(refitsFor(tank, 'utility', 'light-cannon')).toEqual([]);
    expect(refitsFor(tank, 'primary', 'mine-layer')).toEqual([]);
    expect(refitsFor(tank, 'utility', 'mine-layer')).toEqual([
      { kind: 'refit', vehicle: tank.id, hardpoint: 'rear', weapon: MINE_LAYER },
    ]);
  });

  it("targets the hardpoint each trigger fires: the tank's main and coax, the walker's arms", () => {
    const tank = build(PLAYER_TANK);
    expect(refitsFor(tank, 'primary', 'missile-pod')).toEqual([
      { kind: 'refit', vehicle: tank.id, hardpoint: 'main', weapon: MISSILE_POD },
    ]);
    const walker = build(WALKER);
    expect(refitsFor(walker, 'secondary', 'light-cannon').map((refit) => refit.hardpoint)).toEqual([
      'left-arm',
    ]);
  });

  it('ignores an unknown weapon id', () => {
    expect(refitsFor(build(PLAYER_TANK), 'primary', 'death-ray')).toEqual([]);
  });

  it('replays the whole choice on a fresh vehicle, and reads back what is fitted', () => {
    const tank = build(PLAYER_TANK);
    expect(refitsForChoice(tank, { primary: 'heavy-mg', secondary: 'light-cannon' })).toHaveLength(
      2,
    );
    expect(fittedWeaponId(tank, 'primary')).toBe('light-cannon');
    expect(fittedWeaponId(tank, 'secondary')).toBe('machine-gun');
  });

  it('steps through the weapons a slot takes, both ways, wrapping round', () => {
    const seen = new Set<string>();
    let id = 'mine-layer';
    do {
      seen.add(id);
      const next = nextWeaponId('utility', id, 1);
      expect(nextWeaponId('utility', next, -1)).toBe(id);
      id = next;
    } while (!seen.has(id));
    expect(id).toBe('mine-layer');
    expect(seen).toEqual(
      new Set(['mine-layer', 'emp-launcher', 'smoke-launcher', 'sentry-turret', 'barricade']),
    );
    expect(seen.has(nextWeaponId('primary', 'light-cannon', -1))).toBe(false);
  });

  it('shows the picks on a restarted tank that still carries its default loadout (P24)', () => {
    const tank = build(PLAYER_TANK);
    expect(shownWeapons(tank, { primary: 'laser' })).toEqual({
      primary: 'laser',
      secondary: 'machine-gun',
      utility: fittedWeaponId(tank, 'utility'),
    });
  });
});
