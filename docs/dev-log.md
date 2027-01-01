# Dev Log

_Hardpoint. What each task built, the problems hit and how they were resolved, plus what's owed. Trade-offs live in [`tradeoffs.md`](tradeoffs.md) (cited here by ID); big, hard-to-reverse decisions go in [`adr/`](adr/)._

**How to use:** add one entry per task (newest first) as part of the definition of done. Update the two lists below whenever an item is added or resolved; move resolved follow-ups into the entry that resolved them.

---

## Open follow-ups
Debt taken on deliberately, each with the condition that clears it.

| Item | Trade-off | Clear when | From |
|---|---|---|---|
| A route search to a goal no route reaches covers everything reachable: costly on the campaign's floor (T-268 avoids the one case found) | T-268 | A cheaper failure in `Pathfinder` (stop early when the goal's region isn't the start's) if another case shows up in a soak or a profile | Campaign 2 |
| TypeScript pinned to 6.0.x (7.x is out) | T-01 | typescript-eslint supports TS 7 | M0-1 |
| `SliceCamera` angle/distance are first guesses | T-19 | M2-5: tune with a real tank on screen, then record values in the GDD | M0-3 |
| Bundle ~9.7 MB (2.7 MB gzip) | T-17, T-23 | Only if load time matters: Babylon per-module imports, non-compat Rapier | M0-3, M0-4 |
| Placeholder `index.ts` files in empty `src/` folders | T-12 | Delete each when its folder gets a real module | M0-2 |
| Idea, undecided: barrel bob (elevation only, render-only) when the turret starts and stops traversing; maybe a tiny yaw settle | — | Brendan decides, at the latest in M6 | M3-1 |
| Point-blank shots are on screen for at most one frame (flight shorter than a tick); reassess once M6 adds muzzle flash and recoil, and if still odd add a render-only minimum visible flight (~3 frames, impact flash delayed to match) | — | M6 | M3-7 |
| Playtest: drive with keyboard and Xbox pad; pick a `?pad=` scheme; judge reverse steering (T-53) and handling values | T-53 | Brendan's feedback; values go to `defs/vehicles.ts` and GDD §3 | M2-2 |
| No `CHANGELOG.md` | T-28 | First shareable build (slice sign-off, M7) | M0 |
| EMP thrown from the turret: "not quite right" (Brendan, 2026-12-10), to adjust later | T-149 | A pass on deployables' launch feel | Walker spike |
| Safari stale paint: swarm lock boxes and floating thin marks, fixed 2026-12-11 by removing CSS filters, opacity fades and blurred shadows from moving overlays; confirm in play | — | Brendan sees neither again | Walker spike |
| Two scouts nosing into the same gap can block each other for over 10 s before one backs out (soak seed 58, wild pilot, patient: 1 run in 320). Same family: a light tank keeps pushing at a gap that a barricade and a walker standing still have plugged (every-weapon soak, walker with barricades, wild pilot, seed 10); and a scout jammed between the player, a heavy and another scout by a wall (slice soak seed 6, hunter, patient, 2026-12-24, since the grid sees turned wrecks) | — | Seen in play, or the next work on how enemies drive | P65 |
| A scout can't turn round in a tight spot: it turns only while rolling and never reverses toward a point behind it, so it arcs forward. Soak seed 21 (wild, patient, 1 run in 160): coming down beside a crate toward a player wedged nose-first in a corner, its arc takes it into the 2.7 u gap between them, and each time the player backs out it rams the scout into the crate. Fix proposed: below a set distance, reverse toward a point behind (a three-point turn), which changes how every scout drives | — | The next work on how enemies drive; Brendan to see scouts reverse first | Soak fix 2026-12-17 |
| Soldiers look crude up close (Brendan, 2026-12-17, from a first-person recording): faces (blocky jaw, black visor band), hands, joints. Fine from overhead. (The rocket tube filling the first-person view: lowered in P1) | — | A pass on the soldier model, or a bought or motion-captured one (T-185) | Infantry 9 |
| First person: the machine gun's flash and the flamer's nozzle glow are very big that close to your eye; running, a rifleman's gun is drawn across his chest though he fires straight ahead | — | P5 (weapon feel: flash at the barrel, every gun pointing where it fires) | P1 |
| Barricade destroyed effect: fine for now, Brendan wants to revisit it | — | A cosmetics pass on deployables | Walker spike |
| The model soldier's plate carrier looks a little wonky in spots up close (Brendan, 2026-12-21): it is the Ukrainian's carrier painted onto the Russian's jacket (`tools/models/add_carrier.py`), recolored (dark olive then, coyote since M3a), so its edges follow the paint, not the harness | — | A pass on the soldier's textures (M3, or repainting the carrier by hand in Blender) | Soldier models M2 |
| Kit marks on the model are a tinted helmet, not the band Brendan picked (the band couldn't be seen from the game's camera): confirm in play | T-207 | Brendan approves the tint, or picks another mark | Soldier models M3b |
| Hands on the pack's guns and the rigged fingers: confirm up close and in play (left hand on the handguard, pistol in both hands) | T-213, T-210 | Brendan approves, or says what still looks off | Soldier models M4, M3c |
| The support hand's thumb sticks out a little from the handguard (the bake's thumb curl is the right hand's, for a pistol grip) | T-210 | A curl of the left thumb along the handguard, re-baked (M3d, gloves) | Soldier models M3c |
| The guns sit about 7 cm (u) forward of a shouldered rifle's place (the butt in the shoulder pocket), so the support arm is nearly straight on the AK (165°) | T-213 | Brendan wants the guns back in the shoulder: move `HOLDS` and the bake's right wrist with them | Soldier models M3c |
| Ragdoll deaths (`?ragdoll=on`, Jolt since R1b): confirm the look in play, and the frame rate in a wave run with squads before it goes on by default. The joint limits (`SWING_TWIST`, `HINGES`) are first guesses; `ragdollParts`' per-axis ball limits are left from R1 and unused (only the hinges' are read) | T-219, T-221, T-223 | Brendan approves; R2 brings shells, blasts and run-overs | Ragdoll R1b |

## Known environment issues
Workarounds for Brendan's machine and Claude Code's sandbox, so they aren't rediscovered.

| Issue | Workaround |
|---|---|
| In the Claude Code sandbox, npm fails with "cache contains root-owned files" (EPERM). The message is misleading: the sandbox blocks `~/.npm`; no files are root-owned | Run npm with `npm_config_cache="$TMPDIR/npm-cache"`. Do not `sudo chown` |
| `RagdollWorld.test.ts` "fifteen falling at once step well within a frame" (a 4 ms a frame budget on the wall clock) sometimes fails in a full local `vitest run` with every file in parallel (twice on 2026-12-26), and failed on CI twice (4.96 ms on 2026-12-27, 4.82 ms on 2026-12-28), so its budget is 8 ms on CI since 2026-12-28 (Brendan's pick), 4 ms locally | Locally, rerun the file alone before suspecting the ragdolls |
| Dev server in the sandbox fails with `listen EPERM` | Fixed: `sandbox.network.allowLocalBinding: true` in `.claude/settings.local.json` (gitignored) |
| Headless Chrome (used for screenshot/console checks) can't start in the sandbox | Run just that command outside the sandbox. Use `--use-angle=swiftshader --enable-unsafe-swiftshader` (software WebGL); `--disable-gpu` makes Babylon fail with "WebGL not supported" |
| The Vite dev server started in the sandbox doesn't see file edits: after a change it went on serving the old modules (seen 2026-12-17) | For visual checks use `npx vite build` then `npx vite preview`, or start a fresh dev server on a new port after editing |
| A dev/preview server started in the background can't be stopped from inside the sandbox (`kill`: operation not permitted) | Stop it by PID outside the sandbox. `$TMPDIR` differs inside and outside the sandbox, so don't rely on a PID file across the two |
| In Claude Code's shell, `set -e` did not stop a `;` chain of checks (a lint failure was committed in M5-1) | Chain gating commands with `&&`; pipe test output to a file and grep it after, so the test exit code counts |
| `gh` can't read the macOS keychain from the sandbox | Run `gh` commands outside the sandbox. `gh auth status` works in a normal terminal |
| Git commands that write `.git/config` (`push -u`, `branch -D`) warn "could not lock config file" in the sandbox | The main action still succeeds. Run `git branch --set-upstream-to=origin/<branch>` in a normal terminal if tracking is needed |
| npm 11 skips `fsevents`'s install script (asks for approval) | Harmless: the prebuilt binary works. Optional: `npm install-scripts approve fsevents`. Review any newly flagged package before approving |
| Blender (`blender -b`) crashes at start in the sandbox, in its Metal GPU check (crash log in `/tmp/claude-501/blender.crash.txt`) | Run Blender outside the sandbox |
| Headless Chrome with SwiftShader draws no shadows, and its fps and frame times mean nothing (virtual time) | Judge shadows and speed on Brendan's machine; use headless shots for the look only |
| Headless Chrome's `--virtual-time-budget` doesn't wait for WebAssembly to compile: a page with ragdolls (Jolt, as Rapier 3D before it) draws nothing | Take screenshots in real time over the DevTools protocol (a small Node script: open the page, wait for `body[data-ready]`, which `soldier-look.html` sets after 10 frames, then capture) |
| Local Node must be ≥ 22.12 (Vite); CI uses `.nvmrc` | Brendan upgraded Homebrew Node 23 → 26 (Active LTS). An old Node 20 install in `/usr/local/bin` (pkg installer) may shadow Homebrew in some tools; removal recommended |

---

## Entries

### Hardpoint on a phone — 2026-12-31 (1.15.0)

The same site now plays on a phone, by touch or with an Xbox controller ([plan](plans/mobile.md); Brendan's iPhone 15 Pro, Liam's 15, Aidan's 17).

- **Touch:** `input/TouchDevice` turns fingers into the same `PlayerIntent` as every device: the left thumb is a stick wherever it lands, the right one drags to look, and a fire button does both. It has no DOM, so it is tested; `ui/TouchControls` draws the controls and hands it the fingers. Overhead, the right thumb points the gun.
- **Driving where you push** was the pad's `direct` scheme, with two additions: pushed well back, it reverses (`backsUp`, touch only), and a scout keeps rolling through a turn (it stood still with the stick 90° to the side, on the pad's `direct` scheme too, since wheels turn only while rolling).
- **Aim:** the look turns by the finger's travel, not by time held. A light pull toward an enemy in sight while the right thumb is down (T-307). Lobs lock as with the mouse.
- **Controller on a phone:** the touch controls fade out when the pad is used and come back at a touch. New for every pad: View switches the view, A goes on at a checkpoint, D-pad left / right and A pick a campaign card, which only the keyboard and mouse could do.
- **Layout:** `ui/phoneLayout` is one sheet over every component (T-308): compact menus, the HUD at the top left without the weapon rows (the crosshair shows them), a cover when the phone is upright. Edge arrows stay clear of the camera cutout.
- **Full screen:** iPhone Safari can't, so there is a manifest and an icon for Add to Home Screen, and a line on the main menu that says so (T-309). `app/WakeLock` keeps the screen on while you play.
- **Issues:** the overlay's class was first `.touch`, the same as the one on the page's body, which laid every menu button out as a round fire button. Long pages (Controls, Challenges) opened scrolled to their Back button; only their tables scroll now, as on a computer.
- **Checked:** unit tests, and the built game in headless Chrome at 852 × 393 with touch events and an emulated pad: menus, garage, driving, looking, firing, both views, pause, checkpoint, summary, upright. **Not checked:** a real iPhone, Safari, a real controller, or the frame rate; the iOS Simulator here doesn't respond.

### New weapon numbers — 2026-12-31 (1.14.0)

Second step of the rebalance ([every number, before and after](design/weapon-balance.md)). The light cannon stays as it was; the slow and the close-up weapons now beat it at their own job.

- **Up:** railgun, heavy cannon, heavy rocket, all missiles, both flame weapons, the laser's range. **Down:** autocannon (reload), plasma (a heavy tank in 4.8 s, was 2.3). **Moved:** the heavy machine gun to the small mount, so it rides beside a main gun.
- **Enemies unchanged:** their guns are tuned from the player's, so the heavy tank's cannon and the flame soldier's were retuned to land where they were. Tests pin both, and the rocket soldier's rocket.
- The mortar waits for Brendan to play the lob aiming; prices come last.
- **Checked:** every weapon measured against each enemy's armor; full tests. Not played.

### Soldiers stand up — 2026-12-31 (1.13.1)

Brendan: "the constant kneeling pose of the soldiers gets a bit goofy. out in the field and in the icons."

- **Who kneels** (`soldierMotion.shootsKneeling`, `infantry/besideLowCover`): a soldier who stops now stays on his feet. Machine gunners and rocket men still take a knee, and so does anyone within 0.9 u of a crate, barricade or wreck: standing, his head shows over cover the sim says hides him, and he looks hittable when he isn't.
- **Pictures** (garage, stats, summary, kill board) always show soldiers standing.
- Picture only: aim, hits and AI are unchanged.

### Lob aiming in the chase view — 2026-12-31 (1.13.0)

Brendan: "it's hard to see where the lob will land and it's hard to control the lob distance in a timely manner with moving targets." First step of the weapon rebalance; the mortar's damage waits until he has played this.

- **Lock** (`input/LobLock`): in the chase and first-person views, a lobbed weapon locks onto the enemy nearest the way you look (within 14°, kept to 20°), behind cover or not, and aims where it will be when the shot lands. Aim assist off turns it off (T-306).
- **Sharing the turret** (`input/LobAim`, T-305): a lobbed main gun leads its target unless only a straight gun is firing. A lobbed second weapon turns the turret only while you press its trigger, and the shot waits up to 0.3 s for it.
- **By hand:** with nobody to lock onto, the shot goes level with the cursor on the ground (`camera/groundRange`), instead of a distance scaled from the cursor's height.
- **Landing mark** (`vfx/LandingMark`, `app/blastRadius`): a filled circle the size of the blast, through cover, with a 4.5 u post in the low views; cream, orange-red when an enemy will be caught. In the overhead view too, without the post; aiming there is unchanged.
- **Measured**, looking straight at real enemy AI, with and without the lead: grenades hit light tanks 36 of 36 (30), heavies all either way, scouts 63 of 117 (27); mortar light 24 of 24 (21), heavy 9 of 9 (6), scouts 2 of 15 (0). The flame projector gains on scouts (14.9 damage a second, was 12.2) and loses a little on light tanks (13.6, was 15.7). A circling scout still dodges the mortar.
- **Issue:** the first screenshots showed the old ring: a build had failed on a type error and the preview was serving the one before. Retaken after a clean build.
- **Checked:** full tests; headless looks at the mortar locked and by hand, the flame projector, and the overhead mark. Not played by a person, and the pad not tried.

### Color pictures on the summary, a roomier Alcoves, playground kept apart — 2026-12-31 (1.12.0)

- **Pictures:** the summary, Player stats and the Tab kill board showed flat side-on silhouettes. They now show the vehicles as the garage does, in color from the game's models: enemies in tan, yours in your paint, allies in green. One scale for vehicles; soldiers 2.5 times bigger, or they would be a few pixels. `VehicleProfiles` is gone.
- **Alcoves** (Brendan: "a bit too narrow and the alcoves should be deeper"): the lane is 10 u across, was 6, and the alcoves 16 u deep, were 12. Every crate keeps its place against its wall. Records set on the smaller map stay.
- **Playground runs** no longer count for records or challenges. Their stats are saved apart and still show on the Player stats page. Matches saved before this stay mixed in.
- **Checked:** six whole runs on the new Alcoves by the AI pilot, no rule broken; headless looks at the pages, the map and a playground run's saves.

### Garage 7: paint and decals — 2026-12-29 (1.11.0)

- **Built** ([plan](plans/paint.md)): 8 paints and 7 decals to buy, worn by all your vehicles, on two new garage tabs. The choice is `VehicleDef.livery`, so respawns, wrecks, pictures, the compass and the co-op partner's screen all have it with no code of their own. The last step of the garage plan.
- **Garage:** your vehicle's tab has up to seven cards now, so it is laid out four across.
- **Pictures:** a page of paint cards took 1.5 s to draw in the test browser. `softRaster` averaged each pixel through arrays; plain sums, and vehicle pictures at 480 × 300 (exactly what the panel shows on Retina, was 640 × 400), halve it. A decal's vehicle picture is drawn only when highlighted.
- **Checked:** headless, all four vehicles in several paints and decals, chase and top view; wrecks in the gallery; two pages in co-op, each seeing the other's. First pass: winter and pink glared in the sun (darkened), the heavy's front decal hung over its nose, the scout had none in chase view.
- Trade-offs: T-303, T-304.

### Brendan's notes: loading, lobby battle, menu camera, soldier pictures, boosts, cover — 2026-12-29 (1.10.0)

- **The screen that flashed while loading** was the game drawing an explosion, a wreck and a shot in advance (`warmUp`, P59), left on the canvas until the first real frame. A dark sheet now covers the page until then. Checked by logging the page every 30 ms as it loads.
- **The co-op lobby** has a battle behind it, and its menu in the left column. Each page fights its own; nothing crosses the wire. Checked with two pages through to a match.
- **Menu camera:** it followed whichever two enemies were closest, so two fights about as close pulled it to and fro. It now stays with a fight until it is decided, or 12 s and one twice as close; eases between them; looks from higher; and goes round to a side nothing hides the fight from (T-302).
- **Soldier pictures** on the boosts are three of the squad in color, from the model, in place of a silhouette. The summary and stats keep silhouettes for everything.
- **Boosts:** an allied Humvee (10 stars) and medium tank (16). The medium is new (`ALLY_TANK`): your tank, slower, 85 armor, weaker guns. Also in the playtest panel.
- **Cover:** hunting tanks on either side shoot away what their target hides behind (T-301). With a player sitting behind a crate, light and heavy tanks broke it in 12 of 12 tries (0 before), and a heavy's first hit came at 2.4 s instead of 5.6. In menu battles 2.1 crates a minute go, up from 1.7. 34 soak runs: no rule broken.

### Records and challenges; garage labels and stars — 2026-12-29 (1.9.0)

**Built** ([plan](plans/records.md)): the best run on each map and in each vehicle (map cards, Player stats → Records, "New best" on the summary), and 17 challenges that pay stars once (main menu → Challenges). Both are worked out from saves, so earlier play counts.

**From Brendan's notes, same branch:** the garage's first tab is "Loadout" (it read "Garage > Garage"); a card says EQUIPPED (filled green) or OWNED (outlined) in place of Fitted, Driving and Yours; every ★ in a menu is drawn as a gold star with a black outline, half as big again as the text (`MenuScreen` `write`; the texts still hold a plain ★).

**Issues:** several challenges paid at once ran together on the main menu as one long line: one a line now.

### 2026-12-29 · Garage 5: a scout, a heavy tank and a walker to buy (1.8.0)
- **Built:** [`plans/vehicles.md`](plans/vehicles.md): `defs/playerVehicles`, `armedVehicle`, `Team.drive` with the co-op `drive` action, a Vehicle tab in the garage, Try it for vehicles. How it fits: architecture §6c.
- **Checked:** AI pilots through the waves in each, every rule checked each tick (`tests/soak/playerVehicles.test.ts`); in headless Chrome: buy, try, drive, change just before Start; a co-op match on the dev server with a scout and a walker, in sync.
- **Not checked:** by hand, on a pad (the walker's own layout), or the balance by a person. Trade-off: T-300.

### 2026-12-28 · Garage 4: one screen to choose and buy (1.7.0)
- **Built:** [`plans/garage-screen.md`](plans/garage-screen.md): `GarageMenus` replaces `StoreMenus` and the Loadout screen; `GameFlow` has one `garage` state in place of `loadout` and `unlocks`. How it fits: architecture §6c.
- **New:** what you fit is remembered between visits (it was forgotten at each reload, so at each match started from the menu). The weapon picker's swaps in a match (L) are remembered too.
- **Checked:** in headless Chrome: fitting, taking a boost, Start with both in the match (boost spent once), Try it and back. Not checked: the pad, and a co-op match by hand.

### 2026-12-28 · Garage 3: the Store as cards, with numbers and Try it (1.6.0)
- **Built:** [`plans/store-cards.md`](plans/store-cards.md): tabs by mount, cards with pictures from the game's models, bars and traits for the highlighted one, a page to buy or try each. How it fits: architecture §6c.
- **Found and fixed:** a page's first run was never told which weapons are unlocked. Every solo match starts by loading the page, so campaign weapon cards could offer weapons you hadn't bought. The first run is now sent the same actions as a restart (`queueChoice` at startup).
- **Found, not changed:** by these numbers the light cannon you start with has the best steady damage of any weapon (28 a second; heavy cannon 22, railgun 14). What the others sell is reach over cover, blasts and piercing. A question of prices and balance for Brendan.
- Trade-offs: T-298, T-299.

### 2026-12-28 · Garage 2: a battle behind the main menu (1.5.0)
- **Built:** `BattleMode` (two computer sides of about equal power, on a random wave map or generated cover), `MenuBattle` (the opening fought in the dark, up to 90 s shown, then another), `MenuCamera` (drifts round the thick of the fight), `Fade`; the menu in a left column with your stars; Settings → Menu battle. How it fits: architecture §6c.
- **Changed from the plan:** nothing dropped. Menus taller than the window now scroll instead of losing their top line (Settings was at the limit).
- **Problems:** the HUD of the vehicle being watched showed behind the Store; hidden in a battle.
- **Checked:** both sides stand on open floor on all ten wave maps, and fight without leaving it for 30 s on each. In headless Chrome: each menu over it, a run and back to the title, low quality, off, sandbox, and one fight changing to the next.
- **Not checked:** frame rate on a real Mac (headless Chrome draws in software). Trade-off: T-297.

### 2026-12-28 · Player stats, clearer

Version 1.4.1, Brendan's notes on the page. K/D is gone. Deaths by your own weapons (or your sentry) are counted, shown as part of the total: "27 (3 self-inflicted)"; run-overs the same way under kills. The summary says "Defeated by: Yourself" instead of naming your own tank. Self-inflicted deaths count from this version on.

### 2026-12-28 · Player stats; allies inside the walls and stronger; floating cannon

Version 1.4.0, [plan](plans/player-stats.md). **Player stats** on the main menu: time played, matches, K/D, damage, favorites, kills by unit with pictures, friendly fire, every weapon and utility. `RunStats` counts kills per weapon, deaths, damage dealt and friendly fire; `PlayerStats` and `MatchTally` add matches up and save them; `playerStatsMenu` shows them. Trade-off T-296.

- **Fixed with it:** destroying a computer ally or your partner counted as a kill (summary, kill board, stars, red hitmarker, hit-stop). Now only the other side counts.
- **Allies outside the walls (Brendan, on Alcoves):** with no open ground within 8 u of its place, a unit was put there anyway. All ten wave maps could do it; on Alcoves 10 of 56 allies came out outside, and enemies went after them through the wall. Now it goes to the nearest open ground to your start (`Team.placeNear`). A test places every tier on every map. Generated arenas never had it.
- **Weak allies (Brendan):** the cut of 2026-12-28 was the campaign's only, but a wave run's were weak: 2% of the kills in waves 1–5. Raised (T-295).
- **Floating cannon (Brendan):** a turret thrown off that came to rest on its own hull hung in the air once the hull was shot away. Parts at rest left the physics for good; now they wake when what is beside them goes (`ThrownPart.wake`). A turret still on its ring also loses its gun first, as W7 meant.
- **Checked:** new tests for all of it; the stats pages in headless Chrome, empty, full, and saved both during a match and on leaving the page. The wreck fix is tested in the physics, not seen in play.

### 2026-12-28 · Alcoves, Brendan's sketch as a wave map; fog off by default

Version 1.3.0. **Alcoves** (`?map=alcoves`, the map browser): his 69 × 30 sketch, kept as the sketcher wrote it in `defs/waveMaps` and read by `arenaFromSketch`; its cutouts are inner walls, and it is the first wave map with gates on them. **Fog** starts off in every mode (T-294).

- **Changed from his drawing:** (1) the crate at (30.25, 1.75) is 1.5 u further up. It left 3 u, which shut out every enemy tank in the east half; half a unit up was enough on the grid, but a tank and a scout got stuck there in the soak. (2) The ten corner gates are 3 u from the end wall instead of 1.5: one of two tanks side by side came out inside the wall. (3) You start facing out of your alcove, not into the wall.
- **Checked:** the wave map tests now know inner walls and that a gate's tanks come out clear of them. 24 soak runs on fresh seeds: 22 clean, no tank stuck or in a wall. Two had one report each: a squad that stood at its gate over 10 s (seed 6, patient), and a rocket soldier who walked 10 u in your sight before firing (seed 5, patient).
- **Known:** in chase, the camera starts behind the wall at your back until you drive off.
- **Plan:** garage step 2, [menu-battle](plans/menu-battle.md), waiting for approval.

### 2026-12-28 · Fog of war, overhead view

Brendan's idea ([design](design/enemy-variety.md) §2), version 1.2.0. From overhead, enemies nobody on your side can see fade out, and the ground out of sight lies under a drifting haze. On in every mode; the playtest panel switches it live, `?fog=off` at the start. New: `render/fog/SightFan` (what one eye sees), `app/FogOfWar` (who shows, whose turn to look again), `render/fog/FogView` (the haze), `EntityView.setShown`; `GameSession.sees` gates arrows, bars, numbers, signs, casings and the pad's lob lock (T-158). Picture and HUD only: the sim is untouched. Trade-offs T-292, T-293.

- **Changed on the way (Brendan):** first built as darkened ground in every view. It looked like the sun's shadows, so it became a blue-gray haze with soft edges that drifts; and chase doesn't need it, since cover blocks the view there.
- **Cost:** a fan takes about 0.6 ms on a campaign floor (239 boxes), so 16 eyes took 9.7 ms a frame. Now yours is redone every frame and two others in turn. The campaign ran at 60 fps with it on and off (headless Chrome, Mac GPU). Not measured on Liam's Mac.
- **Checked:** 16 new tests (one compares the fan with straight lines in random cluttered arenas); pictures with it on and off in a wave run and the sandbox, enemies killed out of sight (their bodies and wrecks show), and V to chase.
- **Soldiers and narrow gaps (Brendan asked):** they path on their own finer grid (`FOOT_GRID`). Measured over grid alignments: a soldier always fits a gap of 1.15 u, a tank always 3.25 u and never under 2.75. So crates 1.5 to 2.5 u apart are soldiers' cover, until a cannon breaks one.
- **The dev map was blank:** unescaped apostrophes in its script, from an earlier edit. Fixed.

### 2026-12-28 · Garage 1: Solo / Multiplayer, Controls, more in pause; chase by default

[Garage plan](plans/garage.md) step 1, version 1.1.0. **Main menu:** Solo (was Play), Multiplayer (was Co-op; on the dev server it opens the lobby, `?coop=on`, and every lobby now has Leave), Store, Controls, Settings, Credits. **Controls** (`app/controlsMenu`) is read off the bindings. **Pause** (`app/pauseMenus`, pure) has Settings (shake, hit-stop, aim assist, at once: `HitStop.setEnabled`, `Renderer.setShake`), Crosshair (the playground's editor, `ui/CrosshairPanel`, with a preview) and Controls. **Chase is the default view** (Brendan); a camera saved in Settings still wins.

**Issues:** the pad had no look input, so its right stick did nothing in chase or first person (Brendan had never tried them on the pad): the right stick now turns the look (`LookIntent.stick`), the D-pad sets the lob distance, and the `direct` scheme drives relative to the camera. Seen in headless Chrome at 1280 × 713: the Controls screen was too tall (rows merged) and the editor's dropdowns ran out of the panel (fixed). **Trade-offs:** T-290, T-291; T-182 updated. **Also:** design drafts for the side-view mode, enemy variety and fog, and automatic guns. **Still to do (Brendan):** play chase and first person on the pad.

### 2026-12-28 · First deploy on merge; the Worker's logs set in the repo

Brendan connected Cloudflare to GitHub, and merging 1.0.0 deployed it: live about 6 minutes after the push, its version on the main menu matching `main`. Cloudflare then asked for its dashboard's logging settings to be in `wrangler.jsonc`, so deploys keep them: logs and traces of every request to the Worker (`/relay/`; the game's files don't run it), kept 7 days on the dashboard, within the free plan's 0.5 GB a day (past it, logging stops until midnight UTC, nothing is charged). They can include players' IP addresses, seen only in Brendan's account. Its `issue_detection` block is left out: Wrangler 4.177.0 doesn't know the field, and it only said "off". **Still to do (Brendan):** co-op on the live site, the watch paths, and Node 26 in the build log.

### 2026-12-28 · Version numbers, from 1.0.0

Brendan asked for normal version numbers on the main menu instead of a bare commit: "Version 1.0.0 (9e5aea4) · Dec 28, 7:54 PM · latest". The number is `package.json`'s, stamped in by `vite.config.ts` (`appVersion`); CLAUDE.md's workflow says when to raise it. README: Cloudflare's build watch paths are set after connecting, not on the connect form. **Trade-offs:** T-289.

### 2026-12-28 · The site shows its version

Brendan asked how to tell whether the hosted site is the latest. The main menu now has a line, "Version 9041268 · Dec 28, 7:45 PM · latest": the build id co-op already compares (T-285), made readable by `app/siteVersion` (pure, tested). A build also writes `version.json` (`vite.config.ts`); the page asks it past the cache at start and each time its tab is looked at again, and says to reload once the site serves another build, newer or rolled back. The dev server says "Dev build". Also committed: `npm audit fix`'s patched dev tools in `package-lock.json`. **Trade-offs:** T-288.

### 2026-12-28 · Deploy on merge: the `deploy:ci` script and ADR-0013

[ADR-0013](adr/0013-deploy-on-merge.md) replaces deploys by hand (ADR-0012, hosting plan D4). `npm run deploy:ci` runs lint, tests and then `npm run deploy`, stopping at the first failure; Cloudflare's Workers Builds is to run it on each push to `main`. The README's **Putting it online** has the dashboard steps. **Trade-offs:** T-287. **Still to do (Brendan):** connect the repository in Cloudflare, then confirm in the first build log that it uses Node from `.nvmrc` and that co-op still connects. Until then, deploys are still by hand.

### 2026-12-28 · Hosting 7: deploy docs

[Hosting plan](plans/hosting.md) step 7. The command tables (README, CLAUDE.md) and ADR-0012 were done in step 3; the README now has **Putting it online**: the first deploy (`npx wrangler login`, `npm run deploy`, registering the workers.dev subdomain, the address it gives), each update (`git pull`, `npm run deploy`; open pages told to reload by step 5's build check), co-op there, `wrangler deployments list` / `rollback` / `tail` when something goes wrong, `npm run relay:dev` to try it locally, and the free plan's limits. Brendan deployed it the same day, from this; the plan's steps are done but for the real session from two houses and batching inputs if it shows the need. Docs only.

### 2026-12-28 · Hosting 6: ping in the lobby

[Hosting plan](plans/hosting.md) step 6, first part. Brendan has deployed the site (`hardpoint.<his subdomain>.workers.dev`) and it loads; co-op over it is still to try. `SocketTransport`'s heartbeat (a ping every 2 s) now carries when it was sent (`at`, `performance.now`) and the last round trip it timed (`ms`); `RelayRoom` keeps each seat's `ms` (whole ms, 0 to 60 s, anything else forgotten; cleared when the seat empties) and answers `hp:coop:pong` with the page's own `at` and the partner's last `ms`. The transport times the round trip and says `hp:coop:latency` ({ you, partner }); `CoopLink` / `CoopPlay` keep it (`ping`, `takePing`), and the lobby gets a line, "Ping: you 24 ms · player 2 38 ms" (`LobbyView.ping`), redrawn each time a ping comes back while the lobby is up. Each machine's input reaches the other in about half the two added together; lockstep's 4 ticks are 67 ms. The dev server's socket has no heartbeat, so wifi co-op shows none (T-286). **Not built:** inputs two ticks to a message (D1): the free plan already covers about 4.5 hours of co-op a day, and batching would have the guest's game step at 30 Hz; it waits for the real session to show the limit matters. Tests: 1 more in `SocketTransport.test.ts` (timed, said with the partner's, sent on the next ping, an answer without a time ignored), 1 in `RelayRoom.test.ts` (own time back, the partner's last, nonsense and absurd values forgotten, nobody to report after leaving), 1 in `titleMenus.test.ts`. Checked on `wrangler dev` in two headless Chrome pages: Host, the link opened in the second; "Ping: you 4 ms · player 2 3 ms" and "Ping: you 9 ms · player 1 1 ms".

### 2026-12-28 · Hosting 5: one build per room, and a Credits screen

[Hosting plan](plans/hosting.md) step 5. **Build check:** `vite.config.ts` stamps each build with an id (its commit and the time it was built, `bb667a6-my7na2fo`) and the time itself (`VITE_BUILD_ID`, `VITE_BUILD_AT`; `coop/buildStamp`, `dev` in tests). `CoopLink` joins with both (`build`, `built`). `RelayRoom` seats a page only if its build matches the page in the other seat; otherwise it isn't seated, and both are sent `hp:coop:version` saying whose is older (`BuildAge`, in `LobbyState`, the shared types): the older page reads "A newer version of Hardpoint is out: reload this page to get it", the newer one "Your partner is on an older version…" (`buildMismatchText`, shown by `CoopPlay` as trouble). A page that says no build (one built before this) counts as the older. The room keeps a page it refused and tries it again quietly whenever a seat changes, so whichever of the two reloads first, both end up seated without a second reload (found writing playtest row P120: before, the page refused first sat outside the room). The first page of a room, and a page reloading into its own seat with no partner in, get in on any build. Before this, two builds would meet and drift "Out of sync" at once. **Credits:** the main menu has Credits (dev and hosted): a box for each model (doctortex's two soldiers, r2detta's weapon pack: author, short link, CC BY 4.0 with the license's address) and each engine (Babylon.js, Rapier, Jolt Physics), from `app/credits`; `tests/app/credits.test.ts` reads `art/LICENSES.md` and fails if a model is added there and not here, or the other way. Tests: 7 more in `RelayRoom.test.ts` (refused with both told, seated once the partner reloads in either order, seated when the partner leaves and a closed one forgotten, seated after reloading onto the partner's build, no build as the older, the first page and its own reload on any build, two builds stamped at once "different"), 2 in `CoopLink.test.ts` (through a real `RelayRoom`), 2 in `credits.test.ts`, 1 in `titleMenus.test.ts`. Checked: the id is in the production bundle; the Credits screen in headless Chrome. T-285 for what the id compares.

### 2026-12-28 · The scout round cover, and longer bursts (playtest E14, E15)

Brendan's playtest notes: "it gets caught up on crates sometimes, like it doesn't route around them" (E14) and "it overheats too quickly" (E15); his picks: fix both, longer bursts with the same cooling.
- **Found:** it did route round them. A scratch run (a scout circling a still tank for a minute on six generated wave arenas) showed contact almost always with cover dead ahead, the scout already turning as hard as wheels allow: at its 1.8 u turn radius the nose meets a crate it is steering away from, however slowly it goes. Then the stuck check backed it out. Tuning the follower (look-ahead, arc throttle, full-turn angle) made it no better.
- **Built:** a look-out for wheels (`DrivingDef.lookOut`: reach 0.8 u, 0.5 s, at most 4 in a row). Each tick it would drive forward, `PathFollower` asks the caller whether the arc that turn would drive runs into cover; the scout answers with `ai/wheelRoom` (`arcBlocked`: a circle just under half the hull's width swept along the arc to 0.8 u past the nose, soldiers ignored, tracked vehicles never; `rearBlocked`: room behind). Blocked with room behind, it backs up still turning the same way, so the nose swings toward the path: a three-point turn. It is not a stuck attempt; passing a waypoint or a new goal resets the count. Allied scouts use it following you between waves (`Rally.step`). The scout's MG fires 20 rounds (1.6 s) before overheating instead of 12, cooling as before (1.5 s): about 5.7 damage a second if every round hits, 4.2 before; its threat score is set by hand (T-173) and unchanged.
- **Measured:** touching cover 24.7 s → 2.5 s over 6 minutes; 28.5 laps against 28.6, 1,366 shots against 1,359; reversing 26.9 s → 38.5 s (T-284).
- **Tests:** `wheelRoom.test.ts` (the arc's math; nosed at a crate it sees it steering either way; beside one, turning away is clear and into it is not; a soldier ahead doesn't count; never for tracks; room behind), `PathFollower.test.ts` (backs up turning the way it steered, then asks for a path; a clear arc drives on as before; back-ups never bring giving up sooner; the cap and its reset; no look-out, never asked), `scoutCover.test.ts` (two seeds that snagged most: under 2 s against cover in 2 minutes, 14.5 s before), enemy gun and windup tests for 20-round bursts. Soak: 203 of 203. Lint, typecheck, tests (2,179), build.

### 2026-12-28 · Hosting 4: Host and Join with room codes

[Hosting plan](plans/hosting.md) step 4, as Brendan confirmed. On the hosted site (`CoopLink.hosted()`: no dev server, a relay at `VITE_RELAY_URL`, which `npm run deploy` and `npm run relay:dev` now set to `/relay`) the main menu has **Co-op**: **Host** asks the relay for a room (`POST /relay/new`, `hostedRooms.createRoom`) and reloads into its lobby, `?coop=host&room=CODE` (host-scheduled, D5, so step 6's default is done too); **Join** has a text field (`MenuContent.field`, its keys kept from the game and the menu, but Enter, Esc and up / down) for a code or a pasted link (`readCode`: capitals, the alphabet only, a link's `room=`), checked first (`checkRoom`: `POST /relay/<code>`, 426 there, 404 not), so a wrong code is said on the screen. The lobby shows `Room: CODE`, **Copy link** (`roomLink`, to the clipboard, or shown if it can't) and **Leave**. `room` is a URL option (`DEBUG_PARAM_SPECS`), so it rides in the match's query. A page that loads a room gone since (a stale link) goes back to the main menu with a note, checked at once since startup waits for the seat. Room codes moved to `src/app/coop/roomCode`, shared by the Worker and the browser. Tests: 4 in `tests/app/coop/hostedRooms.test.ts`, 5 more in `titleMenus.test.ts` (Co-op, Join's field and checks, notes, the room's lobby, the code in the match), 1 in `relayRules.test.ts` (`readCode`), 1 in `debugParams.test.ts`. Checked on `wrangler dev` in two headless Chrome pages: Host (room 4MH6MX), Join by a pasted lowercase link, Ready, Start, a run; typing a wrong code (W and S typed, the menu still); a link to a room that doesn't exist (back to the main menu, "No room SWSW22"); and the guest's socket cut mid-run, back "in run 1" through the Durable Object. Not checked in Safari (T-283 for the link as key).

### 2026-12-28 · Co-op: carrying on after a dropped connection

[Hosting plan](plans/hosting.md), "Resume after drops" (Brendan's pick: hold for both). Narrows T-279: a dropped connection no longer restarts the run; a reload still does. `CoopLink` numbers each message within its run (`seq`) and sends with each the last number it has had from the other page (`ack`); its own are kept until acknowledged. A page reconnecting joins with the run it is in; `RelayRoom` gives it its seat back with `hp:coop:resume` (saying whether the other page is there) and tells the other page `hp:coop:back`, with no new run, and both pages send an ack and then again what the other hasn't had. A message out of order (after one lost in the drop) or already had is dropped; the one before it comes again. `SocketTransport` says `hp:coop:down` each time it starts reconnecting, and keeps a heartbeat (a ping every 2 s, answered `hp:coop:pong` by the relay; three unanswered and the socket is given up and made again), since a browser can take minutes to notice a wifi link that died. `CoopPlay` holds while either page is away: no ticks, nothing sent, and the status says whose connection and for how long, offering pause and Lobby after 60 s. In host mode the host also holds once the guest has been silent 1 s, and a guest that hasn't heard from the host for 1 s sends its input only twice a second, so the two can't wait on each other and little piles up (T-282). Tests: 4 in the new `tests/app/coop/CoopLink.test.ts` (two links through a real `RelayRoom` on fake transports: a drop the room sees and one it doesn't, each message had once and in order, acks trimming what's kept, a reload still dealing a new run), 4 more in `RelayRoom.test.ts`, 3 more in `SocketTransport.test.ts` (down, heartbeat kept, silent socket given up). Checked in two headless Chrome pages on a production build through the scratch relay around `RelayRoom`: page B's websocket silenced mid-run in host mode (the host showed "Waiting for the other player…", B gave the socket up after the heartbeat and was "back in run 1") and closed in lockstep (back within a second); no new run, no "Out of sync", the wave the same on both.

### 2026-12-28 · Hosting 3: the game and its relay on Cloudflare

[Hosting plan](plans/hosting.md) step 3, [ADR-0012](adr/0012-hosted-relay-cloudflare.md). New dev dependencies (approved with D1): `wrangler` 4.177.0 and `@cloudflare/workers-types`. `server/relay.ts` is a Worker: the built game as static files, and the relay under `/relay/`: `POST /relay/new` makes a room (a `RoomObject` Durable Object named by a 6-character code, Brendan's pick) and answers its code; a websocket to `/relay/<code>` joins it. The room holds the same `RelayRoom` as the dev server's plugin. Defenses: `/relay/` answers only the game's own pages (Origin); a code nobody made finds nothing; 10 rooms an hour and 30 join tries a minute per address (`LimitObject`); 400 frames a second of at most 256 KB a page, anything else that isn't a frame closes the socket (4008); an idle room closes after 2 h, an empty one is forgotten after 10 min, and pages don't reconnect to a room that closed (`SocketTransport`: 4000 to 4999, told to the player). Security headers on every file (`public/_headers`: Content-Security-Policy, no framing, `nosniff`, no referrer); source maps aren't uploaded (`public/.assetsignore`; the largest is 28 MB, over Cloudflare's 25 MB a file). `LobbyState` moved to its own file, so the Worker's own TypeScript project (`server/tsconfig.json`, Workers types; `npm run typecheck` checks both) doesn't take in the browser code. Plain websockets, not hibernation (T-280); the address is open, unlisted (T-281). Tests: 3 in `tests/tooling/relayRules.test.ts` (codes, the alphabet, rate windows), 1 more in `SocketTransport.test.ts` (closed for good: no reconnecting). Checked on `npm run relay:dev`: a probe script played a whole lobby to a run with two sockets and was refused 13 ways a stranger might try, with the players still connected; the game loaded and played in Chrome under the policy with no violations. Not yet: the lobby's Host and Join with room codes (step 4), so co-op on the hosted game waits for that.

### 2026-12-28 · Co-op: the other page's messages checked before use

Brendan asked what was done for security, since co-op will cross the internet. An audit of what the other page can reach: player 1's match query is applied with `window.location.search = …`, which can't leave our own address or run script; the lobby's match label is never set as HTML. But every message from the other page (commands, panel actions, host-mode tick batches, hellos) was used as TypeScript said it was, with no check at run time. `checkMessage` (`src/app/coop/`, pure) now checks each one in `CoopLink` before the game sees it: every field's type, throttle and turn within ±1.5 (±1 with room, since dropping a real one would stall lockstep), points finite and within 10,000 u, at most 16 actions a tick, 600 ticks a batch, 256 characters a string, and a card, boost or unlocks only for the sender's own seat (in a host's batch, each seat's for that seat). A message fails whole or passes whole; the first five dropped are said in the console. `COOP_SEATS` moved to `CoopLink` (it is imported there now; `CoopPlay` imports `CoopLink`). Tests: 3 in `tests/app/coop/checkMessage.test.ts` (everything the game sends passes, after JSON; choices for the other seat and 21 malformed, out-of-range or oversized messages are dropped). Checked in two headless pages, lockstep and host-scheduled, on a fresh relay each: a run dealt, played on, nothing dropped, no exceptions, no "Out of sync".

### 2026-12-28 · The ragdoll timing test: 8 ms on CI

`RagdollWorld.test.ts` "fifteen falling at once" times 60 real steps of fifteen bodies against a wall-clock budget of 4 ms a frame (about 1 ms on a laptop). CI's shared machines, running every test file at once, went over it twice in two days (4.96 and 4.82 ms) on branches that didn't touch the ragdolls. Brendan's pick: 8 ms on CI (`CI=true`, which GitHub sets), still under half a 16.7 ms frame; 4 ms locally, as before.

### 2026-12-28 · Hosting 2: co-op over a transport, the dev server's or a plain websocket

[Hosting plan](plans/hosting.md) step 2. `CoopLink` no longer talks to `import.meta.hot` itself: it sends and receives named events through a `CoopTransport`, and joins in its `connect` callback, so it joins again after each reconnection (the relay gives the tab its seat back by its key). `HmrTransport` is the dev server's socket, as before. `SocketTransport` is a plain websocket to a hosted relay: frames are `relayFrame`'s JSON (`{event, data}`, checked on the way in), sends wait while it is down and go out after the join, and a dropped connection is tried again after 0.5 s, doubling to 8 s. `CoopLink.available()` is true with the dev server or a relay URL built in (`VITE_RELAY_URL`), so a production build can play co-op once step 3 gives it a relay. Tests: 6 in `tests/app/coop/SocketTransport.test.ts`, on a fake socket and a clock the test moves. Checked in two headless pages: through the dev server (lobby, Start, both in the match, a run dealt), and the same with a production build pointed at a stand-in websocket server around `RelayRoom` (scratch only, no dependency). A drop mid-match restarts the run instead of resuming (T-279).

### 2026-12-28 · Hosting 1: the relay's rules as a pure class

[Hosting plan](plans/hosting.md) step 1. The co-op relay's state and rules moved out of the Vite plugin into `tools/relay/RelayRoom`: told a page joined, sent an event or left, it answers by sending to the pages; no sockets, no Vite. Everything a page sends is checked before use (`isRecord`, typed fields), since on the hosted relay it comes from the internet. `tools/coopRelay` is now an adapter: Vite hands each event a fresh client object, so it keeps one `RelayClient` per socket (a `WeakMap`) and calls `leave` when that socket closes; a page's reload makes a new socket, so a closing old one finds no seat, as before. Tests: the plugin's existing 7 pass unchanged, through the adapter, and 6 direct ones in `tests/tooling/RelayRoom.test.ts`. Nothing changes for players.

### 2026-12-28 · Campaign: allies fewer and slower to grow, rooms harder

Brendan's answer on the "too easy" campaign: pull all four levers. Allies grow a tier every second room held (`CampaignDef.roomsPerAllyTier` 2, was every room), get half their armor back when a room is held (`allyRepair` 0.5, `Team.repairAllies(share)`; wave runs still repair fully), and are at most 4 units at once (`CAMPAIGN_ALLIES`; wave runs keep 6). Rooms are about a fifth harder (`CAMPAIGN_FLOOR.difficulty` 11 to 48, was 9 to 39). In the headless campaign (seed 1, an invincible hunter pilot) allies on the field at once went from 14 to 19 against 5 to 8 enemies, to 6 to 14 against 4 to 9, and 4 against 8 by the last room; rooms take longer late on. Two whole campaigns (`CAMPAIGN_SEEDS=2`) still play through. Test: an ally at 10% is at 60% once the room is held. Whether it now feels right is Brendan's playtest.

### 2026-12-28 · Campaign: allies brought in beside you; sim cost halved, worst ticks a quarter

From Brendan's campaign playtest (9/9 rooms; lowest 10 fps, worst frame 417 ms; allies "too powerful", and he drove into allies brought in at almost every door).

- **Allies at the door:** a room shuts when every player is 1 u inside it, and allies left outside were placed 5 u "behind" a line facing out of the room, which a step inside the door is straight ahead. `CampaignMode.entryRally` faces the line into the room instead, so they are put down beside the players along the wall they came in by. Test: none closer than 3 u ahead of the player, seeds 1 to 3 (it failed at 5 u before).
- **Performance:** a headless campaign (seed 1, hunter pilot, 9 rooms) timed tick by tick: mean 0.8 to 2.7 ms a room, but 160 to 250 ms spikes, about 2,900 ticks over 8 ms. Profile: soldiers' stealthy routes (`Exposure` → `NavGrid.clearLine`, every box on the floor tested by one line) about 30%, and `World.ofType` 19%. `clearLine` now skips boxes whose bounds the line doesn't reach before the exact test, and `World.ofType` keeps each type's list until an entity comes or goes. Same play tick for tick (every room took the same ticks); mean halved, slow ticks 2,923 → 1,327. Then the slow ticks alone (samples inside ticks over 40 ms): 90% pathfinding, two thirds of it allies rallying between waves whose place behind you lay past a wall or a shut door, so each search visited every cell it could reach before failing, a dozen in one tick. `Pathfinder.findPath` now answers no path at once when start and goal are in different regions (`NavGrid.regionOf`; open cells join only within one, so the search could never succeed). Worst tick per room 120 to 250 ms → 40 to 52 ms, still the same play tick for tick. Left: ticks of 8 to 50 ms (about 1,300 a campaign; nav rebuilds over the whole floor, 17 ms each, are some), and the render side, not measured here.
- **Balance, not changed yet:** on the field at once there were 14 to 19 allies against 5 to 8 enemies. Asked Brendan which lever (fewer ally reinforcements, a smaller cap, no full repair, harder rooms).

### 2026-12-27 · Boosts: one-use cards bought with stars
**Built:** Brendan's idea ([plan](plans/boosts.md), approved with his picks: one per match; allies, buffs, a head start and a star booster; prices about twice the draft's). Twelve boosts are data (`defs/boosts`): five allies (rifle squad 6★ to heavy tank 20★), five buffs for the match (coolant and extra charges 6★, thicker armor and allied plating 8★, quick loader 10★), head start 12★ and the star booster 10★ (×2 stars). The allies and buffs are campaign card effects at a fixed size, so `Team.playCard` plays them in both modes. Held boosts are counts in the stars' save (`app/unlocks`: `buyBoost`, `spendBoost`, `heldBoosts`, at most 3 each), and a weapon bought keeps them (`buy` used to rebuild the record). The Store's weapons page has Boosts ▸, a page of its own with price, count and line. The loadout screen has a Boost row (None, then each held, `nextBoost`) and now appears when a boost is held. In co-op the lobby's Loadout has the row too, kept across the reload. The run's first tick carries `{ kind: 'boost', player, boost }` after the unlocks. The bench hands it to the mode (`BoostPlayer`), which allows one per player. `WaveSurvivalMode.boost` plays a card, or for the head start, while wave 1 is still on its banner, moves the run to wave 6 and draws that wave's allies (waves 1–5 never cleared, so no stars for them). `CampaignMode.boost` plays a card, or for the head start, before any room is taken, offers cards as at one room held, picked as after a room. Once that tick has run, the app spends the boost (T-278); the star booster doubles the stars at the summary, and the star line says so.
**Issues:** the weapon purchase dropped held boosts, as it rebuilt the save without them; it keeps the rest of the save now. A test bought the mortar with the old price in mind.
**Tests:** buying to the cap, spending, a weapon bought keeping boosts, the save read back (unsold ids, counts out of range); the boosts page, the Boost row's steps, the star line with the booster; wave runs: an ally joins and a second boost is refused, thicker armor raises max armor, the head start to wave 6 with more allies and nothing cleared, no head start once wave 1 is under way; the campaign: the head start's card offer and pick, an ally boost. By eye: 40★ → bought a light tank (28★), picked it on the loadout screen, the run began with an allied light tank in the team list, and the save shows it spent.

### 2026-12-27 · Menus 5: the map browser
**Built:** a wave run's Map row opens a browser of map cards (menus plan step 5, Brendan: "depending on gamemode, you can browse and select different maps"). It is a grid of ten, five a row. Each card is the map drawn from above in a canvas (`ui/mapPreview`; `previewShapes` is the pure part). Under the grid, the highlighted map's size, gates and cover (`app/mapCards`). Cover is measured as the share of open floor within 3 u of cover (`coverShare`), because area alone called Center block, one big block in an open room, the densest map; it is now open (0.19), and Corridors, two lanes and the co-op arena are dense (0.52). The first card is generated cover, shown as one such run (seed 1) with "New cover each run"; in the co-op lobby it is the co-op arena instead. A co-op match now plays a picked map as a solo run does (it always played the co-op arena). `MenuScreen` has card items (`MenuCard`: a picture over a label) and a `columns` grid: up and down move a row, left and right an item, past either end to Back. Choosing a card picks the map and goes back to the mode, the row naming it; the browser opens on the map picked.
**Issues:** the first cover measure (area share) ranked Center block and Twin blocks densest; the near-cover share matches how they play.
**Tests:** the cards (generated first, every sketched room, co-op's arena first in co-op), cover levels for an open, a middling and a dense room, the details line; the preview (size with walls, a block's place, your start low, the far gates on the wall's inner face); the title menus (the Map row opens the browser, a card picks the map into Start's query, the browser opens on it, Back; the lobby's first card and the match naming its map). By eye: the browser solo, and a two-page co-op match on Corridors.

### 2026-12-27 · Menus 4: the co-op lobby
**Built:** co-op opens on a lobby instead of starting at once (menus plan D6, Brendan: "make a lobby for multiplayer so i can start the game when i am ready and users can go to the store/change their loadout before the match starts"). It shows the match, both players and player 2's ready. Player 1 has Match (wave survival or the campaign, with their options; Done sends it), Start (only with player 2 ready), Loadout, Store and Settings. Player 2 has Ready / Not ready, Loadout, Store and Settings. The relay (`tools/coopRelay`) now has two phases. In the lobby it keeps presence, ready and player 1's match, and sends both pages the lobby on every change. Start sends both the match's query (`hp:coop:launch`) and they reload into it (T-277). In the match, a page that joined with that query is in it, a page with another query is sent to it, and the run is dealt once both are in, as before. Pause → Lobby or the summary's Lobby (`hp:coop:lobby`) brings both back, not ready, the page building a fresh session behind the lobby (`showLobby`). The lobby's Loadout is the loadout screen ending in Done; its picks are kept in sessionStorage across the reload and read back by `keptLoadout`, which accepts only weapons you may pick. `CoopPlay` now waits for its seat, not the first run (`seated`), and hands the app the lobby (`takeLobby`). Solo is unchanged.
**Issues:** a lobby choice that did nothing (Start before player 2 is ready) redrew the menu and jumped the highlight back to the top; such a choice now keeps it (`TitleMenus.screenKind`). Player 1's URL picture options would have overridden Liam's Settings (the URL wins), so each Mac's settings are left out of the match query.
**Tests:** relay: lobby presence and ready with no run; Start only from player 1 with player 2 ready, sending both the query; the run dealt once both have loaded the match, a page on another address sent to it; Lobby ends the match, not ready, with no run on Restart; the reload and full-house tests in the new phases. Title menus: the lobby for each seat, the co-op modes only, Done's query without settings, Start waiting for ready. `keptLoadout`. By eye in two headless pages on the dev server: the lobby on both, Ready, Start, both reloaded into the match with run 1; pause → Lobby took both back; player 2's flamethrower, picked in the lobby's Loadout, came into the match.

### 2026-12-27 · Menus 3: Store prices and weapon lines
**Built:** the Store's prices re-ranked by how much each weapon changes a fight, at about three times the old total (menus plan D5, Brendan: the flamethrower at 3 was too cheap; then "triple prices instead of double"): 4–25 stars, 251 in all (was 2–8, 83). Cheapest: smoke launcher 4, barricade and grenade launcher 5; the flamethrower 14, the flame projector 17; the top: gauss gun 20, laser 22, railgun 25. Under the list, a line on what the highlighted weapon does (`WEAPON_LINES`, data beside the prices in `defs/unlocks`), shown by a new optional `MenuContent.hints` (one per item; `MenuScreen` updates it on every highlight, keys or mouse).
**Issues:** none. Stars saved and weapons bought on either Mac are kept: only prices changed.
**Tests:** prices cheapest first, a line for every priced weapon, the flamethrower at 14 or more; the store's line for the highlighted weapon and none for Back; the buy test at the new autocannon price.

### Menus 2: Settings (2026-12-27)
Step 2 of the [menus plan](plans/menus.md) (D4).
- **Built:** Settings on the main menu: quality, resolution, shadows, bloom, silhouettes, look; screen shake, hit-stop, aim assist; pad scheme, camera. Left / right changes one; leaving Settings after a change saves them on this Mac (`app/settings`, localStorage `hardpoint.settings`) and reloads the page, since most are read as it starts. At startup the saved settings are added to the page's options where the URL doesn't set one itself (`withSettings`), so the dev panel and shared links still win. With quality low, the rows it covers show what low makes them.
- **Checked:** `settings.test.ts` (under the URL, read back, every setting steppable), `titleMenus.test.ts` (Settings from what was saved, changes handed back on leaving, nothing to save and no reload if none); headless Chrome: quality low saved, the page reloaded without shadows (128 → 72 draw calls). Lint, typecheck, tests, build.

### Menus 1: a main menu, and a match screen for each mode (2026-12-27)
Step 1 of the [menus plan](plans/menus.md) (Brendan: "a new menu screen … Play, Store, Settings … when you click play, allow the user to select the mode and configure some options").
- **Built:** the title is a main menu: Play and Store (the unlock screen, renamed; the summary's button too). Play lists Wave survival, Campaign, Rooms and Sandbox; each has a match screen with a line on the mode and only its own options, stepped with left / right (waves: map, allies; campaign: doors, allies; sandbox: hunters, squads, squad kind, dummies, vehicle), then Start, highlighted first. Start reloads the page with them as URL options and the match starts as it loads (T-276); the URL's dev options are kept, the playground turns on for the sandbox and off otherwise, and outside the sandbox you drive the tank. Esc goes back a screen. `app/titleMenus` (pure) holds the screens.
- **Issue:** after changing an option the highlight jumped to Start, so the first row couldn't be reached again: 0 had meant "nothing chosen yet".
- **Checked:** `titleMenus.test.ts`; headless Chrome: Play → Campaign → doors open → Start reloads into `?mode=campaign&doors=open`, playing. Lint, typecheck, tests, build.

### Low quality preset: `?quality=low` (2026-12-27)
Brendan: Liam gets at most 16 fps in co-op (68 ms frames: sim 0.5 ms, the rest 50 ms) on a 2019 MacBook Air (dual-core 1.6 GHz i5, Intel UHD 617); "make the low-quality preset in the dev panel".
- **Built:** a Quality choice in the dev panel (Feel group): low sets render resolution 1 (under half the default's pixels), no shadows, no bloom, no ragdolls. Any of the four set on its own still wins, so `?quality=low&shadows=on` keeps shadows. Each page has its own options, so his page can run low while Brendan's stays full; none of them change the game, so co-op doesn't compare them.
- **Checked:** `debugParams.test.ts` (low's four, one set on its own winning, a bad value warned); headless Chrome: the panel's new row, shadows gone. Lint, typecheck, tests, build.

### Campaign, unlocks: stars buy weapons for good (2026-12-27)
Step 5 of the [campaign plan](plans/campaign.md) (D8). Brendan's picks: the unlock screen from the title and the summary; stars from the campaign and wave runs; in co-op, each player's cards follow their own unlocks.
- **Built:** a run earns stars (`starsFor`: a star a room taken, a star per five waves cleared, a star per 25 of your kills, +3 for a win; `defs/unlocks` `STAR_RULES`), counted once on the summary ("+4 ★ this run · 9 ★ to spend") and kept on this Mac (`app/unlocks`, localStorage `hardpoint.unlocks`, T-275). The title screen is now a menu (Start, Unlocks; was "press any key"); the summary gains Unlocks, and Back returns to where you came from (`GameFlow` `unlocks`). The unlock screen lists the 20 weapons beyond the slice's light cannon, MG and mine layer, at 2 to 8 stars (83 in all), in three columns (`MenuContent.columnLength`); Enter or a click buys. Once you've bought one, the loadout screen comes before a solo run and the picker (L) opens in wave runs and the campaign, both offering only unlocked weapons (`WeaponPicker.setChoices`, `nextWeaponId`'s `allowed`). Each run's first tick carries this player's unlocked weapons (`unlocks` action, T-274), so the campaign's weapon cards offer each player only theirs, on both co-op machines alike; a player who sent none (the playground) may be offered any.
- **Issue:** the first unlock screen used the loadout's step rows: 20 of them ran off the screen, and Enter does nothing on a step row. Plain buttons in columns of seven now.
- **Checked:** `unlocks.test.ts` (stars, buying, saving and reading back), `progressMenus.test.ts`, `GameFlow.test.ts` (the unlock screen from title and summary), `CampaignMode.test.ts` (weapon cards by each player's unlocks). Headless Chrome: title → Unlocks → buy (5 ★ → 3, saved) → Back → Start opens the loadout; a wave run ended at its checkpoint shows "+3 ★ this run" and Unlocks. Lint, typecheck, tests, build.

### Campaign, cards: one of three after each room (2026-12-27)
Step 4 of the [campaign plan](plans/campaign.md) (D7). Brendan: "can you make it so the cards are random (but proportionate to your progress) and players' cards are independent of each other (may or may not be some or all of the same cards)", and later "do the cards offered to the player change adequately depending on their vehicle and currently equipped weapons?"
- **Built:** after a room is held (3 s), each player picks one of three cards (`ui/CardPick`: keys 1–3 or a click; "P2 is still picking" until both have). Sixteen cards (`defs/cards.ts`): more armor, faster reloads, cooler guns, a deployable charge more, tougher allies, a rifle, rocket or MG squad or a light tank joining, and a weapon for the run (heavy cannon, autocannon, grenade launcher; smoke, EMP, sentry or barricade instead of the mine layer). Each player draws on their own with the sim's `Rng` (so co-op peers agree), so offers may match or not. Progress shows two ways: the bigger cards come only from a later room (`fromRoom`), and the shares grow with each room held (armor +10% after the first room, +2.5% a room more, at most +30%; T-272). A card is offered only if it would do something for what you drive and carry now: no weapon you already have, none your hardpoint can't take, cooling only with a gun that heats, a faster reload only with one that reloads, a charge only with a deployable. A pick is a tick action (`pickCard`, through the bench), so it crosses the co-op wire as it is.
- **What a card does** (`modes/boons`): `Boons` per player (armor, reload, cooling, charges), applied by `boonedTank` to the vehicle with the weapons they carry; `Team` keeps those weapons (T-271): the vehicle's own, then the picker's refits (`Team.fitting`, handed the refit by the bench, `LoadoutKeeper`) and weapon cards. The tank driving now changes at once (`Health.grow` raises max armor without healing; changed guns refitted), and the tank they come back in has it too. Reload tuning now covers magazines, volleys and the railgun's recharge (`tuneWeapon`), so the autocannon a card gave you reloads faster with a reload card too.
- **Issues:** the first version filtered and applied cards against the vehicle's own loadout, so a weapon picked in the playground was invisible to the offer and any card put the default guns back. Also a card's gun swap left the old barrel's collider: the physics bridge now rebuilds a vehicle's body whenever it was refitted, whoever did it (`Vehicle.refitCount`). The heavy MG card was dropped: it doesn't fit the coax. Max armor is no longer always whole (two armor cards: 121.00000000000001), so the HUD and the bars over heads now format it like the armor left (`amountLabel`).
- **Checked:** `boons.test.ts`, `Team.test.ts` (cards now and on the tank you come back in; a picked gun kept through cards and respawns, and the offer sees it), `CampaignMode.test.ts` (three cards each, a pick each, cards not offered refused, the doors open once all have picked, only first-room cards after the first room), `TestBench.test.ts` (a refit goes through the keeper), `refit.test.ts` (barrels rebuilt after a mode's refit); the campaign soak picks a card at every chance, and three whole campaigns with `CAMPAIGN_SEEDS=3`. Headless Chrome: the pick screen. Lint, typecheck, tests, build.

### Campaign, growing battlefield: `?doors=open` (2026-12-27)
Step 3 of the [campaign plan](plans/campaign.md) (D1).
- **Built:** `CampaignOptions.doors` (`?doors=shut|open`, in the dev panel; compared between co-op pages). Open: a room's waves start as soon as one player is well inside it, with no waiting for the others and no bringing allies in, and every door between it and a room you hold stays open, so the fight spreads over all of it. Doors to rooms nobody holds stay shut, as before. The room map draws the fought-over room's doors open (`RoomStatus.doorsStayOpen`).
- **Checked:** `CampaignMode.test.ts` (open doors: a room starts with the partner still outside and no door shuts), `roomHud.test.ts`; the campaign soak in `npm test` now plays three-room floors both ways. Lint, typecheck, tests, build.

### Campaign, room after room: `?mode=campaign` (2026-12-27)
Step 2 of the [campaign plan](plans/campaign.md) (Brendan: "a multiplayer rooms mode where each room is the larger arena, and in each room you get more allies … each room has 5 waves … the further you get from start the harder the enemies are"; approved, and "i auto approve all the changes we discussed").
- **Built:** `CampaignMode`: a generated floor of ten 52 × 44 rooms on a 4 × 4 grid (`defs/campaign`). You start in a quiet room; drive into any room beside one you hold and, once every player is in it (T-269), its doors shut and five waves come from its own gates: each generated to `waveTarget` (the room's difficulty, 9 nearest the start to 39 farthest, × 1.35 a wave, × 1.5 in co-op; T-270), a breather with 20% repair and a fallen partner back between them. Beat the fifth and the room is held: everyone full armor and fresh weapons, allies repaired and a tier more drawn, its doors open. Win by holding all nine; lose when every player's tank is gone at once. Co-op (`?coop=host&mode=campaign`, both pages) and allies work as in wave runs; the room map from rooms mode shows where you are; the HUD says "Room 2 / 9 · Wave 3 / 5"; the summary counts rooms taken and waves; the playtest panel's hold and skip work (`WaveControls`).
- **Refactor:** the players' tanks and the allies moved out of `WaveSurvivalMode` into `modes/Team`, shared by both modes (same `Rng` draws, so wave runs play as before).
- **Issue:** the first fight cost ~390 ms a frame. The ally squad had stayed in the room behind, the doors shut, and it and the enemies kept searching for routes to each other that don't exist; each failed search covers everything reachable, most of a 211 × 179 floor. Allies outside are now brought in behind the players as the doors shut (`Team.gather`, T-268): under 1 ms a tick, 3.7 ms a frame in the browser. The whole-floor soak then found allies who joined after a room was held standing in the next room: they were placed behind the player by the way the tank faced, through a wall. Everyone placed in the campaign now stands behind the player toward the room's middle, and inside the room (`Team`'s `keepIn`).
- **Checked:** `CampaignMode.test.ts` (doors at the start, a room shutting with its waves from its own gates, waiting for the partner, allies brought in as hurt as they were, a room held after five waves, harder waves, defeat), `campaignHud.test.ts`; a three-room campaign soak in `npm test`, two whole campaigns with `CAMPAIGN_SEEDS=2`. Headless Chrome: start room, a door shut behind, the first wave on the map. Lint, typecheck, tests, build.

### Room sketcher: room shapes, warnings only; the game reads its layouts (2026-12-27)
Brendan: "can you make it so that the room sketcher allows you to adjust the size and shapes of the rooms itself? and so it's a bit less constraining about where you can place blocks… it still shows that but its only a warning". He picked resize plus rectangle shapes; first step of the [campaign plan](plans/campaign.md) (approved: "approved, go ahead with the sketcher first").
- **Built (the sketcher, an artifact):** an "Edit room shape" mode: drag a rectangle's edge to resize it, drag it to move it, "Add floor" grows an L, T or plus, "Cut out" takes a corner or a hole away (4 to 100 u, on a 1 u grid). Walls follow the outline; gates and doors drag along any wall and stay on one straight stretch of it. Nothing is refused any more: narrow gaps, a piece in a wall, cover by a gate, floor no tank can reach, a gate round a corner and no gates are amber warnings with dotted lines, also written into the copied text. Rooms drawn before keep their pieces (saved under a new key, the old one read once). The Copy text is now "Hardpoint room v2": floor and cut rectangles, gates and doors with the way they face, start, pillars, crates.
- **Built (game):** `arena/arenaFromSketch`: that text → an `ArenaDef` (the outline's middle as the origin; the bounding rectangle with inner walls over the floor it lacks, merged into few boxes, T-267; facings → headings) and its doors as `GateDef`s for the campaign. No new maps yet: a room Brendan draws is pasted to Claude and becomes a `waveMaps` entry.
- **Issue:** loading the starting rooms through the new wall snap moved the gates from 13.2 to 13.25 (a 0.25 u snap): only drags and arrow keys snap now.
- **Checked:** `arenaFromSketch.test.ts` (the sketcher's Courtyard is `WAVE_MAPS.courtyard`; an L's corners filled and centered; a hole one block; every cell off the floor covered once). Headless Chrome on the sketcher: resize, add floor, cut out, mirrored pillars, undo, size boxes, warnings. Lint, typecheck, tests, build.

### Allies' health over their heads; host mode waits for the guest (2026-12-27)
Brendan: "show allies' health bars over their heads too. both multiplayer modes worked but host mode was the least problematic. on host mode my game ran at 60 fps but Liam's ran at 30-40 most of the time, except beginning of the game it was 9-15 fps."
- **Built:** `HealthOverlay` draws every ally's bar all the time (enemies' still only for ~2 s after a hit): a tank's with its armor number, a soldier's short and unnumbered just over his head. Host mode: the host doesn't tick a run until the guest's first input arrives (`guestReady`); before, a page still loading came in far behind and ran 10 ticks a frame to catch up, the likely cause of the 9–15 fps at the start. The rest (30–40 fps) is his Mac drawing the game; `&res=1&shadows=off` on his link only is the first thing to try.
- **Issue:** the scratchpad clone lost most of its files and `node_modules` overnight (a cleanup, not git); everything was committed, so `git restore .` and `npm ci` brought it back.
- **Checked:** headless Chrome: co-op in host mode with the guest opening 6 s late, both in step; allied riflemen with bars. Lint, typecheck, tests, build.

### Team on the HUD: your partner's and allies' health (2026-12-26)
Brendan: "make it so i can see on the hud p2's health and the health of my allies".
- **Built:** a Team section at the bottom of the HUD panel: the other player (P1 or P2) with their armor, "down" while their tank is gone; each allied unit by its spawn button's name, a tank with its armor, a squad with its men left ("3 / 5 men") and a bar of its health over what it came with, men lost counting as empty. Bars turn amber at 60%, red at 30%. Hidden with nobody beside you. Data: `WaveSurvivalMode.allyGroups` (read-only), `GameSession.teamUnits`, pure `teamRows`.
- **Checked:** `teamHud.test.ts` (a tank's armor, a squad's bar and men left, a unit down). Headless Chrome: a co-op page's HUD lists the partner and the rifle squad. Lint, typecheck, tests, build.

### Co-op: choose your weapons (2026-12-26)
Brendan: "i want a way for us to choose our weapons, if possible".
- **Built:** the playground works in co-op: with `?arsenal=on` on both pages (one of the options they compare, `playground`), each player opens the weapon picker (L) and swaps their own tank's weapons mid-run. A refit crosses the wire as its weapon's id in `WEAPONS`, aimed at the vehicle id, so both games fit it alike. Your picks are kept on restart and fitted again to your tank when it comes back after being destroyed (`fittedTank` in `main`); checkpoints' rearm keeps them. No loadout screen in co-op (a run starts for both at once), so the summary has no Loadout button there.
- **Checked:** `Lockstep.test.ts` (a refit goes as its weapon id and comes back as the same weapon). Headless Chrome: page A swaps to the heavy cannon and fires; page B sees A's tank with it and keeps its own light cannon; no drift. Lint, typecheck, tests, build.

### Co-op: a reloaded page keeps its seat (2026-12-26)
Brendan: "if i go to the dev panel and change options to reload the page in multiplayer game, it acts as tho im another player. for example, it kicked me and then said "there are already 2 players in the game" or if he didnt join yet, it treats me as both players and freezes".
- **Issue:** the relay seated pages by connection, and a reloaded page's new connection can join before its old one closes: with both seats held it was turned away as a third; alone, it took seat 2 beside its own ghost in seat 1, and lockstep waited for the ghost's inputs.
- **Built:** each tab joins with a key it keeps in `sessionStorage` (`CoopLink`; not `crypto.randomUUID`, which plain http over the network lacks). The relay remembers whose each seat is: a page with a seat's key takes it back (the old connection's close is then ignored) and a new run is dealt to both; a new tab takes a seat nobody has held first.
- **Then:** "does that allow us to change the dev options (ex turning on playground, adjusting resolution?" Picture options (resolution, shadows, bloom, look, view, camera…) are each page's own. The ones that change the game (wave, map, allies, wrecks, armor, invincible) must match: each page now sends them with its `hello` (`coopRules`) and a mismatch is shown on both, since the games would drift apart.
- **Checked:** `tests/tooling/coopRelay.test.ts` (reload before the old connection closes: seat 1 again, a new run, no "left"; reload alone: still player 1; a third tab turned away). Headless Chrome: a page reloaded alone stays player 1 and pairs when the other joins; reloaded mid-run, it is player 1 again and both start run 2. Lint, typecheck, tests, build.

### Summary fits the screen; allies follow you between waves (2026-12-26)
Brendan: "on the summary screen things get pushed off the screen, like the buttons" … "when a wave ends, during that bufferbetwen the waves, your allies freeze, then start moving again once the next wave starts. can you make it so they stay active the whole time".
- **Built:** the menu's tables sit side by side and wrap (`.menu-tables`), and only they scroll, so a co-op summary (two players, allies, performance) keeps its title and buttons on screen. With no enemy left, an AI unit on a side with players (an ally: tank, scout or soldier) goes to its place behind the nearest player and follows as they drive (`ai/Rally`, from `VehicleView.piloted`), on its own path follower; in the next fight its own plans take over (T-266).
- **Checked:** `Rally.test.ts` (the place behind the nearest player of its side; none for enemies; each kind of controller comes after you, waits in its place, and an enemy with nobody left stands). Headless Chrome: the summary at 1280 × 720 and 800 × 600 with four tables. A breather check in the browser was inconclusive (wave 2 began before the tank had driven off). Lint, typecheck, tests, build.

### Co-op host mode (2026-12-26)
Brendan: "could you create selectable multiplayer modes, so that if it doesnt work out in lockstep for some reason i can try it with me as the host?"
- **Built:** `?coop=host` beside `?coop=on` (dev panel: Co-op, a choice now). The first page to join hosts: it ticks at its own pace with the guest's latest command and sends the inputs of each tick it ran; the guest's page replays them, catching up while more than 2 wait (ADR-0011, T-265). A page in the other mode is told on screen. Status line: "player 1 (host)" / "player 2 (guest)", "Waiting for the host…".
- **Issues:** ADR-0010 says the local command goes through the same JSON as the remote one, but it didn't (`roundTrip` was never called): a −0 here and 0 there could have set the games apart. Both modes now pass this machine's input through JSON first (`onWire`).
- **Checked:** `Lockstep.test.ts` (a guest hearing the host's ticks in bursts counts them in hand and plays the same game, fingerprints equal); `debugParams.test.ts`. Headless Chrome: two pages in host mode, paired as host and guest, the guest's turn seen on both, no drift. Lint, typecheck, tests, build.

### Computer allies (2026-12-26)
Brendan: "create computer allies. also keep in mind the 5 wave rule for when they respawn".
Then: "the level of allies scales up with your wave # in multiples of 5. it starts with squads, and goes up in power as time goes on" … "make it not fixed, but random just like how the waves are picked. there's a power limit per spawn and it could be divvied up in different ways".
- **Built:** a wave run (solo or co-op) starts with allies on your side, a random mix of squads within tier 1's power limit (`defs/allies`, `modes/drawAllies`), behind your line, the enemies' own kinds and AI (`placeEnemy` takes a side; the AI fights whoever is of the other side), in your colors. They don't count toward clearing a wave, and they don't keep a run going once your tanks are gone. At each checkpoint (every fifth wave) survivors are repaired and the coming tier's limit (20, +18 a tier) is topped up: random kinds the tier allows (light tanks and scouts from wave 6, heavies from 11) spending what the survivors leave, at most 6 units (T-264). Power is each kind's threat numbers, so a heavy costs about three rifle squads. Their kills: an "Allies" row on the kill board (Tab) and a table in the summary (`GameSession.allyStats`). `?allies=off` (dev panel, Game) leaves them out.
- **Checked:** `drawAllies.test.ts` (tiers, limits, never over budget, kinds by tier, different splits by seed, the unit cap); `WaveSurvivalMode.test.ts` (squads only at the start, behind you on your side, AI-driven, outside the wave's count; made up at the checkpoint, not a breather; survivors kept and topped up with the next tier's kinds; the run lost with only allies left). Headless Chrome: the riflemen advancing to cover and the tank flanking in wave 2; the board's Allies row. Lint, typecheck, tests, build.


### Endless waves, the co-op arena and kill counts (2026-12-26)
Brendan: "make the multiplayer map bigger and less haphazard. also make it keep track of stats on screen with the enemy profiles and in. thje summary"; then "make it so infinite waves hta progressively get harder. or every 5 waves you can choose to keep going" … "every 5th wave is a checkpoint. do with that what you wish in terms of health and utitlities and weapomns. i auto approve your plan". Picks: lanes and a center; the board while Tab is held; 1.5× enemies in co-op; endless and checkpoints both, more and tougher, in solo and co-op.
- **Built:**
  - **Endless waves** (`WaveSurvivalDef.endless`, `ENDLESS_WAVES`, `modes/endlessWave`): past wave 5 each wave is a generated fight scoring 1.15× the one before, from wave 5's average; each wave allows one more enemy, a group more every two and a heavy more every three. The HUD says "Wave 7", no total.
  - **Checkpoints:** after every fifth wave: "CHECKPOINT", armor full, every weapon fresh (`Vehicle.rearm`: reloads, heat and mine charges start over), a fallen co-op partner back; it waits for Keep going (Enter) or End run (Backspace, a victory). The choice is a tick action (T-263), so co-op sends it to both.
  - **Co-op arena** (`COOP_ARENA`): 60 × 52, seven gates, mirrored: three lanes split by walls with a gap at the middle, a middle block, walls before the top and side gates, cover where you start, crates in lines. Checked like the sketcher maps (gates clear, room between pieces, every gate drivable to the start).
  - **Co-op crowd:** 1.5× the enemies (`crowded`: the lineup's own enemies copied into its groups; more than two in a group spread over gates; generated waves aim 1.5× higher).
  - **Kills:** `GameSession.partnerStats` counts the other player from the same events. Tab shows the kill board (`ui/KillBoard`): each player's kills, and each kind's picture with its count. The co-op summary has a table for each player.
- **Checked:** `endlessWave.test.ts`; `WaveSurvivalMode.test.ts` (the checkpoint after wave 5: armor full, a partner back, waiting; keep going brings a generated wave 6; ending is a victory; 1.5× in co-op); `waveHud.test.ts`; `waveMaps.test.ts` on the co-op arena. Headless Chrome: wave 5 skipped to the checkpoint, Enter on to wave 6; two co-op pages on the new arena, Tab's board with both players. Lint, typecheck, tests, build.


### Co-op over wifi, wave runs (2026-12-26)
Brendan: "what would it take to maake this game wifi enabled? my brother is here on break" … "straight to wifi. what option produces the best overall experience for performance on each mac and synchronization?" … "he has a mac and chrome. leaving tomorrow" … "i want to ideally have this playable tonight". Approved: lockstep (ADR-0010, replacing ADR-0001's rule 5), wave runs only, no new dependency; a destroyed player comes back when the wave clears.
- **Built:**
  - **Relay** (`tools/coopRelay`, a Vite plugin): pairs the first two pages with `?coop=on`, deals each run's seed and number, passes messages over Vite's websocket.
  - **Lockstep** (`app/coop/`): `CoopPlay` steps the sim instead of `main.ts`: each tick's command and playtest-panel actions go out 4 ticks ahead (67 ms), a tick runs once both are in, and catches up at most 6 ticks a frame (T-262). Commands cross as JSON, the local one too (`wire`). Every 30 ticks a world fingerprint is compared (`worldPrint`); "Out of sync" if they ever differ. "Waiting for the other player…" after 0.6 s without a tick.
  - **Sim:** `WaveSurvivalMode.partners`: a tank each, 4 u apart at the start (`roomFor`, moved from the test bench to `modes/`); one destroyed is back at the next breather, at full armor; the run is lost when both are gone. `BreatherStarted` names the tank repaired (one each). `GateSpawner.update` keeps gates away from every player.
  - **App:** `?coop=on` (dev panel, Game): a wave run in the player's tank, no title, no hit-stop, no pausing on leaving the window; pause, resume and restart go to both. Your partner's tank is tagged "P2" (or "P1") and always silhouetted (`ui/CoopStatus`).
- **Checked:** `tests/app/coop/Lockstep.test.ts` (the wire, lockstep's waiting, the drift check, and two simulated machines playing the same co-op run tick for tick while one lags in bursts); `WaveSurvivalMode.test.ts` co-op (side by side; back at the breather; lost only with both gone). Two headless Chrome pages on one dev server: paired, the same run, each driving its own tank, seen alike on both, tagged, no drift. Lint, typecheck, tests, build.
- **Not tried:** two real Macs over wifi (the delay and stalls on a real network).


### Toy looks: classic and modern, and playtest links (2026-12-26)
Brendan, after trying the spike: "the current toy look … could be "classic toy" where they have a flat, single color. but there could be a "modern toy" mode where they are painted"; and "is there a way to make it so that i can click a button in-game to navigate to: the playtest plan, the road map, this new mode?" He picked: merge the toy look into main as an option that's off by default, add both looks, and park the vehicle builder and allies in the backlog. He has changes in mind for the books, the other objects and the map.
- **Built:** render only; the sim, rules and weapons are untouched. `render/toy/toyLook` is one switch (`setLook`, set in `main.ts` from `?look=game|classic|modern`, in the dev panel's Game group) that the views read as they build (T-261):
  - **Classic:** `paletteFor(faction)` gives one molded plastic color a side (`toyPalettes`: army green for you, a deep tan for insurgents); soldiers have no texture, only that color and a faint glow so their shadow side doesn't go black.
  - **Modern:** the game's own paint and textures.
  - **Both:** a soft plastic shine on every tank part and soldier, and the bedroom (`toy/bedroom`): a board floor around a red rug with a blue diamond pattern (both painted in code), walls as rows of stacked hardbacks (covers, a full-height spine and an inset page block, colored by vertex, merged into one mesh per wall), pillars as book stacks and crates as lettered wooden blocks. Doors and other props, effects, wrecks and the HUD keep the game's look. The ragdoll and every death work unchanged.
  - **Playtest panel:** a Look row (Game, Classic toy, Modern toy; a press reloads with `?look=` set) and Pages (Playtest plan, Dev map, in a new tab; `app/playtestLinks`).
  - `tools/toy/plastic.ts` (from the look test, branch `spike-toy-look`, now merged with this) moved to `src/render/toy/` so the game can use it; the tool re-exports it.
- **Backlog:** allies and the vehicle builder (`milestones.md`).
- **Checked:** `debugParams.test.ts` (the look's values and warning). Headless Chrome, sandbox and a wave run in both looks, on foot and in a tank: 619 draw calls against 621 in the game's look with the same query; the panel's Look and Pages rows. Lint, typecheck, tests, build.

### Straight tracers in first person (2026-12-26)
Brendan: "in first person as a dude, the heavy tank MG bullets' path seem to go straight out of the gun but then "curve down" to my level before going straight again".
- **Built:** every straight shot is drawn at its kind's flying height (`FLIGHT_HEIGHT`: 0.82 u for tracers, the player tank's coax), which hits and sparks are drawn at too; one from a gun drawn higher or lower eased onto it on a curve within 5 u. The heavy's gun is higher, so on foot you saw its tracers bend down. Now a straight shot runs in a straight line from its drawn muzzle to its flying height at the point its shooter aimed at (`muzzlePose.straightExit`; the view gets that distance from the shooter's command as the shot appears, `RenderBridge`), then flies level; at least 5 u. A soldier's gun was already tipped along that line, so his own shots leave along his barrel. Lobbed shots ease onto their arc as before (T-260).
- **Checked:** `muzzlePose.test.ts` (`straightExit`: straight down to the flying height at the aim point, then level; climbing from below). Headless Chrome on foot in first person facing a heavy placed with the playtest panel (head on, the streaks look the same as before: they come straight at the eye). Lint, typecheck, tests, build.

### C10 again: the compass is your own vehicle (2026-12-26)
Brendan: "can you make it an actual top down representation of the player tank (so it changes to the actual tank based on if im player tank, light, or heavy, or humvee?) … the treads are a little hard to read against the background of the compass".
- **Built:** `render/VehicleTopViews` (`Renderer.vehicleTopView`): your vehicle from above, made once per kind from the model the game draws, as `VehicleProfiles` makes the summary's side views: built off to the side in your colors, every triangle flattened onto the ground, shaded by how much it faces up (`topViewFrame.topShade`), filled lowest first in its material's color (the treads' textured surface a fixed gray), darks lifted toward gray, and the whole outlined in light so dark tracks read on the dark circle. The turret's triangles (under its node) go in a second picture; both are centered on the turret's pivot (`topViewFrame`), so the compass turns the hull under a turret that always points up. `main.ts` gives the compass a new picture when your vehicle's def changes (a chassis, a refit). The compass is drawn larger (88 px) on a slightly lighter circle.
- **Checked:** `topViewFrame.test.ts`. Headless Chrome, chase view: the player tank, light, heavy and Humvee each drawn as itself, turned under the view. Lint, typecheck, tests, build.

### Playtest panel and the C10 compass (2026-12-26)
Brendan: "can you make a playtest panel with invincible mode, and spawn buttons for each kind of vehicle and squad? maybe do a "reset cover" button that rebuilds cover (enemies in the direct area where cover is respawned can just die and fade into the floor)". His picks: spawns at the cursor or a gate, a switch for either; reset puts back the run's cover and clears wrecks; all four extras (kill all, refill armor, hold waves, skip wave). Playtest C10: "the compass is a top-down of the tank with a small triangle with the tip meeting the edge of the circle pointing forward … the turret visible too, always facing up".
- **Built:** `ui/TestPanel` (T or the TEST tab beside DEV; keys and clicks inside it stay out of the game, and T never counts as "press any key"): Invincible, Refill armor; spawn buttons for the light and heavy tanks, the scout car and the four squads (`app/testPanelActions`' `TEST_SPAWNS`), placed **At cursor** (the next click on the ground places it there, in open ground nearest the click, facing you; that click doesn't fire) or **At a gate** (a free gate warns, as in a wave); Kill all enemies; Reset cover; in a wave run, Hold waves and Skip wave. Each press becomes a `SimDebugAction` passed to the next `tick` (as the weapon picker's refits), carried out by `sim/debug/TestBench`, which each session gives its `Simulation` (`SimulationOptions.bench`). Invincible is now live: `Health.floor` can change, and the bench holds every vehicle you drive at 1 while it's on, a respawned tank too; the toggle and the hold are kept across restarts. Spawns go through `placeEnemy` (a squad as its squad) on the bench's own `GateSpawner` (`bringIn` for a gate). Kills take all their health off at once and report a `Hit` from the victim itself (`Simulation.destroyOutright`), so they blow up or fall as any kill does, credited to no one. Reset cover (`Arena.coverProps`): wrecks burn out, barricades come down, missing pillars and crates stand again after the tick's removals (nav grids rebuilt); anything in their spot dies with no wreck, and a spot your vehicle is in is skipped (T-258). Hold stops `WaveSurvivalMode`'s clock (no spawns come due, no countdowns; losing still ends the run); skip destroys the wave's enemies and clears it (then the breather, with its repair), or ends the "cleared" beat or the breather (T-259). The hull compass (C10) is now the tank from above: hull and tracks turn with the hull, a triangle on the rim marks its front, and the turret on top always points up.
- **Checked:** `TestBench.test.ts` (invincible both ways, refill, a spawn on a crate lands beside it facing you, a squad comes whole, a gate warns then brings it out, kill all leaves a wreck and spares you, reset cover's crate back with the tank in its spot gone and no wreck, wrecks cleared, standing pillars untouched, your spot skipped; hold keeps the banner up and brings no one, skip clears wave 1 then ends the beat and the breather), `Health.test.ts` (the floor), `menuMapping.test.ts` (T). Headless Chrome: a light tank placed by clicking (no shot fired), a rifle squad out of the right gate, kill all (explosion, wreck), reset (the wreck sinks), in a wave run skip to wave 2, and the compass with the hull turned under the view. Lint, typecheck, tests (1,984), build.

### Playtest G18: hits from a respawned tank are yours (2026-12-26)
Brendan's playtest G18 (hitmarker): "It works on live enemies but not on dummies".
- **Built:** the hitmarker wasn't about dummies. `RunStats` knew you by your first tank's id, and in the sandbox `PlayerRespawn` (on by default) brings you back in a new tank with a new id, so after your first death none of your shots or hits were yours: no hitmarker, no stats. `RunStats` now keeps a set of your vehicles (`onPlayerVehicle`), and `GameSession` adds each vehicle that spawns with your `PlayerController`. Shots, hits, kills, damage taken and who destroyed you all read that set.
- **Checked:** `RunStats.test.ts` (a respawned tank's hits show a hitmarker, its shots and damage count, hits on it count as damage taken). Lint, typecheck, tests (the ragdoll "fifteen falling at once" timing test failed once under full-suite load and passes alone), build.

### Invincible for playtesting (2026-12-26)
Brendan: "make invincible mode for playtesting so i dont die".
- **Built:** `?invincible=on` (the dev panel's "Invincible", Game group), in every mode. `GameSession` gives your vehicle's def `invincible: true` (`VehicleDef.invincible`), and `Vehicle` makes its `Health` with a floor of 1 (`Health`'s `lowest`): every hit lands, shows and counts, but it stops at 1, so you are never destroyed. Breather repairs still refill it. Running over an invincible soldier no longer removes him (`Simulation.crush` removes only one whose health ran out).
- **Checked:** `Health.test.ts` (down to 1, never destroyed, repairs), `infantry.test.ts` (an invincible soldier run over stays), `debugParams.test.ts`. Lint, typecheck, tests, build.

### Playtest S4: pausing holds everything still (2026-12-25)
Brendan's playtest S4 (Partial): paused, shells stayed put but their smoke trails faded, the railgun's and gauss's trails faded, the flame projector's fuel line lost its glow, smoke and EMP kept wavering, and the treads kept turning.
- **Built:** pausing already stopped the sim; the renderer kept stepping everything drawn by the frame's real time, and Babylon steps particles on its own clock. Now `Renderer.setPaused` (from `main.ts`, while the flow is `paused`) has `render` skip the frame's stepping (views and treads, every effect, wrecks, bodies, the camera) and only draw. `vfx/ParticleHold` holds every particle system at update speed 0 and gives each its own back on resume: Babylon counts a frame of no time as a normal one, so passing 0 s wouldn't hold them. The overlays (damage numbers, health bars) get 0 s too. A dead soldier's fall ran on Babylon's own before-render hook with the engine's frame time; it is now `SoldierFigure.advance(seconds)`, stepped by `FallenSoldiers.update` from the bridge, so a pause holds him mid-fall. The soldier page and the render tests step it the same way. Hit-stop still holds only the sim.
- **Checked:** headless Chrome, paused 0.3 s after a cannon shot: two frames 2.7 s apart differ only in the fps readout (0 pixels below it), against 666 on the old code (the smoke fading, the number drifting up); paused as crates burst among soldiers, the splinters hang in the air and, resumed, land. The soldier page's thrown and keyframed falls. Lint, typecheck, tests, build.

### Wave maps: the room sketcher's rooms (2026-12-24)
Brendan pasted three rooms from the sketcher, then: "all of the rooms from the sketcher, add as selectable maps", "for waves".
- **Built:** `defs/waveMaps` (`WAVE_MAPS`, `WAVE_MAP_NAMES`): nine `ArenaDef`s, the sketcher's six (courtyard, two lanes, staggered walls, big block, pillar forest, three halls) at the layouts it starts with and his three (center block, twin blocks, corridors). Each is the sketcher's 40 × 34 room with its two gates on each wall, the player starting 13 u below the middle. `?map=` (the dev panel's "Wave map", Game group; `generated` or left out for cover generated each run, P65) picks one; `GameSession.waveArena` hands it to the run. The soak harness takes an `arena`.
- **Checked:** `tests/sim/defs/waveMaps.test.ts` (per map: every piece on the floor; 3.5 u between pieces or touching, the sketcher's rule; gates 4.5 u clear and on the walls; the start clear of cover; every spot a gate puts one or two tanks reaches the start on the enemies' nav grid, and no open ground is walled off). `tests/soak/maps.test.ts`: a hunting and a patient wave run on every map (`MAP_SOAK=all`, part of `npm run soak`; `npm test` plays two), all 18 to the end with no rule broken, the patient ones won. Corridors and center block in the game. `tests/app/debugParams.test.ts`. Lint, typecheck, tests, build.
- **Issues:** first checked with `entriesConnected` (rooms mode's check), corridors' lower left gate failed: that check moves each entry 3 u off the wall, and there the point fell on a cell's edge 1 u from the stub wall's end, rounding into a blocked cell (its mirror on the right rounds outward). Where tanks really appear, 2.5 u in, is open, so the test now checks the gate spawner's own spots. The waves were tuned for the 46 × 46 arena, so on these smaller maps they come closer together (T-257).

### Ragdoll R2: every death into the physics (2026-12-24)
Brendan approved the plan, "lively" throws, and run-overs that fling only the man hit ([plan](plans/soldier-models.md) D42–D44).
- **Built:** `render/ragdoll/launch` (pure, tested): from a `Death`, a kick at his hips, a throw for all of him and a tumble about his hips, by cause: shells knock him off his feet; blasts throw him up and away by how near their center he was; run-overs carry him on at the hull's speed and sweep his feet. `Death` gains `blast` (center, radius) and `runBy` (the vehicle's velocity); `GameSession` keeps the last 8 `Explosion`s and `deathOf.blastOf` (tested) matches a splash kill to its blast. `RagdollStart` gains `throw` and `tumble`: each part starts with the throw, the kick by its height and the tumble's motion where it is (ω × r from his hips), turning with it. Every cause now goes limp (`RagdollWorld.causes`, `DEATH_CAUSES`); corpse parts are swept (`LinearCast`). The soldier page throws by every cause (`cause`, `near`, `speed`).
- **Checked:** `tests/render/ragdoll/launch.test.ts` (7), `tests/render/infantry/deathOf.test.ts` (2); `RagdollWorld` tests: thrown by a shell, blast or run-over every way, each comes to rest on the floor and goes still; a blast beside him lifts him off the ground and out past 2 u, one at its edge doesn't; thrown at a wall, nothing goes through it. The soldier page for each cause mid-flight and at rest; the sandbox's dummies shot with the cannon. Lint, typecheck, tests, build.
- **Issues:** thrown with no tumble, men flew upright like statues and toppled only on landing: the tumble fixed it. Tumbling, a hand moves about 8 u/s and went 8 cm into a wall on impact; swept parts brought it to 6 cm, and a longer hand shape made it worse (reverted). It is pushed back out within a frame or two, and at rest stays within 3.5 cm as before (T-255).

### Soldier models M3d: first person's forearms and gloves (2026-12-24)
Brendan approved the plan, the thumb fix included ([plan](plans/soldier-models.md) D41).
- **Built:** `infantry/firstPersonArms` (pure, tested): the model soldier's triangles tied first to his forearms and hands, skinned once on the CPU from the model rig (`placeJoints`: bind and held pose) with the M3c angles (`heldArms`), so they are where third person draws them; `layThumb` then turns the support thumb (`SUPPORT_THUMB`, a box of its vertices in the baked mesh) about its root to point forward, in and down along the gun. `soldierModel.buildFirstPersonArms` makes the mesh (his sheet's uvs, white by vertex); `buildHeldGun` takes it in place of the code body's arms; `InfantryView.seeThrough` builds it the first time you look through his eyes.
- **Checked:** `tests/render/infantry/firstPersonArms.test.ts` (only forearms and hands, whole triangles; for every kit and both sides each hand comes within 2 cm of where the solve puts the fist; the thumb's turn). First person with all four weapons (`?chassis=soldier&view=first`), and with the eye pitched down 30° and 60° (a temporary edit) to see the hands whole: the right hand wraps the grip, the left lies under the handguard. Lint, typecheck, tests, build.
- **Issues:** the support thumb stood straight up beside every gun (T-210): from the eyes it was the only part of the hands in view past the machine gun, rocket tube and flamer. Laid forward along the gun, it is a small bump. The sleeve ends raggedly past the elbow, out of view at first person's fixed pitch (T-254).

### Soldier models M3e: the sergeant's radio (2026-12-24)
Brendan approved the plan and picked "tall whip" ([plan](plans/soldier-models.md) D40).
- **Built:** `soldierBody` `radio()`, the sergeant's pack in both bodies (`pack` for the body built in code; `withKit` for the model, which now marks every kit in `MARKS` with its gear, the sergeant included, while his helmet stays untinted, `modelMark`): a rounded box in his olive, two knobs and a socket on top, a whip antenna from its left corner (`RADIO`: the pack's size, the whip's foot, tip, radii and knob) along his spine, its tip a head above his helmet. The ragdoll carries the radio and the whip as gear (`ragdollParts` `GEAR.sergeant`: a box, and a thin tube like the flamer's hose).
- **Checked:** the soldier page (`/tools/soldier-look.html?kit=sergeant`, back, three-quarter, both sides) and the sandbox's soldier dummies from the slice camera at 1 and 2 × pixel density. The first whip (0.014 u across) broke into dots from the slice camera; at 0.022 u with a knob it reads as a line above his helmet (T-253). Lint, typecheck, tests, build.
- **Issues:** the whip first leaned back from the pack; lying on his back it went 0.18 u through the floor (`RagdollWorld` and `ragdollParts` tests). Stood along his spine, flush with the pack's back, it lies on the floor. A handset on his chest strap was tried and dropped: shifted back with the pack to clear the model's plate carrier (`MODEL_PACK_BACK`), anything on his front would sink into it.

### Ragdolls on by default (2026-12-24)
Brendan: "ragdoll default too". Soldiers shot or burned dead now fall into Jolt without `?ragdoll=on`; `?ragdoll=off` brings back the keyframed deaths ([plan](plans/soldier-models.md) D39).
- **Built:** the option's default (`debugParams`, the dev panel's toggle), the docs and comments that named `?ragdoll=on`. Jolt already loaded at every start for the wrecks (W3b), and `warmUp` now waits for it unless `?ragdoll=off`.
- **Checked:** `tests/app/debugParams.test.ts` (on by default, `off` turns it off), lint, typecheck, format, build. Not measured: a wave run with squads at 60 fps on Brendan's Mac, which the plan asked for first (P81).

### Wrecks W7: a wreck comes apart in pieces of itself, bit by bit (2026-12-24)
[Plan](plans/wreck-physics.md), approved 2026-12-24. Brendan: "when you blow up a wreckage, the debris looks less/unrelated to the wreckage prior"; and, of the concrete, destruction should come apart bit by bit.
- **Built** (render only):
  - **The cut.** `bakeWreck` cuts what is still on a wreck into chunks of whole triangles, each on its own bone (`wreckChunks.cutChunks`): each gun, wheel or track, the turret, and the hull in a grid of cells. Vertices along a crack are copied.
  - **Bit by bit.** Each `BarricadeHit` that takes it past another quarter of its health knocks off the next chunk, nearest the hit (`chunksKnockedOff`, `nextChunk`; `Renderer.wreckStruck` → `WreckView.struck` → `WreckRig.knockOff`). Guns go first, then wheels and tracks, then the turret, then the hull's cells. Each is thrown from where it is, up and away from the hit (`chunkThrow`), as a `ThrownPart` in Jolt.
  - **The wreck's own box.** In Jolt the wreck's box and its pieces share a collision group (`GroupFilterTable`), so a piece breaking off a standing wreck isn't pushed out of it.
  - **Shot apart.** The rest is flung off at once, harder. The view leaves the bridge (`RenderBridge.shatter`); its pieces lie 20 s (`WRECK_LOOK.piecesLie`), then sink. There is no fire or smoke after that.
  - **The stock debris** (`WRECK_CHUNKS`) is now small bits and lumps only: 4 lumps and 26 bits, no plates.
  - **The gallery.** With `?motion=0.5&apart=5`, `tools/wreck-gallery.html` strikes every wreck a quarter of its health at a time.
- **Issues:** `Debris` parked its unused pieces on a box mesh, which the wreck's bits no longer have. They now start as the debris' first shape.
- **Checked:**
  - `tests/render/wreckChunks.test.ts`: hull cells, guns, track and turret; a long hull's four rows; triangles whole on one bone, with the floor left alone; nothing moved; the order they come off; none left; a chunk per quarter; the throw.
  - In the gallery: the guns and then the tracks come off as each wreck is struck, then it falls apart into its own pieces.
  - Tests, lint, typecheck, format, build. No soak: the sim is unchanged.
- **Trade-offs:** T-251 (a chunk a quarter, render only), T-252 (hull cut in a grid, hollow pieces); T-235 reversed (the stock pieces are only the spray).

### Wrecks W6: wrecks you can shove (2026-12-24)
[Plan](plans/wreck-physics.md), approved 2026-12-24 with "lighter" (1.5 × the vehicle's mass, not 3). Brendan: "you can move vehicles around before they die but they become immovable after they die".
- **Built:**
  - **The body.** `PhysicsWorld.addMovableBox` (an interface change, approved): a dynamic Rapier box of `WRECKS.massFactor` × its vehicle's mass, damped to rest (`WRECKS.damping`). Only contacts move it. Soldiers sit below it in Rapier's dominance, so they are stopped by it and can't push it. `Prop.movable`, `Prop.syncFromPhysics`, `PhysicsBridge.pullProps`.
  - **The AI's grids** are rebuilt once a wreck has moved 0.5 u or turned 10° since they were built (`WRECKS.regrid`).
  - **The view.** `WreckView` already followed its prop. `WreckRig` now re-reads what lies on the floor (a thrown track's links; parts thrown off, flying or at rest) against the wreck's pose each time it moves, so they stay put. The corpses' Jolt world re-poses the wreck's box and wakes the dead against it.
  - **Measured.** A medium tank slides a light tank's wreck at about half its speed, a heavy's at about 1 u/s, and a scout barely moves a heavy's; a full-speed ram knocks one about 0.7 u. Seen in the sandbox: driving into a wreck pushes it ahead, and its scorch stays where it died.
- **Issues (from the full soak):**
  - **A soldier pressed into a wreck.** A tank shoving a wreck at 3.4 u/s pressed a rifleman 0.25 u into it. Now a wreck shoved over 1 u/s that presses into a soldier crushes him, credited to the vehicle nearest it (T-249).
  - **A tank waiting outside for good.** The unkillable patient player shoved wrecks into a ring round itself, and a light tank waited at the mouth for good. Now a tank with no way to its goal plans through the wrecks on a third grid without them, and shoves them aside (`WorldQueries.orShove`, T-250). Asked, Brendan said "i think the enemies may occasionally strategically shove wrecks"; enemies shoving a wreck on purpose is parked in pending.
- **Checked:**
  - **Tests** in `tests/sim/arena/wrecks.test.ts`:
    - a steady push at about half speed;
    - the grids following a shoved wreck;
    - heavy wrecks slower, and a scout hardly moving one;
    - a ram's knock, then rest;
    - an untouched wreck staying put;
    - a soldier stopped by one, not pushing it;
    - same pushes, same places;
    - a fast shove crushing a soldier, credited to the tank;
    - a tank with no way round planning through a wreck, but going round when it can;
    - soldiers finding no way through.
  - **Checks:** tests, lint, typecheck, format, build. A rebuild of all three grids costs about 1.5 ms.
  - **Full soak** (`npm run soak`): 182 of 183, only the old seed 21 (wild, patient; open follow-up), as before W6.
- **Trade-offs:** T-247 (contacts only, 1.5 × mass, grids every 0.5 u), T-248 (thrown parts stay where they lie), T-249 (crushed by a shoved wreck), T-250 (tanks plan through wrecks only when they must).

### Concrete reverted and tabled (2026-12-24)
Brendan, after playing it: "when it's damaged, the whole thing is pulverized. i think we should revert the destructible concrete change for now and table it." [Plan](plans/concrete.md) marked tabled, with his note (destruction, concrete's and in general, should come apart bit by bit).
- **Built:** commit `4ecc2fc` (C1 + C2) reverted: no concrete props, defs, views, rubble or sandbox arena; generated arenas and rooms strew cover as before. Kept: the fix its soak found (`59884e3`: the nav and foot grids, corners and sight lines see a wreck or barricade turned as it stands, `BoxDef.heading`), and rooms with every enemy inside (A1), which came after it.
- **Issues:** the short soak after the revert failed two runs that pass before concrete (`6fb0200`), both from the kept grid fix. Seed 4 (wild, patient): the player sat in a corner a turned wreck now seals on the grid (24 cells, about 6 u²), so a light tank hunting it had no path and stood still. Fixed in the pathfinder, the other way round from W1's (T-228): a goal shut in a small pocket the start can't reach is reached as near as the start's region goes, if that is within 8 u (`toPocket`, T-246). The sealed-area test now uses a ring too big to count as a pocket; a new test covers a goal in one. Seed 6 (hunter, patient): a scout jammed between you, a heavy and another scout by a wall, the open two-scouts-in-one-gap follow-up (added there).
- **Checked:** tests, lint, typecheck, format, build. Short soak (`SOAK_SEEDS=10`, rooms 2): 41 of 42, only seed 6.
- **Trade-offs:** T-240 to T-243 reversed; T-246. The playtest row P86 is marked tabled.

### Rooms A1: a room's enemies are all in it when its doors shut (2026-12-23)
[Plan](plans/room-arrivals.md). Brendan: "in rooms mode, rather than staggering enemies from different doors, you go into a room and they all spawn at the same time, like in robokill where the enemies were already in the room when you go in".
- **Built:** `RoomClearDef.arrival` (`'inRoom'`, the default now, or `'gates'` as before). With `'inRoom'`, `RoomClearMode.lock` puts the whole fight down at once (`putDownAll`) at spots from `roomPlaces`: a 1 u grid inside the room, `slots.inset` from its walls, clear of walls, cover, the doors just shut and hulls by each vehicle's half-diagonal and a margin, at least 9 u from you and 3 u from each other, picked with the sim `Rng` from the farther half, each facing you. `GateSpawner.putDown` places each (a squad in ranks, as at a gate) and counts a squad as one enemy. Anything with no room comes in from a gate as before. No gate warnings. Fights are now generated and scored all at once (`allAtOnce`, `generateFight`'s `scoreOf`), so rooms stay as hard as their difficulty.
- **Issues:** the difficulty soak failed at first: five tanks that used to arrive over 16 s cost about 131 armor at once, against their staggered score of 74. Scored all at once they score 137 and cost 136; every fight is within tolerance (`FIGHT_TRIES=12`).
- **Checked:** `tests/sim/modes/roomPlaces.test.ts` (inside the room, away from you and each other; clear of cover by its own size; across the room, facing you; seeded; one with no room left out; clear of a shut door), `RoomClearMode.test.ts` (every enemy in the room as its doors shut, away from you, no gate warnings; with `'gates'`, still never from the side you came in, P66), the rooms soak (12 floors), the difficulty soak. Tests, lint, typecheck, format, build. Not seen in the browser: driving into a room headless isn't scripted.
- **Environment:** `RagdollWorld.test.ts` "fifteen falling at once step well within a frame" fails in full local runs while other things load the machine (it times real steps), and passes alone and in CI.
- **Trade-offs:** T-244 (they pop in as the doors shut), T-245 (smaller lineups, scored all at once).

### Wrecks W5: Humvees roll over only sometimes; a turret swings to its wreck pose (2026-12-23)
[Plan](plans/wrecks.md) W5, from Brendan's play: "it looks a little weird that every time you destroy a humvee it ends up on its side", and "sometimes if you destroy a tank the turret jerks to a new position on the wreckage".
- **Built:** a Humvee has 30 health, so the light cannon's 25 already scores as blown apart (0.83 of its health), and every blown-apart Humvee rolled. Now it rolls with a chance that grows with the hit's `deathScore` (`WRECK_DAMAGE.rollOver`: 15% at the degree's threshold, 70% at a score of 2; the light cannon about one in four, the heavy cannon about two in three); otherwise it stays on its wheels, two of them gone. `bakeWreck` passes the score to `wreckDamage`. The turret: its wreck pose (slewed, jumped askew or off its ring) was baked into the hull's bone, so it appeared there the frame the live tank went. A turret left on (not thrown, not rolled) now has its own bone (`WRECK_BONE.turret`, on the hull's, so it still hops with it); `bakeWreck` works out where the live turret was relative to the baked one (`liveTurret`: the fate's slew, tilt, slide and lift undone), and `WreckRig` eases the bone from there to rest (`turretSettle`: 0.6 s for a dying traverse, 0.3 s when a blast jumped it).
- **Issues:** none. In the gallery with the swing held at its start, every wreck's gun points where the live tank's did; released, it comes round to its wreck pose.
- **Checked:** `wreckDamage.test.ts` (a Humvee rolls only sometimes, more often the harder the hit), `wreckMotion.test.ts` (the swing starts at 0, eases out, ends at 1 and stays). Tests, lint, typecheck, format, build. By eye in `/tools/wreck-gallery.html?motion=0.1`.
- **Trade-offs:** none new. The guns' droop and the hull's settle still snap at death; both are small next to the turret's slew.

### Concrete C1 + C2: destructible concrete barriers and walls (2026-12-23)
[Plan](plans/concrete.md). Brendan, away: "do all the wreckage stuff now ... then concrete", then "i pre-approve your concrete plans and we can refactor later if needed".
- **Built:** two new prop kinds (`ConcreteKind`, `isConcrete`): a Jersey **barrier** (2.4 × 0.6 u, 0.9 u tall, 40 health) and a **wall** of 3 to 5 **blocks** (each 1.5 × 0.7 u, 2 u tall, 60 health, a prop of its own), from `defs/concrete.ts`. `ArenaDef.concrete` lists them and `Arena.spawnProps` adds them with health, not destructible: they wear down as barricades do, through `damageBarricade`, which takes `CONCRETE.hardness` (5) off every hit first and emits nothing if that leaves none. So machine guns, rifles and beam ticks do nothing, the light cannon breaks a barrier in two shots and a block in three. `strewCover` lays them when `CoverDef.concrete` is set (wave arenas and rooms: half the pillar picks, half of those walls), mirrored like the rest; the draw order is unchanged without it. A barrier or wall counts as a pillar toward the arena's 6–8 (`RoomCover.concreteSpots`); `coverBoxes` gives every box for the entry checks. The sandbox plays on `SANDBOX_ARENA`: two barriers beside the start, a wall each side. Render: `ConcreteView` builds each piece as a prism of its profile (`concrete/concreteShape`: the Jersey's sloped faces or a block's chamfered top), split to 0.12 u, weathered gray, one mesh. A hit (`BarricadeHit`, routed by `GameSession`) chips it where it struck (`chip`: a dent as deep and wide as the damage, the broken face lighter, the rim darker, never through the middle); its health reaching 0 throws dust, grit and `CONCRETE_CHUNKS` (42 lumps, slabs and grit, lying for good, a third `Debris` pool) from its footprint (`Renderer.breakConcrete`). Concrete is 'stone' to impacts and skips the barricades' wear sparks. The AI needs nothing: concrete is cover like any prop to the nav grids, sight and cover spots, and a broken block reopens the grid.
- **Issues:** the soak found two sergeants stuck for good (seeds 19 and 28, wave 5) and a rocket soldier walking past (seed 35), none on main: concrete's layouts led there, but the fault was older. The nav and foot grids took every prop as a box square to the world (`buildNavGrids`), so a wreck (W1) or barricade at an angle blocked the wrong cells: a spot inside a wreck lying across the grid looked open, and a sergeant walked into its side forever. `BoxDef.heading` now carries a prop's turn into the grids: `NavGrid`'s distance and sight-line tests work in the box's own frame, it searches the turned box's real extent, and `Corners` finds the turned box's own edges. The three seeds then pass. The prism was first wound counterclockwise from outside, inside out to Babylon (front faces are clockwise, as `softShapes` found): turned round, and a test keeps it so. A z-aligned piece's frame had its signs crossed (a chip on the wrong face). The arena tests counted cover without concrete.
- **Checked:** `tests/sim/arena/concrete.test.ts` (kinds and health; a machine gun does nothing in 3 s; the light cannon's first hit deals 20 and two break a barrier; a wall goes a block at a time; strewn walls are blocks end to end inside the room; none without the def), `generateArena.test.ts` (concrete in most arenas, both kinds; pillars and concrete in 6–8), `tests/render/views/concreteShape.test.ts` (every face wound to Babylon's front, its normal out; no floor face; the Jersey narrower at the top; a chip pushes in and lightens; never through the middle; chip sizes bounded). `NavGrid.test.ts` (a box turned a quarter blocks its own footprint, for cells, room and sight lines). 1,900 tests pass; lint, typecheck, format, build; the soak (183 runs, every weapon included) after the grid fix. By eye in the sandbox headless: the barriers and walls stand, two cannon shots break a barrier into gray chunks and dust, and the shells go on through.
- **Trade-offs:** T-240 (the sandbox's own arena), T-241 (generic chips and rubble), T-242 (hardness), T-243 (concrete in the slice's generated arenas).

### Wrecks W3b: a vehicle's death in motion, in the Jolt world (2026-12-23)
[Plan](plans/wrecks.md) W3b. Brendan, away: "do all the wreckage stuff now".
- **Built:** a wreck's mesh is skinned (`WreckRig`): `bakeWreck` puts each vertex on one bone: bone 0 a thrown track's links on the floor (`WRECK_GROUP.links`), bone 1 the hull and everything on it, and a bone for each part it throws off (a turret, torn-off plates, chunks, wheels). For each part it records a `LoosePart`: its box in its own frame as baked (`partFrame`: turned as it lies, so the box is tight), where it flies from (a turret from its ring, the throw undone; a piece from a spot on the deck, turned by its id) and the throw that brings it down where W3a laid it (`launch`: up at 4.2 or 4.5 u/s ± half, across in the flight's time, spinning from one orientation to the other). At death the hull hops (`hullPose`: blown apart 0.2 u, brewed up 0.07, knocked out not at all; tipped up on its far side from the blast, about its near bottom edge, so that edge never dips into the floor; one small bounce) and each part flies as a `ThrownPart`, a box in the corpses' Jolt world, bouncing off the floor, walls, cover and its own wreck, until it rests (or 8 s), then leaves the world and keeps its pose. Jolt now loads at every start in the background (`Renderer.loadPhysics`, ADR-0009, superseding ADR-0008's loading bullet); soldiers still fall keyframed unless `?ragdoll=on`; a wreck left before it loads lies as baked. In the Jolt world a wreck's box is as high as its slumped deck (0.64 u), not the sim's 1.1, so neither corpses nor parts rest on air. The wreck gallery's `motion=s` kills them all again s seconds after Jolt loads.
- **Issues:** none blocking. The tip direction and the throw's landing and spin were checked in tests before they were seen.
- **Checked:** `tests/render/wreckMotion.test.ts` (no hop knocked out; the hop's height, its bounce and its end; the far side up and the near edge on the floor; at rest the hull exactly as baked; a part's box at an angle is tight and centered; unplacing then placing a vertex is where it was; a throw comes down where it was laid, turned as laid). 1,879 tests pass; lint, typecheck, format, build. By eye in the gallery (`motion=0.5`: 0.15, 0.45, 0.9 and 4 s after, every vehicle and degree), and in the sandbox headless: a tank killed by the light cannon burns with its pieces round it, no errors, with and without `?ragdoll=on`.
- **Trade-offs:** T-237 (boxes; parts leave the world at rest; links still), T-238 (the hull's hop keyframed), T-239 (Jolt at every start).

### Wrecks W4: a wreck shot apart breaks into charred pieces (2026-12-23)
[Plan](plans/wrecks.md) W4. Brendan, leaving for a while: "do all the wreckage stuff now ... then concrete. ask me these test follow ups later".
- **Built:** a wreck's health reaching 0 (`BarricadeHit`, destroyed) now calls `Renderer.wreckShotApart` instead of the barricade's sparks: a small bang (`WRECK_SHOT_APART`: 0.6 of a death's fireball, no smoke column, it has burnt already), a scorch, dust, and `WRECK_CHUNKS`: 48 pieces of charred metal (soot black, burnt gray, rust, scorched paint) thrown from the wreck's own footprint, along its heading (`onFootprint`): 8 bent plates, 4 flat ones, 10 lumps and 26 bits, heavier than a crate's boards (lower, one bounce, slower spin), lying for good. `GameSession` keeps a set of standing wrecks (until now they were filed with the barricades). The crates' `CrateChunks` became `Debris`, driven by a `DebrisDef` (pieces, tones, pool, physics, fade): crates and wrecks are two of them. A piece's `shape` is a box (crate boards, as before), a plate bent across its length or a lump (a squashed dodecahedron), each a unit-box mesh drawn as thin instances, so a kind of debris costs a draw call per shape. The wreck gallery's `apart=s` shoots every wreck apart s seconds after it is ready.
- **Issues:** the first pieces were plain boxes again, which Brendan had called "lots of rectangles" in W3a: now bent plates and lumps. A bent plate scaled like a box lost its fold (the fold is in its thickness): its `thickness` is its whole height, fold and all, its plate a quarter of that. Polyhedra aren't a unit across: every shape is fitted to the unit box (`fitUnitBox`), so it rests on the floor as a box would.
- **Checked:** `tests/render/vfx/footprint.test.ts` (a point on a footprint at any heading; the pool holds all twelve wrecks shot apart at once; heavier and darker than a crate's). 1,871 tests pass; lint, typecheck, format, build. By eye in the gallery (`apart=0.1`), mid-flight and settled; the game loads with it warmed up and nothing left over.
- **Trade-offs:** T-235 (generic pieces), T-236 (nothing left standing).

### Wrecks W3a: a wreck is mangled as hard as it died (2026-12-23)
[Plan](plans/wrecks.md) W3, split in two: W3a the wrecks as their deaths leave them, W3b the motion in Jolt. Brendan on W2: "it just looks like the normal tank, but black. doesn't look mangled at all"; on the first pictures of this, "lots of rectangles in the wreckage. what about the treads coming off".
- **Built:** the sim keeps each tick's killing blows (`reportHit`): the hit's force before it was capped at the health left (`DamageResult.force`), whether its weapon explodes, and where it struck; the wreck carries it (`WreckOf.death`) and so does `WreckLeft`. In the render, `deathDegree` scores it against the plan's table (machine guns knock out, the light cannon brews up, the heavy cannon and rockets blow apart; a Humvee goes apart to the light cannon) and `wreckDamage` turns degree and id into a wreck: knocked out, settled, its turret up to 20° off where it pointed, guns down, four dents, a third with a track slipped; brewed up, the turret jumped askew (1 in 5 off its ring, tipped on the deck), barrels bent, seven deeper dents, half throw a track, four pieces strewn; blown apart, the turret thrown beside the hull upside down or on its side (`turretLanding`: away from the hit, clear of walls and props, else off its ring), both tracks thrown, the deck bulged and scorched black where the turret was, eleven dents, nine pieces; a Humvee blown apart lies on its side or roof with two wheels gone. `bakeWreck` (out of `WreckView`) builds the model, poses it, splits its plates to 0.2 u so they can dent (`subdivide`), dents, buckles and bends it, burns its color in patches of soot, heat-browned steel and surviving paint (`mangle`), lays a thrown track on the floor link by link, a cleat on each, its road wheels, sprocket and idler left bare (`thrownTrack`): killed in place it slumps off right beside its wheels, a loose end hanging past one end; killed on the move (the sim records its speed, `WreckOf.speed`) it lies along where it ran and on behind as far as the tank rolled on (0.6 s at its speed, at most 3 u), curling out (Brendan: "make sure they aren't splayed out a lot unless the tank was driving"), and strews folded plates, chunks and loose wheels (`wreckPieces`), then bakes it all into one mesh as before. Fire by degree (knocked out 7 s at half strength, brewed up 12 s, blown apart 9 s), and the explosion too (`EXPLOSION_SIZES`: knocked out a small burst and no column, blown apart bigger and brighter), now set off on `WreckLeft` for vehicles that leave a wreck. `tools/wreck-gallery.html`: every vehicle as it was and at the three degrees (`id`, `hit`, `speed`, `cam`, `row`, `col`).
- **Issues:** the first bake read as a dirty live tank when knocked out, its dents too shallow to see from the game's camera; turned up (deeper dents, more slew, bent barrels, less paint kept) and torn-off pieces added. Those were plain boxes ("lots of rectangles"): now folded plates, polyhedron chunks and wheels, fewer of them, darker. A thrown track was the track's box turned on its side, a black slab: now the links themselves on the floor and the bare running gear; first laid out 6 u from every tank, now only as far as it was moving. Blown apart, the hull first dropped onto its belly through where its wheels would be: it now rests on its bare road wheels. The test of the killing blow first looked for the wreck after the next shells had shot it apart.
- **Checked:** `tests/render/wreckDamage.test.ts` (scores and degrees against real weapons and vehicles; each degree's fates, counts and rates; a Humvee rolled; the struck face dented; dents and bends; subdivision under the length asked, same area, no doubled points along a shared edge; `without`; a thrown track by its wheels when killed in place, laid out behind (or ahead, reversing) by how far it rolled on, capped, on its own side, stopping at a wall; road wheels; turret landing), `wreckLook` (fire by degree), `wrecks.test.ts` (a shell finishing a tank on 1 health is recorded at full force; a machine gun round small; no hit, no force; speed at death recorded, standing and driving). 1,862 tests pass; lint, typecheck, format, build. By eye in the gallery, headless, from above, at the game's angle and close up. Baking takes 10–30 ms a wreck (4–11k vertices). No soak: the sim change only records a number.
- **Trade-offs:** T-231 (laid out, no motion yet), T-232 (thrown parts are decoration), T-233 (a Humvee on its side, a box in the sim), T-234 (the explosion on `WreckLeft`); T-229 and T-230 updated.
- **For Brendan:** `/tools/wreck-gallery.html` (with `npm run dev`): every vehicle at every degree; ▶ for other ids, `hit=front|rear`, `row=0..3&col=1..3` up close. In play: kill tanks with the machine gun, the light cannon and, with `?arsenal=on`, the heavy cannon or rockets, and compare. P83 in the playtest plan.

### Wrecks W2: a wreck is drawn as the vehicle it was, burnt, burning, then smoking (2026-12-23)
[Plan](plans/wrecks.md) W2.
- **Built:** `WreckView` (`RenderBridge` gives one to every prop with `Prop.wreck`): the vehicle's own `PrimitiveTankModel`, slumped on dead suspension (5 cm lower, leaning up to 2°, the turret up to 7° off where it pointed, guns drooping 4°; each wreck's differences from its vehicle's id, `wreckJitter`), every part's color charred into its vertices (`charred`: mostly soot, a tenth of its own paint; tracks plain dark, lamps out), baked into one mesh and the model disposed. Drawn with the arena, so a tank behind it gets its silhouette. It burns 9 s, the last 1.5 dying down (the tank fire scatter and floor glow, `Renderer.burningTanks`, and an ember glow on its material), then smokes from its engine deck: thick and black to 25 s, thin to 70 s, a wisp a second for as long as it stands (`wreckLook`, `Renderer.drawWrecks`). Shots on it flash it white, as on a tank. Burnt out (`WreckBurntOut`): a last puff of smoke and dust and it sinks 1.5 u into the floor over 2.4 s (`RenderBridge.burnOut` keeps the view after its prop is gone). `warmUpWreck` compiles its shader during loading, not at the first kill.
- **Issues:** the first screenshots showed no fire at all; the captures were taken after it had burnt out (the sandbox starts at load, not at a key). With the fire seen, the ember glow made whole hulls rust red: down from 0.6 of a burning tank's to 0.15. Kept as the model (about 14 meshes), nine wrecks drew 493 calls; baked, 151, and the frame's CPU halved.
- **Checked:** `tests/render/wreckLook.test.ts` (fire, smoke stages, sinking, charred colors, the id's differences); 1,839 tests pass; lint, typecheck, format, build. By eye in headless Chrome, with a local hack that killed the sandbox's dummies (not committed): every kind of wreck burning, smoking, dying down, and one burning out and sinking.
- **Trade-offs:** T-229 (baked into one mesh), T-230 (the existing effects, one timeline); T-227 reversed.
- **For Brendan:** a wave run: watch a kill burn, then smoke, and tanks' silhouettes behind wrecks. `?mode=sandbox&enemies=3` for wrecks that stay; `?mode=sandbox&dummies=on&enemies=0` to see one sink: a dummy comes back 2 s after you kill it, and its wreck burns out first. P82 in the playtest plan.

### Wrecks W1: a destroyed tank or Humvee leaves a wreck, cover that shots wear down (2026-12-23)
[Plan](plans/wrecks.md) W1, decisions D1–D4 (Brendan approved the plan as written; D3, D4 left to Claude).
- **Built:** `Simulation.leaveWrecks`, after the tick's blasts and just before removals: each vehicle destroyed this tick whose def has `leavesWreck` (the four tanks' and the Humvee's defs; not soldiers, sentries or the walker) leaves a `Prop` of the new kind `wreck` on its footprint and heading, crate height (`PROP_HEIGHT.wreck` 1.1), holding half its health (`defs/wrecks` `WRECKS`: light tank 30, player's 50, heavy 60, Humvee 15) and what it was (`Prop.wreck`: id, def, faction, turret heading, for W2's model); `WreckLeft`. Hits wear it down through the barricade's path (direct hits, beam ticks, blast splash; `BarricadeHit`), so being a prop it is cover to the nav grids, cover spots, sight, shots and lobs with no code of its own. At most 12: the next takes the oldest away (`arena/burnOutWreck`, `WreckBurntOut`). `GateSpawner` treats a wreck in a gate's spawn spots as a barricade, and one there 10 s burns out. The sandbox's respawns (`DummyRange`, `PlayerRespawn`) burn out a wreck on their spot when due (`clearWrecksAt`) and come back the tick after. `?wrecks=off` (dev panel, Game). Drawn as a charred box until W2; one shot apart gets the barricade's sparks and smoke.
- **Tests:** `tests/sim/arena/wrecks.test.ts` (footprint, heading, health per kind, none from soldiers, sentries or with wrecks off, 15 machine gun rounds to shoot one apart, a tank stopped by it, nav cells closed, sight blocked, the 13th takes the oldest, same seed same wrecks), a gate wreck burning out (`WaveSurvivalMode`), a dummy's wreck making way (`DummyRange`), the next shell stopping on the wreck (`damage`; the old "shots pass where it was" test now runs with wrecks off). Pathfinder and nav grid: a pocket's way out, a big region shut off still unreachable, regions. Full soak (`npm run soak`) with wrecks on: 182 of 183, only the old seed 21, as before W1.
- **Issues:** the first soak with wrecks had four scouts stuck. Three were new: a wreck left beside a scout among crates shut it in on the nav grid (its clearance is wider than the Humvee), so it had no path and sat still for good. Fixed in the pathfinder: a start in a small pocket that can't reach the goal sets off from the nearest open cell that can, within 4 u (`NavGrid.regionOf`, T-228); the diagonal-squeeze test now uses a grid big enough not to count as a pocket. The fourth is the old seed 21 (follow-up above), which fails with wrecks off too.
- **Trade-offs:** T-224 (one box, crate height; turrets decoration; 12), T-225 (worn like a barricade; piercing shots stop), T-226 (gate burn-out, respawns), T-227 (the box look until W2), T-228 (out of a pocket).
- **For Brendan:** a wave run: shoot from behind wrecks, and watch enemies use them. `?mode=sandbox&dummies=on&enemies=0`: kill a dummy, shoot its wreck apart (damage numbers show its health). `?wrecks=off` to compare. P82 in the playtest plan.

### Ragdoll R1b: Jolt Physics replaces Rapier 3D; shot men go limp at the hit, burning ones after their run (2026-12-23)
[Plan](plans/soldier-models.md) R1b, decisions D34–D38; [ADR-0008](adr/0008-jolt-for-corpses.md).
- **Built:** after R1, Brendan: "limbs flail and bend wrong". Two spikes: `?ragdoll=pure` (Rapier 3D, limp at the hit, no hand-made fall) and `?ragdoll=jolt` (the same in Jolt Physics, `jolt-physics` 1.1.2). He picked Jolt, then asked for burning deaths in it with the run kept. Merged as one change: `RagdollWorld` and `Ragdoll` are now Jolt's (static floor, walls and cover; eleven bodies a man joined by swing-twist constraints at the waist, neck, hips and shoulders and hinges at the knees and elbows, limits counted from the pose he goes limp in, friction instead of motors). A shot man goes limp at the hit, pushed 1.4 u/s along it at his hips. Each burning fall says when he goes limp (`Fall.limpAt`); until then his keyframed run or flailing plays, and each part starts with its speed. Jolt's own sleep, capped at 8 s; at most 12 moving. `?ragdoll=on` (dev panel, Feel), still off by default. Rapier 3D, the `pure` mode, the hold-then-let-go code (`holdFor`, motors) and their tests are gone; `@dimforge/rapier3d-compat` uninstalled. The soldier-look page gained `cause=burned`, and `at=` now holds the falls as well as the physics.
- **Also:** the burning man's arms (Brendan: the flailing while running "looks odd"): they were straight, swung between overhead and straight out. Now elbows bend, one hand at his face and the other beating beside his head, swapping each step (`fallPoses.burningArms`).
- **Issues:** Jolt's bindings hand back shared temporaries: every part read the same body id (bodies vanished) until each was copied, and in the spike every arena body had shared one id (Brendan hit it on the spike: a rocket broke a crate and the game froze; the second prop removed corrupts Jolt's memory, and the error in the render loop stopped the frames. Fixed in the merge, with a test that breaks five crates in turn). Objects made with `new` live on Jolt's heap until `jolt.destroy`: corpses, shapes' settings, joint names and body ids are freed now, and three scratch vectors carry every value handed to it. Jolt counts hinge angles from where the joint is made, so the knee and elbow limits are set from how bent he already is. Meshes of three kits rested 2–3 cm into the floor: Jolt lets bodies sink up to 2 cm before pushing them out (its penetration slop), now 0.4 cm. The pure Rapier ragdoll first snapped heads back: the kick rose with height to his chest; it now stops rising at his hips.
- **Trade-offs:** T-219 (Jolt, render only), T-220 (limp at the hit), T-221 (joints counted from where he goes limp; Jolt's memory rules), T-222 (Jolt's sleep, the cap, the slop), T-223 (shot and burned deaths only). T-214 to T-218 reversed.
- **For Brendan:** `?ragdoll=on&mode=sandbox&dummies=soldiers&enemies=0` (shoot them in the open, by the pillar, by the wall), `?ragdoll=on&mode=sandbox&infantry=2&enemies=0&squad=flamers` (burning deaths; or the arsenal flamer, `&arsenal=on`), a wave run with `?ragdoll=on` (frame rate with squads down). Up close: `/tools/soldier-look.html?pose=fall&count=6&ragdoll=on` (`&cause=burned`, `&cover=crate`, `&at=1.2` to stop there). P81 in the playtest plan.

### Ragdoll R1: soldiers shot dead fall into physics, behind `?ragdoll=on` (2026-12-22)
[Plan](plans/soldier-models.md) R1, decisions D29–D33 (made in the spike, for Brendan to confirm).
- **Built:** `@dimforge/rapier3d-compat` 0.21 (approved 2026-12-17) in the render layer only (ESLint keeps it out of the sim), its own chunk, fetched in `Renderer.warmUp` only with `?ragdoll=on` (dev panel, Feel). New folder `render/ragdoll/`: `RagdollWorld` (one per game: the floor, walls and cover standing now as fixed shapes, kept in step with the sim's props each frame; fixed 60 Hz steps drawn between; at most 12 corpses moving; cover taken away wakes whoever lay against it), `Ragdoll` (one corpse: eleven bodies placed by the hand-made fall until about 0.25 s before its end, `holdFor`, then let go with the speed and spin the fall gave each, plus the hit's jerk; joints made then, motors pulled toward the rest of the fall and going slack over 0.35 s; asleep once still) and `ragdollParts` (pure, tested: each part's shapes, mass and joint by kit, his gear included; the elbows hinge as the model bends, M3c). `fallFrames` gives `SoldierFigure`'s fall moment by moment; `SoldierFigure.limp` draws him as his corpse lies and, at rest, sets his mesh onto the floor. Only shot deaths, on the model soldier: every other cause, and the body built in code, fall as before. `soldier-look.html` takes `ragdoll=on`, `count` (a row of them), `cover=crate|pillar` (a block behind them), `seed`, `push` (the way he is hit, rad) and `at` (seconds to run ahead, then freeze).
- **Issues:** the plan's motors holding the pose for 0.2–0.5 s left heaps: they couldn't swing his chest and arms (33–130° off per part), and most falls pause partway, so let go that early he crumpled where he knelt (D29). Headless Chrome's virtual time never let Rapier's WASM finish compiling, so screenshots now go through the DevTools protocol in real time. Forcing Rapier's sleep on corpses dropped another corpse's contacts with the floor, and that one fell through it (0.21): corpses at rest leave the physics instead (T-217). A woken corpse was put back to sleep at once by the 8 s cap, which now counts from his last wake. Rapier gives parts lying still a velocity, and a part at rest shivers half a degree a step, so stillness is judged by where each part went over at least 0.2 s; one fall twitched on to the 8 s cap until then (now 2.7–5.3 s). Motors pulled past a joint's stop pressed limbs along the floor: targets are kept within the limits. The body built in code sank 5 cm into the floor (its arms reach forward and its pack stands off his back, T-218); the model's packs and fuel bottles stuck 12–16 cm into the floor until they had shapes of their own. No shot fall ends up against cover by itself, so the wake test puts the corpses there. 15 falling at once first cost 1.7–2.3 ms a frame; with joints made only at the hand-over and the fall's root worked out only while it leads him, the worst moment is about 1 ms (0.6–0.9 ms in Rapier's step).
- **Trade-offs:** T-214 (corpses in a render-only world, touching the arena only), T-215 (the hand-made fall leads until just before its end), T-216 (joint limits widened to the poses he is in), T-217 (our own sleep), T-218 (shot deaths of the model soldier only). T-188 updated.
- **For Brendan:** the dummy range with `?mode=sandbox&dummies=soldiers&enemies=0&ragdoll=on`: shoot soldiers in the open, beside the pillar and in front of the wall, from each side; in a wave run with `?ragdoll=on`, kill one beside a crate and then break the crate with the cannon. Up close: `/tools/soldier-look.html?ragdoll=on&count=6` (six falls, each its own way; `&cover=crate`, `&push=3.14`, `&at=8` to see them at rest). P80 in the playtest plan.

### Soldier models M3c: elbows and wrists, his hands on every gun (2026-12-22)
[Plan](plans/soldier-models.md) M3c, decisions D25–D28.
- **Built:** one mesh for every kit, the rifle bake; his arms bend at run time. `fit_soldier.py` bakes each elbow as a hinge and spreads each arm's twist over eight twist bones on the upper arm and eight on the forearm (T-212), and writes each arm's joints, palm and hinge axis into the file (`arms`); `exportSoldier.mjs` folds the twist bones into the game's joints, now 18 (`forearm-*` and `hand-*`), and adds each fist's middle. `modelRig` puts the game's joints at his own shoulders, elbows and wrists. `armReach` (pure, tested) solves one arm: a two-bone reach with the elbow out toward a hint and only hinging, the hand turned about the forearm to the palm asked, and the wrist bent up to 35° (`WRIST_BEND`) to lay his knuckles along what he holds (`wraps`); Newton rounds on the wrist close the fist on its mark. `heldArms` says where each hand goes: the right fist on each rifle's pistol grip; the left palm up under each handguard at a point per gun (`gunModels` `support`), its knuckles along the barrel, so his fingers curl up its far side; the pistol in both hands, both sets of knuckles along its raked grip; the rocket man's right fist round the tube's grip and his left palm under the tube; the flamer's left hand under its tube. `SoldierFigure` turns his arms once, when he is made. `soldier_rocket.json` and `soldier_pistol.json` are gone (1 MB less to load). `HOLDS.sergeant.reach` 0.34 → 0.33, so his arms reach the pistol. The close-up page takes `a` and `b` (the camera's heading and height).
- **Issues:** the elbows pinched like the twist between two segments of a balloon animal (Brendan): the bake turned the whole palm turn on the forearm bone, up to half a turn across the elbow, and linear blend skinning collapses a twisted joint; hinged elbows and twist bones fixed it, and the upper arm's odd shape with it. The wrists first landed 3 mm off: his T-pose arm isn't quite straight, so the hinge is squared against it. Simple rounds toward the fist converged slowly and oscillated: Newton's rounds instead, with the wrist kept a millimeter inside his reach. The left hand looked open and flat under the handguard: the fingers were curled as baked, but with the wrist straight his knuckles crossed the handguard at 48° and the fingers closed on the air beside it, so the wrist now bends. The pistol's hands stood against the gun with the fingers up; both now wrap the grip. The support arm is nearly straight on the AK (165°): see the follow-up (T-213).
- **Trade-offs:** T-212 (twist bones), T-213 (arms bent once per soldier, support points by eye). T-203, T-206 and T-209 reversed; T-210 and T-211 updated.
- **For Brendan:** `/tools/soldier-look.html?kit=rifle&r=0.25&x=0.41&y=0.6&z=0.31&a=0.8&b=1.3` (his left hand on the AK; `kit=machine-gun|sergeant|rocket|flamer`, `side=player`, and `a`/`b` turn the camera round his hands), the dummy range (`?mode=sandbox&dummies=soldiers&enemies=0`), a wave run, `?chassis=soldier` in the chase view (V). P79 in the playtest plan.

### P11b answers, and what Brendan wants to discuss next (2026-12-22)
Docs only. P11b: tank wrecks are cover (sim props), and how tanks die is built with them in the render-only Rapier 3D world ([`plans/soldiers.md`](plans/soldiers.md)). Brendan's next topics, soldier balance first, are in [`pending.md`](pending.md). Soldier models M3 is being planned.

### Soldier models M4: the soldiers' guns from the weapon pack (2026-12-21)
[Plan](plans/soldier-models.md) M4, decisions D20–D24.
- **Built:** soldiers carry guns from r2detta's low-poly weapon pack (CC BY, `art/LICENSES.md`): insurgents the AK47, M60 and a Glock 17 (sergeant), the player's side the M16A4, M249 and FN2000; the rocket tube and flamer stay built in code. `tools/models/extract_guns.py` paints them (a finish per part, the pack's shade kept as a tone), dissolves flat faces (384–1,456 triangles) and writes `public/models/guns.json` (535 KB, 104 KB gzipped). `gunModels` fits each to his hands: true size, grip in his right fist, barrel stretched or shortened to the sim's muzzle (`placeGun`); on the body, in first person and dropped when he dies. The sergeant's pistol has its own body (`soldier_pistol.json`, `GRIP=pistol`), held out in both hands just under his shoulders and drawn there (`gunLiftOf`, shots too). His hands are rigged afresh (five fingers of three bones, weighted by script) and wrap the grip; the rifle body stands bladed so the left hand reaches the handguard. `soldier-look.html` takes `z` to aim the camera at his hands.
- **Issues:** the guns first read flat: near-black finishes show no light, so the pack's shades are kept as tones. Sized so the stock reached his shoulder, the guns came out 1.5× too big and the left hand could not reach the handguard (Brendan): true size plus a bladed stance fixed it. "Curled" fingers stayed straight, pointing elsewhere (Brendan): the download's "Index1" bone is the palm and "Index2–3" carry all four fingers, so the curl bent the hand at the wrist; the hand is now rigged by script, and the first curl, a fist, went through the grips (Brendan) until it became a wrap. The pistol held at belly height looked wrong (Brendan): a pistol's height is now its own. The guns were drawn inside out at first (Blender winds the other way; a test now checks Babylon's normals agree), which also made them look flat. Blender crashed on vertices held across edit mode: kept by index. Decimating to 1,200 tore the M16's handguard (T-208).
- **Trade-offs:** T-208 (triangle budget), T-209 (a baked body per grip, bladed), T-210 (fingers rigged by script), T-211 (holds moved to the guns; the pistol drawn above its hold).
- **For Brendan:** `/tools/soldier-look.html?kit=rifle&r=0.5&y=0.58&x=0.35&z=0.2&cam=three` (and `side=player`, `kit=machine-gun|sergeant`), the dummy range (`?mode=sandbox&dummies=soldiers&enemies=0`), `?chassis=soldier` in first person (V), a wave run. P78 in the playtest plan.

### Soldier models M3b: every soldier wears the model (2026-12-21)
[Plan](plans/soldier-models.md) M3b, decisions D17–D19.
- **Built:** the model soldier is now the default for every soldier, both sides and every kit (`?body=shapes` for the body built in code). The rocket man has his own mesh, `soldier_rocket.json`, with his hands up under the tube (`fit_soldier.py`'s `GRIP=rocket`, 0 cm off at the wrists; `exportSoldier.mjs` takes a model name and `-` for no sheet); `soldierModel` loads both (`SoldierModels`, `modelFor`). The machine gunner, rocket man and flamer have their helmet tinted in the kit's color over the camo (vertex color, `HELMET_TINT`) and wear the code body's pack or fuel bottles, set 3 cm back to clear the plate carrier (`soldierBody.withKit`); riflemen and the sergeant are unmarked. `Renderer.warmUp` loads both texture sheets. The close-up page has a kit switch.
- **Issues:** the helmet band Brendan picked showed only as a sliver at the helmet's rim. The cause was older: every part built in code (`softShapes`: bodies, limbs, packs) wound its faces the wrong way, so Babylon culled each part's outside and drew its far inner wall, lit by inward normals. A lone convex part looks right that way, so nobody saw it; a part round another (the band round the helmet) shows what's inside. Fixed in `softShapes.finish` (each triangle turned round), with a test. With that the band showed, but not from the game's camera, where the helmet's crown and lip hide it: the helmet is tinted instead (T-207). The player's soldier on foot was invisible in headless screenshots but for his shadow: a mesh is drawn only once its texture is ready, and the player's sheet only started loading when he appeared (the insurgents' was loaded by the warm-up soldier). Loading both sheets in `warmUp` fixed it; in a real browser it would have been a short pop-in.
- **Trade-offs:** T-206 (the rocket grip as a second mesh), T-207 (kit marks: tinted helmet and the code body's packs). T-203 updated (every kit wears him).
- **For Brendan:** `?mode=sandbox&dummies=soldiers&enemies=0` (every kit side by side), `/tools/soldier-look.html` with each kit, a wave run with squads, and `?chassis=soldier` on foot. P77 in the playtest plan.

### Soldier models M3a: insurgents in tan, the player in green (2026-12-21)
- **Built:** the model soldier has a texture sheet per side on one mesh (`soldierTexture(scene, faction)`): insurgent riflemen wear the Ukrainian's tan digital camo with dark gray gear, the player's soldier on foot keeps the Russian's green with the dark olive carrier; the insurgents' carrier is coyote, its own color (D15, D16). New step `tools/models/tan_camo.py`: `CAMO=pattern` copies the Ukrainian's jacket pixels (the same jacket mesh), lays his trousers' pattern over the Russian's trousers and helmet cover as a mirrored swatch scaled to the same size on the body, and paints the olive gear `GEAR_COLOR`; `CAMO=none` runs the green through the same Blender round trip so both sheets fit one `soldier.json`. `exportSoldier.mjs` takes the sheet's name (`soldier_insurgent.jpg`). The close-up page's side switch shows each.
- **Issues:** projecting the Ukrainian's trousers and helmet onto the Russian's (a bake) smeared his helmet band and night-vision mount over the cover and missed half the trousers: the two are other shapes, so the pattern is laid on instead. Telling camo from gear by how busy the texture is lost the webbing straps (their stitching is busy) or the camo's big blots; by hue it works (the Russian's camo mixes greens, teal and brown, his gear is all one olive), weighted by chroma so the black goggles don't count. The green and tan exports differed by 5 vertices (one more Blender round trip): `CAMO=none` gives the green the same one.
- **Trade-offs:** T-205 (a second sheet; the swatch repeats; camo and gear told apart by script). T-204's side half is cleared.
- **For Brendan:** `?mode=sandbox&dummies=soldiers&enemies=0&body=model` (insurgents), `/tools/soldier-look.html` with side insurgent or player, and `?chassis=soldier&body=model` with a squad (`&infantry=1`) for both at once. Still only riflemen wear the model.

### Soldier models M2: the model soldier in the game (2026-12-21)
[Plan](plans/soldier-models.md) M2, decisions D11–D14 (D8 and D9 reversed).
- **Built:** riflemen can be drawn as doctortex's Russian soldier: `?body=model`, or `both` for every other soldier, beside the body built in code (dev panel, Feel). He is one mesh of 7.7k triangles on the same 14 joints (`soldierModel`: the file checked as it loads, his body, the gun built in code merged in pointing at the sheet's white corner), textured from one sheet, so `SoldierFigure` walks, kneels, falls and lays him out unchanged; 4 joints a vertex, heaviest first. The pipeline in `tools/models/`: `add_carrier.py` paints the Ukrainian's plate carrier onto his jacket in dark olive; `fit_soldier.py` gives every part a role, puts his textures on one sheet, curls his fingers, poses his arms onto the rifle (no stretch), bakes it and scales him so his hips are at 0.46 u and his soles on the floor; `exportSoldier.mjs` folds his 50 bones into our 14 and writes `public/models/soldier.json` and `.jpg` (820 KB together). A close-up page, `/tools/soldier-look.html`, shows the game's figure both ways, standing, walking, running, kneeling or falling, from any side.
- **Issues:** a white "eyeshadow" was eyelids deleted by `trim_hidden_skin.py`, which counted the eyelash cards as clothing; only clothing counts now. The goggles are two pieces, frame and lens: lowering only the frame left the lens on the helmet (since reversed, D12). The model drew inside out: glTF is right-handed and Babylon left-handed, so the mirror in x already keeps front faces in front and the extra flip showed his insides. The exporter wrote uvs with a third number (a shared scratch array); the file check caught it. Blender's glTF exporter drops custom attributes not named with an underscore.
- **For Brendan:** look at him with `?mode=sandbox&dummies=soldiers&enemies=0&body=both`, and up close at `/tools/soldier-look.html`. Insurgent riflemen wear green camo for now (T-204); his knees and ankles bend a little off his own joints (T-202); his arms don't bend (T-203). Other kits keep the body built in code until M3.
- **Checked:** new tests (`soldierModel`: the file within budget, on the floor, weights heaviest first adding to 1, roles known, stale or short files refused; the model rifleman textured in one mesh, other kits built in code, walking and kneeling above the floor, every death ending on it); lint, typecheck, format, build; headless Chrome on the dummy range and the close-up page (no console errors).


### Soldier models M1: a model picked and measured (2026-12-21)
[Plan](plans/soldier-models.md) M1, decisions D6–D10.
- **Built:** nothing in the game yet. Brendan downloaded two CC BY soldiers by doctortex (Sketchfab), rigged with a Mixamo skeleton and in separate parts; the downloads sit read-only in `art/source/` (gitignored), credits in `art/LICENSES.md`. Scripts in `tools/models/` make copies: fix the materials, trim the skin hidden under the clothes, lower the arms into the rest pose, reduce to 8k or 4k (gltf-transform, meshoptimizer), shrink textures, join parts by material; and render previews from the game camera, close up and as clay. A dev-only test page (`/tools/soldier-perf.html`) walks up to 200 of a candidate under the game's camera, lights, shadows and bloom, with frame times. `@babylonjs/loaders` (runtime) and `@gltf-transform/*` (dev) added, as approved 2026-12-18.
- **Picked:** the Russian soldier at 8k (T-201), repainted in flat colors with goggles over the eyes (D8, D9).
- **Issues:** Blender's Decimate tore the camo at texture seams; meshoptimizer keeps them. Both models marked every material see-through and double-sided, so the uniforms drew like glass (the back of the clothes through the front) and faces vanished; `fixMaterials.mjs` makes them opaque. A script bug skipped the first model in comparisons and made it look like the originals were torn too. Blender crashes in the sandbox; headless Chrome draws no shadows (environment issues).
- **For Brendan:** M2 is next: the soldier as one mesh in flat colors on the dummy range beside today's.
- **Checked:** lint, typecheck, format; the test page in headless Chrome (a look only) and on Brendan's Mac (60 fps with 20, 80 and 200 soldiers).

### Soldier models and ragdolls planned (2026-12-18)
[Plan](plans/soldier-models.md), approved by Brendan: models first (a free rigged CC0/CC-BY soldier, mapped to our skeleton, animation still ours), guns rebuilt in code, then Rapier 3D ragdolls. Dependencies approved: `@babylonjs/loaders`, `@gltf-transform/cli` (dev). Blender is on his machine for scripted fixes; he downloads the assets Claude proposes.

### P11a: bodies, casings and crate debris stay on the field (2026-12-18)
[Plan](plans/soldiers.md) P11, Brendan's request while away ("bodies and remains that stay on the field ... shell casings and debris from destroying things"); decisions made for him, listed there.
- **Built:** the dead lie for the rest of the run; past 40 on the field the one down longest fades (`FallenSoldiers`, `BODIES`). Casings, crate pieces and scorch marks never fade on their own; their pools grew (casings 600 / 60 / 160, pieces 1200, scorches 32), and past those the oldest are reused (T-200). Ones lying still are skipped each frame and buffers upload only when something moved. A new run clears every body (`RenderBridge.clear`).
- **Issues:** the crate pieces' lie time was a random range, and an infinite range gave NaN (∞ − ∞): now one number. Old figure tests expected bodies to clear themselves after a few seconds; they now tell the body to go first.
- **For Brendan:** tank wrecks need two answers first (plan, P11b): is a wreck cover, and should tank deaths use the corpses' 3D physics now or later.
- **Checked:** render tests (new: a body stays solid until told to go, then fades; 40 lie there and the 41st sends the oldest off; a new run takes every body at once; casings and pieces never fade); lint, typecheck, format, build. In the game: crate debris and casings still lying 12 s on (they used to fade by 7 s). A kill on camera didn't work out headless (5 fps), so bodies are checked by the tests only.

### P3: the sergeant (2026-12-18)
[Plan](plans/infantry-sergeant.md), approved by Brendan 2026-12-17; built ahead of P2d at his request.
- **Built:** every squad has a sergeant: he leads the rifles and takes a rifleman's place in the others. Health 9 (a rifleman's 6), a submachine gun (14 rounds a second, wide, 18 u at most) and a peaked cap with a red band instead of a helmet. Hand grenades on the utility trigger (`pocket`, every soldier has the hardpoint): after a 1 s windup with the warning sign, lobbed 4–9 u over cover, 10 splash over 1.6 u, one every 8 s. He throws at a tank in sight that has stayed within 1 u for 2 s, or, with it out of sight, at where any of his squad saw it in the last 4 s, if the throw gets there (`SimQueries.lobLanding`: the lob's own rules) and no man of his side is within 2.4 u of where it lands (`ai/Grenadier`, a `throw` state on `InfantryController`). It lands where you are when he lets go: move and it misses (T-198). Your soldier throws with G or E (no warning, 24 splash, every 4 s; tap or cook), and key 5 picks the submachine gun. The summary ranks him after the rifleman; the soldier dummy range has him in every row.
- **Issues:** in the first sim test he never threw over the crate at the hidden tank: seeing it on the way, he was dashing for cover (no throws while dashing), then leaned out at his corner, saw it parked and threw from there, onto it. That's the better behavior; the hidden case is tested directly on `Grenadier`. With sergeants, squads cost more than their scores (`FIGHT_TRIES=30`: rifles 46 against 37, rockets and flamers 31 against 22, machine guns 69 against 66), so their damage per second was refit again (T-197); every on-foot fight is now within 1 of its score.
- **For Brendan:** squads are harder again, rocket and flame squads most (about 1.4 times). No throwing animation yet (T-199).
- **Checked:** tests (new: the grenade lands at most 9 u off after a 1 s warning; it drops a soldier where it lands and dents a tank; your soldier throws at once; one sergeant per squad; he throws at a parked tank in range, never at a moving one, one at a time, not with a squadmate by you, and onto a tank behind a crate; `Grenadier`: parked 2 s, range 4–9 u, out of sight within 4 s of a sighting, not where cover would stop it, not by a friend or before reloading); the dummy range and summary order; lint, typecheck, format, build. Squad soak (`INFANTRY_SEEDS=40`): 160 of 160, no `ran-past`; rooms 20 of 20. In the game: the cap and the submachine gun on a dummy.

### P2c: bounding, one team moves while the other fires (2026-12-18)
[Plan](plans/soldiers.md) P2c, approved by Brendan.
- **Built:** teams take turns to move (`Squad.mayMove`, T-196). A man leaves his place (in the open, at a corner or peeking) only while someone of the other team is shooting and nobody of it is on the move, or when it is all dead; if both want to go, the team that went last waits. Ducking back behind a corner still needs only someone shooting; hit, under your gun, or his corner lost or burning, he goes at once. Riflemen and machine gunners fire on the run when they see you (rocket soldiers stop for it), and anyone on foot moving faster than 1.2 u/s spreads his shots 2.5 times as wide (`InfantryDef.movingSpread`): your soldier too, one rule for everyone as recommended.
- **Issues:** a man out at his corner who saw nothing from it moved on without cover (now he ducks back and waits). The fight-score soak's quick check failed: squads now cost about twice their old scores (rifles 37 against 19, gunners 66 against 25, rockets and flamers 23 against 13; tanks unchanged), so their damage per second was refit now (T-197) rather than in P2d. A new slice-soak failure (seed 4) was the scout fix of 2026-12-17: with no way round, already on its circle, the "nearest spot straight in" was where it stood; it arrived at once, chose it again, and parked. Spots within its arrival radius plus 1 u are skipped now.
- **For Brendan:** squads hit about twice as hard as before P2a; the waves are hand-made, so wave fights with squads are harder. Easy to tone down (their guns, or `movingSpread`) if it feels too much.
- **Checked:** 1,644 tests pass (new: the turn rule six ways; a rifle squad among crates for 30 s: every man who leaves his place does so with someone of the other team shooting, and several do; a running rifleman's shots spread 2.5 times a standing one's, measured over a run; your soldier has the same penalty; a scout already on its circle with no way round drives on round it); lint, typecheck, format, build. Squad soak (`INFANTRY_SEEDS=40`): `ran-past` in 2 runs of 160 (both rocket soldiers), down from 5; rooms 20 of 20; slice soak (`npm run soak`) 182 of 183, only the old seed 21. Fight-score soak (`FIGHT_TRIES=30`): every on-foot fight within 1 of its score.

### Soldier dummies, for watching deaths (2026-12-18)
Brendan's request while testing: a place where every soldier stands as a dummy, killed with any weapon and back 2 s later, to keep trying death animations.
- **Built:** `?dummies=soldiers` (the dev panel's "Dummies" is now a choice: off, on for the armor dummies, soldiers). Rifleman, machine gunner, rocket soldier and flamer stand in three rows, since what is behind a man changes how he falls: in the open, beside the side pillars (a wall to his side) and in front of the long top walls (a wall behind him), all facing your start. The existing `DummyRange` brings each back at his spot 2 s after he dies. They stand idle (no AI), so they never dodge; a tank charging one can still make him dive, which is the sim's, not his brain's.
- **Use:** `?mode=sandbox&dummies=soldiers&enemies=0&arsenal=on`, L for the weapon picker. Bodies lie 4 s and fade (`deaths.AFTER`), as in play.
- **Checked:** tests (new: every kind in every row, facing your start; every spot at least 0.4 u clear of walls and cover; one shot dead by your cannon stands again at his spot 2 s later); the option list still parses every value; in the game: a machine gunner thrown back by a shell, standing again at his spot afterwards.

### P2b: squads arrive spread out, and never walk the open in your sights (2026-12-18)
[Plan](plans/soldiers.md) P2b, approved by Brendan.
- **Built:** a squad comes out of its gate in ranks 1.6 u apart (3 wide, then 2 in the gaps), forward from the slot into the arena, each place clear of walls, cover and tank hulls (`modes/openGround`, T-195) and in the squad's own lane at the gate, so the light tank beside it doesn't come out on top of anyone. A man who sees you in his range never walks across open ground to shoot (T-194): he runs flat out for cover within a dash, or takes a place a step (2.5 u) away by his team, or fights where he stands. Changing places because your gun is on him, he never picks a place still under it.
- **Issues:** in the open a whole squad walked 6 u sideways to ground chosen the tick before it saw you, without a shot (the plan's "first move a bound" wasn't enough; D5 became a rule for anyone in your sights). The slower men walked to cover 20% slower and missed 3 s: running for cover, everyone goes flat out. Steps aside from wherever he stood drifted a team 19 u wide under your gun: the step stays within a leash of the team's ground. The rocket team's leader, his flankers beside him, found no step and "moved" to where he stood, again and again, his 1 s windup cancelled at 1 s each time: now he looks further. Two machine gunners swapping sides kept blocking each other (lanes are now checked against where mates stand too). A man by a parked tank, headed almost straight at it, shuffled side to side for 10 s: `roundHulls` now slides him toward his goal's side when little of his way is left.
- **Not yet:** a rocket man you keep your gun on still never fires: his nerve (1 s) is no longer than his windup (1 s). That's the existing rule, but worth your eye in play. A squad you watch barely moves (T-194) until P2c's bounding.
- **Checked:** 1,631 tests pass (new: arrivals, alone, beside a light tank and two squads side by side: no two men within 1.2 u, none under a hull or by a wall; riflemen, machine gunners and rockets arriving in sight of your tank, in the open and among crates: each fires or is in cover within 3 s; a rifleman seeing you in his range shoots from a step away at most; two older tests now start out of range); lint, typecheck, format, build. Squad soak (`INFANTRY_SEEDS=40`, 160 runs): `ran-past` in 5 runs (5 reports, four with the wild pilot), down from 11 runs (14) after P2a; no stuck, overlap or phantom hits. Rooms soak 20 of 20.

### P2a: contact, so a squad never runs past you (2026-12-18)
[Plan](plans/soldiers.md) P2a, approved by Brendan; the first of his three squad faults ("running past").
- **Built:** a squad is in contact once any of its men is hit, has your gun on him, or sees your vehicle in his range (`Squad.sense`, `inContact`); seeing you at all keeps it going, and it ends 5 s after none of them has (`SquadAiDef.contact`, T-192). As it begins, each team keeps its ground if that is near it and still sees you, or else picks near ground at once (`TeamGround.meetContact`, `ai/contactGround`): within 6 u of the team's middle, at the distance it is from you (closer only when pressing in), cover worth a lot, the flank nothing (T-193). A man walking somewhere he chose without seeing you there, when he sees you in his range, makes for the nearest cover in a dash or stops and fires where he stands; one who can't see you chooses again near his team's new ground. The flamer's team has no `contact` block, so he still closes in.
- **Issues:** contact first came on the first tick of every soldier's life: he remembered his health as infinite, so his first look counted as a hit (an old bug that had cost one tick). A squad that arrived in sight picked far-side ground the tick before contact registered, and its men walked on to places by it, right past the tank: now a team in contact whose ground is far from it looks again each 0.5 s, a successful pick doesn't wait to retry, and a man whose team's ground has moved chooses again. Contact ground first slid 4 u toward you (the rings pulled as hard as walking). The soak rule's first version counted walking after you had driven out of range. The CI soak runs then caught two more. A rifleman in a knot of squadmates was pushed 8 u off his path toward the tank: each one beside him pushed him away, with no limit, and three of them outweighed his own way (now capped, `ELBOW_PUSH`). Another gave up his place for a squadmate in his line of fire, found no other by his team's ground, and fell back on "go and look for the target", which with the tank in sight walked him 20 u at it without firing; now he looks near himself, and failing that stays where he is. My first test squad stood outside the 50 u field, walking into the wall. Details in the plan's "as built".
- **Soak rule `ran-past`:** from a soldier's first sight of your vehicle in his range, at most 10 u walked in sight and range before his first shot or reaching cover.
- **Not yet:** a squad arriving in sight still walks up to 10 u to a corner by its ground (P2b). Shots blocked by squadmates in a knot keep men from firing for a second or two (P2b's spread-out arrival).
- **Checked:** 1,624 tests pass (new: walking in from out of range, they fire within 1 s of seeing your tank in range and nobody walks the whole second; under your gun from beyond their range, every man's place stays within reach and a leash of where his team was; contact lasts while any of them sees you and ends 5 s after none has; the old two-sides test now checks nobody gets past your tank); lint, typecheck, format, build. Squad soak (`INFANTRY_SEEDS=40`, 160 runs): no stuck, overlap or phantom hits; `ran-past` in 11 runs (14 reports, mostly arrivals in sight, for P2b; 15 runs and 21 reports before the last two fixes). The same rule on the old AI: 28 of 40 runs, 179 reports. Rooms soak 20 of 20. Runs with the patient pilot last longer (one: 329 → 539 s), since squads now stop and fight: their threat numbers get refit in P2d.

### P1.3: the rocket tube in view, the rocket out of its mouth, corpses lie flat (2026-12-18)
From Brendan's screenshots after P1.
- **Propped corpses:** several face-down falls bent his chest back about 20° over an arm tucked under him, so he lay like a sphinx, shoulders 21 cm up where a flat body's are 12. P1's check missed it: it only asked that something other than an arm touched the floor, and his hips did. The chest is now straight in those falls (on his face, face down, sprawled) and the arm that held him up goes out ahead or beside him. `limpArms` also measures the floor from his trunk while he's lying, not from his legs, so an arm under his chest counts as under him (T-190 updated). Bodies lying on their backs were left: straightened, the pack leaves the hips hanging.
- **The rocket tube in view:** in first person it sat so low (17 cm below where he holds it) that you saw only its mouth in the bottom corner. Now 8 cm below: a big tube on his shoulder, from the bottom-right corner toward the crosshair (`HELD_LIFT`).
- **The rocket over the tube:** froze the game (the window losing focus pauses it) a few frames after firing. The rocket started climbing toward its flight height (0.2 u above the drawn tube) at once, so its tail, still in the tube, came up through the tube's top. Shots now leave along the barrel and bend onto the sim's path, level with it, 5 u out (`muzzleExit`, a cubic curve, replacing `muzzleGap`), and are drawn pointing along that path. The arc preview uses the same curve, so lobbed aim lines still match their shells.
- **Checked:** 1,621 tests pass (new: lying face down, mirrored or not, any man: chest on the floor, shoulders as low as lying flat; an arm under his chest is moved out; `muzzleExit` leaves along the barrel, keeps a rocket on its tube's line until its tail is out, and meets the path level); lint, typecheck, format, build. Falls side-on and low on a scratch page, the launch frame by frame in the game.

### Soak: a scout with no way round its target no longer drives onto it (2026-12-17)
The old seed-21 soak failure (a known issue in `design/soldiers.md` §0), looked into before new soldier work as Brendan asked.
- **Found:** played the run headless and traced the scout. With the player wedged in a corner, every point part of the way round it was in a wall or a long way round, so `ScoutController.pickPoint` fell back on "just close in": a path to the player's own position. A scout is meant never to stop or touch its target. It drove into the gap beside the player and wedged there.
- **Built:** with no way round, it now heads for the spot on its circles (6.5, 8, 9.5 u) nearest straight in from where it is, 15° steps out each way, its own way round first (`pointOnCircles`). Far off, that closes in as before, but stops short. Too close, it backs out. The old path to the target is kept only for when no spot on any circle can be reached. 30° steps on the nearest circle alone found nothing in that corner: walls and the crate closed every one.
- **Not fixed:** seed 21 still fails, for a second reason. By the time the scout has its new spot it is already rolling south past the crate, and car steering can't turn it round there (follow-up above: three-point turns, a change to how scouts drive, for Brendan to see first).
- **Checked:** scout tests (new: with no way round it closes in only as far as its circle; too close, it backs out to it; with cover straight in it takes the next open spot); 1,615 tests pass; lint, typecheck, format. Full soak (`npm run soak`): 182 of 183, the same as before: only seed 21 fails.
- **Process note:** the 2026-12-17 dev log called seed 21 an open follow-up, but it never reached the table; it's there now.

### P1: first-person shots from the gun, bodies no longer float (2026-12-17)
[Plan](plans/soldiers.md), the first step of [`design/soldiers.md`](design/soldiers.md); Brendan's two bugs from his 2026-12-17 screenshots.
- **Shots from the barrel (P1.1):** each gun is held where `HOLDS` (`defs/infantry`) says, and the sim fires from there: at his right shoulder, a real barrel's length out, turning in to meet his aim (`convergeFrom`, the walker's arms' code; `swingToward` now turns the line of a weapon's muzzles, which leaves the walker as it was). In first person the gun tips toward where its shots will fly and the tracer, flash, flame and aim line all leave its tip. With only straight-firing guns, chase and first person now aim at what's under the crosshair (one cast a frame), so the shots meet there; the walker's arms too. A shoulder rocket's backblast leaves the back of the tube (it whited out the first-person view), and that tube sits lower in the corner. The player's rocket was also drawn from the rifleman's height, 0.2 u below its tube: fixed by the same table.
- **Floating bodies (P1.2):** played every fall headless (7,680 runs: kits, causes, sides, starting poses, walls behind, frame times, seeds) and measured where each comes to rest. The lowest point was always on the floor; the trouble was what it was: in 1,688 runs a hand, holding the body 10–18 cm up. Mirrored falls swap left and right joint angles, but his arms aren't mirror images (each holds the gun its own way), so the mirrored left hand went under him. Fixed by turning any arm below the rest of him back onto the floor (`layOut.limpArms`, T-190); the dropped gun no longer counts as floor in `LooseBody`. Worst trunk height across the same runs: 30 cm → 9 cm (kneeling falls now kneel on the floor instead of hanging on a hand).
- **Issues:** a step-by-step search couldn't lift the rocket grip's bent arm (stuck 4.5 cm short); a coarse grid of shoulder turns first, then the fine search. On his side he lies on his shoulder, which no turn lifts: allowed. The Vite dev server in the sandbox served stale modules after edits (new environment issue below).
- **Checked:** 1,612 tests pass (new: soldiers' convergence for every kit, yours and theirs, in `converge.test.ts`; each kit's drawn muzzle against `HOLDS`; the first-person tip against where shots start; every fall resting on the floor, mirrored or not; `pitchToward`); lint, typecheck, format; a 10-seed soak (40 runs) clean. Screenshots in all three views with all four guns, and falls side-on on a scratch page. T-190, T-191; T-188 updated.

### Soldier brief: start here (2026-12-17)
Docs only: `design/soldiers.md` section 0, so a fresh session can start from it: repo state, how to see soldiers in the game (URLs, keys, visual checks), where the code and tests are, the trade-offs this pass will touch, the old seed-21 soak failure, how Brendan likes to work, and a suggested first session.

### Rapier 3D for corpses approved (2026-12-17)
Brendan approved `@dimforge/rapier3d` for render-only ragdolls (`design/soldiers.md` P7), and the same world for how tanks die (turret thrown, debris), noted in P11. Wrecks that block stay sim props.

### Soldier brief: deaths (2026-12-17)
Docs only: `design/soldiers.md` P7 rewritten from Brendan's answers on deaths: what's wrong (float or sink, stiff, floppy, repetitive, no weight), a ragdoll for corpses with Rapier 3D in the render layer only (recommended, waiting on his OK; Rapier 3D for the whole game weighed and rejected for flat ground), many randomized falls handed to the physics, blasts that throw, hit-part reactions, slow deaths, proper run-overs, four kinds of burning death, injuries that change how a soldier fights, bodies kept for the wave.

### Soldier brief for the next pass (2026-12-17)
Docs only: [`design/soldiers.md`](design/soldiers.md), from four rounds of questions with Brendan, written for the agent that builds next. What works, what doesn't, goals (a squad is "easier to defeat but hard to ignore"; each kind has a role), and the work in priority order: first-person shots from the barrel and floating bodies, fire-and-movement AI, the sergeant (plan approved: SMG and grenades, every squad), hits with height (same stack: 2D movement, height in hit tests only, an ADR first), weapons, suppression, morale, wounded and medics, callouts, deaths, mild gore with a toggle, realistic-ish models, gamepad on foot, wrecks and lasting bodies.

### Infantry 13: kills by threat on the summary, tougher soldiers, a stronger machine gunner (2026-12-17)
From Brendan's victory summary and questions.
- **Order:** `weakestFirst` now ranks by threat (Brendan's pick): soldiers first, rifleman < machine gunner < rocket soldier < flamer, then vehicles by health.
- **Layout:** the kills get a block of their own across the whole table, each picture with its name and count under it ("Rifleman ×10"), wrapping into rows (`MenuValue.labeled`, `MenuScreen` `menu-gallery`).
- **Health:** soldiers 4 → 6, three of your machine gun's rounds. The flamer's fuel blast 8 → 12, so it still drops the man beside him.
- **Machine gunner:** before, he did only about 20% more than a rifleman over time (2.0 against 1.7 damage a second: he overheated in 2 s, then cooled 2.8 s and warned again). Now 0.6 a round (was 0.45), 3 s of fire (36 rounds), 6° spread (was 8°): about 3.3 a second over time, twice a rifleman.
- **Difficulty:** refit with the fight-score soak (`FIGHT_TRIES=40`): rifle squad `secondsToBeat` 4 → 4.9, gun squad 4 → 4.7 and `damagePerSecond` 1.5 → 1.8. Rockets and flamers measured the same as before.
- **Checked:** 1,580 tests pass; the summary viewed on a scratch page; soaks 182 of 183 (only the old seed 21 failure, open follow-up), rooms 20 of 20. The sergeant (grenades) is planned in [plans/infantry-sergeant.md](plans/infantry-sergeant.md), waiting on approval.

### Smaller casings (2026-12-17)
Brendan: casings looked huge on tanks and soldiers. Machine gun brass 0.16 × 0.055 → 0.075 × 0.026 u (about twice true size, so it still shows from overhead), cannon 0.42 × 0.13 → 0.28 × 0.085, autocannon 0.3 × 0.09 → 0.2 × 0.06; a soldier's ×0.7 again (`SOLDIER_CASING_SCALE`). Viewed on foot and in a tank.

### Infantry 9: play as a soldier in the sandbox (2026-12-17)
[Plan](plans/infantry-play.md). `?mode=sandbox&chassis=soldier`: walk twin-stick, 1–4 change weapon, V cycles overhead, over the shoulder and first person (your arms and gun at the bottom of the screen; eyes below crate height, so cover hides things from you too).
- **Every soldier now stops at hulls** (`stopAtHulls`), enemies included: before, men walked through parked tanks. Their bodies still pass through vehicles in the physics, so being run over is unchanged.
- **Issues:** the first held-gun placement put the rocket tube across the whole view and the rifle stock in your face; moved per gun (`HELD`). Pushing the guns forward brought the elbows into the edges of the view, so they stay close.
- **Checked:** tests `stopAtHulls`, `playerSoldier`, `onFoot`, `lookPose`, `debugParams`; viewed in all three views with all four guns at 60 fps; soaks: 182 of 183 clean (slice 160, squads, rooms); the one failure is seed 21, wild, patient, the scout stuck by a player wedged in a corner, which fails the same way on `main` (open follow-up). Switching gun gives you the new one full (T-189).

### Infantry 12: bodies kept out of cover; laser kills; kills weakest first (2026-12-17)
From Brendan's play: dead soldiers sometimes went into crates, and ones killed by the laser flailed as if burning, with no flames. He also asked for the summary's kill pictures from weakest to strongest: `weakestFirst` orders them by the kind's health (`tests/app/weakestFirst.test.ts`).
- **Out of cover:** before he falls, `SoldierFigure` works out where his head, hands, knees and feet will lie; `clearOfCover` checks each along the line from where he stood (a sim query through `Death.probe`, cover only, not vehicles) and slides the body out over the fall. The wall check behind him (slumping against it) stays.
- **Laser:** steady damage counts as burning only from a flamer or napalm (`deathOf`); a laser kill falls like a shot.
- **Checked:** new tests `clearOfCover.test.ts` and a crate beside a falling man in `SoldierFigure.test.ts` (fails without the fix: 4 of 5 causes), laser in `deaths.test.ts`. T-188 updated.

### Infantry 11: burning soldiers, more falls, a limited ragdoll (2026-12-17)
Render only; the sim is unchanged.
- **Fire:** a soldier on fire, alive or dead, burns from places on his own body (`SoldierFigure.flamePoints`, `vfx/soldierFlames`, scatters `soldierFire` and `soldierSmoke`), not from a tank-sized hull. Dead, he burns 2.2 s, dies down over 2.2 s and chars (`BodyFire`, `SOLDIER_FIRE`). The dead have no view, so `RenderBridge.fallen` (`FallenSoldiers`) keeps them for the fire. A man who burns, dies burning, or carried a flamer's fuel falls alight.
- **Falls:** 16 more (`deaths.ts`; poses in `fallPoses.ts`, six new resting ones solved numerically to lie on the floor). Every cause has at least three ways to go from each side.
- **Ragdoll on a leash:** `LooseBody`, where each joint follows the fall on a spring, with limits, a jerk from the hit and limbs bounced back off the floor. `layOut` makes each body lie a little differently, still resting on the floor. `rig.ts` does the skeleton math without Babylon's skeleton.
- **Walls:** `GameSession.deathAt` asks how much floor is clear behind him; too little and he slumps against the wall, or goes down at its foot, instead of into it. His gun stops there too.
- **Fixed:** a soldier killed lying down no longer jumps half a meter forward.
- **Checked:** 1,562 tests pass (new: `LooseBody.test.ts`, more in `deaths`, `SoldierFigure`, `InfantryView`); every fall and the fire viewed on scratch pages; a sandbox fight with flamers at 60 fps with no errors. T-188 (supersedes T-187).

### Props and hazards brainstorm (2026-12-17)
Docs only: [`design/props.md`](design/props.md), from Brendan's request for rocks, trees, obstacles and hazards. Sorted by what each one stops, what it does to a fight and how much exists already, with a proposed first batch. Waiting on Brendan's picks.

### Infantry, step 10: ways to die — 2026-12-17
- **Asked for by Brendan:** dead soldiers looked like toys knocked over. All of them tipped stiffly backward, gun still in both hands.
- **Built:** how he goes down depends on what killed him and from which side (`infantry/deathOf` → `deaths`, pure, tested). Shot: flung back, spun, crumpled, to his knees and then his face, or pitched forward if hit from behind. Shell: knocked back about a body length. Blast: thrown through the air. Run over: flattened at once. Fire: flails, sinks to his knees, curls up. Half are mirrored. Lying already, he just goes limp.
- Each arm and the gun now have joints of their own (fourteen, still one draw call). The gun flies from his hands and lands beside him (`DroppedGun`, one more draw). Bodies lie for 4 s, then fade (was 1.2 s).
- The resting poses were solved numerically so chest, hips and limbs lie on the floor. While he falls, the lowest point of him is measured each frame and put on it. A test plays every death and checks nothing sinks in.
- **Limits:** poses, not a ragdoll (T-187): a body thrown at a wall or crate goes into it.
- Checks: tests pass; poses viewed from several angles on a test page; no death caught on screen in the game itself. Step 9 (playing as a soldier) is unfinished, on branch `infantry-9-play`.

### Infantry, step 8: squads in the waves and rooms — 2026-12-17
- **Asked for by Brendan.** Waves: one or two new lineups each, as hard as the old ones by score (GDD §2). Rooms: all four squads, and a light tank with riflemen beside it; at most two squads in a fight (`EncounterDef.mostOnFoot`).
- **Threats measured:** the soak pilot never misses, so squads cost it nothing. A new `shaky` pilot aims late and unsteadily (T-186). Each squad comes out near one light tank. `fightScore.test.ts` now checks squads too.
- **Win rates (60 runs each, soak pilot):** waves 27 with squads, 22 without; rooms 46 and 42. The shaky pilot wins none either way, so this says squads don't change the difficulty for a good shot, not what a person will make of it.
- **Found by timing:** one soldier's route on a rooms floor took up to 57 ms (a visible hitch). Cell costs are now worked out once per search, closeness to cover once per grid, and boxes off to one side skipped: 29 ms at worst, over 8 ms in 48 ticks of 103,000.
- A soldier is drawn while loading, so the first squad doesn't compile shaders mid-fight.
- **Soak follow-up:** slice seed 21 (wild, patient): a scout stays nosed up to a player wedged in a corner for over 10 s. No soldiers in that fight; new only because the seeds now pick other lineups.
- Checks: tests pass; soak runs: 40 with squads, 120 of the slice (the scout above fails one), 40 floors. Not played by hand.

### Infantry, step 7: from cover to cover, and guns that work like guns — 2026-12-17
- **Asked for by Brendan:** machine guns now too easy; rifles should burst fire from a magazine; the gunner's gun is the normal machine gun with less heat tolerance and damage; once they see you, men should take the closest cover and advance slowly from cover to cover, out of your sight when they can.
- **Guns:** the limits belong to the weapons. Rifle: `magazine` of 20, bursts of three or four. Squad gun: `MACHINE_GUN` tuned (45% damage, 80% heat capacity); he holds the trigger until it overheats. Whoever is changing magazines or cooling keeps his head down (`VehicleView.gunSpent`).
- **Movement:** dashes of at most 7 u from corner to corner toward his team's ground (`ai/bounds`), a turn or two of shooting from each. Seen on a longer run, he breaks for the closest cover. Teams press 2 u nearer each time they move, and no longer cross the arena to do it.
- **Found by tracing:** breaking for the nearest cover sent men straight back to the corner they had just left. They now don't go back there, and see a short dash through.
- **On the ground** his elbows and gun went into the floor and lit up in the "seen through cover" color (Brendan). He now lies propped on his elbows; a test checks every part of every soldier against the floor.
- **Found by soak runs:** men stood for good in front of their own parked tank, nudged aside and walking back. They now walk past it and go round hulls by the end they are nearer. The first fix only slid them along the hull, to the point closest to their goal, where they rocked to and fro for good. A spot a tank has parked on no longer counts as a spot.
- **Measured:** running in your view 13–28% of the time (was 22–35%). Damage in 20 s to a tank that sits still: rifles 46, rockets 54, guns 88 (was 56; 107 was too much), flamers 75.
- Checks: tests pass; soak runs clean: 120 with squads, 40 of the slice, 15 floors of rooms. No friendly run-overs in 24 measured minutes. Not played by hand.

### Infantry, step 6: cover for real, a proper run, softer gunners — 2026-12-17
- **Asked for by Brendan:** running looks off; they don't stick to cover or peek realistically; not smart enough; gunners too hard; dive away from napalm landing beside them.
- **Found by tracing:** a soldier who chose a corner outside his team's area left it on the next tick and chose it again, four times a second. He spent 70–85% of his time "on the way". And hiding places were grid cells, so he stood up to a body's length from the wall, facing through it.
- **Cover:** corners now come from the cover's own edges (`ai/Corners`, `CoverEdge`): flat against it, hidden by as little as it takes, sliding along it as you move. Soldiers' nav cells are 0.25 u (were 0.5), so routes run closer to walls too.
- **Nerve:** he ducks when hit or under your gun, waits for you to look away, and changes corner after three turns (T-184).
- **Gunner:** 1.2 s bursts, each with its warning, 60% damage, wider spread. A tank sitting still for 20 s takes 56 (was 107). Rifles fire bursts too, or better cover would have made them deadlier.
- **Napalm:** one who sees it land within 1 u of him dives clear and is up again in 0.7 s.
- **Movement** (T-185): hips, knees, ankles and shoulders follow real walking and running; his legs turned over about twice too fast before. He looks where he runs with the gun across his chest, edges along bent, and kneels to shoot. Shots are drawn from the lowered gun.
- **Cheaper:** one draw a soldier, was five. Two squads: about 150 draws in a frame, was 240.
- **Run over:** only what a vehicle drives into. Men running beside their own tanks had been killed by its side, 4–7 a minute; now none in the same test.
- Checks: tests pass; soak runs with squads and of the slice; looked at up close and in the chase view, not played by hand.

### Infantry, step 5: afraid of fire, and run over — 2026-12-17
- **Asked for by Brendan:** soldiers ran straight into napalm; running one over should kill him, though he can jump clear; friendly tanks should avoid them but kill them if they do hit them.
- **Fire:** burning ground and the reach of your flamethrower are places they won't go: not for a firing spot, a corner or a route. One who finds fire beside him drops everything and runs (`ai/fireSense`).
- **Run over** (T-179): any vehicle moving faster than 0.5 u/s kills a soldier it catches. He sees it coming 0.4 s before and jumps clear about two times in three, headfirst, then lies there for 2 s, where he can still be caught. It counts as a kill in the summary, but as no weapon's hit.
- **Friendly tanks** route around men they can see and brake for one in front (`ai/mindSoldiers`); men step out of their way.
- **Measured:** an AI driver chasing soldiers ran over about 2 for every 3 who jumped. Three friendly tanks among ten men for a minute ran over one at most.
- Checks: 1,526 tests pass; soak runs with squads, of the slice and of rooms; looked at on screen, not played by hand.

### Infantry, step 4: soldiers that look like soldiers — 2026-12-17
- **Asked for by Brendan:** "right now they look like lego people".
- **Built:** rounded, tapered bodies with true proportions: helmet with a brim, goggles, vest, pouches, pack, gloves, knee pads, boots, and a recognizable gun each (rifle, machine gun with ammo box, shoulder tube, flame gun with two fuel bottles and a hose). Still built in code, colored by vertex (`infantry/softShapes`, `soldierBody`).
- **Movement:** legs bend at the hip and knee and turn to the way he walks while his chest stays on his aim; he leans into a run and stands left foot forward.
- **Found on screen:** boots a hair below the floor showed in the "seen through cover" color. A test now keeps them above it.
- **Cost:** 5 draws a soldier instead of 3, plus as many for shadows. 60 fps here with two squads.
- Checks: tests pass; looked at in both views. Drawing only, so no soak runs.

### Infantry, step 3: tactics, for soldiers and light tanks — 2026-12-17
- **Asked for by Brendan:** a bit more damage by fire rate, engage from farther, and real cover: slicing the pie, staying close to walls, enemy vehicles too ("they don't feel like they use strategy"). Then: friendly fire on, a flamer's tank explodes, a quicker machine gunner with the light machine gun.
- **Soldiers:** fight round corners (`ai/Corners`), walk unseen and close to walls (`ai/Exposure`, T-183) on their own finer nav grid, and fight as two teams, one firing while the other goes round (`Squad`, `TeamGround`). Rifles 0.8 a shot as before, every 0.55 s instead of 0.9; range 15 → 21 u.
- **Light tanks:** pick firing spots beside cover from the start, drive in by covered routes, hide after three shots in four (was half), and come out where they went in, stopping as soon as they see you. Heavies and scouts are unchanged.
- **Friendly fire** hits soldiers too, so they and the tanks hold fire for each other. A flamer's fuel blast counts as a kill of whoever shot him.
- **Found by measuring:** teams picked ground first and looked for corners after, so half the men had none. Ground is now judged by its corners: men in view of you went from about 80% of the time to 56–73% against a tank that sits still.
- Checks: soaks clean, 160 runs with squads and 160 of the slice's own waves. Looked at on screen in both views; not played by hand.

### View 1: chase view merged from the spike — 2026-12-17
- **Asked for by Brendan:** the chase camera, to see soldiers up close. From `spike/first-person`.
- **What:** V switches between overhead and chase (behind the tank); `?view=top|chase|first` picks the starting one. First person is reachable only that way: he found it very difficult. Render, input and UI only: the sim is unchanged.
- **Controls:** WASD drives; the trackpad or mouse looks (distance from the middle of the screen = turn speed, a still zone in the middle, height = lob distance) or the arrow keys do; whichever was used last is in charge. A walker's W walks where you look.
- **How:** `LookAim` (pure, tested) holds the look heading and lob range; `LookCamera` poses the same Babylon camera `SliceCamera` uses. Straight shots aim at the mid-screen crosshair, a lob lands at a ring on the floor. `HullCompass` shows the hull against the view; edge arrows point at enemies behind you.
- **Known gaps (T-182):** no controller support, radar, sky, or close-up detail on walls and models; fights aren't eased for it.

### Infantry, step 2: individual soldiers, and all four squads — 2026-12-17
- **Asked for by Brendan:** soldiers as individuals who may stray a little, shells going through them, cover and covering fire. Plan rewritten: [`plans/infantry.md`](plans/infantry.md). Still on branch `infantry-1-squad`, sandbox only.
- **Built:** one `Vehicle` per soldier (T-177) with its own `InfantryController`; a shared `Squad` holds their ground, spots taken and who covers (T-178). Shells go through (T-180), friends' shots pass them (T-181), they run from a tank and dive if reached (T-179), and a near miss pins them. Rocket team, machine gun and flame squad added.
- **Interface:** `PhysicsWorld.castCircle` takes an optional `skip` filter, on top of step 1's `passable` option.
- **Try it:** `?mode=sandbox&infantry=2&enemies=0&squad=rifles|rockets|guns|flamers`, or the dev panel.
- **Found by tests:** a soldier who had shot long enough picked the same spot again (now at least 1.5 u away); the flame squad did 115 damage in 20 s, over the 90 allowed.
- **Found by measuring:** riflemen hid only 3–10% of the time, so cover counts for more and they go further for it: now 20–25%. Two could duck to the same spot; taken ones are now left alone.
- **Found by soak runs:** a rifleman stood still for good: he stopped a step short of his spot, couldn't see from there, and chose the same spot again. He now picks another.
- Checks: soaks clean, 160 runs with all four squads and 160 of the slice's own waves. Looked at on screen; not played by hand.

### Infantry, step 1: a rifle squad prototype, and the plan for the rest — 2026-12-17
- **Asked for by Brendan:** one-unit squads, several kinds, and a first prototype. Plan: [`plans/infantry.md`](plans/infantry.md). On branch `infantry-1-squad` until he has approved the plan; the `PhysicsWorld` interface gains a `passable` option on vehicle bodies.
- **Built:** five riflemen as one vehicle def (T-177). A direct hit fells one at most, blasts and fire reach all. Vehicles drive through them: they leap aside and are pinned for 2 s (T-179). Their circle shrinks as they fall (T-178). `InfantryController` walks to a spot by cover, shoots for 4 s, moves on, and holds still in smoke.
- **Try it:** `?mode=sandbox&infantry=2&enemies=0`, or "Sandbox rifle squads" in the dev panel. Waves and rooms don't use squads.
- **Found by tests:** after its 4 s a squad re-engaged from the same spot, because "no path" counted as having arrived. It now has to have a spot first.
- **Found by soak runs:** hits reported off the squad's circle. Both causes were in the check, not the game: it measured against the circle after the hit had shrunk it, and it didn't allow for a tank firing from among the soldiers.
- Checks: soaks clean, 160 runs with squads among the vehicles (`tests/soak/infantry.test.ts`, 8 of them in `npm test`) and 160 of the slice's own waves, since the collision rules changed. Walking, shooting, leaping, pinned and falling looked at on screen; not played by hand.

### P74: floors rated 190 — 2026-12-17
- Brendan, after P73: 190, between 171 and the old 210 (last room 55.3). Not tested separately, as he asked; P73 measured 37 pilot wins of 60 at 189.

### P73: easier floors, "Played as" on the summary — 2026-12-17
- **Floors (Brendan's pick):** rated 171 instead of 210 (`ROOM_FLOOR.difficulty`, last room 62 → 49). In the tank he had won 3 of 13, and a floor allows at most 225 armor.
- The AI pilot's wins over 60 floors: 23 at 210, 37 at 189 (last room 55), 58 at 171. A steep curve, so if 171 is too easy, 55 is the next value to try.
- **Summary (Brendan):** the vehicle row is now "Played as", set apart above the rest (`MenuTable.lead`).
- Checks: 1,462 tests; summary looked at on screen. No long soak: only a difficulty number changed in the sim.

### P69–P72: enemies and smoke, your vehicle on the summary, a utility for the walker, the laser's charge — 2026-12-16
- **Brendan:** when smoke goes up, enemies drive right into it without shooting; a heavy died that way. Cause: an enemy that finds no spot with a view of you drives straight at you, and nothing has a view through smoke.
- **Now, while only smoke hides you** (picked by Brendan from three options): a light tank backs behind cover and waits for the smoke to go; a heavy, or a light tank with no cover near, stands and fires at where it last saw you; a Humvee charges through that place firing, circles, and charges again. Hit while blind, any of them aims where the shot came from (T-176). It replaces the half-the-time 1.5 s of blind fire (T-151).
- `ai/SmokeWatch` keeps what a crew knows (last place, hit lately); both enemy controllers use it. Tuning: `engage.smoke` and `rush` in `defs/ai.ts`. New AI state `blind`, shown by `?ai=on`.
- **Found by watching one of each in the real sim:** the light tank left its cover the moment a wall hid you too, again and again, so it now waits for as long as the smoke stands between you and where it was. The Humvee dithered beside you after its first pass, so it takes a stretch of its circle between charges.
- **Summary (P70):** a Vehicle row with the same kind of picture as the kills.
- **Walker (P71):** a utility hardpoint behind its hips. The model first hung a third arm there, seen on the summary picture; hull mounts now draw nothing, as on the tank.
- **Laser (P72, Brendan):** the beam fired before its sparks had gathered: the last were timed to arrive exactly as it fired, with trails still fading. All are in by 75% of the charge now. The charge is still 0.5 s.
- **Bug caught by a test:** an enemy's first look at its own health counted as being hit, so for its first 2 s it would have fired out of hiding.
- Checks: 1,462 tests; waves and rooms soak 169 of 169; every-weapon soak 235 of 236 (run before the last fixes; the one failure is the plugged gap in the follow-ups, reproduced after them). The AI pilot wins 31 of 80 wave runs, as before: its loadout has no smoke. The laser's charge was checked by test, not on screen.

### P65–P68: shared weapons, fresh wave arenas, roomier rooms, smoke from the vents, fire that dies down — 2026-12-16
- **Shared weapons (P65, Brendan's question):** `tuneWeapon(base, tuning)` gives a weapon other numbers. The four enemy guns are now the player's light cannon, heavy cannon and machine gun through it (`defs/enemyWeapons.ts`). They come to what they were, but for the heavy's cannon (30.25 damage, was 30), slightly thinner light tank shells, and the heavy's gun drawn as the player's heavy cannon. `enemyWeapons.test.ts` pins them (T-174). Upgrades can use the same function.
- **Enemy machine guns overheat** instead of emptying a hidden magazine, so the barrel glows when it is safe to come out. Same 12-round bursts and rate (300 and 252 rounds a minute, measured before and after). They cool right down before firing again; re-arming part way would make later bursts short.
- **Gates (P65):** the spawner only picks gates at least 9 u from the player, checked each time, and waits for a blocked far one rather than use a near one. Rooms mode checked only as the doors shut; now both modes share the rule.
- **Wave arenas (P65, Brendan):** `generateArena` strews new cover each run in the same room (T-175). The first version left whole halves bare, so layouts with any spot more than 10 u from cover are rejected. The waves' lineups are still the hand-written ones. The sandbox keeps the hand-made arena.
- **Rooms (P66, Brendan: too small to use cover, enemies everywhere):** 40 × 34 u, more cover, and nothing comes from the wall you came in by.
- **Smoke (P67, Brendan):** from the two slatted vents in turn. The player's tank had no `look` set, so it first got the other tanks' spot; it is `medium` now.
- **Fire (P68, Brendan):** a burning vehicle's fire dies down over its last 1.5 s of burning (fewer, lower flames, dimmer glow) instead of vanishing. It still goes out exactly when the damage stops.
- **Run length:** about 2 minutes is the target now, in the GDD and vision.
- **Difficulty check** (AI pilot, default tank): waves 31 of 80 runs won, 24 before (25 with the first version of the arenas, so mostly chance; maybe a little easier); rooms 23 of 60, 17 before (bigger rooms; could be chance).
- **Found by the soak:** the first arenas put pieces 3 u apart, and a scout wedged itself between two crates with no route out. Now 3.5 u, as in rooms mode, and `entriesConnected` rejects layouts with any sealed-off pocket.
- **Soak checks corrected:** a barrel impact may be 0.25 u off (turret and tank both flat out add up to that), a squeeze may last 1 s, and a sentry may be put down on a shot in the air.
- **New [`playtest-plan.md`](playtest-plan.md):** what to play, and what to look for.

### P64: longer Humvee that keeps its distance — 2026-12-16
- **Brendan:** decent now, but too short and squat. 1.9 → 2.15 u long, same width, wheels further apart; the collision box grows with it.
- **Brendan:** fire from slightly further away. It circles at 8 u (was 6.5) and fires from 13 u (was 11). Both changed, because it spends most of its time at circling distance, so the trigger range alone would hardly show.

### P63: rooms mode scores and generates its fights — 2026-12-16
- **Brendan:** separate the rooms' lineups from the waves', and generate them from a strength score that counts number, kind and spacing of enemies. How it works: [`plans/rooms.md`](plans/rooms.md#difficulty-score-and-generated-fights-p63-2026-12-16).
- **Measured:** 200 random fights in generated rooms, 60 tries each, by the soak pilot with the default weapons. Formulas compared on fights they weren't fitted to:

| Formula | Off by, on average | Worst | Variation explained |
|---|---|---|---|
| Points per enemy | 8.6 armor | 64 | 90% |
| Weakest enemy beaten first | 5.0 | 46 | 95% |
| **Beaten in order of arrival** | 3.1 | 17 | 99% |

- **Scouts adjusted by hand:** the pilot never misses, so scouts cost it nothing and the generator would have sent swarms for free. Scored by toughness instead; the average error goes from 3.0 to 3.3 (T-173).
- **How hard floors are:** 210 over six fights (8 in the first room to 62 in the last). The AI pilot won 23 of 60 floors with the old lineups; with a last room of 60 and 64 it won 21 and 22. My first guess, 70, was far too hard: 4 of 60.
- **Summary screen:** rooms mode shows the floor's difficulty, to compare with the damage you took.
- **Wave survival is unchanged:** its five waves stay hand-written until the slice is signed off.
- **Soak (also covers P58–P62):** `npm run soak` 169 passed (4 min), 40 whole floors passed.

### P62: readability check, ram sparks, laser sparks, wider Humvee — 2026-12-16
- **Readability check (M6 task 11, GDD §7):** measured instead of judged by eye. A shell, a tracer and each enemy were drawn at up to 18 spots in and behind each effect; the score is how much of their contrast with the floor is left in the worst spot (100% = as clear as in the open).

| In the worst spot | Before | Now |
|---|---|---|
| Scout behind a badly hurt tank's black smoke | 17% | 50% |
| Light tank behind it | 28% | 54% |
| Scout behind a wreck's smoke, 2 s after it blew up | 15% | 33% |
| Light tank behind it | 28% | 37% |

- **Fix:** black smoke is as dark as before where it leaves the engine but thins as it spreads; a wreck's column is less dense (0.62 → 0.42).
- **Fine as they were:** shell impacts (69% or more), muzzle flashes (90%), breaking crates (71%). A shell inside a fireball drops to about 15%, but only for the third of a second the fireball lasts, so left alone. Tracers scored 39% or more everywhere. Not measured: several effects stacked, and playground weapons.
- **Found missing:** GDD §8 lists sparks and a shake when vehicles ram each other. The sim has sent the event since M2, but nothing drew it. Now sparks and grit fly where the hulls meet, and the camera shakes if you are in it. Real rams measure 20 to 130 (mass × u/s); below 12 nothing shows.
- **Laser charge (Brendan: not a spiral, a random accumulation):** 26 sparks appear at random times and places around the emitter, are pulled in at their own pace, and gather in a growing knot. Every charge is different.
- **Humvee (Brendan: looks like a truck, make it wider):** 1.1 → 1.3 u wide, in the sim too, so it is slightly easier to hit. The narrow body between the wheels now nearly covers them, and the open bed, the most truck-like part, is a sloping back with a hatch.

### P61: barrels heat from the tip — 2026-12-16
- **Brendan:** a gradient, hottest at the tip, the base barely or not hot. The whole barrel used to glow one color.
- **How** (`BarrelHeat`): the glow's colors sit in a tiny ramp texture, cold to full heat. Each vertex is given its share of the heat by its place along the barrel (`heatAlong`: none over the first fifth, all of it at the tip), and scaling the texture by the gun's heat moves the whole barrel through the ramp. Nothing is redrawn per frame.
- Every gun with a heat bar, on any vehicle, and the sentry's. The missile pod's glow shows its charge, not heat, so it still lights evenly.
- **Issue:** the tip first came out duller than the middle, because Babylon multiplies the glow by the steel's color, which darkens as it heats. `useEmissiveAsIllumination` keeps them apart.

### P60: wave 5 eased — 2026-12-16
- **Why:** Brendan won a handful of 15 runs, and the two-heavies lineup beat an AI pilot every time.
- **Now (Brendan's pick):** A has one light fewer and more time between groups; B is spaced out; C has one heavy with scouts and a light instead of two heavies. Repair before it is 30% (the others stay 20%; Claude suggested 50%).
- **Whole runs by the AI pilot, 60 seeds:** 0 won before, 18 after. It trades shots more than a person would, so that isn't Brendan's chance of winning.
- **Rooms mode** takes its fights from the same table, so its last rooms are easier too; its own repair (25% a room) is unchanged.
- **What was tried:** wave 5 alone, 60 fights each. "Survives" = lost less armor than that.

| Lineup (seconds between groups) | Survives from 100 armor | From 70 | Median damage |
|---|---|---|---|
| **A now:** 2 lights, 2 lights at 3 s, heavy at 7 s | 45% | 0% | 111 |
| A, spaced out: 8 s and 16 s | 52% | 17% | 94 |
| **A, one light fewer:** 2 lights, 1 at 6 s, heavy at 12 s | 65% | 0% | 86 |
| **B now:** heavy, 2 lights at 3 s, 2 scouts at 7 s | 22% | 0% | 113 |
| **B, spaced out:** 8 s and 16 s | 80% | 18% | 86 |
| B, one light fewer: 6 s and 12 s | 100% | 0% | 71 |
| **C now:** 2 heavies together, 2 scouts at 7 s | 0% | 0% | 158 |
| C, heavies 12 s apart, scouts at 20 s | 0% | 0% | 123 |
| C, 2 heavies, no scouts | 32% | 0% | 128 |
| C, heavies 12 s apart, no scouts | 0% | 0% | 123 |
| C, 2 scouts, heavy at 6 s, heavy at 18 s | 0% | 0% | 132 |
| **C, one heavy:** 2 scouts, heavy at 6 s, light at 10 s | 88% | 13% | 77 |
| _Wave 4 for comparison:_ 3 lights, 1 at 6 s | 100% | 95% | 35 |
| _Wave 4 for comparison:_ heavy, 2 scouts at 4 s | 100% | 65% | 65 |

### P59: no freeze at the first shot — 2026-12-16
- **Seen:** one 466 ms frame in a headless run (P47), unexplained until now. Caught again: 441 ms at the first shot, in a fresh browser profile, with the game's own code idle.
- **Cause:** the graphics card compiles the shader for each kind of thing when it is first drawn. Three were left until play: the shot's streak, the tracer rod and the scorch mark. The system then caches them, so it happens once per browser, and again when an update changes a shader.
- **Fix:** `Renderer.warmUp` draws a shot of each kind, a casing, an explosion and a crate breaking with the canvas hidden, for 12 frames (about 0.2 s) while the game loads.
- **Checked:** by logging every shader compiled: 17 before play and 3 during it, now 19 and 0. The 441 ms itself couldn't be timed again, since this Mac has the old shaders cached; what's left is frames of about 50 ms at a gate opening and an enemy appearing (building its model).
- **Not covered:** playground weapons (laser, plasma, missiles, smoke) may still pause once at their first use.
- **Full soak after P40–P57:** 164 + 40 rooms + 252 every-weapon tests, all passed.

### P58: the heavy's engine vents — 2026-12-16
- **Brendan:** change the vent look. The bright orange stripes across the engine deck are gone: three dark louvered panels, nearer the real Abrams.
- **Weak spot:** only the exhaust across the back still glows, dully, behind steel fins. M7-2b wanted the model to show where to shoot; this hint is much quieter, so watch in play whether the rear still reads as weak.

### P55: the player's tank is a Panzer IV — 2026-12-16
- **Brendan:** refine your tank's body, after the Panzer IV; picked the plain one of three (the others had standoff skirts; now removed).
- **Built** (`MEDIUM_BODY`): boxy hull with an upright driver's plate, spare track links on the nose, slatted intakes and a silencer at the back, a small angled turret with the commander's drum cupola and a stowage bin, and a double-baffle muzzle brake on the cannon.
- Looks only: size, guns and armor are unchanged.

### P57: the laser shows its charge — 2026-12-16
- The half second before the beam had only a small red glow. Now sparks spiral into the emitter one after another (`chargeMotes`), the last arriving as the beam fires, while the glow and a red light on the floor grow. The light fades out as the beam starts.
- Same particles and lights as the other effects; the charge time (0.5 s) is unchanged. Its sound waits for the post-slice sound work.
- **Checked:** frame-by-frame screenshots of one charge.

### P56: the scout's roof mount is small — 2026-12-16
- **Brendan:** shouldn't the scout have only a small hardpoint? Yes: its own machine gun is small, and it's the lightest vehicle. The enemy scout is unchanged.
- **Driving one in the playground**, it now takes the machine gun, light missile pod or grenade launcher, and no longer the heavy MG, chain gun, missile pod or flamethrower.
- **Recoil limits (T-171)** now block nothing that size doesn't already. Kept for now, for a later vehicle with a big mount on a light frame.

### P54: the chain gun spins up before its first round — 2026-12-16
- **Brendan's idea:** a threshold of 20–30% before a shot. At 30%, since that is the speed of the first shots (6 rounds/s). The barrels used to jump there from still; now they take 0.25 s (`startSeconds`), and the HUD counts from 0.
- **Simpler release:** the barrels no longer need to stop with one at the top (that was so a press from rest could fire at once), so they just run down over 0.8 s. T-172 rewritten.

### P53: the chain gun winds up and down more slowly — 2026-12-16
- **Brendan:** spin-up and spin-down should take a little longer. Up 1 → 1.5 s, down 0.5 → 0.8 s. Barrels, fire rate, HUD, spread and turret slowdown all follow, since they share one number (P51).
- **Side effect:** about 3 fewer rounds in the first 1.5 s of a burst; full-spin damage is unchanged.

### P52: the chain gun blurs at full spin; every barrel heats — 2026-12-16
- **Brendan played P51:** one green barrel never heats up; full spin doesn't look much faster; shorten it to 0.85 u.
- **Green barrel:** a deliberate marker so the turning shows, but in paint that doesn't glow. Gone; small pale bolts on the two clamps do the job.
- **Full spin:** the speed was right (3⅓ times the starting speed), but at 60 fps full spin shows the same three poses over and over, which reads as flicker. From 45% spin a sleeve in the barrels' own color and heat fades in (`spinBlur`), so they smear into a drum as a real one does. Render only.
- **Length:** 0.9 → 0.85 u.
- **Checked:** close-up screenshots on the walker, slow and at full spin, before and after.

### P51: the chain gun's barrels, fire rate and HUD agree; slimmer gun — 2026-12-16
- **Brendan:** the barrels don't match the fire rate, and spin up and down out of step with it and the HUD; the gun looks short and fat.
- **Cause:** three separate curves. The barrels turned at spin × 4 turns/s (still at spin 0 while firing 6 rounds/s), the rate ran 6–20 over the same spin, and each gap was fixed when its shot was fired, so it lagged.
- **Fix:** `SpinLimiter` now turns the barrels itself and fires as each one comes to the top, like a real rotary gun. `spin` is the share of full speed for all three: a press starts at 30% (6 rounds/s, 1 turn/s) and reaches 100% (20 rounds/s, 3⅓ turns/s) after 1 s. The views draw the sim's `turned` (`clusterAngle`) and no longer keep an angle of their own.
- **Release:** the barrels coast to a stop with one at the top, so the next press from rest fires at once. Spin-down from full takes 0.5–0.6 s instead of exactly 0.5 (T-172).
- **Look:** 0.65 → 0.9 u long and about a quarter thinner; its collision capsule too (radius 0.08 → 0.07).
- **Checked:** unit tests (one shot per barrel, at every speed), screenshots on tank and walker, every-weapon soak (134 passed).

### P50: walker arms stop converging at 5 u; burning toned down — 2026-12-16
- **Brendan played P48–P49:** blasts now feel like explosions; burning tanks are far clearer but slightly too much; the arms kept crossing as the crosshair came close.
- **Arms:** a hardpoint's `convergeFrom` (5 u) replaces `swing`. Aim nearer and the guns hold, meeting at 5 u, and the aim lines run on to that point instead of to the crosshair, since that's where the shots go.
- **Burning:** a third fewer flames, a weaker ember glow, and a smaller, dimmer floor glow.

### P49: explosions, burning tanks, smoke and casings — 2026-12-16
Four follow-ups from Brendan's earlier playtests.

- **Missile and autocannon blasts** looked like a smoky fire. Their gray smoke was drawn over their own fireball from the first frame, leaving a dark hole in the middle, and the fire drifted instead of bursting. Now the fire shoots out and stops, the smoke shows only once the fire is nearly out, and how far a blast throws scales with its size. Mortars, grenades, mines and sentries share this blast.
- **Burning tanks:** flames over the whole hull, an ember glow on it, firelight on the floor and dark smoke (`TANK_FIRE`), in the napalm's style. It was two small flames at the tank's center.
- **Smoke screen flicker:** when a puff dies, Babylon moves the newest one into its place in the draw order, and puffs changed gray as they aged, so which was on top visibly switched. Every puff now has one color for life (a test keeps it so), which looks the same in any order. Measured with the game's bloom on, over the fade: 10–20 pixels a frame used to jump (642 at worst), now none (3 at worst).
- **Autocannon casings:** it used the cannon's, held back 0.3 s for a reload it doesn't have. It now has its own, smaller, thrown out to the right as each round fires (`casingOf`).
- **Method:** a throwaway page stepped the effects frame by frame into a contact sheet, so old and new could be compared at the same instant. Its first smoke measurement, without bloom, misled: that render target rounds to 8 bits and added noise of its own.

### P48: the walker's arms converge on the crosshair — 2026-12-16
- **Built:** a hardpoint can have a `swing` (rad): its gun turns in toward the aim point, at up to 3 rad/s and 0.4 rad, so both arms' shots meet there from about 2.5 u out. Closer than that they stop at the limit and cross beyond the target. It's in the sim, so barrels, shots and lobs agree. Tanks have no `swing` and fire as before.
- **Aim lines:** guns carried apart each get their own line, stopped by what is in that gun's way, not the turret's.

### P47: the summary shows what you destroyed, and what destroyed you — 2026-12-16
- **Built:** kills show the total, then a side silhouette and count for each kind of vehicle. A defeat starts with "Defeated by" and that vehicle.
- **Pictures come from the game's models** (`render/VehicleProfiles`): each is built once, flattened side-on and filled in, all at one scale. So they stay accurate when a model changes. They show the vehicle's own guns, with sentries folded as they land.
- **Counts:** only your kills, deployables' included; enemies that shoot each other aren't in it. `RunStats` now learns each vehicle's name as it spawns.

### P46: muzzle bursts follow a raised barrel — 2026-12-16
- **Bug (Brendan, flame projector):** the barrel tilts along the shot's arc, but its muzzle fire still went out level. `MuzzlePose` carried the tip's height and setback, not the tilt.
- **Fixed:** the pose now has `pitch`, and `sprayCone` tips a burst by it. The mortar's and grenade launcher's smoke had the same fault.

### P40–P45: clean rear deck, longer enemy range, hardpoints by size and recoil, damage per gun — 2026-12-16
From Brendan's playtest and questionnaire.
- **P40:** the stowed deployables (P39) are gone: they hid the engine vents and stayed after use. The models are in the history (85cd85d).
- **P41:** tanks never fired past 16 u, while the player can shoot across the arena. Heavy 26 u, light 20 u, scout unchanged at 11.
- **P42:** the player's second mount and the grenade launcher are small, the gauss gun is medium, the walker has two medium arms. New **light missile pod**: two tubes, the missile pod's tap or hold, 9 + 7 splash each, back in 2.5 s. Each weapon has a recoil level and each vehicle a limit (T-171); `createVehicle` enforces it, and the picker lists what a slot can't take, grayed out, with the reason.
- **P43:** the summary's gun lines read "25 / 31 (81%) · 412 damage". Afterburn isn't in a gun's damage, since a burning tank isn't tied to the weapon that lit it.
- **P44:** the dev panel's vehicle list says "player tank" instead of "tank"; the URL value is still `tank`.
- **P45:** the missile pod's rockets do 14 + 10 splash, up a third from 10 + 8 (Brendan: needs more damage). A light tank hit head-on now takes four of the six, not six. The light pod is unchanged until he has tried it.
- **Measured (60 wave runs each, AI pilot):** shots from over 16 u went from 0 to 13% for both tanks; 5% of the heavy's came from off screen, none of the light's. The pilot's wins went from 8 to 0 of 60, with about the same damage taken per run. It only shoots within 16 u itself, so a person who shoots back from afar should do better, but the game is harder.
- **Process:** Claude's edits were hot-reloading the dev server Brendan was playing on. Work now happens in a separate copy while he's testing.

### P39: deployables show on the tank — 2026-12-16
- **Built:** whatever the utility slot carries is now stowed on the rear deck: two racks of mines, an EMP coil with a blue core, two banks of smoke tubes, a folded sentry, or a stack of striped barricade plates (`guns/deployers.ts`; new `GunModel` names). They use the same builders as the guns (P32).
- Everything sits inside the hull's outline, so nothing pokes through a wall the tank is backed against. It covers part of the engine vents.
- **Not done:** they don't change as charges are used (all the mines stay on the rack). The HUD and crosshair show charges.
- **Checked:** all five seen in headless Chrome at 60 fps; every weapon is now tested to have a model, no two alike.

### M7-4b: bug hunt with every weapon on every vehicle — 2026-12-16
- **Built:** `npm run soak:arsenal`. An AI pilot that can't be destroyed plays the slice's waves with each weapon on each of the five vehicles that can carry it, checked every tick by the M7-4a rules (hull overlap, out of bounds, bad numbers, stuck enemies, impacts in empty space), and each weapon must fire at least once. Pilots let go of the trigger now and then (some weapons fire on release) and even seeds fight at 3–5 u, so flames reach.
- **Bug found and fixed:** a tank could come out of a gate **inside a barricade** stood up in front of it, since the spawner only looked for tanks in the way. A barricade within 2 u of a spot now blocks the gate like a tank does: the enemies warn at another gate.
- **Seen, not fixed:** in one run of 576, a scout was boxed in between a parked light tank and a wall for about 11 s (the limit is 10) before it drove off. Rare and it ends by itself.
- **Not bugs:** two early runs never ended because the pilot stood 10 u away with a 6 u flamethrower, or lobbed grenades at a circling scout. Runs now stop after 5 minutes.
- **Checked:** 576 runs before the fix (those two findings), 288 after it, all pass. What this can't see: anything drawn, and whether a weapon is any good.

### Rooms: clear a generated floor, room by room (`?mode=rooms`) — 2026-12-16
Asked for by Brendan while away ("like Robokill, you defeat one room and then it unlocks the doors to the other room"). Post-slice, behind its own URL option; plan and decisions: [`plans/rooms.md`](plans/rooms.md).

- **Built:** `generateFloor` (seed → seven connected rooms with mirrored cover; every door, gate and room center checked reachable on the enemies' routing grid, else it tries again), `RoomClearMode` (doors shut behind you, the slice's waves by distance from the start, 25% repair per room), the room map and HUD text, `Renderer.setArena` (the arena and camera bounds now belong to the run, not the page).
- **Reused as is:** enemies, gate warnings, stats, banners, off-screen arrows. Doors are `Prop`s, so shots, sight and routes needed no new code.
- **Changed for everyone:** `NavGrid` only tests cells near each obstacle (same result, faster, since a floor's grid covers up to ~5× the arena), and the routing grid is rebuilt whenever props come *or go*, not only when cover is destroyed.
- **Issues:** the center pillar could land on the player's start (the start is now treated as an entry, kept clear). Shadows went blurry because one shadow map stretched over the floor (T-169). In the floor soak, seed 51 never finished: the test's own driver hung on a crate corner, not the floor; it now drives with the enemies' `PathFollower`, which backs off when stuck.
- **Trade-offs:** T-168, T-169, T-170.
- **Checked:** 60 floors played to the end by a pilot who can't be destroyed: all cleared, nobody left the room being fought over. With a normal tank the same pilot won 6 of 40; 29 fell in the last room, which is the slice's wave 5 (the difficulty question in `pending.md`). Headless Chrome: 60 fps, start room and first fight only; opening doors after a win wasn't looked at on screen.

## 2026-12-16 · P37, P38: more crate debris; the Humvee smokes from its hood (branch `p37-crate-debris`)

- **Crates (Brendan: more debris):** 80 pieces a crate (was 26): boards, broken slats, and small chips that fly farthest. They bounce twice and each lies 4–7 s of its own before fading, so the pile thins out.
- Each piece was a mesh and a draw call. `CrateChunks` now draws them all as GPU thin instances of one box, like casings, so a broken crate is one draw call instead of up to 26.
- **Humvee (Brendan):** damage smoke and embers rise from the hood (`damageVent`, by `VehicleDef.look`); tanks still smoke from the rear deck. The light tank's drawn engine is also in front, beside the driver, but its smoke was left at the rear: only the Humvee was asked for.
- Checked in headless Chrome: 60 fps breaking crates.

## 2026-12-16 · P36: small, medium and large hardpoints (branch `p36-hardpoint-sizes`)

- Brendan: designate kinds of hardpoints that limit which weapons each vehicle can carry.
- Sizes are data on each hardpoint and weapon; a weapon fits its own size or bigger (`vehicles/hardpointSize.ts`). `createVehicle` used to demand an exact match.
- The weapon picker and loadout screen list only what fits the vehicle you drive, and the loadout rows name the size ("Primary (large)"). A slot a vehicle doesn't have (the scout's secondary) isn't offered.
- The player's coax became medium, or the machine gun would have been its only choice. The tables are in [`design/weapons.md`](design/weapons.md) §4.
- The slice's loadouts are unchanged. `Vehicle.refit` still skips the check: it is a debug tool and tests use it.
- T-167: sizes are first picks, not tuned.

## 2026-12-16 · P34, P35: shots leave the drawn muzzle; lobbing guns tip up (branch `p34-muzzles-and-tilt`)

- Brendan: make sure bullets fire from the right place on each gun, and tip lobbing guns to match their arc.
- **The cause:** the drawn height of a shot came from what it *was* (tracer 0.82 u, shell 0.87), not from the gun. So the heavy tank's roof gun (1.17) and the scout's (0.95) fired from well below their barrels, and missiles from under their pods (0.97).
- **`render/views/muzzlePose.ts`** (pure, tested) works out where each gun's muzzle is drawn: hardpoint height on that vehicle, pod lift, tilt. Flashes, smoke, lights, casings, telegraph signs and aim lines use it. A straight shot eases from there to its usual height over 5 u, so impacts stay as they were.
- **Tilt:** a lobbing gun points along the slope its arc has as it leaves the tube (`launchPitch`), so it tips up for near targets and down for far ones, at most 69°. The drawn shot and the dotted arc both start at the raised tip.
- The EMP grenade now leaves the turret's roof instead of appearing inside it.
- Render only; `lobApex` came out of `Simulation` so both layers share it. T-166.
- Checked in headless Chrome with each lobbing gun, the pod, the swarm rack and both machine guns: 60 fps.

## 2026-12-16 · Walker steps 2 and 3: a Mantis with walking legs (branch `p33-walker-legs`)

- Brendan: fix the biped walker, after Halo's Mantis. These are the two steps left in [`plans/spike-walker.md`](plans/spike-walker.md); still playground only (`?arsenal=on&chassis=walker`), and play is unchanged.
- **Body:** hunched torso, glowing canopy pushed forward between big shoulders, a gun hanging from each arm, two exhausts. It leans as it sets off and stops.
- **Legs:** `LegGait` (pure) decides where the feet go, by Brendan's rules: a planted foot never slides or turns, one steps when it is too far or too turned from where it should stand, and one foot is always down. `bendLeg` (pure) is the two-bone IK; `LegRig` draws them. The pelvis rises and falls with the stride.
- Each footfall leaves a puff of dust and a print.
- The arms use the P32 gun models; `FittedGun` and `mergeByMaterial` came out of the tank model so both share them. The missile pod still glows as a salvo charges.
- Paused, the sim keeps its last velocity, so the feet would have gone on stepping; they now hold when the hips do.
- T-165: feet ignore cover.
- Checked in headless Chrome: 60 fps walking and firing with nine dummies.

## 2026-12-16 · P32: a gun model for every weapon (branch `p32-gun-models`)

- Brendan: new models for each weapon type, with a rotary barrel for the chain gun. 17 shapes, where there were two (a tube with a brake, and a thin tube): `barrel.model` names one, `render/views/tank/guns/` builds it. Length, muzzle and collision are unchanged, so play is too.
- **Chain gun:** six barrels that turn at the sim's spin, winding up and down with it. Capped at 4 turns a second: six barrels repeat every 60°, and faster would look like running backwards at 60 fps.
- Shapes are made to be told apart from above. The turret's front hides the back third of a gun, so drums and ammunition boxes sit forward and the pods ride 0.1 u higher.
- **Found on the way:** the tank drew its default guns, not the ones picked. With two barrel shapes nobody could tell; `TankView` now builds from what is fitted.
- The enemies' cannons keep their tank's own tube. Deployables still have no model on the tank.
- Checked in headless Chrome: 60 fps firing six of the guns with nine dummies on screen.

## 2026-12-16 · P31: drive any vehicle in the sandbox (branch `p31-play-any-vehicle`)

- Brendan: play as any of the vehicles in the sandbox. `?chassis=` now also takes `light`, `heavy` and `scout` ("Player vehicle" in the dev panel), with `?mode=sandbox` only; a wave run falls back to the tank with a console warning. The walker still needs the playground.
- `app/playerVehicle` maps the name to the enemy's own def, so it drives, turns and shoots as the enemy does, in the player's colors. Its guns lose their windup: that warns the player, and on your own trigger a click would seem to do nothing.
- Checked in headless Chrome: each drives, aims and fires, at 60 fps.

## 2026-12-16 · M7-2b task 3, P30: the scout; plasma costs more (branch `m7-2b3-scout`)

- **Scout:** a Humvee that circles you at about 6.5 u and never stops, firing 12-round bursts. 2 light cannon hits, 1 from behind. It joins the lineups of every wave.
- **Wheels:** `WheeledLocomotion` turns only while rolling, never tighter than its turning circle. Throttle and gears moved to `Drivetrain`, shared with tracks.
- **Controller:** `ScoutController` aims for a point part of the way round you and picks the next before it gets there. It turns back when the road onward is a long detour. Aiming, sight and ally checks moved from `AiController` to `gunnery`, shared by both.
- **One warning per burst:** `WindupLimiter` has a `burstGap`; without it every round would need its own 0.5 s.
- **Body:** narrow hull, hood, windshield, ring-mounted gun, four wheels that roll, the front pair steering.
- **Soak found scouts stuck for good:** `PathFollower` stops backing off after three tries and starts again on a new goal, but a scout's goals all count as the same one. The count now resets when it gives up.
- **P30:** plasma caster 0.4 → 0.5 s a bolt and 20 → 30 reactor, so 3 bolts from full instead of 5.
- `?mode=sandbox&dummies=on` now shows every enemy kind from the front, side and rear.
- Checked in headless Chrome: 60 fps with the nine dummies and with two scouts attacking.
- Watch in play: against a player who stands still, nearly every scout round hits.

## 2026-12-15 · M7-2b task 2, P29: light and heavy tank bodies; heavy cannon 2.5 s (branch `m7-2b2-bodies`)

- Brendan: both enemies looked like his own tank at other sizes, and the heavy's machine gun was oddly placed (its position was copied from his tank while the turret around it grew).
- **Light:** after the Scorpion. Long sloped nose, small round turret set back (pivot −0.35), thin plain gun.
- **Heavy:** after the Abrams. Wide flat turret, skirts over the tracks, sleeved barrel, machine gun on the roof, and a glowing engine grille that marks the weak rear.
- `VehicleDef.look` picks a `TankBody`; the old model is now the `medium` body, unchanged. `convexLoft` (pure, tested) makes the sloped shapes.
- **Fixed on the way:** headlights went out for good at a tank's first hit, because the hit flash reset their glow.
- The roof gun's muzzle reaches just past the turret's front: shots and flashes are drawn at fixed heights, so a shorter one would flash inside the turret.
- Three more barrel and pierce tests pinned to `FULL_SIZE_INSURGENT`, which now pins the turret pivot too.
- **Soak found a stuck heavy** (1 run in 200): parked with its tail flat against a pillar, it couldn't turn, and its back-off reversed into the pillar every time. A stuck AI tank now pulls forward when something is right behind it and the way ahead is clear.
- `?mode=sandbox&dummies=on` also shows three heavies: front, side and rear.
- **P29:** heavy cannon reload 3 → 2.5 s (about 22 damage a second; the light cannon does 28).
- Checked in headless Chrome: 60 fps in wave 5 with both kinds of tank on screen.

## 2026-12-15 · M7-2b task 1b: enemies hide, flank and push; heavy retuned (branch `m7-2b1b-smarter-enemies`)

- **Hide** (light tank): after about half its shots it looks for ground within 5 u that is out of your sight, backs or drives in, waits out the reload, and comes out (`CoverSpots`, new `cover` state). 4 s at most, so hiding can't drag a run out.
- **Flank** (light tank): with an ally already fighting you, spots on that ally's side cost extra, so it comes round to your side (`pinnedFrom`; T-164).
- **Push** (heavy): faces you and keeps coming to 4.5 u while the ground ahead is clear, so it needs no route.
- **Heavy retuned** (Brendan: armor a little weak, slow to get its gun on you, deadly once it does): 10 / 6 / 4 light cannon hits instead of 9 / 5 / 4; turret 1.3 rad/s instead of 1. Guns unchanged.
- `VehicleView.mainGunReload` is new: controllers need to know when their own gun has fired.
- **Measured** over 12 long runs against a player that can't be destroyed, before → after: widest angle between enemies that see you 97° → 111°; heavies' average distance 11 → 9.5 u; light tanks in cover 15% of the time, reaching a hidden spot 93% of the times they try; damage per second about the same (5.0 → 4.9).
- **Soak found a freeze that was there before:** a parked AI tank whose barrel met a pillar on the short way round to its target stayed like that for good. Now it moves after 1 s (`gunBlockedTime`). 240 clean runs after that.
- The soak's `hunter` pilot keeps the old behavior, as a fixed yardstick.

## 2026-12-15 · M7-2b task 1, P28: heavy tank, smaller light tank, lineups; damage smoke on you (branch `m7-2b1-roster`)

- Three more playtest runs ([`playtests.md`](playtests.md)): harder, still too easy. Brendan approved the variety plan, heavy first, with less front armor.
- **Roster** (`defs/enemies.ts`: a vehicle and its AI). The insurgent is now the **light tank**, 2.0 × 1.35 u. The **heavy**: 120 health, 9 front hits from the light cannon, 5 side, 4 rear; a 30-damage cannon with a 1 s warning; a machine gun with no warning sign, since it would cover the cannon's. The tank model scales with the hull until the heavy gets its own body.
- **Lineups:** a wave holds one or more; the sim's `Rng` picks one per run, so a seed still replays.
- **The soak runs found three bugs in the heavy**, all "no headway for 10 s":
  - With someone circling it, it kept choosing new spots faster than it could turn. Now within 9 u it stops and faces you (`standWithin`), and doesn't drive off when you get behind it.
  - Its long barrel swung the short way round into a pillar and wedged the whole tank. While driving with nothing to shoot, every AI tank's gun now points straight ahead (T-108 updated).
  - Its back-off was over before it had changed gear. 1.5 s for the heavy instead of 0.6.
  - 240 clean runs after that.
- **P28** (Brendan): damage smoke, sparks and embers on the player's tank too. P5 left it out because your health is on the HUD.
- **Small hits on you:** camera shake now scales with damage (a shell still shakes in full), and hits under 2 damage are summed into one number. The heavy's machine gun would otherwise shake the screen and print "0.7" twelve times a second.
- Four physics tests pinned to the old hull size (`FULL_SIZE_INSURGENT`), so retuning the real tank doesn't break them.
- Proposed: smarter enemies that use cover and flank (task 1b in [the plan](plans/m7-2b-variety.md)).
- Watch in play: two heavies (wave 5, lineup B) destroy a tank that stands still in about 10 s.

## 2026-12-15 · P27: heavy MG and chain gun damage; plan for enemy variety (branch `p27-mg-family`)

- After the machine gun went to 2 damage, its big siblings outclassed it: either killed two insurgents through the front on one heat bar. **Heavy MG 6 → 4** (30 damage a second), **chain gun 3 → 2** (40 at full spin): one insurgent and a half per bar. The playground walker carries the heavy MG, so it hits less hard too.
- Plan for M7-2b proposed: [`plans/m7-2b-variety.md`](plans/m7-2b-variety.md): a Humvee scout, a smaller light tank, an Abrams-like heavy, and wave lineups picked per run. Post-slice idea: a Stryker with an autocannon or heavy MG.

## 2026-12-15 · M7-1, M7-2a: first playtests, insurgents fight back (branch `m7-2-balance`)

- **Playtests** ([`playtests.md`](playtests.md)): Brendan won four out of four in about 2 minutes each, one with the machine gun alone: too easy on every wave, and repetitive. On the M1 MacBook Air, Chrome never dropped below 60 fps; Safari dipped to 50.
- **Machine gun 3 → 2 damage.** It out-damaged the cannon and killed an insurgent through its front in one heat bar. Now 47 front hits, so more than one bar. The playground's sentry keeps its 3.
- **Insurgents fire on the way to their spot** (`AiDef.engage.fireOnMove`), with the same warning sign and ally check. Retires T-113. They also lead you half way (`aimLead` 0.5) and reload in 2 s (was 2.4).
- **Checked** with a throwaway stand-in player using both guns, 24 seeds, old numbers against new: insurgents that died without firing fell from 6.5 to 0.3 a run, and damage taken rose by about a quarter (120 → 151). It plays worse than Brendan, so this shows the direction, not how hard it feels.
- Next: M7-2b, variety (scout, heavy, lineups that vary), after Brendan plays this and we talk about the bodies.
- No Xbox controller at hand for now: keyboard and mouse come first (Brendan); controller checks wait.

## 2026-12-15 · P26: loadout before the round (branch `p26-loadout-screen`)

- Brendan: choose a loadout before the round starts. With `?arsenal=on` the title now leads to a **loadout screen**: primary, secondary and utility rows, then Start. Up / down picks a row, left / right the weapon (keys, D-pad or stick, or a click on the arrows). Start is highlighted first, so Enter twice still starts at once; the pad's Start button starts too, Esc or B goes back. The summary has a "Loadout" button; Restart still goes straight in with the same weapons. Without the playground nothing changes: the slice has one fixed loadout (GDD §10, ADR-0007).
- **How:** a `loadout` state in `GameFlow`; `MenuScreen` items can be choices whose value is stepped in place; `left` / `right` menu actions. Picks share `weaponChoice` with the L panel, so the two always agree, and are fitted on the run's first tick. Until then the tank behind the menu still shows its default guns.
- **Pad stick in menus:** a push counts once, by its stronger axis; a stick held near a diagonal doesn't flip between rows and weapons.
- **Found on the way:** the summary listed the default weapons as "no shots" when you had others. `RunStats.setLoadout` now follows refits: what you carry, plus anything you fired.
- Checked by driving the built game in a headless Chrome with keys and clicks, through a lost run to the summary and back to the loadout. Not tried on a real pad.

## 2026-12-15 · P23–P25: performance on the summary, weapon panel after a restart, heavy cannon reload (branch `p23-summary-performance`)

- **P23** (Brendan, for playtests): the run summary has a "Performance" table with the run's lowest fps (the worst half-second average, as the FPS counter would show it) and worst single frame in ms. `RunPerformance` (pure, tested) counts frames of play only, and skips the first second after starting or resuming, when the browser is still catching up. `?perf=off`, or "Performance on summary" in the dev panel, hides it. `MenuScreen` now takes several tables, each with an optional heading.
- **P24 bug** (Brendan): after a restart the weapon panel showed the light cannon and MG while the tank had the picked weapons. A restart queues the picks for the new tank's first tick, but the panel was refreshed before that tick and read the default loadout. It now shows the picks, and what is fitted only where nothing was picked (`shownWeapons`, tested). The weapons themselves were always right.
- **P25** (Brendan: really powerful, needs a longer wait): heavy cannon reload 1.8 → 3 s. At 1.8 s it did 31 damage a second against the light cannon's 28, on top of twice the damage per hit and the shove; now 18. The number is mine, to be judged in play.

## 2026-12-15 · M7-4a, M7-3b: soak runs, frozen enemies fixed, cheaper crosshair (branch `m7-4a-soak`)

- M7 plan approved. Brendan: Chrome runs at a smooth 60 fps, Safari drops; **Chrome is the target**. After M7, look at raising graphics quality without losing speed: what was lowered is listed in the plan.
- **Soak runs** (`tests/soak/`, `npm run soak`, a few in `npm test`): the real slice with an AI pilot in the player's seat, no graphics, ~1.2 s per run, checked every tick (T-163). The first version proved little: perfect aim won every run in 90 s, with enemies dead seconds after arriving. `patient` runs, which mostly hold fire, made enemies live long enough to show problems.
- **Bug: wedged tanks never backed off.** The stuck check needs 1 s without headway, but the AI replans every 0.5 s and each new path restarted it. It now runs on across replans, and is cleared only when the tank stops on purpose (`PathFollower.stop`). Before the fix, 24 patient runs had 23 reports of an enemy making no headway for 5 s. The unit tests missed it because none replanned as often as the AI does.
- **Bug: enemies froze next to their firing spot.** A spot in the same nav cell gives an empty route, which `AiController` took for "no route yet": it sat silent until the player moved. One froze in its spawn gate. It now fights from there, or picks another spot (`withoutRoute`).
- **Bug: misplaced impact.** A shell that ended a tick ~5 mm short of a wall could show its impact units away along the wall: Rapier had the hit and its time right but the contact point wrong. `RapierPhysicsWorld.castCircle` now works the point out from where the shell stopped when Rapier's can't be right. Seen once in 240 runs. My first guess at the cause (shots starting inside a wall) was wrong: that case already worked, and has a test now.
- **Crosshair** (M7-3b): each side redraws only when what it shows changes (`gaugeKey`, tested) instead of rebuilding its SVG every frame.
- **Result:** 400 runs on the fixed code, no problems found.
- Follow-up: enemies can dither between two equal routes round a crate, and the corner of a tank can catch on cover (it backs off). Clumsy, not stuck; see how it looks in the playtests.

## 2026-12-15 · P22: railgun recharge 3.5 s (branch `p22-railgun-recharge`)

- Brendan (P21 check-in): blue charge and blinks good; the railgun is powerful, so recharge slower, 3 or 4 s. Set to 3.5 s (was 2.5); a full cycle is 4.7 s.
- M7 plan proposed: [`plans/m7-signoff.md`](plans/m7-signoff.md). Follow-up closed: the gamepad run-through (a win and a loss on the pad) was done on 2026-12-13, but this list and `pending.md` still showed it open.

## 2026-12-15 · P21: railgun blink and recharge (branch `p21-railgun-blink`)

- Brendan: the railgun's crosshair arc and HUD bar should blink twice just before it fires, for readability; a slightly slower reload.
- **Blink** (`crosshairGauges.chargeBrightness`, tested): two dips over the last third of the charge (0.4 s of 1.2 s), lit again as it fires. Worked out from the charge, not a timer, so the crosshair and HUD stay in step.
- **Recharge** 2 → 2.5 s (`RAILGUN`); charge time unchanged, so a full cycle is 3.7 s.

## 2026-12-15 · P20: railgun charge in blue (branch `p20-railgun-charge-blue`)

- Brendan (P19 check-in): laser and plasma arcs good, deployables fine, so the indicator walkthrough is done. The railgun's charge should be a blue like its trail, on the crosshair and the HUD, maybe dull at first and brighter as it charges.
- `crosshairGauges.chargeColor` (tested): from a dull blue to the bright cyan of `RAIL_BEAM`; the whole fill changes color with the charge. The crosshair arc and the HUD bar (cream while charging until now) both use it. Recharging and ready keep the reload colors.

## 2026-12-15 · P19: energy and railgun arcs, mortar reload (branch `p19-energy-arcs-mortar`)

- Brendan (indicator walkthrough) approved designed arcs for the placeholder weapons (T-160, now retired) and a longer mortar reload, akin to the heavy rocket's.
- **Laser, plasma** (`crosshairGauges`, tone `energy`, tested): the shared reactor, as on the HUD: its color (#ff6a5a), a tick at `rearmAt`, the HUD's dark red while locked. A locked reactor is nearly empty, so recoloring the fill alone would hardly show: the tick blinks red instead.
- **Railgun** (tone `charge`, tested): recharges in the reload colors, cream when ready, then fills again in orange (the "about to fire" color) while charging. The HUD bar stays cream while charging, as before.
- **Mortar**: reload 3 → 5 s (`MORTAR`); its timing test follows.
- GDD §7's crosshair line had gone back to "P8–P16" with the P17 revert; fixed.

## 2026-12-14 · P18: magazine reload color, mines in fixed places (branch `p18-magazine-mines`)

- Brendan (walkthrough, magazines and rounds): on the crosshair, a magazine's rounds (autocannon, grenade launcher, gauss gun) turned cream one by one as they reloaded; he wants them to stay the reloading color, as the HUD pips do, until the whole magazine is back, then all turn cream. HUD fine; pod and swarm fine. Mines: the recharging pip slid over each time another mine was laid; he wants it fixed in place like the pod's rounds (first spent refills first; a new mine comes from the leftmost loaded pip; his picks).
- **Magazines** (`crosshairGauges`, tested): rounds gauges carry `reloading`; the crosshair draws loaded rounds of a reloading magazine in the reloading color (#8a7a55).
- **Mines** (`StockLimiter`, tested): each charge has a place. A shot takes the leftmost loaded one, and places come back in the order they were spent, so a pip refills where it emptied and never moves. Display only: the rules (count, one-at-a-time recharge) are unchanged; the spent order is in the snapshot. `hudState` no longer reverses the stock (P16's left-to-right order now comes from the limiter). Recharge progress is clamped to 0–1 (float error showed −0.000… at the start of a recharge).

## 2026-12-14 · P17b: weapon icons scrapped for now (branch `p17b-scrap-icons`)

- Brendan (P17 check-in): the icons were too small and placed wrong, he didn't like them all; MG and rocket icons too alike, the flamers' don't suggest their weapon. The HUD row icons were fine but should follow the toggle. Scrap them for now, revisit post-slice; carry on with the indicator walkthrough.
- P17 reverted (code, tests, GDD and architecture text); the work is kept at tag `spike/weapon-icons` (3a0dc5c), with the feedback in the post-slice backlog. T-162 retired.

## 2026-12-14 · P17: weapon icons on the crosshair and HUD (branch `p17-weapon-icons`)

- Brendan (indicator walkthrough): nothing shows which indicator belongs to which gun; he wants a small side view of each weapon's projectile next to its indicator, like Halo Reach's Sabre HUD, the same icons on the HUD rows, and an editor toggle (on by default). Every gun needs its own icon, similar weapons included (MG / heavy MG / chain gun, light / heavy cannon, the rocket types).
- **Icons** (`ui/weaponIcons`, pure data, tested): shapes, dots and lines in a 14 × 7 px box, nose to the right, keyed by `WeaponDef.name`. A family keeps its shape and varies it: a bullet with a tracer tail, a bigger one, three in a row; a shell, a big shell and its case, two small shells, the enemy's hollow; one rocket, a bigger one, three stacked; and so on for the lobbed, beam, flame and deployable weapons. Tests: every weapon in `WEAPONS` has its own icon, no two are the same, all fit the box.
- **Drawing** (`ui/iconSvg`): dark edges first, then cream, like the reticle. On the crosshair (`Crosshair.drawIcon`, rebuilt only when the weapon changes) at the indicators' opacity, placed by `ringGeometry.iconPlace` (tested): beside the middle of each side arc, under the utility's dashes, `ICON_GAP` (2.5 px) outside the gauge strokes. The gauges now carry their weapon's name (`crosshairGauges`).
- **HUD**: each weapon row leads with its icon, before the name.
- **Editor**: "Weapon icons" checkbox in the marks group (`marks.icons`, default on; older saves get it on). The HUD icons always show.
- Trade-off T-162: icons are hand-drawn vector shapes keyed by weapon name.
- Process: while trying to preview the icon set I ran Vitest with its root at `/`, which made it scan the whole disk (macOS asked for network volume access; Brendan denied it and I stopped the command). Helper scripts now stay inside the project.

## 2026-12-14 · P16: heat gradient, mine order, sound moved out of the slice (branch `p16-heat-gradient-mines`)

- Brendan: next is an indicator walkthrough (weapon groups, crosshair against HUD), then M7; sound moves to the post-slice backlog (milestones, M6 plan, GDD §8 updated; M6 plan D4, D5 kept for then). Slice group feedback: the MG's crosshair arc turned one color as it heated while the HUD bar shows a fixed gradient revealed from the cold end; keep the overheat blink. Mines emptied right to left; he wants left to right.
- **Heat arc** (`ringGeometry.heatGradient`, tested): an SVG linear gradient on a vertical chord from the arc's bottom end to its top, each HUD color stop placed where its share of the arc lands on it; the fill reveals it. Overheated: the solid red blink as before.
- **Mines** (`hudState`, tested): a stock's rounds reversed, spent ones on the left, so the HUD pips and the crosshair dashes empty left to right; the one recharging sits next to the loaded ones.
- Light cannon reload was marked as off in the walkthrough; what's off is to be asked.

## 2026-12-14 · P15: mine spacing, heavy cannon casing (branch `p15-mines-casing`)

- Brendan (P14 check-in): the round gap made the mine dashes too packed; the heavy cannon's spent case looked unrealistically large.
- **Mines**: the utility's dashes keep the tick `gap` again; only a side's rounds use `roundGap` (`dashSpans`).
- **Casings**: `casingScaleOf` (`render/vfx/effects`, tested) takes a quarter of a gun's extra visual scale, so the heavy cannon's case (visual scale 1.3) is ×1.075 instead of ×1.3; its effects and recoil keep the full scale.

## 2026-12-14 · P14: round gap, no deployable hit feedback (branch `p14-round-gap`)

- Brendan (P13 check-in): swarm and mine dashes good, a 6-round magazine's a bit small; hitmarker and kill marker good; the deployable flash on the utility's rounds didn't sit right, and on reflection no feedback for deployable hits at all. Also: missile and autocannon impact explosions look smokier, slowed and more like fire than a blast (tank explosions normal). Checked: no explosion effect changed since before P5 (only the damage-stage effects were added, in their own pools); parked in `pending.md` to revisit.
- **Round gap** (`gauges.roundGap`, default 1.5 px, "Round gap" slider): the space between one weapon's dashes, mines included; the gaps round the ticks keep `gap` ("Tick gap"). Default 6-round dashes about twice as long.
- **Deployable hits**: no feedback; `onPlayerHit(kill)` only for the player's weapons (`RunStats.hitSource === 'weapon'`), `HitFlash` has no source.

## 2026-12-14 · P13: dashes for rounds, hitmarker, Brendan's default (branch `p13-dashes-hitmarker`)

- Brendan (P12 check-in): faded indicators, default buttons and the aim line stop work; the pips look awkward on their own, the swarm's especially; wanted a hit indicator near the reticle. Picked: a dashed arc for rounds, a hitmarker X with kills distinct, the utility dashes flashing for deployable hits. Sent his settings (four arcs, gap cross, gauges at 25 px, 80°): now `DEFAULT_CROSSHAIR` and a preset.
- **Dashes** (`ringGeometry.dashSpans`): a side's arc cut into one dash per round, the bottom stretch between the ticks into the utility's; round-ended strokes as wide as the arcs, so with one angular gap of `gap + thickness` every visible spacing (arc end → tick → dash → dash) is `gap` by construction. Too many to fit: the gaps close and dashes become dots, inside the stretch. Replaces pips, their fitting and the even-spacing solver; the circle size, circle spacing and even-spacing settings are gone (old saves drop them). The crosshair gauge kind is now `rounds` (`loaded` per round).
- **Hit feedback** (`ui/hitMarker`, pure, tested): `RunStats.hitSource` (tested) says whether a `Hit` was the player's weapon, their deployable (a sentry's gun, a mine, napalm) or neither; `GameSession` passes it to `Crosshair.flashHit` (afterburn only when it kills). Weapon hits: four diagonal ticks round the center, cream 0.2 s; kills red, larger (a small pop), 0.4 s, never cut short by a plain hit; kept inside the reticle's inner edge. Deployable hits: the bottom dashes light (red for a kill). Flames keep it lit while they hit.

## 2026-12-14 · P12: swarm pips, faded indicators, your own default, aim line stops at obstructions (branch `p12-swarm-pips`)

- Brendan (P11 check-in): the aim line stop and the crosses are right; the swarm's segments look odd, use three pips like the rest; a "set default" button in the editor; the indicators slightly translucent next to the reticle; and the aim line should stop at an obstruction.
- **Swarm**: one plain round per salvo (`crosshairGauges`; the `segment` shape, `segmentSpans` and `sectorPath` removed).
- **Opacity**: `gauges.opacity` (default 0.7, slider 0.2–1) scales every indicator's alpha (arcs, tracks, re-arm tick, rounds, slashes, the overheat blink); the reticle stays full strength. Alpha in the colors, not CSS opacity (Safari).
- **Defaults**: "Set as default" stores the current look (`hardpoint.crosshairDefault`); "Reset to default" goes back to it, or the built-in look if none is set; "Built-in look" always goes to `DEFAULT_CROSSHAIR`.
- **Aim line**: ends at the first obstruction (the straight line) or where the shell lands (an arc); the gray continuation to the crosshair is gone (`AimPath.points`, was `clear` + `blocked`).

## 2026-12-14 · P11: aim line stops at the inner circle, crosses as one shape (branch `p11-aim-line-stop`)

- Brendan (P10 check-in): the barrel snap and the bottom are good; ring, ring + dot, arcs and brackets look good; the crosses don't read as one shape (layers of straight lines show). Then: make the aim line stop at the inner circle.
- **Aim line**: `clipToCircle` (`ui/aimLineClip`, pure, tested) cuts each path (the dotted part and the gray part, lines and lob arcs) where it first enters the reticle's inner circle, measured to the ring's outer edge (`Crosshair.innerReach`); a part starting inside is dropped.
- **Crosses**: `Crosshair` drew each part's dark edge and cream stroke in turn, so each arm's edge cut across the arms before it. Now every edge is drawn first, then every cream stroke, so the parts merge into one outlined shape (all reticles and center marks).

## 2026-12-14 · P10: center mark follows the barrel, utility on the outer circle (branch `p10-barrel-snap`)

- Brendan (P9 check-in): the separate barrel marker got in the way of judging reticles; merge it with the center mark, keeping its job, snapping to the center when near; the utility rounds sat under the outer circle, not on it; and a "none" option for the barrel marker. Picked: snap inside the inner circle; nothing left at the center while it's away; a small dot shows the barrel when the reticle has no center mark.
- **Barrel marker** (`reticleGeometry.centerPlace`, pure, tested): with `marks.barrel: 'follow'` (default) the center mark is drawn at the barrel point while that is more than the inner radius + `marks.snap` (slider, −10…15 px, default 0) from the aim, else at the center; `none` keeps it at the center. `Crosshair` draws the center mark in the moving layer; with no center mark a 1.5 px dot appears only while away. The barrel cross / dot and its size are gone (P8/P9 saves fall back to `follow`).
- **Outer circle** (`ringGeometry`): the utility's rounds sit on `gauges.distance`; the slashes are short radial ticks across it, one past each arc's bottom end (`gap` clear of the arc's rounded end, solved by bisection, `clearAngle`); even spacing now solves arc end → tick → mine → mine along that circle. The bottom stretch is shared with the arcs now, so the default even gap is about 1.2 px (was 2.8); shorter gauges widen it (100°: 1.7 px). Tests: the arc end to tick gap on both sides, mines and ticks on the outer circle, the existing even-spacing checks.

## 2026-12-14 · P9: reticles and two circles (branch `p9-reticles`)

- Brendan (P8 feedback): make the editor collapsible; think of two imaginary circles, the inner for the reticle (which may have a center mark and outer geometry, sometimes apart), the outer for every weapon indicator (LMB, RMB, utility; pips or gauges) on that one circle; bound each gauge to a sub-arc, with a min and max length; offer a variety of reticles. Picked: left / right / bottom, a track under gauges only, ring + center dot as the default, rounds pack tighter and shrink only if they still don't fit. Slashes left for later.
- **Style** (`crosshairStyle`): a `reticle` group (shape, inner circle radius, width, arm length, center mark, center size, separation) replaces `ring` and the center mark under `marks`; P8 saves keep their ring size, and stale keys are dropped. `clampStyle` keeps the rules: arms shorter than the radius (and short enough for the smallest center mark), the center mark shrunk to stay `separation` clear of the shape, gauge spans 40–120° (`SPAN_LIMITS`: 60° always clear at top and bottom), the outer circle at least `LAYER_GAP` (3 px) outside the reticle, pushed out as it grows. Sixteen `RETICLE_PRESETS`.
- **Reticles** (`reticleGeometry`, new, pure): outer shapes none, ring, four arcs, corner brackets, gap cross, T-cross; center marks none, dot, cross, gap cross, gap cross + square, caret, chevron, diamond; as lines, arcs, circles and polylines that `Crosshair` strokes. Tests: every shape and mark at four sizes stays in its circle and keeps the separation.
- **Rounds** (`ringGeometry.pipLayout`): never past their stretch (a side's arc span; between the slashes at the bottom). Too many pack tighter, down to 0.6 px apart (`MIN_PIP_GAP`), then shrink by the least needed; each `PipSpot` carries its drawn size.
- **Editor**: a fold-out (`<details>`), closed by default, open state remembered; a preset select (shows "Custom" once edited), shape and center selects, sliders grouped Reticle (inner circle) / Indicators (outer circle) / Marks, grayed out when the choice doesn't use them.

## 2026-12-14 · P8: full-ring crosshair and crosshair editor (branch `p8-crosshair-editor`)

- Brendan (P7d check-in): the crosshair felt too integrated. Make it a full circle, put every weapon indicator outside it at the distance the magazine pips were, and make it customizable in the game; the swarm's segments should each be fully enclosed. Picked: the editor in the weapon picker (L); edit ring, gauges and marks (not colors); keep the slashes, on the outer layer.
- **Look as data** (`ui/crosshairStyle`): `CrosshairStyle` (ring radius and width; gauge distance, width, length, circle size and spacing, gap, even spacing; center mark, barrel mark, slashes) with `DEFAULT_CROSSHAIR` (ring 13 px, gauges at 19 px). `NUMBER_SPECS` is the one list of sliders and ranges; `parseStyle` fills missing parts with defaults and clamps, so old or hand-edited settings can't break it. Tested.
- **Geometry** (`ringGeometry`): every function takes a `ringLayout(style)`; with even spacing on, the gap is solved by bisection so arc end → slash → mine → mine all match for any sizes (tests check four styles).
- **Crosshair**: a full ring; arcs, rounds, slashes and mines on the outer layer; the swarm's salvos are enclosed bands (outlined, filled once loaded, `sectorPath`); `setStyle` rebuilds it live.
- **Editor** (`ui/CrosshairEditor`, in `WeaponPicker.addSection`; the picker now scrolls if taller than the window): sliders, center and barrel selects, slashes and even-spacing checkboxes (the gap slider is off while even spacing solves it), "Reset to default", "Copy settings" (JSON). Changes save to localStorage and apply everywhere (T-161).

## 2026-12-14 · P7d: crosshair even spacing, salvo segments, barrel cross, one reloading color (branch `p7d-crosshair-even`)

- Brendan (P7c check-in): the barrel marker a cross, always shown; the separators not right and the bottom gap bigger than the top; the swarm as three curved segments, one per salvo, empty until loaded; one reloading color everywhere (the HUD swarm's). Picked slashes that continue the arcs' bottom ends outward, and asked that nothing overlap a slash and every gap around them be even.
- **Geometry** (`ringGeometry`, rewritten): level arcs (equal top and bottom gaps). One `RING.gap` (2.76 px) between every neighbour: arc end → slash, slash → nearest mine, mine → mine (solved so three mines come out even), and a magazine's bottom pip → its slash; magazine pips anchored there and going up the side, 6.2 px apart, so six still fit. All pips one size (radius 1.5, outline 0.8). Tests measure every gap (within 0.15 px).
- **Swarm**: its arc cut into three segments (`segmentSpans`, square ends, the same gap between), full once a whole salvo is loaded, orange while armed (`ChargeGauge.groupSize`).
- **Barrel**: a small cross, always shown (was a dot, hidden near the aim).
- **Reloading color**: #8a7a55 (the pips') for the crosshair's reload arcs and the HUD's reload bar (was #c9b27a).

## 2026-12-14 · P7c: crosshair refinements (branch `p7c-crosshair-refine`)

- Brendan (P7b check-in): keep the split ring and refine it. The center mark looked wrong, with a white circle under it; it looked bottom-heavy; separators wanted between the side gauges and the utility; reloading pips should be empty then filled, not a clock; cannon reload in the HUD's colors, no white; the swarm as 18 short ticks to start.
- The white circle was the **barrel dot** sitting under the center whenever the turret was on target: it now hides within 5 px of the aim. **No center mark**: the split ring frames the aim point.
- **Balance**: both side arcs are raised 6° (`RING.lift`), widening the bottom gap; the utility pips sit just under it (17 px out, radius 1.5 px, 5.6 px apart; were 19 px) between two **diagonal separators** (`separatorAngles`: 5° inside the gap's ends, 16–20 px out). The gap is too narrow for them on the ring itself once the arcs' rounded ends take their room; tests check the clearances.
- **Pips**: loaded or not (`pips: boolean[]`): an outline until a round is loaded, then filled; HUD cream, orange while armed. The clock wedge is gone.
- **Reload arcs**: the HUD reload bar's colors, tan (#c9b27a) while filling and cream (#e8d9a0) once ready; the white flash is gone; the mortar's still gray while moving.
- **Swarm**: more rounds than fit as circles become short radial ticks along the whole arc (`tickAngles`; `shape: 'tick'`), one row.
- Tests: geometry clearances (pips vs separators, separators vs arc ends), ticks, loaded/empty pips, the swarm's tick shape.

## 2026-12-14 · P7b: crosshair gauge fixes (branch `p7b-crosshair-fixes`)

- Brendan (P7 check-in): heat arc reads well and the blink is good; but the pips overlapped (mines and magazines), the center looked wrong, the pod and swarm shouldn't be a plain bar, and no fading when unused.
- **Pips**: were spaced in degrees (17° on a 13 px ring: under 4 px between centers, for 6 px circles), so they overlapped, and a six-round magazine crowded the arc. Now `pipLayout` spaces them 6.5 px apart on their own ring (19 px) just outside the arcs, as many per row as fit, further rows 5 px out (the swarm's 18 rounds: three rows of six); pip radius 1.7 px.
- **Rocket pod and swarm**: their rounds are pips; the ones the release will fire turn orange while the trigger is held (Brendan's pick). T-160 now covers only the railgun's charge and energy weapons.
- **No fading**: every gauge is always fully visible; the empty part of an arc stays a faint track. A side with no weapon, or one shown as pips, is a plain cream arc.
- **Center**: a small cross, 6 px, on a dark edge (Brendan's pick), instead of the dot.
- Tests: pips never touch and sit outside the ring; six in one row inside the span; the swarm's three rows; pod pips carry armed rounds; the railgun's charge stays a placeholder arc.

## 2026-12-14 · P7: crosshair weapon gauges (branch `p7-crosshair-gauges`)

- Brendan: see your weapons' state at the crosshair; on a round crosshair the indicators should follow its curve; pips as small plain circles. Picked a split ring, gauges by trigger (secondary left, primary right, utility below), dim when ready, arcs of about 110° each to start.
- **Logic** (`ui/crosshairGauges.ts`, pure): `hudState`'s gauges → one per side (the first weapon on each trigger). Heat: an arc filling with heat, the HUD bar's colors (`heatColor`), a re-arm tick, blinking red when overheated. Reload: an arc that empties on firing and refills, white for 0.15 s as it comes ready, gray while a planted weapon can't fire (the mortar moving). Magazine and stock: pips. Charge and volley (pod, swarm, railgun's charge) and energy (laser, plasma): a plain dim arc for now (T-160). Each dims when full or ready. `ChargeGauge` gained `source` so magazines and stock can be told from charge and volley.
- **Geometry** (`ui/ringGeometry.ts`, pure): `RING` (radius 13 px, 110° per side, pip radius 2.2 px), side spans from their bottom ends, arc paths, pip angles (evenly spread, at most 17° apart, so a few bunch in the middle), clock wedges for refilling pips.
- **Drawing** (`ui/Crosshair`): an SVG ring of the two arcs on a dark edge, a center dot, the pips; all fading by color alpha (Safari). A side with no weapon is a plain dim arc. Shown with the mouse and the pad. The barrel dot is unchanged.
- Tests: the slice loadout's sides and kinds; dim vs bright; heat tick and alert; the mortar blocked; magazine pips vs the charge placeholder; one gauge per trigger; heat colors match the HUD; ring geometry.

## 2026-12-13 · P6g: damage smoke as one plume (branch `p6g-smoke-plumes`)

- Brendan (P6f check-in): height and gray right, but the smoke came out in disparate patches; it should be a cohesive plume.
- Cause: puffs fired by chance each frame (clumps and gaps), two or three at a time, in a wide cone.
- Now one puff at a time (heavy: two) on a steady beat (`steadyPuffs`, pure: owed fractions carried per tank, `Renderer.smokeOwed`), 8 → 14 puffs/s, in a narrow cone (spread 0.3–0.35, was 0.75–0.8), starting a little bigger (0.2–0.32 u) and growing about 6×, so each overlaps the last and they join into one column.
- Tests: puffs come evenly spaced; a long frame owes several.

## 2026-12-13 · P6f: damage smoke billows higher and lingers (branch `p6f-taller-smoke`)

- Brendan (P6e check-in): vents right, mid-gray reads as light damage; the smoke should billow higher (it vanished soon after appearing) and the light gray be a little darker.
- Puffs live 2.1–2.8 s (heavy 2.3–3 s; were ≤ 1.5), keep 30% of their launch speed instead of 15%, rise on stronger lift (0.8–0.9) and grow about 7×. The light smoke is darker (0.27 → 0.4). Since puffs live about twice as long, light and heavy smoke emit 3 → 6 bursts/s (were 5 → 10), keeping the density. The effects test allows these two up to 3 s (T-159), every other effect still 1.5 s.

## 2026-12-13 · P6e: damage smoke billows from the vents (branch `p6e-billowing-smoke`)

- Brendan: the smoke didn't billow, and seemed to come up through the metal rather than the engine vents.
- Cause: puffs 0.35–0.5 u across were born at vent height (0.75 u) anywhere over the rear deck, so half of each started inside the hull; they grew only 2.4× and rose at a steady speed.
- Now they come from the vent block (`DAMAGE_DECK`: 0.38 × hull length behind center, ±0.26 u across, ±0.1 u fore and aft, at 0.82 u, just above the grille), start small (0.12–0.24 u), pop out at 0.9–1.8 u/s in a wide cone, then drag down to 30% of that speed by a third of their life (`speedCurve`) while growing about 6× and rising on gentle lift. Light smoke 2 puffs per burst, heavy 3. Embers stay just above the deck.

## 2026-12-13 · P6d: damage stage and aim line tuning (branch `p6d-damage-tuning`)

- Brendan (P6c check-in): black smoke reads well; the light-damage gray was too light, the sparks not visible enough, the aim line's gray now too dark.
- Light-damage smoke mid-gray (0.36 → 0.52, alpha 0.5). Sparks get their own effect, `damageSparks`: the same small size as an impact's, but 9 per burst living 0.25–0.5 s (the impact sparks they reused lived 0.08–0.2 s, gone before you saw them); 6 → 12 bursts/s below a quarter. Aim line gray `rgba(125, 125, 125, 0.62)`, between the last two.

## 2026-12-13 · P6c: damage stages told apart, darker gray on the aim line (branch `p6c-damage-stages`)

- Brendan (P6b check-in): the 50% and 25% stages still looked alike; make the smoke light gray vs thick black, and more sparks (not bigger ones) from more of the body, not just the rear. The aim line's gray past obstacles a little darker.
- **Smoke**: below half, light gray (`damageSmoke` recolored); below a quarter, thick black (`damageSmokeHeavy`: two bigger, denser puffs per burst; `DAMAGE_LOOK.heavySmokeBelow`, `DamageEffects.heavySmoke`).
- **Sparks** below a quarter: 5 → 10/s (were 1.5 → 3.5), the same small size, from random points over 90% of the hull's footprint instead of the engine deck.
- **Aim line** gray: `rgba(95, 95, 95, 0.7)` (was 150, 0.55).
- Tests: the smoke turns heavy below a quarter.

## 2026-12-13 · P6b: aim line refinements, lob lock past cover, clearer damage stages (branch `p6b-aim-line`)

- Brendan (P6 check-in): the whole line dotted, gray past an obstruction; the crosshair on top of the line; lob arcs sometimes didn't match the shell; two lines at once need telling apart, and more weapons later; the mortar couldn't lock on an enemy behind cover; damage stages not clear enough.
- **Lines** (`aimLinePlan`, pure): one straight line shared by all direct-fire guns, plus one arc per lobbed weapon; placing weapons (mines, sentries, barricades, smoke) get none, so never more than one per trigger. With two or more, each is tagged mid-line with its trigger's button (`padButtonName`: "RT LT", "X"). All dotted cream on a dark edge; past the first obstacle (or past where a lob comes down short of the crosshair) gray. The aim line is built before the crosshair, so the crosshair draws on top.
- **Arcs match the shell**: `Simulation.lobPreview(vehicle, mount, aimPoint)` runs the same landing as a fired shell (`planLob`, split out of `arcLaunch`: launch point and facing, range, walls, cover it can't clear) without the random scatter and without touching the `Rng`; `arcPoints` samples it with the sim's `arcHeight`. Before, the arc was drawn toward the aim point, while the shell flies along the turret and stops at cover.
- **Lob lock** (T-158): with nothing visible to lock and a lobbed weapon fitted, enemies behind cover in the assist cone and within its range are locked too.
- **Damage stages** start clearly visible: smoke 5 → 10/s below half, sparks 1.5 → 3.5/s and smolder 6 → 12/s below a quarter (were 1.2, 0.5, 2).
- **Mouse play gets the aim lines too** (Brendan): to the cursor, tagged LMB / RMB / E; no lock or range on the mouse.
- **Mortar HUD**: "Stop to fire" → "Can't fire: moving" (Brendan).
- Tests: `lobPreview` lands where a real shell does, in the open and against a pillar's near face; `aimLinePlan`; `arcPoints`; `padButtonName`.

## 2026-12-13 · P6: pad aim (crosshair, aim line, range) and follow-ups (branch `p6-pad-aim`)

- Brendan (`plans/playtest-fixes.md` D6): pad aim was hard, and launchers, the swarm and the flame projector had no way to set distance.
- **Crosshair** (pad): on the aim-assist target when one is locked (`assistTarget`, pure: the visible enemy nearest the aim line in the 8° / 22 u cone), otherwise at the **pad range** out along the stick, stopped 0.5 u inside the walls (`rangedAimPoint`, `app/padAim.ts`). Replaces M5-8's "first thing the line touches", which jumped around.
- **Range**: `PadRange` (pure), D-pad up/down in 2 u steps, 4–18 u, starting at 8, kept across the run (`PAD_RANGE` in bindings). It goes to the sim as the stick aim's `distance`, so lobbed weapons land there; shown as "10 u" beside the crosshair for 1.2 s after it changes.
- **Lock**: a locked enemy makes the aim a point on it, so lobs land on it; the pull (`aimAssistTurn`) is unchanged. `?assist=off` turns off both.
- **Aim line** (`ui/AimLine`, SVG): from the primary gun's muzzle, solid to the first thing a shot would hit (`firstHitPoint` from the turret pivot; not when that's the locked enemy), dotted on to the crosshair; with a lobbed weapon fitted, a dotted arc to where it lands (`lobArc`; a sketch, T-157). Pad only.
- **Summary**: the accuracy line drops "N hits ·" (Brendan: the landed count says it): "12 / 20 shots landed (60%)".
- **HUD over your tank** (Brendan): the bottom-left panel fades to 25% while the player's tank is within 45 px of it (`coversPoint`, pure; `Hud.revealTank`). Static element, so a CSS opacity transition (the Safari stale-paint rule is about moving overlays).
- **Barrel glow still too white** (Brendan): the glow adds to the lit steel, so red and green both clipped and blue sat near 0.8. Top stop now (1, 0.62, 0.12), 0.85 stop (1, 0.42, 0.06), and the barrel's own steel dims to a fifth at full heat (`heatDim`; each gun gets its own color copy, since the palette's is shared).
- Tests: `PadRange`, `assistTarget`, `rangedAimPoint`, `lobArc`, stick distance in `intentToCommand`, `coversPoint`, `heatDim`, accuracy format.

## 2026-12-13 · P5: enemy damage stages and a brief health bar (branch `p5-damage-stages`)

- Brendan (`plans/playtest-fixes.md` D5): show enemy health on the tank, plus a thin bar for ~2 s after each hit, enemies only; no always-on bars.
- **Damage stages** (`damageEffects`, pure, `render/views/tank/damageLook.ts`): below half health an enemy's engine deck (0.3 of its length behind center) puffs dark smoke, from 1.2 to 7 puffs/s as health falls; below a quarter it also spits small sparks (0.5 → 2.5/s) and smolders with drifting embers (2 → 9/s). Each starts gently at its threshold, so a tank never jumps from clean to smoking. `Renderer.drawDamagedTanks`, every non-player tank except sentries; cosmetic `Math.random` (T-150). New effects `damageSmoke` (from the missile smoke's look, under the 1.5 s life rule) and `damageEmbers`.
- **Brief bar** (`briefBarAlpha`, `ui/briefBar.ts`): every `Hit` restarts a vehicle's timer (`HealthOverlay.noteHit`); the bar shows fully for 1.6 s, then fades over 0.4 s by its colors' alpha (no `opacity`: Safari stale paint). Only enemies are passed in; damage numbers unchanged. `?hp=off` still hides both.
- Tests: thresholds and ramps of the stages; the bar's hold and fade.

## 2026-12-13 · P1–P4 follow-ups (branch `p-followups-1`)

- Brendan (check-in): insurgents at 50 felt too weak → **60 health**, rear stays ×1.5 (light cannon: front 4, side 3, rear 2 hits; MG 20 side hits). Barrel glow's top was **too white** → the last stop is yellow-hot (1, 0.76, 0.38). Planks look great but **too few** → 14 planks and 12 splinters (pool 156). Deployables in the summary **always show kills**, even 0 ("2 used · 0 kills").
- Tests updated: MG hits to kill, the glow's top color, the deployable format.

## 2026-12-13 · P4: deployables in the run summary (branch `p4-deployable-stats`)

- Brendan (playtest): the summary's sentry and mine layer stats were odd. A mine's blast had no shot behind it, so each blast hit counted as a landed shot too ("3 hits · 3 / 1 landed (300%)"); a sentry's hits weren't counted at all (T-154).
- `RunStats` now counts deployables (a weapon that fits only the utility slot, `isDeployableName`) apart: **used**, **damage** and **kills** of what they placed (`DeployableStats`; summary row "3 used · 64 damage · 1 kill", damage and kills shown once there are any). A sentry's hits are credited to its owner under its deployer, kills included in the run's total; hits on your own sentry don't count. `SentryDeployed` carries the deployer's name (`weapon`). Guns keep the accuracy row.
- Tests: a mine's uses, damage and kill with no accuracy; a sentry's hits credited, hits on it ignored; the format; the sim's `SentryDeployed` names its deployer.

## 2026-12-13 · P3: crates break into planks (branch `p3-crate-planks`)

- Brendan (playtest): a broken crate threw small cubes that looked like tiny crates. `CrateChunks` now throws 7 planks (0.55–1 u long) and 6 splinters (short thin slats), each a unit box scaled to its size, in one of three wood tones (the crate's, a lighter fresh-cut and a darker one). They tumble and bounce once as before, then ease over 0.2 s into lying flat along the way they point (`lyingFlat`, the casings' settle with `settleEase`), so a long board never rests tilted into the floor; then they lie and fade. Pool 36 → 78. `CRATE_CHUNKS` data in `effects.ts`.
- Render-only; check in play.

## 2026-12-13 · P2: heat bar warms sooner, smooth barrel heat glow (branch `p2-heat-readability`)

- Brendan (`plans/playtest-fixes.md` D2): the heat bar should warm sooner, and heat-limited barrels should glow from their own color through red to white-hot and back, gradually, no abrupt changes.
- **Heat bar:** the gradient (revealed from the left as heat rises) is yellow by 25%, orange by 50% and red from 75% (was 40%, 70%, 100%).
- **Barrel glow:** `heatGlow` had a step: nothing below a quarter heat, then dull red at once. Now a ramp of color stops (none → dull red at 35% → red-orange at 60% → orange-yellow at 85% → white-hot at full), blended linearly, so it starts glowing as soon as the gun heats and cools back down the same ramp. Every heat-limited gun (MG, heavy MG, chain gun, flamethrower nozzle, sentry gun) uses it.
- Tests: none cold, red when warm, near-white at full; across 1000 steps no channel jumps more than 0.01 and none ever dims as heat rises.

## 2026-12-13 · P1: insurgents 50 health, rear armor ×1.5 (branch `p1-insurgent-health`)

- Brendan (`plans/playtest-fixes.md` D1): insurgents 50 health (was 60) and rear ×1.5 (was ×1.25). The armor profile is shared (GDD §3, §5), so the player's rear is ×1.5 too: an insurgent shell there now deals 18 (was 15). With the light cannon: front 4 hits, side 2, rear 2 (37.5 each, three-quarters of a fresh insurgent); the MG alone needs 17 side hits. GDD §3, §5 updated.
- Tests: mechanics tests that shot at the real insurgent (damage, projectile hit, point-blank clearance) now shoot at a pinned target, so retuning can't change what they check; the GDD tuning tests (multipliers, MG hits to kill) updated to the new numbers.

## 2026-12-13 · Walker spike wrap-up: playground switch, slice gets the light cannon and mines (branch `spike/walker`, merged to `main`)

- Brendan's picks (`plans/spike-wrapup.md`): merge the whole spike behind a switch; the light cannon becomes the slice's main gun; mines join the slice; the walker is finished later on its own branch.
- **ADR-0007:** post-slice content lives on `main` behind `?arsenal=on` (dev panel "Playground"). Off, the game is the slice: the player tank's fixed loadout (light cannon, MG, mine layer), no weapon picker, the tank only. `main.ts` builds the `WeaponPicker` only with it on; `readDebugParams` falls back to the tank for `?chassis=walker` without it and warns. ADR-0006 confirmed.
- **GDD:** §4 weapons table now light cannon (25, 0.9 s, 80 u/s), MG, mine layer (40 splash over 2.6 u, 3 charges × 30 s, at most 4 on the field); controls row "Drop a mine (utility)"; HUD mine pips; AI avoids mines it sees; §10 names the playground as out of scope. **The one-shot rear kill is gone** (rear is now 2 hits on a 60-health insurgent): flagged for the M7 balance pass.
- Architecture: a playground note under §1 and `?arsenal=on` in the debug params. `spike-walker.md` closed out (steps 2–3 continue on `spike/walker-legs`).
- Tests: `?chassis=walker` without the playground falls back to the tank with a warning; the full-options parse includes `arsenal=on`; the dev-panel options test pairs `chassis` with it.

## 2026-12-12 · Walker spike · Barricade: blasts hurt it, no smoke (branch `spike/walker`)

- Brendan (playtest): the wear stages and the burst on each drop read clearly; **no smoke** (steel doesn't smoke); keep flames and napalm off it, but **blast splash should hurt it**. The sentry's existing hit flash is fine.
- `blast` now damages barricades too: falloff splash measured to the box's nearest point (`closestPointOnHull`), if a thin line from the blast reaches it (`lineReaches`, now taking any entity; tanks don't shield it, other cover does). A direct hit's own blast spares the barricade it hit (as it spares a struck tank), so it isn't counted twice. Mine blasts count too. T-155 narrowed to flames and napalm.
- `BARRICADE_WEAR` drops smoke; battered keeps the darker tint and knocked panels, wrecked adds the spits of sparks.
- Test: a grenade lobbed over it, landing 1 u past its far face, takes splash off it (less than full); fails without the change.

## 2026-12-11 · Walker spike · Barricade wear in steps (branch `spike/walker`)

- Brendan (playtest): placement ahead, the obstructed message, 150 health, blocking your own shots, the raise, the hit flash and the destroyed effect (for now) all good; **the wear didn't read**. The smooth darkening is replaced by **three stages** (`wearStage`: fresh above 2/3 health, battered above 1/3, wrecked below; `BARRICADE_WEAR` as data): each drop bursts sparks and grit along it; battered, it is clearly darker, its panels knocked back and askew, and it smokes; wrecked, darker still, leaning further, smoking harder and spitting sparks (`Renderer.drawWornCover`, cosmetic `Math.random`, T-150).
- Brendan asked for a hit flash on the sentry: it already had one (`SentryView.hitFlash`, the tanks' flash, on every non-continuous `Hit`), so no change.
- Tests: the stage thresholds, and each stage darker, more askew and smokier than the last.

## 2026-12-11 · Walker spike · Barricade (branch `spike/walker`)

- Brendan's picks: placed **ahead, square to the turret's aim**; **3 u wide, crate height**, so direct shots stop on it (yours too) and lobbed ones clear it; **150 health, any shot wears it down**. No time limit (he didn't pick one); 1 charge back after 60 s and one at a time, like the other deployables (my defaults; not asked separately).
- `BARRICADE_DEPLOYER` (picker utility slot, "Barricade"), `WeaponDef.barricade` (`BarricadeDeployDef`: width 3, depth 0.5, health 150, gap 0.5). The barricade is a `Prop` (kind `barricade`, `PROP_HEIGHT` 1.1) with the new optional `health` and `owner` (`PropExtras`); not `destructible`, so the cannon doesn't one-shot it and the gauss gun doesn't pierce it.
- `barricadeSpot` (pure): from the turret pivot along its heading, past the hull's corners and the longest barrel plus the gap; a 0.5 u circle swept to the center, then out to each end, must touch nothing. The sim's sweep test ignores the tank and looks past its own old barricade, which is replaced. Blocked: aborted like the sentry (`DeployBlocked`, "Barricade deployment obstructed").
- Damage: a projectile's direct hit (`weapon.damage × damageScale`, no armor faces) and a beam's tick come off its health (`BarricadeHit`); at 0 it is removed. Placing, replacing (`BarricadeLowered`) and destroying it mark the nav grid stale, so tanks path round it and its cells reopen. Sight and shots need nothing new: it's a physics box like a crate. Splash and flames don't hurt it (T-155).
- `BarricadeView`: a dark base rail and three steel panels with a yellow stripe, braced behind, lying flat toward the tank and swinging up one after another with a small overshoot (`panelRaise`, pure, ~0.4 s; the sim box blocks at once, T-156); darkens toward scorched with lost health (`barricadeWear`), flashes white when hit. Dust along its base when placed or replaced; sparks, smoke and dust along it when shot down. Damage numbers show on the health overlay; no health bar (vehicles only).
- Tests: placed ahead past the barrel, follows the turret not the hull, aborted when blocked, stops your own cannon shot (damage off the barricade, none on the enemy behind it), blocks sight and closes its nav cells, removed at 0 with cells reopened, a new one replaces the old in the same spot (fails without the look-past). Render: raise and wear math.

## 2026-12-11 · Walker spike · EMP knocks out sentries (branch `spike/walker`)

- Brendan: the EMP should affect the sentry, effects included, its light off like the mines'. `empBurst` spared every vehicle of the thrower's side; now it spares only tanks: sentries, like mines, are knocked out whoever's EMP it is. The disabled effects already covered any vehicle (arcs and crackle sized to the hull, bolts at tank height); `SentryView` now keeps the lamp dark while disabled. Test: your own EMP knocks out your sentry (it stops firing, its turret freezes), your tank is spared.

## 2026-12-11 · Walker spike · Sentry setup 1 s (branch `spike/walker`)

- Brendan: the deployment should last a full second before it can shoot. `SENTRY_AI.setupSeconds` 0.6 → 1; the unfold stretches with it (it follows the sim's setup time).

## 2026-12-11 · Walker spike · Sentry: dropped behind, aborts when blocked, unfolds (branch `spike/walker`)

- Brendan (playtest): placement depended on obstacles, so it was unpredictable, and dropping in front got in the way of driving; it just popped into existence; when obstructed, abort and say so. Picks: always behind; lands folded and unfolds; ready only once unfolded (~0.6 s); keep 60 health.
- `sentrySpot` now checks only behind the hull. `Vehicle.fireWeapons` takes `mayFire(mount)`, asked only of a weapon that would fire now; the sim refuses a sentry deployer with no room, so no limiter advances and the charge is kept (resolves T-153). The refused press emits `DeployBlocked` once and stays refused until the trigger is released, so it never goes off on its own later. `Toast` (`src/ui`) shows "Sentry deployment obstructed" for 1.6 s, fading by color.
- `SentryAiDef.setupSeconds` (0.6): the controller returns idle until then (turret still, gun silent) and exposes `setupDone` / `setupTicks`, so `SentryView` unfolds in step with the sim (`sentryPose`, pure: drops folded 0–20%, legs swing down and out and lift the body once the feet touch, 20–75%, turret rises, lamp lights at 90%). The scale pop is gone.
- Tests: placed behind; blocked → `DeployBlocked` once, nothing placed, then placed after release and a new press once clear; idle while unfolding, firing after; the other sentry tests moved to the rear; `sentryPose` drop, final stance, monotonic rise.

## 2026-12-11 · Walker spike · Overlay stale paint: swarm lock box, damage numbers (branch `spike/walker`)

- Brendan: holding a swarm lock while driving left a trail of lock boxes on screen; he wondered whether the floating thin marks were the same thing. Likely yes, the Safari stale-paint family (M3-6, M4-5d): the lock box's corners had a CSS `drop-shadow` filter and moved every frame. Now one SVG per box, its glow a wider, faint copy of the lines (as the fire warning's since M4-5d).
- Second suspect for the thin marks: the floating damage numbers (on by default in the sandbox, `?hp=`), which moved every frame while fading by `opacity`, with a blurred text shadow. They now fade by their colors' alpha with a hard outline, and the bars' labels lose their blur too. The tread-mark `disableDepthWrite` change stays.
- Not reproducible here (no headless Safari); Brendan to confirm.

## 2026-12-11 · Walker spike · Sentry lamp: even blink, red on target (branch `spike/walker`)

- Brendan: the end-of-life blink was wonky; make it regular, speeding up; and red while locked on. The blink was `rate × age`, so each rise in rate jumped its phase. `SentryLamp` now keeps its own phase, advanced by the current rate (1.5 → 6 Hz over the last 5 s), so the intervals shorten evenly. The lamp is red whenever the sentry is aiming at an enemy (its command has an aim point), green otherwise; the blink applies to both. Tests: steady, blinking, shortening intervals, rates.

## 2026-12-11 · Walker spike · Fix: sandbox respawn froze the game (branch `spike/walker`)

- Brendan: after dying in the sandbox, the game froze. `PlayerRespawn` rebuilt the tank with `createVehicle` and the last-fitted loadout, but the weapon picker skips the size check (any weapon on any hardpoint), so the factory's check threw inside the tick, every tick, after a mismatched pick (a small gun on the main mount, a large one on the coax). Now it builds the tank from its def and refits the picked weapons, as the picker does. Regression test: respawn with a machine gun on the main mount.

## 2026-12-11 · Walker spike · Sentry turret (branch `spike/walker`)

- Brendan's picks (questionnaire): 20 s life, 60 s recharge, light MG, can't be pushed, enemies shoot it, needs line of sight; smaller than a tank, on legs, with a small swiveling single-barrel turret. Later it could carry other guns (a light missile battery).
- Sim: the sentry is a `Vehicle` from a def (`SENTRY`, in `defs/weapons.ts` beside its deployer, since `vehicles.ts` imports that file), not a new entity type. New pieces, each behind an existing extension point: `StaticLocomotion` (`kind: 'static'`, zero velocity), `SentryController` (aims at the nearest enemy it can see within 16 u, fires within 3°, holds if an ally is in the line; `SENTRY_AI`), `Lifetime` on `Vehicle` (`VehicleDef.lifetime`; tanks have none). `SENTRY_DEPLOYER` (`WeaponDef.sentry`, utility, `semi` + `stock` 1 × 60 s) places it via `sentrySpot`: ahead of the hull, else behind, right, left, wherever a sentry-sized circle swept out from the tank's center touches nothing (T-153). One each: placing another shuts the old one down. Events `SentryDeployed`, `VehicleExpired` (time up: removed with no `Hit`, so no explosion).
- Can't be pushed: `VehicleBodySpec.anchored` (new optional field on the `PhysicsWorld` spec) makes a static-locomotion vehicle's body kinematic in Rapier, so tanks stop against it like a pillar and knockback has nothing to move.
- Enemies shoot it with no AI change: `nearestHostile` already picks the closest vehicle of another side, so it draws fire when it's nearer than you. Friendly fire is on, as for tanks: your own shots can hit it (T-154).
- Render: `SentryView` (three splayed legs with foot pads, a hub, a turret block with the MG barrel at tracer height, recoil, heat glow, hit flash) unfolds as it's set down (`deployScale`) with a puff of dust; its green lamp blinks faster over the last quarter of its life (`sentryLamp`). Destroyed: a small blast instead of a tank's explosion; shut down: sparks and smoke. No silhouette. Picker: "Sentry turret" in the utility slot.
- Tests: placement (ahead; behind when cover blocks), expiry at 20 s without a `Hit`, can't be pushed, shoots a visible enemy in range, holds fire out of range / behind cover / with its owner in the way, an AI enemy shoots it when it's nearer, charges, one at a time; `Lifetime`, lamp and unfold math.

## 2026-12-11 · Walker spike · Sandbox player respawn (branch `spike/walker`)

- Brendan: an option to respawn the player tank in the sandbox. `?respawn=` (dev panel "Respawn player", Game group, on by default): `PlayerRespawn`, a debug `GameMode` like `DummyRange`, adds a new player tank at the start 2 s after yours is destroyed, once the spot is clear, with the weapons last fitted (picker choices survive). `ModeGroup` runs it alongside the dummies; `spotIsClear` is shared with `DummyRange`. `GameSession.playerTank` is now a getter that follows the current tank (camera, HUD, picker). Tests: respawn timing and place, loadout kept; params.

## 2026-12-11 · Walker spike · Flame projector back to globs, thinner and closer (branch `spike/walker`)

- Brendan: unsure about the joined stream; back to the original look (two flame puffs per droplet), thinner still (0.12–0.18 u, was 0.2–0.3 originally) and with the globs closer together: `streamSpots` now adds one glob halfway between each droplet and the next its tank fired (within 0.8 u). The breakup shape (`StreamShape`) is gone.

## 2026-12-11 · Walker spike · Flame stream breaks up; EMP 60 s (branch `spike/walker`)

- **Flame projector stream** (Brendan: it looked glued together when swept, not sprayed; tight at the nozzle, drops separating the farther it goes): `streamSpots` now takes a `StreamShape`. Joins only within 0.6 u (was 1.5), so a sweep pulls the stream apart; and each droplet's join shrinks with its progress along the arc, from 5% to 60% (a steady per-droplet jitter of ±0.06 so it doesn't end in a line), past which they are separate drops falling to the ground. First tried solid to a third, then drops; Brendan preferred the gradual option before playing it. Tests updated.
- **EMP launcher** 1 charge, back after **60 s** (was 15; Brendan: no spamming deployables).

## 2026-12-11 · Walker spike · Longer deployable recharges; flame projector stream (branch `spike/walker`)

- Brendan: mine layer **3 charges, 30 s each** (was 4 × 15 s); smoke launcher **1 charge, 60 s** (was 15 s). Tests updated (mines, smoke, HUD pips).
- **Flame projector stream** (Brendan: a stream of burning fuel, not a train of globs; then slightly thinner): `streamSpots` (pure, tested) fills the line between each droplet and the next its tank fired, every 0.1 u (not across gaps over 1.5 u, never between tanks), so the `fuelStream` flames run continuously; one puff per spot, 0.14–0.21 u (was 2 per droplet, 0.2–0.3).
- Logged follow-ups: smoke fade flicker still there (Brendan); burning tanks need a clearer look (cosmetics pass).

## 2026-12-11 · Walker spike · American spelling sweep (branch `spike/walker`)

- Brendan: American spelling everywhere. Renamed across code, tests and docs (101 files): `colour` → `color` (fields such as `EffectDef.color`, `colorOf`, `COLORS`), `centre` → `center` (`NavGrid.centerOf`), `grey` → `gray`, `behaviour`, `armour`, `neighbour`, `licence`, `-ised` → `-ized`, `modelled`/`travelled`/`labelled` → single l, `centred` → `centered`. No behavior change: all checks pass unchanged. ADRs got spelling-only edits; their decisions are untouched.

## 2026-12-11 · Walker spike · Deployable recharges; smoke fade splotches; tread decals (branch `spike/walker`)

- **Recharges** (Brendan): smoke launcher 1 charge, back after 15 s (was 2 × 10 s), like the EMP; mine layer 4 charges, 15 s each (was 6 s). Tests updated.
- **Smoke fading:** Brendan saw circles fading out and back fast while it thinned, like see-through cut-outs. Cause: emission tapered with strength, so sparse new puffs popped in at full opacity and faded on their own. Now emission stops once strength < 0.6 and the puffs out fade together; each puff also fades in over its first 8%.
- **Floating thin marks** (Brendan: tiny thin vertical marks, usually by enemies, drawn over everything, then gone): likely cause, not confirmed in the browser: `TreadMarks` (see-through decals) wrote depth, and a tank's lowest edge sits below the prints, so the cover silhouette (which draws where something is in front) could show as slivers. Decals no longer write depth. Brendan to confirm.

## 2026-12-10 · Walker spike · Smoke screen, sixth pass (branch `spike/walker`)

- Brendan: canister, burst, speed and color good; outline good enough; enemies still faintly visible in it, and it should hold longer. Puffs 0.68 → 0.8 alpha, 120 → 150/s; the screen lasts 11 s (was 9), so 7.5 s at full thickness before it thins over 3.5 s.
- Brendan wants American spelling everywhere (noted; existing British spellings like `color` remain in the code until a sweep).

## 2026-12-10 · Walker spike · Smoke screen, fifth pass (branch `spike/walker`)

- Brendan: looks like smoke, fades nicely; but forms too slowly and thinly, a little dark; wanted a canister rising with the smoke coming from it; the outline snapped on and off for the whole tank.
- `SmokeCanisters`: a pooled tumbling cylinder thrown from the turret top to 3 u over 0.35 s; at the top the air burst (`smokeBurst`, now 50 puffs, faster, lighter). Screen emission waits for it, then spreads over 0.35 s (was 0.8) at 120/s (was 70); puffs lighter gray (0.6) at 0.68 alpha (was 0.46 at 0.5), a little bigger.
- Outline: `GameSession.outlinedInSmoke` now gives 0 … 1 (full 2.5 u inside a screen's edge plus 1 u margin; the sim radius shrinks as it thins), and the outline's alpha follows it. A per-pixel edge like cover's isn't possible: smoke writes no depth.
- Brendan offered to shelve the smoke screen if it proves too hard; this pass is the attempt before deciding.

## 2026-12-10 · Walker spike · Smoke screen, fourth pass (branch `spike/walker`)

- Brendan: the third pass was "wayyy worse", wonky, and didn't look like the smoke used elsewhere (shell trails). Back to particles in that style: the thin-instanced sheets, the `billow` texture and the wisps are gone.
- `smokeScreen` scatter: the `smoke` texture, mid gray at 0.5 alpha, full from birth, held to 35% of life, then fading (as other smoke); 1.3–1.8 u growing ×2.1, 2.2–3 s; `SmokeScreens` emits 70/s × strength^1.5 at random spots over a disc that spreads from the middle over 0.8 s. Air burst: `smokeBurst`, 24 puffs thrown out 3 u up that slow and fall.
- Lesson: match an existing look the player already accepts before inventing one; I should have started there.

## 2026-12-10 · Walker spike · Smoke screen, third pass (branch `spike/walker`)

- Brendan: covers well, specks gone, outline good; but too white, doesn't billow, vanishes abruptly, canisters look weird. Picked an air burst overhead and mid gray.
- **Look:** a shaded `billow` texture (128 px lumps lit from above, grayscale so no color specks, vignetted); mid-gray lit material with a little emissive; lower layer darker. Wisps (`smokeWisps` scatter) curl off the rim and top once it has settled.
- **Air burst:** `smokeBurst` (a soft gray pop 3.2 u up); puffs fall and spread from there over 1.4 s, inner first. Canisters removed.
- **Fade:** thinning 2.5 → 3.5 s; puff alpha ∝ strength^2.2 (about six stacked puffs hid a linear fade until the end); while thinning puffs swell +35%, rise 0.8 u, spread +15%.

## 2026-12-10 · Walker spike · Smoke screen, second pass (branch `spike/walker`)

- Brendan: the cloud wasn't cohesive (circles fading in and out) and didn't cover; red, green and blue specks in smoke and shell trails; outline your tank in smoke; rethink how it leaves the tank (picked a ring burst).
- **Cloud:** `SmokeScreens` replaces the `smokeScreen` scatter and `smokePop` (both deleted): per screen, 8 canisters fly out to a ring and burst; ~30 big puffs (two layers) roll inward and swell, then live as long as the screen, drifting, slowly turning, thinning outside-in with the sim. Thin-instanced quads facing the camera, no depth write, so they blend into one mass.
- **Specks:** particle textures are now forced to pure white after drawing (`whiten`), keeping only alpha: the canvas gradients' per-channel dithering, un-premultiplied at low alpha, made the colors. Affects every particle effect (they were meant to be white).
- **Outline:** `TankSilhouette.setVisible(visible, inSmoke)` adds a copy over the smoke for the player's tank within 1 u of a screen (`GameSession.outlinedInSmoke`).
- **Sim:** the screen is centered on the tank (`ahead: 0`).

## 2026-12-10 · Walker spike · Smoke launcher; EMP bolts replace the ring (branch `spike/walker`)

- **Smoke launcher** (Brendan's picks from two questionnaires): `SMOKE_LAUNCHER`, a utility deployable. A shot pops a `Smoke` `Hazard` 1.5 u ahead of the turret (5.5 u, 9 s, thinning over 2.5 s; 2 charges / 10 s; `SmokePopped`). `WorldQueries.lineOfSight` is blind through clouds (`SightLine.throughSmoke` to ask past them); shots ignore them (T-152). AI: unchanged except blind fire: when smoke alone hides its target, `roll(id, tick) < blindFire.chance` (0.5) fires at the last aim point for 1.5 s, wandering ±1.5 u, then lost sight as usual (T-151). Picker utility slot; casings none.
- **Render:** a fast outward pop (`smokePop`, kept within D19's 1.5 s) and the cloud (`smokeScreen` scatter: 34 puffs/s × strength, 2.2–3.2 u, fade in, hang, fade out).
- **EMP burst** (Brendan: the ring looked like one cartoony arc; picked bolts to what it hits, short and sharp, blue-white core): `EmpBolts` replaces `EmpRings` / `jaggedRing` (deleted). `EmpBurst` now lists `struck` (tanks and mines); bolts follow them for 0.4 s, re-shaped every 0.035 s, with a fork, blinking now and then; nothing caught: 4 lashes at the floor (my addition, so a miss still reads). Shared ribbon helpers (`ribbons.ts`) with `ElectricArcs`.
- Tests: `Smoke.test.ts`, `smoke.test.ts` (placement, sight both ways and through, thinning, shots pass, charges), AI blind fire (fires blind when rolled, not when not, never at walls).

## 2026-12-10 · Walker spike · EMP look, third pass (branch `spike/walker`)

- Brendan: back to the first, smaller arcs (3 per tank, 0.035 u), still no aura; the grenade at 1.8× was too big, now 1.4× (0.28 u). Mines read well, unchanged.

## 2026-12-10 · Walker spike · EMP look, second pass (branch `spike/walker`)

- Brendan: the aura was too much, so it's gone; arcs a little more visible (4 per tank, 0.035 → 0.055 u wide). The grenade was too small to make out: `visualScale` 1.8 (0.36 u). Mines: the blue lamp flicker was distracting, so the lamp stays dark again, and a knocked-out mine gets 2 tiny arcs (`ElectricArcs` now takes any body with an `ArcLook`: tank or mine) and sparks at half the rate (2/s).

## 2026-12-10 · Walker spike · EMP look: arcs and aura, steel grenade, shorted mines (branch `spike/walker`)

- **Disabled tanks:** the whole-tank blue tint is gone (Brendan: the treads weren't tinted and it looked off). `ElectricArcs` (pooled additive ribbons, render group effects) draws, on each disabled tank, 3 jagged arcs between random spots over the hull and a jagged aura ring round it at 1.05× the hull, re-rolled every 0.05 s and following the drawn transform. `jaggedLine` (pure, tested) makes the arcs. Spark crackle kept, 22 → 14 bursts/s now the arcs carry it.
- **EMP grenade:** a polished steel ball (high specular) with two crossed glowing blue bands, replacing the ball in a translucent glow (Brendan: flat, see-through).
- **Knocked-out mines:** the lamp flickers blue at random (30% of frames lit) and the mine spits small sparks ~4 times a second, so it doesn't read as "not armed yet" (Brendan asked; I recommended this over a dark lamp).
- Follow-up logged: the turret throw is "not quite right" (Brendan), for later. Randomness is render-only (T-150, widened).

## 2026-12-10 · Walker spike · EMP, first tuning (branch `spike/walker`)
**Playtest (questionnaires):** too weak, disabled tanks unclear, throw from the turret; then the ring should look like electricity.
- **Stronger:** disabled 2.5 → **4 s**, and **half speed** meanwhile (`emp.speedFactor` 0.5 → `Disabled.speedFactor`; `Vehicle.slowedCommand` scales throttle, turn and walking before the locomotion; the `Locomotion` interface is unchanged).
- **From the turret:** `WeaponDef.launchFrom: 'turret'` (`Vehicle.launchPoint` / `launchFacing`) replaces the hull-lob rule (T-149 rewritten).
- **Readable:** `TankModel.setTint` (electric-blue emissive, flickering in `TankView.animateTint`); crackle 9 → 22 bursts/s, bigger, with small arc flashes.
- **Crackly ring:** `EmpRings` now draws a jagged ribbon (`jaggedRing`, pure, tested) re-shaped every 35 ms, with ~40 sparks/s off it.
- Follow-up logged: autocannon casing rate vs fire rate (Brendan), for the cosmetics pass.

**Tests:** EMP timings at 4 s; a tank disabled at 0.5 drives at half the speed; `jaggedRing`. 990 pass. **Not yet run in the browser.**

## 2026-12-10 · Walker spike · EMP launcher (branch `spike/walker`)
**Built:** Brendan's EMP idea, his picks from two questionnaires: weapons + turret, a lobbed grenade, through cover, knocks out mines; 5 u burst, mines out for the 2.5 s, 4–16 u, 1 charge / 15 s.
- **Sim:** `Disabled` (`src/sim/vehicles/Disabled.ts`) on `Vehicle`: `fireWeapons` treats triggers as released and skips unheld fire, `aimTurret` returns early, painting stops; ticked down each tick after fire. `WeaponDef.emp { radius, seconds }`; `Simulation.empBurst` runs from `explode` (every way a shot goes off), sparing the shooter's side; mines get `Mine.disable` (not armed, untrippable meanwhile). `Vehicle.lobFacing`: a lobbed weapon on a hull hardpoint throws toward the aim point (T-149). `EMP_LAUNCHER` (arc 4–16 u, `semi` + `stock` 1 / 15 s, look `emp`). Events `EmpBurst`, `VehicleDisabled`. Picker: `slotsFor` puts EMP in utility.
- **Render:** `EmpRings` (pooled additive tori grown to the burst radius over 0.45 s), flash, sparks and a blue light; disabled tanks crackle (`Renderer.drawDisabled`, ~9 bursts/s, T-150); the grenade with a blue glow; a smoke puff on throwing; no casing.

**Tests:** real Rapier: lands at the aim point and disables only the enemy within 5 u; never its own side; a disabled enemy holding its trigger doesn't fire for 2.5 s, then does; its turret holds still, then turns; a mine beside an enemy goes off only once the EMP wears off. `Disabled` refreshes, never stacks. 987 pass. **Not yet run in the browser.**

## 2026-12-10 · Walker spike · Mines, first tuning (branch `spike/walker`)
**Playtest (questionnaire):** the look reads well; chaining mostly works. Changed: blast radius 2 → **2.6 u** ("slightly wider"); **burning napalm touching a mine trips it** (`Simulation.igniteMines`, run in `burnPatches`; it goes off next tick, armed or not). Second round: radius and napalm confirmed; **4 charges** (was 3), still one back every 6 s.

**Tests:** a patch beside one mine sets off that one on tick 1 and not a mine elsewhere. 976 pass.

## 2026-12-10 · Walker spike · Mines and the utility trigger (branch `spike/walker`)
**Built:** the first deployable (weapons design §10), Brendan's picks from two questionnaires: enemies-only trigger, splash chains, AI avoids mines in sight, recharge with the oldest fizzling at the cap (ammo pickups to the backlog); the interface changes approved.
- **Utility trigger:** `WeaponSlot` gains `'utility'`; `VehicleCommand.fireUtility?` (optional, so AI and scripts are unchanged) read through `triggerHeld`; `PlayerIntent.fireUtility`, `KEYBOARD_BINDINGS.fireUtility` (E), `PAD.buttons.x` in every scheme, `FireLatch`, `InputGate`, `intentToCommand`.
- **`Hazard` split:** the effect is a component, `FirePatch` (the napalm code moved there unchanged) or `Mine`; `Simulation.firePatches()` feeds the fire code. Still one level below `Entity`.
- **Mines:** `MINE_LAYER` (`deploy { mine { armSeconds 1, triggerRadius 1.2 }, maxOnField 4 }`, splash 40 / 2 u, `semi` + `StockLimiter` 3 / 6 s) on the player tank's new `rear` hull hardpoint. `layMine`, `stepMines` (decide, then detonate, so chains ripple a tick apart), `detonate` → `blast` (the old `explode` body, now shared; trips mines in radius, T-148). `MineDetonated` event. `World.isRemoving`. AI: `MINE_AVOIDANCE` in `findPath` for enemy mines in line of sight. T-147.
- **Render / HUD:** `MineView` (disc + lamp; `mineBlinkRate`, pure), barrel look `none`, a small dust puff when one drops, no casing; rocket blast on detonation. HUD stock pips (`hudState`). Picker: utility slot, and `slotsFor` keeps deployables in utility only (Brendan noticed any weapon could go there).
- **EMP** idea recorded in weapons design §10 Deployables, to plan after mines.

**Tests:** mines in real Rapier (lays 1.5 u behind, one per press; 3 charges then one back after 6 s; own tank never sets it off; arms at 1 s with an enemy beside it; not beyond the radius; blast hurts both and credits the layer; 5th fizzles the oldest; chains a tick apart; AI paths round seen enemy mines, own side straight); `StockLimiter`, `Mine`, `FirePatch` units; E and pad X mappings; `FireLatch` utility; hud pips; picker slots; `mineBlinkRate`. 975 pass. **Not yet run in the browser** (rendering is verified by playing).

## 2026-12-10 · Walker spike · Plasma caster, second pass (branch `spike/walker`)
**Built (Brendan's notes):**
- **Faster:** 25 → 40 u/s (still slower than any gun's round, so dodgeable); lifetime 1.6 → 1.2 s (48 u).
- **Teardrop:** core and glow each get a cone tail behind the round head (`PLASMA.tail`).
- **Splash:** 1.5 u, up to 12 (the direct target excluded, as for every splash). `Renderer.blast` takes the weapon's look; `GameSession.lookOfWeapon` finds it from `Explosion.attacker` + `weapon`; plasma's blast is `Vfx.plasmaBlast` (green pop, spatter, light; no smoke) instead of the missile's.
- **Full cost to fire:** `ReactorLimiter.canFire` requires `drawPerShot` in the pool (T-146). Brendan saw a bolt fire at 4%. Each bolt is 20% of the 100-energy reactor, and all energy weapons on a vehicle share it.

**Playtest (questionnaire):** speed, teardrop and the full-cost rule feel right; the splash felt too weak at 1.5 u / 12, now **2 u / 18**.

**Tests:** a bystander 2 u away takes splash (less than the maximum); the direct hit is not splash; at 15 energy the plasma can't fire and the reactor doesn't lock. 951 pass.

## 2026-12-10 · Walker spike · Plasma caster (branch `spike/walker`)
**Built:** the second energy weapon (weapons design §10), Brendan's picks from a short questionnaire: green, breaks crates, no splash.
- **Sim:** `WeaponDef.ignoresFaces`, read by `DamageResolver.resolve` (×1.0 on any face or barrel; the face is still reported). `ReactorLimiterDef.drawPerSecond` is now optional, beside a new `drawPerShot`; `ReactorLimiter.onFired` draws both. `PLASMA_CASTER`: 30 per bolt, 25 u/s, radius 0.22, 1.6 s life, 1° spread, `reload` 0.4 s + `reactor` 20 per shot, `breaksCover` (T-145). No `FireLimiter` change.
- **Render:** projectile look `plasma` (`ProjectileView.buildPlasma`: core and glow spheres, a short green streak, an additive disc on the floor with alpha fading to the rim, T-144); effects `muzzlePlasma`, `flashPlasma`, `sparksPlasma`; `PLASMA_LIGHT` muzzle flash; no casing.
- **HUD:** the same per-weapon reactor bar as the laser; the shared bar stays parked for the indicators pass (T-143).

**Tests:** real Rapier: a front hit and a rear hit both deal exactly 30 (and report front / rear); a bolt breaks a crate in its path and goes no further. `ReactorLimiter`: 5 bolts 0.4 s apart empty a full reactor and lock it; a laser and a plasma caster drain one reactor. The def check accepts either draw. 949 pass.

## 2026-12-10 · Walker spike · Swarm shares the rack; laser charge 0.5 s (branch `spike/walker`)
**Built (Brendan's playtest notes):**
- **Swarm release rule.** A tap with nothing painted fires one unguided salvo of 6. With targets painted, the release fires every loaded rocket, and `Painter.nextTarget` hands out targets in turn, rocket by rocket (18 / 9+9 / 6+6+6), so every target is under fire from the first burst. Same cadence: bursts of 6 a tick apart, 0.2 s between bursts. `Weapon.planVolley(wholeRack)` → `VolleyLimiter.planWholeRack` replaces the per-target group count; the `Painter` no longer needs the group size. The HUD lights all loaded pips while something is painted.
- **Swarm damage** 4 → 5 per rocket, splash 1.5 → 2.
- **Swarm spread** 20° → 14° → 10° (a tapped, unguided salvo scattered too wide).
- **Swarm rockets curve in.** They snapped onto their targets in a near-straight line (4 rad/s from the moment the motor lit, 0.1 s out). Now they leave the tube at 3 u/s, light at 0.2 s, accelerate at 60 u/s² (was 120) to 30 u/s, and the homing turn rate ramps from 0 to 5 rad/s over 0.4 s after lighting (new optional `homing.rampSeconds`; `Projectile.homingTurnRate`). Lifetime 1.6 → 1.8 s for the slower start. Tested: no turn while coasting, ~half rate half way up the ramp, full rate after; the real-Rapier hit tests still pass.
- **Laser charge** 0.35 → 0.5 s. Brendan expects it to sit better once the charge has a look and a sound.

**Tests:** volley plan (salvo vs whole rack, the plan lasts one release), painter round-robin, swarm in real Rapier (unpainted 6; one target 18; two alternate 9 each; three painted get 6 each), laser timings at 30 charge ticks. 931 pass.

## 2026-12-10 · Walker spike · Laser and reactor; swarm groups (branch `spike/walker`)
**Swarm groups (Brendan):** the rack fires in **groups of 6** (a tick apart). Release fires one group per painted target, 0.2 s between groups, each group homing on its own target; nothing painted, one unguided group. At most **3** painted. The simulation tells the rack how many groups as the trigger is let go (`Weapon.planVolley` → `VolleyLimiter.planGroups`; the plan lasts one release); `Painter.nextTarget` gives each group its target. HUD: the pips the release will fire light while held. Per-round reload unchanged.

**Laser (Brendan approved the plan: struck face, red, 25/s; then changed it during the build: charge first, no ramp; no range limit, weaker with distance):** `LASER` in the picker.
- **Reactor:** new `vehicles/Reactor` on every `Vehicle` (`VehicleDef.reactor`, default `DEFAULT_REACTOR` in `defs/reactor.ts`: 100, refills 25/s after 0.5 s without a draw, locks at 0 until 30%), advanced by the vehicle before its weapons fire, in snapshots. New `ReactorLimiter` (kind `reactor`, `drawPerSecond`) draws on it each shot; `WeaponMount` / `Weapon` take the vehicle's reactor and pass it to `createLimiter` (a reactor limiter without one throws). No interface change.
- **Charge (`PrimeLimiter`, kind `prime`, 0.35 s):** hold to charge, then it fires every tick while held; let go, or miss a tick (reactor dry), and it charges again. `Weapon` updates charge-ups like windups, after the other limiters and only while they'd allow a shot, so it doesn't charge on a locked reactor.
- **Beam (`WeaponDef.beam { range, falloff }`):** each tick it fires, a thin cast (0.03 u) from the muzzle until it touches something (`range` 100 only caps it); a tank there takes 40/s × the tick × `beamIntensity` (full to 6 u, falling to 30% at 30 u) at the struck face (or the barrel's), as a continuous `Hit` of the hold's burst. Cover stops it. `ShotFired.reach` reports where it stopped. A first version ramped damage over 1.5 s on one target (`BeamLock`); removed when Brendan asked for full power at once.
- **HUD:** the reactor bar (`EnergyGauge`): energy fill, re-arm marker, "Charging", "Locked" (T-143).
- **Render:** `LaserBeams`: a red additive glow round a hot core, from the muzzle to where it touched, fading along its length with `beamIntensity` (per-vertex alpha on a ringed tube), held a moment between ticks (T-142); sparks and a red light where it touches, scaled by the strength there; a red glow gathering at the emitter while it charges; no recoil or casings.
Tests: `Reactor`, `ReactorLimiter` (draw, sharing, lock, needs a reactor), `PrimeLimiter`, `beamIntensity`, `VolleyLimiter` groups and plan, `Painter` groups; in Rapier: laser charge time, full power from the first tick, front face beside the barrel, weaker far away, runs to the far wall, first tank only, pillar and crate stop it, re-charge after letting go, one burst per hold, 4 s from a full reactor then a lockout and a fresh charge; swarm: one unguided group, one group at one tank, two groups at two, three groups max.
**Trade-offs:** T-142, T-143.

## 2026-12-10 · Walker spike · Swarm launcher, heavy rocket retuned (branch `spike/walker`)
**Heavy rocket (Brendan: slower reload, a little more damage):** reload 3.5 → **5 s**, direct 40 → **48**, splash 25 → **30**.

**Built (Brendan: go ahead with the swarm launcher, as designed in weapons.md):** `SWARM_LAUNCHER` in the picker.
- **Rack (`VolleyLimiter`, new limiter kind `volley`):** hold as long as you like; release fires all 18 rounds 2 ticks apart (~0.57 s), then the rack reloads in one go (6 s), during which the trigger does nothing. Shots come with the trigger up (`firesUnheld`). No interface change. HUD: the pod's pips (all lit while held, refilling left to right over the reload).
- **Painting (`WeaponDef.paint`, `combat/Painter` on the `WeaponMount`):** each tick before firing, `Simulation.paintTargets`: while the trigger is held and the rack is loaded, every enemy with any of its hull in a 12° cone, 30 u along the turret's aim (`hullInCone`), that a thin line from the turret pivot reaches (`lineReaches`), counts toward 0.25 s; then it's painted (max 6; it stays painted until release, even out of the cone; out of the cone before that, its time starts again). On release the painted list goes to the volley and clears. In snapshots.
- **Homing (`projectile.homing { turnRate 4 }`):** each rocket gets the next painted target in turn at launch (`ProjectileLaunch.target`; 18 on one, 9 + 9, 3 each on six); once its motor lights (0.1 s) it turns toward that tank's position, capped. No target, or it's gone: straight. `Projectile.steersBy` / `Simulation.steerPoint` handle guided (aim point) and homing (target) rockets the same way. Fanned 20°, 4 → 30 u/s, 1.6 s; 4 direct + 1.5 splash over 0.5 u; doesn't break crates.
- **Fix:** `Projectile.motorLit` now allows for float error (6 ticks of 1/60 came to just under the 0.1 s ignition).
- **Render/UI:** small missiles (`visualScale` 0.6) with smoke trails; `ui/PaintMarkers`: red corner brackets over each tank the player's launcher has painted (plain first version).
Tests: `VolleyLimiter` (hold fires nothing, release and tap fire the rack, reload in one go, status), `Painter` (0.25 s, restart on leaving, cap, stays painted, targets in turn), homing (coast then turn capped, no target no turn), HUD pips; in Rapier: paint one tank and most of 18 hit it, two tanks get 9 each and both are hit, a pillar or the aim line keeps a tank unpainted (rockets unguided), holding during the reload paints and fires nothing.
**Changed (Brendan):** the rack reloads like the pod: each round on its own 6 s timer, in fixed pip places, and a release fires whatever is loaded (first built as one 6 s reload for the whole rack). Paint needs a round loaded.
**Trade-offs:** T-141.

## 2026-12-10 · Walker spike · Heavy rocket, guided (branch `spike/walker`)
**Built (Brendan approved the plan; no re-grab once the trigger is let go):** `HEAVY_ROCKET` in the picker, the rocket family's heavy variant.
- **Guidance:** new optional `projectile.guidance { turnRate }` (2 rad/s). Each tick, before it moves, a guided rocket turns toward its shooter's aim point (capped) while the trigger that fired it is still held; the first tick it isn't, it stops steering for good (`Projectile.isGuided`). No aim point: it holds its heading. The shooter gone counts as let go.
- **Projectile launch data** is now one options object (`ProjectileLaunch { arc, burst, trigger }`); every projectile records the trigger that fired it (before, only lobbed shots did), which `Simulation.triggerHeld` reads; `shooterAim` passes the aim point to guided rockets only.
- **Def:** 40 direct, splash 25 over 3 u, 3 u/s out of the tube, coasts 0.25 s, climbs to 25 u/s (~45 u range), knockback 80, breaks crates on a direct hit. Limiters `semi` + 3.5 s reload, so holding the trigger to steer never fires a second rocket.
- **Render:** the missile model, exhaust and muzzle smoke now scale with `visualScale` (1.8 here); trail and blast already did (the blast by splash radius).
Tests: turn capped at the rate, both directions, settles on the aim, straight for good after release, no aim point holds heading, unguided rockets ignore the aim; in Rapier: steers onto a tank off its line, released at once misses, shooter gone flies straight, one per pull over 10 s, splash radius.
**Trade-offs:** none new.

## 2026-12-10 · Walker spike · Flame projector reworked: arcing stream and napalm (branch `spike/walker`)
**Built (Brendan: scrap the napalm launcher; the projector becomes a Vietnam-era armored flamethrower; approved a new `Hazard` entity, patches hurting your own tank, and no cone on the projector):**
- **Stream:** `FLAME_PROJECTOR` drops its cone. Each tick it fires one lobbed droplet (look `fuel`) to the aim point, 3–18 u, over cover its arc clears (pillars stop it at their face). Flight 0.35 → 0.9 s and arc height 1 → 3.5 u with range: new optional `arc.apexAtMax`; `ArcLaunch` now carries the shot's `apex`, and `Projectile.airHeight` gives its height for the render. Scatter up to 0.3 u. Heat and the half-speed turret unchanged.
- **Landing (`Simulation.landFuel`):** a tick of 22/s (side) to each tank within 1 u (the shooter's own too), set burning; `Hit.continuous` with the hold's `burst` (`burstOf` now covers `napalm` weapons; droplets carry it), so stats count a hold as one shot.
- **Fire patches:** new `Hazard` entity in `sim/hazards/` ([ADR-0006](adr/0006-hazard-entity.md); CLAUDE.md rule 7 updated): 0.9 u, burns 4 s after the last fuel landed, 12/s, no physics body. `burnPatches` runs before `burnVehicles`: each tank touching any patch takes one patch's damage (`Hit` weapon `Napalm`, `burning: true`, so it counts for kills only), credited to its owner, and is set burning. Fuel within 0.6 u of the shooter's patch refreshes it; at most 80 (oldest out). New `WeaponDef.napalm`.
- **AI:** `findPath` adds cost 12 to cells within 1.2 u of a patch's edge (`FIRE_AVOIDANCE`); it also applies without a `forVehicle`.
- **Render:** a lick of flame and warm light at the nozzle, no recoil or casings. `Renderer.drawNapalm` gathers droplets and patches each frame; `Vfx.napalm` draws the stream (glowing blobs at each droplet), ground flames and smoke with `Scatter` (one particle system emitting at many queued spots) and the floor glow with `FireGlows` (thin instances, one draw call). `HazardView` is an empty node. `ProjectileView` makes no mesh for fuel.
Tests: Hazard (burn down, refresh, extinguish); in Rapier: landing at the aim point, 18 u / 3 u clamps, over a crate and stopped by a pillar, douse damage and burst, refresh not stack, the cap keeps the newest, 4 s of fire, half-speed turret, patch damage and credit and burning, no stacking, self-damage, nothing off the patch, burn-out and removal, snapshot, AI path round fire. The old projector cone tests went.
**Changed after Brendan's first play (looks great; far too strong against the dummies):** range 3–18 → **4.5–15 u** (flight at max 0.9 → 0.8 s), patches burn **2.5 s** (was 4) after the last fuel, **2 s** of fire from cold (was 4; 120 ticks). Cooling, damage and patch size unchanged.
**Trade-offs:** T-139, T-140.

## 2026-12-10 · Walker spike · Flame projector (branch `spike/walker`)
**Built (Brendan approved the plan; burning ground stays napalm's, no ground fire on either stream):** `FLAME_PROJECTOR` in the picker, the flamer for reach.
- **Def:** 12° cone out to 11 u, 22/s (side), the same burning (8/s for 1.5 s). Heat: 240 ticks (4 s) of fire from cold, cools fully in 3.5 s, fires again at 30%. Longer, thinner nozzle (1.0 u).
- **Turret slow while firing:** new optional `HeatLimiterDef.traverseWhileFiring` (0.5): the limiter reports it through the existing `traverseFactor` hook while the trigger is held and it isn't locked out; full speed when released or overheated. No interface change.
- **Everything else is the flamethrower's:** cone delivery, hull-in-cone check, line of sight, burning, burst stats, reach stopped by cover.
- **Render:** the flame effects are tuned for the flamethrower's 6 u, 25° cone; each burst is now stretched from it for the firing weapon (`flameStretch`: speed × reach / 6, spread × the cone's width), so the projector throws a tighter, longer rod with the same effects. `Vfx.burst` gained `spreadScale`.
Tests: `HeatLimiter` slow while firing (and not when released, overheated, or without the option); in Rapier: 22/s × side at 10 u, misses a tank just off the line that the flamethrower hits, 4 s of fire, the turret at half speed while firing; `flameStretch`.
**Trade-offs:** none new.

## 2026-12-10 · Walker spike · Flamethrower (branch `spike/walker`)
**Built (Brendan approved the plan; tanks don't shield each other from flames, and flames hit at the side multiplier):** `FLAMETHROWER` in the picker, the flamer family's base.
- **Cone delivery:** new `WeaponDef.cone { range 6, angle 25° }` (first 35°). Each tick it fires there is no projectile: `Simulation.flame` gives every other tank whose nearest hull point is in range and inside the cone, and that a thin line from the nozzle reaches (`blastReaches`: cover blocks, tanks don't), 30/s × one tick at the side multiplier (`resolveSplash`). Crates stop it (no crate health yet).
- **Burning:** new `vehicles/Burning` on every `Vehicle` (in snapshots). Each flame tick refreshes it (never stacks); once the flame is off it, 8/s for 1.5 s (12 at the side multiplier), credited to whoever lit it, kills included. `Simulation.burnVehicles` runs after the flames each tick.
- **Heat (fuel, later perhaps):** a `HeatLimiter` (180 ticks of fire = 3 s; cools fully in 2.5 s; fires again at 30%). The HUD shows an ordinary heat bar.
- **Events:** `ShotFired.burst` (the ticks of one trigger hold share a number); `Hit.continuous` (flame and burn), `Hit.burst`, `Hit.burning`. Run stats count a burst as one shot and each tank it reaches as one hit; afterburn counts toward kills only. Damage numbers sum continuous damage per tank into one number every 0.25 s (`app/DamageTally`); no hit flash or shake per tick.
- **Render (minimal):** a spurt of fire along the cone every tick it fires (`flameStream`, reaching 6 u; a little `flameSmoke`), a dim warm nozzle light, no recoil or casings, and flames licking off burning tanks (`burning`, from the sim state).
**Changed after Brendan's first play:**
- Cone 35° → **25°** (looked unrealistically broad).
- Flames visibly passed over tanks without damaging them: a tank counted only if its *nearest* hull point was in the cone. Now `combat/cone.hullInCone` samples points along five rays across the cone and takes the hull's closest point to each; any inside the cone counts, and the line-of-sight cast goes to that point (`lineReaches`, which `blastReaches` now wraps) rather than the center.
- No "Fuel" label: it is a heat bar, and reads as one.
- **Pulsing (Brendan):** the rolling fire came out in waves. Each burst effect's 6 pooled systems were sized for two bursts each; fired every tick, a system got a new burst every 0.1 s while its 0.4 s particles still filled it, and a full system drops new particles. Systems are now sized for a burst every tick over the longest life (`vfx/particleBudget.systemCapacity`).
- **Flames through cover (Brendan):** the damage stopped at cover but the particles always flew the full 6 u. The sim now reports on each flamer `ShotFired` how far the flame gets along its line of fire before a wall, pillar or crate stops it (`reach`; tanks don't stop it), and the render scales that tick's particle speeds (`Vfx.burst` `speedScale`), so the fire piles up against the cover. Only the center line is checked, so the edge of the cone can still lick round a pillar's corner.
- **New look, after a real flamethrower:** a coherent rod of burning fuel out of the nozzle (`flameJet`); swelling rolling fire that lights a little way out, slows, bunches up and rises toward the 6 u range (`flameBody`); black smoke boiling off its end (`flameSmoke`); a few burning droplets (`flameEmbers`). Particle defs gained `speedCurve` (drag over life, Babylon velocity gradients) and `colors` (multi-stop color over life).
Tests: `Burning` (afterburn total and credit, no afterburn in the flame, refresh not stack), the cone check (including a hull whose near corner is outside but far end inside), in Rapier: 30/s × side, out of range / outside the cone, pillar and crate block, a tank doesn't shield the one behind, afterburn total and credit, an afterburn kill, fuel runs out after 3 s, bursts; `DamageTally`, run stats, the fuel gauge.
**Trade-offs:** T-138.

## 2026-12-10 · Walker spike · Railgun (branch `spike/walker`)
**Built (Brendan approved the plan, with two tweaks: it fires by itself once charged, no holding it charged; a thicker ribbon than the gauss gun's):** `RAILGUN` in the picker, the penetrator family's top end.
- **Def:** 70 damage, pierces up to 8 tanks or crates at ×0.7 each (100% → 70% → 49% …), crates left standing; pillars and walls stop it. 60 u range. `visualScale` 1.6.
- **Hitscan:** new `projectile.hitscan`: an ordinary `Projectile` that crosses its whole range in the tick it fires (3600 u/s × one tick), so the gauss gun's sweep resolves it (pierce, faces, barrels, impacts, `Hit`s, run stats) with no new projectile code; the sweep's cap on bodies passed went 6 → 12. When it ends (stopped, or at full range) the sim emits the new **`BeamFired { shooter, weapon, from, to }`**.
- **`ReleaseLimiter`** (`kind: 'release'`): holding charges it over 1.2 s; it fires once charged, by itself after `maxHold` s (0 now; e.g. 0.5 gives a short window where letting go fires it). Let go early: nothing, the charge is lost. 2 s recharge, and the next charge needs a fresh pull. While charging the turret turns at half speed (`traverseFactor`). Uses the existing `firesUnheld` hook; no interface change.
- **HUD:** the bar fills with the charge ("Charging"), then empties and refills with the recharge.
- **Knockback** (Brendan, after playing): a little more than the gauss gun's, impulse 40 (gauss 30), on every tank it passes.
- **Render:** on `BeamFired` a 0.09 u (first 0.18, then 0.12: too thick) white-blue ribbon from muzzle to end point, holding 0.06 s, then fading and thinning over 0.4 s (`RAIL_BEAM`; `SlugTrails` now takes a `LightTrailDef`, one instance for slug wakes, one for beams). Blue muzzle flash, a brighter blue light, a strong player shake (0.6), the slug's pops and sparks at each tank (at the railgun's scale). No casing; nothing drawn in flight.
Tests: `ReleaseLimiter` (fires at full charge, early release, fresh pull, recharge, hold window both ways, turret slow, progress), and in Rapier: all hits in the firing tick, 70/49/34.3 ratios, a pillar stops it (beam ends at its face), crates pierced and standing, full 60 u range; the HUD gauge; def checks (hitscan within one tick, release timings).
**Trade-offs:** none new. Charging aim line still to do (with the indicators pass).

## 2026-12-10 · Walker spike · Gauss slug look (branch `spike/walker`)
**Built (Brendan: light magnetic blue, "a new kind of trail… kind of like in Halo"; muzzle flash and sparks included):** a new projectile look, `'slug'`, for the gauss gun. Render-only apart from the look name.
- **Slug** (`ProjectileView`): a white-hot core rod inside a wider see-through blue one, both self-lit so bloom catches them; clipped at the muzzle like the tracer.
- **Trail of light** (`render/vfx/SlugTrails`, 0.24 u wide after Brendan found 0.09 too thin to see; fade linear, not squared): each frame a straight bar is laid from where the slug was drawn last frame to where it is now (from the muzzle on the first), so there are no gaps at 160 u/s or any frame rate. Bars stay where they were laid: full cyan for 0.05 s, then over 0.4 s they dim, narrow to a quarter and cool to deep blue (`slugTrailLook`, pure, tested; numbers in `SLUG_TRAIL`). One box mesh drawn as up to 256 thin instances, additive (one draw call).
- **Firing:** a white-blue muzzle flash (`muzzleSlug`), the muzzle light in blue (`MuzzleLights.flash` takes a color; changing a light's color needs no shader rebuild), a light camera crack for the player (`SHAKE_TRAUMA.playerSlug` 0.25), no casing.
- **Impacts:** a white-blue pop (`flashSlug`) and blue sparks (`sparksSlug`) on tanks and stone; a pop and a little dust passing through a crate.
Tests: the trail's hold, fade, narrowing and color.
**Issues (Brendan's playtests):**
- First version invisible: with lighting off, Babylon multiplies a material's diffuse by zero, so the trail drew black (nothing, under additive blending). The color now comes through emissive.
- The trail stopped short of the impact (it followed the drawn slug, which lags the sim); it now finishes at the slug's real end point when it disappears.
- Then: far too thick, bright stripes at intervals, and it read as a laser. The stripes were the box pieces' end and side faces adding up; pieces are now a flat ribbon. The whole path appeared at once at full brightness (160 u/s), so it read as a beam: the slug now has a bright 2.5 u comet streak that moves with it, the trail is a faint wake (0.06 u, 45%, fades in 0.35 s), and the slug is about half as thick.
- Then (Brendan): the wake faded in sections, each frame's piece (~2.7 u) dimming and narrowing as a block. Each frame's stretch is now laid as ~0.25 u pieces aged by when the slug passed each one (`pieceLength`), so it fades smoothly along its length.
- Claude's headless check couldn't show it: headless Chrome runs at 4–8 fps, so the slug lived and died between frames.
**Trade-offs:** none new.

## 2026-12-10 · Walker spike · Run stats: hits per tank
**Changed (Brendan: a slug through two tanks, or a blast across several, should count each):** `RunStats` counts a **hit** once per shot per enemy tank (a missile's direct hit and splash on the same tank stay one), and a shot as **landed** if it hit any tank. The summary row reads "15 hits · 12 / 20 shots landed (60%)": accuracy is landed / fired, so it never passes 100%. Replaces the M5-5 rule "one shot = at most one hit".
Tests: three-tank blast, missile direct + splash, slug through two tanks, the new format.

## 2026-12-10 · Walker spike · Gauss gun (branch `spike/walker`)
**Built (Brendan approved the plan; crates stay standing):** `GAUSS_GUN` in the picker, the penetrator family's base.
- **Def:** 22 damage, slugs at 160 u/s (lifetime 0.6 s), no spread, semi-auto, magazine of 4 at 0.35 s (21 ticks), 2.5 s reload, a small shove (`knockback` 30). Tracer look at `visualScale` 1.2 for now.
- **Pierce:** new `WeaponDef.pierce { count 1, falloff 0.6 }`. Every projectile's sweep now goes through `Simulation.sweep`: when the cast meets the shooter or something already pierced, it casts again from there ignoring that body (the cast ignores one body at a time). A piercing slug that meets a tank or crate with a pierce left reports `ProjectileImpact`, damages a tank (`Hit`, knockback), records it (`Projectile.pierce`) and carries on at 60% for the rest of the tick. Pillars and walls stop it; so does the next tank or crate once the pierce is used.
- **Details:** a barrel hit counts as the tank (barrel damage, then the hull is skipped). A tank the slug destroys is still pierced. Crates are pierced and stay standing (option 1). `DamageResolver` takes an optional `scale`. Run stats count one hit per slug, however many tanks it hits.
Tests (Rapier): through one tank into the next at 60%, a third untouched, a pillar stops it, through a crate (still standing) at 60%, barrel then the tank behind, a destroyed tank still pierced, the fire rhythm; a def check for `pierce`.
**Trade-offs:** T-137.
**Issues:** none (a test helper counted crates wrongly).

## 2026-12-10 · Walker spike · Mortar (branch `spike/walker`)
**Built (Brendan: "now do the mortar"):** `MORTAR` in the picker, on the grenade's lobbed flight.
- **Range and flight:** `arc { minRange 8, maxRange 35, apex 8 }`. Aiming inside 8 u lands at 8 (the dead zone). Flight time grows with range: new `arc.flightTimeAtMax`, interpolated from 1.5 s at 8 u to 2.2 s at 35 u.
- **Scatter:** new `arc.scatterAtMax` (1.5 u). The landing moves by up to `1.5 × range / 35` in a random direction from the sim `Rng` (uniform over the disc), then is kept inside the walls and checked against cover as for grenades (the 8 u apex clears every prop unless the shell comes down on it).
- **Damage:** explodes on landing, 42 splash over 2.5 u. Single shell, 3 s reload.
- **Planted firing:** new `WeaponDef.stationary { maxSpeed 0.3, settleTime 0.5 }`. `WeaponMount.updatePlanted` counts how long the vehicle has been below 0.3 u/s; `Vehicle.fireWeapons` skips the weapon until 0.5 s. No `FireLimiter` change; the reload still runs while moving. HUD: the reload bar reads "Stop to fire" when not planted.
- **Render (minimal):** the grenade look drawn at the def's `visualScale` (1.6); the shell lands at its own radius. No landing ring yet.
- `ArcLaunch` now carries its own `flightTime` (shortened when cover stops the shot) and `rebound`, replacing the `blocked` flag.
Tests: `WeaponMount.planted`, and in Rapier: fires once planted then every 3 s, holds fire while moving, flight time by range, scatter within bounds and seed-dependent, the 8 u minimum, clears a pillar, a direct landing deals ~42.
**Trade-offs:** T-136.
**Issues:** none beyond a test helper (`Vec2` has no `equals`).

## 2026-12-10 · Walker spike · Grenade launcher (branch `spike/walker`)
**Built (Brendan: launchers next, grenade launcher first; functionality over cosmetics):** `GRENADE_LAUNCHER` in the picker.
- **Lobbed flight:** `projectile.arc { minRange 4, maxRange 14, flightTime 0.6, apex 2 }`. At firing, `Simulation.arcLaunch` works out the landing point (`combat/landing`: the aim point along the shot, clamped to range, inside the walls, off the top of any prop to its nearest edge) and the projectile flies straight there in 0.6 s touching nothing (T-134).
- **Grenade:** `WeaponDef.grenade`. On landing it keeps 35% of its ground speed and rolls, slowing at 6 u/s², casting each tick: cover and walls bounce it (keeping half its speed, `Projectile.bounce`), any tank sets it off at once (`touched` → `explode`, full splash at contact). Fuse (Brendan's, after Halo): let go within 0.25 s → goes off 1 s after firing; held → goes off when let go, or at 3 s. The fuse reads the shooter's trigger each tick (`ArcLaunch.trigger`). Splash 18 within 1.8 u, by the missile code.
- **Firing:** new `SemiLimiter` (one shot per pull) with a 6-round magazine, 2/s, 2.5 s reload; HUD shows the magazine pips.
- **Render (minimal, for readability):** a small dark ball drawn on a parabola from the tube to the floor (`arcProgress`), a shadow disc under it in the air, a puff of smoke from the tube; no casings, no impact effects (the blast is the effect).
Tests: landing math, `SemiLimiter`, and in Rapier: tap fuse at 1 s near the aim point, held until let go, 3 s maximum, over a crate, clamped to 14 u, rolling into a tank sets it off.
**Trade-offs:** T-134, T-135.
**Issues:** test expectations only (release tick; a target's barrel caught the grenade). Brendan's first play: aiming on or behind a pillar, the grenade went through it (it touched nothing in flight, and the arc is no taller than a pillar). Fixed: at firing the path is checked against pillars (`landing.pathIntoBox`); the shot comes down at the first pillar's face after that fraction of its flight, and a grenade bounces back off it (`ArcLaunch.blocked`). Crates and tanks are still cleared. Tested. Second play: with the barrel against a pillar the grenade still went through (its start was inside the pillar's margin, which the path test skipped), and aimed on top of a crate it dropped off the crate's far edge, passing through it on screen. Replaced with one rule: cover heights moved into the sim (`PROP_HEIGHT`, shared with `PropView`), the arc became a sim curve (`landing.arcHeight`, shared with the view), and `firstBlockingBox` stops the shot at the near face of the first cover it's lower than where it crosses, would land in, or starts inside. Tested (unit and Rapier).

## 2026-12-09 · Walker spike · Machine guns to spec; chain gun (branch `spike/walker`)
**Built (Brendan):**
- **Light MG:** already at spec (3 damage, 12/s, 30 rounds to overheat, 1°); unchanged.
- **Heavy MG:** 6 damage, 36 rounds to overheat, 1.5°. The design's 8/s is 7.5 ticks, not a whole number, so 8 ticks = **7.5/s** (45 damage/s). `visualScale` 1.4: thicker tracer, bigger muzzle flash and casings, more barrel recoil, and a slight judder on the player's camera per round (`SHAKE_TRAUMA.playerHeavyMg`). Still a small hardpoint (no medium size yet).
- **Chain gun** in the picker: new `SpinLimiter` (`kind: 'spin'`): holding spins up over 1 s, the rate climbing 6 → 20 rounds/s (fractions of a tick carried between rounds, never banked across a pause); release spins down over 0.5 s. With a `HeatLimiter` (70 rounds). Two new **optional** `FireLimiter` hooks (an interface addition; no existing limiter changes): `spreadScale()` (spread 1.5° at rest → 3° at full spin, via `Weapon.spread()`) and `traverseFactor()` (the turret at half speed at full spin; `Vehicle.aimTurret` takes the lowest across its weapons, `Turret.step(…, rateFactor)`). HUD: the heat row reads "Spin n% · heat%". Not yet: spinning barrel render.
Tests: `SpinLimiter` (fires at once, ramps to 20/s, spin-down, spread and traverse), the chain gun def (spread 1.5° → 3°, overheats after 70), turret rate factor; def checks for spin limiters.
**Trade-offs:** none new.
**Issues:** none.

## 2026-12-09 · Walker spike · Autocannon, dummy respawn, missile smoke (branch `spike/walker`)
**Built (Brendan):**
- **Autocannon** in the picker (`AUTOCANNON`): 12 damage + splash 4 within 0.6 u, 85 u/s, 2° spread, full auto from a magazine of 6 at 6 rounds/s, 2 s reload only once empty; visual scale 0.6. New `MagazineLimiter` (`kind: 'magazine'`, `MagazineStatus`); the HUD shows it as the pod's fixed pips, all refilling together while reloading. Splash blasts are now drawn (and shake) in proportion to their radius (`blastScale`, missile = 1), so the autocannon's is a small pop, not a missile blast. Crates stop it (it chips them once crates have health).
- **Dummy respawn:** `?dummies=on` now runs `sim/debug/DummyRange`, a debug `GameMode`: a destroyed dummy comes back at its spot 2 s later (`DUMMY_RESPAWN_SECONDS`), once no vehicle's bounding circle overlaps it. Inside the tick like any spawn (rule 3).
- **Missile smoke:** 0.34 gray matched the floor (0.32), so it read as murky see-through patches; now light gray (0.58 → 0.66).
Tests: `MagazineLimiter` (burst timing, no top-up, HUD status), `DummyRange` (start, 2 s respawn, waits for a clear spot), def timing check for magazines.
**Follow-up (Brendan):** missile smoke a touch darker (0.58 → 0.5). Autocannon pips refill one at a time, left to right, across the reload, staying the muted color with a "Reloading" label until the whole magazine is back (`ChargeGauge.reloading`; the magazine is usable only then); tested.
**Trade-offs:** none new.
**Issues:** none.

## 2026-12-09 · Walker spike · Knockback slows like friction; trail tuning (branch `spike/walker`)
**Built (Brendan):** knockback's push now slows at a fixed rate (`knockback.deceleration`, 15 u/s² on the heavy cannon) instead of fading over a fixed time, so a heavier target starts slower *and* stops sooner: the slide falls with the square of its mass (insurgent ~0.68 u, player tank ~0.3 u, walker ~0.17 u). Cannon trail puffs 0.12 u apart (were 0.3; read as a dotted line) and a little bigger (0.24–0.32); missile smoke lightened (0.16 → 0.34 gray; read too dark). Tests: slide ∝ speed², fixed-rate slowdown.
**Trade-offs:** T-132 updated.
**Issues:** none.

## 2026-12-09 · Walker spike · Cannon and missile trails made distinct (branch `spike/walker`)
**Built (Brendan: the cannon's trail looked too missile-like):** `SHELL_TRAIL` is now a faint near-white wisp (0.18–0.25 puffs, 0.25 opacity, gone in ~0.5 s; still scaled per gun). `MISSILE_TRAIL` is rocket exhaust: thick, dark (0.16 gray, below the floor's 0.32 so it reads against it), 0.7 opacity, puffs that grow 3× and rise, lasting 1.2–1.8 s.
**Trade-offs:** none new.
**Issues:** none. To watch: a six-missile salvo's smoke may hide tanks briefly; shorten its lifetime first if so.

## 2026-12-09 · Walker spike · Heavy cannon knockback, hull kick, per-weapon visual scale (branch `spike/walker`)
**Built (Brendan: all three):**
- **Knockback (sim):** `WeaponDef.knockback { impulse, seconds }`. A direct hit (not splash, not a kill) calls `Vehicle.shove(heading × impulse / mass)`. `vehicles/Knockback` keeps the push apart from driving: each tick locomotion gets the vehicle's own motion (`ownMotion`: last tick's push taken back out, only as much as physics left of it) and the fading push is added to its output. No `Locomotion` interface change after all (T-132). Heavy cannon: 90 impulse over 0.3 s (insurgent ~0.7 u slide, player tank ~0.45 u). In the vehicle snapshot.
- **Visual scale (render):** `WeaponDef.visualScale` (light cannon 0.8, heavy 1.3, others 1), read only by the render layer: shell mesh (grown about the tip), trail puffs (T-133), muzzle flash and smoke bursts (`Vfx.burst` scale sets particle scale), muzzle light brightness, barrel recoil distance and return time (`gunRecoil`, tank and walker), casing size, impact bursts, and the player's firing shake.
- **Hull kick (render):** `TankView.recoil` adds `HULL_KICK[barrel look] × scale²` to the hull's pitch spring and a new roll spring, by where the gun points relative to the hull (ahead lifts the nose, right lifts the right side). Heavy cannon ~2°, light ~1°, MG none. Not on the walker yet.
Tests: `Knockback` (fade, stacking, own motion, wall), knockback in Rapier (slides ~0.5–0.8 u along the shot and stops; none without), `gunRecoil` scaling.
**Trade-offs:** T-132, T-133.
**Issues:** the knockback fade clock kept running with no push, so idle vehicles' snapshots changed every tick; it now stops when the push is spent.

## 2026-12-09 · Walker spike · Tank fires the light cannon; old cannon removed (branch `spike/walker`)
**Built (Brendan):** `CANNON` removed from `defs/weapons.ts` and the picker; the player tank's main gun is now `LIGHT_CANNON` (25 damage, 0.9 s reload). This departs from the GDD's slice cannon (50 / 1.5 s); the GDD is left as is while this stays on the spike branch, and needs updating if the branch is merged. Combat mechanics tests no longer use the player's tuning: `tests/sim/vehicles/testVehicles.ts` gains `TEST_CANNON` (the old numbers) and `CANNON_TANK` (the player tank carrying it), so retuning a gun can't break tests about how hits, barrels and cover work. The old "GDD kill counts" test now checks the test cannon, so it is renamed.
**Trade-offs:** none new.
**Issues:** removing `CANNON` failed 20 tests that had its numbers baked in; fixed with the fixture above.

## 2026-12-09 · Walker spike · Light and heavy cannon in the picker (branch `spike/walker`)
**Built:** `LIGHT_CANNON` (25 damage, 0.9 s reload, 80 u/s, shorter thinner barrel) and `HEAVY_CANNON` (55 damage, 1.8 s reload, 110 u/s, longer thicker barrel) in `defs/weapons.ts`, registered as `light-cannon` and `heavy-cannon`, so the L picker lists them. Numbers from the cannon family design ([`design/weapons.md`](design/weapons.md) §10). The tank's own `CANNON` is unchanged (slice balance). The weapon def invariant test now runs over every `WEAPONS` entry, so new defs are checked automatically. Not yet: the heavy cannon's knockback and bigger recoil kick, and per-weapon visual scale (all cannons share the `shell` look and recoil).
**Trade-offs:** none new.
**Issues:** none.

## 2026-12-09 · Walker spike · Debug weapon picker; weapons design draft (branch `spike/walker`)
**Built:** [`design/weapons.md`](design/weapons.md) (families vs variants, upgrades as in-run breather picks, reactor pool for energy weapons, weapon HUD, build order). Weapon picker: **L** opens `ui/WeaponPicker` (primary and secondary from `WEAPONS`, the new id → def registry). A pick becomes a `SimDebugAction` refit passed to `Simulation.tick(commands, debug)` and applied first thing in the tick (rule 3 kept): `Vehicle.refit` (no size check, debug), `PhysicsBridge.rebuild` (body and barrel colliders built again next sync), `VehicleRefitted` event → `Renderer.rebuildView` and `Hud.resetWeapons`. Picks are kept on restart (`app/weaponChoice`). Tests: refit order and errors, refit in Rapier (fires the new gun at once), barrels rebuilt, picker helpers.
**Trade-offs:** T-131.
**Issues:** none.

## 2026-12-09 · Walker spike, step 4b · Missile pod rework (branch `spike/walker`)
**Built (Brendan's feedback):** `ChargeLimiter` rewritten: magazine of 6, each round reloading on its own; a held trigger adds loaded rounds to a volley (half the 3 s charge = 3), release fires it, a full magazine fires by itself; a tap fires 1. Rockets coast 0.12 s at 5 u/s before the motor lights (`projectile.ignition`, `Projectile.motorLit`), then 150 u/s² to 38 u/s. Missiles get their own thinner trail (second `ShellTrails`, `MISSILE_TRAIL`), starting when the motor lights, as does the flame. Bigger blasts (fireball, sparks, hanging smoke, brighter light, more shake). HUD: per-round pips. Tapped and charged shots both stay at 8° (Brendan).
**Follow-up (playtest):** pop-kick, 4 s reload and trail confirmed. Pips now stay in place (`ChargeGauge.armed`, the pod fires loaded rounds from the left); spread 8° → 6°; the tube glows only for salvos, holding its glow while one fires; blasts a little bigger.
**Trade-offs:** none new.
**Issues:** none.

## 2026-12-09 · Walker spike, step 4 · Missile pod: tap or charged salvo, splash (branch `spike/walker`)
**Built:** decisions W7–W11 in [`plans/spike-walker.md`](plans/spike-walker.md). `ChargeLimiter` + `FireLimiter.firesUnheld?()` (tap fires on release, a 2 s charge fires 6 by itself; 0.75 s / 4 s cooldowns); rocket acceleration on `Projectile`; `WeaponDef.splash`, `splash.ts` (nearest hull point, falloff), `Simulation.explode` / `blastReaches`, `DamageResolver.resolveSplash`; `Explosion` event, `Hit.projectile` / `Hit.splash`; `RunStats` one hit per shot. Render: missile projectile look, trails, backblast, `Vfx.blast`, nearby-blast shake, no casings, pod charge glow and HMG heat glow on `WalkerView`; HUD charge gauge. Tests: `ChargeLimiter` timing, rocket speed, splash math, splash in Rapier (falloff by hull distance, cover blocks, tanks don't shield, direct hit not doubled, never the shooter), run stats, HUD gauge.
**Trade-offs:** T-129, T-130.
**Issues:** first splash test showed the directly hit tank shielding its neighbor (the line to the neighbor's center crossed it); decided tanks don't block splash, only cover (T-130).

## 2026-12-09 · Walker spike, step 1 · Twin-stick walking (branch `spike/walker`, not merged)
**Built:** plan in [`plans/spike-walker.md`](plans/spike-walker.md). `VehicleCommand.move`; `LeggedLocomotion` (velocity eases toward the stick in any direction, hips turn toward the walking direction at a capped rate); `HullDef.shape: 'circle'` → Rapier ball collider; `WALKER` def (round hull, torso = turret, right-arm `HEAVY_MG`, left-arm placeholder `MISSILE_POD`). Input: `intentToCommand(..., twinStick)` turns WASD into a screen direction (W = +z, D = +x, diagonals normalized) and passes the stick's `direct` drive through; `WALKER_PAD_SCHEME` (left stick walk, right stick aim, RT / LT fire). `?chassis=walker` in the dev panel picks the player for waves and sandbox. Placeholder `WalkerView`: boxes, static legs, torso turns with the aim, arm recoil, hit flash, silhouette. Tests: `LeggedLocomotion`, walker def (whole ticks, speed cap, loadout, strafes in Rapier before the hips turn), twin-stick mapping, new weapon defs.
**Trade-offs:** T-127, T-128.
**Issues:** `tests/sim/defs/vehicles.test.ts` read tracked-only fields off the new `LocomotionDef` union; it now narrows to `tracked` first.

## 2026-12-09 · Pending items parked
- Brendan is short on testing time; everything waiting on him (pad run-through, pad aim settings, frame-rate profile, open look-and-feel decisions, the Kenney sound packs) is collected in [`pending.md`](pending.md), to raise with him later. Linked from CLAUDE.md's docs list.

## 2026-11-30 · M7 performance · Merged tank meshes; instanced casings
- **Brendan's reading (wave 5, everything on, MG firing):** 38 fps, cpu 16.7 ms = **sim 0.4** + **rest 16.3**, 452 draws. The simulation is negligible; the CPU goes to effects, overlays and draw submission.
- **Tank meshes merged:** `PrimitiveTankModel.mergeByMaterial` merges each moving node's (root, hull, turret, each gun) direct child meshes that share a material (`Mesh.MergeMeshes`, then `bakeTransformIntoVertices` with the node's inverse world matrix and re-parent), before shadows and silhouettes see them. **27 → 14 meshes per tank** (my earlier "~40" was an overestimate), so roughly half the tank draws in the main, shadow and silhouette passes. Materials are unchanged, so hit flash, heat glow and tread scroll still work; checked pixel-identical against the unmerged model (turned turret, pitched hull, hot coax).
- **Casings instanced:** each casing was its own mesh (a long MG burst left ~50 out, each a draw call). Now one mesh per kind with thin instances (matrix + color alpha per casing, parked below the floor when unused, never culled): one draw call per kind. Flight, bounces and the no-snap settle unchanged (checked in a test page).
- Brendan to re-measure. Remaining candidates if needed: pillars and crates (one mesh and material each, drawn again for shadows), and the ~90 pooled particle systems.

## 2026-11-30 · M7 performance · CPU-bound: sim vs render split; pointer picking off; arena frozen
- **Brendan's readings, wave 5, everything on:** res 1.5: 41 fps, cpu 15.3 ms, 463 draws. res 1: 46 fps, cpu 16.1 ms, 506 draws. Cutting ~45 % of the pixels gained only 5 fps, and our own frame code takes ~15–16 ms of a 16.7 ms budget: **CPU-bound now**. Prime suspect: ~460–500 draw calls (Babylon's per-mesh CPU work), i.e. mesh merging.
- **Counter now splits cpu** into `sim` (the ticks: physics, AI, pathfinding) and `rest` (effects, overlays, render submission), to confirm before the merge refactor.
- **Two cheap CPU fixes:** `scene.skipPointerMovePicking` (Babylon picked every mesh under the mouse on each move; we never use it, aim casts its own ray), and the arena's static meshes `freezeWorldMatrix()`.

## 2026-11-30 · M7 performance · CPU time and draw calls on the FPS counter
- **After the quick wins (Brendan):** everything on, ~40 fps average, dips to 37 (was 32 / 25).
- To decide the next step (mesh merging vs more pixel savings), the counter now also shows **cpu ms**: the average time our own frame code takes (sim ticks, effects, overlays, submitting draws), and **draws**: Babylon's draw calls last frame (`SceneInstrumentation`, `Renderer.drawCalls`). CPU time near the frame time means the CPU is the limit (merging meshes helps); well under it means the GPU is (pixels: resolution, shadows, bloom).

## 2026-11-30 · M7 quick wins · Render resolution cap, FXAA, smaller shadow map
- **Brendan's measurements** (wave 4–5, his Mac): everything on ~32 fps (low 25); silhouettes off 33–36 (30); bloom off ~40 (35); shadows off ~42 (33 when the cannon destroys a tank). Shadows and bloom cost most, and both scale with pixel count: fill-bound, made worse by rendering at full Retina density.
- **Changes (each undoable):** render density capped at **1.5×** (`engine.setHardwareScalingLevel`, `?res=1|1.5|2` in the dev panel; ~56 % of full Retina's pixels); bloom uses **FXAA instead of 4× MSAA** (MSAA multiplied every pixel's cost in the pipeline's buffer); shadow map **2048² → 1024²**. Picking and overlays are unaffected (Babylon converts pointer and screen positions using the same scaling level).
- Checked headless that the game renders at 2× device scale with the new settings (headless fps isn't meaningful). Brendan to re-measure. Next if still short of 60: merge each tank's ~40 meshes into a few (cuts main, shadow and silhouette draw calls together).
- This is early M7-3 (performance) work.

## 2026-11-29 · M6-7c · Flat silhouettes, FPS counter, casings out of the silhouette pass
- **Silhouette style:** Brendan prefers `flat`: now the default (`outline` stays selectable in the dev panel).
- **Casings had silhouettes (Brendan):** a casing flying over a tank was in front of it, so the silhouette pass treated it as cover and drew a tank-colored patch in its shape. Casings and crate chunks now draw in the effects group, after silhouettes and tanks.
- **FPS counter** top-left (`ui/FpsCounter`, `FrameStats` pure and tested): average fps and the slowest frame of each half second; red below 50. The "armor rule" label is gone from the health overlay (the dev panel shows the rule).
- **Performance (Brendan: some cost with everything on):** not changed yet; measured next with the counter and the dev panel's toggles. Likely suspects: rendering at the Retina pixel ratio (4× the pixels) with 4× MSAA in the bloom pipeline, the 2048² PCF shadow map, and silhouettes doubling tank draw calls (each tank is ~40 small meshes).

## 2026-11-29 · M6-7b · Silhouettes through cover
- **`TankSilhouette`:** a copy of every tank mesh (shared geometry, same parents, so it moves, turns and recoils with the tank), one shared material per style and faction: emissive color (player blue, enemies red), lighting off, `depthFunction = GREATER`, no depth write. Styles: `outline` (fresnel: opaque bright rim, clear middle; default) and `flat` (55 % see-through color). `?silhouette=outline|flat|off`, in the dev panel's Feel group, so Brendan can pick in play.
- **Draw order (`RENDER_GROUP`):** a reversed depth test alone would also fire where a tank's own turret covers its hull. So: arena in group 0, silhouettes in 1 (testing only the arena's depth), tank models in 2 (drawn normally over their silhouettes), particles and projectiles in 3 (so smoke and fire still draw in front of tanks); groups 1–3 keep the depth buffer.
- **Who shows (GDD §7):** `GameSession.silhouetted()` each frame: the player always; an enemy only while the player's tank has line of sight to it (the AI's `lineOfSight`), so cover still hides enemies; `Renderer.setSilhouettes` turns each tank's copy on or off.
- Checked in a test page: a tank half behind a pillar shows through it in both styles; a tank in the open shows nothing on itself. Cost: doubles tank draw calls; part of the M7 performance check.

## 2026-11-29 · Dev panel
- **Request (Brendan):** too many query options to keep track of; a way to toggle them easily.
- **`DEBUG_PARAM_SPECS`** (`app/debugParams.ts`): every option once, with label, group (Game, Feel, Debug views, Camera and controls), kind (toggle, choice, text), default and a one-line help. The parser's known names now come from it; tests check the list and the parser agree (every parsed field has a spec, every listed value parses cleanly, every choice's default is an option).
- **`devQuery` / `currentDevValues`** (`app/devQuery.ts`, pure, tested): the URL for the panel's values, listing only non-defaults in panel order; and the current values from the URL.
- **`DevPanel`** (`ui/DevPanel.ts`): ` (or a small DEV tab bottom-right) opens it; rows per option with a "changed" dot; "Apply & reload" / "Reset all". Options are applied by reloading, since most are read once at startup (renderer, physics, mode). Key and pointer events inside it are stopped so they never drive the tank or start the run; `DEV_PANEL_KEY` is excluded from "press any key".
- Checked in a test page (layout, current values, changed marker).

## 2026-11-29 · M6-5 · Bloom
- **`createBloom`** (`render/bloom.ts`): a `DefaultRenderingPipeline` on the game camera with only bloom on: threshold 0.72 (luminance), weight 0.35, kernel 48 px, glow pass at half resolution. The pipeline renders to its own target, bypassing the canvas's antialiasing, so it gets 4× MSAA; FXAA and image processing stay off. `BLOOM` holds the numbers. `?bloom=off`.
- Checked in the explosion test page, with and without: the fireball and muzzle flash glow hot orange-yellow with bloom (and read more like fire than without); a bright but non-glowing white box stays crisp, so the threshold keeps the arena sharp. Cost not yet measured with wave 5 (M7 performance check, alongside `?shadows=off`).
- Brendan will adjust the pad settings (stick aim, aim assist) after trying them (2026-11-30).

## 2026-11-29 · M5-8 · Controller crosshair on the aim line; aim assist
- **Crosshair (Brendan's idea):** with the controller, the reticle now sits on the first thing along the aim line (enemy, crate, pillar, wall) instead of 8 u out. New read-only query `SimQueries.firstHitPoint(from, to, radius, ignore)` (a swept circle of a shell's radius, through physics, so it matches where a shot goes); `Simulation.queries` now exposes the controllers' read-only view to the app (the field became `worldQueries`). If the hit is off-screen, `clipToView` (pure, tested) stops the reticle at the screen edge (24 px in) along the line from the tank. Mouse aim unchanged.
- **Aim assist (Brendan: hard to track an enemy):** `aimAssistTurn` (pure, tested): among enemies in line of sight, within 22 u and 8° of the aim, the one nearest the aim line pulls it at up to 1 rad/s (exactly closing small gaps, no overshoot), applied to the held stick aim (`StickAim.nudge` via `GamepadDevice.nudgeAim`) so it keeps tracking as they move. Controller only; `?assist=off`.
- **Slip while editing:** dropped a doc comment's closing `*/` in `Simulation.ts` (swallowed `tickCount`); typecheck caught it.
- **Tests:** `clipToView` (on screen, edges, corner), `aimAssistTurn` (capped pull, no overshoot, cone / range / cover, nearest wins), `?assist=`.

## 2026-11-29 · M5-7 · Gentler right-stick aim; crosshair
- **Report (Brendan, Xbox pad):** aiming with the right stick is hard; asked for lower sensitivity and a crosshair.
- **Why it was hard:** the stick's direction *was* the aim, and the turret chased it at 4 rad/s, so every wobble retargeted it, and the stick springing back to center passed through odd directions above the deadzone and flicked the aim on release.
- **`StickAim`** (`src/input`, pure, tested): the aim follows the stick only when pushed past half way; it swings toward the stick's direction at up to 3 rad/s × push (a partial push is slower, for fine control), and holds otherwise. Used by `GamepadDevice`; device activity still comes from the raw stick, so a held aim doesn't keep the pad "active". `STICK_AIM` in bindings.ts.
- **`Crosshair`** (`src/ui`): while playing, a reticle on the ground at the aim point (mouse or stick) and a small dot where the barrel points at the same distance, from the interpolated tank and turret (`Renderer.drawnTransformOf`). The system cursor is hidden over the game while playing.
- **Tests:** `StickAim` (first push aims, capped swing, slower partial push, holds through the release flick, short way round).

## 2026-11-25 · M6-4 · Crate chunks, tread marks, MG heat glow; cannon case at 0.3 s
- **Cannon case delay** 0.4 → 0.3 s (Brendan).
- **Crate chunks:** the session remembers each crate's position and size from `EntitySpawned` (props don't move); on its `EntityDestroyed`, `Renderer.breakCrate` fires wood dust and splinters and `CrateChunks` throws 6 boxes (0.25–0.45 u) out and up from the crate's volume: tumbling, one bounce (`stepCasing`), lie 2.5 s, fade 1.2 s. Pool of 36. `CRATE_HEIGHT` now exported by `PropView`.
- **Tread marks:** `TreadMarks` lays a 0.32 × 0.5 u dark print under each track (`trackPoints`, tested) whenever that track has moved 0.45 u, so pivoting in place prints too. One ground mesh drawn as 1200 thin instances (matrix + color buffers, per-print alpha from `markOpacity`: 0.32 held 3 s, faded over 4 s), reused oldest-first. **Bug found while checking:** the mesh was culled because its bounding box came from the parked (y −100) prints; `alwaysSelectAsActiveMesh`.
- **MG heat glow:** each gun's barrel tube now has its own material (same steel), so one can glow alone; `TankModel.setGunHeat(hardpoint, heat)` adds `heatGlow(heat)` (none below 25 %, red to bright orange at full) on top of the hit flash; `TankView` reads each weapon's heat limiter every frame. From the game camera the coax is thin and partly hidden, so the glow reads as an orange glint at the tip; first strength was too faint, raised.
- Checked in a test page: chunks burst and settle, tread arcs clean (bold; opacity is one number), heat glint visible. Not yet seen in a fight.
- **Tests:** `trackPoints` (sides by heading), `markOpacity`, `heatGlow`.

## 2026-11-25 · M6-2c · Casing polish
- **Brendan's notes:** the cannon case should come out a moment after firing, during the reload; it should bounce once more; settling "clicks into a position unrelated to its motion"; MG brass should come out of the coax's side (left).
- **Delay:** `TickQueue` (`src/app`, pure, tested) holds casings by sim tick; the cannon's is due 0.4 s (24 ticks) after the shot, MG brass at once. Pause and hit-stop hold it back too. Thrown from the breech's position at that moment.
- **Bounces per kind:** `CasingKindDef.bounces`: MG 2, cannon 3.
- **No snap:** the snap was my random yaw on settling. Tumbling is now a quaternion turn about a random axis, slowing to 55 % at each bounce; on settling the casing slerps over 0.2 s (`settleEase`) into lying flat pointing the way its long axis already pointed (`lyingYaw`, flattened onto the floor). Casings leave the breech lying across the gun rather than upright.
- **MG brass to the left:** the coax sits 0.2 u left of the cannon; `side` is now signed (negative = left).
- **Tests:** `TickQueue`; `lyingYaw` (follows the axis, upright fallback); `settleEase`; three bounces for the cannon case.
- **Check-chain failures explained:** my combined check-and-commit commands run outside the sandbox (for `gh`), where `$TMPDIR` is a different folder (known environment issue), so logs and scripts written to `$TMPDIR` inside weren't there. Checks now run from a script in the session scratchpad (same absolute path both ways) that names any failing step.
- **The flake, found:** with the script naming the step, the culprit was `tests/sim/core/determinism.test.ts` timing out at Vitest's 5 s default while the full suite ran in parallel (two 600-tick real-physics runs). `testTimeout` raised to 20 s in `vitest.config.ts`; a real hang still fails.

## 2026-11-25 · M6-2b · Shell casings
- **`stepCasing`** (`render/vfx/casingMotion.ts`, pure): gravity 12 u/s², each floor bounce keeps 45 % of vertical and 60 % of horizontal speed; **two bounces** (Brendan), then it settles and stops. `casingOpacity`: solid for 3 s, then fades over 1.5 s ("take a little while to fade", Brendan).
- **`Casings`** (`render/vfx`): pooled cylinders per kind, reused oldest-first (80 MG at 12 rounds/s covers ~6.5 s of fire; 12 cannon). MG: 0.16 × 0.055 u brass, thrown 1.8–3 u/s to the gun's right and 1.8–2.8 u/s up, tumbling fast. Cannon: 0.42 × 0.13 u case, thrown back 1.4–2.2 u/s and up 2.2–3.2 u/s out of the turret's back (0.9 u behind the breech). Each lies at a random angle once settled. Sizes are enlarged from life so they read from the game camera.
- **Breech:** the session works it out from the sim (`mountOrigin` + the hardpoint's offset along its facing), since `ShotFired.origin` is the *clear* muzzle point and may be cut short by an obstacle.
- Checked in a test page: MG brass scatters to the right, the case goes out back, both settle, then fade. Not yet seen in a fight.
- **Tests:** exactly two bounces then rest, never below the floor, speed lost per bounce, resting stays put; opacity hold and fade.

## 2026-11-25 · M6-3 · Explosions
- **Trigger:** a `Hit` with `destroyed` on a tank (surface `metal`) → `Renderer.explode(id, point)`, placed at the tank's last drawn position (events are delivered before the frame renders, so the view still holds it), falling back to the hit point.
- **Pieces** (data in `effects.ts`): `fireball` (12 warm additive puffs, swelling and darkening to red), `blastSparks` (34 stretched sparks), `debris` (14 dark bits falling), an explosion light (`MuzzleLights.flash` now takes a strength and length: 5× for 0.35 s), a **smoke column** (`SmokeColumns`: one shared particle system; each column emits 14 puffs/s for 2 s at the wreck, rising, swelling ×2.6, fading over 1.2–1.8 s; `emissionThisFrame` keeps the rate exact at any frame rate), and a **burn mark** (`Scorches`: 16 pooled floor discs, the soft texture as opacity, held then faded over 25 s, oldest reused).
- `addFade` moved to its own `particleFade.ts` (it had made `Vfx` and the trail/column modules import each other).
- **Look fixes while checking (test page at the game camera):** the fireball blew out to white (overlapping additive puffs plus the impact `flash`): darker orange start, fewer puffs, no `flash`. Smoke column thickened. Not yet seen in a fight.
- **Tests:** `emissionThisFrame` (exact rate over a second, several per slow frame), `scorchOpacity` (hold, fade, gone).
- **"math", not "maths"** (Brendan): replaced in code comments and docs; saved as a standing preference.

## 2026-11-25 · M6-7a · Shadows; stronger cannon shake
- **Shadows:** a `ShadowGenerator` (2048², percentage-closer filtering, medium quality, bias 0.004, normal bias 0.02, darkness 0.28) on the existing sun, positioned 60 u back along its direction. Casters opt in through `render/shadows.ts` (`castShadow`: a weak-set registry; casters also receive): every tank part (after the model is built), pillars and crates (`PropView`), walls (`ArenaView`). The shadow map's `renderListPredicate` checks the registry each frame, so tanks and crates that appear or vanish mid-run need no wiring. Floor and terrain receive. `?shadows=off` for the M7 performance check.
- Checked headless on the title screen: soft shadows from every prop, wall and the tank, falling up-screen and left. Not yet checked for acne or cost with wave 5 on screen.
- **Cannon shake (Brendan: "not really noticeable"):** trauma 0.22 → 0.4. Shake is trauma², so 0.22 moved the camera ~0.03 u; 0.4 moves it ~0.1 u, still below being hit (0.45). Brendan liked the rest of the shake and the hull flash.

## 2026-11-25 · M6-1b · Screen shake, hit-stop, hit flash
- **`CameraShake`** (`render/camera`, pure, tested): trauma 0..1, decays 2 / s; offset = 0.6 u × trauma² along two summed sines (smooth, repeatable). `SliceCamera.follow(target, dt, shake)` adds it after clamping. Trauma (`SHAKE_TRAUMA`): your cannon 0.22, you hit 0.45, any kill within 12 u of you 0.5. `?shake=off`.
- **Hit-stop** (`app/HitStop`, pure, tested): 60 ms, only when *you* destroy a tank (plan D7 (b)). The frame loop skips ticking while frozen; rendering continues; fire presses during the freeze are kept for the next tick (only menus drop them). `?hitstop=off`.
- **Hit flash:** `TankModel.setFlash(amount)` (new on the interface; `PrimitiveTankModel` sets every material's emissive), driven by `TankView.hitFlash()` on each `Hit`: 0.85 strength, fading quadratically over 0.12 s (`hitFlash`).
- **Plan:** shadows (M6-7a) moved up to straight after this task (Brendan); bloom is its own task.
- Not seen in play yet: sizes and amounts are starting values in `effects.ts`.

## 2026-11-25 · M6-2a · Muzzle flash, recoil, cannon smoke trail
- **Recoil:** `TankView.recoil(hardpoint)` on `ShotFired`; `recoilOffset(age, kick, returnTime)` (pure): snap back by the kick, ease home (quadratic). Cannon 0.3 u over 0.28 s, MG 0.04 u over 0.06 s (`RECOIL` by barrel look). Moves the model's gun node; the sim's barrel is unchanged.
- **Muzzle flash:** `muzzleCannon` (fire thrown forward), `muzzleSmoke` and `muzzleMg` bursts along the shot's heading; for the cannon, a pooled warm `PointLight` (2 in the pool, 2.2 intensity, 7 u range, 0.08 s; `flashIntensity`). Lights stay enabled at zero brightness to avoid shader recompiles.
- **Smoke trail (Brendan):** `ShellTrails`, one 3000-particle system for all cannon shells (yours and enemies'). Each frame `pointsAlong` lays puffs every 0.3 u along the stretch each shell's drawn position moved (carry keeps spacing even across frames), placed via Babylon's `startPositionFunction`. Puffs drift, rise, swell ×2.4 and fade over 0.9–1.4 s; the trail stops when the shell does. MG tracers have none.
- **Look fixes while checking:** first trail read as a dotted line: the generated smoke texture was faint in the middle of its quad, and fading from birth made grown puffs invisible. Fuller puff texture, bigger start size, and a `fadeFrom` hold (trail 35 %, dust and muzzle smoke 30 %).
- Checked in a test page driven like the game (beginFrame/endFrame, game camera distance): flash pop and light visible, trail continuous and gone by ~1 s. Not yet seen in a fight.
- **Tests:** `recoilOffset`, `flashIntensity`, `pointsAlong` (even spacing, carry across frames, short and zero steps).

## 2026-11-25 · M6-1c · Particles ran at 6 % speed
- **Bug (Brendan):** sparks floated "like lightning bugs", effects lingered "like slow-mo".
- **Cause:** Babylon times particles (and its own animations) from the engine's frame clock, measured in `engine.beginFrame()`, which `runRenderLoop` calls. Our app drives rendering from its own loop (sim ticks first) and only called `scene.render()`, so Babylon's delta time stayed 0 and it assumed its 1 ms minimum: an animation ratio of **0.06**. Particles moved at 6 % speed and lived ~16× longer. My M6-1a test page used `runRenderLoop`, so it looked right there.
- **Fix:** `Renderer.render` calls `engine.beginFrame()` / `endFrame()` around `scene.render()`. Measured in a page driven like ours: ratio 0.060 before, 0.954 after. Nothing else used Babylon's clock (tank motion, camera, gate blink and HUD use our frame time).
- Also learned: headless Chrome barely fires `requestAnimationFrame`, which is why headless game runs never reached a spawn; timer-driven test pages work.
- The M6-1a effect sizes and lifetimes were judged under the bug in play; Brendan to re-judge now.

## 2026-11-24 · M6-1a · Effect system and impacts
- **`Vfx`** (`render/vfx`): builds 6 pooled Babylon `ParticleSystem`s per effect def at startup and reuses them round-robin for bursts (`burst(effect, point, height, normal)`); `clear()` on a new run. Lifetimes and speeds in seconds (`updateSpeed` 1/60, scaled by Babylon's animation ratio, so frame-rate independent). Babylon size gradients are absolute sizes, so each def's size range is scaled by its `growth` at end of life.
- **Effects as data** (`effects.ts`): flash, sparks, sparksSmall, dust, dustSmall, chips, woodDust, splinters; `impactEffects(surface, look)` picks them. **`sprayCone`** turns the impact normal into Babylon's direction1 / direction2, so sparks and dust leave the surface. **`particleTextures.ts`** draws a soft dot, a lumpy smoke puff and a spark glow on canvases (T-126: Kenney's site returned 403 to the download).
- **Impacts:** `ProjectileImpact` → `Renderer.impact` with the surface: tank = metal, crate = wood, pillar or wall = stone, remembered by `GameSession` from `EntitySpawned`. The M3 placeholder `ImpactFlashes` is deleted.
- **Sizing:** first sizes were ~2–3 px at the game camera (34 u); scaled up (sparks 0.14–0.22 u, shell dust 0.45–0.75 u growing ×2.2). Checked in a Babylon test page at the game's camera distance and angle; real look to judge in play.
- **Tests:** impact effect choice per surface and look; every def sane (ranges, fades to 0 alpha, lives ≤ 1.5 s); `sprayCone` (along the normal, lift, sideways spread, no normal).
- Trade-offs: T-126.

## 2026-11-24 · M6 plan approved
- Saved [`plans/m6-juice.md`](plans/m6-juice.md). Brendan's calls: particles **written in TypeScript as effect defs** (A) for now, after comparing built-in presets (B) and the Node Particle Editor (C; the industry-standard visual-editor style, kept as an option for one hero effect); **hit-stop only on the player's kills** (b) with `?hitstop=off`; **cannon smoke trails** added (Brendan); no wrecks (post-slice backlog); silhouette style decided at the end of the slice. Bloom explained. Sounds: Kenney CC0 packs, Sonniss GDC bundles if heavier sounds are needed. GDD §8 and milestones updated.

## 2026-11-24 · M5 close
- All M5 tasks done (M5-1 to M5-6b, plus 5-4b input fixes). Brendan played a win, a loss and pausing with keyboard and mouse. The gamepad run-through is deferred to an open follow-up, required before slice sign-off.

## 2026-11-24 · M5-6b · Off-screen arrows
- **`edgeArrow(target, width, height, margin)`** (`src/ui`, pure): none while the target is inside the view less a margin; otherwise the point where the center→target line meets the inset border, and its angle.
- **`EdgeIndicators`** (per `GameSession`): enemy chevrons (orange-red, 26 px) for every enemy outside the view; gate chevrons (yellow, 32 px, blinking at the panel's 4 Hz) for gates in their 1 s `GateWarning` outside it. Enemies are measured at their drawn (interpolated) position, 0.8 u up. Colors set per frame in script, not by CSS animation (Safari stale paint, M3-6 / M4-5d). Checked in a static page; first size read small, enlarged.
- **Tests:** `edgeArrow` (on screen → none; right, top, corner; margin band).

## 2026-11-24 · M5-5 · Run stats and summary
- **`RunStats`** (`src/app`, pure): fed by the session's `ShotFired`, `Hit`, `WaveCleared` handlers; `setTicks(simulation.tickCount)` at `RunEnded`. Waves cleared, time (sim ticks, so pauses don't count), kills (player hits with `destroyed`), per-weapon fired / hit for the player's loadout in order (a weapon never fired shows "no shots"), damage taken (every hit on the player). The player is the only tank on its side, so any vehicle it hits is an enemy: no faction lookup needed. `formatRunTime` (m:ss), `formatAccuracy` ("12 / 20 hits (60%)").
- **Summary screen:** `MenuContent.table` (label–value grid): waves cleared, time, kills, cannon and machine gun accuracy, damage taken; seed underneath. Checked in a static page.
- **Tests:** shots and hits per weapon (enemy shots ignored), loadout listed when unfired, kills (not friendly-fire kills), damage taken from anyone, waves and time; formatting.

## 2026-11-24 · M5-4b · Title keys reaching the tank; P to pause
- **Bug (Brendan):** on the title, F / Space fired and WASD drove as the menu went away. The key that started the run was still held when play began, and driving and firing are hold-to-act. My M5-4 fix only dropped the starting frame. **Fix:** `InputGate` (`src/input`, tested): after start, resume or restart, drive and fire stay idle until a frame with nothing held; aim passes.
- **Esc exits fullscreen (Brendan):** browsers reserve Esc for leaving fullscreen and Safari offers no way to capture it (Chrome's Keyboard Lock API isn't in Safari). Added **P** as a pause key (`MENU_KEYS.back`); Esc still pauses, and the pad's Start is unaffected. GDD §3 controls updated.

## 2026-11-24 · M5-4 · Title, pause, summary, restart
- **`GameFlow`** (`src/app`, pure): title → playing ⇄ paused; `RunEnded` → ending (sim keeps ticking for 1.5 s defeat / 2 s victory, T-125) → summary. Pausing = not ticking.
- **`GameSession`** (`src/app`): one run's sim (seed new each run, `?seed=N` pins it), mode or sandbox scene, fire-warning signs, health overlay, AI labels, and its event wiring. Restart / Title dispose it and build a new one (T-124); `Renderer.resetWorld()` (new `RenderBridge.clear`, `ImpactFlashes.clear`, `ArenaView.clearWarnings`, `SliceCamera.reset`) forgets the old run's views. `main.ts` now owns only the app-lifetime pieces and the frame loop; it skips drawing while a session is being built, and the renderer gets its arena from `SLICE_ARENA` rather than a sim.
- **Menus:** `MenuScreen` (title "HARDPOINT / press any key / A", pause Resume / Restart / Title, summary VICTORY or DEFEAT with waves cleared and the seed, Restart / Title), `MenuNavigator` (wrapping highlight), `MenuInput` + `menuMapping` (keys from `MENU_KEYS`, pad A / B / Start / D-pad / stick, new presses only). Esc / Start pause and resume; window blur or a hidden tab pauses. HUD hidden on the title; banners only in play. The key that starts or resumes doesn't reach the tank.
- The sandbox (`?mode=sandbox`) starts in play (no title), can pause, never ends.
- Checked headless: title renders over the idle arena, no console errors. Pause, restart and summary not exercised headless (no key input there): Brendan to check in play.
- **Tests:** `GameFlow` (start, pause/resume rules, defeat 1.5 s and victory 2 s holds, no pause while ending, new run), `MenuNavigator` (wrap, hover, reset, empty), `menuMapping` (keys, pad buttons, held button once, stick once per push, first poll), `?seed=`.
- Trade-offs: T-124, T-125.

## 2026-11-24 · M4-5d · Reddish artifact near the fire warning
- **Report (Brendan):** sometimes a reddish artifact under an enemy's barrel and the hazard sign just before it fires.
- **Likely cause:** in its last 30 % the sign switched to a CSS `filter: drop-shadow(...)` orange glow while moving every frame to follow the tank. Safari leaves stale paint behind filtered elements that move (same family as the M3-6 armor-bar bug). Not reproduced here (no Safari headless); matches when and where it appears.
- **Fix:** no CSS filters on the sign. The glow is an orange outline drawn inside the SVG (brighter and wider while blinking), the drop shadow a dark offset copy of the triangle. No other CSS filters in `src/ui` or `src/render`.
- Brendan to confirm in Safari; if it persists, the next suspect is the sign's per-frame `transform` on a layer over the WebGL canvas.

## 2026-11-24 · M5-6a · Run HUD: wave line, banners, repair flash
- **`waveHudState(status)`** (`src/ui/waveHud.ts`, pure): "Wave n / 5"; enemies left while a wave is on; "Next wave in n" in the breather (whole seconds, never 0); the banner for the phase: "WAVE n / 5" (banner), "WAVE CLEARED", "VICTORY", "DESTROYED".
- **`Hud`:** a top line with the wave and enemies or countdown (hidden in `?mode=sandbox`); `flashRepair(amount)` on `BreatherStarted`: green glow on the armor bar and "+20" beside the number, fading out (box-shadow and color animations, not row opacity, per the M3-6 Safari fix).
- **`Banner`** (`src/ui/Banner.ts`): big center text that pops in when it changes; shown purely from the mode's phase, so it can't drift from the sim.
- Console wave logs removed (the run end is still logged until the summary screen, M5-5).
- Checked in a static page (Chrome): wave line, countdown, banner, repair flash. First layout put the "+20" mid-row; grouped it with the armor number.
- **Tests:** `waveHudState` (fighting line, wave banner, cleared, countdown rounding, victory/defeat).

## 2026-11-23 · M5-3 · Breather and repair
- **`Health.repair(amount)`:** adds up to max, returns what was actually added; a destroyed vehicle can't be repaired.
- **`WaveSurvivalMode`:** when "WAVE CLEARED" ends, the breather starts with the player repaired by the cleared wave's `repair` × max armor (20 % for waves 1–4; wave 5 has none, as it ends the run), and emits **`BreatherStarted { wave, seconds, repaired, healthNow }`**. The 5 s countdown is `status.secondsLeft`; nothing spawns until the next banner. Console log until the HUD (M5-6a) shows it with a green flash.
- **Explained to Brendan:** `GameMode.ts` is only the interface; the per-mode rules (what a death means for the run) live in `WaveSurvivalMode`, inside the sim; the `Simulation` core keeps the rules that are the same in every mode.
- **Tests:** `Health.repair` (adds, caps, reports, ignores negatives, not when destroyed); breather repairs 20 once (50 → 70), capped at max (95 → 100, reports +5), counts down 5 s with no warnings or spawns, then wave 2's banner.
- Trade-offs: T-123.

## 2026-11-23 · M5-2 · Gate warnings and blocked gates
- **`GateSpawner`** (`sim/modes`, split out of `WaveSurvivalMode`, which now only runs phases): a wave's groups become **spawn units** (a `one-gate` group = one unit of 1–2 tanks; a `spread` group = one unit per tank). Each unit: scheduled → **warned** 1 s before it's due (`GateWarning { gate, count, seconds }`) → spawned; gate picked by the sim `Rng` among *free* gates, unused-this-wave first. If its spots aren't clear when due (any vehicle, the player included, within `slots.clearance` 3 u), it warns at another free gate and comes out 1 s later; with none free it waits and warns as soon as one clears (T-121). Timing unchanged when nothing blocks (wave 1's tank still emerges as the banner ends).
- **Render:** `ArenaView` gives each gate panel its own material and blinks it orange at 4 Hz for the warning (`Renderer.warnGate`; T-122). Not seen in motion: headless Chrome doesn't advance the game far enough to reach a spawn.
- **Answered:** gate doors opening as tanks come out → post-slice backlog (could fold into M6).
- **Tests:** warning 1 s before the spawn at the same gate; spread group warns all three gates at once, a pair warns with count 2; gate blocked when due → re-warn elsewhere, spawn 1 s later there; all gates blocked → no warning or spawn, enemies left still 1, then warn and spawn once one clears. M5-1 tests unchanged and passing.
- Known environment issue added: `set -e` didn't stop a `;` chain; gate with `&&`.
- Trade-offs: T-121, T-122.

## 2026-11-23 · M5-1 · Game mode and waves
- **`GameMode`** (`sim/modes`): `start` (spawn the starting entities), `update` every tick after removals, `outcome`. `ModeContext` gives the tick, world, arena, events and `Rng`. `Simulation` takes `mode?` beside `populate`. `modes/index.ts` placeholder removed.
- **`WaveSurvivalMode`:** phases banner (2 s) → fighting → cleared (1.5 s) → breather (5 s) → next wave; victory as soon as the last wave clears; defeat the tick the player's tank is gone, in any phase. Spawn groups emerge `at` seconds after the banner, `one-gate` side by side in the gate's two slots (2.4 u apart, 2.5 u in) or `spread` one per gate; gates shuffled with the sim `Rng`, unused-this-wave first (T-120). Enemies count as destroyed once gone from the world (T-119). `status` (phase, wave, enemies left incl. unspawned, seconds left) for the HUD. Events `WaveStarted`, `WaveCleared`, `RunEnded`; `secondsToTicks` in `core/time`.
- **Data:** `modes/WaveDef.ts` types; `defs/waves.ts` `SLICE_WAVES` (the plan's five waves, repair 20 % after waves 1–4). The 1 s gate warning is in the timing data but used from M5-2.
- **App:** the page now runs the waves by default; `?mode=sandbox` brings back the M4 debug scene (`?enemies=`, `?dummies=`), `?wave=N` starts at wave N. Wave events go to the console until the HUD shows them (M5-6a). Restart is still a page reload until M5-4.
- **Tests:** mode against real Rapier on the slice arena (unkillable player, enemies removed by the test): banner timing to the tick, lone tank centered 2.5 u inside a gate facing in, clear only when all spawned are gone and unspawned count as left, cleared + breather = 6.5 s to the next wave, one-gate pair 2.4 u apart, spread uses all three gates, a later group takes an unused gate (5 seeds), gates vary by seed and repeat with it, defeat in any phase with no spawns after, last wave wins at once, a whole run spawns 1/2/3/4/5 then victory, same seed same run, start wave validated. Wave defs: 1→5 tanks, whole ticks, placeable groups, repair 0–1.

## 2026-11-23 · M5 plan approved
- Saved [`plans/m5-waves.md`](plans/m5-waves.md). Brendan's changes to the draft: wave difficulty has several levers, not count only (timed spawn groups, together or staggered, one gate or spread; gates picked by the seed each run so the order can't be learned; repair set per wave); gate warning **1 s**, not the GDD's 2 s; crates resetting stays out (post-slice). GDD §2 updated. Off-screen arrows are M5-6b.

## 2026-11-23 · M4 close
- All M4 tasks done (M4-1 to M4-6, plus 4-5b/4-5c telegraph changes). Done-when: paths around cover, engages, repositions, never permanently stuck (tests: pathfinding, follower sweep, state transitions, real-Rapier hunts). Brendan: "functional for now".
- **Deferred to after the slice** (post-slice backlog in `milestones.md`): an AI polish pass, and **difficulty levels** whose first knob is aim lock during the fire warning (easy: lock when the warning starts; middle: lock for its last part; hard: track to the shot, as now). Context: with tracking, a shell at 70 u/s from 8–12 u can't be dodged even at full speed sideways (~1 u travel during flight vs ~1.2 u needed).

## 2026-11-23 · M4-6 · Hold fire with an ally in line
- **`SimQueries.firstVehicleHit(from, to, radius, shooter)`:** the vehicle a swept circle would strike first; undefined if a wall or cover comes first. Fakes updated (`fakeWorld` treats hulls as 1 u discs).
- **`AiController`:** while on target, casts 0.3 u wide (`EngageDef.allyCheckRadius`: shell 0.07 + spread margin) along the turret heading to the target's distance; if the first vehicle is an ally it releases the trigger. Checked every tick, so an ally driving in mid-windup cancels the shot (the sign disappears). Friendly fire itself stays on. `debug.allyInLine`; `?ai=on` shows "engage · ally in line".
- **Finding:** in four real-Rapier hunts (2–3 enemies, 40 s, still player) there were **0 friendly hits with or without the check**: the sight rule (an ally in between blocks sight) and firing-spot spacing already prevent most. The check adds margin for spread and for allies just off the thin sight ray.
- **Tests:** controller (ally between → hold; moves out → fire; ally arrives mid-windup → release; ally beyond the player or a hostile between → fire; ally 1.2 u off the line → hold); real Rapier `firstVehicleHit` (tank between, ignores shooter, pillar first → none, tank just off a thin sight line → hit).
- Trade-offs: T-118.

## 2026-11-23 · M4-5c · Telegraph tuning: 0.5 s, smaller sign
- Brendan tried the 0.4 s hazard sign in play (and confirmed the armor-bar fix in Safari). Changes: windup **0.4 → 0.5 s** (30 ticks; enemy shots every 2.9 s) and the sign **34 → 24 px** wide.
- **Tests:** windup timings moved to 30 ticks (shots at 30, 204, 378); test windows lengthened to fit the later second shot. T-117 updated.

## 2026-11-23 · M3-6 fix · Armor bar stale green in Safari; one number format
- **Bug (Brendan, Safari):** below 30% armor the bar showed red at the right width plus a stale green piece out to where it went critical, still there at 0. Cause: the critical pulse animated the whole row's `opacity`, which puts it on its own compositing layer; Safari then didn't repaint the area the fill shrank away from. Chrome repaints, so a headless Chrome check showed nothing. **Fix:** the pulse now animates the fill's `background-color` (red ↔ dark red), so there's no separate layer. Not yet checked in Safari by me (no headless Safari here).
- **Mismatched numbers:** the HUD showed armor rounded up to whole numbers, the health bar over the tank one decimal. Both now use **`amountLabel`** (`src/ui/amountLabel.ts`, replaces `damageLabel`): one decimal, whole numbers plain, float noise rounded away (84.4, 25, 32.5). The damage numbers use it too.
- **Tests:** `amountLabel` (formatting and float noise). One full `npm test` run had 4 determinism/hunt tests fail; they passed alone and on the next full run (likely timeouts under load). Watch for it recurring.

## 2026-11-23 · M4-5b · Hazard-sign fire telegraph; windup 0.4 s
- **Why:** Brendan wasn't convinced by the orange muzzle sphere. Options discussed: aim line, ground marker, hull flash, barrel pull-back, sound, particles, or slow shells instead of a windup. Brendan picked a hazard-label warning sign by the barrel.
- **`TelegraphSigns`** (`src/ui/`): an inline-SVG warning triangle (black edge, black "!") over the shooting gun's muzzle, 34 px, fixed on screen. Dark amber at first, it fills hazard-yellow from the bottom over the windup (full = the shot), pops in with a small overshoot, and blinks with an orange glow for the last 30%. Removed on `ShotFired`, `TelegraphCancelled`, the shooter disappearing, or 0.1 s past its time. The animation is the pure `telegraphSignFrame` (`src/ui/telegraphSign.ts`).
- **`Renderer.muzzleScreenPosition`:** the sim's muzzle offset applied to the tank's interpolated position, so the sign doesn't jitter at 60 Hz ticks. `render/vfx/TelegraphGlows` deleted.
- **Windup 0.3 → 0.4 s** (24 ticks) in `INSURGENT_CANNON`: enemy shots every 2.8 s (was 2.7). Reload left at 2.4; drop it to 2.3 if enemies feel slow.
- **Shell casings** added to M6-2 and GDD §8 (Brendan's polish idea).
- **Tests:** sign frame (fill 0 → 1 exactly at the shot, pop-in, urgent at 70%, expiry); windup tests moved to 24 ticks (shots at 24, 192, 360). Sign look checked in a static screenshot; not yet seen in a live fight.
- Trade-offs: T-117.

## 2026-11-23 · M4-5 · Fire telegraph (windup); barrel hits deal damage
- **`WindupLimiter`:** trigger held `seconds` (insurgent cannon: 0.3 s = 18 ticks) before the shot; releasing cancels; each shot needs a fresh windup. **`Weapon`** updates other limiters first and feeds windups "held and otherwise ready", so the windup is the last 0.3 s before each shot (insurgent cadence 2.4 + 0.3 s). `Weapon.telegraph()` reports started / cancelled per tick; the sim emits **`ShotTelegraphed`** (shooter, hardpoint, weapon, seconds) and **`TelegraphCancelled`**.
- **Placeholder glow** (`render/vfx/TelegraphGlows`): an orange sphere at the muzzle, swelling over the windup and following the turret; ends on `ShotFired`, a cancel, or timeout. M6 replaces it. Not yet seen in motion by me (headless capture can't reach an enemy shot quickly).
- **AI:** keeps holding through aim drift up to 3 × 2° once a windup runs (`EngageDef.holdSlack`), so tracking you doesn't cancel every telegraph (T-116).
- **Barrel hits deal damage** (Brendan): `ArmorDef.barrel` multiplier, ×0.65 like the front (my pick: barrels sit over the front, so it reads as hitting armor); `Hit.face` is `'barrel'` for these. GDD §3/§5 and M3 plan D17 amended (T-114).
- **Tests:** WindupLimiter (18 ticks, release resets, fresh windup per shot, progress), Weapon (windup after reload: shots at 18, 180, 342; telegraph 18 ticks before each; cancel; player cannon unchanged), sim events (telegraph then shot at +18; cancel), AI hold slack, barrel hit = 32.5. The insurgent firing test window grew from 150 to 200 ticks for the extra 0.3 s.
- Trade-offs: T-114, T-115 (windup special-case in `Weapon`), T-116.

## 2026-11-23 · M4-4b · AI controller, firing spots, debug scene
- **`AiController`** (`vehicles/controllers`): GDD §5 states. *Advance*: pick a firing spot, follow a path to it (replan every 0.5 s, staggered by id; re-pick if the spot loses sight or the target moves off the rings), gun along the path. *Engage*: stop, turn the hull until the target is within 15° of the nose, track with the turret, hold the trigger when within 2° and in sight. *Reposition*: after 1.5 s without sight, the target behind (> 135°) within 8 u, out of range (> 16 u), or the follower gave up; picks a new spot ≥ 3 u away. *Idle*: no living hostile. `debug` snapshot for the views.
- **`chooseFiringSpot`** (`ai/FiringSpots`): 72 candidates (rings 8/10/12 u × 24), open and with sight; cost = distance + 6 near an ally (< 4 u) − 4 beside cover when repositioning; best 6 get a real path check. `EngageDef` in `AiDef`; `aimLead` 0.
- **Debug scene** moved to `app/debugScene.ts`: player + `?enemies=0..3` hunters (top, left, right gates, 2.5 u inside), `?dummies=on`. Circler removed (T-49, T-98 closed). **Debug views:** `?ai=on` (path line, spot ring, state label), `?nav=on` (blocked cells, thin instances, rebuilt when the grid changes).
- **First real run:** from the top gate the insurgent went round the center pillar to a spot 12 u from the player, engaged at ~8 s and landed 7.8-damage front hits (some stopped on the player's barrel: no damage). With three enemies and a normal player, the player died inside 20 s (the test now uses a tough player to check positions).
- **Tests:** state transitions with a fake world (`tests/sim/ai/fakeWorld.ts`: real nav-grid rules, hand-moved vehicles, scripted sight): spot on the rings, nearest spot, arrive+sight → engage, arrive without sight → reposition, idle, hull turning and the 15° band, fire only aligned and in sight, no lead, lost sight 1.5 s → reposition ≥ 3 u, target behind, out of range. Spot choice: sight/open filter, ally spacing, cover trade-off, min move, none. Real Rapier: top-gate hunt hits a still player; three gates all engage at separate spots; same seed → identical hunt.
- Trade-offs: T-110 (ties by order), T-111 (straight-line scoring), T-112 (cover = any blocked cell), T-113 (fire only when engaging).

## 2026-11-23 · M4-4a · Path following and stuck recovery
- **`PathFollower`** (`sim/ai`): pure-pursuit steering toward a point 2 u along the path; turn ∝ heading error (full at 25°); pivot in place beyond 60°; throttle eases with error and over the last 2 u (min 0.25); stops within 0.5 u. Reports the steering point (`toward`) so the controller can aim the turret along the path.
- **Stuck recovery (D7):** a 1 s window with < 0.3 u moved and < 15° turned → reverse 0.6 s with a turn (alternating side), then `replan`; after 3 back-offs toward the same goal, `gave-up`. Pivoting counts as progress.
- **`AiDef`** (`sim/ai`) with `INSURGENT_AI.driving` in `defs/ai.ts` (D17); engagement fields come in M4-4b.
- **Issue 1, barrel snag:** the first real run stalled next to the center pillar. The turret is stabilized, so while the hull turned to go round, the barrel kept pointing straight at the pillar and its tip (1.6 u from the pivot) caught the face. Fix: the follower reports its steering point and the controller aims there (T-108).
- **Issue 2, paths too close to cover:** a 20-trip sweep had one trip give up beside a crate. The grid only kept cell *centers* 1.0 u from cover, but straightened paths run anywhere inside open cells, so they could pass ~0.65 u from cover; the tank is 0.8 u half-wide. Fix: a cell is open only if every point in it is ≥ 1.0 u away (center test + half the cell diagonal). NavGrid tests updated to the new rule, plus a property test over every open cell's corners.
- **After the fixes:** 60/60 sweep trips (3 seeds) arrive; 2 needed back-offs (random starts against cover). A 20-trip version is now a regression test (~1.5 s).
- **Tests:** steering (straight, pivot both ways, proportional turn, slow/arrive, minimum throttle, look-ahead round a corner, idle), stuck (window → back-off → replan, pivot isn't stuck, alternating back-off, gave-up after 3, new goal resets), real Rapier (round the center pillar, pivot then drive, ramming a pillar on a bad path → back-off → replan → arrive, 20-trip sweep).
- Trade-offs: T-103 revised (whole-cell rule), T-108 (turret along path), T-109 (stuck rule).

## 2026-11-23 · M4-3 · Line of sight; read-only world view for controllers
- **`ControllerContext`** now carries `world: SimQueries`, and `vehicle` is a `VehicleView` (read-only interface that `Vehicle` implements: no copying). A compile-time test (literal types asserting `applyCommand`, `drive` and `health.damage` aren't on the context's vehicle type) fails typecheck if the context ever hands out the live object again; checked by swapping the type back (3 errors).
- **Process slip:** the first push went out with a lint/typecheck failure (unused import; lint rejected `@ts-expect-error` calls) because my command chain didn't stop on it; CI caught it. Fixed in a follow-up commit; checks now gate the commit.
- **`WorldQueries`** (the sim's implementation): `vehicles()`, `vehicle(id)`, `lineOfSight(from, to, { viewer, target })` (circle r 0.1 swept by Rapier; the viewer's own body is ignored; reaching the target counts as clear), `findPath(from, to, forVehicle)` (cells within 2.5 u of other tanks cost +4), `navGrid`. Tuning in `defs/ai.ts`.
- **Tests:** sight blocked by a pillar, a tank in between, a crate until it breaks; clear past a 45°-turned tank's corner; viewer's own hull ignored; paths bend around other tanks but not their own; grid replaced after a crate breaks. Two first-run failures were test setup mistakes (no controller to capture the view; a line ending exactly on a wall face).
- Trade-offs: T-106 (option A), T-107 (planar sight).

## 2026-11-23 · M4-1, M4-2 · Navigation grid and pathfinder
- **M4 plan approved** (D1: controllers get a read-only `SimQueries` view, option A; D11 windup limiter; D14 debug scene; aim lead becomes `AiDef.aimLead`, 0 in the slice).
- **M4-1:** the insurgent def already matches GDD §5 on every value; no code.
- **`NavGrid`** (`sim/ai`): 0.5 u cells over the floor; a cell is blocked if its center is within 1.0 u of a wall, pillar or standing crate (`NAV_GRID` in `defs/ai.ts`). Immutable; helpers for cell lookup, nearest open cell, and "is this straight line all open".
- **`Pathfinder`:** A*, 8 neighbors, octile heuristic, no corner cutting; deterministic tie-break (insertion order). The cell path is straightened by string-pulling. A blocked start or goal snaps to the nearest open cell. Optional extra cell cost (for other tanks, D6).
- **`Simulation`** builds the grid with the arena and rebuilds it at the end of any tick that broke a crate (`navGrid` getter).
- **Issue found by a test:** straightening ignored the extra cost, so a path routed around a costly area got pulled straight back through it. Shortcuts may now only cross cells no costlier than the stretch they replace.
- **Measured:** corner-to-corner path 0.9 ms; full grid build ~10 ms.
- **Tests:** NavGrid (clearance edges, rounded corners, off-grid, nearest open), Pathfinder (straight, around a crate, sealed area → none, no diagonal squeeze, blocked start/goal, cost avoidance, deterministic), slice arena (start open, every gate reaches the start, broken crate reopens its cells).
- Trade-offs: T-103 (circle clearance), T-104 (full rebuild), T-105 (sampled straightening).

## 2026-11-21 · M3 close · Armor pick, HUD heat bar
- **Armor pick:** Brendan chose `struck`; `TANK_ARMOR.faceRule` is now `struck`, and `?armor=direction` switches back (T-102). GDD §5, plan D5, architecture updated; tests that relied on the old default now name their rule.
- **MG bar:** labeled "Machine gun heat". Its gradient (green → yellow → orange → red) now spans the full bar and the heat reveals it from the left (`clip-path`), instead of the whole gradient squeezing into the filled part.
- **MG bar color:** starts at the yellow-green the old gradient had at the 30% re-arm line (#c2cc4b), not bright green (Brendan).
- **Overlay on by default:** health bars and floating damage numbers now show without a URL flag; `?hp=off` hides them (T-101 closed). Still a debug-styled overlay; whether enemy health bars belong in the finished game is a GDD §7 question for M6.
- **M3 done:** done-when checked in play by Brendan (front vs rear damage visible, MG overheats and re-arms).

## 2026-11-21 · M3-6 · HUD; floating damage numbers
- **HUD (D10):** `ui/Hud` (bottom-left panel): armor `n / max` with a bar that turns red and pulses at ≤30%; cannon reload ("Ready" / "Reloading"); MG heat in % with a marker at the 30% re-arm point and a pulsing "Overheated". `ui/hudState` derives the numbers (unit-tested). Checked in headless Chrome: renders over the game at 1280 × 800.
- **Damage numbers (Brendan's request):** in the `?hp=on` overlay each `Hit` now spawns its damage ("32.5") at the impact point, rising ~36 px and fading over 0.9 s, re-projected each frame so it stays put as the camera moves; a small random sideways nudge (render-only) keeps MG bursts apart. The bar label is just `health/max` now. `Renderer.groundToScreen` added beside `screenPositionOf`. Not yet seen in motion by me (headless capture has no firing).
- Trade-offs: T-100 (CSS in `Hud.ts`), T-101 (damage numbers debug-only).

## 2026-11-21 · M3-5 · Breakable crates, armor dummies, `?hp=on`
- **Crates (D7):** a `Prop` that is `destructible` and hit by a `breaksCover` weapon (cannon) is removed at the end of the tick; `PhysicsBridge` drops its collider at the next sync, so the next shell flies through. The MG stops on crates without breaking them; pillars never break.
- **Dummies (D8):** three idle insurgents in `main.ts` at (−6, −9), (0, −9.5), (6, −9), each turned so its front, left side or rear faces the player start. The circling insurgent stays. The crates at (±4, −12) sit on the line from the start to the outer dummies: drive forward or break them.
- **Overlay (D9):** `ui/HealthOverlay` (HTML, read-only) draws a bar and "health/max −32.5 front" over each damaged vehicle, plus the active armor rule top-left. Positions come from `Renderer.screenPositionOf` (drawn transform projected to CSS pixels). Replaces the M3-4 console log (T-97 closed). `src/ui/index.ts` placeholder deleted.
- **Tests:** `cover.test.ts` (cannon breaks a crate and its collider; MG doesn't; pillars don't), `hitLabel`, `?hp=` parsing.
- **Not yet verified in a browser by me:** the overlay's screen placement.
- **Pending:** Brendan's done-when check (front vs rear damage visible; MG overheats and re-arms) and the armor rule pick (`?armor=struck` vs default).
- Trade-offs: T-98 (dummies in the debug scene), T-99 (crates vanish).

## 2026-11-21 · M3-4 · Damage and directional armor
- **Built:** `ArmorDef` (multipliers, ±45° arcs, face rule) with `TANK_ARMOR` in `defs/armor.ts`; `ArmorProfile` (face + multiplier); `Health`; `DamageResolver`. `VehicleDef` gains `health` (player 100, insurgent 60) and `armor`. `Hit` event (target, attacker, weapon, face, damage, health left, destroyed, point). `VehicleSnapshot` includes health (clears the M1-5 follow-up).
- **Flow:** `advanceProjectiles` emits `ProjectileImpact`, then for a hull hit on a vehicle asks `DamageResolver`; at 0 health the vehicle is removed at the end of the tick. Barrel hits (part `barrel`) deal nothing (D17). A vehicle destroyed earlier in the tick takes no more hits.
- **Both face rules (D5):** `direction` (default) uses the shot's travel heading reversed; `struck` uses the surface normal from the cast. `?armor=struck` overrides every tank through `SimulationOptions.armorRule`.
- **Tests:** arc edges (10°, 44°/46°, 134°/136°), `struck` vs `direction`, corner normals; against Rapier: front 32.5 / side 50 / rear 60 (capped), GDD kill counts (2 front, 1 rear), removal and shots passing through afterwards, barrel hit = no damage, a hull at 40° counts as rear by direction but side by struck, MG 3 per hit.
- **To see it:** hits print in the console (`Hit #2 (front) −32.5 by Cannon: 27.5 left`) until M3-5's overlay. The circling insurgent can now be destroyed; reload to bring it back.
- Trade-offs: T-95 (instant removal), T-96 (direction from shot heading), T-97 (console log).

## 2026-11-21 · M3-8b · Barrel stall fixes, smoother MG streaks
- **Problems (Brendan):** barrels sometimes went into each other; a barrel could swing into a crate's corner; MG rounds looked slightly laggy since the move to 100 u/s.
- **Cause 1:** the stall rule only asked "would the barrel overlap at the new angle?", with an escape hatch: if it already overlapped, turn freely (so it couldn't get stuck). Any small overlap (the solver leaves contacts slightly penetrated, a corner caught by the hull turning) opened the hatch, and the turret swept straight in.
- **Cause 2:** barrel-vs-barrel was left to physics. Two turrets turning toward each other in the same tick each saw the other's barrel where it *was*, so both moved and the solver shoved the tanks apart.
- **Fix:** `Simulation.barrelDepth` measures penetration depth (radius halving on the Rapier overlap query, skipping barrel colliders) plus a sim-side segment-to-segment check against other tanks' barrels (`core/segments.ts`: `segmentDistance`, `capsuleAxis`). A turn is allowed only if it doesn't deepen the overlap; the escape hatch is gone (a barrel pushed in can still swing *out*).
- **Tests:** `segments.test.ts`; in `barrels.test.ts`, crate corner, two turrets meeting (fails with the barrel-vs-barrel check removed), and a barrel spawned 0.2 u into a pillar (fails under the old rule). The crate-corner scenario passes under both rules, so it isn't a proven repro of what Brendan saw.
- **MG streak:** the 1.2 u streak was shorter than one frame of travel (1.7 u at 60 fps), so each round jumped a visible gap every frame. Streaks now outlast a frame (tracer 2.4 u, shell 2.0 u) and fade from tip to tail so rounds 8 u apart don't read as joined. Render-only.
- Trade-offs: T-93 revised (depth rule), T-88 revised (lengths, fade).

## 2026-11-21 · M3-8b · Solid barrels
**Built:**
- `PhysicsWorld`: `addBarrel(body, segment)` (massless capsule on a vehicle body, contact events on), `setBarrel(collider, segment)` (re-pose from a world-space segment; converted to the body's local frame inside the Rapier adapter), `overlaps(segment, ignore)`; `CastHit.collider`. Types `ColliderHandle`, `Segment`.
- `PhysicsBridge`: barrel colliders per vehicle and hardpoint, re-posed before each step, `isBarrel(collider)`.
- `Turret.step(…, canFace)`: if the full turn would overlap, a 5-step halving search finds the furthest clear heading and the turret stalls there; allowed to turn if already blocked. `Vehicle.barrelSegment(mount, turretHeading?)`. `Simulation.barrelsClearAt` tests every colliding turret barrel.
- `ProjectileImpact.part` (`body` | `barrel`): shots stop at barrels; M3-4 will skip damage for barrel hits.
- Tests: hull-geometry tests (collision, tank contacts) now use a tank with no weapons fitted, and the muzzle-clearance tests use non-solid barrels (helpers `bareHull`, `nonCollidingBarrels`), so each tests one thing. 8 new barrel tests (322 total), real Rapier: nosing in stops at the barrel tip with the hull 0.4 u off the wall; the turret stalls with the barrel at the wall and the tank not shoved; it turns freely once aimed away; driving along a wall doesn't snag; top speed unchanged (massless); a barrel bumps another tank and reports a collision; shots meeting a barrel report `barrel`, shots at the hull `body`.
**Trade-offs:** T-92, T-93, T-94; T-75 reversed.
**Acceptance:** planted bug (no stall test): both stall tests failed; restored. Throwaway build driving into a wall at an angle: the barrel stops at the wall with no clipping, but the hull slowly slewed. Measured: ~2°/s while pushing, versus ~34° of spin from an off-center hull ram (existing physics); kept, recorded as T-94 for Brendan to judge.
**Issues:** my first barrel tests had geometry slips (a reach helper added the radius twice; a shot target's barrel ended 0.15 u short of the line of fire; a shooter fired before its turret had turned; a rammed target moves). All were the tests, fixed.

## 2026-11-20 · M3-8a · Hardpoints and barrels as data
**Why:** Brendan wants barrels to collide and the mount mechanics to be extensible for future barrel styles and weapons fitted to hardpoints.
**Built:** `HardpointDef` (id, `on` turret | hull, `at` forward/right, size small | large, trigger, cosmetic height) and `VehicleDef.hardpoints` + `loadout` replace the M3-2 mount list. `WeaponDef` gains `size`, `barrel` (`BarrelDef`: length, radius = collision/clearance radius, look `tube-brake` | `thin-tube`, `collides`) and `muzzles` (offsets; twin guns alternate). `WeaponMount` = weapon on a hardpoint: derived `muzzleOffset`, `advanceMuzzle`, clearance, snapshot. `Vehicle`: `mountOrigin` / `mountFacing` (turret pivot and aim, or hull center and heading). `ShotFired` gains `hardpoint`. `createVehicle` validates loadouts (unique ids, known hardpoints, matching sizes). Render: `PrimitiveTankModel` builds a gun per fitted hardpoint, parented to turret or hull, drawn by the barrel's look. Player: `main` (large, primary) + `coax` (small, secondary); insurgent: `main`. Muzzles land exactly where the hand-set ones were.
**Tests:** 7 new (314 total): longer barrel moves the muzzle, empty hardpoint fires nothing, twin muzzles alternate, a hull hardpoint fires along the hull whatever the turret aims at, wrong size / unknown hardpoint / duplicate ids rejected.
**Trade-offs:** T-91.
**Acceptance:** close-up screenshot (throwaway camera, reverted): both barrels drawn as before.

## 2026-11-20 · M3-7 follow-up · Rigid barrels; steady streaks
**Why (Brendan):** barrel retraction looked cartoony and unrealistic ("I'd rather the barrel be rigid"); MG rounds looked "laggy" after the last change; impacts look good.
**Changed:** `TankView` no longer moves the guns: barrels are rigid and can clip into walls again (T-75 accepted, with the sim's clear-point firing kept, so shots still never start inside or behind a wall; T-90 revised). Streaks are a fixed length per look (shell 1.4 u, tracer 1.2 u), clipped at the muzzle: the per-frame-travel length pulsed with frame-time wobble, the likely "lag" (T-88 revised). Backlog: barrel as a collision part.
**If the MG still feels laggy:** next step is a `?stats=on` overlay (fps, worst frame time) to measure, then pooling projectile and flash meshes (T-85).

## 2026-11-20 · M3-7 · Muzzle clearance and barrel retraction
**Built:**
- `WeaponMountDef.clearanceRadius` (cannon 0.12, coax 0.06: barrel-wide). `WeaponMount` keeps `clearance` (0..1 of the pivot→muzzle line that is unobstructed) and its previous value. `Simulation` phase 5b sweeps that circle from the turret pivot to each muzzle (ignoring the own hull) after the turret aims. `Vehicle.clearMuzzlePosition`: shots start there, so a blocked barrel's shot hits the obstacle the same tick. Snapshot includes clearance.
- View: `TankModel.guns` (one node per weapon slot, origin at the muzzle tip, barrel built backwards from it) replaces `barrel`; `PrimitiveTankModel` takes the whole `VehicleDef` and places each gun from its mount's muzzle, so drawn tips are the sim's muzzles; the coax is its own node (retracts independently). `TankView` sets each gun's z to the interpolated clearance × muzzle distance.
- Also on this branch: MG 10 → **12 rounds/s** (exactly 5 ticks; overheats after 2.5 s; ~36 damage/s); GDD §4 and plan; MG tests updated (30th round on tick 145, next at 313).
- 6 new tests (307 total), real Rapier: clear in the open; nose to a wall the cannon's clearance matches the circle touching the wall; a blocked shot starts short of the wall and hits it the same tick; over 30 ticks no shot from either gun starts inside or beyond the wall; point-blank against a tank, the shot hits that tank; previous clearance kept.
**Resolved:** T-75 (barrel poking into walls).
**Trade-offs:** T-90; T-75 reversed.
**Acceptance:** planted bug (shots from the full muzzle): 2 tests failed; restored. Throwaway nose-to-wall build (reverted): the barrel is drawn retracted with the brake at the wall's face.
**Also discussed:** how frames draw interpolated ticks, and why point-blank shots are seen for ~1 frame; follow-up for M6 (minimum visible flight if still odd).

## 2026-11-20 · M3-3 follow-up 4 · Impact flash; MG spacing
**Built:** `render/vfx/ImpactFlashes` (deleted the `vfx/index.ts` placeholder, T-12): a self-lit sphere at each `ProjectileImpact`, 0.7 u for shells and 0.25 u for MG rounds, growing and fading over 0.12 s (per-mesh visibility, shared material). `ProjectileImpact` gains `look`. `main.ts` subscribes; `Renderer.flashImpact` / per-frame update. T-89.
**MG spacing:** rounds are 10 u apart by physics (100 u/s, 10/s); only the drawn share changed. Full streak (~2.2 u per round) read as continuous, half (~1.1 u) as sparse; now rod 0.35 u and streak at 75% of the frame's travel, capped 1.5 u (~1.6 u). Gameplay levers (12 rounds/s, slower rounds) left alone. T-88 updated.
**Acceptance:** throwaway build (reverted) firing at a crate: no flash caught at 0.12 s (headless frames are further apart than the flash lasts); with a 5 s flash it shows on the crate's near face, confirming the wiring.

## 2026-11-20 · M3-3 follow-up 3 · Shot polish
**Why (Brendan):** a shot's first frame had no streak; MG rounds could be thinner; MG rounds appeared to leave from over the turret, not the barrel; wanted an MG muzzle brake; close to a crate, no shell is seen at all.
**Changed:** `ProjectileView` treats the muzzle tip as the previous position on the first frame, so a shot is born with a streak. The tracer rod is clipped so it never reaches back past the muzzle (it was drawn its full length behind the tip, over the turret). Per-look flight height: shells 0.87 (cannon), tracers 0.82 (the lower coax). Tracer 0.035 × 0.3 u. `PrimitiveTankModel`: small round muzzle brake on the coax.
**Not changed (explained):** close to a crate the shell's whole flight is shorter than one tick (1.5 u at 90 u/s), so it is drawn for at most one frame; the hit is registered correctly. Impact feedback is M6; a placeholder impact flash offered to Brendan.
**Acceptance:** throwaway slowed-MG close-up (reverted): a round emerges from the coax brake with nothing over the turret; the stream passes behind the cannon's brake with correct depth.

## 2026-11-20 · M3-3 follow-up 2 · Shot tuning
**Why (Brendan):** impacts and the single-shell read are good; shell too bright; MG streaks too long (no gap between one round and the previous round's streak); cannon shell a bit slow; shell streaks disappear within a certain radius of an obstacle.
**Changed:** shell olive drab (#4b5320) with a dark steel band and steel nose. Streak now covers the distance the shot moved on screen since the last frame instead of velocity × frame time: the velocity is zero while a hit shot is parked, yet the view still carries it the last 1–2 u to the surface, which is why the streak vanished near obstacles. Tracer streaks half length, capped 1 u; tracer rod 0.4 u. Cannon projectile 70 → 90 u/s (GDD §4).
**Tests:** two projectile tests now derive from the def's speed instead of hard-coding 70 u/s. 301 total.
**Open question:** by the numbers MG rounds are 10 u apart (100 u/s, 10 rounds/s) and a streak is ~1.7 u at 60 fps, so ~7 u gaps; if the stream still looks continuous, a screenshot would show whether the frame rate or frame timing is off.
**Acceptance:** throwaway slowed-shell build (reverted) shows the darker shell, nose leading. Streak behavior needs Brendan's eyes.

## 2026-11-20 · M3-3 follow-up · Shots reach the surface; shell model; motion streak
**Why (Brendan's playtest):** shots at a crate stopped short of it (closer near its corners); the cannon shell looked like several tracers; shells were plain boxes.
**Causes:** (1) a hit moved the shot to the impact point and removed it in the same tick, so the interpolating renderer never drew that last position: shots vanished up to two ticks of travel early. Near corners the hit came earlier in its final tick, so the gap looked smaller. (2) A 0.34 u shell moving ~1.2 u per 60 Hz frame is seen as a row of copies (hold-type displays strobe fast short objects). (3) Placeholder box.
**Changed:** `Projectile` parks at the impact point for one tick after a hit (`hit` → `spent`, zero velocity, no cast) before the Simulation removes it (T-87); `Projectile.origin`. `ProjectileView` rebuilt: prototype-style shell (brass body, pointed nose, dark driving band) or self-lit tracer rod, tip at the front of the collision circle, plus a translucent motion streak one frame's travel long, capped at 3 u and never past the muzzle (T-88). Shared materials per scene.
**Tests:** 2 new (301 total): a hit parks for exactly one tick at the impact point (previous = current) then is spent; the impact event fires once and the shot is gone the tick after.
**Acceptance:** throwaway builds (reverted): close-up auto-fire shows the MG tracer with its streak leaving the coax; a slowed shell shows body, band and nose leading out of the barrel. Crate impacts and the streak at real frame rates need Brendan's eyes.

## 2026-11-20 · M3-3 · Projectiles
**Built:**
- `PhysicsWorld.castCircle(from, to, radius, ignore)` → `CastHit { body, point, normal, fraction }`; Rapier implementation via `castShape` with a ball, the move as velocity and time-of-impact limit 1 (so ToI = fraction of the path). Fake returns no hits.
- `Projectile` entity (owner, weapon def, constant velocity, age): `step(dt, cast)` → flying / hit (stops at the impact point) / expired. `WeaponDef.projectile` gains `lifetime` (2 s) and `look` (shell / tracer, T-86).
- `Simulation`: each shot spawns a projectile at the muzzle; phase 7 advances every projectile the same tick (so it leaves the muzzle at once), casting while ignoring the shooter's body (the coax MG's muzzle sits over the shooter's own hull). `ProjectileImpact { projectile, weapon, target | undefined (wall), point, normal }`. `PhysicsBridge.bodyOf` / `entityOf`.
- `ProjectileView`: brass shell or self-lit tracer streak, tip at the sim position, at barrel height, materials shared per look (T-85).
- 12 new tests (299 total): `Projectile` with real Rapier (9: speed, lifetime, wall impact point and normal, no tunneling through a 0.2 u plate at 1.7 u/tick, MG doesn't hit its own tank, hits and names a tank, **a shot past a 45°-turned tank's corner misses**, stops at and names a crate, 30 MG rounds → exactly 30 impacts and none linger); `castCircle` (3: radius counts, fraction, ignored body).
**Trade-offs:** T-84, T-85, T-86.
**Acceptance:** planted bug (no owner exclusion): the self-hit test failed; restored. Throwaway auto-fire build (reverted): tracers stream from the coax toward the aim point; console clean.
**Issues:** two test-timing slips of mine: rounds still in flight at the end of a 3 s run (fixed by running 3.5 s, after the MG has overheated and stopped).

## 2026-11-20 · M3-2 · Weapons and limiters
**Built:**
- `combat/WeaponDef.ts` (designer terms; `ReloadLimiterDef`, `HeatLimiterDef`), `defs/weapons.ts`: `CANNON` (50, 70 u/s, r 0.07, 1.5 s reload, breaks cover), `MACHINE_GUN` (3, 100 u/s, r 0.04, 1° cone, 0.1 s cadence + heat: 30 rounds, 0.25/s, re-arm 30%), `INSURGENT_CANNON` (12, 3° cone, 2.4 s).
- `limiters/FireLimiter.ts` (interface: `canFire`, `onFired`, `update(dt, triggerHeld)`, `describe` for the HUD, `snapshot`), `ReloadLimiter`, `HeatLimiter` (cools when released or locked out, T-81). `Weapon` (all limiters must allow; at least one required). `WeaponMount` + `Shot`.
- `VehicleDef`: `turret.pivotForward` (−0.05, also used by the view) and `weapons` (slot, weapon, muzzle offset). Player: cannon (primary, muzzle 1.65 ahead) + coaxial MG (secondary, 0.9 ahead, 0.2 left); insurgent: cannon only.
- `Vehicle.fireWeapons` (tick phase 6): limiters advance, held triggers fire, muzzle = turret pivot + mount offset along the turret, heading = turret + spread from the sim `Rng` (none drawn for accurate weapons, T-83). Turret now aims from its pivot (T-82). `ShotFired { shooter, slot, weapon, origin, heading }`. Snapshot includes limiter state.
- Input: `KeyboardMouseDevice` remembers presses since the last read; `FireLatch` keeps a fire press until a tick consumes it (frames with no tick), wired in `main.ts` (T-56).
- 29 new tests (287 total): `ReloadLimiter` (3: exactly 90 ticks for 1.5 s), `HeatLimiter` (5), `Weapon` (6: two limiters, MG 6-tick cadence, 30 rounds then next shot exactly 168 ticks later, cannon every 90 ticks), vehicle firing (6: muzzle positions, turret-relative muzzles, spread cone, spread determinism, insurgent loadout), `FireLatch` (3), weapon def guards (6: whole-tick timings).
**Trade-offs:** T-81, T-82, T-83; T-56 updated.
**Acceptance:** planted bug (fire when *any* limiter allows): 4 tests failed; restored. No visible change in the game yet (projectiles are M3-3).
**Issues:**
- My first MG test assumed the lockout started at tick 180; the 30th round fires on tick 174 (rounds every 6 ticks from 0), so the next shot is correctly at 342. Rewrote it to pin exact ticks.
- The turret-relative muzzle test exposed that the turret aimed from the hull center, not its pivot; fixed in the sim (T-82).
- New follow-up: barrel bob idea, undecided (Brendan).

## 2026-11-20 · M3-1 · Turret
**Built:** `TurretDef` (traverse rate, spin-up, snap angle, minimum aim distance) in `VehicleDef`; player 4.0 rad/s, 0.05 s, 1°, 1.2 u; insurgent 1.8 rad/s. `Turret` (sim): stabilized world heading, previous heading for interpolation, spin-up then constant-rate traverse the short way round, snap within the snap angle, aim points closer than the minimum ignored; snapshot. `Vehicle.turret`, `aimTurret` as tick phase 5 (after physics). `VehicleCommand.aimPoint` optional (T-80): `intentToCommand` no longer remembers a last aim point. `TankView` turns the model's turret by the interpolated world heading minus the drawn hull heading; views now get `FrameTiming { seconds, alpha }` (alpha 1 with `?interp=off`).
**Tests:** 12 new (258 total): `Turret` (8: hold, spin-up of exactly 3 ticks, traverse time, snap, short way round, minimum distance, re-spin-up per new aim, previous heading), turret on a vehicle (stabilized while the hull pivots; turns to the command's aim), def guard that every timing is a whole number of 60 Hz ticks (2, plan D13). `intentToCommand`: no aim → no aim point.
**Trade-offs:** T-80.
**Acceptance:** throwaway builds with a parked insurgent aiming at a fixed point (reverted): hull north aiming east shows the barrel pointing right; hull east aiming north shows it pointing up-screen. Mouse and right-stick aiming need Brendan.
**Issues:** headless Chrome under virtual time fires too few animation frames for the turret to finish traversing in a moving scene; static variants with the catch-up cap lifted gave a clean check instead.

## 2026-11-20 · M3 · Plan approved
**Saved:** [`plans/m3-weapons.md`](plans/m3-weapons.md) (D1–D13). GDD §3–§5 updated to the plan's starting values: whole-tick, round numbers instead of the prototype's (MG 10 rounds/s, 30 rounds to overheat, 0.25/s idle cooling, re-arm 30%; cannon reload 1.5 s to try; turret 4.0 rad/s with 0.05 s spin-up; shells 70/100 u/s). Timings must be whole 60 Hz ticks (the prototype's 0.095 s MG interval would alternate 5- and 6-tick gaps). Both armor face rules will be built and compared in play. Backlog: realistic armor (angle of impact, ricochets).

## 2026-11-20 · M2 · Milestone complete
**Changed:** default gamepad scheme `tank` → `triggers` (Brendan's pick: RT/LT drive, left stick X turns, RB/LB fire); GDD §3 controls and architecture §7 updated. README status.
**M2 done-when:** drive with keyboard and Xbox controller ✅ (Brendan) · treads never visibly enter obstacles ✅ (tests: worst overlap ~0.005 u; Brendan: only the barrel clips, planned as M3-7) · locomotion unit-tested ✅ (`TrackedLocomotion`, gearbox, defs) · CI green ✅. 246 tests.
**Carried into M3:** M3-7 barrel retraction (T-75); `VehicleSnapshot` gains health, heat and reload state; input latching for fire buttons (T-56); `VehiclesCollided` consumed by M6 juice; circling insurgent replaced in M4 (T-49).

## 2026-11-20 · M2-5 follow-up · Camera framing fixed; slice camera chosen
**Why:** Brendan picked `?cam=slice` (narrowly over `proto`) and noticed the bottom-left and bottom-right corners never came into view and the top wall sat slightly outside it.
**Cause:** a tilted camera sees a trapezoid (at 16:10: ±17 u wide at the bottom edge, ±28 u at the top). The clamp used the widest part, which is wider than the arena (±24 u), so it centered the camera horizontally and it never moved sideways; and it clamped where the screen edge met the *floor*, while 2 u tall walls show their top edge further up the screen.
**Changed:** `SliceCamera` clamps sideways by the bottom edge's half-width and up/down where the screen edges cross wall-top height (`Renderer.screenToPlane`); `ArenaView` adds a 300 u terrain plane beyond the walls so the wider top of the view shows ground, not void. GDD §7 records the slice values (T-19 reversed); T-78 revised.
**Acceptance:** temporary builds starting the player at the bottom-right corner and at the top (reverted): the corner and the whole top wall, including its top edge and corners, are on screen; terrain shows past the right wall.
**Resolved:** camera preset pick follow-up.

## 2026-11-20 · M2-5 · Camera follow and framing
**Built:** `SliceCamera` rewritten: `CameraPreset` (elevation, distance, FOV) with two presets, `slice` (the M0-3 guess) and `proto` (the prototype's `game.js` camera: offset (0, 23, 3.2) → ≈82°, 23.2 u; 38° FOV), chosen with `?cam=`. The focus eases toward the followed tank's drawn position at the prototype's rate (`1 − e^(−3.2·dt)`, frame-rate independent; first frame snaps) and is clamped so the visible ground patch stays inside the arena and walls (measured by casting the four screen corners to the floor; re-measured on resize; centered if the view is larger than the arena on an axis). `Renderer` builds bounds from the `Arena`. `debugParams` gains `cam` (validated, tested).
**Also:** M3-7 added to milestones (muzzle clearance ray + barrel retraction, from T-75).
**Trade-offs:** T-78, T-79; T-64 reversed; T-19 updated (resolved by the preset pick).
**Acceptance:** headless screenshots from the player start with both presets: bottom wall at the screen's bottom edge, no void, tank low on screen. `slice` shows most of the arena; `proto` shows tanks about twice the size and roughly a quarter of the arena. Easing needs a real screen.
**Observation for the pick:** GDD §7 assumes the arena is larger than one screen (off-screen indicators). With `slice` it nearly isn't; with `proto` it very much is.

## 2026-11-19 · M2-6 follow-up · Hull pitch toned down
**Why:** Brendan's playtest: tread direction and pivot treads correct; hull pitch "a bit bouncy, maybe slightly too much pitch".
**Changed:** `tankMotion.ts`: pitch per acceleration 0.003 → 0.002 rad per u/s² (≈2° at full throttle), cap 0.09 → 0.06 rad (≈3.4°), damping ratio 0.35 → 0.6 (overshoot ≈31% → ≈10%). Tests updated (cap, overshoot under 15%).
**Resolved:** tank-view playtest follow-up (tread direction, pivot). Barrel clipping (T-75) stays open with a proposed fix.

## 2026-11-19 · M2-6 · Primitive tank view
**Built:**
- `render/views/tank/TankModel.ts` (interface: root, hull pitch node, turret, barrel, two `TreadSurface`s) and `PrimitiveTankModel`: the prototype's design (`mantis_breach_v0_1_0/tank.js`, read-only reference) rebuilt in Babylon and slimmed so everything, tracks included, fits the 2.4 × 1.6 footprint (Brendan: keep a 1.5 length-to-width ratio). Tracks with rounded ends and a scrolling tread surface (0.4 u pads, `DynamicTexture`), hull with deck, sloped glacis, engine deck, vents and lamps, stretched hex turret with top plate, hatch and mantlet, barrel with muzzle brake and coaxial MG. Prototype palette for the player; sand and rust for insurgents.
- `render/views/tank/tankMotion.ts` (pure): `treadSpeeds` (left = forward + ω·d, right = forward − ω·d), `treadBlur` (fade once the pattern moves over ¼ period per frame), `pitchTarget` (≈3° at full acceleration, capped ≈5°), `stepPitchSpring` (3 Hz, damping 0.35: rocks once; sub-stepped so stalls can't explode it).
- `TankView` replaces `VehicleView`: places the model, accumulates per-track distance from the vehicle's post-physics velocities, pitches the hull from last tick's acceleration. `Vehicle.previousLinearVelocity` (saved with the transform). `EntityView.update` and `Renderer.render` now take the frame's seconds.
- Player turn rate 2.0 → 2.3 rad/s (Brendan's request; GDD §3).
- 13 new tests (246 total): `tankMotion` (12, `tests/render/`, T-77) and `previousLinearVelocity`.
**Prototype findings:** its treads used 0.19 u pads, which at full speed move ~0.6 of a pad per frame, the wagon-wheel effect that looked "way too fast"; `TREAD_SPEED_SCALE = 0.05` hid it but disconnected the treads from the motion. Unequal pivot speeds came from mixing the turn *input* (−1..1) with speeds and from any leftover forward speed. Both handled (T-74; pivot test).
**Trade-offs:** T-73, T-74, T-75, T-76, T-77.
**Acceptance:** headless close-ups (a temporary camera-distance build, reverted) show the model and five tread pads per track; normal view shows both factions. Scroll direction, pivot treads and pitch need driving → playtest follow-up.
**Issues:** first close-up showed one stretched band instead of repeating pads: `DynamicTexture` defaults to clamp addressing, so `vScale` stretched the edge; set wrap mode explicitly.

## 2026-11-19 · M2-3b · Tank vs. tank
**Built:**
- `MAX_VEHICLE_SPEED` (12 u/s) in `VehicleDef.ts`; `CONTACT_PREDICTION_DISTANCE` now derived from it for two capped tanks head-on (0.5 u). Def test: every top speed ≤ cap. Backlog note: `resolveBuild` must clamp.
- `PhysicsWorld.contacts()`: this step's pushing contacts `{ bodyA, bodyB, impulse }`. Rapier: vehicle colliders report contact force events (threshold 0), drained after each step; impulse = force × dt.
- `PhysicsBridge.newVehicleImpacts()`: maps bodies back to entities, keeps vehicle pairs only, and reports a pair only on the tick it starts touching (`a` < `b`). `Simulation` emits `VehiclesCollided { a, b, impulse }` (new in `SimEvents`).
- Insurgent grip 30 → 50 (GDD §5).
- Shared test helpers `tests/sim/physics/overlap.ts` (oriented-box overlap, tolerance, `seconds`).
- 15 new tests (233 total): speed-cap def test (2), `tankContacts.test.ts` (head-on at 11 u/s closing never overlaps; stronger wins head-on; weaker barely moves a parked stronger tank; side ram knocks ~1 u then stops; leaning creep matches T-71's formula; `VehiclesCollided` once per impact, again after separating, bigger for harder hits, not for walls), `PhysicsBridge` impact unit tests (3), determinism with six tanks hitting walls, cover and each other in `SLICE_ARENA`.
**Trade-offs:** T-71, T-72; T-66 updated.
**Acceptance:** worst tank-vs-tank overlap ~0.001 u. Planted bug (impacts not deduplicated): 3 tests failed; restored. Built game loads clean. Shoving needs Brendan's eyes.
**Issues:**
- Measured before tuning. With grip 30 a full-speed T-bone made the insurgent skate ~6 u: grip force (20 × 30 = 600) barely exceeded the player's engine (525), so the knock decelerated very slowly. Grip 50 cuts the knock to ~1 u.
- My estimate for grip 50 (0.9 u) first looked wrong (2.15 u after 4 s). A trace showed two effects: the knock (~0.9 u, as estimated) plus a steady 0.44 u/s creep while the player keeps pushing, identical at grip 50, 80 and 120. Cause: grip runs in locomotion between steps and can only zero sideways velocity; it can't resist inside the step like static friction, so the solver shares the pusher's engine impulse every tick. Kept (stronger tanks bulldozing weaker ones fits the design) and recorded as T-71; tests describe it instead of claiming the tracks hold.

## 2026-11-19 · M2-3a · Static collision
**Built:**
- `PhysicsWorld` extended (T-24): `addStaticBox`, `addVehicleBody` (hull box, mass), `setVelocity`, `readBody`, `removeBody`, all in sim coordinates. `RapierPhysicsWorld` implements it: fixed bodies for obstacles, dynamic bodies (no sleeping, zero friction with `Min` combine, no restitution) for vehicles; heading ↔ Rapier rotation is `r = −h` (and the same for angular velocity), in two functions.
- `PhysicsBridge` (sim): one body per vehicle and prop, diffing ids each tick; pushes vehicle velocities, pulls resolved state. `Simulation` adds walls as static boxes once and runs sync → push → step → pull. `Vehicle.integrate` replaced by `syncFromPhysics` (T-51 reversed).
- `debugParams` reports unknown names, invalid values, and `?` inside a value ("separate parameters with &, not ?"); `main.ts` logs them with `console.warn`.
- Tests (218 total, +23): `collision.test.ts` with real Rapier measures, **every tick, how deep the oriented hull overlaps any wall or prop** (separating-axis test): straight into a wall stops at the face; at 45° the corner reaches the wall (no invisible bubble); angled approach slides; flush against a wall it can still pivot; can't pass through a crate or pillar; 20 s of wild driving in `SLICE_ARENA` never leaves it or enters anything. Rapier adapter conventions (position/heading round-trip, +z velocity, clockwise angular velocity, removal, stale handle throws), `PhysicsBridge` (with `FakePhysicsWorld`, now a no-collision integrator, T-69), `syncFromPhysics`, a def guard (top speed per tick < prediction distance), `debugParams` (`tests/app/`, T-70).
**Resolved:** follow-up "`PhysicsWorld` only has step/dispose; physics behavior untested" (T-16, T-24 reversed).
**Trade-offs:** T-66, T-67, T-68, T-69, T-70; T-16, T-24, T-51 reversed.
**Acceptance:** worst overlap across all scenarios 0.005 u (tolerance 0.02 u). Built game loads in headless Chrome; `?pad=triggers?grid=on` now logs the `&` hint. Driving into things needs Brendan's eyes.
**Issues:**
- First run: hitting a pillar at full speed overlapped 0.058 u. A per-tick trace showed a one-tick spike on impact (arriving at 7 u/s) that the solver pushed out over ~10 ticks. Cause: Rapier creates contacts only within its prediction distance (default 0.02 u), but a tank moves 0.12 u per tick. CCD made no difference; raising the prediction distance did (0.05 still failed; 0.15 and 0.3 passed). Set to 0.15 with a def test guarding top speed (T-66).
- Both tanks are dynamic bodies now, so they already collide; M2-3b tunes and tests the shove and adds the event.
- A `Write` was rejected because Prettier had reformatted the file since it was read, so tests ran against the old file; re-read and rewrote.

## 2026-11-19 · M2 · Plan update: M2-3 split, readability features
**Changed:** M2-3 split into **M2-3a** static collision and **M2-3b** tank vs. tank (plan, milestones.md), so the riskiest task lands in two reviewable, playable steps. A `debugParams` warning for unrecognized values joins M2-3a (Brendan typed `?pad=triggers?grid=on`, which silently fell back to `tank` and never set `grid`; the second parameter needs `&`).
**Added to GDD §7 and M6 (new M6-7):** occlusion silhouettes, the player's tank always and enemies only while the player has line of sight (cover still hides enemies, so flanking keeps its value); shadows from the sun light behind `?shadows=off`. Deliberately later than M2-6.

## 2026-11-19 · M2-4 · Arena definition
**Built:**
- `arena/ArenaDef.ts` (`ArenaDef`, `BoxDef`, `GateDef`) and `defs/arenas.ts`: `SLICE_ARENA`, 46 × 46, 1 u walls, player start (0, −19) facing up-screen, gates left/right/top, 7 pillars (center 3 × 3, two 2 × 2, two long side and two long top segments), 14 crates (1.5 u), mirror-symmetric.
- `arena/Arena.ts` (four wall boxes from the size, corners overlapped; `contains`; `spawnProps` adds pillars then crates in def order) and `arena/Prop.ts` (entity: kind, size, destructible). `Simulation({ arena })` spawns props before `populate`.
- Render: `ArenaView` (floor, walls, gate panels, grid behind `?grid=on`), `PropView` (box sized to the footprint; pillars 2.5 u tall, crates 1.1 u). `RenderBridge` records drawn transforms; `Renderer.render(entities, alpha, followId)` hard-follows the player. `ARENA_SIZE` and the old grid removed (T-20 reversed).
- `main.ts`: player at `SLICE_ARENA.playerStart`; circling insurgent moved to open ground right of center (radius ≈ 2.9 u). Deleted the `src/sim/arena/index.ts` placeholder (T-12).
- Post-slice backlog (milestones.md): custom tank builds via part defs + `resolveBuild`, engine power instead of `accelTime`; multiple chassis and insurgent variants by id (from Brendan's question about scaling defs).
- GDD §3/§5 and plan D3 updated with Brendan's tuned player handling (commit `e09165d`: 0.4 s accel, 0.25 s stop, 0.15 s shift, 2.0 rad/s).
- 12 new tests (195 total): layout invariants for `SLICE_ARENA` (GDD counts, obstacles inside with a tank-width lane to the walls and between each other, gates on walls facing in with a clear apron, player start clear, left/right mirror symmetry), `Arena` walls/contains/spawning, `Simulation` with and without an arena.
**Trade-offs:** T-62, T-63, T-64, T-65; T-20 reversed; T-49 updated.
**Acceptance:** headless screenshots of the built game: the arena from the player's start with walls, gray pillars, brown crates and the circling insurgent, with and without `?grid=on`. Planted a crate on the player start: the clearance test failed; reverted.
**Issues:** none.

## 2026-11-19 · M2-1 follow-up · Gear-change pause, heavier handling
**Why:** Brendan's first drive: forward → reverse felt "too smooth for a hefty mechanical machine". Braking and the reverse ramp blended into one continuous V through zero.
**Built:** `TrackedLocomotion` gearbox: asking for the opposite direction brakes to a stop (below 0.05 u/s), sits still for `shiftTime`, then engages and pulls away the same tick. Releasing the throttle doesn't shift, so stopping and pulling away the same way is immediate; selecting reverse from a standstill after driving forward does shift. New def field `shiftTime`; both tanks now 0.5 s to top speed, 0.15 s to stop, 0.2 s shift (GDD §3). `Locomotion.snapshot()` added; `VehicleSnapshot` includes it, so determinism checks cover the gear. Plan D3 revised; hull pitch moved from M6 into M2-6 (plan, GDD §8).
**Tests:** `TrackedLocomotion` tests rewritten around a stateful `Driver` helper (the old helper made a fresh instance per call, which would hide gear state); 6 new gearbox tests (forward→reverse pause length, reverse→forward, shift from standstill, no shift on release, no pause when easing off, `shiftTime` 0) and a snapshot test; the old "reversing brakes first" test is folded into them. 183 total (+6).
**Trade-offs:** T-60, T-61.
**Issues:** `Math.sign` returns `number`, not the `1 | -1` gear type; made explicit.

## 2026-11-19 · M2-2 · Input and `PlayerController` — first drivable build
**Built:**
- `input/PlayerIntent.ts` (`DriveIntent` tank | direct, `AimIntent` point | direction | none, `NO_INTENT`, `hasInput`), `input/bindings.ts` (keyboard codes, standard pad indices, `PAD_SCHEMES` tank / direct / triggers, deadzone, trigger threshold).
- Pure mappings: `keyboardIntent`, `gamepadIntent` + `radialDeadzone`, `intentToCommand` (stick aim → point 8 u out; `direct` → turn proportional to heading error, full at 30°, throttle × cos(error), pivot when the target is behind).
- Devices: `InputDevice` interface, `KeyboardMouseDevice` (DOM listeners via one `AbortController`; Space/arrows don't scroll; no context menu; releases keys on blur), `GamepadDevice` (polled), `InputManager` (last-active wins, logs device changes).
- `Renderer.screenToGround` (camera ray ∩ y = 0) and `coords.fromBabylonPosition`. `?pad=` in `debugParams` (own-key check: `in` would accept `toString`).
- `sim/vehicles/controllers/PlayerController` (its player's command, or idle).
- `main.ts`: player tank with `PlayerController`; per frame `input.read` → `intentToCommand` → one commands map for all of that frame's ticks. Insurgent still circles.
- Deleted the `src/input/index.ts` placeholder (T-12). Architecture §2/§7 and README updated.
- 32 new tests (177 total): keyboard (6), gamepad (10), `intentToCommand` (9), `InputManager` (3), `PlayerController` (2), determinism (2). Determinism now includes a player tank, plus "different command stream → different game" and "player drives by the stream".
**Resolved:** M1-7 follow-up (the determinism test's command stream now drives a player tank).
**Trade-offs:** T-55 to T-59; T-49 updated.
**Acceptance:** built game loads cleanly in headless Chrome with no `?pad`, `direct`, `triggers` and an invalid value (falls back to `tank`). Keyboard and Xbox driving can't be exercised headless → playtest follow-up for Brendan.
**Issues:** the first draft of the "player drives by the stream" test called the script generator, which would have advanced its RNG and compared a value with itself; rewritten to check the command isn't idle and the tank moved.

## 2026-11-19 · M2-1 · `Vehicle`, `TrackedLocomotion`, defs
**Built:**
- `vehicles/VehicleDef.ts` (`VehicleDef`, `HullDef`, `TrackedLocomotionDef` with a `kind` for future locomotion types) and `defs/vehicles.ts`: `PLAYER_TANK` (7 u/s, reverse ×0.6, 0.4 s to top speed, 0.25 s to stop, 2.2 rad/s with 0.1 s ramp, grip 40, mass 30, hull 2.4 × 1.6) and `INSURGENT_TANK` (GDD §5; mass 20, grip 30). GDD §3/§5 updated in the plan commit.
- `locomotion/Locomotion.ts` (interface: `step(command, motion, dt)` → velocities) and `TrackedLocomotion` (traction-limited: engine rate when speeding up, brake rate when slowing or reversing, grip cancels sideways slide, turn ramp; inputs clamped).
- `controllers/Controller.ts` (interface: `decide({ tick, commands, vehicle })`), `debug/ScriptedController`.
- `Vehicle` (def, faction, controller, locomotion; velocities; `applyCommand` / `drive` / `integrate`; `snapshot()` adds velocities), `VehicleFactory.createVehicle`, `Faction`, `IDLE_COMMAND`, `core/scalar.ts` (`clamp`, `approach`).
- `Simulation.tick` phases: save transforms → controllers decide → locomotion → integrate → physics → removals.
- Render: placeholder `VehicleView` sized to the hull footprint, colored by faction. `main.ts` debug scene: player tank on a 5 s routine (forward with a gentle turn, coast, reverse, stop), insurgent circling.
- Deleted `DebugMover`, `DebugMoverView` and their test (T-41 reversed), plus three placeholders (`defs/`, `locomotion/`, `controllers/` `index.ts`, T-12).
- 31 new tests, 2 `DebugMover` tests removed (145 total): `TrackedLocomotion` (12), `Vehicle` + `createVehicle` (6), def invariants (8, incl. "grip holds a full-speed turn"), `scalar` (4), `Simulation` controller phase; `Simulation` and determinism tests ported to vehicles (determinism now flips tanks between forward and reverse).
**Trade-offs:** T-50, T-51, T-52, T-53, T-54; T-41 reversed; T-49 updated.
**Acceptance:** headless screenshot of the built game: green player tank turning gently right, orange insurgent circling left; console clean.
**Issues:** `Vehicle`'s private `current` clashed with `Entity`'s private `current` (TypeScript private names share one namespace across a class hierarchy); renamed to `activeCommand`.

## 2026-11-19 · M1 · Milestone complete
**Resolved:** visual-check follow-up from M1-6: Brendan confirmed the movers look smooth in `npm run dev`.
**M1 done-when:** a test entity moves at a fixed speed (`Simulation` test: speed × 1 s in 60 ticks) and renders smoothly at any frame rate (Brendan's check, plus `?fps` / `?interp=off` comparison) ✅ · all core classes have tests (`Vec2`, angles, `Rng`, `FixedClock`, `EventBus`, `Entity`, `World`, `Simulation`, `DebugMover`, determinism; 116 tests) ✅ · CI green ✅.
**Carried into M2:** delete `DebugMover`, `DebugMoverView` and the `main.ts` debug scene (T-41, T-49); `Vehicle` extends `snapshot()`; the determinism test's command stream starts to matter (M2-2); camera tuning (T-19) and arena from `ArenaDef` (T-20).

## 2026-11-19 · M1-6 · `RenderBridge`, coordinate conversion, fixed-step loop
**Built:**
- `render/coords.ts`: `toBabylonPosition` ((x, z) → (x, height, z)) and `toBabylonRotationY` (identity, per §9). The only sim → Babylon conversion.
- `render/views/EntityView.ts` (interface: `update(transform)`, `dispose()`) and `DebugMoverView` (orange box with a white nose on +z).
- `render/RenderBridge.ts`: `sync(entities, alpha)` diffs ids against views, creates/disposes, places each view at the interpolated transform (or the raw one with `?interp=off`). `Renderer.render(entities, alpha)` owns it.
- `app/debugParams.ts`: `?fps=N`, `?interp=off`. `main.ts`: rAF → frame gate (fps cap) → `FixedClock.advance` → n × `tick` → `events.flush()` → `render(world, alpha)`. Two `DebugMover`s circle the origin in opposite directions (radii 6.7 u and 10 u).
- Deleted the `src/render/views/index.ts` placeholder (T-12). README and `architecture.md` §2/§6 updated.
**Trade-offs:** T-46, T-47, T-48, T-49.
**Acceptance:** headless Chrome screenshots of the built game show both movers on the arena with noses along their direction of travel (inner turning right, outer turning left), with and without `?fps=20&interp=off`; console clean. Smoothness can't be judged headless (see issues) → open follow-up for Brendan's visual check.
**Issues:**
- Under `--virtual-time-budget`, headless Chrome fires animation frames rarely, so each frame hits the 5-tick cap (T-36) and the movers advance well under a second in 6 s. Expected, not a bug; it means headless screenshots can verify placement and orientation, not motion.
- The `?fps` gate first resynced to "now" after a long pause, letting one extra frame through; fixed to resync then schedule one interval ahead. Note: rAF only fires on display refreshes, so a cap like 24 on a 60 Hz screen alternates 33/50 ms frames that average out to the target, which is realistic stutter for a slow machine.
- Chrome's log flattens objects (`[object Object]`); the debug line is now a plain string.

## 2026-11-19 · M1-7 · Determinism test
**Built:** `tests/sim/core/determinism.test.ts` (4 tests, real Rapier). The scenario's `populate` places 12 `DebugMover`s with positions, headings, speeds and turn rates drawn from `simulation.rng`, so the seed decides the whole world; a scripted command stream (own seed) is passed every tick.
- Same seed → identical snapshots every 60 ticks for 600 ticks, and the same event log. `toEqual` compares numbers with `Object.is`, so floats must be bit-identical.
- Different seeds → different entity states (not merely different `rngState`).
- Two runs stepped alternately match a run stepped alone: no hidden state shared between simulations.
- Movers really move, so equal snapshots aren't trivially equal.
**Trade-offs:** T-45.
**Acceptance:** planted hidden shared state (a module-level counter nudging `DebugMover` speed by 1e-12 per call): the same-seed and alternating-runs tests both failed; reverted.
**Issues:** nothing in the sim draws from `Rng` during a tick yet, so a "different seed" test would have passed on `rngState` alone; the seeded `populate` fixes that. New follow-up: the command stream is ignored until M2-2.

## 2026-11-19 · M1-5 · `Entity`, `World`, `Simulation`
**Built:**
- `core/Transform.ts` (immutable position + heading) and `core/Entity.ts`: abstract base with an id assigned by `World.add`, `transform` / `previousTransform` (`saveTransform()` copies one to the other at the start of each tick), `snapshot()`.
- `core/World.ts`: ids from 1, never reused; `add` (queues `EntitySpawned`), `get`, `all`, `ofType(Class)` in insertion order (subclasses included); `remove` deferred to `applyRemovals()` (queues `EntityDestroyed` in removal order).
- `core/Simulation.ts`: `constructor({ seed, physics, populate })` owns the `Rng`, `EventBus`, `World` and physics world. `tick(commands)` saves transforms → steps `DebugMover`s → `physics.step(1/60)` → applies removals → counts the tick. `snapshot()` (plain numbers, JSON-safe) and `dispose()`.
- `vehicles/VehicleCommand.ts` (`throttle`, `turn`, `aimPoint`, `firePrimary`, `fireSecondary`; `PlayerId`). Commands are accepted but unused until M2.
- `debug/DebugMover.ts`: constant speed and turn rate.
- `main.ts` hands the Rapier world to a `Simulation` and runs one tick as a smoke check; the loop arrives in M1-6.
- 25 tests: `World`, `Entity`, `Simulation` (fake `PhysicsWorld` in `tests/sim/physics/FakePhysicsWorld.ts`, plus one run with real Rapier), `DebugMover`. Deleted the `src/sim/vehicles/index.ts` placeholder (T-12).
**Resolved:** T-26 follow-up (`Simulation` owns physics).
**Trade-offs:** T-40, T-41, T-42, T-43, T-44; T-26 reversed.
**Acceptance:** built game in headless Chrome logs `Simulation ready: tick 1, Rapier 2D physics` and `Babylon.js v9.34.0 - WebGL2`, no errors.
**Issues:**
- Headless Chrome with `--disable-gpu` reported "WebGL not supported"; software WebGL (`--use-angle=swiftshader`) works. Background preview server could only be stopped outside the sandbox. Both added to environment issues.
- New follow-up: snapshots cover only id and transform.

## 2026-11-19 · M1-4 · `EventBus` and `SimEvents`
**Built:** `src/sim/core/EventBus.ts`: generic `EventBus<Events>` with `emit` (queues), `on` (returns an unsubscribe function) and `flush` (delivers in emission order, then empties). `src/sim/core/SimEvents.ts`: the name → payload map, starting with `EntitySpawned` and `EntityDestroyed` (`{ id }`). `architecture.md` §5 now describes buffering. 11 tests, including `@ts-expect-error` checks that wrong names and payloads fail typecheck.
**Semantics chosen:** events emitted by a handler during `flush` wait for the next flush (no infinite loops); a handler unsubscribed mid-flush gets nothing further; subscribing the same function twice delivers once.
**Trade-offs:** T-38, T-39.
**Issues:** lint (`no-unnecessary-type-assertion`) caught a cast in `emit` that TypeScript turned out not to need; removed. One cast remains in delivery, where TypeScript can't relate a stored handler to its event name; commented.

## 2026-11-19 · M1-2 · `FixedClock`
**Built:** `src/sim/core/FixedClock.ts`: the fixed-timestep accumulator. `advance(elapsedSeconds)` returns how many 60 Hz steps to run (0..5); `alpha` is the leftover fraction of a step for render interpolation. It never reads a clock; the caller passes elapsed time. Zero, negative or NaN elapsed time is ignored. Options for step length and cap (validated, like T-35). `src/sim/core/time.ts` holds `TICK_RATE` / `TICK_SECONDS` for `Simulation` (M1-5) to share. 12 tests.
**Trade-offs:** T-36, T-37.
**Issues:**
- Float rounding: 144 frames of 1/144 s give 59 steps with alpha ≈ 0.99999999, not 60 steps. Harmless (the next frame runs the step), so the test checks steps + alpha ≈ elapsed / step instead of an exact count.
- After a stall the whole-step backlog is dropped but the fractional remainder is kept, so alpha stays in [0, 1) and its phase is unchanged.

## 2026-11-19 · M1 · Branch cleanup and merge workflow
**Built:** deleted 13 merged task branches on GitHub and 14 locally (each checked as merged into `main` first; none were unmerged). CLAUDE.md workflow step 4 and README now say: after green CI and the fast-forward merge, delete the branch on GitHub and locally; tag unmerged spikes before deleting.
**Trade-offs:** T-27 updated.
**Issues:** `m0-5-watch-eslint-config` existed only locally. Its single commit (`84cc1fe`) was fast-forwarded into `main` 36 s after it was made, before CI existed, so it reached GitHub through `main`; only the branch name was never pushed. Nothing was lost.

## 2026-11-19 · M1-3 · Seeded `Rng`
**Built:** `src/sim/core/Rng.ts`: mulberry32 with `next` ([0, 1)), `range` ([min, max)), `int` ([min, max], both ends included), `chance(p)`, `pick(list)`, and `getState` / `setState` (the whole state is one uint32). 14 tests in `tests/sim/core/Rng.test.ts`, including golden values from the reference mulberry32 so an accidental algorithm change can't silently alter seeded runs.
**Trade-offs:** T-34, T-35.
**Issues:** `pick` needs a cast (`as T`) because `noUncheckedIndexedAccess` (T-07) types `items[i]` as `T | undefined` even when the index is provably in bounds. Checking `item === undefined` instead would wrongly throw for lists that legitimately contain `undefined`; the cast is commented.

## 2026-11-19 · M1-1 · Math: `Vec2` and angle helpers
**Built:** `src/sim/core/Vec2.ts`: immutable ground-plane vector (`fromHeading`, `heading`, `add`, `sub`, `scale`, `dot`, `length`, `lengthSquared`, `distanceTo`, `normalize`, `rotate`, `lerp`, `ZERO`). `src/sim/core/angles.ts`: `wrapAngle` (→ [-π, π)), `angleDelta` (signed shortest turn), `lerpAngle` (short arc), `degToRad` (the GDD uses degrees). Heading convention (D3) documented in `architecture.md` §9 with a diagram and in CLAUDE.md conventions. 22 tests in `tests/sim/core/`. Deleted the `src/sim/core/index.ts` placeholder (T-12).
**Trade-offs:** T-32, T-33.
**Issues:**
- `Vec2.heading()` uses `atan2`, which returns (-π, π], while `wrapAngle` returns [-π, π). They differ only at exactly ±π; documented on each rather than forcing one range, since callers compare headings through `angleDelta`.
- `rotate` uses the heading sense (positive turns +z toward +x), the opposite of the textbook counter-clockwise rotation. Tested that `fromHeading(a).rotate(b)` equals `fromHeading(a + b)`.

## 2026-11-19 · M0-8 · README — M0 complete
**Built:** `README.md`: one-liner and status, quick start, scripts table, a one-minute architecture summary (sim/render split and why), folder layout, tech stack, a docs index with what each doc is for, and the workflow. CI badge. CLAUDE.md commands list gains `preview`.
**Trade-offs:** none new.
**Issues:** no license file exists yet, so the code is "all rights reserved" by default. Brendan's decision; flagged, not added.
**M0 done-when:** `npm run dev` shows the blank scene (headless Chrome, M0-3/M0-4) ✅ · CI green ✅ · deliberate boundary violation fails lint locally and in CI (M0-5, M0-7) ✅.

## 2026-11-19 · M0-7 · GitHub Actions CI
**Built:** `.github/workflows/ci.yml`: on every push and PR, `npm ci` → lint → format check → typecheck → test → build, on Node from `.nvmrc` with npm cache. Read-only token, superseded runs cancelled, 15-minute timeout.
**Trade-offs:** T-29, T-30, T-31; T-27 updated (CI now runs before merge).
**Acceptance:**
- First run on `m0-7-ci` green (all steps passed).
- Deliberate violation: a throwaway branch added `Math.random()` to `src/sim/core/index.ts`. CI failed at **Lint** with `'Math.random' is restricted… Use the simulation Rng (ADR-0001)`; later steps were skipped. The branch was deleted locally and on GitHub; the red run remains in Actions history as evidence.
**Issues:** the GitHub REST API returned an empty response (likely the unauthenticated rate limit) when resolving action SHAs → used `git ls-remote` instead.

## 2026-11-19 · M0 · Trade-offs register
**Built:** [`tradeoffs.md`](tradeoffs.md) with T-01 to T-28, backfilled from M0 so far, including three trade-offs that were mentioned in conversation but never recorded (T-10, T-15, T-27). Dev-log entries now cite IDs instead of repeating trade-off text.

## 2026-11-19 · M0 · Dev log created
**Built:** this file, backfilled for M0-1 to M0-4 from commits and the planning conversation. CLAUDE.md definition of done requires an entry per task.
**Trade-offs:** T-28.

## 2026-11-19 · M0-4 · Rapier 2D behind `PhysicsWorld`
**Built:** `PhysicsWorld` interface (`step`, `dispose`), `RapierPhysicsWorld` (async `create()` loads WASM once, zero-gravity world), 3 tests. `main.ts` loads physics before rendering. [ADR-0005](adr/0005-rapier-2d-physics.md) supersedes ADR-0002's physics row.
**Spike:** `rapier2d-compat` and `rapier3d-compat` 0.21.0 both load in Node (~32 ms) and pass a box-on-floor check. Bundle: 3.4 MB vs 4.3 MB. Size was not the deciding factor.
**Trade-offs:** T-16, T-21, T-22, T-23, T-24, T-25, T-26.
**Issues:** headless Chrome can't run in the sandbox → ran the browser check outside it. Verified `Physics ready: Rapier 2D` in the page console.

## 2026-11-18 · M0-3 · Babylon renders the arena floor
**Built:** `Renderer` (engine, scene, lights, 46×46 floor, 2 u debug grid), `SliceCamera` (fixed high angle looking +z), `main.ts` frame loop and resize.
**Trade-offs:** T-03, T-17, T-18, T-19, T-20, T-21.
**Issues:** `allowLocalBinding` wasn't in any settings file, so the dev server still couldn't bind in the sandbox. Brendan added it to `.claude/settings.local.json`; it briefly lived in a committed `settings.json` (harmless, still in history at `8f4bf35`).

## 2026-11-18 · M0-2 · Folder structure
**Built:** every folder from `architecture.md` §2 with a placeholder `index.ts` (`export {};` plus a one-line description). New no-barrel-files convention in CLAUDE.md.
**Trade-offs:** T-12, T-15.

## 2026-11-18 · M0-5 · Vitest
**Built:** `vitest.config.ts` (Node environment), `tests/sim/environment.test.ts` (no browser globals in sim tests), `tests/tooling/lintBoundaries.test.ts`: each of 11 sim-boundary violations is rejected in `src/sim` and allowed in `src/render`; Rapier and sibling sim imports stay allowed; default exports rejected everywhere. Scripts `test`, `test:watch`.
**Trade-offs:** T-05, T-13, T-14.
**Issues:**
- Verified the guard by deleting two rules from `eslint.config.js`: exactly those tests failed.
- Watch mode didn't rerun when Brendan edited `eslint.config.js`: the test reads it through ESLint at runtime, not via an import. Fixed with `forceRerunTriggers` (`84cc1fe`). ESLint itself reloads the config by mtime, so no cache issue.

## 2026-11-18 · M0-6 · ESLint + Prettier, simulation boundary
**Built:** flat `eslint.config.js`: type-aware typescript-eslint rules, no `any`, explicit module boundary types, `import type`, `===`, named exports only (config files exempt). `src/sim/**` block bans `@babylonjs/*`, imports into `render|input|ui|app` (including `import type`), `Math.random`, `Date.now`, `performance.now`, `new Date()`, browser globals and real timers. Every message cites its ADR. Prettier (single quotes, trailing commas, width 100). `.nvmrc` → 26.
**Trade-offs:** T-08, T-09, T-10, T-11.
**Issues:** manual check: 9/9 deliberate violations in a temporary `src/sim` file failed lint; the same code in `src/render` passed.

## 2026-11-18 · M0-1 · Vite + strict TypeScript
**Built:** `package.json` (`dev`, `build` = typecheck + vite build, `preview`, `typecheck`), `tsconfig.json`, `vite.config.ts`, `index.html` (full-window canvas), `src/app/main.ts`, `.nvmrc`, `.npmrc` (`save-exact`, `engine-strict`), `.gitignore`.
**Trade-offs:** T-01, T-02, T-04, T-06, T-07.
**Issues:**
- npm cache EPERM in the sandbox (see environment issues).
- `engines` was `>=24` with `engine-strict`, which would block Node 23 installs; relaxed to `>=22.12` (Vite's minimum). Brendan then upgraded to Node 26.
- **Correction:** the plan said "Node 24 LTS". Checked nodejs.org: Node 26 became Active LTS in October 2026 and 24 is in maintenance, so `.nvmrc` = 26.
