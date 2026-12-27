/** A page the playtest panel opens in a new tab. */
export interface PlaytestLink {
  readonly label: string;
  readonly url: string;
}

/**
 * Brendan's pages for playtesting (claude.ai, signed in): the plan he fills
 * in as he plays, and the dev map of what is built. Opened from the playtest
 * panel so he needn't leave the game to find them.
 */
export const PLAYTEST_LINKS: readonly PlaytestLink[] = [
  { label: 'Playtest plan', url: 'https://claude.ai/artifact/VHNUm9Vgd4jAbKrxnGdcNT' },
  { label: 'Dev map', url: 'https://claude.ai/artifact/BYkYsdYuemjLYEBSN11fuv' },
];
