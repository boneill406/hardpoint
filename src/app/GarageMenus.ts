import type { Livery, VehicleDef, WeaponSlot } from '../sim/vehicles/VehicleDef';
import { BOOST_CAP, boostById, BOOSTS } from '../sim/defs/boosts';
import {
  decalById,
  DECALS,
  FACTORY_PAINT,
  NO_DECAL,
  paintById,
  PAINTS,
  wearing,
  type LiveryItem,
} from '../sim/defs/liveries';
import { PLAYER_VEHICLES, playerVehicleById } from '../sim/defs/playerVehicles';
import { STARTING_WEAPONS, WEAPON_COSTS, WEAPON_LINES } from '../sim/defs/unlocks';
import { WEAPONS } from '../sim/defs/weapons';
import type { MenuCard, MenuContent, MenuDetails } from '../ui/MenuScreen';
import { vehicleLabel } from './knownVehicles';
import { boostCount, ownsLivery, ownsVehicle, type Unlocks } from './unlocks';
import { vehicleStats, vehicleTraits } from './vehicleStats';
import { slotsOn, type WeaponChoice } from './weaponChoice';
import { weaponStats, weaponTraits } from './weaponStats';

/** What a choice in the garage asks the app to do. */
export type GarageAction =
  | { readonly kind: 'none' }
  /** Fit a weapon you have. */
  | { readonly kind: 'fit'; readonly slot: WeaponSlot; readonly id: string }
  /** Buy a weapon and fit it. */
  | { readonly kind: 'buyWeapon'; readonly slot: WeaponSlot; readonly id: string }
  | { readonly kind: 'buyBoost'; readonly id: string }
  /** Drive a vehicle you have. */
  | { readonly kind: 'drive'; readonly id: string }
  /** Buy a vehicle and drive it. */
  | { readonly kind: 'buyVehicle'; readonly id: string }
  /** Wear a paint or decal you have, on every vehicle. */
  | { readonly kind: 'wear'; readonly id: string }
  /** Buy a paint or decal and wear it. */
  | { readonly kind: 'buyLivery'; readonly id: string }
  /** Take this boost into the next match; undefined: none. */
  | { readonly kind: 'takeBoost'; readonly id: string | undefined }
  | { readonly kind: 'try'; readonly id: string; readonly tab: GarageTab }
  /** The last item: start the match, or leave. */
  | { readonly kind: 'done' }
  | { readonly kind: 'leave' };

/** What the garage reads of the app: the saves as they stand, and the pictures. */
export interface GarageLook {
  readonly unlocks: () => Unlocks;
  readonly vehicle: () => VehicleDef;
  /** Which of `PLAYER_VEHICLES` that is; undefined where the vehicle isn't yours to choose (`?chassis=`). */
  readonly driving: () => string | undefined;
  /** What is fitted, by slot. */
  readonly fitted: () => WeaponChoice;
  /** The paint and decal your vehicles wear. */
  readonly livery: () => Livery;
  /** The boost chosen for the next match. */
  readonly boost: () => string | undefined;
  /** The playground: everything is yours. */
  readonly everything: boolean;
  /** Image URLs. */
  readonly weaponPicture: (id: string) => string;
  readonly boostPicture: (id: string) => string;
  readonly vehiclePicture: (def: VehicleDef, livery: Livery) => string;
  /** A decal by itself. */
  readonly decalPicture: (id: string) => string;
}

/** Weapon ids, the starting ones first, then by price as `WEAPON_COSTS` lists them. */
const WEAPON_IDS: readonly string[] = [...STARTING_WEAPONS, ...Object.keys(WEAPON_COSTS)];

/** The garage's tabs, in order. */
export const GARAGE_TABS = [
  'loadout',
  'vehicle',
  'primary',
  'secondary',
  'utility',
  'paint',
  'decal',
  'boosts',
] as const;
export type GarageTab = (typeof GARAGE_TABS)[number];

/** Cards across, and on your vehicle's tab, where there may be seven. */
const COLUMNS = 5;
const OVERVIEW_COLUMNS = 4;
const NONE: GarageAction = { kind: 'none' };
const BACK = 'Back';
/** What a card says of something you have: in use now, or only yours. */
const EQUIPPED = 'Equipped';
const OWNED = 'Owned';
const TRY_IT = 'Try it';
const TAKE = 'Take one into the next match';
const LEAVE_OUT = 'Leave it out';

