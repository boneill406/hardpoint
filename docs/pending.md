# Pending — waiting on Brendan

_Parked 2026-12-09 while Brendan is short on testing time. Claude asks about these when he's back to playtesting (or at the start of any session where it fits). Tick items off here; move decisions into the GDD, plans or dev log as usual._

## Hardpoint on a phone (Claude, 2026-12-31)
Built while he was away ([plan](plans/mobile.md)); never seen on a real phone. Ask him, Liam and Aidan:
- **Frame rate:** what does the summary's Performance table say (lowest fps, worst frame)? Does the phone get hot? Settings → Quality: low, or Resolution, if so.
- **Touch:** is the look speed right? Is backing up when you push back what they expect, or should the tank turn round? Are the fire buttons in reach? Is the pull toward enemies helpful or annoying?
- **Controller:** does it pair and work in Safari and from the Home Screen? Does the screen stay on?
- **Layout:** is anything under the camera cutout or the bar at the bottom? Is any text too small?

## The garage plan, built while he was away (Claude, 2026-12-29)
Playtest rows P135–P141. Ask him:
- **Vehicles:** is each worth driving (scout 15★, heavy 25★, walker 35★)? Balanced only from numbers and AI pilots (T-300).
- **Weapons:** the rebalance is agreed in outline ([his answers and the order](design/weapon-balance.md)). Lob aiming is built (1.13.0): does it make the mortar, grenades and flame projector usable in the chase view? Does the lock pick the enemy he means? The mortar's damage waits for his answer.
- **New numbers** (1.14.0): is each worth picking now? Too strong: heavy cannon, flamethrower, a full missile rack on a light tank? Is the laser still weak? Is plasma dull at one bolt every 1.2 s?
- **Prices and pay:** paints 3–8★, decals 2–8★, ally Humvee 10★, ally medium tank 16★, 17 challenges paying 89★.
- **Tanks breaking cover** (T-301): does cover go too fast? Nothing puts crates back.
- **Menu battle:** does it hold the frame rate, now also behind the co-op lobby?
- **On the pad:** none of the new screens or the walker's layout has been tried.

## Alcoves (Brendan, 2026-12-31)
"A bit too narrow and the alcoves should be deeper": the lane is 10 u across (was 6) and the alcoves 16 u deep (were 12) since 1.12.0. Right now? The alcoves are still 8 u wide.

## Fog of war (Claude, 2026-12-28)
Off since 1.3.0: Brendan isn't sure of it yet. Keep, change or drop? To try it: V for the overhead view, then the playtest panel (T) → Fog of war. Is the haze clear but not distracting? Is lobbing over cover still worth it when you can't see the target? On Liam's Mac: does the frame rate drop with it on (playtest panel, T)?

## ~~First thing next session~~ Done 2026-12-11 (`spike/walker`)
1. ~~**Smoke screen visual bugs:**~~ Fading splotches fixed. Floating thin marks: likely fix (tread decals no longer write depth; 2026-12-11 also no opacity fades or blurred shadows on the moving damage numbers, Safari stale paint); Brendan to confirm.
2. ~~**Smoke launcher recharge:**~~ 1 charge, 15 s.
3. ~~**Mine layer recharge:**~~ 4 charges, 15 s each.
4. ~~**American spelling sweep**~~ (approved): rename British spellings in code, comments and docs (`color` → `color`, "gray", "center", "behavior", "armor", …; ~81 files), one commit, behavior unchanged, all checks rerun.

## To fix (walker spike)
- **Floating thin marks:** Brendan is watching for them (2026-12-11: probably Safari stale paint from moving overlays, like the swarm lock-box trail he saw; both fixed); get a screenshot if they come back.
- **Weapon looks (Brendan, 2026-12-16, not urgent):** revisit some guns. Machine guns, the heavy one at least, have an ammo box on their side; the ammo would be inside the tank, not outside the turret.
- **Cosmetics pass:** laser charge sound (its look: done in P57, Brendan to judge). (Burning tanks and autocannon casings: done in P49, Brendan to judge.)

