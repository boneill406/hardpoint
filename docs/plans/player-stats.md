# Player stats

_Status: approved and built 2026-12-28 (version 1.4.0). Post-slice; the first part of the [garage plan](garage.md)'s step 6 (records), brought forward because nothing can be counted for the time before it exists._

Brendan's idea (2026-12-28): a "player stats" page with total time played ("Played for 0d 0h 0m 0s"), enemies killed by unit, damage with each weapon, deaths and damage taken, allies killed by unit (with the side-on pictures) and friendly fire, matches won and lost, K/D; and favorites: vehicles by time in them, a heavy, a medium and a light weapon by kills, and utilities.

## The page

**Player stats** on the main menu, three pages of one screen:

| Page | Shows |
|---|---|
| Overview | "Played for 0d 0h 0m 0s"; matches played, won, lost, left; kills; deaths, with the self-inflicted ones as part of them (K/D dropped 2026-12-28: Brendan found it meaningless); damage dealt and taken; favorite vehicle, heavy, medium and light weapon, and utility; time in each vehicle (planned for Weapons, where a long list cut it off) |
| Kills | Enemies by unit with their pictures; under them, allies by unit the same way, and friendly fire damage |
| Weapons | Each weapon used: kills, damage, accuracy; each utility: times used, kills, damage |

## Decisions

| # | Proposal | Why, and the other options |
|---|---|---|
| L1 | Time counts while a match is running, not in menus or paused | "Time playing". The summary's clock already works this way |
| L2 | The sandbox, and a match where the playtest panel or `?invincible=on` was used, add time only | Spawned targets and invincibility would swamp the kills and K/D |
| L3 | Favorite weapons by kills, ties by damage; vehicles by time in them; utilities by kills, ties by times used (smoke and EMP never kill) | Brendan's leaning. Kills per weapon are new: only damage is counted today |
| L4 | A match you quit counts as left, neither won nor lost | A restart after ten seconds shouldn't be a loss |
| L5 | Allies are computer allies and, in co-op, your partner. Your own sentries aren't | Friendly fire on a sentry you placed isn't a teammate |
| L6 | Added to what is saved every 10 s and at the end of a match, never overwritten | Closing the tab loses at most 10 s, and two open tabs don't erase each other |
| L7 | Kept in the browser, like stars and unlocks | No accounts. So the hosted site and the dev server count apart, as do two Macs, and clearing the browser's data clears it. A backup code to copy and paste could come later, for stars too |

## A bug to fix with it

`RunStats` was written when your only allies were your sentries. Since computer allies and co-op, destroying one counts as a kill: in the summary, on the kill board, toward stars, and as a red hitmarker. Fixed in step 1: only the other side counts, and friendly fire is counted apart.

## Build order

1. **Count it** (`RunStats`): sides told apart (the bug above), kills per weapon, deaths, friendly kills by unit and damage, time per vehicle.
2. **Keep it**: `PlayerStats`, pure: adds a match's numbers to the saved ones, picks the favorites, reads and writes the save.
3. **Show it**: the menu page, with the summary's tables and pictures.

## Files

| New | Changed |
|---|---|
| `src/app/PlayerStats.ts` | `src/app/RunStats.ts` |
| `src/app/playerStatsMenu.ts` | `src/app/GameSession.ts` (sides, deaths) |
| `tests/app/PlayerStats.test.ts` | `src/app/main.ts` (saving), `src/app/titleMenus.ts` (the menu item) |
| `tests/app/playerStatsMenu.test.ts` | `tests/app/RunStats.test.ts`, `tests/app/titleMenus.test.ts` |

The simulation doesn't change.

## Tests

- Destroying an ally is no kill and earns no stars; it shows as friendly fire, by unit. A partner counts; your sentry doesn't.
- A kill goes to the weapon that made it, burning to death included.
- Two matches add up; saving twice in one match doesn't count it twice.
- Favorites by L3, with ties; none yet shows a dash.
- A damaged or older save loads without losing the rest.
- Self-inflicted deaths shown inside the total; days, hours, minutes and seconds.
- By eye: the three pages, empty and full.
