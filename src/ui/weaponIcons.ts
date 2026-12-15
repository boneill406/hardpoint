import type { ScreenXY } from './edgeArrow';

/**
 * A tiny side view of what each weapon fires (P17, Brendan; like Halo Reach's
 * Sabre HUD), so you can tell which indicator is which on the crosshair and
 * match it to its HUD row. One icon per weapon, all different: weapons of a
 * family vary their family's shape (one bullet with a tracer tail, a bigger
 * one, three in a row; a shell, a shell and its case, two small shells; one
 * rocket, a bigger one, three). Shapes in a box `ICON_BOX` px around (0, 0),
 * nose to the right (+x), y down. Keyed by weapon name (`WeaponDef.name`,
 * which the gauges carry). Pure data, tested.
 */
export type IconPart =
  | { readonly kind: 'shape'; readonly points: readonly ScreenXY[]; readonly filled: boolean }
  | { readonly kind: 'dot'; readonly at: ScreenXY; readonly radius: number }
  | { readonly kind: 'line'; readonly from: ScreenXY; readonly to: ScreenXY };

/** Every icon fits in ±`halfWidth` × ±`halfHeight` px. */
export const ICON_BOX = { halfWidth: 7, halfHeight: 3.5 } as const;

/** The icon for a weapon (by name); a plain dot for any weapon without one. */
export function weaponIcon(name: string): readonly IconPart[] {
  return WEAPON_ICONS[name] ?? [{ kind: 'dot', at: { x: 0, y: 0 }, radius: 1.5 }];
}

type ShapePart = Extract<IconPart, { kind: 'shape' }>;

const p = (x: number, y: number): ScreenXY => ({ x, y });

/** A bullet or shell, `length` long and `height` tall, centered on x = `cx`, its nose `nose` long. */
function round(cx: number, cy: number, length: number, height: number, nose: number): ShapePart {
  const back = cx - length / 2;
  const front = cx + length / 2;
  const half = height / 2;
  return {
    kind: 'shape',
    points: [
      p(back, cy - half),
      p(front - nose, cy - half),
      p(front, cy),
      p(front - nose, cy + half),
      p(back, cy + half),
    ],
    filled: true,
  };
}

/** A rocket: a slim body with a pointed nose and two tail fins. */
function rocket(cx: number, cy: number, length: number, height: number): IconPart[] {
  const back = cx - length / 2;
  const half = height / 2;
  const fin = Math.min(height * 0.9, 1.6);
  return [
    round(cx, cy, length, height, height * 1.2),
    {
      kind: 'shape',
      points: [p(back, cy - half), p(back - 0.6, cy - half - fin), p(back + height, cy - half)],
      filled: true,
    },
    {
      kind: 'shape',
      points: [p(back, cy + half), p(back - 0.6, cy + half + fin), p(back + height, cy + half)],
      filled: true,
    },
  ];
}

function rect(x1: number, y1: number, x2: number, y2: number, filled: boolean): IconPart {
  return { kind: 'shape', points: [p(x1, y1), p(x2, y1), p(x2, y2), p(x1, y2)], filled };
}

function line(x1: number, y1: number, x2: number, y2: number): IconPart {
  return { kind: 'line', from: p(x1, y1), to: p(x2, y2) };
}

function dot(x: number, y: number, radius: number): IconPart {
  return { kind: 'dot', at: p(x, y), radius };
}

