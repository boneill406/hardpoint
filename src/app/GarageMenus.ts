import type { VehicleDef, WeaponSlot } from '../sim/vehicles/VehicleDef';
import { BOOST_CAP, boostById, BOOSTS } from '../sim/defs/boosts';
import { STARTING_WEAPONS, WEAPON_COSTS, WEAPON_LINES } from '../sim/defs/unlocks';
import { WEAPONS } from '../sim/defs/weapons';
import type { MenuCard, MenuContent, MenuDetails } from '../ui/MenuScreen';
import { vehicleLabel } from './knownVehicles';
import { boostCount, type Unlocks } from './unlocks';
import { vehicleStats, vehicleTraits } from './vehicleStats';
import { isDeployable, slotsOn, type WeaponChoice } from './weaponChoice';
import { weaponStats, weaponTraits } from './weaponStats';

/** What a choice in the garage asks the app to do. */
export type GarageAction =
  | { readonly kind: 'none' }
  /** Fit a weapon you have. */
  | { readonly kind: 'fit'; readonly slot: WeaponSlot; readonly id: string }
  /** Buy a weapon and fit it. */
  | { readonly kind: 'buyWeapon'; readonly slot: WeaponSlot; readonly id: string }
  | { readonly kind: 'buyBoost'; readonly id: string }
  /** Take this boost into the next match; undefined: none. */
  | { readonly kind: 'takeBoost'; readonly id: string | undefined }
  | { readonly kind: 'try'; readonly id: string }
  /** The last item: start the match, or leave. */
  | { readonly kind: 'done' }
  | { readonly kind: 'leave' };

/** What the garage reads of the app: the saves as they stand, and the pictures. */
export interface GarageLook {
  readonly unlocks: () => Unlocks;
  readonly vehicle: () => VehicleDef;
  /** What is fitted, by slot. */
  readonly fitted: () => WeaponChoice;
  /** The boost chosen for the next match. */
  readonly boost: () => string | undefined;
  /** The playground: every weapon is yours. */
  readonly everything: boolean;
  /** Image URLs. */
  readonly weaponPicture: (id: string) => string;
  readonly boostPicture: (id: string) => string;
  readonly vehiclePicture: (def: VehicleDef) => string;
}

/** Weapon ids, the starting ones first, then by price as `WEAPON_COSTS` lists them. */
const WEAPON_IDS: readonly string[] = [...STARTING_WEAPONS, ...Object.keys(WEAPON_COSTS)];
const SLOTS: readonly WeaponSlot[] = ['primary', 'secondary', 'utility'];

/** The mount a weapon is made for: small guns ride beside the main one, deployables at the back. */
export function mountOf(id: string): WeaponSlot {
  const def = WEAPONS[id];
  if (def !== undefined && isDeployable(def)) {
    return 'utility';
  }
  return def?.size === 'small' ? 'secondary' : 'primary';
}

type Tab = 'garage' | WeaponSlot | 'boosts';

/** Cards across. */
const COLUMNS = 5;
const NONE: GarageAction = { kind: 'none' };
const BACK = 'Back';
const TRY_IT = 'Try it';
const TAKE = 'Take one into the next match';
const LEAVE_OUT = 'Leave it out';

/**
 * The garage (garage plan step 4), which replaced the Store and the Loadout:
 * your vehicle with what is on each mount, and a tab of cards for each mount
 * and the boosts, where a weapon you have is fitted and one you haven't is
 * bought. Pure, like `TitleMenus`: the app shows `content` and carries out
 * what a choice returns.
 */
export class GarageMenus {
  private tab: Tab = 'garage';
  /** The card whose page is open. */
  private open: string | undefined;
  /** The first tab's last item: Start before a match, else Back. */
  private last = BACK;

  constructor(
    private readonly look: GarageLook,
    /** Whether Try it can leave for the sandbox (not from a co-op lobby). */
    private readonly canTry: boolean,
  ) {}

  /** Opened anew, on your vehicle, with this for its last item. */
  enter(last = BACK): void {
    this.tab = 'garage';
    this.open = undefined;
    this.last = last;
  }

  /** Straight to a weapon's page (back from trying it). */
  show(id: string): void {
    this.tab = mountOf(id);
    this.open = id;
  }

  turnTo(tab: number): void {
    this.tab = this.tabs()[tab] ?? 'garage';
    this.open = undefined;
  }

