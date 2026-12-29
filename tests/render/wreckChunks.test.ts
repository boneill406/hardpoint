import { Vector3 } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import type { Soup } from '../../src/render/views/wreck/subdivide';
import {
  chunksKnockedOff,
  chunkThrow,
  cutChunks,
  hullCells,
  nextChunk,
  type ChunkRules,
} from '../../src/render/views/wreck/wreckChunks';

// Wrecks plan W7: what is still on a wreck is cut into chunks of itself, to
// come off bit by bit as it is shot.

const BONE = { floor: 0, hull: 1, turret: 2, first: 3 } as const;
const GROUP = { hull: 0, turret: 1, trackLeft: 2, gun: 10 } as const;
const WIDTH = 1.6;
const LENGTH = 2.4;

const RULES: ChunkRules = {
  width: WIDTH,
  length: LENGTH,
  hullBone: BONE.hull,
  turretBone: BONE.turret,
  partOf: (group) => {
    if (group === GROUP.gun) return 'gun10';
    if (group === GROUP.trackLeft) return 'trackLeft';
    return group === GROUP.turret ? 'turret' : 'hull';
  },
};

/** A test wreck: its deck as a grid of shared-vertex squares, plus a gun, a track, a turret and a link on the floor. */
function wreck(): { soup: Soup; bones: number[] } {
  const soup: Soup = { positions: [], normals: [], colors: [], groups: [], indices: [] };
  const bones: number[] = [];
  const vertex = (x: number, y: number, z: number, group: number, bone: number): number => {
    soup.positions.push(x, y, z);
    soup.normals.push(0, 1, 0);
    soup.colors.push(0.2, 0.2, 0.2, 1);
    soup.groups.push(group);
    bones.push(bone);
    return soup.groups.length - 1;
  };
  const [across, along] = [8, 12];
  const grid: number[][] = [];
  for (let i = 0; i <= across; i++) {
    grid.push([]);
    for (let j = 0; j <= along; j++) {
      grid[i]?.push(
        vertex(
          -WIDTH / 2 + (WIDTH * i) / across,
          1,
          -LENGTH / 2 + (LENGTH * j) / along,
          GROUP.hull,
          BONE.hull,
        ),
      );
    }
  }
  for (let i = 0; i < across; i++) {
    for (let j = 0; j < along; j++) {
      const corner = (a: number, b: number): number => grid[i + a]?.[j + b] ?? 0;
      soup.indices.push(
        corner(0, 0),
        corner(1, 0),
        corner(1, 1),
        corner(0, 0),
        corner(1, 1),
        corner(0, 1),
      );
    }
  }
  const triangle = (
    points: readonly [number, number, number][],
    group: number,
    bone: number,
  ): void => {
    for (const [x, y, z] of points) {
      soup.indices.push(vertex(x, y, z, group, bone));
    }
  };
  triangle(
    [
      [0, 1.4, 1],
      [0.1, 1.4, 2],
      [0, 1.5, 2],
    ],
    GROUP.gun,
    BONE.hull,
  );
  triangle(
    [
      [-0.8, 0.2, -1],
      [-0.8, 0.6, 0],
      [-0.8, 0.2, 1],
    ],
    GROUP.trackLeft,
    BONE.hull,
  );
  triangle(
    [
      [-0.4, 1.2, -0.4],
      [0.4, 1.2, -0.4],
      [0, 1.6, 0.4],
    ],
    GROUP.turret,
    BONE.turret,
  );
  triangle(
    [
      [2, 0, 2],
      [2.3, 0, 2],
      [2, 0, 2.3],
    ],
    GROUP.hull,
    BONE.floor,
  );
  return { soup, bones };
}

function triangleBones(soup: Soup, bones: readonly number[]): number[][] {
  const out: number[][] = [];
  for (let t = 0; t < soup.indices.length; t += 3) {
    out.push([0, 1, 2].map((k) => bones[soup.indices[t + k] ?? 0] ?? -1));
  }
  return out;
}

