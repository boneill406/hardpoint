import { angleDelta, degToRad } from '../../../sim/core/angles';
import { clamp } from '../../../sim/core/scalar';
import type { Vec2 } from '../../../sim/core/Vec2';
import {
  ON_HIS_BACK,
  TWISTED,
  ON_HIS_FACE,
  ON_HIS_SIDE,
  SPRAWLED,
  KNEELING,
  STRUCK_IN_FRONT,
  STRUCK_FROM_BEHIND,
  FLYING,
  flailing,
  runningAlight,
  DOUBLED_OVER,
  REELING,
  STUMBLING,
  KNEE_OUT,
  FACE_DOWN,
  HALF_ON_HIS_SIDE,
  BOWED,
  SLUMPED,
  ROLLED_ON_HIS_BACK,
  deg,
} from './fallPoses';
import type { RagdollWorld } from '../../ragdoll/RagdollWorld';
import type { CoverProbe } from './clearOfCover';
import type { Angles, FullPose, LimpPose } from './rig';
import type { Joint } from './soldierBody';

/** What killed a soldier, as far as how he goes down. */
export const DEATH_CAUSES = ['shot', 'shell', 'blast', 'run-over', 'burned'] as const;
export type DeathCause = (typeof DEATH_CAUSES)[number];

/** How a soldier died: `push` is the world heading the force drove him along. */
export interface Death {
  readonly cause: DeathCause;
  readonly push: number;
  /** Picks between ways of falling, so a squad doesn't drop in step. */
  readonly seed: number;
  /** Clear floor (u) behind him, the way he is pushed; left out, plenty. */
  readonly room?: number;
  /** Asks where cover stops a line, so no part of him ends up inside it; left out, nothing does. */
  readonly probe?: CoverProbe;
  /** The blast that killed him (ragdoll plan R2): where it went off and how far it reached, so it throws him by how near he was. */
  readonly blast?: { readonly center: Vec2; readonly radius: number };
  /** How fast (u/s, world) what ran him down was moving (ragdoll plan R2). */
  readonly runBy?: Vec2;
  /** The physics corpses fall in (ragdolls, on by default, `?ragdoll=off`, ragdoll plan R1b): he goes limp into it; left out, his fall is all keyframed. */
  readonly ragdoll?: RagdollWorld;
}

/** One moment of a fall: the pose he is in `at` seconds after the hit. */
interface Frame {
  readonly at: number;
  readonly pose: LimpPose;
}

/** A way of going down. */
export interface Fall {
  readonly name: string;
  readonly frames: readonly Frame[];
  /** Which way he ends up facing against the push: along it (0) or into it (π); left out, as he stood. */
  readonly facing?: number;
  /** Thrown this far along the push, this high (u), landing after `seconds`. */
  readonly thrown?: { readonly far: number; readonly high: number; readonly seconds: number };
  /**
   * With ragdolls (ragdolls, on by default, `?ragdoll=off`): seconds of this fall played before he goes limp
   * into the physics, its motion carried on; left out, limp at once.
   */
  readonly limpAt?: number;
}

