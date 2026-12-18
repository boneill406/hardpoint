import { describe, expect, it } from 'vitest';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { RIFLE } from '../../../src/sim/defs/infantry';
import {
  kitOf,
  PLAYER_SOLDIER,
  SOLDIER_KITS,
  SOLDIER_WEAPONS,
} from '../../../src/sim/defs/playerSoldier';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';

describe('the player as a soldier', () => {
  it('can carry each of the five guns, and each is known by its kit', () => {
    expect(SOLDIER_KITS).toEqual(['rifle', 'machine-gun', 'rocket', 'flamer', 'sergeant']);
    for (const kit of SOLDIER_KITS) {
      const weapon = SOLDIER_WEAPONS[kit];
      expect(() =>
        createVehicle(
          { ...PLAYER_SOLDIER, loadout: { hands: weapon } },
          {
            transform: { position: Vec2.ZERO, heading: 0 },
            faction: 'player',
            controller: new ScriptedController(() => IDLE_COMMAND),
          },
        ),
      ).not.toThrow();
      expect(kitOf(weapon)).toBe(kit);
    }
    expect(kitOf(RIFLE)).toBeUndefined();
  });

  it('never dives or drops on his own: that would take the controls from you', () => {
    expect(PLAYER_SOLDIER.infantry?.dive.chance).toBe(0);
    expect(PLAYER_SOLDIER.infantry?.nearMiss.pinSeconds).toBe(0);
    expect(PLAYER_SOLDIER.health).toBeGreaterThan(20);
  });
});