describe('wreck chunks (wrecks plan W7)', () => {
  it('cuts the hull into cells across its footprint, and the gun, track and turret each into one', () => {
    const { soup, bones } = wreck();
    const { chunks } = cutChunks(soup, bones, RULES, BONE.first);
    const { across, along } = hullCells(LENGTH);
    expect(across * along).toBe(6);
    const kinds = chunks.map((chunk) => chunk.kind).sort();
    expect(kinds).toEqual([
      'gun',
      'hull',
      'hull',
      'hull',
      'hull',
      'hull',
      'hull',
      'running',
      'turret',
    ]);
    expect(chunks.find((chunk) => chunk.kind === 'turret')?.onTurret).toBe(true);
    expect(chunks.map((chunk) => chunk.bone)).toEqual(chunks.map((_, i) => BONE.first + i));
  });

  it('a gun on a turret still on its ring is a chunk of its own, first to go, riding the turret', () => {
    const { soup, bones } = wreck();
    const onTurret = bones.map((bone, v) => (soup.groups[v] === GROUP.gun ? BONE.turret : bone));
    const { chunks } = cutChunks(soup, onTurret, RULES, BONE.first);
    const gun = chunks.find((chunk) => chunk.kind === 'gun');
    expect(gun?.onTurret).toBe(true);
    expect(chunks.filter((chunk) => chunk.kind === 'turret')).toHaveLength(1);
    const first = nextChunk(chunks, new Set(), new Vector3(0, 0, -1));
    expect(chunks[first ?? -1]).toBe(gun);
  });

  it('a long hull (over 2.5 u) has four rows of cells', () => {
    expect(hullCells(2.9)).toEqual({ across: 2, along: 4 });
  });

  it('every triangle stays whole on one bone, the cracks copying shared vertices; the floor is left alone', () => {
    const { soup, bones } = wreck();
    const cut = cutChunks(soup, bones, RULES, BONE.first);
    const before = triangleBones(soup, bones);
    const after = triangleBones(cut.soup, cut.bones);
    for (const corners of after) {
      expect(new Set(corners).size).toBe(1);
    }
    expect(after.at(-1)).toEqual([BONE.floor, BONE.floor, BONE.floor]);
    expect(after.slice(0, -1).every(([bone]) => (bone ?? 0) >= BONE.first)).toBe(true);
    expect(before.length).toBe(after.length);
    expect(cut.soup.groups.length).toBeGreaterThan(soup.groups.length);
  });

  it('moves nothing: each triangle is where it was', () => {
    const { soup, bones } = wreck();
    const cut = cutChunks(soup, bones, RULES, BONE.first);
    for (let i = 0; i < soup.indices.length; i++) {
      const was = soup.indices[i] ?? 0;
      const now = cut.soup.indices[i] ?? 0;
      for (let k = 0; k < 3; k++) {
        expect(cut.soup.positions[now * 3 + k]).toBe(soup.positions[was * 3 + k]);
      }
    }
  });

  it('the gun comes off first wherever it is hit, then the track, then the turret, then the hull cell nearest the hit', () => {
    const { soup, bones } = wreck();
    const { chunks } = cutChunks(soup, bones, RULES, BONE.first);
    const hit = new Vector3(0.6, 0, -1.1);
    const gone = new Set<number>();
    const order: string[] = [];
    for (let i = 0; i < 4; i++) {
      const next = nextChunk(chunks, gone, hit);
      if (next === undefined) throw new Error('none left');
      gone.add(next);
      order.push(chunks[next]?.kind ?? '');
    }
    expect(order).toEqual(['gun', 'running', 'turret', 'hull']);
    const cell = chunks[[...gone].at(-1) ?? 0];
    expect(cell?.center.x).toBeGreaterThan(0);
    expect(cell?.center.z).toBeLessThan(-0.4);
  });

  it('runs out once every chunk is gone', () => {
    const { soup, bones } = wreck();
    const { chunks } = cutChunks(soup, bones, RULES, BONE.first);
    const gone = new Set(chunks.map((_, i) => i));
    expect(nextChunk(chunks, gone, Vector3.Zero())).toBeUndefined();
  });

  it('a chunk comes off for each quarter of its health a hit takes it past', () => {
    expect(chunksKnockedOff(30, 30, 29)).toBe(0);
    expect(chunksKnockedOff(30, 30, 22)).toBe(1);
    expect(chunksKnockedOff(30, 30, 14)).toBe(2);
    expect(chunksKnockedOff(30, 23, 22)).toBe(1);
    expect(chunksKnockedOff(30, 8, 1)).toBe(1);
    expect(chunksKnockedOff(30, 7, 1)).toBe(0);
  });

  it('is thrown up and away from the hit, harder as the wreck falls apart, the same each time', () => {
    const center = new Vector3(0.5, 1, 1);
    const hit = new Vector3(0.5, 0, -1);
    const knocked = chunkThrow(center, hit, false, 7, 2);
    const apart = chunkThrow(center, hit, true, 7, 2);
    expect(knocked.velocity.z).toBeGreaterThan(0);
    expect(Math.abs(knocked.velocity.x)).toBeLessThan(1e-9);
    expect(knocked.velocity.y).toBeGreaterThan(0);
    expect(apart.velocity.y).toBeGreaterThanOrEqual(knocked.velocity.y);
    expect(chunkThrow(center, hit, false, 7, 2)).toEqual(knocked);
  });
});
