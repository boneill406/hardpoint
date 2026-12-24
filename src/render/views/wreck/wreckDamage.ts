import { DEATH_DEGREES, type DeathDegree } from './deathDegree';
import { wreckJitter } from './wreckLook';

/** What became of one track. */
export type TrackFate = 'on' | 'sagged' | 'thrown';

/** A dent: vertices within `radius` of `center` pushed `depth` along `inward` at most (model frame, u). */
export interface Dent {
  readonly center: readonly [number, number, number];
  readonly inward: readonly [number, number, number];
  readonly radius: number;
  readonly depth: number;
}

/** What a torn-off piece is: a plate folded where it tore, a broken chunk, or a loose wheel. */
export type DebrisKind = 'plate' | 'chunk' | 'wheel';

/**
 * A piece torn off, lying on the floor: where (model frame: right, forward,
 * u), its size (u), turned and tipped (rad); a plate's `fold` (rad), a
 * chunk's `shape` (polyhedron type).
 */
export interface Debris {
  readonly kind: DebrisKind;
  readonly at: readonly [number, number];
  readonly size: readonly [number, number, number];
  readonly yaw: number;
  readonly tilt: number;
  readonly fold: number;
  readonly shape: number;
}

/** The turret's fate. `off`: thrown clear (`turretLanding` says where; it stays on, off its ring, if nowhere is free). */
export interface TurretFate {
  /** Turned this far (rad) off where it pointed. */
  readonly slew: number;
  /** Lifted (u), tipped forward (`pitch`) and sideways (`roll`, rad), slid (`slide`: right, forward, u). */
  readonly lift: number;
  readonly pitch: number;
  readonly roll: number;
  readonly slide: readonly [number, number];
  readonly off: boolean;
}

/**
 * Everything one wreck's death does to its model (wrecks plan W3), chosen
 * from its degree and its vehicle's id (the same every time it is drawn).
 * Applied by `WreckView` before and after it bakes the model into one mesh.
 */
export interface WreckDamage {
  readonly degree: DeathDegree;
  /** The hull sits this much lower (u), leaning `roll` (sideways) and `pitch` rad. */
  readonly settle: number;
  readonly roll: number;
  readonly pitch: number;
  readonly turret: TurretFate;
  /** Each gun droops this far (rad) and its tip bends `bend` u down and to one side. */
  readonly gunDroop: number;
  readonly bend: number;
  /** Left and right tracks (tanks). */
  readonly tracks: readonly [TrackFate, TrackFate];
  /** Each wheel's lean outward (rad) and whether it is gone (Humvees), by wheel index. */
  readonly wheels: readonly { readonly camber: number; readonly gone: boolean }[];
  /** A Humvee blown apart lies on its side (±π/2) or its roof (π); 0 upright. */
  readonly rolled: number;
  readonly dents: readonly Dent[];
  /** Torn-off plates and chunks lying about it. */
  readonly debris: readonly Debris[];
  /** How far (u) every plate is buckled by a smooth noise. */
  readonly crumple: number;
  /** Of its own paint, how much survives the fire (0 … 1), before patches. */
  readonly paint: number;
  /** Heat-browned patches: how much of it (0 … 1). */
  readonly scale: number;
}

/** The shape `wreckDamage` dents and places things on: the hull's footprint and heights (u). */
export interface WreckFrame {
  readonly length: number;
  readonly width: number;
  /** Hull's bottom and top above the floor; the turret pivot (forward of center, height). */
  readonly bottom: number;
  readonly top: number;
  readonly pivot: readonly [number, number];
  readonly wheeled: boolean;
  readonly wheelCount: number;
}

