import { type Angles, type FullPose, lowestOf, type Outline, placeOn } from './rig';
import { type Joint, JOINTS, UPPER_ARM_RADIUS } from './soldierBody';
import { wobble } from './LooseBody';

/** How differently (rad) two men lie after the same fall. */
const VARIETY: Partial<Record<Joint, number>> = {
  head: 0.3,
  'arm-left': 0.4,
  'arm-right': 0.4,
  'thigh-left': 0.14,
  'thigh-right': 0.14,
};
/** Each arm from the shoulder: upper arm, forearm and hand (soldier models M3c). */
const ARM_CHAINS = {
  'arm-left': ['arm-left', 'forearm-left', 'hand-left'],
  'arm-right': ['arm-right', 'forearm-right', 'hand-right'],
} as const satisfies Record<string, readonly Joint[]>;
const LIMBS: Partial<Record<Joint, readonly Joint[]>> = {
  ...ARM_CHAINS,
  'thigh-left': ['thigh-left', 'shin-left', 'foot-left'],
  'thigh-right': ['thigh-right', 'shin-right', 'foot-right'],
};
/** Close enough to the height it was made to rest at (u), and how far to turn a limb to get there (rad). */
const REST = { near: 0.003, tries: 12, step: 0.12 };
/** Turns (rad) tried at the shoulder to get an arm up off the floor: every step this far apart, up to `most` either way. */
const LIFT = { step: 0.15, most: 1.65 };

/** Everything of him a dead man's arms may not hold up: all but the arms, and the gun he has dropped. */
const REST_OF_HIM: readonly Joint[] = JOINTS.filter(
  (joint) =>
    joint !== 'gun' && !Object.values(ARM_CHAINS).some((chain) => chain.includes(joint as never)),
);
/** His body without arms or legs. Lying, this is what rests on the floor. */
const TRUNK: readonly Joint[] = ['body', 'pelvis', 'chest', 'arms', 'head'];
/** His trunk within this (u) of the lowest of the rest of him, he is lying, not kneeling or sitting. */
const LYING = 0.25;
const ARMS = ['arm-left', 'arm-right'] as const;

/** `pose` as this man ends up in it: limbs a little elsewhere, but each still resting as high as it was made to. */
export function layOut(pose: FullPose, outline: Outline, seed: number): FullPose {
  let laid: Record<Joint, Angles> = { ...pose };
  for (const [joint, amount] of Object.entries(VARIETY) as [Joint, number][]) {
    const [pitch, yaw, roll] = pose[joint];
    const off = (axis: number): number => amount * wobble(seed + 0.5, joint, axis);
    const moved: Angles = [pitch + off(0) * 0.4, yaw + off(1), roll + off(2) * 0.6];
    const limb = LIMBS[joint];
    const tried = { ...laid, [joint]: moved };
    if (limb === undefined) {
      laid = tried;
      continue;
    }
    const goal = lowestOf(outline, placeOn(outline, pose), limb);
    const rested = rest(tried, joint, limb, goal, outline, REST);
    laid = rested.off <= REST.near * 3 ? rested.pose : laid;
  }
  return laid;
}

/**
 * A dead man's arms don't hold him up (P1): an arm reaching below the rest of
 * him is turned at the shoulder until it lies on the same floor. Falls are
 * made for one side and mirrored for the other, and his arms aren't mirror
 * images (each holds the gun its own way), so a mirrored fall can put a hand
 * under him; the floor he rests on is then that hand, and he floats. Lying,
 * the floor is his trunk's, not his legs': an arm under his chest would prop
 * it up while his legs lie flat (Brendan's screenshots, 2026-12-18).
 */
export function limpArms(pose: FullPose, outline: Outline): FullPose {
  let laid = pose;
  for (const arm of ARMS) {
    const placed = placeOn(outline, laid);
    // On his side he lies on his shoulder, which no turn of the arm lifts.
    const shoulder = (placed.get(arm)?.getTranslation().y ?? 0) - UPPER_ARM_RADIUS;
    const trunk = lowestOf(outline, placed, TRUNK);
    const whole = lowestOf(outline, placed, REST_OF_HIM);
    const floor = Math.min(trunk - whole <= LYING ? trunk : whole, shoulder);
    if (lowestOf(outline, placed, ARM_CHAINS[arm]) < floor - REST.near) {
      const clear = leastTurnClear(laid, arm, floor, outline);
      laid = rest(clear, arm, ARM_CHAINS[arm], floor, outline, REST).pose;
    }
  }
  return laid;
}

/**
 * The smallest turn of `arm` at the shoulder that keeps all of it above
 * `floor`. A step at a time can stall (a bent arm's elbow and hand trade
 * places as the lowest point), so every turn on a coarse grid is tried.
 */
function leastTurnClear(
  pose: FullPose,
  arm: (typeof ARMS)[number],
  floor: number,
  outline: Outline,
): FullPose {
  const [pitch, yaw, roll] = pose[arm];
  const count = Math.round(LIFT.most / LIFT.step);
  let best = pose;
  let least = Number.POSITIVE_INFINITY;
  for (let i = -count; i <= count; i++) {
    for (let j = -count; j <= count; j++) {
      const turn = Math.hypot(i, j) * LIFT.step;
      if (turn >= least) {
        continue;
      }
      const turned: Angles = [pitch + i * LIFT.step, yaw, roll + j * LIFT.step];
      const next = { ...pose, [arm]: turned };
      if (lowestOf(outline, placeOn(outline, next), ARM_CHAINS[arm]) >= floor) {
        best = next;
        least = turn;
      }
    }
  }
  return best;
}

/** Turns `joint` up or down until its limb rests at `goal` (u): the nearest it gets, and how far off that is. */
function rest(
  pose: FullPose,
  joint: Joint,
  limb: readonly Joint[],
  goal: number,
  outline: Outline,
  search: typeof REST,
): { readonly pose: FullPose; readonly off: number } {
  const height = (of: FullPose): number => lowestOf(outline, placeOn(outline, of), limb);
  let best = pose;
  let off = Math.abs(height(best) - goal);
  let step = search.step;
  for (let i = 0; i < search.tries && off > search.near; i++) {
    const [pitch, yaw, roll] = best[joint];
    const options = (
      [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const
    ).map(([p, r]) => {
      const turned: Angles = [pitch + p * step, yaw, roll + r * step];
      const next = { ...best, [joint]: turned };
      return { next, off: Math.abs(height(next) - goal) };
    });
    const nearest = options.reduce((a, b) => (b.off < a.off ? b : a));
    if (nearest.off < off) {
      best = nearest.next;
      off = nearest.off;
    } else {
      step /= 2;
    }
  }
  return { pose: best, off };
}
