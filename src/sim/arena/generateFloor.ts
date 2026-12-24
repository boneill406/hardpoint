import type { NavGridOptions } from '../ai/NavGrid';
import type { Rng } from '../core/Rng';
import { Vec2 } from '../core/Vec2';
import type { BoxDef, ConcretePiece, GateDef } from './ArenaDef';
import type { DoorDef, FloorDef, FloorPlanDef, RoomDef } from './FloorDef';
import { entriesConnected } from './entriesConnected';
import { layOutRooms, type GridRoom, type RoomLink } from './layOutRooms';
import { coverBoxes, strewCover, type RoomCover } from './strewCover';

/** Layouts of one room tried before it is left bare. */
const COVER_TRIES = 12;
/** Gates sit this far along a wall from its middle, as a share of its length, clear of the doorway. */
const GATE_OFFSET = 0.33;

/**
 * Builds a floor of connected rooms from `rng` (room-clearing mode):
 * `layOutRooms` decides which rooms there are and which are joined, then each
 * gets walls, doorways, gates and cover. Every room is checked with the nav
 * grid enemies use, so each door and gate can always be driven to from the
 * others. The same seed always gives the same floor.
 */
export function generateFloor(rng: Rng, plan: FloorPlanDef, nav: NavGridOptions): FloorDef {
  const { rooms: placed, links } = layOutRooms(rng, plan);
  const cols = Math.max(...placed.map((room) => room.col)) + 1;
  const rows = Math.max(...placed.map((room) => room.row)) + 1;
  const { room: size, wall } = plan;
  const pitch = { x: size.width + wall.thickness, z: size.depth + wall.thickness };
  const width = cols * pitch.x - wall.thickness;
  const depth = rows * pitch.z - wall.thickness;
  const centerOf = (col: number, row: number): Vec2 =>
    new Vec2(
      -width / 2 + size.width / 2 + col * pitch.x,
      -depth / 2 + size.depth / 2 + row * pitch.z,
    );

  const doors = links.map((link, id) => doorFor(link, id, placed, centerOf, plan));
  const gates: GateDef[] = [];
  const pillars: BoxDef[] = [];
  const crates: BoxDef[] = [];
  const concrete: ConcretePiece[] = [];
  const rooms = placed.map((room, id): RoomDef => {
    const center = centerOf(room.col, room.row);
    const own = id === 0 ? [] : roomGates(rng, id, center, plan);
    const doorways = doors.filter((door) => door.rooms.includes(id)).map((door) => door.box.center);
    // The player starts in the middle of the first room, so that is kept clear like an entry.
    const starts = id === 0 ? [center] : [];
    const entries = [...doorways, ...own.map((gate) => gate.position), ...starts];
    const cover = coverFor(rng, center, entries);
    gates.push(...own);
    pillars.push(...cover.pillars);
    crates.push(...cover.crates);
    concrete.push(...cover.concrete);
    return {
      id,
      col: room.col,
      row: room.row,
      center,
      width: size.width,
      depth: size.depth,
      difficulty: room.difficulty,
      gates: own.map((gate) => gate.name),
    };
  });

  function coverFor(source: Rng, center: Vec2, entries: readonly Vec2[]): RoomCover {
    const area = { center, width: size.width, depth: size.depth };
    for (let i = 0; i < COVER_TRIES; i++) {
      const cover = strewCover(source, area, entries, plan.cover);
      if (entriesConnected(area, entries, coverBoxes(cover), nav)) {
        return cover;
      }
    }
    return { pillars: [], crates: [], concrete: [], concreteSpots: 0 };
  }

  const [start] = rooms;
  if (start === undefined) {
    throw new RangeError('A floor needs at least one room');
  }
  return {
    arena: {
      name: 'Generated floor',
      width,
      depth,
      wall,
      playerStart: { position: start.center, heading: 0 },
      gates,
      pillars,
      crates,
      concrete,
      innerWalls: [
        ...solidCells(placed, cols, rows, centerOf, plan),
        ...dividers(placed, links, cols, rows, centerOf, plan),
      ],
    },
    rooms,
    doors,
  };
}

