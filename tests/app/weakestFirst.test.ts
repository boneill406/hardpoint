import { describe, expect, it } from 'vitest';
import { weakestFirst } from '../../src/app/weakestFirst';

describe('weakestFirst', () => {
  it('puts the kinds killed in order of health, weakest first, whatever order they died in', () => {
    const health: Record<string, number> = { Heavy: 140, Light: 60, Scout: 30, Rifleman: 4 };
    const kills = [
      { vehicle: 'Heavy', count: 1 },
      { vehicle: 'Unknown', count: 1 },
      { vehicle: 'Rifleman', count: 5 },
      { vehicle: 'Light', count: 2 },
      { vehicle: 'Scout', count: 3 },
    ];
    const order = weakestFirst(kills, (vehicle) => health[vehicle]).map(({ vehicle }) => vehicle);
    expect(order).toEqual(['Rifleman', 'Scout', 'Light', 'Heavy', 'Unknown']);
  });
});