## Playtest 2026-12-13 (Brendan, on the target Mac)
- **Done:** gamepad run-through (title, pause, menus, a win and a loss on the pad; item 1). Aim assist right. Point-blank shots fine (6). Cannon trail right (10). Handling and camera **signed off** (11; pad driving and aiming harder but doable, as expected). No barrel bob (5). Tread marks fine for now, but clunky and unpolished (9).
- **Frame rate (3):** 47 fps, worst frame 20 ms, in wave 5 (target 60).
- **To fix:** MG heat bar should warm sooner (yellow → orange → red earlier) (4). Crate break chunks look like tiny crates, goofy. Summary stats for the sentry turret and mine layer are odd (end-of-run table).
- **Decided (2026-12-13):**
  - **Pad aim:** the crosshair sits on the aim-assist target, otherwise at a set distance (stopping only at walls); an aim line on the pad, from the barrel, **stopping at the first obstacle** with a fainter dotted continuation to the crosshair (Claude's suggestion, Brendan asked; lobbed weapons: a dotted arc to the landing point); lobbed shots land on the assist target; with nothing locked, D-pad up/down steps the range (2 u), shown on the aim line. **Built (P6, 2026-12-13); needs a pad playtest.**
  - **Enemy health:** damage stages on the tank (engine smoke when damaged; sparks and smolder when badly damaged) plus a thin bar for ~2 s after each hit (item 7).
  - **Heat glow:** heat-limited weapons' barrels glow, fading **smoothly** from the barrel's color through red to white-hot as they heat and back as they cool, no abrupt color changes (item 8). Brendan also wants **crosshair indicators** developed (heat, reload, charge) as their own track.
  - **Order:** spike wrap-up plan first; these fixes then land on `main`.

## Soldiers to try (Claude, 2026-12-17)
Now also in the waves (about 1 in 3 lineups) and the rooms: are those fights as hard as the ones with only tanks, and can you keep track of it all?

[`plans/infantry.md`](plans/infantry.md): individual soldiers and four kinds of squad: `?mode=sandbox&infantry=2&enemies=0&squad=rifles|rockets|guns|flamers`. Five open questions in the plan. New to judge: running, cover and peeking, the softer gunner. He may send video clips to match movement to, or pick a motion-captured model instead (T-185).

## Soldiers burning and falling (Claude, 2026-12-17)
Infantry 11: flames on soldiers, more falls, loose limbs, slumping against walls. Do they read well, and is anything goofy?

## Ask later (Brendan, 2026-12-17)
Props (below): ask him before working on them. **Playing as a soldier** was built while he was away (Infantry 9): `?mode=sandbox&chassis=soldier`, 1–4 change weapon, V cycles three views. Ask how it feels: speed, toughness, the guns, the first-person view. He played it 2026-12-17 (recording in `screencaps/`): faces and bodies look unrefined up close, to improve later.

## Props to pick (Claude, 2026-12-17)
[`design/props.md`](design/props.md): is the proposed first batch right (barrels, sandbags, bushes, then boulders and wrecks as looks)? Three questions at its end.

## Chase view: merged without its extras (2026-12-17)
V switches. The default since 2026-12-28, and the pad can look around in it (right stick; D-pad for lob distance): **not played on the pad yet, in chase or first person.** Is the turn speed right, does it need aim assist, and a button to switch views (T-291)? Still missing (T-182): fights eased for it, a radar, a sky, and closer-up detail on walls and models. First person only by `?view=first`.

## From the playtest results so far (Claude, 2026-12-28)
Brendan's results reach section 4 (up to E18). His two notes are acted on (2026-12-28): the scout backs up turning before it noses into cover (E14, T-284), and its MG fires 20-round bursts (E15). Both are marked Redo in the doc; ask whether the three-point turns look right and whether the scout is now too dangerous.
Settled: E10 (the heavy's shell takes 20 of 100 on your front, 30 on a side: the Expect was reworded). C12's MG lands a little off the crosshair in chase; he called it close enough. Eight rows he passed changed afterward and are marked Redo in the doc (S1–S3, S8, S9, C10, G6, G18); new rows W17–W19 and P103–P118 cover what was built Dec 26–28.

## Hosted co-op to try (Claude, 2026-12-28)
On Brendan's Mac: `git pull`, `npm install`, `npx wrangler login` (once), `npm run deploy` (it asks for a workers.dev subdomain the first time). Then main menu → Multiplayer → Host → Copy link, and send Liam the link. Playtest rows P102–P104: a whole run from two houses, a wifi drop, and Host / Join / a wrong code. Deployed 2026-12-28 and loading; co-op over it not tried yet. Since step 6 the lobby shows "Ping: you … ms · player 2 … ms": note both numbers in the session with Liam. Since step 5 the relay refuses a partner on another build: if one page says "A newer version is out", reload it. Main menu → Credits should list the soldiers, the guns and the engines. Not checked yet in Safari (headless Chrome only): if Safari's console shows a Content-Security-Policy error on the relay's socket, say so (`public/_headers`, `connect-src`).

## Campaign to try (Claude, 2026-12-27)
Boosts (2026-12-27, [plan](plans/boosts.md)): Store → Boosts ▸, then the loadout's Boost row. Prices (allies 6–20★, buffs 6–10★, head start 12★, star booster 10★ for ×2): too dear or too cheap once you've played a few runs? Is the head start's wave 6 a good place to begin? Map browser (menus step 5): Solo → Wave survival → Map; are the cover words (open, some cover, dense) right for the rooms as you know them? In co-op you can now pick a 40 × 34 room instead of the co-op arena: is it too tight for two plus 1.5× the enemies? Co-op lobby (menus step 4, 2026-12-27): both open `?coop=on` (or `?coop=host`); you set the match and Start once Liam is Ready. Does it flow? Liam should set Settings → Quality: low on his Mac (the lobby's match no longer carries URL picture options). Built while Brendan made lunch: `?mode=campaign` (solo) and `?coop=host&mode=campaign` on both pages. Ask: how hard do the rooms feel (since 2026-12-28: first room 11 → 37, farthest 48 → 159; allies at most 4 units, growing every second room, half repaired)? Is waiting for the partner before a room shuts all right? Do allies popping in beside you as the doors shut look acceptable (T-268; they were in your path until 2026-12-28)? Room after room, or `&doors=open` (the rooms you hold stay open to the fight): which does he like? Is 52 × 44 a good room size, and does it hold 60 fps on his Mac and 30+ on Liam's? Cards (step 4): are the offers worth picking, do they grow enough from room to room, and does a pad player need the pick on the pad (T-273)? Liam's fps with `?quality=low` (2026-12-27: 16 fps before, rendering-bound): if still low, which of res, shadows, bloom, ragdoll, hp mattered most? Unlocks (step 5): are the prices (4–25 stars, 251 in all since the menus plan's step 3, re-ranked by power: the flamethrower 14, the railgun 25) and the star rules (a room, five waves, 25 kills, +3 a win) about right?

## Ask later (Brendan, 2026-12-23, away)
"Do all the wreckage stuff now, I'll be gone a while, then concrete. Ask me these test follow-ups later." When he is back, ask again: do the wrecks look mangled enough (W3a, `/tools/wreck-gallery.html`, P83)? Wrecks as cover in a wave run (P82)? And the questions on whatever was built while he was away: W4, a wreck shot apart (P84: shoot a wreck until it goes); W3b, deaths in motion (P85: kill tanks with the heavy cannon or rockets and watch the turret and plates fly; `/tools/wreck-gallery.html?motion=0.5`); rooms with every enemy already inside (P87: `?mode=rooms`, go into a room: do they appear in a fair spot, is a room too hard or too thin all at once, does the pop-in bother you?); shovable wrecks (P88: in a wave run or `?mode=sandbox&enemies=3` (dummies' wrecks burn out for them to come back), ram a wreck, then push one steadily, and push one onto a soldier: too heavy, too light or right? Does an enemy shoving through a wreck to get at you look right?); a wreck shot apart bit by bit (P89: machine gun a wreck until it goes: do its guns, tracks and turret come off as it wears down, and do the pieces read as the wreck?).

## Work queue (Brendan, 2026-12-22)
In his order; he said to keep working through it.
1. ~~**Soldier models M3c:** the elbows (a balloon animal's twist) and his hands on the guns.~~ Done 2026-12-22: to judge up close and in play (P79 in the playtest plan).
2. **The ragdoll** (soldier models R1, R1b, R2): R1 (Rapier 3D) 2026-12-22; Brendan: "limbs flail and bend wrong". He compared two spikes and picked Jolt Physics: **R1b done 2026-12-23**, behind `?ragdoll=on`: soldiers shot dead go limp at the hit, burning ones after their run (ADR-0008, D34–D38). To judge in play (P81 in the playtest plan). **On by default since 2026-12-24** (Brendan: "ragdoll default too"; `?ragdoll=off`); the 60 fps check of a wave run with squads is still his to do (P81). R2 done 2026-12-24: shells, blasts and run-overs throw bodies (P92).
3. **Tank and Humvee wrecks and deaths** (P11b): "the destruction to the tank when destroyed should be proportional to the weapon that destroyed them"; the turret and other parts may come off or be blown off in some cases (dying by explosions), not always. Wrecks are cover. [Plan](plans/wrecks.md) approved 2026-12-23; W1 (cover), W2 (the look) and W3a (mangled by how hard it died: dents, turret askew or thrown, tracks off and lying unrolled, debris, a Humvee rolled over) done 2026-12-23. **Still to playtest in a match:** wrecks as cover in a wave run (P82; Brendan has only seen them in the gallery and sandbox so far), and W3a's degrees in play (P83). W4 (shot apart into charred pieces, P84) and W3b (the same deaths in motion, in Jolt, P85) done 2026-12-23, to playtest; Brendan asked for destructible concrete after the wrecks.
4. **Next after the wrecks** (Brendan, 2026-12-23: "after the wreckage can you do destructible concrete?"): destructible concrete barriers and walls ([plan](plans/concrete.md)): built 2026-12-23, **reverted and tabled 2026-12-24** (Brendan: "when it's damaged, the whole thing is pulverized"; destruction, concrete's and in general, should come apart bit by bit); then, if out of work: better object placement when maps are generated, and more kinds of objects ([`design/props.md`](design/props.md)).
5. **Rooms mode: enemies already in the room** (Brendan, 2026-12-23: "in rooms mode, rather than staggering enemies from different doors, you go into a room and they all spawn at the same time, like in robokill where the enemies were already in the room when you go in"). [Plan](plans/room-arrivals.md): **done 2026-12-23, to playtest (P87)**.
6. **Wrecks you can shove** (Brendan, 2026-12-23: "you can move vehicles around before they die but they become immovable after they die"; plan approved 2026-12-24, "lighter": 1.5 × the vehicle's mass). [Plan](plans/wreck-physics.md) W6: **done 2026-12-24, to playtest (P88)**. A tank with no other way to you shoves through wrecks; Brendan: "i think the enemies may occasionally strategically shove wrecks", so enemies pushing a wreck on purpose (as cover to advance behind, or to block a gap) is an idea for later.
7. **A wreck shot apart breaks into pieces of itself** (Brendan: "the debris looks less/unrelated to the wreckage prior"; picked "its own pieces": 8–12 chunks cut from its mesh, its turret, tracks and plates, thrown in the corpse physics, instead of the stock charred pieces, T-235). [Plan](plans/wreck-physics.md) W7: **done 2026-12-24, to playtest (P89)**: shed bit by bit as it is shot.
- After the ragdoll unless he says otherwise: soldier models M3d (first person's forearms and gloves) and M3e (the sergeant's radio pack and whip antenna). M3e and M3d done 2026-12-24 (P90, P91).

## To discuss soon (Brendan, 2026-12-22)
"Sometime soon I want to develop the game more in terms of the upgrade system, modes/match/room types, better maps, and refining the enemies. As it stands, the soldiers is quite difficult - not that it's a bad thing, but we have to talk about balance."
- **Soldier balance:** a talk first (what feels too hard: damage, accuracy, grenades, numbers, how hard they are to see), then a tuning pass and a refit of the squads' `threat` (`FIGHT_TRIES=40`).
- **Upgrade system, modes and match or room types, better maps, refining enemies:** start from [`design/expedition.md`](design/expedition.md) (his decisions) and [`design/expansion.md`](design/expansion.md) sections 7 on.

## To discuss: where the game goes next (2026-12-16)
[`design/expansion.md`](design/expansion.md) has options and trade-offs for the end game, modes, enemies, art and the rest, with five questions at its end. Brendan answered sections 1–6 the same day ([`design/expedition.md`](design/expedition.md)); still to come: sections 7 on, and his view of the proposals there (cards, rooms, infantry). Retries are free at first; **the setting is open**, keep brainstorming it with him.

## To decide after playtesting: a toy look (Brendan, 2026-12-26)
Brendan's idea: the game as plastic toys, for a simpler look and a setting. A look test compares three styles in one arena corner: molded (army men and toy tanks among house props), bricks (everything built and broken in bricks) and a mix (screenshots: https://claude.ai/artifact/BhEf7y8o3gWewoS8YF8snf; the page `/tools/toy-look.html`, merged with the toy looks). He leans to **molded plastic army men**; bricks are "cool conceptually but would need a lot of polishing". Decide once the playtest plan and the slice sign-off are done. What he wants kept: the ragdoll (works unchanged on jointed figures) and the weapons (they stay; toy war keeps real fire and blasts, which melt plastic). Places he named: bedroom floor, desk or table, garden or sandbox, a toy battlefield set, a toy factory, other parts of the house and the garage. If chosen, `vision.md`'s tone ("not cartoonish") changes with it. **Playable** (2026-12-26, on main): `?look=classic` (one color a side) or `?look=modern` (painted), or the playtest panel's Look row: plastic on a bedroom floor, book walls, book-stack pillars, letter-block crates; render only. Brendan has changes in mind for the books, the other objects and the map: ask him for them.

## Room layouts to come (Brendan, 2026-12-16)
The room sketcher (a private page: https://claude.ai/artifact/VfniV9aiWLrc5pkcrXCA8X) has six rooms to drag about, to the scale and spacing rules of `generateFloor`, and copies the layout as text. He sends the ones he likes; they become hand-made rooms in the game. Since 2026-12-24 they are wave maps (`?map=`, the dev panel's "Wave map"): the six at the layouts they start with, and the four he sent (center block, twin blocks, corridors, alcoves). His edits to the six live in his browser: to play one, he sends it. Rooms mode doesn't use them yet.

## To discuss: enemy medium tanks and enemy utilities (Brendan, 2026-12-16)
Should enemies include medium tanks? Who carries a utility: every medium and heavy, only heavies, or only the player? Today only the player's tank has a utility mount, and the enemy AI can't use one. Claude's suggestion, not decided: a medium as a rare rival to the player, after the slice; utilities given per enemy type where they give it a trick (rival: smoke; scout: mines), not by weight.

## To discuss, now the scout is in (Brendan, 2026-12-15)
- **Difficulty:** about 15 runs, a handful won. Easing it depends on what the broader game should be, so talk about that first.
- **Walker, keep or drop:** it has its Mantis body and walking legs now (2026-12-16). Play it: `?arsenal=on&chassis=walker`. Brendan, 2026-12-17: "the walker isn't the best". Ask what's wrong (look, handling, or the idea) before any more work on it; it is still the proposed final boss.

## Questions to ask again once Brendan has played (2026-12-16)
Follow [`playtest-plan.md`](playtest-plan.md): it covers everything below, and P65–P67.

He hadn't tested any of these yet.
- **Scout:** good as is, too dangerous, or too weak?
- **Gun models (P32) and driving the enemies' vehicles (P31):** does any gun look off, or any vehicle drive badly?
- **Walker:** keep, keep but fix the look, or drop?
- **Rooms mode (`?mode=rooms`, [plan](plans/rooms.md)):** is it fun enough to grow? Is the floor too long or short (7 rooms), the room size right, the map useful? Which decision in the plan would you change first? An AI pilot won 6 of 40 and usually fell in the last room (wave 5's enemies), so easing wave 5 helps both modes.
- **Easier floors (P74):** 190 instead of 210. Winnable now, or too easy? The AI pilot won 23 of 60 at 210, 37 at 189, 58 at 171.
- **Smoke (P69):** does it still help you break away? Is the heavy's blind fire fair? Do Humvees charging through feel like a threat?
- **Heavy rocket:** weak against a crowd; change it, or keep it for bosses and other modes?
- **Generated fights in rooms mode (P63):** do fights get harder steadily? Any room far easier or harder than the one before? Send the summary: it now shows the floor's difficulty (190) beside the damage you took.
- **Crate debris (P37), tilting guns (P35), hardpoint sizes (P36), Humvee smoke from the hood (P38):** anything that looks or feels wrong?
- **Wave 5, eased 2026-12-16 (P60):** is it winnable but still the hardest? Too easy now? The options and numbers are in the dev log.

## Needs a quick playtest
| # | Item | What to report | Blocks |
|---|---|---|---|
| 1 | ~~**Gamepad run-through**~~ | Done 2026-12-13: a win and a loss on the pad | — |
| 2 | **Pad aim settings**: stick aim speed (`STICK_AIM`: follows past half push, 3 rad/s) and aim assist (`AIM_ASSIST`: 8° cone, 22 u, 1 rad/s pull) | Too slow / fast, too sticky / weak | — |
| 2b | **When the Xbox controller is back** (none at hand as of 2026-12-15; keyboard and mouse come first): the loadout screen on the pad (P26), and a full run against the tougher insurgents (M7-2a) | Anything that doesn't respond; whether it is too hard with the pad | — |
| 3 | ~~**Frame rate**~~ | Done 2026-12-15, M1 MacBook Air: Chrome never below 60, Safari down to 50 with one 67 ms frame ([playtests](playtests.md)) | — |

## Needs a decision or a look in play
| # | Item | Options / current state |
|---|---|---|
| 4 | MG heat bar colors "don't feel quite right" | Gradient `#c2cc4b` → yellow → orange → red, fixed across the bar |
| 5 | ~~Barrel bob~~ | No (2026-12-13) |
| 6 | ~~Point-blank shots show for only one frame~~ | Fine as is (2026-12-13) |
| 7 | ~~Enemy health bars in the finished game~~ | Decided 2026-12-13, built in P5: damage stages on the tank and a bar for ~2 s after each hit |
| 8 | MG barrel heat glow is subtle (a glint at the coax tip) | Fine / want more (would need a shimmer or halo, not just color) |
| 9 | Tread marks may be too bold | `TREAD_MARKS.opacity` (0.32) |
| 10 | ~~Cannon smoke trail thickness~~ | Right as is (2026-12-13) |
| 11 | ~~Handling, reverse steering, camera framing~~ | Signed off 2026-12-13 |

## Ready to build when Brendan says
| # | Item | Notes |
|---|---|---|
| 13 | ~~**Smoke launcher** (walker spike)~~ Built 2026-12-10 | Was decided, not built: pops around your tank, ~5–6 u, 8–10 s; AI stops firing and repositions, sometimes fires blind. Details in `design/weapons.md` (Deployables) |
| 14 | ~~**Sentry turret** (walker spike)~~ Built 2026-12-11 | Needs a playtest: placement, how much fire it draws, 20 s / 60 s, the look. Details in `design/weapons.md` (Deployables) |
| 15 | **Barricade / shield / overshield** (Brendan, 2026-12-11: "not sure how I want this to exist") | **Barricade built 2026-12-11**, playtested 2026-12-12 (placement, health, raise, wear stages good). Blast damage and the smoke-free wear confirmed 2026-12-13. Done. Still undecided: a held **front shield** as an energy utility; **overshield** (extra health layer, no armor faces, decays) as an upgrade or pickup with the ammo pickups |

## Indicator walkthrough (Brendan, 2026-12-14): answers so far
- **P18 check:** magazine dashes (reloading color until the whole magazine is back) good; mines in fixed pips good.
- **Reload group** (heavy cannon, heavy rocket, mortar): crosshair arcs and HUD rows all fine.
- ~~**16 · Mortar reload**~~ Built in P19: 5 s.
- **Placeholders:** laser and plasma arcs good; the railgun's charge made blue (P20), blinking twice before it fires, both good; recharge now 3.5 s (P22), needs a feel check.
- **Deployables:** all four fine. **Walkthrough done**; next is M7.
- Mortar at 5 s (P19): no complaint when asked about both reloads.

## Needs a download
| # | Item | Notes |
|---|---|---|
| 12 | **Sounds (M6-6)**: Kenney CC0 packs [Impact Sounds](https://kenney.nl/assets/impact-sounds) and [Sci-fi Sounds](https://kenney.nl/assets/sci-fi-sounds) | kenney.nl blocks automated downloads; Brendan downloads, unzips, tells Claude where |

## Still to do after those
- M6 follow-up and readability pass (plan D18–D19), then M6 done-when.
- M7: plan approved, in progress (`plans/m7-signoff.md`). **Waiting on Brendan:** playtests (3+ full runs, one on keyboard and mouse), and one Safari fps reading at wave 5.