/** Per degree: how far each thing goes (knocked out → blown apart). Tuned by eye. */
export const WRECK_DAMAGE = {
  knockedOut: {
    settle: 0.05,
    lean: 0.035,
    slew: 0.35,
    droop: 0.12,
    bend: 0.05,
    dents: 4,
    dentRadius: [0.22, 0.34],
    dentDepth: [0.06, 0.1],
    crumple: 0.012,
    paint: 0.07,
    scale: 0.25,
    camber: 0.06,
    debris: 0,
  },
  brewedUp: {
    settle: 0.08,
    lean: 0.06,
    slew: 0.7,
    droop: 0.2,
    bend: 0.22,
    dents: 7,
    dentRadius: [0.25, 0.45],
    dentDepth: [0.1, 0.17],
    crumple: 0.03,
    paint: 0.06,
    scale: 0.45,
    camber: 0.3,
    debris: 4,
  },
  blownApart: {
    settle: 0.07,
    lean: 0.08,
    slew: 0,
    droop: 0.3,
    bend: 0.4,
    dents: 11,
    dentRadius: [0.3, 0.55],
    dentDepth: [0.12, 0.22],
    crumple: 0.045,
    paint: 0.04,
    scale: 0.6,
    camber: 0.55,
    debris: 9,
  },
  /** Brewed up: 1 in 5 turrets come off their ring and rest tipped on the deck. */
  offRingChance: 0.2,
  /** Brewed up: the chance one track is thrown (otherwise it sags). */
  trackThrownChance: 0.5,
  /**
   * Blown apart, a Humvee rolls over only sometimes (Brendan: "every time you
   * destroy a humvee it ends up on its side"): `least` of the time at the
   * degree's threshold, rising to `most` at a score of `fullAt` (the heavy
   * cannon's 55 on its 30 health is 1.8). Otherwise it stays on its wheels.
   */
  rollOver: { least: 0.15, most: 0.7, fullAt: 2 },
  /** Rolled over, it lands on its roof this often (otherwise its side). */
  roofChance: 0.4,
} as const;

/** 0 … 1 from the id: `wreckJitter` rescaled. */
function unit(id: number, which: number): number {
  return (wreckJitter(id, which) + 1) / 2;
}

function between(id: number, which: number, [low, high]: readonly [number, number]): number {
  return low + (high - low) * unit(id, which);
}

/**
 * The damage for a vehicle `id` that died this hard, struck at `hit` (its
 * model frame: right, forward), on a hull of this `frame`.
 */
export function wreckDamage(
  degree: DeathDegree,
  id: number,
  frame: WreckFrame,
  hit: readonly [number, number],
  /** The killing hit's `deathScore`: how likely a Humvee blown apart is to roll. */
  score: number = DEATH_DEGREES.blownApart,
): WreckDamage {
  const tune = WRECK_DAMAGE[degree];
  const tracks = trackFates(degree, id);
  const thrownSide = tracks[0] === 'thrown' ? -1 : tracks[1] === 'thrown' ? 1 : 0;
  // A track gone: the hull drops onto that side's bare road wheels; both gone, onto both.
  const bothGone = tracks[0] === 'thrown' && tracks[1] === 'thrown';
  const roll =
    !frame.wheeled && thrownSide !== 0 && !bothGone
      ? thrownSide * (0.05 + 0.03 * unit(id, 4))
      : tune.lean * wreckJitter(id, 1);
  return {
    degree,
    settle: tune.settle,
    roll,
    pitch: tune.lean * 0.5 * wreckJitter(id, 2),
    turret: turretFate(degree, id),
    gunDroop: tune.droop * (0.7 + 0.3 * unit(id, 5)),
    bend: tune.bend * (0.6 + 0.4 * unit(id, 6)),
    tracks: frame.wheeled ? ['on', 'on'] : tracks,
    wheels: wheelFates(degree, id, frame.wheelCount),
    rolled: frame.wheeled && degree === 'blownApart' ? rolledOver(id, score) : 0,
    dents: dents(degree, id, frame, hit),
    debris: debris(degree, id, frame, hit),
    crumple: tune.crumple,
    paint: tune.paint,
    scale: tune.scale,
  };
}

function turretFate(degree: DeathDegree, id: number): TurretFate {
  const tune = WRECK_DAMAGE[degree];
  const slew = tune.slew * wreckJitter(id, 3);
  if (degree === 'knockedOut') {
    return { slew, lift: 0, pitch: 0, roll: 0, slide: [0, 0], off: false };
  }
  if (degree === 'blownApart') {
    return { slew: 0, lift: 0, pitch: 0, roll: 0, slide: [0, 0], off: true };
  }
  if (unit(id, 7) < WRECK_DAMAGE.offRingChance) {
    return offRing(id, slew);
  }
  // Jumped and came down askew on its ring.
  return {
    slew,
    lift: 0.03 + 0.04 * unit(id, 8),
    pitch: 0.08 * wreckJitter(id, 9),
    roll: 0.1 * wreckJitter(id, 10),
    slide: [0.08 * wreckJitter(id, 11), 0.08 * wreckJitter(id, 12)],
    off: false,
  };
}