const BACKWARD: Fall = {
  name: 'backward',
  facing: Math.PI,
  thrown: { far: 0.18, high: 0, seconds: 0.45 },
  frames: [
    { at: 0.1, pose: STRUCK_IN_FRONT },
    { at: 0.5, pose: ON_HIS_BACK },
  ],
};
const SPUN: Fall = {
  name: 'spun',
  facing: Math.PI,
  frames: [
    { at: 0.12, pose: { ...STRUCK_IN_FRONT, chest: deg(-12, 48), pelvis: deg(0, 20) } },
    { at: 0.58, pose: TWISTED },
  ],
};
const CRUMPLED: Fall = {
  name: 'crumpled',
  frames: [
    { at: 0.34, pose: KNEELING },
    { at: 0.5, pose: KNEELING },
    { at: 0.95, pose: ON_HIS_SIDE },
  ],
};
const KNEES_THEN_FACE: Fall = {
  name: 'to his knees, then his face',
  frames: [
    { at: 0.32, pose: KNEELING },
    { at: 0.6, pose: KNEELING },
    { at: 1, pose: ON_HIS_FACE },
  ],
};
const FORWARD: Fall = {
  name: 'forward',
  facing: 0,
  thrown: { far: 0.15, high: 0, seconds: 0.4 },
  frames: [
    { at: 0.1, pose: STRUCK_FROM_BEHIND },
    { at: 0.48, pose: ON_HIS_FACE },
  ],
};
const ALREADY_DOWN: Fall = { name: 'already down', frames: [{ at: 0.3, pose: ON_HIS_FACE }] };
const KNOCKED_BACK: Fall = {
  name: 'knocked back',
  facing: Math.PI,
  thrown: { far: 0.9, high: 0.16, seconds: 0.42 },
  frames: [
    { at: 0.12, pose: FLYING },
    { at: 0.46, pose: TWISTED },
  ],
};
const BLOWN_BACK: Fall = {
  name: 'blown back',
  facing: Math.PI,
  thrown: { far: 1.1, high: 0.5, seconds: 0.6 },
  frames: [
    { at: 0.16, pose: FLYING },
    { at: 0.42, pose: { ...FLYING, body: deg(-105, 0, -20) } },
    { at: 0.64, pose: ON_HIS_BACK },
  ],
};
const BLOWN_OVER: Fall = {
  name: 'blown over',
  facing: 0,
  thrown: { far: 1, high: 0.42, seconds: 0.56 },
  frames: [
    { at: 0.14, pose: STRUCK_FROM_BEHIND },
    { at: 0.36, pose: { ...SPRAWLED, body: deg(62, 0, 24) } },
    { at: 0.6, pose: SPRAWLED },
  ],
};
const FLATTENED: Fall = { name: 'flattened', facing: 0, frames: [{ at: 0.12, pose: SPRAWLED }] };
const BURNED: Fall = {
  name: 'burned',
  limpAt: 0.85,
  frames: [
    { at: 0.2, pose: flailing(1) },
    { at: 0.45, pose: flailing(-1) },
    { at: 0.7, pose: flailing(1) },
    { at: 1.05, pose: KNEELING },
    { at: 1.5, pose: ON_HIS_SIDE },
  ],
};

