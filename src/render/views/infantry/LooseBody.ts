import { clamp } from '../../../sim/core/scalar';
import type { DeathCause } from './deaths';
import { type Angles, type FullPose, lowestOf, type Outline, placeOn } from './rig';
import { type Joint, JOINTS } from './soldierBody';

/** How loosely a joint follows the fall: how quickly it swings (Hz), how soon that dies out (1: no overshoot), and how far off it may be (rad). */
interface Slack {
  readonly swing: number;
  readonly damping: number;
  readonly limit: number;
}

const NECK: Slack = { swing: 3, damping: 0.4, limit: 0.5 };
const ARM: Slack = { swing: 2.6, damping: 0.38, limit: 0.8 };
/** Elbows and wrists go loose too (soldier models M3c): a dead man's forearms drape. */
const ELBOW: Slack = { swing: 3, damping: 0.35, limit: 0.6 };
const WRIST: Slack = { swing: 4, damping: 0.4, limit: 0.5 };
const HIP: Slack = { swing: 4, damping: 0.5, limit: 0.35 };
const KNEE: Slack = { swing: 3.6, damping: 0.45, limit: 0.5 };
/** The trunk stays close to the fall as made: it decides how the whole of him lies. */
const SLACK: Partial<Record<Joint, Slack>> = {
  chest: { swing: 5, damping: 0.55, limit: 0.22 },
  head: NECK,
  'arm-left': ARM,
  'arm-right': ARM,
  'forearm-left': ELBOW,
  'forearm-right': ELBOW,
  'hand-left': WRIST,
  'hand-right': WRIST,
  'thigh-left': HIP,
  'thigh-right': HIP,
  'shin-left': KNEE,
  'shin-right': KNEE,
  'foot-left': KNEE,
  'foot-right': KNEE,
};

/** How hard the hit jerks his joints (rad/s); a ragdoll's parts start turning as fast. */
export const JERK: Readonly<Record<DeathCause, number>> = {
  shot: 5,
  shell: 9,
  blast: 11,
  'run-over': 8,
  burned: 0,
};
/** Knees bend one way, and only so far (rad). */
const KNEE_BEND = { least: 0, most: 2.5 };
/** Limbs that meet the floor separately, from the trunk out. */
const CHAINS: readonly (readonly Joint[])[] = [
  ['chest', 'head'],
  ['arm-left', 'forearm-left', 'hand-left'],
  ['arm-right', 'forearm-right', 'hand-right'],
  ['thigh-left', 'shin-left', 'foot-left'],
  ['thigh-right', 'shin-right', 'foot-right'],
];
/** Let go of a limb in this many steps until it is clear of the floor; it bounces back this much of its speed. */
const CONTACT = { steps: 4, bounce: 0.25, sink: 0.004 };
const STEP = 1 / 120;

type Triple = [number, number, number];

/**
 * A ragdoll on a short leash: a hand-made fall says where each joint should
 * be, and each follows on a spring, so limbs trail behind, whip past and
 * settle, but never bend further off the fall than `SLACK` allows. No limb
 * swings into the floor. He always ends up as the fall lays him.
 */
export class LooseBody {
  private readonly now: Record<Joint, Triple>;
  private readonly speed: Record<Joint, Triple>;

  constructor(
    from: FullPose,
    private readonly outline: Outline,
    cause: DeathCause,
    seed: number,
  ) {
    const each = (angles: (joint: Joint) => Triple): Record<Joint, Triple> =>
      Object.fromEntries(JOINTS.map((joint) => [joint, angles(joint)])) as Record<Joint, Triple>;
    this.now = each((joint) => [...from[joint]]);
    const jerk = JERK[cause];
    this.speed = each((joint) =>
      SLACK[joint] === undefined
        ? [0, 0, 0]
        : ([0, 1, 2].map((axis) => jerk * wobble(seed, joint, axis)) as Triple),
    );
  }

  /** `seconds` on, with the fall now at `target`. */
  follow(target: FullPose, seconds: number): FullPose {
    const steps = Math.max(1, Math.ceil(seconds / STEP));
    for (const joint of JOINTS) {
      const slack = SLACK[joint];
      if (slack === undefined) {
        this.now[joint] = [...target[joint]];
        continue;
      }
      for (let i = 0; i < steps; i++) {
        this.swing(joint, slack, target[joint], seconds / steps);
      }
    }
    this.keepOffFloor(target);
    return this.now;
  }

  private swing(joint: Joint, { swing, damping, limit }: Slack, to: Angles, dt: number): void {
    const rate = 2 * Math.PI * swing;
    const at = this.now[joint];
    const speed = this.speed[joint];
    for (const axis of AXES) {
      speed[axis] += (rate * rate * (to[axis] - at[axis]) - 2 * damping * rate * speed[axis]) * dt;
      const next = at[axis] + speed[axis] * dt;
      at[axis] = clamp(next, to[axis] - limit, to[axis] + limit);
      if (at[axis] !== next) {
        speed[axis] = 0;
      }
    }
    if (joint.startsWith('shin')) {
      at[0] = clamp(at[0], Math.min(KNEE_BEND.least, to[0]), KNEE_BEND.most);
    }
  }

  /** The fall as made rests on the floor: a limb that swings below that is brought back toward it, and bounces. */
  private keepOffFloor(target: FullPose): void {
    const floor = lowestOf(this.outline, placeOn(this.outline, target), BODY) - CONTACT.sink;
    for (const chain of CHAINS) {
      for (let step = 0; step < CONTACT.steps; step++) {
        if (lowestOf(this.outline, placeOn(this.outline, this.now), chain) >= floor) {
          break;
        }
        const keep = 1 - 1 / (CONTACT.steps - step);
        for (const joint of chain) {
          for (const axis of AXES) {
            const to = target[joint][axis];
            this.now[joint][axis] = to + (this.now[joint][axis] - to) * keep;
            this.speed[joint][axis] *= step === 0 ? -CONTACT.bounce : 1;
          }
        }
      }
    }
  }
}

const AXES = [0, 1, 2] as const;
/** All of him but his gun: he drops it as he dies (`DroppedGun`), so it holds nothing off the floor. */
const BODY: readonly Joint[] = JOINTS.filter((joint) => joint !== 'gun');

/** -1 … 1, the same for the same man: how this joint takes the hit. */
export function wobble(seed: number, joint: Joint, axis: number): number {
  const n = Math.sin(seed * 12.9898 + JOINTS.indexOf(joint) * 78.233 + axis * 37.719) * 43758.5453;
  return (n - Math.floor(n)) * 2 - 1;
}
