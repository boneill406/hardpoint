# Boosts: one-use cards bought with stars

_Status: approved 2026-12-27 with his picks: prices about twice the first draft's ("more expensive store"), spent on each run started, the wave run's head start from wave 6._

Brendan (2026-12-27): "what if you can purchase 1x boosts/cards that play at the start of a game. for example you can purchase different allied unit cards to play, and they are one time use card. or other boosts/buffs that only apply to a single match when you choose. they have to be relatively expensive or limited in some way. obviously the better the card, the more expensive (using stars, i mean)." His picks: **one boost per match** (you may own several); kinds **allied units, tank buffs, a head start, a star booster**; built after the map browser.

## How it plays
1. **Buy** in the Store: a Boosts screen beside the weapons (Store → Boosts ▸). Each boost is a row with its price, how many you own and a line on what it does. Enter buys one. You may hold at most 3 of each.
2. **Choose** on the loadout screen (solo) or the lobby's Loadout (co-op): a new row, `Boost ◀ None ▶`, steps through the boosts you own ("Light tank (2)"). The loadout screen now also appears when you own a boost, not only once you have bought a weapon.
3. **Play**: the run's first tick carries it, and it is spent then: one fewer in the Store. Restarting starts a new match, so it takes another one if you have one left (else you play without).
4. Only in wave runs and the campaign, the modes that earn stars.

## The boosts (prices in stars)
A run earns about 3–15 stars (a room, five waves, 25 kills, +3 for a win), weapons cost 4–25. A boost is spent at once, yet costs about what a weapon does (Brendan: "more expensive"), so it is a treat for a run that matters.

| Boost | Does, for this match | Stars |
|---|---|---|
| Rifle squad | A rifle squad joins you | 6 |
| Machine-gun squad | A machine-gun squad joins you | 8 |
| Rocket team | A rocket team joins you | 8 |
| Light tank | An allied light tank joins you | 12 |
| Heavy tank | An allied heavy tank joins you | 20 |
| Thicker armor | +20% max armor | 8 |
| Quick loader | Reloads 15% faster | 10 |
| Coolant | Heat sheds 30% faster | 6 |
| Extra charges | +2 charges for your deployable | 6 |
| Allied plating | Every ally +25% armor | 8 |
| Head start | Campaign: pick a card before the first room. Waves: start at wave 6, past the first checkpoint, with its allies (waves 1–5 not counted for stars) | 12 |
| Star booster | ×2 the stars this run earns | 10 |

The star booster pays for itself only on a run that earns 10 or more (it was ×1.5 for 5 in the first draft).

## Decisions
| # | Decision | Why, and the other options |
|---|---|---|
| B1 | Boosts are data (`defs/boosts.ts`: id, name, line, price, effect); allies and buffs are the campaign's card effects at a fixed size (`CardEffect`), played through `Team.playCard`, which both wave runs and the campaign already share | Rule 8, and no second way to add an ally or buff a tank |
| B2 | Owned boosts are counts in the same localStorage record as stars and weapons (`app/unlocks`: `boosts`), at most 3 of each | One save per Mac, as unlocks (T-275); the cap keeps a stockpile from making every run easy |
| B3 | The chosen boost reaches the sim as a tick action on the run's first tick (`{ kind: 'boost', player, boost }`), like unlocks (T-274), so co-op peers both play it; the mode plays it (`WaveSurvivalMode.boost`, `CampaignMode.boost`), not through `GameMode` | No interface change; the bench already routes such actions |
| B4 | Spent when the run starts, not when chosen; a restart spends another (T-278) | A run is a match; the simplest rule that can't be gamed by restarting |
| B5 | The star booster is counted by the app (`starsFor`'s total × 2), not the sim | Stars are each Mac's own and never in the sim |
| B6 | Co-op: each player brings their own boost; allies join the shared team, buffs go on that player's tank; a head start from either player moves the whole match | The team is shared; the wave number can't differ between players |

## Build order
1. ✅ **Data and saving:** `defs/boosts`, boosts in `Unlocks` (buy, spend, parse, the cap), tests.
2. ✅ **The Store's Boosts screen:** rows with price, count and line; buying.
3. ✅ **Choosing and playing:** the loadout's Boost row; the first-tick action; the modes play allies and buffs; spent on start; tests in both modes.
4. ✅ **Head start and star booster:** wave runs from wave 6 and the campaign's card before the first room; the booster in the summary's star line.
5. ✅ **Docs:** GDD, architecture, dev log, pending.
