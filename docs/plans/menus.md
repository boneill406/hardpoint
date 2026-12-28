# Menus: main menu, match setup, settings, store, co-op lobby, maps

Brendan (2026-12-27): "can you create a new menu screen? some of the main buttons are: Play, Store, Settings, etc. when you click play, allow the user to select the mode and configure some options for the match … with sandbox mode, playground is auto-enabled and can be disabled from the dev panel. for the other gamemodes, playground and some other dev/playtest options should only be available in the dev panel … make a lobby for multiplayer so i can start the game when i am ready and users can go to the store/change their loadout before the match starts … browse and select different maps. eventually you could filter the maps by size, cover, etc. … in the store i feel like the upgrades are too cheap." Approved with his picks: prices re-ranked by power ×2; player 1 sets up the match and starts it; Start reloads the page into the match.

## Decisions

| # | Decision | Why, and the other options |
|---|---|---|
| D1 | Start reloads the page into the match, with the choices as the same URL options the dev panel writes; a one-time flag in sessionStorage starts the run once loaded (T-276) | The mode and most options are read once at startup (`main.ts` builds mode-specific UI then). No reload would mean reworking `main.ts` first; later, if the 2–3 s load bothers him |
| D2 | Each mode's match screen shows only its game options (waves: map, allies; campaign: doors, allies; rooms: none; sandbox: hunters, squads, squad kind, dummies, vehicle). Dev and playtest options stay in the dev panel | Brendan |
| D3 | The playground follows the mode: on for the sandbox, off for the rest; the dev panel can change it after | Brendan: "with sandbox mode, playground is auto-enabled and can be disabled from the dev panel" |
| D4 | Settings saved per Mac (localStorage); a URL option still wins | Players set them once; the dev panel stays the way to test |
| D5 | Store prices re-ranked by power, about three times the old total (251 stars) | Brendan's pick (×2 first, then "triple prices instead of double"); the flamethrower was 3 |
| D6 | The co-op lobby: player 1 sets mode, map and options and presses Start once both are ready; both can visit the Store and Loadout; after a match both come back to it | Brendan's pick |

## Build order
1. ✅ **Main menu and match setup (solo):** the title is a main menu (Play, Store); Play lists the modes, a mode shows its match options, Start reloads into the match (`app/titleMenus`).
2. ✅ **Settings:** graphics (quality, resolution, shadows, bloom, silhouettes, look), feel (shake, hit-stop, aim assist), controls (pad scheme, camera); saved in localStorage (`app/settings`), applied under the URL at startup (`withSettings`), the page reloading on leaving Settings after a change.
3. ✅ **Store:** prices re-ranked by power, 4–25 stars, 251 in all (was 2–8, 83; the flamethrower 3 → 14, the railgun 8 → 25; Brendan: triple, not double); under the list, a line on what the highlighted weapon does (`WEAPON_LINES` in `defs/unlocks`, `MenuContent.hints`). Weapons already bought stay bought.
4. ✅ **Co-op lobby:** `?coop=on` (or `host`) opens on the lobby, in the title's place: who is in, player 2's ready, player 1's match (Match → wave survival or the campaign and their options → Done). Player 1's Start, with player 2 ready, has the relay send both pages the match's query to load (T-277); once both have loaded it the relay deals the run as before. Both have Loadout (when there are weapons to choose; kept across the reload, `keptLoadout`), Store and Settings. Pause → Lobby, or the summary's Lobby, takes both back, not ready. The relay has two phases, lobby and match (`hp:coop:ready`, `setup`, `launch`, `lobby`); a page joining a match on another address is sent to it.
5. ⬜ **Map browser:** a card per map with a top-down preview, size, gates and cover; filters later.

## Next: boosts (Brendan, 2026-12-27, to plan after step 5)
"what if you can purchase 1x boosts/cards that play at the start of a game … allied unit cards … other boosts/buffs that only apply to a single match … the better the card, the more expensive." His picks: **one boost per match** (you may own several); first kinds: **allied units, tank buffs, a head start, a star booster**; built **after the map browser**. Likely shape: bought in the Store (a Boosts list beside Weapons), kept as counts on each Mac, picked in Loadout or the lobby, spent as the match starts; played on the run's first tick as a tick action, reusing the campaign's cards (`CardDef`, `Boons`, `Team.reinforce`).
