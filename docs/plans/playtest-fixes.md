# Plan: playtest fixes (2026-12-13)

_Approved by Brendan 2026-12-13. Step 5 of `plans/spike-wrapup.md`; the 2026-12-13 playtest results are in `pending.md`. One branch per task from `main`._

## Decisions (Brendan's picks)
| # | Decision |
|---|---|
| D1 | Rear armor ×1.5 (was ×1.25), on the shared tank profile, so the player's rear too. Insurgents tried at 50 health, too weak (Brendan): back to 60. Light cannon: front 4 hits, side 3, rear 2 (37.5 a hit) |
| D2 | Heat bar warms sooner (yellow by 25%, orange by 50%, red by 75%). Heat-limited barrels glow smoothly from their own color through red and orange to yellow-hot (pure white looked unreal) and back; no abrupt steps |
| D3 | Crate breaks throw planks and slats, not small crates |
| D4 | Summary: deployables show used · damage · kills (kills always, even 0), not accuracy; a sentry's damage and kills count for its owner |
| D5 | Enemy health: damage stages on the tank (engine smoke below half, sparks and smolder below a quarter) and a thin bar for ~2 s after each hit, enemies only; no always-on bars |
| D6 | Pad aim: crosshair on the aim-assist target, else at the set range (stopping at walls); aim line solid to the first obstacle, dotted beyond (lobbed weapons: a dotted arc to the landing point); lobbed shots land on the assist target; range starts at 8 u, 4–18 u, D-pad up/down in 2 u steps, kept across the run |

