import type { BoxDef } from '../../sim/arena/ArenaDef';
import type { FloorBounds } from '../../sim/ai/NavGrid';
import { Vec2 } from '../../sim/core/Vec2';

/** Rays this far (rad) either side of each corner, so one slips past it and one stops on it. */
const BESIDE = 1e-4;
/** A point this far (u) past what a ray reached still counts as seen: rounding, not sight. */
const SLACK = 0.02;
const FULL_TURN = Math.PI * 2;

/** One side of a box, or of the floor's edge, that faces the eye. */
interface Side {
  readonly ax: number;
  readonly az: number;
  readonly bx: number;
  readonly bz: number;
}

/**
 * All the ground one eye can see past walls and cover (fog of war): a fan of
 * rays, one to each side of every corner, each stopped by the first thing it
 * meets. The ground between two neighboring rays is seen out to the line
 * joining their ends. The fog lights this shape and asks it which enemies
 * show, so the light on the floor and who stands in it always agree.
 */
export class SightFan {
  /** Ray headings, smallest first. */
  private readonly headings: Float64Array;
  private readonly endX: Float64Array;
  private readonly endZ: Float64Array;

  constructor(
    readonly eye: Vec2,
    cover: readonly BoxDef[],
    bounds: FloorBounds,
  ) {
    const sides = [...floorSides(bounds), ...cover.flatMap((box) => facingSides(box, eye))];
    this.headings = rayHeadings(sides, eye);
    const reach = new Float64Array(this.headings.length).fill(Number.POSITIVE_INFINITY);
    for (const side of sides) {
      this.stopRays(side, reach);
    }
    this.endX = reach.map((far, i) => eye.x + Math.sin(this.headings[i] ?? 0) * finite(far));
    this.endZ = reach.map((far, i) => eye.z + Math.cos(this.headings[i] ?? 0) * finite(far));
  }

  /** The seen ground's outline, in order round the eye. */
  outline(visit: (x: number, z: number) => void): void {
    for (let i = 0; i < this.headings.length; i++) {
      visit(this.endX[i] ?? 0, this.endZ[i] ?? 0);
    }
  }

  /** Whether `point` is in the seen ground. */
  sees(point: Vec2): boolean {
    const count = this.headings.length;
    if (count === 0) {
      return false;
    }
    const next = this.firstAtOrAfter(point.sub(this.eye).heading()) % count;
    const last = (next + count - 1) % count;
    const ax = this.endX[last] ?? 0;
    const az = this.endZ[last] ?? 0;
    const bx = this.endX[next] ?? 0;
    const bz = this.endZ[next] ?? 0;
    const length = Math.hypot(bx - ax, bz - az);
    if (length < 1e-9) {
      return point.distanceTo(this.eye) <= Math.hypot(ax - this.eye.x, az - this.eye.z) + SLACK;
    }
    // How far the point and the eye lie to each side of the line joining the two rays' ends.
    const beside = (x: number, z: number): number =>
      ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / length;
    const eyeSide = Math.sign(beside(this.eye.x, this.eye.z));
    return eyeSide === 0 || beside(point.x, point.z) * eyeSide >= -SLACK;
  }

  /** Shortens every ray that meets `side`; only those between its two ends are looked at. */
  private stopRays(side: Side, reach: Float64Array): void {
    const { x: ex, z: ez } = this.eye;
    const from = Math.atan2(side.ax - ex, side.az - ez);
    const to = Math.atan2(side.bx - ex, side.bz - ez);
    let turn = to - from;
    turn -= FULL_TURN * Math.round(turn / FULL_TURN);
    const start = (turn >= 0 ? from : to) - 1e-9;
    const span = Math.abs(turn) + 2e-9;
    const count = this.headings.length;
    const first = this.firstAtOrAfter(start < -Math.PI ? start + FULL_TURN : start);
    // The side's own direction, and the eye to its start.
    const dx = side.bx - side.ax;
    const dz = side.bz - side.az;
    const ox = side.ax - ex;
    const oz = side.az - ez;
    for (let step = 0; step < count; step++) {
      const i = (first + step) % count;
      const heading = this.headings[i] ?? 0;
      let past = heading - start;
      past -= FULL_TURN * Math.floor(past / FULL_TURN);
      if (past > span) {
        return;
      }
      const across = Math.sin(heading) * dz - Math.cos(heading) * dx;
      if (Math.abs(across) < 1e-12) {
        continue; // along the side: its ends stop the rays beside this one
      }
      const far = (ox * dz - oz * dx) / across;
      if (far >= 0 && far < (reach[i] ?? 0)) {
        reach[i] = far;
      }
    }
  }

  /** The first ray at or past `heading`; the ray count if there is none. */
  private firstAtOrAfter(heading: number): number {
    let low = 0;
    let high = this.headings.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if ((this.headings[middle] ?? 0) < heading) {
        low = middle + 1;
      } else {
        high = middle;
      }
    }
    return low;
  }
}

/** Every ray meets the floor's edge unless the eye is outside it: then it sees nothing that way. */
function finite(far: number): number {
  return Number.isFinite(far) ? far : 0;
}

function floorSides({ minX, maxX, minZ, maxZ }: FloorBounds): Side[] {
  return [
    { ax: minX, az: minZ, bx: maxX, bz: minZ },
    { ax: maxX, az: minZ, bx: maxX, bz: maxZ },
    { ax: maxX, az: maxZ, bx: minX, bz: maxZ },
    { ax: minX, az: maxZ, bx: minX, bz: minZ },
  ];
}

/** The box's sides turned to the eye: its far ones are hidden behind these. An eye inside sees out. */
function facingSides(box: BoxDef, eye: Vec2): Side[] {
  const heading = box.heading ?? 0;
  const along = Vec2.fromHeading(heading).scale(box.depth / 2);
  const across = Vec2.fromHeading(heading + Math.PI / 2).scale(box.width / 2);
  const toEye = eye.sub(box.center);
  const sides: Side[] = [];
  for (const [out, half] of [
    [along, across],
    [along.scale(-1), across],
    [across, along],
    [across.scale(-1), along],
  ] as const) {
    if (toEye.sub(out).dot(out) <= 0) {
      continue;
    }
    const middle = box.center.add(out);
    const a = middle.sub(half);
    const b = middle.add(half);
    sides.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z });
  }
  return sides;
}

function rayHeadings(sides: readonly Side[], eye: Vec2): Float64Array {
  const headings = new Float64Array(sides.length * 6);
  let i = 0;
  const aim = (x: number, z: number): void => {
    const heading = Math.atan2(x - eye.x, z - eye.z);
    for (const beside of [-BESIDE, 0, BESIDE]) {
      const turned = heading + beside;
      headings[i++] =
        turned >= Math.PI ? turned - FULL_TURN : turned < -Math.PI ? turned + FULL_TURN : turned;
    }
  };
  for (const { ax, az, bx, bz } of sides) {
    aim(ax, az);
    aim(bx, bz);
  }
  return headings.sort();
}
