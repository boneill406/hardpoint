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
 * The enemy the assist locks onto (P6): the visible one nearest the aim line
 * within the cone and range, or none. The crosshair sits on it and lobbed
 * shots land on it.
 */
export function assistTarget<T extends AssistTarget>(
  aimHeading: number,
  from: Vec2,
  targets: readonly T[],
  def: AimAssistDef,
): T | undefined {
  let best: { readonly target: T; readonly delta: number } | undefined;
  for (const target of targets) {
    const offset = target.position.sub(from);
    if (!target.visible || offset.length() > def.range || offset.length() === 0) {
      continue;
    }
    const delta = angleDelta(aimHeading, offset.heading());
    if (
      Math.abs(delta) <= def.cone &&
      (best === undefined || Math.abs(delta) < Math.abs(best.delta))
    ) {
      best = { target, delta };
    }
  }
  return best?.target;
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
  const target = assistTarget(aimHeading, from, targets, def);
  if (target === undefined) {
    return 0;
  }
  const best = angleDelta(aimHeading, target.position.sub(from).heading());
  const maxStep = def.pullRate * Math.max(0, frameSeconds);
  return Math.max(-maxStep, Math.min(maxStep, best));
}