/** Off its ring: slid back and to one side, one edge down on the deck. */
export function offRing(id: number, slew: number): TurretFate {
  const side = wreckJitter(id, 13) < 0 ? -1 : 1;
  return {
    slew,
    lift: 0.02,
    pitch: -0.14 - 0.08 * unit(id, 14),
    roll: side * (0.2 + 0.1 * unit(id, 15)),
    slide: [side * 0.2, -0.45 - 0.15 * unit(id, 16)],
    off: false,
  };
}

function trackFates(degree: DeathDegree, id: number): [TrackFate, TrackFate] {
  const left = wreckJitter(id, 17) < 0;
  if (degree === 'blownApart') {
    return ['thrown', 'thrown'];
  }
  if (degree === 'brewedUp') {
    const fate: TrackFate = unit(id, 18) < WRECK_DAMAGE.trackThrownChance ? 'thrown' : 'sagged';
    return left ? [fate, 'on'] : ['on', fate];
  }
  // Knocked out: 1 in 3 has a track slipped.
  if (unit(id, 18) < 1 / 3) {
    return left ? ['sagged', 'on'] : ['on', 'sagged'];
  }
  return ['on', 'on'];
}

function wheelFates(
  degree: DeathDegree,
  id: number,
  count: number,
): { readonly camber: number; readonly gone: boolean }[] {
  const tune = WRECK_DAMAGE[degree];
  // Blown apart: two different wheels torn off.
  const firstGone = Math.floor(unit(id, 19) * count) % Math.max(1, count);
  const secondGone = (firstGone + 1 + Math.floor(unit(id, 20) * (count - 1))) % Math.max(1, count);
  return Array.from({ length: count }, (_, wheel) => ({
    camber: tune.camber * (0.5 + 0.5 * unit(id, 30 + wheel)),
    gone: degree === 'blownApart' && (wheel === firstGone || wheel === secondGone),
  }));
}

/** How far a Humvee blown apart rolls (0: still on its wheels), likelier the harder it was hit. */
function rolledOver(id: number, score: number): number {
  const { least, most, fullAt } = WRECK_DAMAGE.rollOver;
  const past = (score - DEATH_DEGREES.blownApart) / (fullAt - DEATH_DEGREES.blownApart);
  const chance = least + (most - least) * Math.min(1, Math.max(0, past));
  if (unit(id, 23) >= chance) {
    return 0;
  }
  if (unit(id, 21) < WRECK_DAMAGE.roofChance) {
    return Math.PI;
  }
  return (wreckJitter(id, 22) < 0 ? -1 : 1) * (Math.PI / 2);
}

/**
 * Dents: the first where it was struck, the rest about the hull's sides and
 * deck and the turret, pushed in square to the face they are on.
 */
function dents(
  degree: DeathDegree,
  id: number,
  frame: WreckFrame,
  hit: readonly [number, number],
): Dent[] {
  const tune = WRECK_DAMAGE[degree];
  const out: Dent[] = [];
  const halfW = frame.width / 2;
  const halfL = frame.length / 2;
  const middle = (frame.bottom + frame.top) / 2;
  for (let i = 0; i < tune.dents; i++) {
    const radius = between(id, 40 + i, tune.dentRadius);
    const depth = between(id, 60 + i, tune.dentDepth);
    const along = wreckJitter(id, 80 + i);
    const height = frame.bottom + (frame.top - frame.bottom) * unit(id, 100 + i);
    // The struck face first; then sides, front and rear, the deck, the turret, in turn.
    const face = i === 0 ? faceOf(hit, halfW, halfL) : (i + Math.floor(unit(id, 120) * 6)) % 6;
    if (i === 0) {
      const x = clamp(hit[0], -halfW, halfW);
      const z = clamp(hit[1], -halfL, halfL);
      out.push({
        center: [x, middle, z],
        inward: inwardOf(face),
        radius: radius * 1.3,
        depth: depth * 1.4,
      });
      continue;
    }
    if (face === 0 || face === 1) {
      const side = face === 0 ? -1 : 1;
      out.push({
        center: [side * halfW, height, along * halfL * 0.85],
        inward: inwardOf(face),
        radius,
        depth,
      });
    } else if (face === 2 || face === 3) {
      const end = face === 2 ? -1 : 1;
      out.push({
        center: [along * halfW * 0.8, height, end * halfL],
        inward: inwardOf(face),
        radius,
        depth,
      });
    } else if (face === 4) {
      const across = wreckJitter(id, 140 + i);
      out.push({
        center: [across * halfW * 0.7, frame.top, along * halfL * 0.8],
        inward: [0, -1, 0],
        radius,
        depth,
      });
    } else {
      // The turret's side, about its pivot.
      const angle = Math.PI * wreckJitter(id, 160 + i);
      const reach = halfW * 0.55;
      const forward = frame.pivot[1];
      out.push({
        center: [Math.sin(angle) * reach, frame.top + 0.2, forward + Math.cos(angle) * reach],
        inward: [-Math.sin(angle), 0, -Math.cos(angle)],
        radius: radius * 0.8,
        depth: depth * 0.8,
      });
    }
  }
  return out;
}

