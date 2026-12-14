import type { ScreenXY } from './edgeArrow';
import type { CrosshairStyle } from './crosshairStyle';

/**
 * The reticle's shapes (P9, Brendan), inside the inner circle: the outer shape
 * on its edge (ring, four arcs, corner brackets, gap or T cross) and the
 * center mark (dot, cross, gap cross, gap cross with a square, caret, chevron,
 * diamond), as plain parts around (0, 0) on screen (y down). `Crosshair`
 * strokes them; tests check they stay inside their circles. Pure.
 */
export type ReticlePart =
  | { readonly kind: 'line'; readonly from: ScreenXY; readonly to: ScreenXY }
  /** Along a circle of `radius` from `from` to `to` (screen degrees, 0 = right, 90 = down). */
  | { readonly kind: 'arc'; readonly radius: number; readonly from: number; readonly to: number }
  | { readonly kind: 'circle'; readonly radius: number; readonly filled: boolean }
  | {
      readonly kind: 'polyline';
      readonly points: readonly ScreenXY[];
      readonly closed: boolean;
      readonly filled: boolean;
    };

/** The longest one of the four arcs may be (degrees), so they stay four apart. */
const MAX_ARC = 70;

/** The outer shape's parts, on the inner circle (stroked at `reticle.thickness`). */
export function shapeParts(reticle: CrosshairStyle['reticle']): ReticlePart[] {
  const { shape, radius, length } = reticle;
  switch (shape) {
    case 'none':
      return [];
    case 'ring':
      return [{ kind: 'circle', radius, filled: false }];
    case 'arcs': {
      const half = Math.min(MAX_ARC, toDegrees(length / radius)) / 2;
      return [45, 135, 225, 315].map((middle) => ({
        kind: 'arc' as const,
        radius,
        from: middle - half,
        to: middle + half,
      }));
    }
    case 'brackets': {
      const corner = radius * Math.SQRT1_2;
      const leg = Math.min(length, corner);
      return [
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1],
      ].map(([sx = 1, sy = 1]) => ({
        kind: 'polyline' as const,
        points: [
          { x: sx * (corner - leg), y: sy * corner },
          { x: sx * corner, y: sy * corner },
          { x: sx * corner, y: sy * (corner - leg) },
        ],
        closed: false,
        filled: false,
      }));
    }
    case 'gap-cross':
      return arms(radius - length, radius, [0, 90, 180, 270]);
    case 't-cross':
      // No arm above (screen 270°), like a T upside down: the classic T reticle.
      return arms(radius - length, radius, [0, 90, 180]);
  }
}

/** The center mark's parts, within `centerSize / 2` of the center (stroked thin). */
export function centerParts(reticle: CrosshairStyle['reticle']): ReticlePart[] {
  const s = reticle.centerSize / 2;
  switch (reticle.center) {
    case 'none':
      return [];
    case 'dot':
      return [{ kind: 'circle', radius: s, filled: true }];
    case 'cross':
      return arms(0, s, [0, 90, 180, 270]);
    case 'gap-cross':
      return arms(0.4 * s, s, [0, 90, 180, 270]);
    case 'gap-square': {
      const half = 0.2 * s;
      return [
        ...arms(0.5 * s, s, [0, 90, 180, 270]),
        polygon(
          [
            [-half, -half],
            [half, -half],
            [half, half],
            [-half, half],
          ],
          false,
        ),
      ];
    }
    case 'caret':
      return [
        {
          kind: 'polyline',
          points: [
            { x: -0.8 * s, y: 0.4 * s },
            { x: 0, y: -0.4 * s },
            { x: 0.8 * s, y: 0.4 * s },
          ],
          closed: false,
          filled: false,
        },
      ];
    case 'chevron':
      return [
        polygon(
          [
            [0, -0.6 * s],
            [0.8 * s, 0.45 * s],
            [0, 0.1 * s],
            [-0.8 * s, 0.45 * s],
          ],
          true,
        ),
      ];
    case 'diamond':
      return [
        polygon(
          [
            [0, -s],
            [s, 0],
            [0, s],
            [-s, 0],
          ],
          false,
        ),
      ];
  }
}

/** The nearest and farthest any part's centerline comes to the center (px). */
export function partReach(parts: readonly ReticlePart[]): { near: number; far: number } {
  let near = Infinity;
  let far = 0;
  for (const part of parts) {
    for (const [low, high] of reachOf(part)) {
      near = Math.min(near, low);
      far = Math.max(far, high);
    }
  }
  return { near, far };
}

function reachOf(part: ReticlePart): [number, number][] {
  switch (part.kind) {
    case 'circle':
      return [[part.filled ? 0 : part.radius, part.radius]];
    case 'arc':
      return [[part.radius, part.radius]];
    case 'line':
      return [segmentReach(part.from, part.to)];
    case 'polyline': {
      const { points } = part;
      const edges = points.slice(1).map((point, i) => segmentReach(points[i] ?? point, point));
      const first = points[0];
      const last = points[points.length - 1];
      if (part.closed && first !== undefined && last !== undefined) {
        edges.push(segmentReach(last, first));
      }
      // A filled shape around the center reaches it.
      return part.filled ? edges.map(([, high]) => [0, high]) : edges;
    }
  }
}

function segmentReach(a: ScreenXY, b: ScreenXY): [number, number] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t =
    lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / lengthSquared));
  const near = Math.hypot(a.x + t * dx, a.y + t * dy);
  return [near, Math.max(Math.hypot(a.x, a.y), Math.hypot(b.x, b.y))];
}

/** Straight arms from `inner` to `outer` px at each screen angle. */
function arms(inner: number, outer: number, angles: readonly number[]): ReticlePart[] {
  return angles.map((degrees) => {
    const radians = (degrees * Math.PI) / 180;
    const dx = Math.cos(radians);
    const dy = Math.sin(radians);
    return {
      kind: 'line' as const,
      from: { x: inner * dx, y: inner * dy },
      to: { x: outer * dx, y: outer * dy },
    };
  });
}

function polygon(points: readonly (readonly [number, number])[], filled: boolean): ReticlePart {
  return {
    kind: 'polyline',
    points: points.map(([x, y]) => ({ x, y })),
    closed: true,
    filled,
  };
}

function toDegrees(radians: number): number {
  return (radians * 180) / Math.PI;
}

/** Where the center mark is drawn this frame, and whether it has left the center (P10). */
export interface CenterPlace {
  readonly at: ScreenXY;
  /** True while it is out at the barrel point (the turret catching up). */
  readonly away: boolean;
}

/**
 * The center mark doubles as the barrel marker (P10, Brendan): with
 * `barrel: 'follow'` it sits where the barrel points, and snaps back to the
 * center once that point is within the inner circle (plus `snap` px). With
 * `none`, or no barrel point, it stays at the center. No aim: not drawn.
 */
export function centerPlace(
  aim: ScreenXY | undefined,
  barrel: ScreenXY | undefined,
  style: CrosshairStyle,
): CenterPlace | undefined {
  if (aim === undefined) {
    return undefined;
  }
  if (style.marks.barrel === 'none' || barrel === undefined) {
    return { at: aim, away: false };
  }
  const reach = style.reticle.radius + style.marks.snap;
  const off = Math.hypot(barrel.x - aim.x, barrel.y - aim.y);
  return off <= reach ? { at: aim, away: false } : { at: barrel, away: true };
}
