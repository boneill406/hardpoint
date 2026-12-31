/** A point in the model's space (u): x right, y up, z forward. */
export type Point3D = readonly [number, number, number];

/** One flat-colored triangle; channels 0..1. */
export interface Triangle {
  readonly corners: readonly [Point3D, Point3D, Point3D];
  readonly color: readonly [number, number, number];
}

/** Where a picture is taken from: `yaw` round the model (0 = in front of it, π/2 = its right side), `pitch` above it. */
export interface PictureView {
  readonly yaw: number;
  readonly pitch: number;
}

export interface PictureSize {
  readonly width: number;
  readonly height: number;
  /** The least the frame's height covers (u), so a small thing isn't blown up to fill it. */
  readonly least?: number;
  /** Empty border (px). */
  readonly margin?: number;
}

/** Samples across and down each pixel, averaged: smooth edges. */
const SAMPLES = 2;
/** The light, from over the camera's left shoulder: right, up, toward the camera. */
const LIGHT: Point3D = [-0.45, 0.75, 0.48];
/** A face turned away from the light still gets this much. */
const AMBIENT = 0.42;

/**
 * Draws triangles as a small picture, seen from `view` with no perspective
 * (store cards, garage plan step 3): each pixel keeps the nearest face, so
 * parts that cross each other come out right, which sorting whole faces
 * doesn't. Pure, and done once per picture, so it needs no GPU, no waiting and
 * no scene of its own. Returns RGBA rows, clear where there is nothing.
 */
export function softRaster(
  triangles: readonly Triangle[],
  view: PictureView,
  size: PictureSize,
): Uint8ClampedArray<ArrayBuffer> {
  const { right, up, into } = axes(view);
  const seen = triangles.map(({ corners, color }) => ({
    corners: corners.map((p): Point3D => [dot(p, right), dot(p, up), dot(p, into)]) as [
      Point3D,
      Point3D,
      Point3D,
    ],
    color,
  }));
  const place = framing(
    seen.flatMap(({ corners }) => corners),
    size,
  );
  const width = size.width * SAMPLES;
  const height = size.height * SAMPLES;
  const depth = new Float32Array(width * height).fill(Infinity);
  const colors = new Float32Array(width * height * 3);
  for (const { corners, color } of seen) {
    const shade = lit(corners);
    fill(corners.map(place) as [Point3D, Point3D, Point3D], width, height, (index, at) => {
      if (at < (depth[index] ?? 0)) {
        depth[index] = at;
        colors.set([color[0] * shade, color[1] * shade, color[2] * shade], index * 3);
      }
    });
  }
  return average(depth, colors, size);
}

/** The picture's own directions in model space: across it, up it, and away from the viewer. */
function axes({ yaw, pitch }: PictureView): { right: Point3D; up: Point3D; into: Point3D } {
  const into: Point3D = [
    -Math.sin(yaw) * Math.cos(pitch),
    -Math.sin(pitch),
    -Math.cos(yaw) * Math.cos(pitch),
  ];
  const right: Point3D = [-Math.cos(yaw), 0, Math.sin(yaw)];
  const up: Point3D = [
    into[1] * right[2] - into[2] * right[1],
    into[2] * right[0] - into[0] * right[2],
    into[0] * right[1] - into[1] * right[0],
  ];
  return { right, up, into };
}

/** Scales and centers what is seen into the frame; y then runs down, as pixels do. */
function framing(points: readonly Point3D[], size: PictureSize): (point: Point3D) => Point3D {
  const low = [Infinity, Infinity];
  const high = [-Infinity, -Infinity];
  for (const [x, y] of points) {
    low[0] = Math.min(low[0] ?? 0, x);
    low[1] = Math.min(low[1] ?? 0, y);
    high[0] = Math.max(high[0] ?? 0, x);
    high[1] = Math.max(high[1] ?? 0, y);
  }
  const [left = 0, bottom = 0] = low;
  const [rightmost = 0, top = 0] = high;
  const margin = size.margin ?? 4;
  const scale =
    SAMPLES *
    Math.min(
      (size.width - 2 * margin) / Math.max(rightmost - left, 1e-6),
      (size.height - 2 * margin) / Math.max(top - bottom, size.least ?? 1e-6),
    );
  const middleX = (left + rightmost) / 2;
  const middleY = (bottom + top) / 2;
  return ([x, y, z]) => [
    (size.width * SAMPLES) / 2 + (x - middleX) * scale,
    (size.height * SAMPLES) / 2 - (y - middleY) * scale,
    z,
  ];
}

