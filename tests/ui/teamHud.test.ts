import { describe, expect, it } from 'vitest';
import { teamRows } from '../../src/ui/teamHud';

describe('teamRows', () => {
  it("a partner's tank shows its armor as a fraction and a number", () => {
    const [row] = teamRows([{ label: 'P2', size: 1, alive: [{ current: 41.2, max: 100 }] }]);
    expect(row?.fraction).toBeCloseTo(0.412);
    expect(row).toMatchObject({ label: 'P2', value: '42 / 100', down: false });
  });

  it("a squad's bar counts the men it lost as empty, and says how many are left", () => {
    const [row] = teamRows([
      {
        label: 'Rifle squad',
        size: 5,
        alive: [
          { current: 10, max: 10 },
          { current: 5, max: 10 },
        ],
      },
    ]);
    expect(row?.fraction).toBeCloseTo(15 / 50);
    expect(row?.value).toBe('2 / 5 men');
  });

  it('a unit with nobody left is down', () => {
    expect(teamRows([{ label: 'Light tank', size: 1, alive: [] }])).toEqual([
      { label: 'Light tank', fraction: 0, value: 'down', down: true },
    ]);
  });
});
