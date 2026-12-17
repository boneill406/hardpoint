import { clamp } from '../../../sim/core/scalar';

/** One leg's joints (rad): hip negative is forward, knee positive is foot back, ankle positive is toes down. */
export interface LegJoints {
  readonly hip: number;
  readonly knee: number;
  readonly ankle: number;
}

/** Turn (0 … 1 through one stride, from the heel landing) and angle there (degrees). */
type Keys = readonly (readonly [number, number])[];
/** Hip: forward is positive here. Foot: its pitch against the ground, heel up positive. */
interface Gait {
  readonly hip: Keys;
  readonly knee: Keys;
  readonly foot: Keys;
  /** How far one stride (two steps) carries him (u): what keeps a planted foot from sliding. */
  readonly stride: number;
}

/** A foot is on the ground most of the stride; the knee barely bends as it passes under him. */
const WALK: Gait = {
  hip: [
    [0, 24],
    [0.3, 3],
    [0.55, -18],
    [0.66, -6],
    [0.82, 27],
    [0.93, 27],
  ],
  knee: [
    [0, 5],
    [0.14, 15],
    [0.4, 5],
    [0.55, 28],
    [0.7, 60],
    [0.86, 20],
    [0.95, 4],
  ],
  foot: [
    [0, -16],
    [0.1, 0],
    [0.38, 4],
    [0.55, 36],
    [0.7, 42],
    [0.86, 0],
    [0.95, -14],
  ],
  stride: 0.62,
};
/** Down for under a third of it, then the heel comes up behind and the knee drives forward. */
const RUN: Gait = {
  hip: [
    [0, 34],
    [0.15, 6],
    [0.3, -27],
    [0.42, -22],
    [0.6, 20],
    [0.78, 52],
    [0.9, 46],
  ],
  knee: [
    [0, 16],
    [0.12, 34],
    [0.3, 16],
    [0.45, 80],
    [0.6, 106],
    [0.76, 78],
    [0.9, 24],
  ],
  foot: [
    [0, -5],
    [0.08, 0],
    [0.18, 8],
    [0.3, 46],
    [0.45, 76],
    [0.6, 72],
    [0.76, 30],
    [0.9, -4],
  ],
  stride: 1.6,
};
/** Standing with the left foot ahead, knees soft: ready to shoot. */
const STANCE: Readonly<Record<-1 | 1, LegJoints>> = {
  [-1]: joints(24, 24, 0),
  1: joints(-6, 14, 8),
};
/** Down on the right knee, left foot planted in front. */
const KNEEL: Readonly<Record<-1 | 1, LegJoints>> = {
  [-1]: joints(84, 86, 0),
  1: joints(6, 96, 62),
};

/** Walks below the first speed (u/s), runs above the second, and shades from one into the other. */
const RUNS = { from: 1.1, to: 2.3 };
/** Below this (u/s) his legs come to rest. */
const SETTLES = 0.7;

function running(speed: number): number {
  return clamp((speed - RUNS.from) / (RUNS.to - RUNS.from), 0, 1);
}

/** How far (u) one full stride carries him at `speed` (u/s). */
export function strideLength(speed: number): number {
  return mix(WALK.stride, RUN.stride, running(speed));
}

/**
 * One leg (`side` -1 left, 1 right) at `stride` (rad) through the cycle,
 * moving at `speed`, `crouch` 0 upright … 1 kneeling. Angles follow real
 * walking and running: not a swing back and forth, since a foot is planted
 * for one part of the stride and folded up behind him for another.
 */
export function legJoints(stride: number, speed: number, crouch: number, side: -1 | 1): LegJoints {
  const turns = stride / (2 * Math.PI) + (side === 1 ? 0.5 : 0);
  const phase = turns - Math.floor(turns);
  const run = running(speed);
  const at = (walk: Keys, fast: Keys): number => mix(along(walk, phase), along(fast, phase), run);
  const moving = joints(at(WALK.hip, RUN.hip), at(WALK.knee, RUN.knee), at(WALK.foot, RUN.foot));
  const still = blend(STANCE[side], KNEEL[side], crouch);
  // Creeping along bent: the same steps on bent legs.
  const bent = {
    hip: moving.hip - 0.5 * crouch,
    knee: moving.knee + 0.9 * crouch,
    ankle: moving.ankle - 0.4 * crouch,
  };
  return blend(still, bent, clamp(speed / SETTLES, 0, 1));
}

/** Lengths (u) the ground is found with: hip to knee, knee to ankle, ankle to sole, and the sole's ends. */
export interface LegShape {
  readonly thigh: number;
  readonly shin: number;
  readonly sole: number;
  readonly toe: number;
  readonly heel: number;
  readonly kneePad: number;
}

/** How far below his hips this leg reaches (u): the sole's lowest end, or the knee when he is on it. */
export function reachOf({ hip, knee, ankle }: LegJoints, shape: LegShape): number {
  const shin = hip + knee;
  const foot = shin + ankle;
  const kneeDown = shape.thigh * Math.cos(hip);
  const ankleDown = kneeDown + shape.shin * Math.cos(shin);
  const end = (z: number): number => ankleDown + shape.sole * Math.cos(foot) + z * Math.sin(foot);
  return Math.max(end(shape.toe), end(-shape.heel), kneeDown + shape.kneePad);
}

/** From degrees, with the foot's pitch against the ground turned into an ankle angle. */
function joints(hipForward: number, knee: number, footPitch: number): LegJoints {
  const radians = Math.PI / 180;
  return {
    hip: -hipForward * radians,
    knee: knee * radians,
    ankle: (footPitch + hipForward - knee) * radians,
  };
}

export function blend(a: LegJoints, b: LegJoints, t: number): LegJoints {
  return {
    hip: mix(a.hip, b.hip, t),
    knee: mix(a.knee, b.knee, t),
    ankle: mix(a.ankle, b.ankle, t),
  };
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** The curve through the keys at `phase`, smooth and closed (the last runs on into the first). */
function along(keys: Keys, phase: number): number {
  const count = keys.length;
  const key = (i: number): readonly [number, number] => {
    const [at, value] = keys[((i % count) + count) % count] ?? [0, 0];
    return [at + Math.floor(i / count), value];
  };
  let i = count - 1;
  while (i > 0 && key(i)[0] > phase) {
    i--;
  }
  const [t0, v0] = key(i);
  const [t1, v1] = key(i + 1);
  const [before, after] = [key(i - 1), key(i + 2)];
  const span = t1 - t0;
  const m0 = ((v1 - before[1]) / (t1 - before[0])) * span;
  const m1 = ((after[1] - v0) / (after[0] - t0)) * span;
  const u = (phase - t0) / span;
  const u2 = u * u;
  const u3 = u2 * u;
  return (
    (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * v1 + (u3 - u2) * m1
  );
}
