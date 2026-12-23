# Soldiers: design brief for the next pass

_Written 2026-12-17 from a long session with Brendan (questionnaire answers quoted as **B:**). For the agent that builds the next soldier pass, starting from a fresh session: section 0 has what you need to begin. Read `CLAUDE.md`, `docs/architecture.md`, `docs/plans/infantry.md` (what exists and why), `docs/plans/infantry-play.md` (playing as a soldier) and `docs/plans/infantry-sergeant.md` first._

**How to work:** as in `CLAUDE.md`: plan each step, wait for Brendan's approval, branch per step, tests for every sim change, soaks for risky ones, dev log and trade-offs. **B:** ask before big changes; keep 60 fps with three squads and tanks on his Mac; keyboard and mouse first, but gamepad for the on-foot and chase views is in scope now (he'd test with a pad); keep the architecture rules.

## 0. Start here (for a new session)

### Repo state
- `main` has everything up to Infantry 13 (summary kills by threat with labels, soldier health 6, stronger machine gunner) and this brief. No work in progress on any branch.
- Brendan's screenshots and a first-person recording from 2026-12-17 are in `screencaps/` at the repo root (untracked, not in git). The 7:57 PM shot shows a floating burning body; the 8:06–8:07 PM shots show first-person shots leaving the screen's bottom center instead of the gun.

### Seeing soldiers in the game
`npm run dev`, then (the DEV tab bottom-right, or the backtick key, sets these too):
- `?mode=sandbox&infantry=3&squad=rifles`: three squads on foot hunting your tank; `squad=rifles|rockets|guns|flamers`; `enemies=0` for no tanks.
- `?mode=sandbox&arsenal=on&chassis=soldier&infantry=3`: you on foot. 1–4 change gun (rifle, machine gun, rocket, flamer), V cycles overhead → over the shoulder → first person; `?view=first` starts there.
- `?ai=on` draws each enemy's path, spot and state; `?nav=on` tints blocked cells; `?dummies=on` adds still targets; `?seed=N` repeats a run; `?respawn=off` keeps you dead.
- `?mode=rooms`: generated rooms with squads in the lineups; the wave run (the default) can field squads from wave 1 (each wave picks one of several lineups per run, `defs/waves.ts`).
- Rendering isn't unit-tested: verify it visually. Headless Chrome driven over the DevTools protocol (`--remote-debugging-port`, `Input.dispatchKeyEvent`, `Page.captureScreenshot`) against `npm run preview` works well for screenshots; scratch pages that build one `SoldierFigure` on a plain floor are the quickest way to look at falls and poses. Keep such scripts out of the repo.

