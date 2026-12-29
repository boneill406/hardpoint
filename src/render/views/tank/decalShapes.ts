/** x (right) and y (up), from the decal's middle, in decal sides: −0.5 … 0.5. */
export type DecalPoint = readonly [number, number];

/** One convex piece of a decal: in the mark's color, or cut out of it (the paint showing through). */
export interface DecalPiece {
  readonly points: readonly DecalPoint[];
  readonly cut?: boolean;
}

/**
 * Each decal in `defs/liveries` as convex pieces, by id. Shapes rather than
 * pictures, so models merge, bake into wrecks and draw on cards as they
 * already do, and the garage's card is drawn from the same points.
 */
export const DECAL_SHAPES: Readonly<Record<string, readonly DecalPiece[]>> = {
  'decal-star': star(),
  'decal-stripes': [-0.34, 0, 0.34].map((x) => bar([x - 0.11, -0.45], [x + 0.11, 0.45], 0.16)),
  'decal-chevrons': [-0.42, -0.1, 0.22].flatMap((y) => chevron(y)),
  'decal-bolt': [
    {
      points: [
        [0.02, 0.5],
        [0.3, 0.5],
        [0.08, 0.02],
        [-0.26, -0.04],
      ],
    },
    {
      points: [
        [-0.06, 0.1],
        [0.28, 0.1],
        [-0.22, -0.5],
      ],
    },
  ],
  'decal-target': [disc(0.5, 24), { ...disc(0.36, 24), cut: true }, disc(0.2, 16)],
  'decal-seven': [
    bar([-0.32, 0.27], [0.32, 0.48], 0),
    {
      points: [
        [0.07, 0.27],
        [0.32, 0.27],
        [0.02, -0.48],
        [-0.22, -0.48],
      ],
    },
  ],
  'decal-skull': [
    { points: ring(0.4, 0.34, 0.14, 16) },
    bar([-0.22, -0.46], [0.22, -0.1], 0),
    { points: ring(0.115, 0.115, 0.08, 10, -0.17), cut: true },
    { points: ring(0.115, 0.115, 0.08, 10, 0.17), cut: true },
    {
      points: [
        [0, -0.05],
        [0.07, -0.18],
        [-0.07, -0.18],
      ],
      cut: true,
    },
    bar([-0.1, -0.46], [-0.06, -0.28], 0, true),
    bar([0.06, -0.46], [0.1, -0.28], 0, true),
  ],
};

/** A box from one corner to the other, its top shifted right by `lean`. */
function bar(from: DecalPoint, to: DecalPoint, lean: number, cut = false): DecalPiece {
  const [left, bottom] = from;
  const [right, top] = to;
  const half = lean / 2;
  return {
    points: [
      [left - half, bottom],
      [right - half, bottom],
      [right + half, top],
      [left + half, top],
    ],
    ...(cut ? { cut } : {}),
  };
}

/** Two arms meeting at a point, `y` up at their outer ends. */
function chevron(y: number): DecalPiece[] {
  return [-1, 1].map((side) => ({
    points: [
      [0, y + 0.13],
      [side * 0.45, y - 0.12],
      [side * 0.45, y + 0.03],
      [0, y + 0.28],
    ],
  }));
}

function star(): DecalPiece[] {
  const outer = 0.52;
  const inner = outer * 0.4;
  const point = (radius: number, step: number): DecalPoint => {
    const angle = (step * Math.PI) / 5;
    return [radius * Math.sin(angle), radius * Math.cos(angle) - 0.03];
  };
  // Five kites, one to each point, meeting in the middle.
  return [0, 2, 4, 6, 8].map((step) => ({
    points: [[0, -0.03], point(inner, step - 1), point(outer, step), point(inner, step + 1)],
  }));
}

function disc(radius: number, sides: number): DecalPiece {
  return { points: ring(radius, radius, 0, sides) };
}

/** Points round an ellipse. */
function ring(width: number, height: number, y: number, sides: number, x = 0): DecalPoint[] {
  return Array.from({ length: sides }, (_, i) => {
    const angle = (i / sides) * 2 * Math.PI;
    return [x + width * Math.sin(angle), y + height * Math.cos(angle)];
  });
}
