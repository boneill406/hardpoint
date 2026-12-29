import type { WeaponSlot } from '../sim/vehicles/VehicleDef';
import { BOOST_CAP, boostById, BOOSTS } from '../sim/defs/boosts';
import { STARTING_WEAPONS, WEAPON_COSTS, WEAPON_LINES } from '../sim/defs/unlocks';
import { WEAPONS } from '../sim/defs/weapons';
import type { MenuCard, MenuContent, MenuDetails } from '../ui/MenuScreen';
import { boostCount, type Unlocks } from './unlocks';
import { isDeployable } from './weaponChoice';
import { weaponStats, weaponTraits } from './weaponStats';

/** What a choice in the Store asks the app to do. */
export type StoreAction =
  | { readonly kind: 'none' }
  | { readonly kind: 'buyWeapon' | 'buyBoost' | 'try'; readonly id: string }
  | { readonly kind: 'leave' };

/** What the Store needs from the app: the save as it stands, and the pictures. */
export interface StoreLook {
  readonly unlocks: () => Unlocks;
  /** Image URLs. */
  readonly weaponPicture: (id: string) => string;
  readonly boostPicture: (id: string) => string;
}

/** Weapon ids, the starting ones first, then by price as `WEAPON_COSTS` lists them. */
const WEAPON_IDS: readonly string[] = [...STARTING_WEAPONS, ...Object.keys(WEAPON_COSTS)];

/** The mount a weapon is made for: small guns ride beside the main one, deployables at the back. */
export function mountOf(id: string): WeaponSlot {
  const def = WEAPONS[id];
  if (def !== undefined && isDeployable(def)) {
    return 'utility';
  }
  return def?.size === 'small' ? 'secondary' : 'primary';
}

/** The Store's tabs, by mount; the boosts last. */
const TABS: readonly { readonly name: string; readonly ids: readonly string[] }[] = [
  ...(['primary', 'secondary', 'utility'] as const).map((slot) => ({
    name: slot,
    ids: WEAPON_IDS.filter((id) => mountOf(id) === slot),
  })),
  { name: 'boosts', ids: BOOSTS.map(({ id }) => id) },
];
const BOOSTS_TAB = TABS.length - 1;

/** Cards across. */
const COLUMNS = 5;
const NONE: StoreAction = { kind: 'none' };
export const STORE_BACK = 'Back';
export const TRY_IT = 'Try it';

/**
 * The Store (garage plan step 3): a tab of cards for each mount and one for
 * the boosts, the highlighted card's numbers beside them; choosing a card
 * opens its own page, to buy it or try it. Pure, like `TitleMenus`: the app
 * shows `content` and carries out what a choice returns.
 */
export class StoreMenus {
  private tab = 0;
  /** The card whose page is open. */
  private open: string | undefined;

  constructor(
    private readonly look: StoreLook,
    /** Whether Try it can leave for the sandbox (not from a co-op lobby). */
    private readonly canTry: boolean,
  ) {}

  /** Opened anew: on its first tab. */
  reset(): void {
    this.tab = 0;
    this.open = undefined;
  }

  /** Straight to a weapon's page (back from trying it). */
  show(id: string): void {
    const tab = TABS.findIndex(({ ids }) => ids.includes(id));
    this.tab = Math.max(0, tab);
    this.open = tab < 0 ? undefined : id;
  }

  turnTo(tab: number): void {
    this.tab = tab;
    this.open = undefined;
  }

  content(selected?: number): MenuContent {
    const { stars } = this.look.unlocks();
    if (this.open !== undefined) {
      return this.page(this.open, stars, selected);
    }
    const ids = this.ids();
    return {
      title: 'STORE',
      lines: [
        `${stars} ★ to spend`,
        this.tab === BOOSTS_TAB
          ? 'One a match, chosen on the loadout screen; spent when the run starts'
          : 'Stars: a room taken, five waves cleared, 25 kills, +3 for a win',
      ],
      tabs: { names: TABS.map(({ name }) => name), selected: this.tab },
      items: [...ids.map((id) => this.card(id, stars)), STORE_BACK],
      details: ids.map((id) => this.details(id)),
      columns: COLUMNS,
      selected: selected ?? 0,
    };
  }