## Tasks
| Task | What | Status |
|---|---|---|
| P1 | Insurgent health 50, rear ×1.5 (D1) | Done |
| P2 | Heat bar and smooth barrel heat glow (D2) | Done |
| P3 | Crate planks (D3) | Done |
| P4 | Deployable summary stats (D4) | Done |
| P5 | Damage stages and brief enemy health bar (D5) | Done |
| P6 | Pad aim: crosshair, aim line, auto-range, D-pad range (D6) | Done |
| P7 | Crosshair weapon gauges (Brendan, 2026-12-14): split ring, heat / reload / magazine / stock gauges by trigger; charge and energy undecided | Done |
| P8 | Crosshair editor (Brendan, 2026-12-14): a full ring with every gauge on one layer outside it; the look as data (`CrosshairStyle`), edited live in the weapon picker (L), saved in the browser (T-161) | Done |
| P9 | Reticles and two circles (Brendan, 2026-12-14): the reticle (an outer shape and a center mark, kept apart) inside an inner circle, every indicator on one outer circle, each side's gauge bounded to a sub-arc (40–120°), rounds pack then shrink to fit; reticle presets; the editor folds away | Done |
| P10 | Barrel marker merged into the center mark (Brendan, 2026-12-14): it moves to the barrel point while the turret catches up and snaps back inside the inner circle (plus a snap slider); or none. Utility rounds and the slashes (now ticks) on the outer circle | Done |
| P11 | Aim line stops at the reticle's inner circle; crosses drawn as one shape (Brendan, 2026-12-14) | Done |
| P12 | Swarm as three pips; indicators faded next to the reticle; "Set as default" in the editor; aim line stops at an obstruction (Brendan, 2026-12-14) | Done |
| P13 | Rounds as dashes on the outer circle; hitmarker (kills red) and deployable-hit flash; Brendan's look as the default (2026-12-14) | Done |
| P14 | Round gap (tighter dashes for one weapon's rounds); no feedback for deployable hits (Brendan, 2026-12-14) | Done |
| P15 | Mines back to the tick gap; spent cases scale gently with gun size (Brendan, 2026-12-14) | Done |
| P16 | Indicator walkthrough, slice group: MG heat arc with the HUD's fixed gradient; mines empty left to right (Brendan, 2026-12-14) | Done |
| P17 | Weapon icons: a projectile side view beside each crosshair indicator and on each HUD weapon row, distinct per weapon; editor toggle, on by default (Brendan, 2026-12-14) | Scrapped (P17b): reverted, kept at tag `spike/weapon-icons`, post-slice |
| P18 | Indicator walkthrough, magazines and rounds: a reloading magazine's rounds stay the reloading color until all are back; mines keep fixed pips (first spent refills first, new mines from the leftmost loaded) (Brendan, 2026-12-14) | Done |
| P19 | Crosshair arcs for the energy weapons (the HUD's reactor bar, re-arm tick blinking red while locked) and the railgun (orange while charging); mortar reload 3 → 5 s (Brendan, 2026-12-15) | Done |
| P20 | The railgun's charge in its beam's blue, dull to bright as it fills, on the crosshair and the HUD (Brendan, 2026-12-15) | Done |
| P21 | The railgun's gauge (crosshair and HUD) blinks twice just before it fires; recharge 2 → 2.5 s (Brendan, 2026-12-15) | Done |
| P22 | Railgun recharge 2.5 → 3.5 s: powerful, so a slower reload balances it (Brendan, 2026-12-15) | Done |
| P23 | Run summary: a "Performance" table with the run's lowest fps and worst frame, on while playtesting, `?perf=off` hides it (Brendan, 2026-12-15) | Done |
| P24 | Bug: after a restart the weapon panel showed the default weapons instead of the picked ones the tank had (Brendan, 2026-12-15) | Done |
| P25 | Heavy cannon reload 1.8 → 3 s: too powerful (Brendan, 2026-12-15) | Done |
| P26 | Loadout screen before the round, and from the summary, `?arsenal=on` only (Brendan, 2026-12-15) | Done |
| P27 | Heavy MG damage 6 → 4, chain gun 3 → 2, in line with the machine gun's 2 (Brendan, 2026-12-15) | Done |
| P28 | Damage smoke, sparks and embers on the player's tank too, as on enemies (Brendan, 2026-12-15) | Done |
| P29 | Heavy cannon reload 3 → 2.5 s: 3 was too slow after about 15 rounds with different weapons (Brendan, 2026-12-15) | Done |
| P30 | Plasma caster: a bolt every 0.5 s (was 0.4) for 30 reactor (was 20), so 3 from full, not 5: the most effective weapon against every tank (Brendan, 2026-12-16) | Done |
| P31 | Drive any vehicle in the sandbox: `?mode=sandbox&chassis=light`, `heavy` or `scout` (Brendan, 2026-12-16) | Done |
| P32 | A model of its own for every gun; the chain gun's six barrels spin (Brendan, 2026-12-16) | Done |
| P34 | Shots, flashes, smoke and casings start at each gun's drawn muzzle, whatever gun is on whatever hardpoint (Brendan, 2026-12-16) | Done |
| P35 | Lobbing guns (grenade launcher, mortar, flame projector) tip up to match their arc (Brendan, 2026-12-16) | Done |
| P36 | Small, medium and large hardpoints: a weapon fits its own size or bigger, and each vehicle offers only what fits (Brendan, 2026-12-16) | Done |
| P37 | Broken crates throw more debris: 80 pieces (was 26), some of them small chips that fly far, lying 4–7 s (was 2.5) (Brendan, 2026-12-16) | Done |
| P38 | The Humvee's damage smoke comes from its engine, in front (Brendan, 2026-12-16) | Done |
| P39 | Deployables show on the tank: what the utility slot carries, stowed on the rear deck (follow-up to P32, 2026-12-16) | Done |
| P40 | Rear-deck models removed until Brendan has a look he likes: they hid the vents and stayed after use (2026-12-16) | Done |
| P41 | Enemies fire from further out: heavy 26 u, light 20 u (were 16); scout stays 11 (2026-12-16) | Done, to playtest |
| P42 | Second mount small; grenade launcher small; new light missile pod; gauss gun medium; walker two medium; a recoil limit per vehicle (2026-12-16) | Done, to playtest |
| P43 | Summary: each gun's line is "25 / 31 (81%) · N damage", without the "shots landed" label (2026-12-16) | Done |
| P44 | Dev panel: the player vehicle "tank" reads "player tank" (the URL value stays `tank`) (2026-12-16) | Done |
| P45 | Missile pod: 14 direct + 10 splash per rocket (was 10 + 8); the light pod stays 9 + 7 (2026-12-16) | Done, to playtest |
| P46 | Muzzle bursts of lobbing guns (flame projector, mortar, grenade launcher) leave along the raised barrel, not level (2026-12-16) | Done |
| P47 | Summary: kills by kind of vehicle with side silhouettes, and "Defeated by" (2026-12-16) | Done |
| P48 | Walker: both arms swing in so their shots meet at the crosshair, and each gun gets its own aim line (2026-12-16) | Done, to playtest |
| P49 | Effects: sharper missile and autocannon blasts, a clear burning look, no flicker as smoke screens fade, autocannon cases thrown per shot (2026-12-16) | Done, to playtest |
| P50 | Walker arms meet no nearer than 5 u, however close the crosshair; burning tanks toned down a little (2026-12-16) | Done, to playtest |
| P51 | Chain gun: one shot per barrel passing the top, so barrels, fire rate and HUD spin agree; longer, slimmer gun (2026-12-16) | Done, to playtest |
| P52 | Chain gun: barrels blur into a drum near full spin, all of them heat up (no green one), 0.85 u long (2026-12-16) | Done, to playtest |
| P53 | Chain gun: spin-up 1.5 s (was 1), spin-down 0.8 s (was 0.5) (2026-12-16) | Done, to playtest |
| P54 | Chain gun: no shot until 30% spin, 0.25 s after pressing (2026-12-16) | Done, to playtest |
| P55 | Player tank's body after the Panzer IV, the plain one of three versions (2026-12-16) | Done |
| P56 | Scout's roof mount small (was medium) (2026-12-16) | Done |
| P57 | Laser charge look: sparks drawn into the emitter, growing glow and floor light (2026-12-16) | Done, to playtest |
| P58 | Heavy tank: dark louvered engine deck, dull glow only in the rear exhaust (2026-12-16) | Done, to playtest |
| P59 | Shaders compiled while loading, so the first shot no longer freezes the game once per browser (2026-12-16) | Done |
| P60 | Wave 5 eased: one heavy at most, more time between groups, 30% repair before it (2026-12-16) | Done, to playtest |
| P61 | Hot barrels glow from the tip, fading to cold steel at the base (2026-12-16) | Done, to playtest |
| P62 | Readability check: thinner black and wreck smoke; sparks and a shake when vehicles ram; laser sparks gather at random; wider Humvee with a sloping back (2026-12-16) | Done, to playtest |
| P63 | Rooms mode: difficulty score for fights, and fights generated to match each room's difficulty (2026-12-16) | Done, to playtest |
| P64 | Humvee slightly longer, 1.9 → 2.15 u; circles at 8 u and fires from 13 u (were 6.5 and 11) (2026-12-16) | Done, to playtest |
| P65 | Enemies carry the player's weapons, tuned down; their machine guns overheat and glow. Waves: new cover every run, and no enemies from a gate within 9 u of you (2026-12-16) | Done, to playtest |
| P66 | Rooms: 40 × 34 u (were 32 × 26) with more cover, and no enemies from the wall you came in by (2026-12-16) | Done, to playtest |
| P67 | Damage smoke from the player's two engine vents, not the hatch between them (2026-12-16) | Done, to playtest |
| P68 | Fire on a vehicle dies down over its last 1.5 s instead of vanishing (2026-12-16) | Done, to playtest |
| P69 | Smoke: light tanks back behind cover, heavies stand and shell where they last saw you, Humvees charge through firing; all shoot back when hit (2026-12-16) | Done, to playtest |
| P70 | Your vehicle, with its side profile, on the run summary (2026-12-16) | Done |
| P71 | A utility slot on the walker, with the mine layer by default (2026-12-16) | Done, to playtest |
| P72 | Laser: every spark is in before the beam fires (2026-12-16) | Done, to playtest |
| P73 | Floors rated 171 instead of 210; the summary's vehicle row is "Played as", set apart (2026-12-17) | Done, to playtest |
| P74 | Floors rated 190 (2026-12-17) | Done, to playtest |

Crosshair indicators (heat, reload, charge round the reticle) follow as their own track (Brendan).
