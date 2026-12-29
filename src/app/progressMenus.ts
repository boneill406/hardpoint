import type { Unlocks } from './unlocks';

/** The summary's choices: the Garage when there is something to fit or buy. */
export function summaryItems(garage: boolean): string[] {
  return ['Restart', ...(garage ? ['Garage'] : []), 'Title'];
}

/** The summary's line about stars: what the run earned and what there is to spend. */
export function starsLine(earned: number, unlocks: Unlocks, factor = 1): string {
  const boosted = factor === 1 ? '' : ` (star booster ×${factor})`;
  return `+${earned} ★ this run${boosted} · ${unlocks.stars} ★ to spend`;
}