### Where the soldier code is
- **Sim:** `src/sim/vehicles/` `InfantryDef.ts`, `Infantry.ts` (pin, dive), `runOver.ts`, `stopAtHulls.ts`; `vehicles/controllers/InfantryController.ts` (states Advance / Cover / Peek / Engage / Pinned / Blind, dodging; ~800 lines); `src/sim/ai/`: `Squad.ts`, `TeamGround.ts`, `SquadAiDef.ts`, `InfantryAiDef.ts`, `soldierSpots.ts`, `Corners.ts`, `cornerGround.ts`, `Exposure.ts`, `friendlyLines.ts`, `fireSense.ts`, `underAim.ts`, `pinnedFrom.ts`, `mindSoldiers.ts` (tanks braking for their own); `defs/infantry.ts` (soldiers and their guns), `defs/enemies.ts` (squads and `threat`), `defs/ai.ts` (their AI numbers), `defs/playerSoldier.ts`; `modes/placeEnemy.ts` (a squad's leader and followers); `modes/fightScore.ts`.
- **Render:** `src/render/views/infantry/`: `SoldierFigure.ts` (the skinned mesh, 18 joints), `armReach.ts` + `heldArms.ts` (the model's arms bent to his gun's grips, soldier models M3c), `soldierBody.ts` (its shapes and the held gun, `HELD` per kit), `bodyJoints.ts`, `gait.ts`, `soldierMotion.ts`, `deaths.ts` + `fallPoses.ts` (falls), `deathOf.ts` (a `Hit` → cause and side), `LooseBody.ts` (the spring-follow ragdoll), `layOut.ts`, `rig.ts`, `clearOfCover.ts`, `BodyFire.ts`, `FallenSoldiers.ts`, `DroppedGun.ts`, `fallFrames.ts` (a fall moment by moment, for the ragdoll); `src/render/ragdoll/`: `RagdollWorld.ts`, `Ragdoll.ts`, `ragdollParts.ts` (the Jolt ragdoll, `?ragdoll=on`, ADR-0008, soldier models R1); `views/InfantryView.ts` (`seeThrough` in first person); `render/camera/lookPose.ts` (chase and first-person rigs); `vfx/soldierFlames.ts`.
- **App:** `src/app/onFoot.ts` (view cycle, kit refit), `app/GameSession.ts` (`deathAt`, casings, `SOLDIER_CASING_SCALE`), `app/weakestFirst.ts` (summary order), `app/main.ts` (`KIT_KEYS`, wiring).
- **Tests:** `tests/sim/vehicles/infantry.test.ts` and its neighbors, `tests/sim/ai/`, `tests/render/infantry/` (`deaths`, `LooseBody`, `SoldierFigure`, `clearOfCover`, `InfantryView`, `soldierMotion`), `tests/render/ragdoll/` (`ragdollParts`, `RagdollWorld`); soaks in `tests/soak/` (`soak.test.ts` includes squads, `rooms.test.ts`, `fightScore.test.ts`).

### Trade-offs this pass will touch (`docs/tradeoffs.md`)
T-180 (shells pass through soldiers), T-181 (soldiers pass through each other), T-183 (corners from plain geometry), T-184 (soldiers know when your gun is on them), **T-185** (hand-written gait on a code-built skeleton: P9), **T-186** (squad threats measured with the `shaky` pilot), **T-187 / T-188** (keyframed falls on a spring leash: superseded by P7's ragdoll), T-189 (playing as a soldier: one gun at a time). Mark each superseded or revisited when its step lands.

### Known issues not caused by this work
- `npm run soak`: 1 of 183 runs fails, seed 21, wild pilot, patient (a scout stuck against a player wedged in a corner). It fails the same way on `main` from before the soldier work. Looked into 2026-12-17: one cause fixed (a scout with no way round drove onto its target), the other is car steering that can't turn round in a tight spot, an open follow-up in `dev-log.md`. Don't chase it as a regression.

### How Brendan likes to work (beyond `CLAUDE.md`)
- He's a software engineer learning the codebase: explain what was built and why, concisely; diagrams help.
- American spelling everywhere ("color", "gray", "center", "math").
- Standing permission for the merge flow: push, wait for green CI, fast-forward `main`, delete the branch. No need to ask each time.
- After each feature, a short questionnaire (AskUserQuestion): checkboxes where several answers fit, a "Not tested / N/A" option on feedback questions, and the **last tab always "Comments"** (options "No comments", then "Comments" with the description "type them in the Other box below").
- Long soaks only after risky sim changes, batches and milestones; quick ones otherwise.
- New effects start from the game's existing smoke and particle look, not new techniques.
- Things parked while he isn't testing go in `docs/pending.md`; ask him about them later. Also waiting on him outside this brief: his picks from `docs/design/props.md` (props and hazards).

### Suggested first session
P1 (both bugs: small and visible, and P1.1 settles where shots leave a soldier's gun, which P4 and P5 build on), then plan P2 for approval. P7's ragdoll and P4's ADR are the big ones: plan them early so Brendan can weigh in while smaller steps are built.

---

## 1. Where things stand

### What a soldier is
A `Vehicle` with an `infantry` block (`vehicles/InfantryDef.ts`), passable to vehicles (a moving vehicle kills one it catches; he may dive aside first), hit by shots, his own `InfantryController`. Squads are an `EnemyDef` with `followers`, counted as one enemy, sharing a `Squad` (two teams' ground, spots taken, who covers whom).

### Numbers (after Infantry 13)
| | Rifleman | Machine gunner | Rocket soldier | Flamer |
|---|---|---|---|---|
| Health | 6 (three of your MG rounds) | 6 | 6 | 6 (fuel goes up when he falls: 1.8 u, 12 damage, sets alight) |
| Gun | 0.4/round, 8.6 rounds/s, 20-round magazine, 2.5 s change, 7° spread, no warning | 0.6/round, 12/s, 3 s of fire then ~2.8 s cooling, 6° spread, 0.7 s warning per burst | 14 + 1.2 u splash 6, 6 s reload, 1 s warning | cone 4.6 u × 22°, 0.14/tick + burn 3/s for 1 s, 0.4 s warning |
| Over time | ~1.7 dmg/s | ~3.3 dmg/s | ~2.3 dmg/s | short range, bursts |

Squads: **rifle** (5 rifles, 2 of them flankers), **gun** (MG + rifle + 2 flankers), **rocket** (rocket + 2 flankers), **flame** (flamer + 3 rifles, flank team). Difficulty scores in `defs/enemies.ts` `threat`, refit with `tests/soak/fightScore.test.ts` (`FIGHT_TRIES=40`) after any balance change.

### What works (B)
- Cover is better: they find it, and if they fire from one corner of a crate and you move that way, they go round to its other side.
- Fire behavior, dives from tanks, napalm awareness, deaths with a limited ragdoll, fire on bodies, kills sorted on the summary.

### What doesn't (B)
1. **Running past without firing.** A squad on its way to a spot ignores you: one group ran from a gate past his tank to the far side of the map while he followed it, and only fought once it found cover there.
2. **Easy to mow down.** Another group died before firing a shot.
3. **No teamwork.** Men choose cover well alone; the squad doesn't fight as one.
4. **Bodies float** above the ground sometimes (seen on a burning corpse, screenshot 2026-12-17 7:57 PM).
5. **First person: shots don't come from the gun.** Tracers, flame and the aim line start at the bottom center of the screen (the body's centerline), while the held gun is drawn off to the right and angled in; it doesn't point where you aim (screenshots 8:06–8:07 PM). The rocket tube still fills much of the view.
6. **Hits ignore height:** your gun aims at one height and kills them no matter what.
7. **Looks:** faces, hands and joints crude up close (fine from overhead).

---

## 2. Goals

**B on how dangerous a squad is:** "easier to defeat but hard to ignore. They aren't armored so you can kill them more easily, but if you aren't careful (especially with specialized squads) or if you don't pay attention, they can do some real damage."

So: a squad is quick to kill once you deal with it, but left alone it hurts, and the specialists (rockets, flamers, the gun team) hurt most. Keep `fightScore` matched to measured cost.

**B on feel:** each squad kind has its own personality (classic roles):
- **Rifles:** aggressive; flank and swarm.
- **Gun team:** digs in and pins you with steady fire.
- **Rockets:** hang back; ambush from cover.
- **Flamers:** sprint in behind cover or smoke.

---

## 3. Work, in priority order

Each item is a step of its own unless marked. Numbers are starting points: tune by playing and with the fight-score soak.

### P1. Bugs Brendan hit
_**Done 2026-12-17** (1 and 2): [plans/soldiers.md](../plans/soldiers.md), dev log "P1"._
1. **First-person shots from the barrel, along the gun** (render plus where the sim muzzle is for the player's soldier). The sim muzzle for a soldier and the drawn gun must agree: either the sim muzzle moves to the held gun's side (a `muzzles: [{ right }]` offset on the soldier's weapon, as tanks do), or the held gun is drawn on the centerline. The held gun turns to point at the aim point (it converges on it, as the walker's arms do, `convergeFrom`). Aim line, tracer, flash and flame all start at the drawn muzzle. Check in all three views (V) with all four guns. Rocket tube smaller in the view.
2. **Floating bodies.** Find when a body rests above the floor (burning, `LooseBody` floor bounce, `layOut`, `clearOfCover` slides, a fall that starts lying down) and pin the lowest point of each body to the floor. A test: every fall, every cause, ends with its lowest point within ~2 cm of the floor.
3. **Death bugs:** covered in P7 (floating and sinking, stiff, floppy).

### P2. AI: never run past, fight as a squad
The three AI problems are one fix: squads move by **fire and movement**.
- **Bounding:** a squad moving toward its spot splits into its two teams (already in `Squad`): one team moves while the other stops, kneels and fires at you if it can see you, then they swap. **B:** "half stop and fire and some fire while moving": the moving team also fires on the run, less accurately (wider spread), when it sees you.
- **Contact:** being shot at, or seeing you within range, on the way makes the squad fight from nearby cover rather than finish the route. A squad never jogs past a tank in sight.
- **Arrival:** squads come out of gates spread out, not bunched, and head for cover at once, so a burst can't take them all before they fire.
- **Roles:** the four personalities above as AI def data (`InfantryAiDef`, `SquadAiDef`): how far each kind holds back, how eagerly it flanks, whether it rushes.
- **Tests:** a squad crossing open ground with a tank in sight stops and fires within ~1 s; one team always covers the other while moving; a squad shot at from behind turns and fights. Soak: no squad reaches the far side of the map without firing at a tank it saw.

### P3. The sergeant (planned: `docs/plans/infantry-sergeant.md`)
Decisions made (B): **every squad** has one (the rifle squad's leader; in the others a rifleman takes the role); **a submachine gun** (short range, fast: roughly 0.35/round, 14/s, 30 rounds, wide spread past ~8 u) and **grenades**, thrown when you've sat still ~2 s or are behind cover, with the warning sign; the grenade lands where you are when he throws (no lead; agent's choice, Brendan delegated it); more health (9); a different helmet; his own kill entry, ranked after the rifleman. **The player's soldier gets grenades too** (G). When he throws, the grenade's numbers, build order and tests are in the plan; follow it, with the SMG in place of the rifle. Add `'sergeant'` to `SoldierKit` and to `weakestFirst`'s ranks (after `rifle`).

### P4. Hits with height (B: "full 3D hits")
Today the sim is planar: every shot is a circle cast on the ground, so a soldier is hit anywhere along his height and a crate hides him only from sight. Brendan wants precise hits that make aiming matter, especially in first person and chase view.
- **Same stack, no new architecture** (agreed with Brendan): movement stays 2D on Rapier 2D (the ground is flat; nothing jumps), and only hit tests gain height. Rapier 3D would mean rewriting physics, locomotion and the nav grid for nothing on flat ground; revisit only with slopes, ramps or flying units.
- **It still changes the sim's hit model** (ADR-0005; architecture §9). **Write an ADR first** and get Brendan's approval: shots gain a height and a vertical angle; shapes gain a height range (hulls, turrets, props, walls already have heights in render and `PROP_HEIGHT`); a soldier gets parts (head, torso, legs) with height ranges, raised or lowered by his pose (standing, kneeling, prone, pinned). A shot hits the first shape whose ground footprint it crosses *at a height inside that shape's range*. Keep 2D physics for movement; only hit tests gain the third axis.
- **Damage by part:** head ×2, torso ×1, legs ×0.6 (to tune). A soldier crouched behind a crate shows only his head and shoulders over it.
- **Aiming:** in first person and chase view the aim has height (the look pitch); in the top-down view aim is assisted: shots go for the torso of the soldier under the reticle, so top-down plays as now.
- **Tanks too** (B chose full 3D): turret vs hull hits by height, shots passing over low cover. Phase it: soldiers first, then tanks, each behind its own approval.
- Must stay deterministic and inside the 60 fps budget; extend the soak checks (every impact on the surface it hit, now in 3D).

### P5. Weapons: look, feel, kinds, balance
B wants all four, plus: "the weapons appear to actually be pointing where you are aiming/shooting" and "better-looking bullets".
- **Point where you shoot:** every soldier's gun, enemies' too, is drawn pointing at what it fires at (aim pose of arms and gun from the controller's aim point), and shots leave its muzzle.
- **Look:** real-looking rifle, MG, rocket launcher, flamer, SMG models, in hands and in first person (`soldierBody.buildHeldGun`).
- **Feel:** muzzle flash at the barrel, recoil in the arms and the first-person view, better tracers and bullets (small bright streaks with a short trail; match the game's existing effects: see `render/vfx`), sound when sound lands.
- **Kinds** (one at a time, each its own approval): SMG (sergeant), then candidates: sniper (long range, a visible laser or glint before the shot as the warning), mortar team (lobs from behind cover, shell lands where you were), anti-tank mines laid by a soldier.
- **Balance:** each squad a clear threat (section 2), fit with the fight-score soak.

### P6. New behaviors (B wants all; one step each, in this order)
1. **Suppression:** rounds landing near a soldier (MG most) build suppression: he ducks, fires less and slower, and at full he's pinned. Keeping fire on a squad holds it down. Uses the existing pin.
2. **Morale and retreat:** a squad that loses most of its men, or its sergeant, falls back to cover away from you, or runs for a gate.
3. **Wounded and medics:** some killing hits leave a man wounded instead: down, crawling, firing a pistol or nothing; a comrade may drag him to cover; a medic (one per larger squad, or the sergeant) can get him up once. Decide with Brendan whether a wounded man counts as a kill.
4. **Callouts and voices:** shouts for contact, reloading, grenade, man down, falling back; tells you what they're doing. Needs the sound system (M6 sound isn't built yet): plan it with the audio work.

### P7. Deaths: weight, physics and variety
**B:** "Clunky and somewhat repetitive, also somewhat rigid and lacking physics or weight at times. It would be fine how it is but I want it to be more realistic." All four faults: bodies float or sink, falls stiff and robotic, limbs floppy or twitchy, and "much more of a variety, and some level of physics and randomness so it doesn't get too repetitive."

Today: a keyframed fall per cause and side (`deaths.ts`, `fallPoses.ts`), each joint following on a spring (`LooseBody`) with limits, a jerk from the hit and a floor bounce; `layOut` varies the rest pose; walls and cover handled (`GameSession.deathAt`, `clearOfCover`).

**Physics (approved by Brendan 2026-12-17; since ragdoll R1b, 2026-12-23, Jolt Physics instead of Rapier 3D, ADR-0008):** a real ragdoll for corpses with **Rapier 3D in the render layer only** (`@dimforge/rapier3d`, dependency approved; corpses only, not the sim). Each body is capsules for the limbs with joint limits and mass; the floor, walls and props are static shapes built from the sim's arena; a fall starts keyframed and hands over to the ragdoll (powered joints holding the pose, then loosening), so it keeps intent and gains weight. Cosmetic only: corpses never affect the sim (they block nothing), so determinism is untouched. Rapier 3D for the whole game was weighed and rejected for now: rewriting physics and locomotion buys nothing on flat ground; hits with height (P4) don't need it. Revisit with terrain that has height.

**Variety (B: many falls + physics + randomness):** a large set of keyframed starts per cause, side and (with P4) hit part, each randomized in timing and strength, then handed to the physics, so no two land alike.

**New deaths (B wants all):**
- **Thrown by blasts:** rockets, shells, mines and fuel tanks launch the body by the blast's force and distance; it tumbles and lands.
- **Hit-part reactions** (needs P4): head hit drops straight down, leg hit folds forward, a body hit spins him.
- **Slow deaths:** staggers a few steps, drops to his knees, then falls; some crawl a little first.
- **Run over properly:** knocked down and under the tracks, or flung aside by the hull, instead of a fall.
- **Burning, more kinds:** a panicked run, flailing a few steps (setting alight friends he runs into); stop, drop and roll (light burns survived, heavy ones still kill); collapse in place, curling up as he burns; a flamer's fuel tank going up throws him and those near him.

**Injuries** (B wants all; ties in with P6.3, sim work: the wound changes how he fights, so it lives in the sim and the AI reads it):
- **Leg:** limps, slower, can't sprint or dive, falls back to cover.
- **Arm:** worse aim, slower reload; a machine gunner can't carry his gun.
- **Bad wound:** down, crawling to cover, calling out; a squadmate may drag him, a medic patch him.
- **Shell shock:** near a blast, dazed for a few seconds, stumbling, not firing.

**Bodies afterward (B):** stay for the wave, the oldest fading past a cap (for frame rate).

**Tests:** every fall, every cause, comes to rest with its lowest point on the floor (within ~2 cm) and nothing inside a wall or prop; ragdoll steps are frame-rate independent; 60 fps with three squads' worth of bodies.

### P8. Gore (mild, with a toggle)
Blood puffs on hits (small, dark, a few particles, like the existing dust but red-brown), dark stains under bodies that fade with them, and a setting to turn it off (`?gore=off` in `DEBUG_PARAM_SPECS`, and later in a settings menu). Nothing heavier.

### P9. Models: realistic-ish
**B:** "realistic-ish": proportions and detail closer to real soldiers. Today: one skinned mesh on a 14-joint skeleton (`SoldierFigure`), built in code. Options to put to Brendan before starting: (a) a better procedural body (head with a face, hands with fingers grouped, webbing, boots, smoother limbs) on the same skeleton; (b) a bought or free low-poly realistic soldier model (glTF) retargeted to the skeleton, which needs a dependency decision and checking its license; (c) more joints (hands, neck, spine) for both. Keep it readable from overhead: helmet and gear colors per kit stay. Watch the 60 fps budget with three squads.

### P10. Gamepad for the on-foot and chase views
Twin-stick on foot (left stick moves, right stick looks), triggers fire, bumpers for grenade and weapon change, D-pad cycles the view; in first person and chase, right stick turns the look with acceleration and a small aim assist (the existing `aimAssistTurn`). Brendan has a pad for testing.

### P11. Lasting remains (lower priority, same doc by Brendan's choice)
- **Vehicle wrecks:** a destroyed tank leaves a burnt hull instead of vanishing: charred, smoking for a while, staying for the wave (or the run). Decide with Brendan: is a wreck cover (a `Prop` with a body, blocking shots and movement, on the nav grid) or just a decal? Cover changes play and the nav grid; plan it as its own step.
- **How a tank dies uses the same render-only physics world as the corpses** (Jolt since R1b) (Brendan asked; agreed in principle): turret blown off and tumbling, hull jolting and settling, tracks, hatches and chunks bouncing off crates and walls, a wreck nudged by later blasts. Anything that must change play (a wreck that blocks) is a sim `Prop`; the render physics only plays the violence, and the settled wreck lines up with that prop. A turret landing far off is decoration unless made a prop too.
- **Bodies stay longer:** today the dead are kept for the fire and then fade. Keep them for the wave (cap the count for frame rate, fading the oldest).

---

## 4. Open questions for Brendan (ask as each step comes up)
- Hits with height: approve the ADR; tanks in the same pass or after soldiers (P4).
- Wounded: count as kills? Medics in which squads? (P6.3)
- Models: procedural, bought, or more joints (P9).
- Wrecks as cover or decoration (P11).
- New weapon kinds: which after the SMG (P5).
