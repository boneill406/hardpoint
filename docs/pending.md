# Pending — waiting on Brendan

_Parked 2026-12-09 while Brendan is short on testing time. Claude asks about these when he's back to playtesting (or at the start of any session where it fits). Tick items off here; move decisions into the GDD, plans or dev log as usual._

## ~~First thing next session~~ Done 2026-12-11 (`spike/walker`)
1. ~~**Smoke screen visual bugs:**~~ Fading splotches fixed. Floating thin marks: likely fix (tread decals no longer write depth; 2026-12-11 also no opacity fades or blurred shadows on the moving damage numbers, Safari stale paint); Brendan to confirm.
2. ~~**Smoke launcher recharge:**~~ 1 charge, 15 s.
3. ~~**Mine layer recharge:**~~ 4 charges, 15 s each.
4. ~~**American spelling sweep**~~ (approved): rename British spellings in code, comments and docs (`color` → `color`, "gray", "center", "behavior", "armor", …; ~81 files), one commit, behavior unchanged, all checks rerun.

## To fix (walker spike)
- **Projectile explosions (Brendan, 2026-12-14):** missile and autocannon impact blasts look smokier, slowed and more like a fire than an explosion (tank explosions look normal). No explosion effect changed since before P5 (2026-12-13); possibly the damage-stage smoke and sparks mixing in on damaged tanks, or a long-standing look he's noticing now. Revisit later.
- **Smoke screen fade flicker:** splotches still flicker while it fades, after the 2026-12-11 change (Brendan).
- **Floating thin marks:** Brendan is watching for them (2026-12-11: probably Safari stale paint from moving overlays, like the swarm lock-box trail he saw; both fixed); get a screenshot if they come back.
- **Cosmetics pass:** burning tanks need a new, readable on-fire look (Brendan); autocannon casing rate; laser charge look and sound.

