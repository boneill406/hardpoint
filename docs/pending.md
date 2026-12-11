# Pending — waiting on Brendan

_Parked 2026-12-09 while Brendan is short on testing time. Claude asks about these when he's back to playtesting (or at the start of any session where it fits). Tick items off here; move decisions into the GDD, plans or dev log as usual._

## First thing next session (Brendan, 2026-12-10, on `spike/walker`)
Brendan asked that nothing change until then. In this order:
1. **Smoke screen visual bugs:** odd circles showing while it fades away; a visual bug involving the tread marks; "etc." Ask him for details first, then look.
2. **Smoke launcher recharge:** 15 s, like the EMP (now 2 charges, one back every 10 s). Ask whether that means 1 charge or 2 charges at 15 s each.
3. **Mine layer recharge:** maybe 15 s too (now 4 charges, 6 s each). Brendan said "maybe"; confirm before changing.
4. **American spelling sweep** (approved): rename British spellings in code, comments and docs (`colour` → `color`, "grey", "centre", "behaviour", "armour", …; ~81 files), one commit, behavior unchanged, all checks rerun.

## Needs a quick playtest
| # | Item | What to report | Blocks |
|---|---|---|---|
| 1 | **Gamepad run-through**: start from the title with A, pause / resume with Start, menus with D-pad / stick, A and B, one full **win** and one full **loss** on the pad | Anything that didn't work | Slice sign-off (GDD §11) |
| 2 | **Pad aim settings**: stick aim speed (`STICK_AIM`: follows past half push, 3 rad/s) and aim assist (`AIM_ASSIST`: 8° cone, 22 u, 1 rad/s pull) | Too slow / fast, too sticky / weak | — |
| 3 | **Frame rate**: last reading 50 fps, cpu ~11 ms, ~290 draws (target 60 fps on an M1 MacBook Air). Which Mac is this? A Safari profile would pin down the remaining fixed cost: Timelines → record ~5 s of wave 5 → JavaScript & Events → Call Trees → Bottom Up → screenshot the top ~15 rows | Mac model + profile screenshot | M7-3 |

## Needs a decision or a look in play
| # | Item | Options / current state |
|---|---|---|
| 4 | MG heat bar colours "don't feel quite right" | Gradient `#c2cc4b` → yellow → orange → red, fixed across the bar |
| 5 | Barrel bob when the turret starts / stops turning | Yes / no (render-only) |
| 6 | Point-blank shots show for only one frame | Recheck now muzzle flash and recoil exist; fix would be a ~3-frame minimum visible flight |
| 7 | Enemy health bars in the finished game | Keep or drop (now a debug overlay, on by default) |
| 8 | MG barrel heat glow is subtle (a glint at the coax tip) | Fine / want more (would need a shimmer or halo, not just colour) |
| 9 | Tread marks may be too bold | `TREAD_MARKS.opacity` (0.32) |
| 10 | Cannon smoke trail thickness | `SHELL_TRAIL.size` |
| 11 | Older: handling values, reverse steering (T-53), camera framing never formally signed off | Feel in play |

## Ready to build when Brendan says
| # | Item | Notes |
|---|---|---|
| 13 | ~~**Smoke launcher** (walker spike)~~ Built 2026-12-10 | Was decided, not built: pops around your tank, ~5–6 u, 8–10 s; AI stops firing and repositions, sometimes fires blind. Details in `design/weapons.md` (Deployables) |

## Needs a download
| # | Item | Notes |
|---|---|---|
| 12 | **Sounds (M6-6)**: Kenney CC0 packs [Impact Sounds](https://kenney.nl/assets/impact-sounds) and [Sci-fi Sounds](https://kenney.nl/assets/sci-fi-sounds) | kenney.nl blocks automated downloads; Brendan downloads, unzips, tells Claude where |

## Still to do after those
- M6 follow-up and readability pass (plan D18–D19), then M6 done-when.
- M7: playtests (`docs/playtests.md`), balance pass, bug bash, GDD §11 checklist, slice retro.
