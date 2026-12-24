import type { Dent } from './wreckDamage';

type Vec3 = readonly [number, number, number];

/**
 * How far a dent moves a vertex at `p` (u, along the dent's `inward`): its
 * full depth at the center, easing to nothing at its radius. It depends on
 * the position alone, so two vertices in one place (a box's edge) move as one.
 */
export function dentOffset(p: Vec3, dent: Dent): number {
  const dx = p[0] - dent.center[0];
  const dy = p[1] - dent.center[1];
  const dz = p[2] - dent.center[2];
  const t = (dx * dx + dy * dy + dz * dz) / (dent.radius * dent.radius);
  if (t >= 1) {
    return 0;
  }
  const fall = 1 - t;
  return dent.depth * fall * fall;
}

/**
 * A smooth, bumpy field (-1 … 1 about each axis) from sines at odd angles,
 * `seed` shifting it: buckled plates, and the soot's and paint's patches.
 */
export function bumps(p: Vec3, frequency: number, seed: number): [number, number, number] {
  const [x, y, z] = [p[0] * frequency, p[1] * frequency, p[2] * frequency];
  const s = seed * 1.618;
  return [
    Math.sin(x * 1.3 + z * 0.7 + s) * Math.cos(y * 1.1 - z * 0.9 + s * 2.1),
    Math.sin(y * 1.7 - x * 0.6 + s * 3.3) * Math.cos(z * 1.2 + x * 0.8 + s * 0.7),
    Math.sin(z * 1.5 + y * 0.5 + s * 1.9) * Math.cos(x * 1.4 - y * 0.6 + s * 2.7),
  ];
}

/** 0 … 1 patches of one kind (soot, paint, heat): a smooth noise, thresholded softly. */
export function patch(p: Vec3, frequency: number, seed: number, cover: number): number {
  const [a, b] = bumps(p, frequency, seed);
  const value = (a + b * 0.6) / 1.6; // -1 … 1
  // `cover` of the surface is inside a patch (a smooth edge 0.25 wide).
  const edge = 1 - 2 * cover;
  return smoothstep(edge - 0.25, edge + 0.25, value);
}

/**
 * A gun's bend: `t` is how far along its barrel (0 at its breech, 1 at the
 * tip); the tip goes `amount` down and a little to `side`, curving smoothly.
 */
export function bendOffset(t: number, amount: number, side: number): [number, number] {
  const along = Math.min(1, Math.max(0, t));
  const curve = along * along * amount;
  return [side * curve * 0.5, -curve];
}

/**
 * A burnt color: soot over most of it, heat-browned patches, and here and
 * there its own paint surviving (more low down, out of the flames).
 */
export function burntColor(
  own: Vec3,
  p: Vec3,
  look: {
    readonly char: Vec3;
    readonly heat: Vec3;
    readonly paint: number;
    readonly scale: number;
    readonly seed: number;
  },
): [number, number, number] {
  const low = 1 - smoothstep(0.2, 0.7, p[1]);
  const kept = Math.min(1, look.paint * (1 + 3 * patch(p, 2.2, look.seed, 0.3) + 1.5 * low));
  const heat = patch(p, 1.7, look.seed + 5, 0.35) * look.scale * (1 - low * 0.6);
  const soot = 0.7 + 0.45 * patch(p, 3.4, look.seed + 9, 0.5);
  const mix = (k: 0 | 1 | 2): number => {
    const burnt = look.char[k] + (look.heat[k] - look.char[k]) * heat;
    return (burnt + (own[k] - burnt) * kept) * soot;
  };
  return [mix(0), mix(1), mix(2)];
}

function smoothstep(low: number, high: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}
