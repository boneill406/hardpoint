import { BRICK, PLATE, STUD, layBlocks, type Block, type Brick, type Round } from './bricks';
import { TOY_COLORS as C } from './plastic';

/** A model in bricks, facing +z, centered on its footprint. */
export interface BrickModel {
  readonly bricks: readonly Brick[];
  readonly rounds: readonly Round[];
}

/** A side's colors in the brick world. */
export interface BrickSide {
  readonly body: string;
  readonly dark: string;
}

export const BRICK_SIDES = {
  player: { body: C.brickGreen, dark: C.brickDarkGray },
  insurgent: { body: C.brickTan, dark: C.brickDarkTan },
} as const satisfies Record<string, BrickSide>;

/** The turret's blocks, apart: a wreck throws them. */
function turretBlocks(side: BrickSide): Block[] {
  return [
    { x: -3, z: -4, y: 9, w: 6, d: 6, h: BRICK * 2, color: side.body },
    { x: -2, z: -3, y: 15, w: 4, d: 4, h: 1, color: side.dark },
    { x: -1, z: 2, y: 10, w: 2, d: 1, h: BRICK, color: C.brickDarkGray },
  ];
}

function turretRounds(): Round[] {
  return [
    // The gun: a long round bar from the mantlet.
    {
      at: [0, 12 * PLATE, 3 * STUD + 0.6],
      radius: 0.07,
      length: 1.2,
      axis: 'z',
      color: C.brickDarkGray,
    },
    // The hatch.
    {
      at: [-0.5 * STUD, 16.5 * PLATE, -1 * STUD],
      radius: 0.16,
      length: PLATE,
      axis: 'y',
      color: C.brickBlack,
    },
  ];
}

/** Tracks, hull and deck: 8 × 12 studs, the game tank's 1.6 × 2.4 u. */
function hullBlocks(side: BrickSide): Block[] {
  return [
    { x: -4, z: -6, y: 0, w: 2, d: 12, h: BRICK * 2, color: C.brickBlack },
    { x: 2, z: -6, y: 0, w: 2, d: 12, h: BRICK * 2, color: C.brickBlack },
    { x: -2, z: -5, y: 1, w: 4, d: 10, h: 5, color: C.brickDarkGray },
    { x: -4, z: -6, y: 6, w: 8, d: 12, h: BRICK, color: side.body },
    { x: -4, z: 5, y: 9, w: 8, d: 1, h: 1, color: side.dark },
  ];
}

function wheels(): Round[] {
  const rounds: Round[] = [];
  for (const x of [-1, 1]) {
    for (const z of [-4.5, -1.5, 1.5, 4.5]) {
      rounds.push({
        at: [x * (4 * STUD + 0.02), 3 * PLATE, z * STUD],
        radius: 0.2,
        length: 0.05,
        axis: 'x',
        color: C.brickGray,
      });
    }
  }
  return rounds;
}

export function brickTank(side: BrickSide): BrickModel {
  return {
    bricks: layBlocks([...hullBlocks(side), ...turretBlocks(side)]),
    rounds: [...wheels(), ...turretRounds()],
  };
}

/** The hull of a tank shot apart: its turret gone, some deck bricks knocked off. */
export function brickWreckHull(side: BrickSide): BrickModel {
  const blocks = hullBlocks(side).map((block) =>
    block.color === side.body ? { ...block, color: C.brickDarkGray } : block,
  );
  const bricks = layBlocks(blocks).filter((_, i) => i % 5 !== 3);
  return { bricks, rounds: wheels().filter((_, i) => i !== 2) };
}

/** What flew off it: the turret's bricks and the deck's, to strew on the floor. */
export function brickWreckDebris(side: BrickSide): Brick[] {
  const hullLoose = layBlocks(hullBlocks(side)).filter((_, i) => i % 5 === 3);
  return [...layBlocks(turretBlocks(side)), ...hullLoose];
}

/**
 * A soldier built of bricks: legs, a chunky body, a round head and a domed
 * helmet, holding a bar of a rifle. Our own figure, not any toy maker's.
 */
export function brickFigure(side: BrickSide, kneeling = false): BrickModel {
  const legs = kneeling ? BRICK : BRICK * 2;
  const blocks: Block[] = [
    { x: -1, z: 0, y: 0, w: 1, d: 1, h: legs, color: side.dark },
    { x: 0, z: 0, y: 0, w: 1, d: 1, h: legs, color: side.dark },
    { x: -1, z: -1, y: legs, w: 2, d: 2, h: 1, color: side.dark },
    { x: -1, z: -1, y: legs + 1, w: 2, d: 2, h: BRICK + 2, color: side.body },
    { x: -2, z: 0, y: legs + 2, w: 1, d: 1, h: BRICK, color: side.body },
    { x: 1, z: 0, y: legs + 2, w: 1, d: 1, h: BRICK, color: side.body },
  ];
  const neck = (legs + 1 + BRICK + 2) * PLATE;
  return {
    bricks: layBlocks(blocks),
    rounds: [
      { at: [0, neck + 0.11, 0], radius: 0.11, length: 0.2, axis: 'y', color: C.brickSkin },
      { at: [0, neck + 0.2, 0], radius: 0.15, length: 0, axis: 'y', color: side.body, dome: true },
      { at: [0.28, neck - 0.12, 0.3], radius: 0.035, length: 0.7, axis: 'z', color: C.brickBlack },
    ],
  };
}

/** A wall two studs thick, `length` studs long and `courses` bricks high, along x. */
export function brickWall(length: number, courses: number, color: string): Brick[] {
  return layBlocks([{ x: -length / 2, z: -1, y: 0, w: length, d: 2, h: courses * BRICK, color }]);
}

/** A wall with a bite out of its top: what a shot leaves. */
export function brickWallBroken(
  length: number,
  courses: number,
  color: string,
): {
  standing: Brick[];
  knocked: Brick[];
} {
  const all = brickWall(length, courses, color);
  const bite = (brick: Brick): boolean =>
    brick.y >= (courses - 2) * BRICK &&
    brick.x + brick.w > -2 &&
    brick.x < 3 - (brick.y / BRICK - courses + 2) * 2;
  return { standing: all.filter((b) => !bite(b)), knocked: all.filter(bite) };
}

/** A square pillar, `side` studs across. */
export function brickPillar(side: number, courses: number, color: string): Brick[] {
  return layBlocks([
    { x: -side / 2, z: -side / 2, y: 0, w: side, d: side, h: courses * BRICK, color },
  ]);
}
