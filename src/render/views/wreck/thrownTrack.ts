import { wreckJitter } from './wreckLook';

/** One link of a thrown track, lying on the floor (model frame: right, forward, u; heading rad, 0 = +forward). */
export interface LinkPlace {
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  /** Tipped up at its ends a little (rad): a chain lying unevenly. */
  readonly tilt: number;
}

/** Where a track ran on the hull: its centerline (x), length along the hull and width (u). */
export interface TrackRun {
  readonly x: number;
  readonly length: number;
  readonly width: number;
}

export const THROWN_TRACK = {
  /** Length (u) of one link, gap included. */
  pitch: 0.17,
  /** The unrolled track is this × its run along the hull, plus `wrap` (round the sprocket and idler). */
  unrolled: 1.4,
  wrap: 0.4,
  /** How far (u) out from where it ran it lies. */
  out: 0.12,
  /** Past the hull's end it trails off, turning out up to this far (rad). */
  turn: 0.9,
} as const;

/**
 * A track thrown off (wrecks plan W3, Brendan: "the treads coming off"): it
 * broke at one end and lies unrolled on the floor, from that end along the
 * hull just outside where it ran, then trailing past the other end and
 * curling out, link after link. `side`: -1 left, 1 right. Links stop where
 * `open` says the floor is taken (a wall, a prop).
 */
export function trackLinks(
  run: TrackRun,
  side: -1 | 1,
  id: number,
  open: (x: number, z: number) => boolean,
): LinkPlace[] {
  const { pitch, unrolled, wrap, out, turn } = THROWN_TRACK;
  const end = wreckJitter(id, 50 + side) < 0 ? -1 : 1;
  const total = run.length * unrolled + wrap;
  const count = Math.floor(total / pitch);
  const start = run.length * 0.45 * end;
  // Heading along the hull, away from the end it broke at.
  const along = end > 0 ? Math.PI : 0;
  // Turning this way swings it out (`side`) whichever way it runs.
  const outward = -side * end;
  const curl = turn * (0.55 + 0.45 * ((wreckJitter(id, 52 + side) + 1) / 2));
  const trail = Math.max(0.1, total - run.length * 0.9);
  let x = run.x + side * (run.width + out);
  let z = start;
  const links: LinkPlace[] = [];
  for (let i = 0; i < count; i++) {
    const s = i * pitch;
    const past = Math.max(0, s - run.length * 0.9) / trail;
    const wiggle = 0.06 * Math.sin(s * 2.3 + id);
    const heading = along + outward * (curl * past * past + wiggle);
    const mx = x + Math.sin(heading) * (pitch / 2);
    const mz = z + Math.cos(heading) * (pitch / 2);
    if (!open(mx, mz)) {
      break;
    }
    links.push({ x: mx, z: mz, heading, tilt: 0.08 * wreckJitter(id, 60 + i) });
    x += Math.sin(heading) * pitch;
    z += Math.cos(heading) * pitch;
  }
  return links;
}

/** Road wheels left bare where the track ran, evenly along it, and how big (u). */
export function roadWheels(run: TrackRun): { readonly z: number[]; readonly diameter: number } {
  const count = Math.max(4, Math.round(run.length / 0.55));
  const first = -run.length / 2 + 0.32;
  const step = (run.length - 0.64) / (count - 1);
  return { z: Array.from({ length: count }, (_, i) => first + step * i), diameter: 0.3 };
}