/**
 * The garage (garage plan step 4), which replaced the Store and the Loadout:
 * your vehicle with what is on each mount, and a tab of cards for each mount
 * and the boosts, where a weapon you have is fitted and one you haven't is
 * bought, and paints and decals likewise. Pure, like `TitleMenus`: the app shows `content` and carries out
 * what a choice returns.
 */
export class GarageMenus {
  private tab: GarageTab = 'loadout';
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
    this.tab = 'loadout';
    this.open = undefined;
    this.last = last;
  }

  /** Straight to the page of `id` on `tab` (back from trying it). */
  show(id: string, tab: GarageTab): void {
    this.tab = tab;
    this.open = id;
  }

  turnTo(tab: number): void {
    this.tab = this.tabs()[tab] ?? 'loadout';
    this.open = undefined;
  }

  content(selected?: number): MenuContent {
    if (this.open !== undefined) {
      return this.page(this.open, selected);
    }
    const tabs = { names: this.tabs(), selected: this.tabs().indexOf(this.tab) };
    if (this.tab === 'loadout') {
      return this.overview(tabs, selected);
    }
    const ids = this.ids();
    const current = this.chosen(this.tab);
    return {
      title: 'GARAGE',
      tabs,
      lines: [
        this.starsLine(),
        this.tab === 'boosts'
          ? 'One a match, spent when it starts · wave survival and the campaign'
          : isLook(this.tab)
            ? 'Worn by every vehicle you drive · looks only'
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
    if (this.tab === 'loadout') {
      const tab = this.tabs()[index + 1]; // the cards are the other tabs, in order
      if (tab === undefined) {
        return { kind: 'done' };
      }
      this.tab = tab;
      return NONE;
    }
    const id = this.ids()[index];
    if (id === undefined) {
      this.tab = 'loadout';
      return NONE;
    }
    const { tab } = this;
    if (tab !== 'boosts' && this.isYours(id) && this.chosen(tab) !== id) {
      if (isLook(tab)) {
        return { kind: 'wear', id };
      }
      return tab === 'vehicle' ? { kind: 'drive', id } : { kind: 'fit', slot: tab, id };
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
    if (this.tab !== 'loadout') {
      this.tab = 'loadout';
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
    return this.tab === 'loadout' ? undefined : this.tabs().indexOf(this.tab) - 1;
  }

  /** How far in: your vehicle 0, a tab's cards 1, a card's page 2. */
  get depth(): number {
    return this.open !== undefined ? 2 : this.tab === 'loadout' ? 0 : 1;
  }

  /** The vehicles and their looks, where they are yours to choose; the mounts this one has; the boosts. */
  private tabs(): GarageTab[] {
    const { hardpoints } = this.look.vehicle();
    return GARAGE_TABS.filter((tab) => {
      if (tab === 'loadout' || tab === 'boosts') {
        return true;
      }
      return tab === 'vehicle' || isLook(tab)
        ? this.look.driving() !== undefined
        : hardpoints.some(({ trigger }) => trigger === tab);
    });
  }

  /** What is chosen on `tab`: the vehicle driven, the weapon fitted, the boost taken. */
  private chosen(tab: Exclude<GarageTab, 'loadout'>): string | undefined {
    if (tab === 'vehicle') {
      return this.look.driving();
    }
    if (tab === 'paint') {
      return this.look.livery().paint ?? FACTORY_PAINT;
    }
    if (tab === 'decal') {
      return this.look.livery().decal ?? NO_DECAL;
    }
    return tab === 'boosts' ? this.look.boost() : this.look.fitted()[tab];
  }

  private overview(tabs: MenuContent['tabs'], selected: number | undefined): MenuContent {
    const vehicle = this.look.vehicle();
    const cards = this.tabs()
      .filter((tab) => tab !== 'loadout')
      .map((tab): { card: MenuCard; details: MenuDetails } => {
        const id = this.chosen(tab);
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
          picture: this.look.vehiclePicture(vehicle, this.look.livery()),
          stats: vehicleStats(vehicle),
          traits: vehicleTraits(vehicle),
        },
      ],
      columns: Math.min(cards.length, OVERVIEW_COLUMNS),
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
    return this.isEquipped(id) ? [EQUIPPED] : this.isYours(id) ? [OWNED] : [];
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
      items.push(
        price <= stars
          ? { label: `${this.buyLabel()} · ${price} ★`, action: this.buying(id) }
          : { label: `Needs ${price - stars} ★ more`, action: NONE },
      );
    }
    if (this.canTry && !boost && !isLook(this.tab)) {
      items.push({ label: TRY_IT, action: { kind: 'try', id, tab: this.tab } });
    }
    return [...items, { label: BACK, action: NONE }];
  }

  private buyLabel(): string {
    const { tab } = this;
    if (isLook(tab)) {
      return tab === 'paint' ? 'Buy and paint' : 'Buy and put on';
    }
    return tab === 'boosts' ? 'Buy one' : tab === 'vehicle' ? 'Buy and drive' : 'Buy and equip';
  }

  private buying(id: string): GarageAction {
    switch (this.tab) {
      case 'loadout':
        return NONE;
      case 'boosts':
        return { kind: 'buyBoost', id };
      case 'vehicle':
        return { kind: 'buyVehicle', id };
      case 'paint':
      case 'decal':
        return { kind: 'buyLivery', id };
      default:
        return { kind: 'buyWeapon', slot: this.tab, id };
    }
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
    if (tab === 'loadout') {
      return [];
    }
    if (tab === 'vehicle') {
      return PLAYER_VEHICLES.map(({ id }) => id);
    }
    if (isLook(tab)) {
      return (tab === 'paint' ? PAINTS : DECALS).map(({ id }) => id);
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
        return {
          label,
          picture,
          note: held > 1 ? `${EQUIPPED} · 1 of ${held}` : EQUIPPED,
          state: 'equipped',
        };
      }
      return held > 0
        ? { label, picture, note: held > 1 ? `${OWNED} · ${held}` : OWNED, state: 'owned' }
        : { label, picture, note: `${price} ★`, ...short };
    }
    if (this.isEquipped(id)) {
      return { label, picture, note: EQUIPPED, state: 'equipped' };
    }
    return this.isYours(id)
      ? { label, picture, note: OWNED, state: 'owned' }
      : { label, picture, note: `${price} ★`, ...short };
  }

  /** Driven or fitted now, on the tab that is open. */
  private isEquipped(id: string): boolean {
    return this.tab !== 'loadout' && this.chosen(this.tab) === id;
  }

  private isYours(id: string): boolean {
    return (
      this.look.everything ||
      ownsVehicle(this.look.unlocks(), id) ||
      ownsLivery(this.look.unlocks(), id) ||
      STARTING_WEAPONS.includes(id) ||
      this.look.unlocks().bought.includes(id)
    );
  }

  private starsLine(): string {
    return `${this.look.unlocks().stars} ★ to spend`;
  }

  private nameOf(id: string): string {
    const vehicle = playerVehicleById(id)?.vehicle;
    return vehicle === undefined
      ? (boostById(id)?.name ?? liveryItem(id)?.name ?? WEAPONS[id]?.name ?? id)
      : vehicleLabel(vehicle);
  }

  private picture(id: string): string {
    const vehicle = playerVehicleById(id)?.vehicle;
    if (vehicle !== undefined) {
      return this.look.vehiclePicture(vehicle, this.look.livery());
    }
    if (paintById(id) !== undefined) {
      return this.worn(id);
    }
    if (decalById(id) !== undefined) {
      return this.look.decalPicture(id);
    }
    return boostById(id) === undefined ? this.look.weaponPicture(id) : this.look.boostPicture(id);
  }

  /** Your vehicle with the paint or decal `id` on it. */
  private worn(id: string): string {
    return this.look.vehiclePicture(this.look.vehicle(), wearing(this.look.livery(), id));
  }

  private details(id: string): MenuDetails {
    const title = this.nameOf(id);
    const livery = liveryItem(id);
    if (livery !== undefined) {
      const worn = (): string => this.worn(id);
      return {
        title,
        // Drawn when it is highlighted: a page of them at once held the garage up.
        get picture() {
          return worn();
        },
        text: livery.line,
      };
    }
    const picture = this.picture(id);
    const vehicle = playerVehicleById(id);
    if (vehicle !== undefined) {
      return {
        title,
        picture,
        text: vehicle.line,
        stats: vehicleStats(vehicle.vehicle),
        traits: vehicleTraits(vehicle.vehicle),
      };
    }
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

/** The tabs of looks: what every vehicle of yours wears. */
function isLook(tab: GarageTab): tab is 'paint' | 'decal' {
  return tab === 'paint' || tab === 'decal';
}

function liveryItem(id: string): LiveryItem | undefined {
  return paintById(id) ?? decalById(id);
}

function priceOf(id: string): number {
  return (
    playerVehicleById(id)?.price ??
    boostById(id)?.price ??
    liveryItem(id)?.price ??
    WEAPON_COSTS[id] ??
    0
  );
}
