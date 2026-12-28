import type { BoxDef } from '../arena/ArenaDef';
import { Vec2 } from '../core/Vec2';

export interface NavGridOptions {
  /** Cell edge (u). */
  readonly cellSize: number;
  /** Every point of an open cell is at least this far (u) from any obstacle. */
  readonly clearance: number;
}

/** The four cells sharing an edge with one. */
const EDGES: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** Lines pass this far (u) from cover, as a sight line's thin circle does (`SIGHT`). */
const SIGHT_MARGIN = 0.1;

/** A grid cell by column (along x) and row (along z). */
export interface Cell {
  readonly col: number;
  readonly row: number;
}

/** The floor the grid covers, in world units. */
export interface FloorBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/**
 * Where tanks can drive, as a grid of open and blocked cells (M4 plan D2).
 * Built from the simulation's own shapes (CLAUDE.md rule 5): walls, pillars
 * and the crates still standing. A cell is open only if every point in it is
 * at least `clearance` from all of them, so the pathfinder can treat a tank as a
 * point anywhere on open cells (a path between cell centers included). Immutable: when a crate
 * breaks, the simulation builds a new one.
 */
export class NavGrid {
  readonly cols: number;
  readonly rows: number;
  private readonly blocked: Uint8Array;
  /** Each open cell's region (open cells joined side to side), worked out when first asked; 0 = blocked. */
  private regions: Int32Array | undefined;
  private regionSizes: number[] = [];
  /** Each obstacle's world bounds with the sight margin, minX, maxX, minZ, maxZ in turn: `clearLine`'s quick rejection. */
  private readonly sightBounds: Float64Array;

  constructor(
    readonly bounds: FloorBounds,
    private readonly obstacles: readonly BoxDef[],
    readonly options: NavGridOptions,
  ) {
    this.sightBounds = sightBoundsOf(obstacles);
    const { cellSize } = options;
    this.cols = Math.ceil((bounds.maxX - bounds.minX) / cellSize);
    this.rows = Math.ceil((bounds.maxZ - bounds.minZ) / cellSize);
    this.blocked = new Uint8Array(this.cols * this.rows);
    // Test from the center with the clearance grown by half the cell's diagonal, so the
    // whole cell (not just its center) is clear: paths can run anywhere inside open cells.
    const reach = options.clearance + (cellSize * Math.SQRT2) / 2;
    for (const box of obstacles) {
      this.block(box, reach);
    }
  }

  /** Blocks the cells whose centers are within `reach` of `box`, looking only at those near it: floors can be big. */
  private block(box: BoxDef, reach: number): void {
    const { x, z } = halfExtents(box);
    const across = new Vec2(x + reach, z + reach);
    const from = this.clampedCell(box.center.sub(across));
    const to = this.clampedCell(box.center.add(across));
    for (let row = from.row; row <= to.row; row++) {
      for (let col = from.col; col <= to.col; col++) {
        if (distanceToBox(this.centerOf({ col, row }), box) < reach) {
          this.blocked[this.index(col, row)] = 1;
        }
      }
    }
  }

