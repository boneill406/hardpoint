/**
 * A triangle mesh as flat arrays (positions xyz, normals xyz, colors rgba, a
 * group per vertex), so a wreck's parts can be split and bent without Babylon
 * (wrecks plan W3).
 */
export interface Soup {
  readonly positions: number[];
  readonly normals: number[];
  readonly colors: number[];
  /** Which part each vertex belongs to (`WRECK_GROUP`). */
  readonly groups: number[];
  readonly indices: number[];
}

/** One number of a soup's array (0 past its end: never, for a well-formed soup). */
export function at(values: ArrayLike<number>, index: number): number {
  return values[index] ?? 0;
}

/**
 * Splits every edge longer than `maxEdge` at its middle until none is, so a
 * box's big flat faces have vertices to dent. An edge is split the same way by
 * both triangles that share it, and by any other triangle with an edge in the
 * same place (a box's faces don't share vertices), so nothing cracks open when
 * the vertices are later moved by their position alone.
 */
export function subdivide(soup: Soup, maxEdge: number, passes = 8): Soup {
  let current = copy(soup);
  for (let pass = 0; pass < passes; pass++) {
    const next = splitOnce(current, maxEdge * maxEdge);
    if (next === undefined) {
      break;
    }
    current = next;
  }
  return current;
}

function copy(soup: Soup): Soup {
  return {
    positions: [...soup.positions],
    normals: [...soup.normals],
    colors: [...soup.colors],
    groups: [...soup.groups],
    indices: [...soup.indices],
  };
}

/** One pass: every long edge split once. Undefined when none was long. */
function splitOnce(soup: Soup, maxSquared: number): Soup | undefined {
  const midpoints = new Map<string, number>();
  const indices: number[] = [];
  let split = false;
  const middle = (a: number, b: number): number => {
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    let index = midpoints.get(key);
    if (index === undefined) {
      index = addMidpoint(soup, a, b);
      midpoints.set(key, index);
    }
    return index;
  };
  for (let t = 0; t < soup.indices.length; t += 3) {
    const corners: [number, number, number] = [
      at(soup.indices, t),
      at(soup.indices, t + 1),
      at(soup.indices, t + 2),
    ];
    const long = [0, 1, 2].map(
      (edge) => lengthSquared(soup, at(corners, edge), at(corners, (edge + 1) % 3)) > maxSquared,
    );
    const count = long.filter(Boolean).length;
    if (count === 0) {
      indices.push(...corners);
      continue;
    }
    split = true;
    indices.push(...splitTriangle(corners, long, middle));
  }
  if (!split) {
    return undefined;
  }
  return { ...soup, indices };
}

/**
 * The triangle a-b-c, its long edges split, wound as it was. Rotated first so
 * the pattern's edges line up: one long edge is a-b; two long, a-b and b-c.
 */
function splitTriangle(
  corners: readonly [number, number, number],
  long: readonly boolean[],
  middle: (a: number, b: number) => number,
): number[] {
  const count = long.filter(Boolean).length;
  if (count === 3) {
    const [a, b, c] = corners;
    const ab = middle(a, b);
    const bc = middle(b, c);
    const ca = middle(c, a);
    return [a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca];
  }
  // Rotate so edge 0 (a-b) is the first long edge of the pattern.
  const first =
    count === 1 ? long.indexOf(true) : [0, 1, 2].find((edge) => long[edge] && long[(edge + 1) % 3]);
  const shift = first ?? 0;
  const a = at(corners, shift);
  const b = at(corners, (shift + 1) % 3);
  const c = at(corners, (shift + 2) % 3);
  const ab = middle(a, b);
  if (count === 1) {
    return [a, ab, c, ab, b, c];
  }
  const bc = middle(b, c);
  return [ab, b, bc, a, ab, bc, a, bc, c];
}

function lengthSquared(soup: Soup, a: number, b: number): number {
  const p = soup.positions;
  const dx = at(p, a * 3) - at(p, b * 3);
  const dy = at(p, a * 3 + 1) - at(p, b * 3 + 1);
  const dz = at(p, a * 3 + 2) - at(p, b * 3 + 2);
  return dx * dx + dy * dy + dz * dz;
}

/** A new vertex halfway between a and b: position, normal and color blended, a's group. */
function addMidpoint(soup: Soup, a: number, b: number): number {
  const index = soup.groups.length;
  const { positions, normals, colors, groups } = soup;
  for (let k = 0; k < 3; k++) {
    positions.push((at(positions, a * 3 + k) + at(positions, b * 3 + k)) / 2);
  }
  const normal = [0, 1, 2].map((k) => at(normals, a * 3 + k) + at(normals, b * 3 + k));
  const length = Math.hypot(at(normal, 0), at(normal, 1), at(normal, 2)) || 1;
  normals.push(...normal.map((value) => value / length));
  for (let k = 0; k < 4; k++) {
    colors.push((at(colors, a * 4 + k) + at(colors, b * 4 + k)) / 2);
  }
  groups.push(at(groups, a));
  return index;
}

/** The soup without the vertices (and their triangles) of the groups `drop` picks. */
export function without(soup: Soup, drop: (group: number) => boolean): Soup {
  const kept = new Map<number, number>();
  const out: Soup = { positions: [], normals: [], colors: [], groups: [], indices: [] };
  soup.groups.forEach((group, v) => {
    if (drop(group)) {
      return;
    }
    kept.set(v, out.groups.length);
    out.positions.push(
      at(soup.positions, v * 3),
      at(soup.positions, v * 3 + 1),
      at(soup.positions, v * 3 + 2),
    );
    out.normals.push(
      at(soup.normals, v * 3),
      at(soup.normals, v * 3 + 1),
      at(soup.normals, v * 3 + 2),
    );
    for (let k = 0; k < 4; k++) {
      out.colors.push(at(soup.colors, v * 4 + k));
    }
    out.groups.push(group);
  });
  for (let t = 0; t < soup.indices.length; t += 3) {
    const corners = [0, 1, 2].map((k) => kept.get(at(soup.indices, t + k)));
    if (corners.every((corner): corner is number => corner !== undefined)) {
      out.indices.push(...corners);
    }
  }
  return out;
}
