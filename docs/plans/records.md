# Records and challenges

_Status: built 2026-12-29 (1.9.0). Step 6 of the [garage plan](garage.md). Built while Brendan was away, on his go-ahead for the plan's steps; the goals and their pay are first guesses for him to change._

## Records

- The most waves cleared in one run on each map, in each vehicle, and the most campaign rooms held, kept in this browser (`hardpoint.records`). Runs with another player are kept apart.
- Shown on each map's card ("Best: 7 waves"), on Player stats → Records with the vehicle it was done in, and on the summary when beaten ("New best: 7 waves cleared (was 5)").
- Rooms mode keeps none. Waves skipped by a head start don't count as cleared.

## Challenges

- 17 goals (`src/sim/defs/challenges.ts`, data only), each paid once: enemies destroyed, by kind, run over, with deployables, with many weapons; waves in one run, in each vehicle, with another player, across maps; campaign rooms.
- Main menu → Challenges: what is left with how far along it is, and what is done. One finished shows on the summary with its stars.
- They are worked out from the saved stats and records, never counted by themselves, so what was done before they existed pays the next time the menu opens.
- Together they pay 89 stars, about a fifth of what the garage sells, paints and decals included.

## What counts

The same matches the player stats count: not the sandbox, and not a match where the playtest panel or invincibility was used. The playground (`?arsenal=on`) counts for neither (Brendan, 2026-12-31): its stats are kept apart and still show on the Player stats page.

## Files

`app/records`, `app/challenges` (both pure, tested), `defs/challenges`; `app/titleMenus`, `app/playerStatsMenu` and `main.ts` show them.
