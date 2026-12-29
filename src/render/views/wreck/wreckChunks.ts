import type { Matrix } from '@babylonjs/core';
import { Quaternion, Vector3 } from '@babylonjs/core';
import { at, type Soup } from './subdivide';
import { partFrame } from './looseParts';
import { wreckJitter } from './wreckLook';

/**
 * What a chunk of a wreck is (wrecks plan W7), which sets when it comes off:
 * guns first, then wheels and tracks, then the turret, the hull's cells last.
 */
export type ChunkKind = 'gun' | 'running' | 'turret' | 'hull';

const PRIORITY: Readonly<Record<ChunkKind, number>> = { gun: 0, running: 1, turret: 2, hull: 3 };

/**
 * One chunk of a wreck still on it (W7): its own bone, its box (as
 * `partFrame`: in the mesh's frame as baked), and whether it rides the turret.
 */
export interface WreckChunk {
  readonly bone: number;
  readonly kind: ChunkKind;
  readonly onTurret: boolean;
  readonly unplace: Matrix;
  readonly half: Vector3;
  readonly baked: Matrix;
  /** Its box's middle as baked (mesh frame). */
  readonly center: Vector3;
}

/** How a soup's vertices tell what they are: by `WRECK_GROUP` and bone. */
export interface ChunkRules {
  /** The hull's footprint (u): its cells are cut across it. */
  readonly width: number;
  readonly length: number;
  /** Bones a chunk may be cut from (the hull's and the turret's): the rest (floor, thrown parts) is left alone. */
  readonly hullBone: number;
  readonly turretBone: number;
  /** A vertex's group → what it is part of: a gun, a wheel or track (with its side), the turret, or the hull. */
  readonly partOf: (group: number, x: number) => string;
}

/** The hull's cells: 2 across, 3 along, 4 along a long hull (over 2.5 u). */
export function hullCells(length: number): { readonly across: number; readonly along: number } {
  return { across: 2, along: length > 2.5 ? 4 : 3 };
}

/**
 * Cuts what is still on a wreck into chunks of whole triangles (W7): each gun,
 * each wheel or track, the turret, and the hull in a grid of cells across its
 * footprint, so it cracks along the cells. A vertex shared across a crack is
 * copied, one for each side. Every chunk's vertices go on a bone of their own,
 * from `firstBone`; `bones` (one per vertex) is changed to match.
 */
export function cutChunks(
  soup: Soup,
  bones: readonly number[],
  rules: ChunkRules,
  firstBone: number,
): { soup: Soup; bones: number[]; chunks: WreckChunk[] } {
  const keys = new Map<string, number>();
  const kinds: { kind: ChunkKind; onTurret: boolean }[] = [];
  const indices = [...soup.indices];
  const out: Soup = {
    positions: [...soup.positions],
    normals: [...soup.normals],
    colors: [...soup.colors],
    groups: [...soup.groups],
    indices,
  };
  const outBones = [...bones];
  /** Which chunk (or -1: none) each vertex's first triangle put it in, and its copies for other chunks. */
  const owner = new Map<number, number>();
  const copies = new Map<string, number>();
  for (let t = 0; t < indices.length; t += 3) {
    const corners = [indices[t] ?? 0, indices[t + 1] ?? 0, indices[t + 2] ?? 0];
    const key = keyOf(soup, bones, rules, corners);
    if (key === undefined) {
      continue;
    }
    let chunk = keys.get(key.name);
    if (chunk === undefined) {
      chunk = kinds.length;
      keys.set(key.name, chunk);
      kinds.push({ kind: key.kind, onTurret: key.onTurret });
    }
    for (let k = 0; k < 3; k++) {
      const v = corners[k] ?? 0;
      const had = owner.get(v);
      if (had === undefined || had === chunk) {
        owner.set(v, chunk);
        continue;
      }
      indices[t + k] = copyFor(out, outBones, v, chunk, copies);
    }
  }
  const members: number[][] = kinds.map(() => []);
  owner.forEach((chunk, v) => members[chunk]?.push(v));
  copies.forEach((copy, name) => members[Number(name.split(':')[1])]?.push(copy));
  const chunks = kinds.map(({ kind, onTurret }, index): WreckChunk => {
    const list = members[index] ?? [];
    const bone = firstBone + index;
    for (const v of list) {
      outBones[v] = bone;
    }
    const frame = partFrame(out.positions, list, Quaternion.Identity());
    return { bone, kind, onTurret, ...frame, center: frame.baked.getTranslation() };
  });
  return { soup: out, bones: outBones, chunks };
}

/** What chunk a triangle belongs to, if it is still on the wreck. */
function keyOf(
  soup: Soup,
  bones: readonly number[],
  rules: ChunkRules,
  corners: readonly number[],
): { name: string; kind: ChunkKind; onTurret: boolean } | undefined {
  const first = corners[0] ?? 0;
  const bone = bones[first];
  if (
    corners.some((v) => bones[v] !== bone) ||
    (bone !== rules.hullBone && bone !== rules.turretBone)
  ) {
    return undefined;
  }
  const [x, z] = centroid(soup, corners);
  const part = rules.partOf(soup.groups[first] ?? 0, x);
  if (bone === rules.turretBone) {
    // Its guns come off by themselves, before it does.
    return part.startsWith('gun')
      ? { name: part, kind: 'gun', onTurret: true }
      : { name: 'turret', kind: 'turret', onTurret: true };
  }
  if (part !== 'hull') {
    const kind: ChunkKind = part.startsWith('gun')
      ? 'gun'
      : part === 'turret'
        ? 'turret'
        : 'running';
    return { name: part, kind, onTurret: false };
  }
  const { across, along } = hullCells(rules.length);
  const col = cell(x / rules.width, across);
  const row = cell(z / rules.length, along);
  return { name: `hull:${col},${row}`, kind: 'hull', onTurret: false };
}

