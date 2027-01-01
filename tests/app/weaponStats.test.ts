import { describe, expect, it } from 'vitest';
import {
  reach,
  shotsPerSecond,
  sustainedDamage,
  weaponStats,
  weaponTraits,
} from '../../src/app/weaponStats';
import {
  AUTOCANNON,
  FLAMETHROWER,
  LIGHT_CANNON,
  MACHINE_GUN,
  MINE_LAYER,
  MORTAR,
  RAILGUN,
  SWARM_LAUNCHER,
  WEAPONS,
} from '../../src/sim/defs/weapons';

describe('weapon stats', () => {
  it('counts reloads: a cannon by its reload, an autocannon by its magazine', () => {
    expect(shotsPerSecond(LIGHT_CANNON)).toBeCloseTo(1 / 0.9, 1);
    const magazine = 5 * (10 / 60) + 2.5; // six rounds, then the reload
    expect(shotsPerSecond(AUTOCANNON)).toBeCloseTo(6 / magazine, 1);
  });

  it('counts cooling: a machine gun keeps up about half its rate of fire', () => {
    expect(shotsPerSecond(MACHINE_GUN)).toBeGreaterThan(4);
    expect(shotsPerSecond(MACHINE_GUN)).toBeLessThan(9);
  });

  it('works triggers that fire on release', () => {
    expect(shotsPerSecond(RAILGUN)).toBeCloseTo(1 / (1.2 + 3.5), 1);
    expect(shotsPerSecond(SWARM_LAUNCHER)).toBeGreaterThan(2);
  });

  it('adds what burns to a flamethrower', () => {
    const flames = shotsPerSecond(FLAMETHROWER) * (30 / 60);
    expect(sustainedDamage(FLAMETHROWER)).toBeGreaterThan(flames + 3);
  });

  it('measures reach by the arc, the flame or the shot’s flight', () => {
    expect(reach(MORTAR)).toBe(35);
    expect(reach(FLAMETHROWER)).toBe(6);
    expect(reach(LIGHT_CANNON)).toBe(60); // anywhere in sight
  });

  it('every weapon has numbers, bars within 0..1, and a deployable what it puts down', () => {
    for (const def of Object.values(WEAPONS)) {
      const stats = weaponStats(def);
      expect(stats.length, def.name).toBeGreaterThan(1);
      for (const { share } of stats) {
        expect(share ?? 0.5).toBeGreaterThan(0);
        expect(share ?? 0.5).toBeLessThanOrEqual(1);
      }
    }
    expect(weaponStats(MINE_LAYER).at(-1)).toEqual({
      label: 'Charges',
      text: '3, back in 30 s each',
    });
    expect(weaponTraits(MORTAR)).toEqual(['Lobs over cover', 'Only standing still']);
  });
});
