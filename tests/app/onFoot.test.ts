import { describe, expect, it } from 'vitest';
import { kitRefit, nextView } from '../../src/app/onFoot';
import { Vec2 } from '../../src/sim/core/Vec2';
import { ScriptedController } from '../../src/sim/debug/ScriptedController';
import { PLAYER_SOLDIER, SOLDIER_WEAPONS } from '../../src/sim/defs/playerSoldier';
import { IDLE_COMMAND } from '../../src/sim/vehicles/VehicleCommand';
import { createVehicle } from '../../src/sim/vehicles/VehicleFactory';

describe('on foot', () => {
  it('V goes overhead → chase → first person on foot; a tank never gets first person from V', () => {
    expect([nextView('top', true), nextView('chase', true), nextView('first', true)]).toEqual([
      'chase',
      'first',
      'top',
    ]);
    expect([nextView('top', false), nextView('chase', false)]).toEqual(['chase', 'top']);
  });

  it('picking a weapon refits his hands with it', () => {
    const soldier = createVehicle(PLAYER_SOLDIER, {
      transform: { position: Vec2.ZERO, heading: 0 },
      faction: 'player',
      controller: new ScriptedController(() => IDLE_COMMAND),
    });
    soldier.assignId(3);
    expect(kitRefit(soldier, 'rocket')).toEqual({
      kind: 'refit',
      vehicle: 3,
      hardpoint: 'hands',
      weapon: SOLDIER_WEAPONS.rocket,
    });
  });
});