/** Two steps back to catch himself, then over. */
const REELED: Fall = {
  name: 'reeled back',
  facing: Math.PI,
  thrown: { far: 0.6, high: 0, seconds: 0.75 },
  frames: [
    { at: 0.1, pose: STRUCK_IN_FRONT },
    { at: 0.36, pose: REELING },
    { at: 0.82, pose: KNEE_OUT },
  ],
};
const FOLDED: Fall = {
  name: 'folded up',
  frames: [
    { at: 0.14, pose: DOUBLED_OVER },
    { at: 0.5, pose: DOUBLED_OVER },
    { at: 0.95, pose: BOWED },
  ],
};
/** Shot running: his legs go on a step or two without him. */
const STUMBLED: Fall = {
  name: 'stumbled',
  facing: 0,
  thrown: { far: 0.7, high: 0, seconds: 0.6 },
  frames: [
    { at: 0.1, pose: STRUCK_FROM_BEHIND },
    { at: 0.34, pose: STUMBLING },
    { at: 0.72, pose: FACE_DOWN },
  ],
};
const HALF_TURNED: Fall = {
  name: 'half turned',
  facing: 0,
  thrown: { far: 0.2, high: 0, seconds: 0.5 },
  frames: [
    { at: 0.12, pose: { ...STRUCK_FROM_BEHIND, chest: deg(-14, 40), pelvis: deg(0, 22) } },
    { at: 0.62, pose: HALF_ON_HIS_SIDE },
  ],
};
const ROLLED_OVER: Fall = {
  name: 'rolled over',
  frames: [{ at: 0.55, pose: ROLLED_ON_HIS_BACK }],
};
const ROLLED_HALF: Fall = {
  name: 'rolled on his side',
  frames: [{ at: 0.4, pose: HALF_ON_HIS_SIDE }],
};
/** Feet swept from under him. */
const SWEPT_BACK: Fall = {
  name: 'swept off his feet',
  facing: Math.PI,
  thrown: { far: 0.75, high: 0.22, seconds: 0.42 },
  frames: [
    { at: 0.14, pose: { ...FLYING, body: deg(-74, 0, -10) } },
    { at: 0.48, pose: KNEE_OUT },
  ],
};
/** The force catches one side of him and turns him right round. */
const TURNED_ROUND: Fall = {
  name: 'turned right round',
  facing: 0,
  thrown: { far: 0.8, high: 0.14, seconds: 0.46 },
  frames: [
    { at: 0.14, pose: { ...STRUCK_IN_FRONT, chest: deg(-8, 44), pelvis: deg(0, 26) } },
    { at: 0.52, pose: SPRAWLED },
  ],
};
const THROWN_FLAT: Fall = {
  name: 'thrown flat',
  facing: 0,
  thrown: { far: 0.9, high: 0.26, seconds: 0.46 },
  frames: [
    { at: 0.13, pose: STRUCK_FROM_BEHIND },
    { at: 0.5, pose: FACE_DOWN },
  ],
};
const THROWN_ON_HIS_SIDE: Fall = {
  name: 'thrown on his side',
  facing: 0,
  thrown: { far: 1.05, high: 0.36, seconds: 0.54 },
  frames: [
    { at: 0.14, pose: { ...STRUCK_FROM_BEHIND, pelvis: deg(0, 24) } },
    { at: 0.36, pose: { ...HALF_ON_HIS_SIDE, body: deg(58, 0, -14) } },
    { at: 0.6, pose: HALF_ON_HIS_SIDE },
  ],
};
/** Blown back against a wall, he slides down it. */
const AGAINST_A_WALL: Fall = {
  name: 'against a wall',
  facing: Math.PI,
  thrown: { far: 0, high: 0.04, seconds: 0.22 },
  frames: [
    { at: 0.1, pose: STRUCK_IN_FRONT },
    { at: 0.26, pose: { ...STRUCK_IN_FRONT, body: deg(-4), chest: deg(-4, 6), head: deg(-14) } },
    { at: 0.85, pose: SLUMPED },
  ],
};
/** Pushed face first at a wall, he goes down at the foot of it. */
const AT_A_WALL: Fall = { ...CRUMPLED, name: 'at the foot of a wall', facing: 0 };
const KNOCKED_ON_HIS_BACK: Fall = {
  name: 'knocked on his back',
  facing: Math.PI,
  frames: [{ at: 0.14, pose: KNEE_OUT }],
};
const KNOCKED_FLAT: Fall = {
  name: 'knocked flat',
  facing: 0,
  frames: [{ at: 0.13, pose: FACE_DOWN }],
};
/** Runs from the fire, a few steps, and pitches over. */
const RAN_ALIGHT: Fall = {
  name: 'ran alight',
  facing: 0,
  limpAt: 1.1,
  thrown: { far: 2.3, high: 0, seconds: 1.5 },
  frames: [
    { at: 0.16, pose: runningAlight(1) },
    { at: 0.36, pose: runningAlight(-1) },
    { at: 0.56, pose: runningAlight(1) },
    { at: 0.77, pose: runningAlight(-1) },
    { at: 0.99, pose: runningAlight(1) },
    { at: 1.22, pose: STUMBLING },
    { at: 1.62, pose: ON_HIS_FACE },
  ],
};
const SANK_ALIGHT: Fall = {
  name: 'sank down alight',
  limpAt: 0.95,
  frames: [
    { at: 0.2, pose: flailing(-1) },
    { at: 0.45, pose: flailing(1) },
    { at: 0.85, pose: KNEELING },
    { at: 1.05, pose: { ...KNEELING, chest: deg(20, -10), head: deg(-20, 10) } },
    { at: 1.65, pose: BOWED },
  ],
};

