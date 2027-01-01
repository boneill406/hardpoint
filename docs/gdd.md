# Game Design Document — Vertical Slice

_Hardpoint (working title). Scope: vertical slice only. Accepted — 2026-11-18. Updated 2026-12-13: light cannon and mines (ADR-0007)._
_See `vision.md` for pillars, `architecture.md` for structure._

## 1. Slice summary
The player drives one tracked tank through **5 escalating waves** of insurgent tanks in a single arena. Clear wave 5 to win; lose when your tank is destroyed. A run lasts about 2 minutes (was a target of 3–5; changed 2026-12-16 to what plays well) and ends with a summary screen and instant restart.

**Pillar check:** directional armor + breakable cover → *Position is power*. Weighty driving, juice and clear telegraphs → *Heavy and readable*. Cannon + machine gun + mines with distinct roles → *Few weapons, each distinct*.

## 2. Run flow

```
Main menu, over a battle between two computer sides (Solo: a mode and its match options; Garage: your vehicle, weapons for good and one-use boosts; was "Press any key / A" until 2026-12-27) → Wave 1 → breather → Wave 2 → … → Wave 5 → Victory summary
                                     ↘ tank destroyed → Defeat summary
Summary → Restart (instant, new arena) | Title
```

| Step | Details |
|---|---|
| Wave start | Banner "WAVE n / 5" (2 s). Each spawn group's gate glows 1 s before its tanks emerge (M5 plan D4) |
| During wave | Enemies arrive in timed **spawn groups**: one tank or several at once, from one gate or spread over several; which gate is picked randomly each run, so the order can't be learned (M5 plan D2) |
| Wave cleared | Last enemy destroyed → "WAVE CLEARED" |
| Breather | 5 s countdown. Armor repairs (see §4; set per wave). Destroyed crates stay destroyed |
| Checkpoint | Wave 5 cleared, and every fifth wave after (endless waves, Brendan, 2026-12-26): "CHECKPOINT", armor full, weapons fresh, a fallen co-op partner back; keep going (Enter) or end the run (Backspace) |
| Victory | The run ended at a checkpoint → summary |
| Allies | Computer units on your side (Brendan, 2026-12-26): "the level of allies scales up with your wave # in multiples of 5. it starts with squads"; "random just like how the waves are picked. there's a power limit per spawn". Each tier (waves 1–5, 6–10, …) has a power limit (32, then 24 more each tier, raised from 20 and 18 on 2026-12-28; the campaign keeps 20 and 18; power = an enemy's threat, seconds to beat × damage per second: a rifle squad 15, a light tank 7, a heavy 50), at most 6 units. They arrive at the start and at each checkpoint, a random mix spending what the survivors leave of the limit. Squads only in tier 1; light tanks and scout cars from tier 2; heavies from tier 3. Survivors are repaired at a checkpoint |
| Endless waves | Past wave 5 each wave is generated (`generateFight`) about 15% harder than the one before, from wave 5's average score; more enemies, groups and heavies allowed as it goes (`defs/waves.ts` `ENDLESS_WAVES`) |
| Defeat | Player armor reaches 0 → brief destruction moment → summary |

### Waves

S = scout, L = light tank, H = heavy tank; squads on foot: R = rifles, K = rockets, G = machine gun, F = flamer; times are seconds after the banner. Each run picks one lineup per wave (M7-2b).

| Wave | Lineup A | Lineup B | Lineup C |
|---|---|---|---|
| 1 | L at 0 | S S at 0 | — |
| 2 | L at 0 · L at 4 | L at 0 · S S at 4 | — |
| 3 | L L at 0 · L at 5 | S S at 0 · L L at 5 | H at 0 · L at 8 |
| 4 | L L L at 0, one per gate · L at 6 | H at 0 · S S at 4 | S S at 0 · S S at 3 · L at 7 |
| 5 | L L at 0 · L at 6 · H at 12 | H at 0 · L L at 8 · S S at 16 | S S at 0 · H at 6 · L at 10 |

With soldiers on foot (Brendan, 2026-12-17; each is as likely as any other lineup, and about as hard):

| Wave | Lineup D | Lineup E |
|---|---|---|
| 1 | R at 0 | — |
| 2 | R at 0 · L at 4 | — |
| 3 | L G at 0 · K at 6 | K at 0 · L L at 5 |
| 4 | R K at 0 · L L at 5 · F at 10 | H at 0 · F at 6 |
| 5 | H R at 0 · F at 10 | L L at 0 · G at 6 · H at 12 |

Pairs come from one gate.

Escalation uses **count, enemy type, timing (staggered or together), clustering (one gate or spread) and repair**, all set per wave in `defs/waves.ts` (M5 plan D2; was count only).

## 3. Player tank

| Property | Starting value | Notes |
|---|---|---|
| Armor (health) | 100 | |
| Directional armor | front ×0.65, side ×1.0, rear ×1.5 (×1.25 until 2026-12-13); a shot stopped by a gun barrel ×0.65 (as front) | Applies to damage the player receives |
| Drive speed | 7.0 u/s | Prototype's 8.4 felt too fast (M2 plan, D3) |
| Reverse speed | 60% of drive speed (4.2 u/s) | Prototype reversed at full speed |
| Acceleration | 0.4 s to top speed; 0.25 s to stop | Inertia; the prototype reached speed instantly. Tuned by Brendan in play (2026-11-19) |
| Gear change | 0.15 s stopped when switching between forward and reverse | Makes direction changes feel mechanical (brake, pause, pull) rather than one smooth swoop. Tuned in play |
| Hull turn rate | 2.3 rad/s, 0.1 s ramp; can pivot in place | Prototype 2.2; tuned in play (2.0, then 2.3) |
| Mass | 30 | Relative units. Engine force = mass × speed / accel time, so heavier or quicker tanks shove harder |
| Track grip | 40 u/s² sideways | Must exceed speed × turn rate (16.1) to hold a full-speed turn |
| Hull footprint | 2.4 × 1.6 u (length × width) | Approximate prototype size; adjust as needed |
| Turret traverse | 4.0 rad/s, 0.05 s spin-up delay; snaps within 1°; stabilized (holds its heading while the hull turns) | Prototype 4.1 rad/s / 0.07 s, rounded to whole ticks (M3 plan D13) |
| Collision | Oriented box matching the hull footprint; tanks can shove each other | Fixes the prototype's tread clipping. Any vehicle's top speed is capped at 12 u/s (`MAX_VEHICLE_SPEED`), which collision is sized for |

### Controls

| Action | Keyboard + mouse | Xbox controller |
|---|---|---|
| Throttle / reverse | W / S | RT / LT (analog) |
| Turn hull | A / D | Left stick X |
| Aim turret | Chase view (the default since 2026-12-28): the mouse or ← / → turn the look, and the turret follows; lobbed weapons lock onto the enemy nearest the look and lead it (1.13.0), or land level with the cursor. Overhead: mouse (ground point) | Chase: right stick sideways turns the look, lobbed weapons lock as with the mouse, D-pad up/down sets the distance with nobody locked; no other aim assist. Overhead: right stick (smoothed: follows once pushed past half way, swings at up to 3 rad/s); D-pad up/down sets the aim range (4–18 u, 2 u steps); an aim line shows the shot's path |
| Fire cannon (primary) | LMB / Space | RB |
| Fire machine gun (secondary) | RMB / F (hold) | LB (hold) |
| Drop a mine (utility) | E | X |
| Switch view (chase / overhead) | V | View (since 1.15.0) |
| Pause | P or Esc (in fullscreen the browser also exits fullscreen on Esc) | Start |

**On a phone** (1.15.0, [plan](plans/mobile.md)): left thumb, a stick anywhere on the left half: go where you push, back to reverse · right thumb, drag to look, up and down for lob distance · a button for each weapon fitted · or an Xbox controller, as above.

_Xbox: the `triggers` scheme, chosen by Brendan in play over `tank` (left stick Y throttle, X turn; fire on the triggers) and `direct` (left stick points where to go). The others stay available as `?pad=tank` / `?pad=direct`._

## 4. Weapons and damage

| | Light cannon (primary) | Machine gun (secondary) | Mine layer (utility) |
|---|---|---|---|
| Role | Steady, deliberate, breaks cover | Fast, chip damage, finishing | Drop behind you; punish whoever follows |
| Base damage | 25 | 2 per round (M7-2; was 3) | 40 splash, 2.6 u radius, falloff to the edge; hurts you too |
| Limiter | `ReloadLimiter`: 0.9 s | `ReloadLimiter` 12 rounds/s (raised from 10 in play) + `HeatLimiter`: 30 rounds to overheat (2.5 s of fire, no cooling while firing), cools 0.25/s when idle, re-arms at 30% heat | `SemiLimiter` (one per press) + `StockLimiter`: 3 charges, each back 30 s after use; at most 4 of yours on the field (a 5th fizzles the oldest) |
| Projectile speed | 80 u/s | 100 u/s | Laid 1.5 u behind the hull |
| Spread | none | 1° cone | — |
| Firing | Hold to fire (fires whenever reloaded) | Hold to fire | Arms after 1 s; set off by an enemy tank within 1.2 u (your own never go off under you), by a blast or by burning napalm |
| vs. crates | Destroys in 1 hit | No effect | Blast is blocked by cover |
| vs. pillars/walls | Impact only | Impact only | — |

_Changed 2026-12-13 (Brendan, ADR-0007): the slice's cannon was 50 damage, 1.5 s reload, 90 u/s; the light cannon from the weapons playground replaces it, and the mine layer joins the slice. The waves were balanced around the old cannon: the M7 balance pass checks them again._

**Damage formula:** `damage = base × armorMultiplier(hit angle relative to target hull)`.
Front = within ±45° of hull forward; rear = within ±45° of hull back; otherwise side. **Rule `struck` (picked in play at M3):** the face is the one the shell actually hit (from the surface normal; a corner hit goes to the face it is more square to). The alternative rule `direction` (where the shot came from relative to the hull) stays available as `?armor=direction` (M3 plan D5).

**Between-wave repair:** +20% of max armor (+20), capped at max; +30% before wave 5 (P60).

## 5. Enemies: the insurgents
Three types (M7-2b, 2026-12-15; one before that): the **light tank** below, the **heavy tank** after it, and the **scout** ([plan](plans/m7-2b-variety.md)).

### Light tank
Weaker than the player by design, so numbers carry the threat.

| Property | Starting value |
|---|---|
| Armor (health) | 60 (50 tried 2026-12-13, too weak) |
| Directional armor | front ×0.65, side ×1.0, rear ×1.5; barrel ×0.65 (shared with the player) |
| Drive speed / turn | 4.0 u/s / 1.4 rad/s; reverse 60%; 0.5 s to top speed, 0.15 s to stop, 0.2 s gear change; smaller than the player: 2.0 × 1.35 u (M7-2b; was the same 2.4 × 1.6) |
| Mass / track grip | 20 / 50 u/s² (lighter than the player, so it can be shoved; grip 50 means a full-speed ram knocks it ~1 u sideways rather than skating ~6 u) |
| Turret traverse | 1.8 rad/s |
| Weapon | The player's light cannon, weakened (P65): 12 base damage, 2 s reload (M7-2; was 2.4), 3° aim spread, aims half way toward where you're heading (M7-2; was straight at you), 0.5 s windup (telegraph) before each shot |
| Visual | Same primitive tank, insurgent colors, distinct silhouette detail |

Kills to expect with the light cannon: front = 4 hits (16.25 each), side = 3 hits (25 each), rear = 2 hits (37.5 each). Rear is ×1.5 (Brendan, 2026-12-13; was ×1.25, which with the old 50-damage cannon gave a one-shot rear kill): flanking saves one or two hits. Machine gun alone needs 30 side hits, a whole heat bar, or 47 front hits, so it finishes and flanks rather than winning head-on (M7-2; was 20 and 31). A mine at its center deals 40 (no armor faces).

### Heavy tank (M7-2b)
Slow and tough in front: go round it, or lure it over mines. First appears in wave 3.

| Property | Starting value |
|---|---|
| Armor (health) | 120: front ×0.48, side ×0.85, rear ×1.5. Light cannon: 10 front hits, 6 side, 4 rear. The glowing engine grille marks the weak rear |
| Drive speed / turn | 2.5 u/s / 0.8 rad/s; 2.9 × 1.8 u; mass 60 |
| Turret traverse | 1.3 rad/s |
| Cannon | The player's heavy cannon, weakened, without its shove (P65): 30 damage, 4 s reload, 2° spread, **1 s warning** before each shot |
| Machine gun | The player's, weakened (P65): 1 damage, overheats after 12 rounds (1 s), then 1.5 s cooling, its barrel glowing; no warning sign. On the turret's roof, so it points where the cannon does |
| Behavior | With you in sight within 12 u it turns to face you and **keeps coming** until 4.5 u away, firing. It never hides or flanks, and never drives off because you got behind it |

### Scout (M7-2b)
A Humvee: fast, fragile, and never still. It circles you with its gun on you; lead it, or catch it as it turns. First appears in wave 1.

| Property | Starting value |
|---|---|
| Armor (health) | 30: front and side ×1.0, rear ×1.25. Light cannon: 2 hits, or 1 from behind |
| Drive speed / turn | 6.5 u/s. Wheels: it turns only while rolling, in a circle no tighter than 1.8 u; 2.15 × 1.3 u (P62, P64); mass 8, so you can shove it |
| Machine gun | As the heavy's, with a 0.5 s warning sign before each **burst**, not each round, and longer bursts: 20 rounds (1.6 s) before it must cool for 1.5 s (playtest E15, 2026-12-28; the heavy's are 12) |
| Behavior | Circles at about 8 u (6.5 or 9.5 u where cover is in the way), firing within 13 u (P64; was 6.5 and 11). Turns back when the way round is blocked. When the arc it is turning on would put its nose into cover within 0.8 u, it backs up turning instead, a three-point turn (playtest E14, 2026-12-28: it snagged on crates). Holds fire when an ally is in its line of fire |

