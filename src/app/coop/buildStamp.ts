import type { BuildAge } from './LobbyState';

/** Which build a page runs: an id that differs between any two builds, and when it was built (ms). */
export interface BuildStamp {
  readonly id: string;
  readonly at: number;
}

/**
 * This page's build, stamped in by `vite.config.ts` (hosting plan step 5).
 * Co-op sends it as it joins, so the relay seats only pages of the same build:
 * two builds' simulations drift apart at once. Tests, which don't go through
 * that config, are all one build, `dev`.
 */
export function thisBuild(): BuildStamp {
  const id: unknown = import.meta.env.VITE_BUILD_ID;
  const at: unknown = import.meta.env.VITE_BUILD_AT;
  return {
    id: typeof id === 'string' ? id : 'dev',
    at: typeof at === 'string' ? Number(at) || 0 : 0,
  };
}

/** What the page says when the relay won't seat it with its partner: which of the two should reload. */
export function buildMismatchText(yours: BuildAge): string {
  switch (yours) {
    case 'older':
      return 'A newer version of Hardpoint is out: reload this page to get it.';
    case 'newer':
      return 'Your partner is on an older version of Hardpoint: they need to reload their page.';
    case 'different':
      return 'You and your partner are on different versions of Hardpoint: both reload your pages.';
  }
}
