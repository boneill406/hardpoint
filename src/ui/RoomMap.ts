import type { FloorDef } from '../sim/arena/FloorDef';
import type { RoomStatus } from '../sim/modes/RoomClearMode';
import { roomMapState, type MapRoom, type RoomMapState } from './roomHud';

/** Size (px) of a room on the map, and the space between rooms (where doors are drawn). */
const CELL = { width: 34, height: 27, gap: 7 };
const DOOR = 10;

const FILL: Readonly<Record<MapRoom['state'], string>> = {
  cleared: '#4f7d3c',
  fighting: '#c4512d',
  next: '#85877a',
  unknown: 'none',
};

/**
 * The room-clearing mode's map, top left: rooms cleared (green), the one you
 * are fighting in (red), ones you can go to (gray), the doors between them,
 * and a ring on the room you are in. Redrawn only when something changes.
 */
export class RoomMap {
  private readonly root: HTMLDivElement;
  private shown = '';

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'room-map';
    Object.assign(this.root.style, {
      position: 'fixed',
      top: '30px', // under the fps line; the weapon picker has the right side
      left: '10px',
      padding: '8px',
      background: 'rgba(14, 16, 15, 0.55)',
      borderRadius: '4px',
      pointerEvents: 'none',
    });
    parent.append(this.root);
  }

  update(floor: FloorDef, status: RoomStatus): void {
    const svg = drawMap(roomMapState(floor, status));
    if (svg !== this.shown) {
      this.shown = svg;
      this.root.innerHTML = svg;
    }
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  dispose(): void {
    this.root.remove();
  }
}

function drawMap({ cols, rows, rooms, doors }: RoomMapState): string {
  const pitch = { x: CELL.width + CELL.gap, y: CELL.height + CELL.gap };
  const left = (col: number): number => col * pitch.x + 2;
  // Up-screen (+z) is up on the map: row 0 is at the bottom.
  const top = (row: number): number => (rows - 1 - row) * pitch.y + 2;
  const size = { x: cols * pitch.x - CELL.gap + 4, y: rows * pitch.y - CELL.gap + 4 };
  const cells = rooms
    .filter((room) => room.state !== 'unknown')
    .map((room) => {
      const ring = room.here ? ' stroke="#f2e6b8" stroke-width="2"' : '';
      return `<rect x="${left(room.col)}" y="${top(room.row)}" width="${CELL.width}" height="${CELL.height}" rx="2" fill="${FILL[room.state]}"${ring}/>`;
    });
  const gaps = doors.map(({ from, to, open }) => {
    const x = (left(from.col) + left(to.col) + CELL.width) / 2;
    const y = (top(from.row) + top(to.row) + CELL.height) / 2;
    const [width, height] = from.row === to.row ? [CELL.gap, DOOR] : [DOOR, CELL.gap];
    const fill = open ? '#b9b9a4' : '#8a3a24';
    return `<rect x="${x - width / 2}" y="${y - height / 2}" width="${width}" height="${height}" fill="${fill}"/>`;
  });
  return `<svg width="${size.x}" height="${size.y}" viewBox="0 0 ${size.x} ${size.y}">${gaps.join('')}${cells.join('')}</svg>`;
}
