import { type Angles, type FullPose, lowestOf, type Outline, placeJoints } from './rig';
import type { Joint } from './soldierBody';
import { wobble } from './LooseBody';

/** How differently (rad) two men lie after the same fall. */
const VARIETY: Partial<Record<Joint, number>> = {
  head: 0.3,
  'arm-left': 0.4,
  'arm-right': 0.4,
  'thigh-left': 0.14,
  'thigh-right': 0.14,
};
const LIMBS: Partial<Record<Joint, readonly Joint[]>> = {
  'arm-left': ['arm-left'],
  'arm-right': ['arm-right'],
  'thigh-left': ['thigh-left', 'shin-left', 'foot-left'],
  'thigh-right': ['thigh-right', 'shin-right', 'foot-right'],
};
/** Close enough to the height it was made to rest at (u), and how far to turn a limb to get there (rad). */
const REST = { near: 0.003, tries: 12, step: 0.12 };

/** `pose` as this man ends up in it: limbs a little elsewhere, but each still resting as high as it was made to. */
export function layOut(pose: FullPose, outline: Outline, seed: number): FullPose {
  let laid: Record<Joint, Angles> = { ...pose };
  for (const [joint, amount] of Object.entries(VARIETY) as [Joint, number][]) {
    const [pitch, yaw, roll] = pose[joint];
    const off = (axis: number): number => amount * wobble(seed + 0.5, joint, axis);
    const moved: Angles = [pitch + off(0) * 0.4, yaw + off(1), roll + off(2) * 0.6];
    const limb = LIMBS[joint];
    const tried = { ...laid, [joint]: moved };
    laid = limb === undefined ? tried : (rest(tried, joint, limb, pose, outline) ?? laid);
  }
  return laid;
}

/** Turns `joint` up or down until its limb is as high as in `made`; undefined if that can't be done. */
function rest(
  pose: Record<Joint, Angles>,
  joint: Joint,
  limb: readonly Joint[],
  made: FullPose,
  outline: Outline,
): Record<Joint, Angles> | undefined {
  const height = (of: FullPose): number => lowestOf(outline, placeJoints(of), limb);
  const goal = height(made);
  let best = pose;
  let off = Math.abs(height(best) - goal);
  let step = REST.step;
  for (let i = 0; i < REST.tries && off > REST.near; i++) {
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
  return off <= REST.near * 3 ? best : undefined;
}
