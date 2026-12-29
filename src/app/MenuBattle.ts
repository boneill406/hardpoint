import { TICK_RATE } from '../sim/core/time';

/** Lengths in seconds (menu battle plan B3). */
export const MENU_BATTLE_TIMES = {
  /** Fought unseen before the picture comes up, so nobody is seen arriving. */
  opening: 8,
  rise: 1.4,
  /** The longest a battle is shown: two sides holding behind cover would never end. */
  longest: 90,
  /** After a side is gone, before the picture goes. */
  hold: 4,
  fall: 1.4,
} as const;

/** Ticks a frame during the opening: about eight times as fast as play, without holding the page up. */
const OPENING_TICKS = 12;

/** What to do with the battle this frame. */
export interface MenuBattleStep {
  /** `opening`: run `ticks` ticks; `play`: as many as the time asks for; `still`: none, drawn as it stands. */
  readonly run: 'opening' | 'play' | 'still';
  readonly ticks: number;
  /** How dark the picture is, 0 … 1. */
  readonly dark: number;
  /** This one is done: build another. */
  readonly next: boolean;
}

type Phase = 'opening' | 'rise' | 'show' | 'hold' | 'fall' | 'done';

/**
 * One battle behind the menu, from the dark to the dark (menu battle plan):
 * an opening nobody sees, the picture coming up, the fight, a moment on how it
 * ended, and the picture going. Pure: the app runs the ticks and draws.
 * `still` (low quality) holds the picture once it is up.
 */
export class MenuBattle {
  private phase: Phase = 'opening';
  private time = 0;
  private shown = 0;

  constructor(private readonly still: boolean) {}

  /** Once a frame: `ticks` run so far, and whether a side is gone. */
  step(seconds: number, ticks: number, over: boolean): MenuBattleStep {
    const { opening, rise, longest, hold, fall } = MENU_BATTLE_TIMES;
    if (this.phase === 'opening') {
      const left = opening * TICK_RATE - ticks;
      if (left > 0 && !over) {
        return { run: 'opening', ticks: Math.min(OPENING_TICKS, left), dark: 1, next: false };
      }
      this.enter('rise');
    }
    this.time += seconds;
    this.shown += seconds;
    if (this.phase === 'rise' && this.time >= rise) {
      this.enter('show');
    } else if (this.phase === 'show' && !this.still && (over || this.shown >= longest)) {
      this.enter('hold');
    } else if (this.phase === 'hold' && this.time >= hold) {
      this.enter('fall');
    } else if (this.phase === 'fall' && this.time >= fall) {
      this.enter('done');
    }
    return {
      run: this.still ? 'still' : 'play',
      ticks: 0,
      dark: this.darkness(),
      next: this.phase === 'done',
    };
  }

  private enter(phase: Phase): void {
    this.phase = phase;
    this.time = 0;
  }

  private darkness(): number {
    switch (this.phase) {
      case 'rise':
        return Math.max(0, 1 - this.time / MENU_BATTLE_TIMES.rise);
      case 'fall':
        return Math.min(1, this.time / MENU_BATTLE_TIMES.fall);
      case 'done':
      case 'opening':
        return 1;
      default:
        return 0;
    }
  }
}
