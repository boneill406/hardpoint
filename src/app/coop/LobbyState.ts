// What both co-op pages and the relay share of the lobby: types only, so the
// hosted relay (server/) can use them without the browser code.

/** One seat as the lobby shows it. */
export interface LobbySeat {
  readonly present: boolean;
  readonly ready: boolean;
}

/** What both pages see of the lobby (menus plan D6): who is in, who is ready, player 1's match. */
export interface LobbyState {
  readonly players: readonly LobbySeat[];
  /** Player 1's match in words ("Campaign · Doors: open"), once chosen. */
  readonly match: string | undefined;
}

/**
 * How a page's build stands against its partner's (hosting plan step 5), as the
 * relay says in `hp:coop:version` when it won't seat the two together.
 */
export type BuildAge = 'newer' | 'older' | 'different';
