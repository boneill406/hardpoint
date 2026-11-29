import { angleDelta } from '../sim/core/angles';
import type { Vec2 } from '../sim/core/Vec2';

/** Tuning for controller aim assist (`AIM_ASSIST` in bindings.ts). */
export interface AimAssistDef {
  /** Only enemies within this angle of the aim (rad) pull it. */
  readonly cone: number;
  /** ...and within this distance (u). */
  readonly range: number;
  /** Fastest the pull turns the aim (rad/s): well under the stick's own rate, so you can always pull away. */
  readonly pullRate: number;
}

/** An enemy the assist may pull toward. */
export interface AssistTarget {
  readonly position: Vec2;
  /** In line of sight: an enemy behind cover never pulls the aim. */
  readonly visible: boolean;
}

/**
 * Controller aim assist (M5-8, Brendan: "hard to track an enemy"): how far
 * (rad, signed) to turn the aim this frame toward the visible enemy nearest
 * the aim line, if one is within the cone and range. Because the pull keeps
 * acting as the enemy moves, it helps you stay on a moving target. Pure,
 * unit-tested; the mouse never uses it.
 */
export function aimAssistTurn(
  aimHeading: number,
  from: Vec2,
  targets: readonly AssistTarget[],
  def: AimAssistDef,
  frameSeconds: number,
): number {
  let best: number | undefined;
  for (const target of targets) {
    const offset = target.position.sub(from);
    if (!target.visible || offset.length() > def.range || offset.length() === 0) {
      continue;
    }
    const delta = angleDelta(aimHeading, offset.heading());
    if (Math.abs(delta) <= def.cone && (best === undefined || Math.abs(delta) < Math.abs(best))) {
      best = delta;
    }
  }
  if (best === undefined) {
    return 0;
  }
  const maxStep = def.pullRate * Math.max(0, frameSeconds);
  return Math.max(-maxStep, Math.min(maxStep, best));
}
