import type { Vec2 } from '../../core/Vec2';
import type { Controller } from './Controller';

/** GDD §5 behavior states; `circle` is the scout's; `blind` while smoke hides its target (P69); `pinned` a squad driven over; `peek` a soldier leaning out from a corner; `throw` a sergeant winding up to throw a grenade (P3); `idle` when there is nobody to fight. */
export type AiState =
  | 'advance'
  | 'engage'
  | 'cover'
  | 'reposition'
  | 'blind'
  | 'circle'
  | 'pinned'
  | 'peek'
  | 'throw'
  | 'idle';

/** What the `?ai=on` view draws, and the soak runs check. Read-only; nothing in the sim reads it. */
export interface AiDebug {
  readonly state: AiState;
  readonly spot: Vec2 | undefined;
  readonly path: readonly Vec2[];
  /** On target, but holding fire because an ally is in the line of fire (M4-6). */
  readonly allyInLine: boolean;
}

/** An enemy's controller, whichever kind. */
export interface EnemyController extends Controller {
  readonly debug: AiDebug;
}

/** The debug snapshot of an enemy's controller; undefined for a player's, a sentry's or a script. */
export function aiDebugOf(controller: Controller): AiDebug | undefined {
  return 'debug' in controller ? (controller as EnemyController).debug : undefined;
}
