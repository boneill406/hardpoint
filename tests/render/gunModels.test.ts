import { describe, expect, it } from 'vitest';
import { GUN_MODELS } from '../../src/render/views/tank/guns/gunModels';
import { HEAVY_TANK_CANNON, HEAVY_TANK_MG, SCOUT_MG } from '../../src/sim/defs/enemyWeapons';
import { WEAPONS } from '../../src/sim/defs/weapons';

const ALL = [...Object.values(WEAPONS), HEAVY_TANK_CANNON, HEAVY_TANK_MG, SCOUT_MG];
const DRAWN = ALL.filter((weapon) => weapon.barrel.look !== 'none');

describe('gun models (P32)', () => {
  it.each(DRAWN.map((weapon) => [weapon.name, weapon] as const))('%s has one', (_name, weapon) => {
    expect(weapon.barrel.model).toBeDefined();
  });

  it('no two of the player’s weapons share one, so each can be told by its gun', () => {
    const models = Object.entries(WEAPONS)
      .filter(([id]) => id !== 'insurgent-cannon')
      .flatMap(([, weapon]) => weapon.barrel.model ?? []);
    expect(new Set(models).size).toBe(models.length);
    expect(models).toHaveLength(Object.keys(GUN_MODELS).length);
  });
});
