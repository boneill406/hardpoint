# M7-2b plan: enemy variety

_Status: **approved 2026-12-15 (Brendan), heavy first, with less front armor (9 hits, not 14).** Tasks 1 and 1b built. Heavy retuned and bodies picked the same day (below)._

_ Numbers are starting values; Brendan's runs on the M7-2a difficulty may move them._

**Why:** the first playtests were repetitive ([`playtests.md`](../playtests.md)). Every enemy is the same tank, so each wave is the same fight with more of them. Each new enemy should ask for a different answer from the player.

**Scope change:** the slice allowed one enemy type (`vision.md`, GDD §5 and §10). Brendan lifted that on 2026-12-15. Task 1 updates those documents.

## The roster

| | Scout (Humvee) | Light tank (today's insurgent) | Heavy tank | _Player (medium), for scale_ |
|---|---|---|---|---|
| What it asks of you | Keep moving, watch your back | Aim, use cover | Flank it, or lure it over mines | |
| Hull (u) | 1.9 × 1.1 | 2.0 × 1.35 (was 2.4 × 1.6) | 2.9 × 1.8 | _2.4 × 1.6_ |
| Health | 30 | 60 | 120 | _100_ |
| Armor: front / side / rear | 1 / 1 / 1.25 | 0.65 / 1 / 1.5 | 0.48 / 0.85 / 1.5 | _0.65 / 1 / 1.5_ |
| Top speed, turn rate | 6.5 u/s, in arcs | 4 u/s, 1.4 rad/s | 2.5 u/s, 0.8 rad/s | _7 u/s, 2.3 rad/s_ |
| Turret traverse | 3 rad/s | 1.8 rad/s | 1.3 rad/s | _4 rad/s_ |
| Guns | Machine gun | Light cannon, 12 damage | Cannon, 30 damage, and a machine gun | |
| Light cannon hits to kill: front / side / rear | 2 / 2 / 1 | 4 / 3 / 2 | 10 / 6 / 4 | |

### Guns
- **Scout, regular machine gun, weakened.** The player's machine gun does 24 damage a second, which would kill the player through the side in about 4 s. The scout's fires **1 s bursts** (12 rounds, 1 damage each), then pauses 1.5 s, with the usual 0.5 s warning sign before each burst: about 4 damage a second if every round hits, like a light tank's cannon. The heavy MG suits a tougher vehicle: the Stryker, later.
- **Light tank:** today's numbers, in the light cannon's look.
- **Heavy, cannon:** 30 damage, 4 s reload, **1 s warning** (twice the normal), breaks cover. Dodge it or lose a third of your armor to a side hit.
- **Heavy, machine gun:** the scout's, on the turret beside the cannon. It stops you sitting in front of it between cannon shots. Both guns follow the one slow turret, so getting round the side escapes both.

## Bodies
Each must be recognizable from above by outline alone. All keep the insurgent colors and the current blocky style.
- **Scout:** a Humvee. Four visible wheels outside a narrow body, a sloped hood, a windshield, and a machine gun on a small ring mount on the roof. The front wheels steer and all four roll.
- **Light tank:** after the British Scorpion (Brendan, 2026-12-15): a long sloped nose, a small round turret set toward the back, a thin gun. The present model, scaled, looked like the player's.
- **Heavy:** after the M1 Abrams (Brendan). A wide, low, flat-sided **turret that covers most of the hull**, angled at the front and with a long overhang at the back; a long thick barrel; side skirts over the tracks. Its machine gun sits on a roof mount, easy to see from above (Brendan).
- **Weak spot:** every tank already takes ×1.5 damage in the back. On the heavy, the model shows it: plates on the front and sides, but at the back of the hull an open engine grille with a faint heat glow.

## Waves that vary
Each wave has two or three **lineups**, and the run's seed picks one. Gates stay random as now. S = scout, L = light tank, H = heavy; `+` = a later group.

| Wave | Lineup A | Lineup B | Lineup C |
|---|---|---|---|
| 1 | L | S + S | — |
| 2 | L + L | L + S S | — |
| 3 | L L + L | S S + L L | H + L |
| 4 | L L L (spread) + L | H + S S | S S + S S + L |
| 5 (eased 2026-12-16, P60) | L L + L + H | H + L L + S S | S S + H + L |

Lineups with a heavy have fewer vehicles, so the lineups in a row should be about equally hard. Balancing that is most of the tuning.

## Decisions

| # | Question | Proposal |
|---|---|---|
| D1 | How enemies are defined | An `EnemyDef` (vehicle + AI) per type in `defs/enemies.ts`; a spawn group lists which ones it brings. `GateSpawner` and `WaveSurvivalMode` pick lineups with the sim's `Rng`, so a seed still replays exactly |
| D2 | How the Humvee moves | A new `WheeledLocomotion`: it turns only while rolling, tighter at low speed. `Locomotion` was designed for this; the interface doesn't change |
| D3 | How the scout fights | A new `ScoutController` that reuses path following, line of sight and the ally check: circle the player at 5–8 u, gun on the player, break away and come round again when blocked. `AiController` stops to shoot, which is the opposite, and is already long |
| D4 | Warning before a burst, not every round | `WindupLimiter` gets an option to wind up once per burst. Today each round would need its own 0.5 s |
| D5 | Two guns on one enemy | `AiController` also holds the secondary trigger when on target. Each gun keeps its own warning sign |
| D6 | Heavy's width | 1.8 u. Enemy routes keep 1.0 u from cover, so a 1.8 u hull has 0.1 u to spare. If soak runs show it scraping, it gets its own navigation grid with more room |
| D7 | New bodies | `TankModel` builders beside `PrimitiveTankModel`, chosen by a `look` on the vehicle def. Hit flash, silhouette, shadows, heat glow and recoil keep working through that interface |
| D9 | The heavy's machine gun has no warning sign (found while building) | Its sign would sit on top of the cannon's, which is the one that matters. So D4 waits for the scout |
| D8 | Not now | Stryker (autocannon or heavy MG), crate layouts per run, cards between waves: post-slice backlog |

## Build order
Each task is merged and playable on its own.

| # | Task | What you can try | Status |
|---|---|---|---|
| 1 | **Roster and lineups:** D1, D4, D5; the heavy's numbers on the present body, scaled up; the light tank shrunk; GDD and vision updated. Until the scout exists, lineups use light tanks and heavies only | Flanking a heavy; whether the smaller light tank feels right | ✅ built |
| 1b | **Smarter enemies** (see below) | Being flanked; enemies that duck behind cover | ✅ built |
| 2 | **Heavy and light bodies** (D7) | Telling the three tanks apart by shape; the heavy's weak spot | ✅ built |
| 3 | **Scout:** wheels, controller and Humvee body (D2, D3), already in the lineups | Being circled | ✅ built |
| 4 | **Final waves:** tune the lineups (scouts joined them in task 3) | Full runs; about 2 minutes is the target (was 3–5) | Wave 5 eased (P60); waiting on Brendan's runs |

**Testing:** unit tests for wheels (no turning on the spot), burst warnings, lineup picks (same seed, same waves), hits to kill per face, and the scout keeping its distance. Soak runs cover every lineup, and check that scouts and heavies never get stuck. Frame rate at the busiest lineup in Chrome must stay at 60.

**Main risk:** the scout. Circling among crates with wheels that can't turn on the spot is where vehicles get stuck. If it isn't fun or reliable after a reasonable try, the fallback is the Humvee body on track-style steering, with the same gun.

## Task 1b: smarter enemies (approved and built 2026-12-15)
Brendan noticed that enemies don't use cover or flank. Right: cover is only a small preference when they change spots, and they always take the nearest spot with a view of you. Once parked, they trade shots in the open.

| Change | How | Who |
|---|---|---|
| **Shoot, then hide** | After firing, a tank with cover close by pulls back behind it while it reloads, then comes out to shoot again. Now and then it stays out, so it isn't clockwork | Light tanks |
| **Flank** | When another enemy already has you in its sights, a light tank prefers a spot to your side or rear over the nearest one | Light tanks |
| **Push** | Keeps coming and holds your attention | Heavy |

The point is teamwork you can read: the heavy pins you in front while light tanks work round the sides. All of it is new `AiDef` numbers plus one new AI state (`cover`); the player still gets the warning sign before every cannon shot.

**Risks:** enemies that hide too well make a run slow rather than hard, so hiding is kept short (one reload). More driving round cover means more chances to get stuck, which the soak runs check.
