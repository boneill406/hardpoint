import { WEAPONS } from '../sim/defs/weapons';
import { WEAPON_COSTS, WEAPON_LINES } from '../sim/defs/unlocks';
import { BOOST_CAP, boostById, BOOSTS } from '../sim/defs/boosts';
import type { MenuChoice, MenuContent } from '../ui/MenuScreen';
import { boostCount, heldBoosts, type Unlocks } from './unlocks';

/** The weapons on the unlock screen, top to bottom: cheapest first, as `WEAPON_COSTS` lists them. */
export const UNLOCK_ORDER: readonly string[] = Object.keys(WEAPON_COSTS);

/** The unlock screen's last item. */
export const UNLOCKS_BACK = 'Back';

/** The weapons page's way to the boosts (boosts plan), just before Back. */
export const STORE_BOOSTS = 'Boosts ▸';

/**
 * The store (campaign plan D8; the unlock screen until the menus plan): each weapon with its price, or
 * "Unlocked", and a line on what the highlighted one does; Enter or a click buys the highlighted one if the stars cover it.
 */
export function unlocksMenu(unlocks: Unlocks, selected = 0): MenuContent {
  const rows = UNLOCK_ORDER.map((id) => {
    const name = WEAPONS[id]?.name ?? id;
    return unlocks.bought.includes(id) ? `${name} ✓` : `${name} · ${WEAPON_COSTS[id] ?? 0} ★`;
  });
  return {
    title: 'STORE',
    lines: [
      `${unlocks.stars} ★ to spend · Enter buys`,
      'Stars: a room taken, five waves cleared, 25 kills, +3 for a win',
    ],
    items: [...rows, STORE_BOOSTS, UNLOCKS_BACK],
    hints: [...UNLOCK_ORDER.map((id) => WEAPON_LINES[id]), 'One-use boosts for a single match'],
    selected,
    columnLength: UNLOCK_COLUMN,
  };
}

/** How many items a column of the unlock screen holds, so all twenty weapons fit on screen. */
const UNLOCK_COLUMN = 8;

/** How many a column of the boosts page holds. */
const BOOST_COLUMN = 7;

/**
 * The store's boosts (boosts plan): each with its price and how many are
 * held, and a line on the highlighted one; Enter buys one, up to `BOOST_CAP`.
 */
export function boostsMenu(unlocks: Unlocks, selected = 0): MenuContent {
  const rows = BOOSTS.map((boost) => {
    const held = boostCount(unlocks, boost.id);
    const owned = held === 0 ? '' : ` · ${held}/${BOOST_CAP}`;
    return `${boost.name} · ${boost.price} ★${owned}`;
  });
  return {
    title: 'BOOSTS',
    lines: [
      `${unlocks.stars} ★ to spend · Enter buys one`,
      'One a match, chosen on the loadout screen; spent when the run starts',
    ],
    items: [...rows, UNLOCKS_BACK],
    hints: BOOSTS.map((boost) => boost.text),
    selected,
    columnLength: BOOST_COLUMN,
  };
}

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
