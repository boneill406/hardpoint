import type { Livery } from '../vehicles/VehicleDef';

/** A paint or a decal for your vehicles (garage plan step 7): looks only, so it changes nothing in a fight. */
export interface LiveryItem {
  /** Its id in saves, and between co-op machines. */
  readonly id: string;
  readonly name: string;
  /** In stars; 0 for what everyone has. */
  readonly price: number;
  /** The garage's line on it. */
  readonly line: string;
}

/**
 * Every paint, the free one first (prices are first guesses). None is like
 * the insurgents' sand and rust, so sides still read at a glance. What each
 * looks like is the render layer's (`views/tank/paints`).
 */
export const PAINTS: readonly LiveryItem[] = [
  { id: 'paint-olive', name: 'Olive drab', price: 0, line: 'What it left the factory in' },
  { id: 'paint-slate', name: 'Slate', price: 3, line: 'Plain gray, for plain work' },
  { id: 'paint-navy', name: 'Navy', price: 4, line: 'Someone ordered it for a ship' },
  { id: 'paint-teal', name: 'Lagoon', price: 4, line: 'Hides well at the bottom of a pool' },
  {
    id: 'paint-burgundy',
    name: 'Burgundy',
    price: 5,
    line: 'Dark red, and it was that way before',
  },
  { id: 'paint-winter', name: 'Winter', price: 5, line: 'Whitewash over everything' },
  { id: 'paint-plum', name: 'Plum', price: 6, line: 'Nobody will take it for theirs' },
  { id: 'paint-black', name: 'Midnight', price: 7, line: 'Black, or as near as the sun allows' },
  { id: 'paint-pink', name: 'Desert pink', price: 8, line: 'Real desert patrols used it at dusk' },
];

/** Every decal, none first. Each goes on the vehicle's sides and top. */
export const DECALS: readonly LiveryItem[] = [
  { id: 'decal-none', name: 'No decal', price: 0, line: 'Bare paint' },
  { id: 'decal-star', name: 'Star', price: 2, line: 'The classic' },
  { id: 'decal-stripes', name: 'Stripes', price: 2, line: 'So your own side knows you' },
  { id: 'decal-chevrons', name: 'Chevrons', price: 3, line: 'Points the way' },
  { id: 'decal-bolt', name: 'Bolt', price: 4, line: 'No faster, but it looks it' },
  { id: 'decal-target', name: 'Bullseye', price: 4, line: 'Asking for it' },
  { id: 'decal-seven', name: 'Lucky seven', price: 5, line: 'Luck not included' },
  { id: 'decal-skull', name: 'Skull', price: 8, line: 'Subtle' },
];

export const FACTORY_PAINT = 'paint-olive';
export const NO_DECAL = 'decal-none';

export function paintById(id: string): LiveryItem | undefined {
  return PAINTS.find((paint) => paint.id === id);
}

export function decalById(id: string): LiveryItem | undefined {
  return DECALS.find((decal) => decal.id === id);
}

/** `livery` with `id` (a paint or a decal) in place of what it had. */
export function wearing(livery: Livery, id: string): Livery {
  return paintById(id) === undefined ? { ...livery, decal: id } : { ...livery, paint: id };
}
