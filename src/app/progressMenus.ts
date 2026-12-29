import { boostById } from '../sim/defs/boosts';
import type { MenuChoice } from '../ui/MenuScreen';
import { boostCount, heldBoosts, type Unlocks } from './unlocks';

/** The loadout's Boost row: the boost chosen, with how many are held, or None. */
export function boostChoice(unlocks: Unlocks, chosen: string | undefined): MenuChoice {
  const boost = chosen === undefined ? undefined : boostById(chosen);
  const held = chosen === undefined ? 0 : boostCount(unlocks, chosen);
  return {
    label: 'Boost',
    value: boost === undefined || held === 0 ? 'None' : `${boost.name} (${held})`,
  };
}

/** The boost after `current` (None, then each held, round), `step` along. */
export function nextBoost(
  unlocks: Unlocks,
  current: string | undefined,
  step: 1 | -1,
): string | undefined {
  const choices = [undefined, ...heldBoosts(unlocks)];
  const at = Math.max(0, choices.indexOf(current));
  return choices[(at + step + choices.length) % choices.length];
}

/** The summary's choices: Loadout when there are weapons to choose, the Store when the run can earn stars. */
export function summaryItems(loadout: boolean, store: boolean): string[] {
  return ['Restart', ...(loadout ? ['Loadout'] : []), ...(store ? ['Store'] : []), 'Title'];
}

/** The summary's line about stars: what the run earned and what there is to spend. */
export function starsLine(earned: number, unlocks: Unlocks, factor = 1): string {
  const boosted = factor === 1 ? '' : ` (star booster ×${factor})`;
  return `+${earned} ★ this run${boosted} · ${unlocks.stars} ★ to spend`;
}