  content(selected?: number): MenuContent {
    if (this.open !== undefined) {
      return this.page(this.open, selected);
    }
    const tabs = { names: this.tabs(), selected: this.tabs().indexOf(this.tab) };
    if (this.tab === 'garage') {
      return this.overview(tabs, selected);
    }
    const ids = this.ids();
    const current = this.tab === 'boosts' ? this.look.boost() : this.look.fitted()[this.tab];
    return {
      title: 'GARAGE',
      tabs,
      lines: [
        this.starsLine(),
        this.tab === 'boosts'
          ? 'One a match, spent when it starts · wave survival and the campaign'
          : 'Stars: a room taken, five waves cleared, 25 kills, +3 for a win',
      ],
      items: [...ids.map((id) => this.card(id)), BACK],
      details: ids.map((id) => this.details(id)),
      columns: COLUMNS,
      selected: selected ?? Math.max(0, ids.indexOf(current ?? '')),
    };
  }

  /** Enter, or a click, on item `index`. */
  choose(index: number): GarageAction {
    if (this.open !== undefined) {
      return this.chooseOnPage(this.open, index);
    }
    if (this.tab === 'garage') {
      const tab = this.tabs()[index + 1]; // the cards are the other tabs, in order
      if (tab === undefined) {
        return { kind: 'done' };
      }
      this.tab = tab;
      return NONE;
    }
    const id = this.ids()[index];
    if (id === undefined) {
      this.tab = 'garage';
      return NONE;
    }
    if (this.tab !== 'boosts' && this.isYours(id) && this.look.fitted()[this.tab] !== id) {
      return { kind: 'fit', slot: this.tab, id };
    }
    this.open = id;
    return NONE;
  }

  /** Esc or B: from a card's page to the cards, from them to your vehicle, from it out. */
  back(): GarageAction {
    if (this.open !== undefined) {
      this.open = undefined;
      return NONE;
    }
    if (this.tab !== 'garage') {
      this.tab = 'garage';
      return NONE;
    }
    return { kind: 'leave' };
  }

  /** Bought, or taken: back to the cards. */
  closePage(): void {
    this.open = undefined;
  }

  /** The item to highlight once back a screen, asked before going: the open page's card, or the tab's on your vehicle. */
  get returnTo(): number | undefined {
    if (this.open !== undefined) {
      return this.ids().indexOf(this.open);
    }
    return this.tab === 'garage' ? undefined : this.tabs().indexOf(this.tab) - 1;
  }

  /** How far in: your vehicle 0, a tab's cards 1, a card's page 2. */
  get depth(): number {
    return this.open !== undefined ? 2 : this.tab === 'garage' ? 0 : 1;
  }

  /** The mounts this vehicle has, and the boosts. */
  private tabs(): Tab[] {
    const { hardpoints } = this.look.vehicle();
    const slots = SLOTS.filter((slot) => hardpoints.some(({ trigger }) => trigger === slot));
    return ['garage', ...slots, 'boosts'];
  }

  private overview(tabs: MenuContent['tabs'], selected: number | undefined): MenuContent {
    const vehicle = this.look.vehicle();
    const cards = this.tabs()
      .slice(1)
      .map((tab): { card: MenuCard; details: MenuDetails } => {
        const id = tab === 'boosts' ? this.look.boost() : this.look.fitted()[tab as WeaponSlot];
        const label = tab === 'boosts' ? 'boost' : tab;
        if (id === undefined) {
          return {
            card: { label, picture: this.look.boostPicture('none'), note: 'None' },
            details: { title: 'No boost', text: 'Extra help for one match, bought with stars' },
          };
        }
        return {
          card: { label, picture: this.picture(id), note: this.nameOf(id) },
          details: this.details(id),
        };
      });
    return {
      title: 'GARAGE',
      tabs: tabs,
      lines: [this.starsLine()],
      items: [...cards.map(({ card }) => card), this.last],
      details: [
        ...cards.map(({ details }) => details),
        {
          title: vehicleLabel(vehicle),
          picture: this.look.vehiclePicture(vehicle),
          stats: vehicleStats(vehicle),
          traits: vehicleTraits(vehicle),
        },
      ],
      columns: cards.length,
      selected: selected ?? cards.length, // Start first: Enter plays
    };
  }

  private page(id: string, selected: number | undefined): MenuContent {
    const items = this.pageItems(id).map(({ label }) => label);
    return {
      title: 'GARAGE',
      lines: [this.starsLine(), ...this.pageLine(id)],
      items,
      details: items.map(() => this.details(id)),
      selected: selected ?? 0,
    };
  }