/** Every way of falling, for the tests. */
export const FALLS: readonly Fall[] = [
  BACKWARD,
  SPUN,
  CRUMPLED,
  KNEES_THEN_FACE,
  FORWARD,
  ALREADY_DOWN,
  KNOCKED_BACK,
  BLOWN_BACK,
  BLOWN_OVER,
  FLATTENED,
  BURNED,
  REELED,
  FOLDED,
  STUMBLED,
  HALF_TURNED,
  ROLLED_OVER,
  ROLLED_HALF,
  SWEPT_BACK,
  TURNED_ROUND,
  THROWN_FLAT,
  THROWN_ON_HIS_SIDE,
  AGAINST_A_WALL,
  AT_A_WALL,
  KNOCKED_ON_HIS_BACK,
  KNOCKED_FLAT,
  RAN_ALIGHT,
  SANK_ALIGHT,
];

/** Pushed within this of the way he faces (rad), he was hit from behind. */
const FROM_BEHIND = degToRad(70);

/** Lying down he takes up this much floor (u), past where his feet end up. */
const LENGTH = 0.95;
/** His back, or his front, stops this far (u) short of a wall. */
const THICKNESS = 0.16;
/** Curled up on his side, his knees reach this far (u) ahead of him. */
const KNEES = 0.42;

type Falls = readonly [Fall, ...Fall[]];
/** Ways to go for each cause: hit from the front, and from behind. */
const WAYS: Readonly<Record<DeathCause, { readonly front: Falls; readonly behind: Falls }>> = {
  shot: {
    front: [BACKWARD, CRUMPLED, REELED, SPUN, FOLDED, KNEES_THEN_FACE],
    behind: [FORWARD, STUMBLED, KNEES_THEN_FACE, HALF_TURNED],
  },
  shell: {
    front: [KNOCKED_BACK, SWEPT_BACK, TURNED_ROUND],
    behind: [BLOWN_OVER, THROWN_FLAT, THROWN_ON_HIS_SIDE],
  },
  blast: {
    front: [BLOWN_BACK, TURNED_ROUND, SWEPT_BACK],
    behind: [BLOWN_OVER, THROWN_ON_HIS_SIDE, THROWN_FLAT],
  },
  'run-over': {
    front: [FLATTENED, KNOCKED_ON_HIS_BACK, KNOCKED_FLAT],
    behind: [FLATTENED, KNOCKED_FLAT, KNOCKED_ON_HIS_BACK],
  },
  burned: {
    front: [BURNED, RAN_ALIGHT, SANK_ALIGHT],
    behind: [BURNED, RAN_ALIGHT, SANK_ALIGHT],
  },
};
const LYING: Falls = [ALREADY_DOWN, ROLLED_HALF, ROLLED_OVER];

/** How a soldier facing `facing` goes down; `down` if he was lying already. */
export function chooseFall(
  { cause, push, seed, room = Infinity }: Death,
  facing: number,
  down: boolean,
): Fall {
  const pick = (falls: Falls): Fall => falls[seed % falls.length] ?? falls[0];
  if (down && (cause === 'shot' || cause === 'burned')) {
    return pick(LYING);
  }
  const behind = Math.abs(angleDelta(facing, push)) < FROM_BEHIND;
  const fall = pick(WAYS[cause][behind ? 'behind' : 'front']);
  if (room >= roomFor(fall)) {
    return fall;
  }
  if (cause === 'burned') {
    return SANK_ALIGHT;
  }
  if (behind || down) {
    // Off the wall a little: he goes down knees first.
    const far = Math.min(0, room - KNEES);
    return { ...AT_A_WALL, thrown: { far, high: 0, seconds: 0.5 } };
  }
  const far = Math.max(0, room - THICKNESS);
  return { ...AGAINST_A_WALL, thrown: { far, high: 0.04, seconds: 0.22 } };
}

