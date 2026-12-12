/**
 * How a deployed sentry picks and shoots targets (walker spike), as data
 * (CLAUDE.md rule 8). Values live in `src/sim/defs/ai.ts`.
 */
export interface SentryAiDef {
  /** Seconds after it's set down before it aims or fires: it lands folded and unfolds (whole ticks). */
  readonly setupSeconds: number;
  /** It only shoots enemies this close (u). */
  readonly range: number;
  /** Fires when the turret is within this of the target (rad). */
  readonly turretTolerance: number;
  /** Half-width (u) of the line checked for allies before each shot: the round plus its spread. */
  readonly allyCheckRadius: number;
}
