import type { GameMode, ModeContext, RunOutcome } from '../modes/GameMode';

/**
 * Several debug modes at once in the sandbox (the armor dummies and the
 * player respawn): each gets `start` and `update` in order. Never ends.
 */
export class ModeGroup implements GameMode {
  readonly outcome: RunOutcome | undefined = undefined;

  constructor(private readonly modes: readonly GameMode[]) {}

  start(context: ModeContext): void {
    for (const mode of this.modes) {
      mode.start(context);
    }
  }

  update(context: ModeContext): void {
    for (const mode of this.modes) {
      mode.update(context);
    }
  }
}