/** How wide and tall triangles look from `view` (u), to size a picture by. */
export function seenSize(
  triangles: readonly Triangle[],
  view: PictureView,
): { readonly width: number; readonly height: number } {
  const { right, up } = axes(view);
  // A loop, not Math.min(...points): a model has thousands of corners.
  const low = [Infinity, Infinity] as [number, number];
  const high = [-Infinity, -Infinity] as [number, number];
  for (const point of triangles.flatMap(({ corners }) => corners)) {
    [dot(point, right), dot(point, up)].forEach((at, axis) => {
      low[axis] = Math.min(low[axis] ?? 0, at);
      high[axis] = Math.max(high[axis] ?? 0, at);
    });
  }
  return triangles.length === 0
    ? { width: 0, height: 0 }
    : { width: high[0] - low[0], height: high[1] - low[1] };
}

/** How brightly a face is lit; whichever way it is wound, the side seen is the side lit. */
function lit([a, b, c]: readonly [Point3D, Point3D, Point3D]): number {
  const u: Point3D = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v: Point3D = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const normal: Point3D = [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ];
  const length = Math.hypot(...normal);
  if (length === 0) {
    return AMBIENT;
  }
  // Toward the viewer is −z here.
  const facing = normal[2] > 0 ? -1 : 1;
  const light =
    (facing * (normal[0] * LIGHT[0] + normal[1] * LIGHT[1] - normal[2] * LIGHT[2])) / length;
  return AMBIENT + (1.25 - AMBIENT) * Math.max(0, light);
}

/** Calls `plot` for every sample inside a triangle, with its depth there. */
function fill(
  [a, b, c]: readonly [Point3D, Point3D, Point3D],
  width: number,
  height: number,
  plot: (index: number, depth: number) => void,
): void {
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (area === 0) {
    return;
  }
  const fromX = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
  const toX = Math.min(width - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
  const fromY = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
  const toY = Math.min(height - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
  for (let y = fromY; y <= toY; y++) {
    for (let x = fromX; x <= toX; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const atB = ((px - a[0]) * (c[1] - a[1]) - (py - a[1]) * (c[0] - a[0])) / area;
      const atC = ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) / area;
      if (atB >= 0 && atC >= 0 && atB + atC <= 1) {
        plot(y * width + x, a[2] + atB * (b[2] - a[2]) + atC * (c[2] - a[2]));
      }
    }
  }
}

function average(
  depth: Float32Array,
  colors: Float32Array,
  { width, height }: PictureSize,
): Uint8ClampedArray<ArrayBuffer> {
  const picture = new Uint8ClampedArray(width * height * 4);
  const across = width * SAMPLES;
  // Plain sums, no arrays: a picture is a hundred thousand pixels, and the garage draws a page of them.
  for (let i = 0; i < width * height; i++) {
    const corner = Math.floor(i / width) * SAMPLES * across + (i % width) * SAMPLES;
    let hits = 0;
    let r = 0;
    let g = 0;
    let b = 0;
    for (let s = 0; s < SAMPLES * SAMPLES; s++) {
      const at = corner + Math.floor(s / SAMPLES) * across + (s % SAMPLES);
      if ((depth[at] ?? Infinity) < Infinity) {
        hits++;
        r += colors[at * 3] ?? 0;
        g += colors[at * 3 + 1] ?? 0;
        b += colors[at * 3 + 2] ?? 0;
      }
    }
    if (hits > 0) {
      const share = 255 / hits;
      picture[i * 4] = r * share;
      picture[i * 4 + 1] = g * share;
      picture[i * 4 + 2] = b * share;
      picture[i * 4 + 3] = (hits / (SAMPLES * SAMPLES)) * 255;
    }
  }
  return picture;
}

function dot(a: Point3D, b: Point3D): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
