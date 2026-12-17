import { angleDelta } from '../../../sim/core/angles';
import { clamp } from '../../../sim/core/scalar';
import type { Joint } from './soldierBody';

/** What killed a soldier, as far as how he goes down. */
export type DeathCause = 'shot' | 'shell' | 'blast' | 'run-over' | 'burned';

/** How a soldier died: `push` is the world heading the force drove him along. */
export interface Death {
  readonly cause: DeathCause;
  readonly push: number;
  /** Picks between ways of falling, so a squad doesn't drop in step. */
  readonly seed: number;
}

/** A joint's angles (rad): pitch forward, yaw right, roll. */
export type Angles = readonly [pitch: number, yaw: number, roll: number];
/** Joints left out hang straight. */
export type LimpPose = Partial<Record<Joint, Angles>>;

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
}

const DEG = Math.PI / 180;
/** The resting poses were solved so that chest, hips and limbs all lie on the floor; `SoldierFigure` then sets his height. */
const deg = (pitch: number, yaw = 0, roll = 0): Angles => [pitch * DEG, yaw * DEG, roll * DEG];

/** On his back, arms flung out, one knee up. */
const ON_HIS_BACK: LimpPose = {
  body: deg(-89, 0, 0),
  pelvis: deg(0, 8, 0),
  chest: deg(19, -12, 0),
  head: deg(-42, 38, 0),
  'thigh-left': deg(8, 0, -16),
  'shin-left': deg(10, 0, 0),
  'foot-left': deg(25, -25, 0),
  'thigh-right': deg(-30, 0, 24),
  'shin-right': deg(82, 0, 0),
  'foot-right': deg(20, 20, 0),
  'arm-left': deg(-35, -150, -5),
  'arm-right': deg(-30, 169, -10),
};
/** On his back, twisted at the waist, an arm across his chest. */
const TWISTED: LimpPose = {
  body: deg(-89, 0, 10),
  pelvis: deg(0, 34, 0),
  chest: deg(28, -30, 0),
  head: deg(-46, -45, 0),
  'thigh-left': deg(-10, 0, -4),
  'shin-left': deg(65, 0, 0),
  'foot-left': deg(35, 0, 0),
  'thigh-right': deg(-22, 0, 12),
  'shin-right': deg(38, 0, 0),
  'foot-right': deg(43, 0, 0),
  'arm-left': deg(10, 83, 7),
  'arm-right': deg(-55, 149, 1),
};
/** On his face, one arm under him and one out ahead, a leg drawn up. */
const ON_HIS_FACE: LimpPose = {
  body: deg(89, 0, 0),
  pelvis: deg(0, -8, 0),
  chest: deg(-21, 12, 0),
  head: deg(22, 62, 0),
  'thigh-left': deg(-19, 0, -30),
  'shin-left': deg(48, 0, 0),
  'foot-left': deg(15, 0, 0),
  'thigh-right': deg(-6, 0, 8),
  'shin-right': deg(4, 0, 0),
  'foot-right': deg(68, 0, 0),
  'arm-left': deg(-60, -75, 3),
  'arm-right': deg(40, 60, -28),
};
/** Curled up on his side. */
const ON_HIS_SIDE: LimpPose = {
  body: deg(10, 0, 78),
  pelvis: deg(0, 12, 0),
  chest: deg(24, -14, 0),
  head: deg(40, -10, 14),
  'thigh-left': deg(-72, 0, 11),
  'shin-left': deg(88, 0, 0),
  'foot-left': deg(14, 0, 0),
  'thigh-right': deg(-38, 0, -9),
  'shin-right': deg(70, 0, 0),
  'foot-right': deg(24, 0, 0),
  'arm-left': deg(20, -3, 16),
  'arm-right': deg(-31, -50, -12),
};
/** Flat out, limbs anyhow. */
const SPRAWLED: LimpPose = {
  body: deg(89, 0, 0),
  pelvis: deg(0, 14, 0),
  chest: deg(-24, -16, 0),
  head: deg(26, -70, 0),
  'thigh-left': deg(4, 0, -34),
  'shin-left': deg(12, 0, 0),
  'foot-left': deg(27, -30, 0),
  'thigh-right': deg(-30, 0, 38),
  'shin-right': deg(58, 0, 0),
  'foot-right': deg(50, 30, 0),
  'arm-left': deg(-55, -56, 40),
  'arm-right': deg(-30, 51, -1),
};
/** His knees have gone, his chin is on his chest. */
const KNEELING: LimpPose = {
  body: deg(6),
  chest: deg(34, 6),
  head: deg(30),
  'arm-left': deg(55, -12),
  'arm-right': deg(48, 16),
  'thigh-left': deg(-14, 0, -6),
  'shin-left': deg(102),
  'foot-left': deg(50),
  'thigh-right': deg(2, 0, 8),
  'shin-right': deg(86),
  'foot-right': deg(50),
};
/** The moment it hits: head and arms whip after the body. */
const STRUCK_IN_FRONT: LimpPose = {
  body: deg(-16),
  chest: deg(-24, 14),
  head: deg(26),
  'arm-left': deg(-50, -40),
  'arm-right': deg(-75, 45),
  'thigh-left': deg(-30, 0, -6),
  'shin-left': deg(38),
  'thigh-right': deg(14, 0, 6),
  'shin-right': deg(20),
};
const STRUCK_FROM_BEHIND: LimpPose = {
  body: deg(14),
  chest: deg(-28, -8),
  head: deg(-34),
  'arm-left': deg(-40, -50),
  'arm-right': deg(-30, 60),
  'thigh-left': deg(-34),
  'shin-left': deg(50),
  'thigh-right': deg(12),
  'shin-right': deg(52),
};
/** In the air, folded round whatever threw him. */
const FLYING: LimpPose = {
  body: deg(-58, 0, 14),
  chest: deg(28, 12),
  head: deg(24, 10),
  'arm-left': deg(-70, -55),
  'arm-right': deg(-95, 50),
  'thigh-left': deg(-62, 0, -18),
  'shin-left': deg(34),
  'thigh-right': deg(-30, 0, 20),
  'shin-right': deg(64),
};
/** Alight: arms up and beating, half doubled over. */
const flailing = (side: 1 | -1): LimpPose => ({
  body: deg(6, 0, 7 * side),
  chest: deg(20, 24 * side),
  head: deg(-18, -20 * side),
  'arm-left': deg(side === 1 ? -120 : -30, -50),
  'arm-right': deg(side === 1 ? -30 : -120, 50),
  'thigh-left': deg(side === 1 ? -30 : 6, 0, -5),
  'shin-left': deg(side === 1 ? 52 : 24),
  'thigh-right': deg(side === 1 ? 6 : -30, 0, 5),
  'shin-right': deg(side === 1 ? 24 : 52),
});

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
  frames: [
    { at: 0.2, pose: flailing(1) },
    { at: 0.45, pose: flailing(-1) },
    { at: 0.7, pose: flailing(1) },
    { at: 1.05, pose: KNEELING },
    { at: 1.5, pose: ON_HIS_SIDE },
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
];

