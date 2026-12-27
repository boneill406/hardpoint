import { WEAPONS } from '../sim/defs/weapons';
import { WEAPON_COSTS } from '../sim/defs/unlocks';
import type { MenuContent } from '../ui/MenuScreen';
import type { Unlocks } from './unlocks';

/** The weapons on the unlock screen, top to bottom: cheapest first, as `WEAPON_COSTS` lists them. */
export const UNLOCK_ORDER: readonly string[] = Object.keys(WEAPON_COSTS);

/** The unlock screen's last item. */
export const UNLOCKS_BACK = 'Back';

/**
 * The unlock screen (campaign plan D8): each weapon with its price, or
 * "Unlocked"; Enter or a click buys the highlighted one if the stars cover it.
 */
export function unlocksMenu(unlocks: Unlocks, selected = 0): MenuContent {
  const rows = UNLOCK_ORDER.map((id) => {
    const name = WEAPONS[id]?.name ?? id;
    return unlocks.bought.includes(id) ? `${name} ✓` : `${name} · ${WEAPON_COSTS[id] ?? 0} ★`;
  });
  return {
    title: 'UNLOCKS',
    lines: [
      `${unlocks.stars} ★ to spend · Enter buys`,
      'Stars: a room taken, five waves cleared, 25 kills, +3 for a win',
    ],
    items: [...rows, UNLOCKS_BACK],
    selected,
    columnLength: UNLOCK_COLUMN,
  };
}

/** How many weapons a column of the unlock screen holds, so all twenty fit on screen. */
const UNLOCK_COLUMN = 7;

/** The title screen's choices; with weapons to choose, Start leads to the loadout. */
export const TITLE_ITEMS = ['Start', 'Unlocks'] as const;

/** The summary's choices: Loadout when there are weapons to choose, Unlocks when the run can earn stars. */
export function summaryItems(loadout: boolean, unlocks: boolean): string[] {
  return ['Restart', ...(loadout ? ['Loadout'] : []), ...(unlocks ? ['Unlocks'] : []), 'Title'];
}

/** The summary's line about stars: what the run earned and what there is to spend. */
export function starsLine(earned: number, unlocks: Unlocks): string {
  return `+${earned} ★ this run · ${unlocks.stars} ★ to spend`;
}
