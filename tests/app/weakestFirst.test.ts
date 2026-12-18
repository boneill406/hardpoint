import { describe, expect, it } from 'vitest';
import { weakestFirst } from '../../src/app/weakestFirst';
import {
  FLAME_SOLDIER,
  MACHINE_GUNNER,
  RIFLEMAN,
  ROCKET_SOLDIER,
  SERGEANT,
} from '../../src/sim/defs/infantry';
import { HEAVY_TANK, INSURGENT_TANK, SCOUT } from '../../src/sim/defs/vehicles';

describe('weakestFirst', () => {
  it('soldiers by how dangerous they are, then vehicles by health, whatever order they died in', () => {
    const defs = [
      HEAVY_TANK,
      FLAME_SOLDIER,
      SCOUT,
      ROCKET_SOLDIER,
      INSURGENT_TANK,
      MACHINE_GUNNER,
      SERGEANT,
      RIFLEMAN,
    ];
    const byName = new Map(defs.map((def) => [def.name, def]));
    const kills = [
      ...defs.map(({ name }) => ({ vehicle: name, count: 1 })),
      { vehicle: 'Unknown', count: 1 },
    ];
    const order = weakestFirst(kills, (name) => byName.get(name)).map(({ vehicle }) => vehicle);
    expect(order).toEqual([
      RIFLEMAN.name,
      SERGEANT.name,
      MACHINE_GUNNER.name,
      ROCKET_SOLDIER.name,
      FLAME_SOLDIER.name,
      SCOUT.name,
      INSURGENT_TANK.name,
      HEAVY_TANK.name,
      'Unknown',
    ]);
  });
});