  /** Cells outside the grid count as blocked. */
  isOpen(col: number, row: number): boolean {
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) {
      return false;
    }
    return this.blocked[this.index(col, row)] === 0;
  }

  /** The cell containing `point`, or undefined off the grid. */
  cellAt(point: Vec2): Cell | undefined {
    const { cellSize } = this.options;
    const col = Math.floor((point.x - this.bounds.minX) / cellSize);
    const row = Math.floor((point.z - this.bounds.minZ) / cellSize);
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) {
      return undefined;
    }
    return { col, row };
  }

  isOpenAt(point: Vec2): boolean {
    const cell = this.cellAt(point);
    return cell !== undefined && this.isOpen(cell.col, cell.row);
  }

  centerOf(cell: Cell): Vec2 {
    const { cellSize } = this.options;
    return new Vec2(
      this.bounds.minX + (cell.col + 0.5) * cellSize,
      this.bounds.minZ + (cell.row + 0.5) * cellSize,
    );
  }

  /**
   * True if every point on the segment lies in an open cell (sampled every
   * quarter cell). Used to straighten paths; the clearance margin covers what
   * sampling could miss at a corner.
   */
  segmentOpen(from: Vec2, to: Vec2): boolean {
    return this.everyCellOnSegment(from, to, () => true);
  }

  /** True if every point on the segment (sampled every quarter cell) is in an open cell passing `test`. */
  everyCellOnSegment(from: Vec2, to: Vec2, test: (cell: Cell) => boolean): boolean {
    const length = from.distanceTo(to);
    const steps = Math.max(1, Math.ceil(length / (this.options.cellSize / 4)));
    for (let i = 0; i <= steps; i++) {
      const cell = this.cellAt(from.lerp(to, i / steps));
      if (cell === undefined || !this.isOpen(cell.col, cell.row) || !test(cell)) {
        return false;
      }
    }
    return true;
  }

  /**
   * True if no wall or cover lies across the line: sight by plain geometry,
   * for questions asked of hundreds of places at once (corners, exposure).
   */
  clearLine(from: Vec2, to: Vec2): boolean {
    // A campaign floor has hundreds of boxes and nearly all are nowhere near the
    // line: skipping those on bounds first, with no allocation, is most of the
    // cost of stealthy routes saved (2026-12-28 profile).
    const lowX = Math.min(from.x, to.x);
    const highX = Math.max(from.x, to.x);
    const lowZ = Math.min(from.z, to.z);
    const highZ = Math.max(from.z, to.z);
    const bounds = this.sightBounds;
    for (let i = 0; i < this.obstacles.length; i++) {
      const at = i * 4;
      if (
        highX < (bounds[at] ?? 0) ||
        lowX > (bounds[at + 1] ?? 0) ||
        highZ < (bounds[at + 2] ?? 0) ||
        lowZ > (bounds[at + 3] ?? 0)
      ) {
        continue;
      }
      const box = this.obstacles[i];
      if (box !== undefined && crossesBox(from, to, box)) {
        return false;
      }
    }
    return true;
  }

  /** The walls and cover the grid was built from. */
  get cover(): readonly BoxDef[] {
    return this.obstacles;
  }

  /** Whether a circle of `radius` at `point` fits: finer than the cells, for standing flat against cover. */
  hasRoom(point: Vec2, radius: number): boolean {
    const { minX, maxX, minZ, maxZ } = this.bounds;
    const inside =
      point.x - radius >= minX &&
      point.x + radius <= maxX &&
      point.z - radius >= minZ &&
      point.z + radius <= maxZ;
    return inside && this.obstacles.every((box) => distanceToBox(point, box) >= radius);
  }

  /**
   * Which region an open cell is in: open cells joined edge to edge share one,
   * so a path joins two cells only if their regions match (the search never
   * cuts a corner, so diagonal steps join nothing edges don't). 0 for a blocked cell.
   */
  regionOf(cell: Cell): number {
    return this.labels()[this.index(cell.col, cell.row)] ?? 0;
  }

  /** How many cells a region has (0 for none). */
  regionSize(region: number): number {
    return this.regionSizes[region] ?? 0;
  }

  private labels(): Int32Array {
    if (this.regions !== undefined) {
      return this.regions;
    }
    const labels = new Int32Array(this.cols * this.rows);
    const sizes = [0];
    const queue: number[] = [];
    for (let first = 0; first < labels.length; first++) {
      if (this.blocked[first] !== 0 || labels[first] !== 0) {
        continue;
      }
      const region = sizes.length;
      let size = 0;
      labels[first] = region;
      queue.push(first);
      while (queue.length > 0) {
        const index = queue.pop() ?? 0;
        size++;
        const col = index % this.cols;
        const row = (index - col) / this.cols;
        for (const [dc, dr] of EDGES) {
          const next = this.index(col + dc, row + dr);
          if (this.isOpen(col + dc, row + dr) && labels[next] === 0) {
            labels[next] = region;
            queue.push(next);
          }
        }
      }
      sizes.push(size);
    }
    this.regions = labels;
    this.regionSizes = sizes;
    return labels;
  }

  /**
   * The open cell nearest to `point` (searching outward ring by ring, nearest
   * center within the first ring that has one), or undefined if none is open.
   * Lets a tank spawned against a wall, or a goal inside cover, still get a path.
   * With `accept`, the nearest open cell that passes it.
   */
  nearestOpen(point: Vec2, accept?: (cell: Cell) => boolean): Cell | undefined {
    const start = this.clampedCell(point);
    const maxRing = Math.max(this.cols, this.rows);
    for (let ring = 0; ring <= maxRing; ring++) {
      let best: Cell | undefined;
      let bestDistance = Number.POSITIVE_INFINITY;
      for (let row = start.row - ring; row <= start.row + ring; row++) {
        for (let col = start.col - ring; col <= start.col + ring; col++) {
          const onRing = Math.max(Math.abs(col - start.col), Math.abs(row - start.row)) === ring;
          if (!onRing || !this.isOpen(col, row) || accept?.({ col, row }) === false) {
            continue;
          }
          const distance = this.centerOf({ col, row }).distanceTo(point);
          if (distance < bestDistance) {
            best = { col, row };
            bestDistance = distance;
          }
        }
      }
      if (best !== undefined) {
        return best;
      }
    }
    return undefined;
  }

  /** Row-major cell index, for the pathfinder's flat arrays. */
  index(col: number, row: number): number {
    return row * this.cols + col;
  }

  private clampedCell(point: Vec2): Cell {
    const { cellSize } = this.options;
    const col = Math.floor((point.x - this.bounds.minX) / cellSize);
    const row = Math.floor((point.z - this.bounds.minZ) / cellSize);
    return {
      col: Math.min(this.cols - 1, Math.max(0, col)),
      row: Math.min(this.rows - 1, Math.max(0, row)),
    };
  }
}