/** Clear floor (u) `fall` needs along the push, or no body would end up in a wall. */
function roomFor({ facing, thrown }: Fall): number {
  return facing === undefined ? 0 : (thrown?.far ?? 0) + LENGTH;
}

/** One moment of one man's fall: every joint told where to be. */
export interface Moment {
  readonly at: number;
  readonly pose: FullPose;
}

/** `fall` for a man hit in the pose `from`; `mirrored` swaps left and right. */
export function momentsOf(fall: Fall, from: FullPose, mirrored: boolean): readonly Moment[] {
  const joints = Object.keys(from) as Joint[];
  return [
    { at: 0, pose: from },
    ...fall.frames.map(({ at, pose }) => {
      const shown = mirrored ? mirror(pose) : pose;
      const full = joints.map((joint): [Joint, Angles] => [joint, shown[joint] ?? STRAIGHT]);
      return { at, pose: Object.fromEntries(full) as Record<Joint, Angles> };
    }),
  ];
}

/** The pose `age` seconds in. */
export function limpPose(moments: readonly Moment[], age: number): FullPose {
  const next = moments.findIndex(({ at }) => age < at);
  const after = moments[next];
  const before = moments[next - 1];
  if (after === undefined || before === undefined) {
    return (moments.at(-1) as Moment).pose;
  }
  const through = clamp((age - before.at) / (after.at - before.at), 0, 1);
  // The last stretch gathers speed, as falling does; the others ease in and out.
  const last = next === moments.length - 1;
  const eased = last ? through ** 1.8 : through * through * (3 - 2 * through);
  const entries = (Object.keys(before.pose) as Joint[]).map((joint): [Joint, Angles] => {
    const [p0, y0, r0] = before.pose[joint];
    const [p1, y1, r1] = after.pose[joint];
    return [joint, [mix(p0, p1, eased), mix(y0, y1, eased), mix(r0, r1, eased)]];
  });
  return Object.fromEntries(entries) as Record<Joint, Angles>;
}

/** How far along the push (u), and how high off the floor, he is `age` seconds in. */
export function flight(
  { thrown }: Fall,
  age: number,
): { readonly along: number; readonly up: number } {
  if (thrown === undefined) {
    return { along: 0, up: 0 };
  }
  const t = clamp(age / thrown.seconds, 0, 1);
  // On his feet he keeps his pace; in the air or sliding he slows.
  const gone = thrown.seconds > 1 ? t : 1 - (1 - t) ** 2;
  return { along: thrown.far * gone, up: thrown.high * 4 * t * (1 - t) };
}

/**
 * The dead stay where they fell (P11, Brendan): until more than `keep` lie on
 * the field, when the one down longest fades over `fade` seconds. A new run
 * clears them all.
 */
export const BODIES = { keep: 40, fade: 0.8 } as const;

/**
 * How solid he is `age` seconds after the hit, told to go at `leftAt` (his
 * age then; undefined while he stays); undefined once gone.
 */
export function bodyOpacity(age: number, leftAt: number | undefined): number | undefined {
  if (leftAt === undefined) {
    return 1;
  }
  const fading = (age - leftAt) / BODIES.fade;
  return fading >= 1 ? undefined : 1 - clamp(fading, 0, 1);
}

const STRAIGHT: Angles = [0, 0, 0];

function mirror(pose: LimpPose): LimpPose {
  return Object.fromEntries(
    Object.entries(pose).map(([joint, [pitch, yaw, roll]]) => [
      joint.endsWith('-left') ? joint.replace('-left', '-right') : joint.replace('-right', '-left'),
      [pitch, -yaw, -roll],
    ]),
  );
}

function mix(from: number, to: number, share: number): number {
  return from + (to - from) * share;
}
