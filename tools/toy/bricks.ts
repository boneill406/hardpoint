/**
 * Brick sizes and how a solid box is laid in bricks (toy look test). Units: x
 * and z in studs, y in plates (a brick is three plates tall), the model's
 * origin at the middle of its footprint on the floor.
 */

/** One stud's pitch (u): a tank's 2.4 u hull is 12 studs long. */
export const STUD = 0.2;
/** One plate's height (u); a brick is three. Bricks are 1.2 studs tall, as real ones. */
export const PLATE = 0.08;
export const BRICK = 3;

/** A box to fill with bricks: its corner nearest -x, -z, the floor. */
export interface Block {
  readonly x: number;
  readonly z: number;
  readonly y: number;
  readonly w: number;
  readonly d: number;
  /** Plates; whole bricks first, then plates for what is left. */
  readonly h: number;
  readonly color: string;
}

/** One brick or plate, laid. */
export interface Brick {
  readonly x: number;
  readonly z: number;
  readonly y: number;
  readonly w: number;
  readonly d: number;
  readonly h: number;
  readonly color: string;
}

/** A round piece (a barrel, a wheel, a head), in the model's frame (u). */
export interface Round {
  readonly at: readonly [number, number, number];
  readonly radius: number;
  readonly length: number;
  /** What its axis lies along. */
  readonly axis: 'x' | 'y' | 'z';
  readonly color: string;
  /** A dome instead of a cylinder: a helmet. */
  readonly dome?: boolean;
}

/** The lengths a run is cut into, staggered by `shift` studs on alternate courses. */
function cuts(length: number, shift: number): number[] {
  const pieces: number[] = [];
  let left = length;
  if (shift > 0 && length > 3) {
    pieces.push(shift);
    left -= shift;
  }
  while (left > 0) {
    const piece = left === 5 ? 3 : Math.min(4, left);
    pieces.push(piece);
    left -= piece;
  }
  return pieces;
}

/**
 * The bricks a block is laid in: course by course, along its long side when
 * it is a wall (two studs thick or less), else crossing each course, the joints
 * staggered like a builder's.
 */
export function layBlock(block: Block): Brick[] {
  const bricks: Brick[] = [];
  const courses = Math.floor(block.h / BRICK);
  for (let course = 0; course <= courses; course++) {
    const h = course < courses ? BRICK : block.h - courses * BRICK;
    if (h <= 0) {
      continue;
    }
    const y = block.y + course * BRICK;
    const thin = Math.min(block.w, block.d) <= 2;
    const alongX = thin ? block.w >= block.d : course % 2 === 0;
    const length = alongX ? block.w : block.d;
    const across = alongX ? block.d : block.w;
    for (let row = 0; row < across; row += 2) {
      const depth = Math.min(2, across - row);
      let at = 0;
      for (const piece of cuts(length, course % 2 === 1 ? 2 : 0)) {
        bricks.push(
          alongX
            ? { x: block.x + at, z: block.z + row, y, w: piece, d: depth, h, color: block.color }
            : { x: block.x + row, z: block.z + at, y, w: depth, d: piece, h, color: block.color },
        );
        at += piece;
      }
    }
  }
  return bricks;
}

/** Every block of a model, laid. */
export function layBlocks(blocks: readonly Block[]): Brick[] {
  return blocks.flatMap(layBlock);
}