  /** Enter, or a click, on item `index`. */
  choose(index: number): StoreAction {
    if (this.open === undefined) {
      const id = this.ids()[index];
      if (id === undefined) {
        return { kind: 'leave' };
      }
      this.open = id;
      return NONE;
    }
    const id = this.open;
    const item = this.pageItems(id, this.look.unlocks().stars)[index];
    if (item === STORE_BACK) {
      this.open = undefined;
      return NONE;
    }
    if (item === TRY_IT) {
      return { kind: 'try', id };
    }
    return { kind: boostById(id) === undefined ? 'buyWeapon' : 'buyBoost', id };
  }

  /** Esc or B: from a card's page to the cards, from them out. */
  back(): StoreAction {
    if (this.open === undefined) {
      return { kind: 'leave' };
    }
    this.open = undefined;
    return NONE;
  }

  /** The card a page was opened from, to highlight it again; undefined on the cards. */
  get openIndex(): number | undefined {
    return this.open === undefined ? undefined : this.ids().indexOf(this.open);
  }

  private ids(): readonly string[] {
    return TABS[this.tab]?.ids ?? [];
  }

  private card(id: string, stars: number): MenuCard {
    const picture = this.picture(id);
    const label = this.nameOf(id);
    if (this.isFull(id)) {
      const note = boostById(id) === undefined ? 'Yours' : `${BOOST_CAP} held`;
      return { label, picture, note, state: 'owned' };
    }
    const price = priceOf(id);
    const held = boostCount(this.look.unlocks(), id);
    const note = `${price} ★${held > 0 ? ` · ${held} held` : ''}`;
    return { label, picture, note, ...(price > stars ? { state: 'short' as const } : {}) };
  }

  private page(id: string, stars: number, selected: number | undefined): MenuContent {
    const boost = boostById(id) !== undefined;
    const price = priceOf(id);
    const full = this.isFull(id);
    const line = full
      ? boost
        ? `You hold ${BOOST_CAP}, the most of one boost`
        : 'Yours: choose it on the loadout screen'
      : price <= stars
        ? `${stars} ★ to spend · ${stars - price} ★ left after it`
        : `${stars} ★ to spend · it costs ${price} ★`;
    return {
      title: 'STORE',
      lines: [line],
      items: this.pageItems(id, stars),
      details: this.pageItems(id, stars).map(() => this.details(id)),
      selected: selected ?? 0,
    };
  }

  private pageItems(id: string, stars: number): string[] {
    const price = priceOf(id);
    const buy = this.isFull(id)
      ? []
      : [price <= stars ? `Buy · ${price} ★` : `Needs ${price - stars} ★ more`];
    const tryIt = this.canTry && boostById(id) === undefined ? [TRY_IT] : [];
    return [...buy, ...tryIt, STORE_BACK];
  }

  /** Bought already, or as many held as there may be. */
  private isFull(id: string): boolean {
    const unlocks = this.look.unlocks();
    return boostById(id) === undefined
      ? STARTING_WEAPONS.includes(id) || unlocks.bought.includes(id)
      : boostCount(unlocks, id) >= BOOST_CAP;
  }

  private nameOf(id: string): string {
    return boostById(id)?.name ?? WEAPONS[id]?.name ?? id;
  }

  private picture(id: string): string {
    return boostById(id) === undefined ? this.look.weaponPicture(id) : this.look.boostPicture(id);
  }

  private details(id: string): MenuDetails {
    const boost = boostById(id);
    const def = WEAPONS[id];
    const base = { title: this.nameOf(id), picture: this.picture(id) };
    if (boost !== undefined || def === undefined) {
      return { ...base, ...(boost === undefined ? {} : { text: boost.text }) };
    }
    return weaponDetails(id, base.picture);
  }
}

/** A weapon as a details panel shows it. */
export function weaponDetails(id: string, picture: string): MenuDetails {
  const def = WEAPONS[id];
  const text = WEAPON_LINES[id];
  return {
    title: def?.name ?? id,
    picture,
    ...(text === undefined ? {} : { text }),
    ...(def === undefined ? {} : { stats: weaponStats(def), traits: weaponTraits(def) }),
  };
}

function priceOf(id: string): number {
  return boostById(id)?.price ?? WEAPON_COSTS[id] ?? 0;
}
