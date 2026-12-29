/** A paint's colors: the armor's three shades, and what decals are drawn in on it. */
export interface PaintColors {
  readonly armor: string;
  readonly light: string;
  readonly dark: string;
  readonly mark: string;
}

/** What decals are drawn in on factory paint: off-white, short of what blooms in the sun. */
export const FACTORY_MARK = '#d8d6c8';

/** What each paint in `defs/liveries` looks like, by id; the factory's own isn't here: it is the side's palette. */
export const PAINT_COLORS: Readonly<Record<string, PaintColors>> = {
  'paint-slate': { armor: '#5d6872', light: '#828d96', dark: '#3b444c', mark: '#d8dbdc' },
  'paint-navy': { armor: '#33496e', light: '#56709a', dark: '#212f4a', mark: '#dcdccf' },
  'paint-teal': { armor: '#2c6a68', light: '#4f918d', dark: '#1c4546', mark: '#e0dcc6' },
  'paint-burgundy': { armor: '#6e2c39', light: '#96505c', dark: '#471c26', mark: '#e0d6c2' },
  'paint-winter': { armor: '#979f9f', light: '#adb4b2', dark: '#6d7779', mark: '#2b3336' },
  'paint-plum': { armor: '#563d6e', light: '#7c6196', dark: '#382848', mark: '#dfd6e0' },
  'paint-black': { armor: '#2f3337', light: '#4b5157', dark: '#1d2023', mark: '#d8d6c8' },
  'paint-pink': { armor: '#9d6170', light: '#b57e8a', dark: '#6f424e', mark: '#f0e2da' },
};
