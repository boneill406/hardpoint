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
  /** How long (s) a tank rolls on after its track breaks, at the speed it was going; at most `rollMost` u. */
  rollOn: 0.6,
  rollMost: 3,
  /** Under this (u) it counts as killed in place: the track slumps off by its wheels. */
  still: 0.3,
  /** How far (u) out from where it ran it lies: rolled off it, or slumped off its wheels. */
  out: 0.12,
  slumped: 0.03,
  /** Rolled off it, the track's end curls out this far (rad) at `rollMost`. */
  turn: 0.9,
  /** Slumped, a loose end hangs past one end of the run (u). */
  loose: 0.35,
} as const;

/** How far (u) a tank going `speed` (u/s, negative in reverse) rolls on after its track breaks. */
export function rollOnAfter(speed: number): number {
  const { rollOn, rollMost } = THROWN_TRACK;
  return Math.sign(speed) * Math.min(rollMost, Math.abs(speed) * rollOn);
}

/**
 * A track thrown off (wrecks plan W3, Brendan: "the treads coming off"),
 * link after link on the floor. Killed in place (`roll` about 0), it slumps
 * off its wheels and lies right beside them, along the run, a loose end
 * hanging past one end. Killed on the move (Brendan: "not laid out far from
 * the tank unless it was driving"), the tank rolled `roll` u on (forward
 * positive) and drove off it: the track lies along where it ran and that far
 * on behind, its end curling out. `side`: -1 left, 1 right. Links stop where
 * `open` says the floor is taken (a wall, a prop).
 */
export function trackLinks(
  run: TrackRun,
  side: -1 | 1,
  id: number,
  open: (x: number, z: number) => boolean,
  roll = 0,
): LinkPlace[] {
  const { pitch, still, out, slumped, turn, loose, rollMost } = THROWN_TRACK;
  const moving = Math.abs(roll) >= still;
  // It starts at the run's front end (the way it was going) and runs back.
  const ahead = moving ? Math.sign(roll) : wreckJitter(id, 50 + side) < 0 ? -1 : 1;
  const total = moving ? run.length + Math.abs(roll) : run.length + loose;
  const count = Math.floor(total / pitch);
  const along = ahead > 0 ? Math.PI : 0;
  // Turning this way swings it out (`side`) whichever way it runs.
  const outward = -side * ahead;
  const curl = moving ? turn * Math.min(1, Math.abs(roll) / rollMost) : 0;
  let x = run.x + side * (run.width * (moving ? 1 : 0.55) + (moving ? out : slumped));
  let z = (run.length / 2) * ahead * (moving ? 1 : 0.95);
  const links: LinkPlace[] = [];
  for (let i = 0; i < count; i++) {
    const s = i * pitch;
    const past = Math.max(0, s - run.length) / Math.max(0.1, total - run.length);
    const wiggle = (moving ? 0.06 : 0.1) * Math.sin(s * 2.3 + id);
    const heading = along + outward * (curl * past * past + wiggle);
    const mx = x + Math.sin(heading) * (pitch / 2);
    const mz = z + Math.cos(heading) * (pitch / 2);
    if (!open(mx, mz)) {
      break;
    }
    // Slumped, its links lie unevenly, some tipped up against the wheels.
    const tilt = (moving ? 0.08 : 0.22) * wreckJitter(id, 60 + i);
    links.push({ x: mx, z: mz, heading, tilt });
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
