import type { ConcreteKind } from '../../../sim/arena/Prop';
import { bumps, dentOffset } from '../wreck/mangle';
import { at, type Soup } from '../wreck/subdivide';

type Vec3 = [number, number, number];

/** How concrete looks (concrete plan D4), and how a hit chips it. */
export const CONCRETE_LOOK = {
  /** Its gray; lighter along the top, grimier low down. */
  color: [0.6, 0.59, 0.56] as Vec3,
  /** Concrete broken open: lighter than its weathered face. */
  fresh: [0.76, 0.75, 0.71] as Vec3,
  /** The scuffed rim round a chip. */
  scuff: [0.4, 0.39, 0.37] as Vec3,
  /** Plates are split to this (u), so a chip has vertices to push in. */
  maxEdge: 0.12,
  /** A chip: as deep and as wide as the damage, within these (u). */
  depth: { perDamage: 0.006, least: 0.04, most: 0.2 },
  radius: { base: 0.16, perDamage: 0.007, most: 0.42 },
  /** How high a shot strikes it (u): about a gun's height, never above its top. */
  strikeHeight: 0.65,
} as const;

/** A footprint cross-section, (across, up) points round it: the barrier's Jersey profile, the block's chamfered top. */
export function profileOf(
  kind: ConcreteKind,
  thickness: number,
  height: number,
): [number, number][] {
  const half = thickness / 2;
  if (kind === 'concreteBarrier') {
    // Jersey: a short upright toe, a shallow slope, then a steep one to a narrow top.
    const points: [number, number][] = [
      [half, 0],
      [half, height * 0.09],
      [half * 0.55, height * 0.34],
      [half * 0.32, height],
    ];
    return [...points, ...points.map(([x, y]): [number, number] => [-x, y]).reverse()];
  }
  const bevel = Math.min(0.06, half * 0.2);
  return [
    [half, 0],
    [half, height - bevel],
    [half - bevel, height],
    [-half + bevel, height],
    [-half, height - bevel],
    [-half, 0],
  ];
}

/**
 * A prism `length` long along x, its cross-section `profile` (z across, y up),
 * as a soup of separate faces (flat shaded), each triangle wound clockwise
 * seen from outside (Babylon's front, as `softShapes`), its normal pointing out
 * from the middle. The floor face is left out: never seen.
 */
export function prism(profile: readonly [number, number][], length: number): Soup {
  const soup: Soup = { positions: [], normals: [], colors: [], groups: [], indices: [] };
  const half = length / 2;
  const centerY = profile.reduce((sum, [, y]) => sum + y, 0) / profile.length;
  const triangle = (a: Vec3, b: Vec3, c: Vec3, out: Vec3): void => {
    const first = soup.positions.length / 3;
    const normal = cross(sub(b, a), sub(c, a));
    const [p, q, r] = dot(normal, out) <= 0 ? [a, b, c] : [a, c, b];
    for (const v of [p, q, r]) {
      soup.positions.push(...v);
      soup.normals.push(...out);
      soup.colors.push(1, 1, 1, 1);
      soup.groups.push(0);
    }
    soup.indices.push(first, first + 1, first + 2);
  };
  profile.forEach(([z0, y0], i) => {
    const [z1, y1] = profile[(i + 1) % profile.length] ?? [z0, y0];
    // The bottom edge, along the floor, gets no face.
    if (y0 === 0 && y1 === 0) {
      return;
    }
    const out = normalize([0, (y0 + y1) / 2 - centerY, (z0 + z1) / 2]);
    const a: Vec3 = [-half, y0, z0];
    const b: Vec3 = [half, y0, z0];
    const c: Vec3 = [half, y1, z1];
    const d: Vec3 = [-half, y1, z1];
    triangle(a, b, c, out);
    triangle(a, c, d, out);
  });
  for (const side of [-1, 1]) {
    const out: Vec3 = [side, 0, 0];
    const [first] = profile;
    if (first === undefined) {
      break;
    }
    for (let i = 1; i < profile.length - 1; i++) {
      const p = profile[i];
      const q = profile[i + 1];
      if (p !== undefined && q !== undefined) {
        triangle(
          [side * half, first[1], first[0]],
          [side * half, p[1], p[0]],
          [side * half, q[1], q[0]],
          out,
        );
      }
    }
  }
  return soup;
}

/** Weathered gray: lighter on top, grimier at the foot, mottled. */
export function weatheredColor(p: Vec3, height: number, seed: number): Vec3 {
  const [mottle] = bumps(p, 5, seed);
  const top = p[1] > height - 0.03 ? 0.06 : 0;
  const foot = 0.1 * (1 - Math.min(1, p[1] / 0.35));
  const shade = 1 + 0.05 * mottle + top - foot;
  const [r, g, b] = CONCRETE_LOOK.color;
  return [r * shade, g * shade, b * shade];
}

/** A chip's depth and radius (u) for a hit of `damage`. */
export function chipSize(damage: number): { depth: number; radius: number } {
  const { depth, radius } = CONCRETE_LOOK;
  return {
    depth: Math.min(depth.most, Math.max(depth.least, damage * depth.perDamage)),
    radius: Math.min(radius.most, radius.base + damage * radius.perDamage),
  };
}

/**
 * A hit at `point` (its own frame) chips the soup: vertices near it pushed in
 * along `inward` (by position alone, so faces sharing an edge stay joined),
 * the broken face lighter and the rim scuffed darker. Vertices never go past
 * the middle of the piece (`keep`, half its thickness each side of it).
 */
export function chip(
  soup: Soup,
  point: Vec3,
  inward: Vec3,
  damage: number,
  keep: { readonly axis: 0 | 2; readonly half: number },
): void {
  const { depth, radius } = chipSize(damage);
  const dent = { center: point, inward, radius, depth };
  const rim = { center: point, inward, radius: radius * 1.35, depth: 1 };
  const { positions: p, colors: c } = soup;
  for (let v = 0; v < soup.groups.length; v++) {
    const at3: Vec3 = [at(p, v * 3), at(p, v * 3 + 1), at(p, v * 3 + 2)];
    const push = dentOffset(at3, dent);
    const near = dentOffset(at3, rim);
    if (near <= 0) {
      continue;
    }
    if (push > 0) {
      for (let k = 0; k < 3; k++) {
        p[v * 3 + k] = at(at3, k) + at(inward, k) * push;
      }
      // Never through the middle: a deep chip leaves a web, not a hole.
      const { axis } = keep;
      const sign = Math.sign(at3[axis]) || 1;
      const limit = Math.min(Math.abs(at3[axis]), keep.half * 0.15);
      if (sign * at(p, v * 3 + axis) < limit) {
        p[v * 3 + axis] = sign * limit;
      }
    }
    const broken = Math.min(1, (push / Math.max(depth, 1e-6)) * 1.6);
    const scuffed = near * (1 - broken);
    for (let k = 0; k < 3; k++) {
      const now = at(c, v * 4 + k);
      const toward = at(broken > 0 ? CONCRETE_LOOK.fresh : CONCRETE_LOOK.scuff, k);
      const amount = broken > 0 ? broken : scuffed * 0.35;
      c[v * 4 + k] = now + (toward - now) * amount;
    }
  }
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function normalize(v: Vec3): Vec3 {
  const length = Math.hypot(...v) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}