/** Whether the segment passes within `SIGHT_MARGIN` of a box (slab test, in the box's own frame). */
function crossesBox(from: Vec2, to: Vec2, box: BoxDef): boolean {
  const halfX = box.width / 2 + SIGHT_MARGIN;
  const halfZ = box.depth / 2 + SIGHT_MARGIN;
  const start = inBoxFrame(from, box);
  const end = inBoxFrame(to, box);
  const startX = start.x;
  const endX = end.x;
  const startZ = start.z;
  const endZ = end.z;
  // Most boxes lie wholly to one side: asked tens of thousands of times for one route.
  if (
    Math.max(startX, endX) <= -halfX ||
    Math.min(startX, endX) >= halfX ||
    Math.max(startZ, endZ) <= -halfZ ||
    Math.min(startZ, endZ) >= halfZ
  ) {
    return false;
  }
  const x = within(startX, endX - startX, halfX);
  const z = within(startZ, endZ - startZ, halfZ);
  return Math.max(0, x.enter, z.enter) < Math.min(1, x.leave, z.leave);
}

/** The part of a line (0 to 1 along it) within `half` of the middle, on one axis. */
function within(
  start: number,
  travel: number,
  half: number,
): { readonly enter: number; readonly leave: number } {
  if (Math.abs(travel) < 1e-9) {
    return { enter: 0, leave: 1 };
  }
  const a = (-half - start) / travel;
  const b = (half - start) / travel;
  return { enter: Math.min(a, b), leave: Math.max(a, b) };
}

/** Distance from `point` to a box (0 inside it). */
function distanceToBox(point: Vec2, box: BoxDef): number {
  const local = inBoxFrame(point, box);
  const dx = Math.max(Math.abs(local.x) - box.width / 2, 0);
  const dz = Math.max(Math.abs(local.z) - box.depth / 2, 0);
  return Math.hypot(dx, dz);
}

/**
 * `point` from the box's center in its own frame: x across (`width`), z
 * along its heading (`depth`), as `closestPointOnHull` reads a prop.
 */
function inBoxFrame(point: Vec2, box: BoxDef): Vec2 {
  const offset = point.sub(box.center);
  const heading = box.heading ?? 0;
  if (heading === 0) {
    return offset;
  }
  const forward = Vec2.fromHeading(heading);
  const right = Vec2.fromHeading(heading + Math.PI / 2);
  return new Vec2(offset.dot(right), offset.dot(forward));
}

/**
 * Each box's world bounds grown by a little more than `SIGHT_MARGIN`, so a
 * line outside them can't pass within the margin of the box: `crossesBox`
 * would say no too.
 */
function sightBoundsOf(boxes: readonly BoxDef[]): Float64Array {
  const bounds = new Float64Array(boxes.length * 4);
  const grow = SIGHT_MARGIN * 1.5;
  boxes.forEach((box, i) => {
    const half = halfExtents(box);
    bounds[i * 4] = box.center.x - half.x - grow;
    bounds[i * 4 + 1] = box.center.x + half.x + grow;
    bounds[i * 4 + 2] = box.center.z - half.z - grow;
    bounds[i * 4 + 3] = box.center.z + half.z + grow;
  });
  return bounds;
}

/** Half the box's extent along the world's x and z, turned as it stands. */
function halfExtents({ width, depth, heading = 0 }: BoxDef): { x: number; z: number } {
  const cos = Math.abs(Math.cos(heading));
  const sin = Math.abs(Math.sin(heading));
  return { x: (cos * width + sin * depth) / 2, z: (sin * width + cos * depth) / 2 };
}
