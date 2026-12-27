import { describe, expect, it } from 'vitest';
import { LIGHT, HEAVY } from '../../../src/sim/defs/enemies';
import { ENDLESS_WAVES } from '../../../src/sim/defs/waves';
import { crowded, endlessEncounter, endlessTarget } from '../../../src/sim/modes/endlessWave';

describe('endless waves', () => {
  it('each generated wave aims 15% harder than the one before', () => {
    expect(endlessTarget(100, 1, 1.15)).toBeCloseTo(115);
    expect(endlessTarget(100, 3, 1.15)).toBeCloseTo(152.0875);
  });

  it('allows more enemies, groups and capped kinds the further it goes', () => {
    const base = ENDLESS_WAVES.encounters;
    const later = endlessEncounter(base, 6);
    expect(later.mostEnemies).toBe(base.mostEnemies + 6);
    expect(later.groups[1]).toBe(base.groups[1] + 3);
    expect(later.mostOf.find((cap) => cap.enemy === HEAVY)?.count).toBe(4);
    expect(endlessEncounter(base, 6, 1.5).mostEnemies).toBe(
      Math.round((base.mostEnemies + 6) * 1.5),
    );
  });

  it('a crowded lineup copies its own enemies into its groups, keeping their timing', () => {
    const lineup = [
      { at: 0, enemies: [LIGHT, LIGHT], from: 'one-gate' as const },
      { at: 6, enemies: [HEAVY], from: 'one-gate' as const },
    ];
    const more = crowded(lineup, 1.5);
    expect(more.map((group) => group.at)).toEqual([0, 6]);
    expect(more.flatMap((group) => group.enemies)).toHaveLength(5);
    expect(more[0]?.enemies).toEqual([LIGHT, LIGHT, LIGHT]);
    expect(more[0]?.from).toBe('spread'); // three don't fit one gate's two slots
    expect(more[1]?.enemies).toEqual([HEAVY, HEAVY]);
  });
});
