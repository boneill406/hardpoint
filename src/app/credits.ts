import type { MenuContent, MenuTable } from '../ui/MenuScreen';

/** One third-party work the game shows or runs on, credited as its license asks. */
export interface Credit {
  readonly work: string;
  readonly author: string;
  /** Where it came from, as the author links it (short links are case-sensitive). */
  readonly source: string;
  readonly license: string;
}

/** The models' license, with where to read it (CC BY asks for a link to it). */
const CC_BY = 'CC BY 4.0 · creativecommons.org/licenses/by/4.0';

/**
 * The models in the game, from `art/LICENSES.md` (a test keeps the two in step).
 * CC BY asks for credit wherever they are shown, and the hosted site is the
 * first place they are shown publicly (hosting plan step 5).
 */
export const ART_CREDITS: readonly Credit[] = [
  {
    work: 'Russian Soldier',
    author: 'doctortex',
    source: 'https://skfb.ly/ot9wx',
    license: CC_BY,
  },
  {
    work: 'Ukrainian Soldier',
    author: 'doctortex',
    source: 'https://skfb.ly/ot9Ny',
    license: CC_BY,
  },
  {
    work: 'Low-Poly Weapon Asset Pack',
    author: 'r2detta',
    source: 'https://skfb.ly/otzZB',
    license: CC_BY,
  },
];

/** The engines the game is built on, each under its own license. */
export const ENGINE_CREDITS: readonly Credit[] = [
  {
    work: 'Babylon.js',
    author: 'The Babylon.js team',
    source: 'https://www.babylonjs.com',
    license: 'Apache 2.0',
  },
  {
    work: 'Rapier',
    author: 'Dimforge',
    source: 'https://rapier.rs',
    license: 'Apache 2.0',
  },
  {
    work: 'Jolt Physics',
    author: 'Jorrit Rouwe',
    source: 'https://github.com/jrouwe/JoltPhysics.js',
    license: 'MIT',
  },
];

/** The main menu's Credits screen: a box for each work, art first. */
export function creditsContent(back: string): MenuContent {
  return {
    title: 'CREDITS',
    tables: [...ART_CREDITS, ...ENGINE_CREDITS].map(creditTable),
    items: [back],
    selected: 0,
  };
}

function creditTable(credit: Credit): MenuTable {
  return {
    heading: credit.work,
    rows: [
      ['By', credit.author],
      ['From', credit.source],
      ['License', credit.license],
    ],
  };
}