/** The doorway between two neighbors: in the middle of the wall they share. */
function doorFor(
  { a, b }: RoomLink,
  id: number,
  placed: readonly GridRoom[],
  centerOf: (col: number, row: number) => Vec2,
  plan: FloorPlanDef,
): DoorDef {
  const first = placed[a];
  const second = placed[b];
  if (first === undefined || second === undefined) {
    throw new RangeError(`Door ${id} joins a room that doesn't exist`);
  }
  const center = centerOf(first.col, first.row).lerp(centerOf(second.col, second.row), 0.5);
  const sideways = first.row === second.row;
  const { thickness } = plan.wall;
  return {
    id,
    rooms: [a, b],
    box: {
      center,
      width: sideways ? thickness : plan.doorWidth,
      depth: sideways ? plan.doorWidth : thickness,
    },
  };
}

/** Enemy gates on a room's walls, either side of where a doorway goes. */
function roomGates(rng: Rng, room: number, center: Vec2, plan: FloorPlanDef): GateDef[] {
  const halfW = plan.room.width / 2;
  const halfD = plan.room.depth / 2;
  const spots: { readonly offset: Vec2; readonly heading: number }[] = [];
  for (const side of [-1, 1]) {
    const x = side * plan.room.width * GATE_OFFSET;
    const z = side * plan.room.depth * GATE_OFFSET;
    spots.push(
      { offset: new Vec2(x, halfD), heading: -Math.PI },
      { offset: new Vec2(x, -halfD), heading: 0 },
      { offset: new Vec2(-halfW, z), heading: Math.PI / 2 },
      { offset: new Vec2(halfW, z), heading: -Math.PI / 2 },
    );
  }
  const gates: GateDef[] = [];
  while (gates.length < plan.gatesPerRoom && spots.length > 0) {
    const [spot] = spots.splice(rng.int(0, spots.length - 1), 1);
    if (spot !== undefined) {
      gates.push({
        name: `room-${room}-${gates.length}`,
        position: center.add(spot.offset),
        heading: spot.heading,
      });
    }
  }
  return gates;
}

/** Grid places with no room are filled in solid. */
function solidCells(
  placed: readonly GridRoom[],
  cols: number,
  rows: number,
  centerOf: (col: number, row: number) => Vec2,
  plan: FloorPlanDef,
): BoxDef[] {
  const cells: BoxDef[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (!placed.some((room) => room.col === col && room.row === row)) {
        cells.push({ center: centerOf(col, row), ...plan.room });
      }
    }
  }
  return cells;
}

/** The walls between grid places: whole, or in two pieces round a doorway. */
function dividers(
  placed: readonly GridRoom[],
  links: readonly RoomLink[],
  cols: number,
  rows: number,
  centerOf: (col: number, row: number) => Vec2,
  plan: FloorPlanDef,
): BoxDef[] {
  const { thickness } = plan.wall;
  const idAt = (col: number, row: number): number =>
    placed.findIndex((room) => room.col === col && room.row === row);
  const joined = (a: number, b: number): boolean =>
    links.some((link) => (link.a === a && link.b === b) || (link.a === b && link.b === a));
  const walls: BoxDef[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      for (const [dc, dr] of [
        [1, 0],
        [0, 1],
      ] as const) {
        if (col + dc >= cols || row + dr >= rows) {
          continue;
        }
        const center = centerOf(col, row).lerp(centerOf(col + dc, row + dr), 0.5);
        const sideways = dc === 1;
        // Long enough to meet the wall across it, so corners have no gaps.
        const length = (sideways ? plan.room.depth : plan.room.width) + 2 * thickness;
        const here = idAt(col, row);
        const there = idAt(col + dc, row + dr);
        const open = here >= 0 && there >= 0 && joined(here, there);
        for (const span of open ? splitByDoor(length, plan.doorWidth) : [{ at: 0, length }]) {
          walls.push({
            center: center.add(sideways ? new Vec2(0, span.at) : new Vec2(span.at, 0)),
            width: sideways ? thickness : span.length,
            depth: sideways ? span.length : thickness,
          });
        }
      }
    }
  }
  return walls;
}

/** The two stretches of wall either side of a doorway in its middle: their middles and lengths along it. */
function splitByDoor(length: number, door: number): { at: number; length: number }[] {
  const piece = (length - door) / 2;
  const at = (door + piece) / 2;
  return [
    { at: -at, length: piece },
    { at, length: piece },
  ];
}