/** Which of `count` equal cells across 0..1 (from −0.5..0.5) a point falls in, kept inside. */
function cell(fraction: number, count: number): number {
  return Math.min(count - 1, Math.max(0, Math.floor((fraction + 0.5) * count)));
}

function centroid(soup: Soup, corners: readonly number[]): [number, number] {
  let x = 0;
  let z = 0;
  for (const v of corners) {
    x += at(soup.positions, v * 3) / 3;
    z += at(soup.positions, v * 3 + 2) / 3;
  }
  return [x, z];
}

/** A copy of vertex `v` for `chunk` (one per chunk, shared by its triangles), appended to `soup`. */
function copyFor(
  soup: Soup,
  bones: number[],
  v: number,
  chunk: number,
  copies: Map<string, number>,
): number {
  const name = `${v}:${chunk}`;
  const known = copies.get(name);
  if (known !== undefined) {
    return known;
  }
  const copy = soup.groups.length;
  for (let k = 0; k < 3; k++) {
    soup.positions.push(at(soup.positions, v * 3 + k));
    soup.normals.push(at(soup.normals, v * 3 + k));
  }
  for (let k = 0; k < 4; k++) {
    soup.colors.push(at(soup.colors, v * 4 + k));
  }
  soup.groups.push(soup.groups[v] ?? 0);
  bones.push(bones[v] ?? 0);
  copies.set(name, copy);
  return copy;
}

/**
 * The chunk to come off next (W7): of those still on, the first kind to go
 * (guns, then wheels and tracks, the turret, the hull), nearest the hit
 * (mesh frame, x and z).
 */
export function nextChunk(
  chunks: readonly WreckChunk[],
  gone: ReadonlySet<number>,
  hit: Vector3,
): number | undefined {
  let best: { index: number; priority: number; distance: number } | undefined;
  chunks.forEach((chunk, index) => {
    if (gone.has(index)) {
      return;
    }
    const priority = PRIORITY[chunk.kind];
    const distance = Math.hypot(chunk.center.x - hit.x, chunk.center.z - hit.z);
    const better =
      best === undefined ||
      priority < best.priority ||
      (priority === best.priority && distance < best.distance);
    if (better) {
      best = { index, priority, distance };
    }
  });
  return best?.index;
}

/**
 * How many chunks a hit knocks off (W7): one for each quarter of its health
 * it took the wreck past. The last (at 0) is when the rest falls apart.
 */
export function chunksKnockedOff(max: number, before: number, after: number): number {
  return Math.max(0, stage(max, after) - stage(max, before));
}

/** 0 at full health, then 1, 2, 3 as each quarter goes; 3 until it is destroyed. */
function stage(max: number, health: number): number {
  if (max <= 0) {
    return 3;
  }
  return Math.min(3, Math.max(0, Math.floor(4 * (1 - health / max))));
}

/** How hard a chunk is thrown (W7): knocked off by a hit, or flung as the wreck falls apart. */
export const CHUNK_THROW = {
  knocked: { out: [1, 2], up: [1.5, 3], spin: 4 },
  apart: { out: [1.5, 3.5], up: [2, 4.5], spin: 6 },
} as const;

/**
 * A chunk's throw in the mesh's frame (W7): away from the hit (or, right
 * under it, out from the wreck's middle), up, and spinning, by its own
 * jitter (`id`: the wreck's vehicle, `index`: the chunk).
 */
export function chunkThrow(
  center: Vector3,
  hit: Vector3,
  apart: boolean,
  id: number,
  index: number,
): { velocity: Vector3; spin: Vector3 } {
  const throwDef = apart ? CHUNK_THROW.apart : CHUNK_THROW.knocked;
  let way = new Vector3(center.x - hit.x, 0, center.z - hit.z);
  if (way.length() < 0.1) {
    way = new Vector3(center.x, 0, center.z);
  }
  if (way.length() < 0.1) {
    way = new Vector3(wreckJitter(id, 80 + index), 0, wreckJitter(id, 81 + index));
  }
  way.normalize();
  const seed = 100 + index * 5;
  const out = spread(throwDef.out, wreckJitter(id, seed));
  const up = spread(throwDef.up, wreckJitter(id, seed + 1));
  const spin = new Vector3(
    wreckJitter(id, seed + 2),
    wreckJitter(id, seed + 3),
    wreckJitter(id, seed + 4),
  ).scale(throwDef.spin);
  return { velocity: new Vector3(way.x * out, up, way.z * out), spin };
}

/** A value in `[low, high]` from a jitter in −1..1. */
function spread([low, high]: readonly [number, number], jitter: number): number {
  return low + ((jitter + 1) / 2) * (high - low);
}