## Playtest 2026-12-13 (Brendan, on the target Mac)
- **Done:** gamepad run-through (title, pause, menus, a win and a loss on the pad; item 1). Aim assist right. Point-blank shots fine (6). Cannon trail right (10). Handling and camera **signed off** (11; pad driving and aiming harder but doable, as expected). No barrel bob (5). Tread marks fine for now, but clunky and unpolished (9).
- **Frame rate (3):** 47 fps, worst frame 20 ms, in wave 5 (target 60).
- **To fix:** MG heat bar should warm sooner (yellow → orange → red earlier) (4). Crate break chunks look like tiny crates, goofy. Summary stats for the sentry turret and mine layer are odd (end-of-run table).
- **Decided (2026-12-13):**
  - **Pad aim:** the crosshair sits on the aim-assist target, otherwise at a set distance (stopping only at walls); an aim line on the pad, from the barrel, **stopping at the first obstacle** with a fainter dotted continuation to the crosshair (Claude's suggestion, Brendan asked; lobbed weapons: a dotted arc to the landing point); lobbed shots land on the assist target; with nothing locked, D-pad up/down steps the range (2 u), shown on the aim line. **Built (P6, 2026-12-13); needs a pad playtest.**
  - **Enemy health:** damage stages on the tank (engine smoke when damaged; sparks and smolder when badly damaged) plus a thin bar for ~2 s after each hit (item 7).
  - **Heat glow:** heat-limited weapons' barrels glow, fading **smoothly** from the barrel's color through red to white-hot as they heat and back as they cool, no abrupt color changes (item 8). Brendan also wants **crosshair indicators** developed (heat, reload, charge) as their own track.
  - **Order:** spike wrap-up plan first; these fixes then land on `main`.

## Needs a quick playtest
| # | Item | What to report | Blocks |
|---|---|---|---|
| 1 | **Gamepad run-through**: start from the title with A, pause / resume with Start, menus with D-pad / stick, A and B, one full **win** and one full **loss** on the pad | Anything that didn't work | Slice sign-off (GDD §11) |
| 2 | **Pad aim settings**: stick aim speed (`STICK_AIM`: follows past half push, 3 rad/s) and aim assist (`AIM_ASSIST`: 8° cone, 22 u, 1 rad/s pull) | Too slow / fast, too sticky / weak | — |
| 3 | **Frame rate**: last reading 50 fps, cpu ~11 ms, ~290 draws (target 60 fps on an M1 MacBook Air). Brendan's Mac (2026-12-13): **MacBook Air M1 (2020), 16 GB, macOS Tahoe 26.6.2**, the target machine itself. A Safari profile would pin down the remaining fixed cost: Timelines → record ~5 s of wave 5 → JavaScript & Events → Call Trees → Bottom Up → screenshot the top ~15 rows | Mac model + profile screenshot | M7-3 |

## Needs a decision or a look in play
| # | Item | Options / current state |
|---|---|---|
| 4 | MG heat bar colors "don't feel quite right" | Gradient `#c2cc4b` → yellow → orange → red, fixed across the bar |
| 5 | Barrel bob when the turret starts / stops turning | Yes / no (render-only) |
| 6 | Point-blank shots show for only one frame | Recheck now muzzle flash and recoil exist; fix would be a ~3-frame minimum visible flight |
| 7 | ~~Enemy health bars in the finished game~~ | Decided 2026-12-13, built in P5: damage stages on the tank and a bar for ~2 s after each hit |
| 8 | MG barrel heat glow is subtle (a glint at the coax tip) | Fine / want more (would need a shimmer or halo, not just color) |
| 9 | Tread marks may be too bold | `TREAD_MARKS.opacity` (0.32) |
| 10 | Cannon smoke trail thickness | `SHELL_TRAIL.size` |
| 11 | Older: handling values, reverse steering (T-53), camera framing never formally signed off | Feel in play |

## Ready to build when Brendan says
| # | Item | Notes |
|---|---|---|
| 13 | ~~**Smoke launcher** (walker spike)~~ Built 2026-12-10 | Was decided, not built: pops around your tank, ~5–6 u, 8–10 s; AI stops firing and repositions, sometimes fires blind. Details in `design/weapons.md` (Deployables) |
| 14 | ~~**Sentry turret** (walker spike)~~ Built 2026-12-11 | Needs a playtest: placement, how much fire it draws, 20 s / 60 s, the look. Details in `design/weapons.md` (Deployables) |
| 15 | **Barricade / shield / overshield** (Brendan, 2026-12-11: "not sure how I want this to exist") | **Barricade built 2026-12-11**, playtested 2026-12-12 (placement, health, raise, wear stages good). Blast damage and the smoke-free wear confirmed 2026-12-13. Done. Still undecided: a held **front shield** as an energy utility; **overshield** (extra health layer, no armor faces, decays) as an upgrade or pickup with the ammo pickups |

## Indicator walkthrough (Brendan, 2026-12-14): answers so far
- **P18 check:** magazine dashes (reloading color until the whole magazine is back) good; mines in fixed pips good.
- **Reload group** (heavy cannon, heavy rocket, mortar): crosshair arcs and HUD rows all fine.
- **16 · Mortar reload, ready to build when Brendan says:** he thinks it needs a longer reload, close to the heavy rocket's. Now 3 s (`MORTAR` in `defs/weapons.ts`); heavy rocket 5 s. A tuning change only; confirm the number (e.g. 5 s) before building.
- **Still to walk through:** placeholders (railgun, laser, plasma; T-160), then deployables (EMP, smoke, sentry, barricade). Then M7.
- Small docs fix for the next change: GDD §7's crosshair line still cites "P8–P16"; it should be "P8–P18" (the P17 revert reset it).

## Needs a download
| # | Item | Notes |
|---|---|---|
| 12 | **Sounds (M6-6)**: Kenney CC0 packs [Impact Sounds](https://kenney.nl/assets/impact-sounds) and [Sci-fi Sounds](https://kenney.nl/assets/sci-fi-sounds) | kenney.nl blocks automated downloads; Brendan downloads, unzips, tells Claude where |

## Still to do after those
- M6 follow-up and readability pass (plan D18–D19), then M6 done-when.
- M7: playtests (`docs/playtests.md`), balance pass, bug bash, GDD §11 checklist, slice retro.
