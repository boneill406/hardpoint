import type { ArenaDef, BoxDef } from '../sim/arena/ArenaDef';

/** A rectangle on the picture, in px from its top-left. */
export interface PreviewRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** What the map browser draws of a map, in px: its walls, cover, gates and your start (menus plan step 5). */
export interface PreviewShapes {
  readonly width: number;
  readonly height: number;
  readonly pillars: readonly PreviewRect[];
  readonly crates: readonly PreviewRect[];
  readonly gates: readonly { readonly x: number; readonly y: number }[];
  readonly start: { readonly x: number; readonly y: number };
}

/** The colors: the game's floor, stone and wood, gates in their warning yellow, you in green. */
const COLORS = {
  floor: '#3a3b33',
  wall: '#77786f',
  pillar: '#9b9c93',
  crate: '#8a6236',
  gate: '#f2c94c',
  start: '#9fef7a',
} as const;

/**
 * A map seen from above at `scale` px per u, +z up the picture (as the camera
 * sees it, `architecture.md` §9), walls around the floor. Pure.
 */
export function previewShapes(arena: ArenaDef, scale: number): PreviewShapes {
  const wall = arena.wall.thickness;
  const toX = (x: number): number => (x + arena.width / 2 + wall) * scale;
  const toY = (z: number): number => (arena.depth / 2 - z + wall) * scale;
  const rect = (box: BoxDef): PreviewRect => ({
    x: toX(box.center.x - box.width / 2),
    y: toY(box.center.z + box.depth / 2),
    width: box.width * scale,
    height: box.depth * scale,
  });
  const at = (p: { x: number; z: number }): { x: number; y: number } => ({
    x: toX(p.x),
    y: toY(p.z),
  });
  return {
    width: (arena.width + 2 * wall) * scale,
    height: (arena.depth + 2 * wall) * scale,
    pillars: [...arena.pillars, ...(arena.innerWalls ?? [])].map(rect),
    crates: arena.crates.map(rect),
    gates: arena.gates.map((gate) => at(gate.position)),
    start: at(arena.playerStart.position),
  };
}

/** The map as a picture (a PNG data URL) `width` px wide, for a card. */
export function mapPreview(arena: ArenaDef, width: number): string {
  const scale = width / (arena.width + 2 * arena.wall.thickness);
  const shapes = previewShapes(arena, scale);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(shapes.width);
  canvas.height = Math.round(shapes.height);
  const g = canvas.getContext('2d');
  if (g === null) {
    return '';
  }
  g.fillStyle = COLORS.wall;
  g.fillRect(0, 0, canvas.width, canvas.height);
  const wall = arena.wall.thickness * scale;
  g.fillStyle = COLORS.floor;
  g.fillRect(wall, wall, canvas.width - 2 * wall, canvas.height - 2 * wall);
  const fill = (rects: readonly PreviewRect[], color: string): void => {
    g.fillStyle = color;
    for (const r of rects) {
      g.fillRect(r.x, r.y, r.width, r.height);
    }
  };
  fill(shapes.pillars, COLORS.pillar);
  fill(shapes.crates, COLORS.crate);
  g.fillStyle = COLORS.gate;
  const gate = Math.max(3, 1.6 * scale);
  for (const p of shapes.gates) {
    g.fillRect(p.x - gate / 2, p.y - gate / 2, gate, gate);
  }
  g.fillStyle = COLORS.start;
  g.beginPath();
  g.arc(shapes.start.x, shapes.start.y, Math.max(3, 1.2 * scale), 0, Math.PI * 2);
  g.fill();
  return canvas.toDataURL();
}