/**
 * Pieces thrown off, more the harder it died: flat plates (skirts, hatch
 * lids, fenders) and chunks, around the hull, more on the side away from
 * the hit, at most 1.4 u (brewed up) or 2.6 u (blown apart) beyond it.
 */
function debris(
  degree: DeathDegree,
  id: number,
  frame: WreckFrame,
  hit: readonly [number, number],
): Debris[] {
  const count = WRECK_DAMAGE[degree].debris;
  const reach = Math.hypot(frame.length, frame.width) / 2;
  const far = degree === 'blownApart' ? 2.6 : 1.4;
  const away = Math.atan2(-hit[0], -hit[1]);
  const out: Debris[] = [];
  for (let i = 0; i < count; i++) {
    // Half of them thrown the way the blast went, the rest anywhere.
    const spread = i % 2 === 0 ? 0.9 : Math.PI;
    const angle = away + spread * wreckJitter(id, 200 + i);
    const distance = reach * 0.75 + far * unit(id, 220 + i);
    const roll = unit(id, 240 + i);
    const kind: DebrisKind =
      roll < 0.45 ? 'plate' : roll < 0.8 || frame.wheeled ? 'chunk' : 'wheel';
    const size: [number, number, number] =
      kind === 'plate'
        ? [
            between(id, 260 + i, [0.22, 0.5]),
            between(id, 280 + i, [0.03, 0.05]),
            between(id, 300 + i, [0.25, 0.5]),
          ]
        : kind === 'chunk'
          ? [
              between(id, 260 + i, [0.1, 0.22]),
              between(id, 280 + i, [0.06, 0.14]),
              between(id, 300 + i, [0.1, 0.24]),
            ]
          : [0.3, 0.12, 0.3];
    out.push({
      kind,
      at: [Math.sin(angle) * distance, Math.cos(angle) * distance],
      size,
      yaw: Math.PI * wreckJitter(id, 320 + i),
      tilt: (kind === 'chunk' ? 0.6 : 0.25) * wreckJitter(id, 340 + i),
      fold: (0.35 + 0.8 * unit(id, 360 + i)) * (wreckJitter(id, 380 + i) < 0 ? -1 : 1),
      shape: Math.floor(unit(id, 400 + i) * 2.99),
    });
  }
  return out;
}

/** 0 left, 1 right, 2 rear, 3 front: the hull face nearest a point on it. */
function faceOf(hit: readonly [number, number], halfW: number, halfL: number): number {
  const sideGap = halfW - Math.abs(hit[0]);
  const endGap = halfL - Math.abs(hit[1]);
  if (sideGap <= endGap) {
    return hit[0] < 0 ? 0 : 1;
  }
  return hit[1] < 0 ? 2 : 3;
}

function inwardOf(face: number): [number, number, number] {
  switch (face) {
    case 0:
      return [1, 0, 0];
    case 1:
      return [-1, 0, 0];
    case 2:
      return [0, 0, 1];
    case 3:
      return [0, 0, -1];
    default:
      return [0, -1, 0];
  }
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}
