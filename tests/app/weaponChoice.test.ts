import { describe, expect, it } from 'vitest';
import {
  blockedSlots,
  fittedWeaponId,
  keptLoadout,
  nextWeaponId,
  refitsFor,
  refitsForChoice,
  shownWeapons,
  slotSize,
  slotsFor,
  slotsOn,
} from '../../src/app/weaponChoice';
import { Vec2 } from '../../src/sim/core/Vec2';
import { EventBus } from '../../src/sim/core/EventBus';
import type { SimEvents } from '../../src/sim/core/SimEvents';
import { World } from '../../src/sim/core/World';
import { ScriptedController } from '../../src/sim/debug/ScriptedController';
import {
  HEAVY_TANK,
  INSURGENT_TANK,
  PLAYER_TANK,
  SCOUT,
  WALKER,
} from '../../src/sim/defs/vehicles';
import { LIGHT_CANNON, MINE_LAYER, MISSILE_POD, WEAPONS } from '../../src/sim/defs/weapons';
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
    expect(
      refitsForChoice(tank, { primary: 'heavy-mg', secondary: 'light-missile-pod' }),
    ).toHaveLength(2);
    expect(fittedWeaponId(tank, 'primary')).toBe('light-cannon');
    expect(fittedWeaponId(tank, 'secondary')).toBe('machine-gun');
  });

  it('steps through the weapons a slot takes, both ways, wrapping round', () => {
    const seen = new Set<string>();
    let id = 'mine-layer';
    do {
      seen.add(id);
      const next = nextWeaponId(PLAYER_TANK, 'utility', id, 1) ?? '';
      expect(nextWeaponId(PLAYER_TANK, 'utility', next, -1)).toBe(id);
      id = next;
    } while (!seen.has(id));
    expect(id).toBe('mine-layer');
    expect(seen).toEqual(
      new Set(['mine-layer', 'emp-launcher', 'smoke-launcher', 'sentry-turret', 'barricade']),
    );
    expect(seen.has(nextWeaponId(PLAYER_TANK, 'primary', 'light-cannon', -1) ?? '')).toBe(false);
  });

  it('shows the picks on a restarted tank that still carries its default loadout (P24)', () => {
    const tank = build(PLAYER_TANK);
    expect(shownWeapons(tank, { primary: 'laser' })).toEqual({
      primary: 'laser',
      secondary: 'machine-gun',
      utility: fittedWeaponId(tank, 'utility'),
    });
  });

  it('offers each vehicle only what its hardpoints are big enough for (P36)', () => {
    const { mortar, railgun } = WEAPONS;
    if (mortar === undefined || railgun === undefined) {
      throw new Error('missing weapon');
    }
    expect(slotsOn(PLAYER_TANK, mortar)).toEqual(['primary']);
    expect(slotsOn(WALKER, railgun)).toEqual([]);
    expect(slotsOn(PLAYER_TANK, MISSILE_POD)).toEqual(['primary']);
    expect(slotsOn(WALKER, MISSILE_POD)).toEqual(['primary', 'secondary']);
    expect(slotsOn(SCOUT, mortar)).toEqual([]);
    expect(slotsOn(SCOUT, MINE_LAYER)).toEqual([]);
    expect(refitsFor(build(PLAYER_TANK), 'secondary', 'mortar')).toEqual([]);
    expect(refitsFor(build(HEAVY_TANK), 'secondary', 'heavy-mg')).toEqual([]);
  });

  it('a scout takes only small guns (P56)', () => {
    const scout = Object.entries(WEAPONS)
      .filter(([, weapon]) => slotsOn(SCOUT, weapon).includes('primary'))
      .map(([id]) => id);
    expect(new Set(scout)).toEqual(
      new Set(['machine-gun', 'light-missile-pod', 'grenade-launcher']),
    );
    expect(refitsFor(build(SCOUT), 'primary', 'light-cannon')).toEqual([]);
  });

  it('says why a weapon is kept off a slot, size first (P42)', () => {
    const { mortar } = WEAPONS;
    if (mortar === undefined) {
      throw new Error('missing weapon');
    }
    const lightFrame = { ...INSURGENT_TANK, maxRecoil: 'low' } as const;
    expect(blockedSlots(lightFrame, LIGHT_CANNON)).toEqual({ primary: 'too much recoil' });
    expect(blockedSlots(SCOUT, mortar)).toEqual({ primary: 'too big' });
    expect(blockedSlots(PLAYER_TANK, LIGHT_CANNON)).toEqual({ secondary: 'too big' });
    expect(blockedSlots(PLAYER_TANK, MINE_LAYER)).toEqual({});
  });

  it('never steps onto a weapon that does not fit, and gives nothing for a missing slot', () => {
    const start = 'machine-gun';
    let id = start;
    do {
      id = nextWeaponId(PLAYER_TANK, 'secondary', id, 1) ?? '';
      expect(WEAPONS[id]?.size).toBe('small');
    } while (id !== start);
    expect(nextWeaponId(SCOUT, 'utility', undefined, 1)).toBeUndefined();
    expect(slotSize(PLAYER_TANK, 'primary')).toBe('large');
    expect(slotSize(SCOUT, 'utility')).toBeUndefined();
  });
});

describe('keptLoadout', () => {
  it("reads back the lobby's picks, only known triggers and weapons you may pick", () => {
    const text = JSON.stringify({
      primary: 'railgun',
      secondary: 'machine-gun',
      utility: 'nope',
      hull: 'laser',
    });
    expect(keptLoadout(text, undefined)).toEqual({ primary: 'railgun', secondary: 'machine-gun' });
    expect(keptLoadout(text, new Set(['machine-gun']))).toEqual({ secondary: 'machine-gun' });
    expect(keptLoadout(null, undefined)).toEqual({});
    expect(keptLoadout('not json', undefined)).toEqual({});
  });
});
