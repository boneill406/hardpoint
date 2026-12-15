import { describe, expect, it } from 'vitest';
import { WEAPONS } from '../../src/sim/defs/weapons';
import { ICON_BOX, weaponIcon, type IconPart } from '../../src/ui/weaponIcons';

/** Every point an icon reaches, a dot's edge included. */
function extents(parts: readonly IconPart[]): { x: number; y: number }[] {
  return parts.flatMap((part) => {
    switch (part.kind) {
      case 'shape':
        return [...part.points];
      case 'line':
        return [part.from, part.to];
      case 'dot':
        return [
          { x: part.at.x - part.radius, y: part.at.y - part.radius },
          { x: part.at.x + part.radius, y: part.at.y + part.radius },
        ];
    }
  });
}

const names = Object.values(WEAPONS).map((def) => def.name);

describe('weapon icons (P17)', () => {
  it('every weapon has its own icon', () => {
    for (const name of names) {
      expect(weaponIcon(name).length, name).toBeGreaterThan(0);
      expect(weaponIcon(name), name).not.toEqual(weaponIcon('no such weapon'));
    }
  });

  it('no two weapons share an icon, even within a family', () => {
    const drawn = names.map((name) => JSON.stringify(weaponIcon(name)));
    expect(new Set(drawn).size).toBe(names.length);
  });

  it('every icon fits its box', () => {
    for (const name of names) {
      for (const point of extents(weaponIcon(name))) {
        expect(Math.abs(point.x), name).toBeLessThanOrEqual(ICON_BOX.halfWidth + 1e-9);
        expect(Math.abs(point.y), name).toBeLessThanOrEqual(ICON_BOX.halfHeight + 1e-9);
      }
    }
  });
});