  private pageLine(id: string): string[] {
    if (boostById(id) !== undefined) {
      const held = boostCount(this.look.unlocks(), id);
      return held === 0 ? [] : [`${held} held${held >= BOOST_CAP ? ', the most of one kind' : ''}`];
    }
    return this.isYours(id) ? ['Yours'] : [];
  }

  private pageItems(id: string): { readonly label: string; readonly action: GarageAction }[] {
    const { stars } = this.look.unlocks();
    const price = priceOf(id);
    const boost = boostById(id) !== undefined;
    const items: { label: string; action: GarageAction }[] = [];
    if (boost && boostCount(this.look.unlocks(), id) > 0) {
      const taking = this.look.boost() === id;
      items.push({
        label: taking ? LEAVE_OUT : TAKE,
        action: { kind: 'takeBoost', id: taking ? undefined : id },
      });
    }
    if (boost ? boostCount(this.look.unlocks(), id) < BOOST_CAP : !this.isYours(id)) {
      const slot = this.tab as WeaponSlot;
      const buy: GarageAction = boost ? { kind: 'buyBoost', id } : { kind: 'buyWeapon', slot, id };
      items.push(
        price <= stars
          ? { label: `${boost ? 'Buy one' : 'Buy and fit'} · ${price} ★`, action: buy }
          : { label: `Needs ${price - stars} ★ more`, action: NONE },
      );
    }
    if (this.canTry && !boost) {
      items.push({ label: TRY_IT, action: { kind: 'try', id } });
    }
    return [...items, { label: BACK, action: NONE }];
  }

  private chooseOnPage(id: string, index: number): GarageAction {
    const item = this.pageItems(id)[index];
    if (item === undefined || item.label === BACK) {
      this.open = undefined;
      return NONE;
    }
    return item.action;
  }

  /** The cards on this tab: the weapons this vehicle can carry there, or the boosts. */
  private ids(): readonly string[] {
    const { tab } = this;
    if (tab === 'boosts') {
      return BOOSTS.map(({ id }) => id);
    }
    if (tab === 'garage') {
      return [];
    }
    const vehicle = this.look.vehicle();
    return WEAPON_IDS.filter((id) => {
      const def = WEAPONS[id];
      return def !== undefined && slotsOn(vehicle, def).includes(tab);
    });
  }

  private card(id: string): MenuCard {
    const picture = this.picture(id);
    const label = this.nameOf(id);
    const { stars } = this.look.unlocks();
    const price = priceOf(id);
    const short = price > stars ? { state: 'short' as const } : {};
    if (boostById(id) !== undefined) {
      const held = boostCount(this.look.unlocks(), id);
      if (this.look.boost() === id && held > 0) {
        return { label, picture, note: `Taking 1 of ${held}`, state: 'fitted' };
      }
      return held > 0
        ? { label, picture, note: `${held} held`, state: 'owned' }
        : { label, picture, note: `${price} ★`, ...short };
    }
    if (this.look.fitted()[this.tab as WeaponSlot] === id) {
      return { label, picture, note: 'Fitted', state: 'fitted' };
    }
    return this.isYours(id)
      ? { label, picture, note: 'Yours', state: 'owned' }
      : { label, picture, note: `${price} ★`, ...short };
  }

  private isYours(id: string): boolean {
    return (
      this.look.everything ||
      STARTING_WEAPONS.includes(id) ||
      this.look.unlocks().bought.includes(id)
    );
  }

  private starsLine(): string {
    return `${this.look.unlocks().stars} ★ to spend`;
  }

  private nameOf(id: string): string {
    return boostById(id)?.name ?? WEAPONS[id]?.name ?? id;
  }

  private picture(id: string): string {
    return boostById(id) === undefined ? this.look.weaponPicture(id) : this.look.boostPicture(id);
  }

  private details(id: string): MenuDetails {
    const title = this.nameOf(id);
    const picture = this.picture(id);
    const boost = boostById(id);
    const def = WEAPONS[id];
    if (boost !== undefined || def === undefined) {
      return { title, picture, ...(boost === undefined ? {} : { text: boost.text }) };
    }
    const text = WEAPON_LINES[id];
    const about = text === undefined ? {} : { text };
    return { title, picture, ...about, stats: weaponStats(def), traits: weaponTraits(def) };
  }
}

function priceOf(id: string): number {
  return boostById(id)?.price ?? WEAPON_COSTS[id] ?? 0;
}
