import {
  Color3,
  Color4,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  StandardMaterial,
} from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import type { BoxDef } from '../../sim/arena/ArenaDef';

/**
 * Spike (toy mode): the bedroom floor. The arena is a rug on floorboards, its
 * walls rows of hardback books laid flat, its pillars stacks of books and its
 * crates wooden letter blocks, each exactly the footprint the sim gives it.
 */

/** A seeded number in 0 … 1, so a room draws the same every time. */
export function noise(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Hardback covers: the colors of a child's shelf. */
export const COVERS = [
  '#a8322b',
  '#2f5f9e',
  '#3c7a3a',
  '#e6b52a',
  '#6b3f8c',
  '#c96a2b',
  '#1f4e5a',
  '#8c2f55',
] as const;
const PAGES = '#efe8d6';
/** A book's thickness (u), before a stack is fitted to its height. */
const BOOK = { thin: 0.42, thick: 0.62 };

/**
 * How a stack `height` u high is split into books, bottom first: thicknesses
 * between `BOOK.thin` and `BOOK.thick` from `seed`, scaled to add up exactly.
 */
export function bookThicknesses(height: number, seed: number): number[] {
  const books: number[] = [];
  let total = 0;
  for (let i = 0; total < height - BOOK.thin / 2; i++) {
    const thick = BOOK.thin + noise(seed + i * 13) * (BOOK.thick - BOOK.thin);
    books.push(thick);
    total += thick;
  }
  return books.map((thick) => (thick * height) / total);
}

function color4(hex: string, shade = 1): Color4 {
  const c = Color3.FromHexString(hex).scale(shade);
  return new Color4(c.r, c.g, c.b, 1);
}

/** A hardback's board (u): its covers and spine, a little proud of the pages. */
const BOARD = 0.07;

/**
 * One book lying flat, `width` × `depth` u, `thick` high, centered: two
 * covers, a spine down one side (`spineSide` 0–3: +x, −x, +z, −z) and the
 * pages set in between them, so from any side you see its colored edges.
 */
function book(
  scene: Scene,
  name: string,
  size: { width: number; depth: number; thick: number },
  cover: string,
  spineSide: number,
): Mesh[] {
  const { width, depth, thick } = size;
  const board = Math.min(BOARD, thick / 4);
  const colored = (part: string, w: number, h: number, d: number, shade: number): Mesh =>
    MeshBuilder.CreateBox(
      `${name}-${part}`,
      {
        width: w,
        height: h,
        depth: d,
        faceColors: Array.from({ length: 6 }, () => color4(cover, shade)),
      },
      scene,
    );
  const top = colored('top', width, board, depth, 1);
  top.position.y = thick / 2 - board / 2;
  const bottom = colored('bottom', width, board, depth, 0.75);
  bottom.position.y = -thick / 2 + board / 2;
  const side = spineSide % 4;
  const alongX = side < 2;
  const sign = side % 2 === 0 ? 1 : -1;
  const spine = alongX
    ? colored('spine', board, thick, depth, 0.85)
    : colored('spine', width, thick, board, 0.85);
  if (alongX) {
    spine.position.x = sign * (width / 2 - board / 2);
  } else {
    spine.position.z = sign * (depth / 2 - board / 2);
  }
  const inset = 0.06;
  const pages = MeshBuilder.CreateBox(
    `${name}-pages`,
    {
      width: alongX ? width - board - inset : width - 2 * inset,
      height: thick - 2 * board,
      depth: alongX ? depth - 2 * inset : depth - board - inset,
      faceColors: Array.from({ length: 6 }, () => color4(PAGES)),
    },
    scene,
  );
  if (alongX) {
    pages.position.x = (-sign * (inset - board)) / 2;
  } else {
    pages.position.z = (-sign * (inset - board)) / 2;
  }
  return [top, bottom, spine, pages];
}

let shared: StandardMaterial | undefined;
/** Books are colored by vertex: one matte material for them all. */
function bookMaterial(scene: Scene): StandardMaterial {
  if (shared === undefined || shared.getScene() !== scene) {
    shared = new StandardMaterial('toy-books', scene);
    shared.diffuseColor = Color3.White();
    shared.specularColor = new Color3(0.06, 0.06, 0.06);
  }
  return shared;
}

/**
 * A stack of books filling a `width` × `depth` footprint `height` u high,
 * each a little smaller and turned off the one below; its origin at the
 * middle of its height (as a prop's box). One mesh.
 */
export function bookStack(
  scene: Scene,
  name: string,
  footprint: { width: number; depth: number },
  height: number,
  seed: number,
): Mesh {
  const parts: Mesh[] = [];
  let y = -height / 2;
  bookThicknesses(height, seed).forEach((thick, i) => {
    const inset = 0.9 + noise(seed + i * 7) * 0.1;
    const pieces = book(
      scene,
      `${name}-${i}`,
      { width: footprint.width * inset, depth: footprint.depth * inset, thick },
      COVERS[Math.floor(noise(seed + i * 3) * COVERS.length)] ?? COVERS[0],
      Math.floor(noise(seed + i * 17) * 4),
    );
    const middle = y + thick / 2;
    const turn = (noise(seed + i * 5) - 0.5) * 0.12;
    for (const piece of pieces) {
      // Turn each piece about the book's middle, then lift it there.
      const { x, z } = piece.position;
      piece.position.x = x * Math.cos(turn) + z * Math.sin(turn);
      piece.position.z = -x * Math.sin(turn) + z * Math.cos(turn);
      piece.position.y += middle;
      piece.rotation.y = turn;
      parts.push(piece);
    }
    y += thick;
  });
  return merged(scene, name, parts);
}

/** A wall as rows of book stacks along it, each 2.2–3.2 u long, filling `wall` `height` u high. */
export function bookWall(
  scene: Scene,
  name: string,
  wall: BoxDef,
  height: number,
  seed: number,
): Mesh {
  const alongX = wall.width >= wall.depth;
  const length = alongX ? wall.width : wall.depth;
  const across = alongX ? wall.depth : wall.width;
  const parts: Mesh[] = [];
  let start = -length / 2;
  for (let i = 0; start < length / 2 - 0.01; i++) {
    const want = 2.2 + noise(seed + i * 11) * 1;
    const piece = Math.min(want, length / 2 - start);
    const stack = bookStack(
      scene,
      `${name}-${i}`,
      alongX ? { width: piece, depth: across * 1.2 } : { width: across * 1.2, depth: piece },
      height,
      seed + i * 31,
    );
    const middle = start + piece / 2;
    stack.position.set(alongX ? middle : 0, 0, alongX ? 0 : middle);
    parts.push(stack);
    start += piece;
  }
  const mesh = merged(scene, name, parts);
  mesh.position.set(wall.center.x, height / 2, wall.center.z);
  return mesh;
}

function merged(scene: Scene, name: string, parts: Mesh[]): Mesh {
  const mesh = Mesh.MergeMeshes(parts, true, true) ?? MeshBuilder.CreateBox(name, {}, scene);
  mesh.name = name;
  mesh.material = bookMaterial(scene);
  return mesh;
}

/** Painted letter-block colors. */
const PAINTS = ['#c0392b', '#2e6fb5', '#3d8b3d', '#d9a521', '#8e44ad', '#d35400'] as const;
const LETTERS = 'ABCDEFGHKMPRSTWXZ';
const blockLooks = new Map<string, StandardMaterial>();

/** A wooden letter block's paint: a colored face with a cream letter on a natural wood edge. */
function blockMaterial(scene: Scene, letter: string, paint: string): StandardMaterial {
  const key = `${letter}-${paint}`;
  const known = blockLooks.get(key);
  if (known !== undefined && known.getScene() === scene) {
    return known;
  }
  const texture = new DynamicTexture(`toy-block-${key}`, { width: 256, height: 256 }, scene);
  const draw = texture.getContext() as CanvasRenderingContext2D;
  draw.fillStyle = '#e1c99a';
  draw.fillRect(0, 0, 256, 256);
  draw.fillStyle = paint;
  draw.fillRect(16, 16, 224, 224);
  draw.fillStyle = '#f6efe0';
  draw.font = 'bold 168px Georgia, serif';
  draw.textAlign = 'center';
  draw.textBaseline = 'middle';
  draw.fillText(letter, 128, 140);
  texture.update();
  const look = new StandardMaterial(`toy-block-${key}`, scene);
  look.diffuseTexture = texture;
  look.specularColor = new Color3(0.08, 0.08, 0.08);
  blockLooks.set(key, look);
  return look;
}

/** A crate as a wooden letter block: its footprint, `height` high, origin at its middle. */
export function letterBlock(
  scene: Scene,
  name: string,
  footprint: { width: number; depth: number },
  height: number,
  seed: number,
): Mesh {
  const letter = LETTERS[Math.floor(noise(seed) * LETTERS.length)] ?? 'A';
  const paint = PAINTS[Math.floor(noise(seed + 1) * PAINTS.length)] ?? PAINTS[0];
  const block = MeshBuilder.CreateBox(
    name,
    { width: footprint.width, depth: footprint.depth, height },
    scene,
  );
  block.material = blockMaterial(scene, letter, paint);
  return block;
}

type Paint = (draw: CanvasRenderingContext2D, px: number) => void;

/** A patterned rug: a red field, a gold border and blue diamonds. */
const rug: Paint = (draw, px) => {
  draw.fillStyle = '#8c2f2b';
  draw.fillRect(0, 0, px, px);
  draw.strokeStyle = '#e0c07a';
  draw.lineWidth = px / 60;
  draw.strokeRect(px * 0.04, px * 0.04, px * 0.92, px * 0.92);
  draw.strokeRect(px * 0.07, px * 0.07, px * 0.86, px * 0.86);
  draw.fillStyle = '#2f4f7a';
  const step = px / 9;
  for (let x = step * 1.5; x < px - step; x += step) {
    for (let y = step * 1.5; y < px - step; y += step) {
      const r = step * 0.28;
      draw.beginPath();
      draw.moveTo(x, y - r);
      draw.lineTo(x + r, y);
      draw.lineTo(x, y + r);
      draw.lineTo(x - r, y);
      draw.fill();
    }
  }
  // A woven look: faint threads.
  for (let i = 0; i < px; i += 4) {
    draw.fillStyle = `rgba(0, 0, 0, ${String(0.03 + noise(i) * 0.04)})`;
    draw.fillRect(0, i, px, 1);
  }
};

/** Floorboards: long planks in a few shades, dark seams. */
const boards: Paint = (draw, px) => {
  const plank = px / 8;
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 4; j++) {
      const shade = 150 + Math.round(noise(i * 7 + j) * 40);
      draw.fillStyle = `rgb(${String(shade)}, ${String(Math.round(shade * 0.72))}, ${String(Math.round(shade * 0.45))})`;
      const start = (j - noise(i)) * px * 0.45;
      draw.fillRect(i * plank, start, plank, px * 0.45);
      draw.fillStyle = 'rgba(40, 24, 10, 0.6)';
      draw.fillRect(i * plank, start, plank, 2);
    }
    draw.fillStyle = 'rgba(40, 24, 10, 0.7)';
    draw.fillRect(i * plank, 0, 2, px);
  }
};

function painted(scene: Scene, name: string, paint: Paint, tiles: number): StandardMaterial {
  const px = 1024;
  const texture = new DynamicTexture(name, { width: px, height: px }, scene, true);
  paint(texture.getContext() as CanvasRenderingContext2D, px);
  texture.update();
  texture.uScale = tiles;
  texture.vScale = tiles;
  const look = new StandardMaterial(name, scene);
  look.diffuseTexture = texture;
  look.specularColor = Color3.Black();
  return look;
}

/** The rug the fight is on: one across the whole arena floor. */
export function rugMaterial(scene: Scene): StandardMaterial {
  return painted(scene, 'toy-rug', rug, 1);
}

/** The floorboards round it, a plank about 1.6 u wide. */
export function boardsMaterial(scene: Scene, size: number): StandardMaterial {
  return painted(scene, 'toy-boards', boards, size / 13);
}