const WEAPON_ICONS: Readonly<Record<string, readonly IconPart[]>> = {
  // Guns: a bullet with a tracer tail; bigger; three in a row.
  'Machine gun': [round(2.5, 0, 5, 1.6, 1.2), line(-6.5, 0, -0.8, 0)],
  'Heavy machine gun': [round(2, 0, 7, 2.8, 2), line(-6.5, 0, -2.2, 0)],
  'Chain gun': [round(-4.5, 0, 4, 1.6, 1), round(0, 0, 4, 1.6, 1), round(4.5, 0, 4, 1.6, 1)],
  // Cannons: a shell; a big shell and its case; two small shells; the enemy's, hollow.
  'Light cannon': [round(0, 0, 9, 2.8, 2.2)],
  'Heavy cannon': [rect(-6.5, -2.2, -2, 2.2, true), round(2.25, 0, 8.5, 4.4, 3)],
  Autocannon: [round(-3.2, 0, 5.6, 2.2, 1.6), round(3.4, 0, 5.6, 2.2, 1.6)],
  'Insurgent cannon': [{ ...round(0, 0, 9, 2.8, 2.2), filled: false }],
  // Rockets: one; a big one; three stacked.
  'Missile pod': rocket(0.5, 0, 9, 1.8),
  'Heavy rocket': rocket(0.8, 0, 11, 3),
  'Swarm launcher': [
    ...rocket(0.5, -2.2, 7, 0.9),
    ...rocket(0.5, 0, 7, 0.9),
    ...rocket(0.5, 2.2, 7, 0.9),
  ],
  // Lobbed: a round grenade; a finned mortar bomb.
  'Grenade launcher': [dot(0.5, 0.4, 2.8), rect(-1.2, -3.4, 2.2, -2.2, true)],
  Mortar: [
    {
      kind: 'shape',
      points: [
        p(6, 0),
        p(3.5, -2.4),
        p(-0.5, -2.4),
        p(-2.5, -0.8),
        p(-2.5, 0.8),
        p(-0.5, 2.4),
        p(3.5, 2.4),
      ],
      filled: true,
    },
    line(-2.5, 0, -6, 0),
    line(-6, -2, -6, 2),
  ],
  // Energy: a beam with its flare; a plasma ball with its trail.
  Laser: [line(-7, 0, 3.8, 0), dot(5, 0, 1.6)],
  'Plasma caster': [dot(3.5, 0, 2.6), dot(-1.2, 0, 1.4), dot(-4.6, 0, 0.8)],
  // Kinetic: a blunt slug with its coil rings; a long needle.
  'Gauss gun': [rect(-1.5, -1.8, 4.5, 1.8, true), line(-4, -2.6, -4, 2.6), line(-6.2, -2, -6.2, 2)],
  Railgun: [
    {
      kind: 'shape',
      points: [p(-7, -0.7), p(5, -0.7), p(7, 0), p(5, 0.7), p(-7, 0.7)],
      filled: true,
    },
  ],
  // Fire: a tongue of flame; a fuel drop.
  Flamethrower: [
    {
      kind: 'shape',
      points: [p(6.5, 0), p(2, -3.2), p(-1, -1.6), p(-6.5, 0), p(-1, 1.6), p(2, 3.2)],
      filled: true,
    },
  ],
  'Flame projector': [
    {
      kind: 'shape',
      points: [p(5.5, 0), p(0, -2.6), p(-2.4, -1.8), p(-3.2, 0), p(-2.4, 1.8), p(0, 2.6)],
      filled: true,
    },
  ],
  // Deployables: a mine's dome; a lightning bolt; a cloud; a tripod turret; a wall.
  'Mine layer': [
    {
      kind: 'shape',
      points: [
        p(-4, 2),
        p(-3.4, -0.4),
        p(-1.8, -1.9),
        p(0, -2.4),
        p(1.8, -1.9),
        p(3.4, -0.4),
        p(4, 2),
      ],
      filled: true,
    },
    line(-5.5, 2.8, 5.5, 2.8),
  ],
  'EMP launcher': [
    {
      kind: 'shape',
      points: [
        p(-1, -3.5),
        p(3, -3.5),
        p(0.8, -0.6),
        p(3.5, -0.6),
        p(-2, 3.5),
        p(-0.2, 0.6),
        p(-3, 0.6),
      ],
      filled: true,
    },
  ],
  'Smoke launcher': [dot(-3.2, 0.9, 2), dot(0, -0.9, 2.3), dot(3.2, 0.9, 2)],
  'Sentry turret': [
    rect(-2.8, -3.4, 2.2, -0.6, true),
    line(2.2, -2, 6.5, -2),
    line(-0.3, -0.6, -3.8, 3.4),
    line(-0.3, -0.6, 3.2, 3.4),
  ],
  Barricade: [rect(-6.5, -2, 6.5, 2.2, false), line(-2.2, -2, -2.2, 2.2), line(2.2, -2, 2.2, 2.2)],
};

/** The weapon names that have an icon (tests check every weapon def has one). */
export const ICON_NAMES: readonly string[] = Object.keys(WEAPON_ICONS);