/** Pushed within this of the way he faces (rad), he was hit from behind. */
const FROM_BEHIND = 70 * DEG;

/** How a soldier facing `facing` goes down; `down` if he was lying already. */
export function chooseFall({ cause, push, seed }: Death, facing: number, down: boolean): Fall {
  const behind = Math.abs(angleDelta(facing, push)) < FROM_BEHIND;
  const pick = (falls: readonly [Fall, ...Fall[]]): Fall => falls[seed % falls.length] ?? falls[0];
  switch (cause) {
    case 'run-over':
      return FLATTENED;
    case 'blast':
      return behind ? BLOWN_OVER : BLOWN_BACK;
    case 'shell':
      return behind ? BLOWN_OVER : KNOCKED_BACK;
    case 'burned':
      return down ? ALREADY_DOWN : BURNED;
    case 'shot':
      if (down) {
        return ALREADY_DOWN;
      }
      return behind
        ? pick([FORWARD, KNEES_THEN_FACE])
        : pick([BACKWARD, CRUMPLED, SPUN, KNEES_THEN_FACE]);
  }
}

/** The pose `age` seconds into `fall`, from the one he was hit in; `mirrored` swaps left and right. */
export function limpPose(
  fall: Fall,
  from: Readonly<Record<Joint, Angles>>,
  age: number,
  mirrored: boolean,
): Record<Joint, Angles> {
  let before: LimpPose = from;
  let since = 0;
  const { frames } = fall;
  let at = frames.findIndex((frame) => age < frame.at);
  at = at < 0 ? frames.length - 1 : at;
  const last = frames[at - 1];
  if (last !== undefined) {
    before = mirrored ? mirror(last.pose) : last.pose;
    since = last.at;
  }
  const next = frames[at];
  const after = next === undefined ? before : mirrored ? mirror(next.pose) : next.pose;
  const through = next === undefined ? 1 : clamp((age - since) / (next.at - since), 0, 1);
  // The last stretch gathers speed, as falling does; the others ease in and out.
  const eased = at === frames.length - 1 ? through ** 1.8 : through * through * (3 - 2 * through);
  const entries = (Object.keys(from) as Joint[]).map((joint): [Joint, Angles] => {
    const [p0, y0, r0] = before[joint] ?? STRAIGHT;
    const [p1, y1, r1] = after[joint] ?? STRAIGHT;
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
  return { along: thrown.far * (1 - (1 - t) ** 2), up: thrown.high * 4 * t * (1 - t) };
}

/** Seconds he lies there, then fades. */
const AFTER = { lie: 4, fade: 0.8 };

/** How solid he is `age` seconds after the hit; undefined once gone. */
export function opacityAt(fall: Fall, age: number): number | undefined {
  const down = fall.frames.at(-1)?.at ?? 0;
  const fading = (age - down - AFTER.lie) / AFTER.fade;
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