### Soldiers on foot (2026-12-17)
Squads of three to five: rifles, a rocket team, a machine gun or a flamer, each with a sergeant (P3: a submachine gun, more health, a peaked cap with a red band, and hand grenades after a 1 s warning when you sit still 2 s in his range or hide where the squad last saw you). Each soldier is on his own, moving from cover to cover; a squad counts as one enemy and is about as dangerous as one light tank. Machine gun, blasts, fire and your tracks all work; a cannon shell goes through them. Details: [`plans/infantry.md`](plans/infantry.md).

### AI behavior
The light and heavy tanks; the scout only circles.

| State | Behavior | Exits to |
|---|---|---|
| **Advance** | Path (grid A*, replans every 0.5 s) toward a firing spot 8–12 u from the player with line of sight; **aims and fires on the way** when the player is in sight within 16 u (M7-2; used to hold fire until it stopped) | Engage on reaching it with line of sight |
| **Engage** | Stop; **turn hull to keep front armor toward the player**; track with turret; fire when aligned and line of sight is clear | Reposition if line of sight is lost > 1.5 s, the player gets behind it, or its barrel is blocked on the way round to them for 1 s |
| **Cover** (light tank, M7-2b) | After about three shots in four (half until 2026-12-17), if cover is close: pull back out of your sight (in reverse if it's behind), wait for the reload, come out the way it went in and stop as soon as it sees you. 4 s at most. It also picks spots beside cover and drives to them by covered routes | Advance |
| **Reposition** | Pick a new firing spot (prefer behind cover relative to the player) | Advance |
| **Blind** (only smoke hides the player, P69) | Never drives in. Light tank: backs behind cover close by, silent, until the smoke goes. Heavy, or no cover near: stands and fires at where the player last was. Hit meanwhile: shoots back where the shot came from. The scout charges through that place, firing | Advance on seeing the player, or once the smoke is gone |

**Flanking (light tank, M7-2b):** while another enemy already has you in its sights, a light tank still on its way prefers a spot well round to your side, up to a 24 u longer drive, over the nearest one.

- Telegraph: a **hazard sign** (yellow-and-black warning triangle with "!") over the enemy's barrel **0.5 s** before each shot, filling up as the shot nears (readability pillar). Longer than the first 0.3 s because the player has to react *and* get a tank with inertia moving (0.4 s tried, then 0.5 s picked in play).
- **Friendly fire is on:** shells damage any vehicle they hit, including other enemies, which rewards baiting enemies into each other's line of fire. To keep the AI from looking foolish, enemies **hold fire when an ally is in their line of fire** (a ray check before each shot), so friendly hits mostly happen when allies move into the path after a shot is fired.
- Enemies avoid driving through each other; spawn gates stagger arrivals.
- **Mines:** paths cost extra near the player's mines the AI can see, so it drives round them when it reasonably can; mines behind cover go unseen and catch it out.

## 6. Arena
- About **46 × 46 units** (prototype was 38 × 38), enclosed by walls.
- **3 spawn gates** (left, right, top). Enemies only use gates at least 9 u from the player, so none appears right behind it (P65). Player starts bottom-center.
- **Indestructible pillars/wall segments (6–8):** create lanes and angles that persist all run.
- **Breakable crates (12–16):** cannon destroys them; they **stay destroyed for the rest of the run**, so the arena opens up as waves progress. Pillars keep minimum cover. If wave 5 feels coverless in playtests, raise the crate count before revisiting rebuild.
- **The cover is laid out anew each run** (P65), from the seed: left and right always match, every gate can be reached, and nowhere is more than 10 u from cover. The room, gates and start stay the same, and so do the waves' lineups. Rules in `defs/arenas.ts` (`WAVE_ARENA`); the hand-made arena there serves the sandbox and tests. Blender-authored arenas come later.

## 7. Camera, HUD and readability
- **Camera:** high angle between top-down and isometric: **58° elevation, 34 u from the focus, 43° vertical field of view** (chosen in play over the prototype's ≈82° / 23 u / 38°, which stays available as `?cam=proto`). Smoothed follow from the prototype: the focus eases after the player (`1 − e^(−3.2·dt)` per frame). Framing: the camera travels until a wall's top edge reaches the screen edge, so every wall and corner can come into view; past the side walls the view shows terrain, never void.
- **HUD:** armor bar, cannon reload bar, MG heat bar, mine charges (one pip each), `WAVE n / 5`, enemies remaining, breather countdown.
- **Crosshair gauges** (P7, 2026-12-14; P8–P21): two imaginary circles. The inner one holds the reticle (by default four arcs and a gap cross, Brendan's look; the center mark is also the barrel marker: while the turret catches up it sits where the barrel points, and snaps back once that is inside the inner circle; P10); the outer one holds every weapon indicator, by trigger: the secondary's (MG) as an arc on the left, the primary's (cannon) on the right, the utility's (mines) at the bottom, on the same circle, between two short ticks. Heat fills its arc with the heat bar's gradient fixed along it (green at the cold end to red at the full end, as on the HUD, P16) with a re-arm tick and blinks red when overheated; a reload empties on firing and refills in the reloading color (one color for reloading everywhere, HUD included: #8a7a55), cream once ready (gray when it can't fire while moving); rounds are dashes (P13): a magazine's or the rocket pod's arc is cut into one dash per round, the swarm's into three (one per salvo), deployable charges are dashes filling the bottom stretch; the gaps round the ticks are the same (arc end, tick, first mine), and a side weapon's dashes sit closer (a round gap of 1.5 px, so six rounds stay readable); mines empty left to right, on the crosshair and the HUD (P16), each pip in a fixed place: the first spent refills where it is while the others wait (P18); a reloading magazine's rounds stay the reloading color until the whole magazine is back, then turn cream together (P18); a dash is a faint track until loaded, then cream (orange while armed). Hit feedback (P13): your weapons' hits flash a hitmarker (four short diagonal ticks round the center) cream for 0.2 s, a kill larger and red for 0.4 s; your deployables' hits show nothing (P14, Brendan: not needed for readability). The indicators are slightly faded next to the reticle (opacity 0.7, adjustable), no fading over time. The railgun's arc recharges like a reload, then fills again as it charges, in its beam's blue, dull at first and bright cyan when full, blinking twice just before it fires, as on the HUD (P20–P21); an energy weapon's shows the shared reactor in the HUD bar's color, with a tick where a locked reactor frees up, blinking red while it is locked (P19). Each side's gauge stays within its own sub-arc (40–120°), never reaching the top or the utility's stretch; dashes that don't fit close their gaps and become dots. In the playground the weapon picker (L) has a fold-out crosshair editor: reticle presets, or an outer shape (ring, four arcs, corner brackets, gap cross, T-cross, none) and a center mark (dot, cross, gap cross, gap cross with a square, caret, chevron, diamond, none) kept a set distance apart; inner and outer circle sizes, gauge and mark sizes, barrel marker (center follows the barrel, or none) and its snap distance, slashes, tick and round gaps, indicator opacity; saved in the browser (T-161), with "Set as default" / "Reset to default" for your own default and "Built-in look".
- **Off-screen indicators:** edge-of-screen arrows for enemies outside the view (the arena is larger than one screen).
- **Spawn warnings:** gate glow plus an edge arrow if the gate is off-screen.
- **Damage feedback:** hit flash on any damaged vehicle; the player's armor bar pulses when critical (≤30%). **Health on the tank** (P5, 2026-12-13; the player's too since P28): damage stages (light gray engine smoke below half health; below a quarter thick black smoke, sparks from all over the hull and a smolder of embers; P6c) and a thin health bar over it for ~2 s after each hit, with the damage numbers.
- **Occlusion silhouettes** (built in M6-7b; Brendan picked the `flat` see-through color over the `outline` rim): when a pillar, crate or wall hides a tank from the camera, its silhouette (flat color or outline) shows through. The **player's tank always**; **enemy tanks only while the player's tank has line of sight to them**, so cover still hides enemies from the player (no wallhack) and flanking keeps its value. Line of sight comes from the sim (the M3/M4 ray casts); the render layer only reads it.
- **Fog of war** (2026-12-28, overhead view only; **off by default** while Brendan decides, the playtest panel turns it on): enemies nobody on your side can see aren't drawn, and the ground out of sight lies under a drifting blue-gray haze. Your partner, allies and sentries see for you. Arrows, health bars, warning signs and lob lock-on follow the same sight; gate warnings always show ([design](design/enemy-variety.md) §2).
- **Shadows:** one directional light (the sun); tanks and props cast, the floor receives. Grounds objects and makes heights readable (crate vs. pillar). Behind `?shadows=off` for the M7-3 performance check.

## 8. Feel ("juice") in scope
- Screen shake: cannon fire (small), player hit (medium), nearby kill (medium).
- Hit-stop: ~60 ms when the player destroys a tank (not on enemy-on-enemy kills; M6 plan D7).
- Muzzle-flash light, recoil kick on the cannon.
- Cannon shells leave a smoke trail that lingers and dissipates over ~1.2 s (Brendan; like Halo and the prototype). MG tracers have none.
- Spent shell casings: a stream of small brass casings from the MG, a big case popped from the cannon (render-only, pooled particles).
- Explosion and smoke via Babylon particle presets; crate break-apart into a few chunks.
- Tread marks and MG heat glow (from prototype).
- Vehicle clash: sparks where vehicles ram each other, and a shake if you are one of them, scaled by impact strength (`VehiclesCollided` event, M2 plan D1; built in P62). Nudges show nothing.
- Hull pitches back when accelerating, dips forward when braking, and rocks on a gear change (the look of inertia). Pulled forward into M2-6 with the primitive tank view.
- ~~Placeholder sound effects~~: moved to the post-slice backlog (Brendan, 2026-12-14); the slice signs off without sound.

## 9. Run summary
Victory or defeat banner · on a defeat, "Defeated by" with a silhouette of the vehicle that did it · waves cleared · time · kills (the total, then each kind's silhouette and count) · shots landed / fired, accuracy and damage (per weapon) · damage taken. Buttons: **Restart** (default) and **Title**.

While playtesting, also a "Performance" table: the run's lowest fps and worst frame (P23; `?perf=off` hides it).

## 10. Out of scope for the slice
Credits/pickups, garage/upgrades, ammo limits, multiple chassis, walker legs, the weapons playground beyond the light cannon, MG and mines (`?arsenal=on`, ADR-0007), enemy types beyond the scout, light tank, heavy tank (M7-2b) and squads on foot (2026-12-17), MG pushing crates (physics cover), room-clearing mode, co-op, settings menu, key rebinding, save data, Blender assets, music.

## 11. Acceptance criteria
- [ ] A full run (win or lose) plays start to finish with no page refresh.
- [ ] Hits from the front visibly deal less damage than flank/rear hits (feedback is noticeable in play).
- [ ] Enemies path around cover and never get permanently stuck.
- [ ] Enemy shells can destroy other enemies; enemies don't fire when an ally blocks the shot.
- [ ] Keyboard/mouse and Xbox controller both play the full run.
- [ ] Collision: no shots register in empty space; treads never visibly enter obstacles.
- [ ] Holds 60 fps with wave 5 on screen on an M1 MacBook Air.
- [ ] Simulation unit tests pass in CI (damage, limiters, waves, pathfinding, determinism).
- [ ] **Fun test:** the developer wants to start another run after finishing one.

## 12. Resolved decisions (2026-11-18)
1. **Repair:** +20% of max armor between waves.
2. **Friendly fire:** on, with AI holding fire when an ally blocks the shot.
3. **Crates:** stay destroyed between waves (revisit after playtesting).

_All numbers are starting values for tuning. They live in `src/sim/defs/` and are expected to change during playtesting._
