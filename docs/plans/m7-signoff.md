# M7 Plan: tuning and slice sign-off

_Status: **proposed** 2026-12-15, waiting on Brendan's approval. Milestone definition: [`milestones.md`](../milestones.md) § M7._

**Goal:** the slice meets every acceptance criterion in [`gdd.md`](../gdd.md) §11.
**Scope:** the slice only: light cannon, MG and mines, waves 1–5, **without** `?arsenal=on`. Playground weapons aren't balanced here (ADR-0007).

## Where each criterion stands
| GDD §11 criterion | Today | What's left |
|---|---|---|
| Full run, no page refresh | Win and loss played on the pad, 2026-12-13 | Confirm again on the final build |
| Front hits visibly weaker than flank and rear | Built and unit-tested; damage numbers show it | Brendan: is it noticeable in play? |
| Enemies path around cover, never permanently stuck | Unit-tested, including stuck recovery | Soak run (M7-4a) |
| Enemy shells hurt enemies; they hold fire when an ally blocks | Built | Soak run counts both |
| Keyboard/mouse and pad both play the full run | Pad done, 2026-12-13 | One full run on keyboard and mouse |
| No shots registering in empty space; treads never enter obstacles | Unit-tested | Soak run checks overlap; Brendan watches for it |
| 60 fps with wave 5 on an M1 MacBook Air | **47 fps**, worst frame 20 ms (2026-12-13) | **The main gap** (M7-3) |
| Simulation tests pass in CI | Yes | None |
| Fun test | Not asked yet | Brendan, at the end |

## Decisions to approve
| # | Question | Proposal |
|---|---|---|
| D1 | Order | Frame rate first, then bugs, then balance: a low or uneven frame rate changes how aiming and difficulty feel, so balancing before it is fixed would be done twice |
| D2 | How to find the frame time | Measure before changing anything. The last split (2026-11-30) was sim 0.4 ms, everything else 16.3 ms, so the simulation isn't the problem. Compare the existing switches (`?bloom=off`, `?shadows=off`, `?silhouette=off`, `?res=1`), then one Safari profile |
| D3 | If 60 fps isn't reached | Come back with the cost of each remaining effect and let Brendan choose what to lower. No silent quality cuts, and the GDD target isn't changed without him |
| D4 | Finding bugs | A **soak run**: many seeded runs of the real simulation with no graphics, an AI driving the player's tank, checking rules every tick. A failing seed can be replayed exactly with `?seed=N` |
| D5 | Balance | Brendan plays, numbers change in `defs/` only, one small batch at a time. The soak run's AI is not a person, so its results are for finding bugs, not for judging difficulty |
| D6 | Parked cosmetics | Stay parked (missile and autocannon explosions, smoke fade flicker, burning look, casing rate): all are playground weapons. Tread marks ("clunky, unpolished") are in the slice: revisit only if they bother Brendan in playtests |

## Tasks (build order)
| Order | Task | Needs Brendan | Status |
|---|---|---|---|
| 1 | **M7-3a Measure:** wave 5 readings with each switch, and a Safari profile | Yes | ⬜ |
| 2 | **M7-3b Fix** what the numbers point to. Candidates below | Re-measure | ⬜ |
| 3 | **M7-4a Soak run:** script and checks; fix what it finds | No | ⬜ |
| 4 | **M7-1 Playtests:** 3 or more full runs, notes in `docs/playtests.md` | Yes | ⬜ |
| 5 | **M7-2 Balance pass** from those notes | Replay | ⬜ |
| 6 | **M7-4b Bug bash:** whatever the playtests turned up | Confirm | ⬜ |
| 7 | **M7-5 Sign-off:** GDD §11 checklist, `docs/slice-retro.md`, `CHANGELOG.md` (T-28) | Fun test | ⬜ |

Tasks 1 and 3 don't depend on each other, so the soak run can be built while Brendan measures.

### M7-3b candidates (suspects until measured)
- **Crosshair:** `Crosshair.setGauges` rebuilds the round dashes' SVG every frame, even when nothing changed. Added after the last profile. Fix: redraw only on change.
- **Particles:** about 90 pooled systems, each with a per-frame cost. Fix: skip the idle ones.
- **Shots:** one new mesh per shot (T-85). Fix: pool them.
- **Crates and pillars:** a mesh and material each, drawn again for shadows. Fix: instance them.
- **Crate breaks:** the whole nav grid is rebuilt, about 10 ms (T-104). A hitch, not an average cost. Fix: re-test only nearby cells.

### M7-4a soak checks
Every tick: no tank inside a wall, prop or other tank beyond a small tolerance; nothing outside the arena; no invalid numbers; no enemy that wants to move staying put for more than 5 s. Every run ends within a time limit. Counted and reported: enemy-on-enemy hits, and shots held because an ally was in the way.

A short version (a few seeds) joins the test suite; the long one is a separate command.

### M7-2 questions for the playtests
- The waves were tuned for the old cannon (50 damage, 1.5 s reload). The light cannon does 25 every 0.9 s, about 17% less damage over time, and **the one-shot rear kill is gone** (now 2 hits). Is flanking still worth it?
- Mines joined after the waves were set. Do 3 charges at 30 s each make waves 4 and 5 too easy?
- Does +20% armor between waves keep a bad wave 2 from deciding the run?
- Does wave 5 still have enough cover (GDD §6)?

## Done when
Every GDD §11 box is checked, the fun test included, and the retro is written. Then ADR-0007's next step applies: playground content graduates into milestones one family at a time.
