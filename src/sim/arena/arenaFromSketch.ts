import type { ArenaDef, GateDef } from './ArenaDef';
import { Vec2 } from '../core/Vec2';

/** A rectangle as the sketcher writes it: left, right, bottom, top, in whole units. */
export interface SketchRect {
  readonly l: number;
  readonly r: number;
  readonly b: number;
  readonly t: number;
}

/** Which way a gate or door faces, into the room. */
export type SketchFacing = '+x' | '-x' | '+z' | '-z';

export interface SketchMarker {
  readonly x: number;
  readonly z: number;
  readonly faces: SketchFacing;
}

/**
 * The room sketcher's layout ("Hardpoint room v2"), as its Copy button writes
 * it. Its origin is the middle of the room it started from, not of the outline,
 * so a room grown to one side is off center until `arenaFromSketch` moves it.
 */
export interface RoomSketch {
  readonly name: string;
  /** The floor is every floor rectangle, less every cut one. */
  readonly floor: readonly SketchRect[];
  readonly cut: readonly SketchRect[];
  readonly gates: readonly SketchMarker[];
  readonly doors: readonly SketchMarker[];
  readonly start: { readonly x: number; readonly z: number };
  readonly pillars: readonly {
    readonly x: number;
    readonly z: number;
    readonly width: number;
    readonly depth: number;
  }[];
  readonly crates: readonly { readonly x: number; readonly z: number }[];
}

/** A sketched room as the game uses it: the arena, and its doors for the campaign. */
export interface SketchedRoom {
  readonly arena: ArenaDef;
  /** Where the doors to other rooms are, facing in, as gates are. */
  readonly doors: readonly GateDef[];
}

/** The sketcher's crates are the game's 1.5 u (`CRATE` in `defs/arenas`). */
const CRATE = 1.5;
/** As every arena's (`defs/arenas`). */
const WALL = { thickness: 1, height: 2 } as const;

const HEADINGS: Readonly<Record<SketchFacing, number>> = {
  '+z': 0,
  '+x': Math.PI / 2,
  '-z': Math.PI,
  '-x': -Math.PI / 2,
};

/**
 * Reads the text the sketcher's Copy button gives (the JSON line after its
 * "Hardpoint room v2" header), or the JSON alone. Throws if there is none.
 */
export function readSketch(text: string): RoomSketch {
  const line = text.split('\n').find((l) => l.trim().startsWith('{'));
  if (line === undefined) throw new Error('No room layout found in the sketch text');
  return JSON.parse(line) as RoomSketch;
}

/**
 * Turns a sketched room into an arena. Arenas are rectangles inside four walls
 * (`ArenaDef`), so an L, T or plus shape becomes its bounding rectangle with
 * the floor it doesn't have filled by inner walls; the outline's middle becomes
 * the origin. The sketcher's warnings (narrow gaps, cover by a gate) stay
 * warnings: the layout is taken as drawn.
 */
export function arenaFromSketch(sketch: RoomSketch): SketchedRoom {
  if (sketch.floor.length === 0) throw new Error(`Sketch "${sketch.name}" has no floor`);
  const box = bounds(sketch.floor);
  const cx = (box.l + box.r) / 2;
  const cz = (box.b + box.t) / 2;
  const at = (x: number, z: number): Vec2 => new Vec2(x - cx, z - cz);
  const marker = (m: SketchMarker, name: string): GateDef => ({
    name,
    position: at(m.x, m.z),
    heading: HEADINGS[m.faces],
  });
  const arena: ArenaDef = {
    name: sketch.name,
    width: box.r - box.l,
    depth: box.t - box.b,
    wall: WALL,
    playerStart: { position: at(sketch.start.x, sketch.start.z), heading: 0 },
    gates: sketch.gates.map((g, i) => marker(g, `gate ${i + 1}`)),
    pillars: sketch.pillars.map((p) => ({ center: at(p.x, p.z), width: p.width, depth: p.depth })),
    crates: sketch.crates.map((c) => ({ center: at(c.x, c.z), width: CRATE, depth: CRATE })),
    innerWalls: solidAreas(sketch, box).map((s) => ({
      center: at((s.l + s.r) / 2, (s.b + s.t) / 2),
      width: s.r - s.l,
      depth: s.t - s.b,
    })),
  };
  return { arena, doors: sketch.doors.map((d, i) => marker(d, `door ${i + 1}`)) };
}

function bounds(rects: readonly SketchRect[]): SketchRect {
  return {
    l: Math.min(...rects.map((f) => f.l)),
    r: Math.max(...rects.map((f) => f.r)),
    b: Math.min(...rects.map((f) => f.b)),
    t: Math.max(...rects.map((f) => f.t)),
  };
}

/**
 * The parts of the bounding rectangle that aren't floor, as few rectangles as
 * a simple sweep finds: each row's runs of solid 1 u cells, and a run carried
 * up while the row above has the same run.
 */
function solidAreas(sketch: RoomSketch, box: SketchRect): SketchRect[] {
  const cols = box.r - box.l;
  const rows = box.t - box.b;
  const floor = new Uint8Array(cols * rows);
  const fill = (f: SketchRect, value: number): void => {
    for (let k = Math.max(0, f.b - box.b); k < Math.min(rows, f.t - box.b); k++) {
      for (let c = Math.max(0, f.l - box.l); c < Math.min(cols, f.r - box.l); c++) {
        floor[c + k * cols] = value;
      }
    }
  };
  for (const f of sketch.floor) fill(f, 1);
  for (const f of sketch.cut) fill(f, 0);

  const done: SketchRect[] = [];
  let open: SketchRect[] = [];
  for (let k = 0; k < rows; k++) {
    const runs = solidRuns(floor, cols, k).map((run) => ({
      l: box.l + run.from,
      r: box.l + run.to,
    }));
    const next: SketchRect[] = [];
    for (const run of runs) {
      const below = open.find((o) => o.l === run.l && o.r === run.r);
      next.push(
        below ? { ...below, t: box.b + k + 1 } : { ...run, b: box.b + k, t: box.b + k + 1 },
      );
    }
    done.push(...open.filter((o) => !next.some((n) => n.l === o.l && n.r === o.r && n.b === o.b)));
    open = next;
  }
  return [...done, ...open];
}

function solidRuns(floor: Uint8Array, cols: number, row: number): { from: number; to: number }[] {
  const runs: { from: number; to: number }[] = [];
  let c = 0;
  while (c < cols) {
    if (floor[c + row * cols] === 1) {
      c++;
      continue;
    }
    const from = c;
    while (c < cols && floor[c + row * cols] !== 1) c++;
    runs.push({ from, to: c });
  }
  return runs;
}
