# Architecture

_Working title: **Hardpoint**. Last updated 2026-12-18. Decisions referenced: ADR-0001 to ADR-0007._

## 1. Layers

```mermaid
flowchart TB
  input["Input<br/>keyboard, mouse, Xbox pad"] -->|PlayerIntent| sim
  net["Network (future)<br/>remote commands"] -.->|VehicleCommand| sim
  subgraph sim["Simulation — src/sim (pure TypeScript)"]
    rules["Game rules<br/>vehicles, combat, AI"]
    phys["PhysicsWorld<br/>Rapier 2D adapter"]
  end
  sim -->|state + events| render["Renderer — Babylon.js<br/>views, VFX, camera, audio"]
  sim -->|state + events| ui["HUD / menus<br/>HTML overlay"]
```

**Dependency rule:** `src/sim/` imports nothing from `render/`, `input/`, `ui/`, `app/` or `@babylonjs/*`. ESLint enforces this; CI fails on violation.

**Playground (ADR-0007):** code marked "walker spike" below came from the walker spike, merged 2026-12-13. It lives in the normal folders and is tested like the rest, but beyond the slice's light cannon, MG and mine layer it is reachable only with `?arsenal=on`: the weapon picker (`ui/WeaponPicker`, L), the loadout screen before a run (P26) and the walker chassis (`?chassis=walker`). Off, the game is the slice.

## 2. Folder layout

```
src/
  sim/
    core/        Simulation, World, Entity, Transform, EventBus, SimEvents, Rng, FixedClock, SimQueries + WorldQueries (read-only view for controllers), math (Vec2, angles, scalar, segments, time)
    debug/       ScriptedController (fixed tick → command script, for tests and the debug scene)
    vehicles/    Infantry + InfantryDef (a soldier on foot is a vehicle with an `infantry` block, infantry plan; `kit` rifle, sergeant (P3: submachine gun, grenades on the utility trigger's `pocket` hardpoint), machine gun, rocket or flamer; `movingSpread`: wider shots on the run, P2c), runOver, Vehicle, VehicleView (read-only), VehicleDef, VehicleCommand, Faction, VehicleFactory (createVehicle), Turret, WeaponMount
      locomotion/   Locomotion (interface), Drivetrain (throttle and gears, shared), TrackedLocomotion, WheeledLocomotion (scout: turns only while rolling, M7-2b3), LeggedLocomotion (walker spike), StaticLocomotion (sentry, walker spike)
      controllers/  Controller (interface), PlayerController, createEnemyController (picks by the AI def's `kind`), AiController (Advance / Engage / Cover / Reposition / Blind), ScoutController (circles, never stops, M7-2b3), InfantryController (one soldier: Advance / Cover / Peek / Engage / Pinned / Blind, and dodging), AiDebug (what debug overlays and soak runs read), SentryController (aim-and-fire only, walker spike)
    combat/      Weapon, WeaponDef, tuneWeapon (a weapon with other numbers: enemies' guns, later upgrades, P65), WeaponMount, Projectile, ArmorProfile, Health, DamageResolver
      limiters/     FireLimiter (interface), ReloadLimiter, HeatLimiter, WindupLimiter (+ walker spike: Charge, Magazine, Spin, Semi, Release, Volley, Prime, Reactor, Stock)
    ai/          NavGrid (open/blocked cells: every point of an open cell ≥ clearance from cover), Pathfinder (grid A* + straightening), PathFollower (path → throttle/turn, stuck recovery), FiringSpots (chooseFiringSpot), CoverSpots (chooseCoverSpot: hidden, near, M7-2b), gunnery (target, sight, lead and ally checks both enemy controllers share), pinnedFrom (who has the target busy, so the others flank, M7-2b), Squad (what one squad's soldiers share: two teams' ground (TeamGround), spots taken, who covers whom and whose turn it is to move (`mayMove`, bounding, P2c), and contact: once one of them is hit, under your gun or sees you in range, all of them fight from where they are, P2a), contactGround (a team's ground in contact: near it, at its distance from you), Grenadier (when and where a sergeant throws: a target parked 2 s in sight, or the squad's `lastSighting` of one that hid, if `SimQueries.lobLanding` says the throw gets there, P3), Corners (hide, and the step out that sees the target), cornerGround, Exposure (cells an enemy can see, for `findPath`'s `stealth`), friendlyLines, soldierSpots (chooseSoldierSpot), AiDef, InfantryAiDef, SquadAiDef
    physics/     PhysicsWorld (interface), RapierPhysicsWorld (Rapier 2D, ADR-0005), PhysicsBridge (entity ↔ body)
    arena/       Arena, ArenaDef, Prop (pillars, crates, placed barricades, doors), FloorDef + generateFloor (rooms mode: layOutRooms, strewCover, entriesConnected), generateArena (each wave run's cover, P65)
    hazards/     Hazard (ADR-0006, walker spike) holding its effect: FirePatch (flame projector napalm), Mine (mine layer) or Smoke (smoke launcher)
    modes/       GameMode (interface, ModeContext), WaveSurvivalMode (phases, win/lose), RoomClearMode (`?mode=rooms`, post-slice), placeEnemy (a tank, or a squad's leader and followers sharing a `Squad`, in ranks 1.6 u apart, P2b), openGround (where a soldier may be put down: clear of walls, props and hulls), GateSpawner (spawn units, gate warnings, blocked gates), fightScore (a lineup's difficulty: the armor it should cost, P63), generateFight + EncounterDef (a random lineup for a target difficulty, rooms mode), WaveDef (wave data types)
    defs/        vehicles.ts, enemies.ts (vehicle + AI + threat per enemy type, M7-2b, P63), rooms.ts (how floors are generated, rooms mode), weapons.ts, enemyWeapons.ts (the player's weapons, tuned down), infantry.ts (soldiers and their weapons), armor.ts, arenas.ts, ai.ts
  render/        Renderer, RenderBridge, coords.ts, vfx/ (Vfx pool, effects.ts defs, particleTextures, sprayCone, ShellTrails, MuzzleLights, firingMotion), views/ (EntityView, TankView, PropView, ArenaView; tank/: TankModel, PrimitiveTankModel, TankParts, bodies/ (light, medium, heavy), convexLoft, tankMotion), vfx/, camera/, audio/
  input/         InputManager, InputDevice, KeyboardMouseDevice, GamepadDevice, PlayerIntent, bindings.ts,
                 keyboardMapping.ts, gamepadMapping.ts, intentToCommand.ts, MenuInput + menuMapping.ts (menu and pause input, M5-4)
  ui/            Hud + hudState (M3-6), Banner + waveHud (run line and center banners, M5-6a), EdgeIndicators + edgeArrow (off-screen arrows, M5-6b), TelegraphSigns + telegraphSign (enemy fire warning, M4-5b), PaintMarkers (swarm launcher paint, walker spike), HealthOverlay (debug, `?hp=on`), MenuScreen + MenuNavigator (title, pause, summary, M5-4)
  app/           main.ts — wiring and the main loop; GameFlow (title → playing ⇄ paused → ending → summary, pure), GameSession (one run: its Simulation, mode, per-run overlays and RunStats), RunStats (summary numbers from sim events, M5-5), debugParams, debugScene
tests/           mirrors src/sim/; tests/tooling/ guards build/lint config (e.g., boundary rules);
                 tests/input/, tests/app/ and tests/render/ cover pure mapping, parsing and view-math functions
docs/            this folder
```

## 3. Simulation core classes

```mermaid
classDiagram
  class Simulation {
    +tick(commands)
    +events: EventBus
  }
  class World {
    +add(entity)
    +remove(id)
    +get(id)
    +ofType(type)
  }
  class Entity {
    <<abstract>>
    +id
    +transform
  }
  class Vehicle {
    +faction
    +applyCommand(cmd)
  }
  class Projectile {
    +owner
    +damage
  }
  class Prop {
    +destructible
  }
  class Hazard {
    +owner
    +secondsLeft
  }
  class Locomotion {
    <<interface>>
    +step(cmd, motion, dt) Velocities
    +snapshot()
  }
  class Controller {
    <<interface>>
    +decide(context) VehicleCommand
  }
  class Weapon {
    +canFire()
    +tryFire(aim)
  }
  class FireLimiter {
    <<interface>>
    +canFire()
    +onFired()
    +update(dt, triggerHeld)
    +describe()
  }
  class ArmorProfile {
    +multiplier(hitAngle)
  }
  Simulation --> World
  World o-- Entity
  Entity <|-- Vehicle
  Entity <|-- Projectile
  Entity <|-- Prop
  Entity <|-- Hazard
  Vehicle *-- Locomotion
  Vehicle *-- Turret
  Vehicle *-- "0..*" WeaponMount : weapon fitted to a hardpoint
  Vehicle *-- ArmorProfile
  Vehicle *-- Health
  Vehicle --> Controller
  WeaponMount *-- Weapon
  Weapon *-- "1..*" FireLimiter
  Locomotion <|.. TrackedLocomotion
  Locomotion <|.. WheeledLocomotion
  Locomotion <|.. LeggedLocomotion
  Controller <|.. PlayerController
  Controller <|.. AiController
  Controller <|.. ScoutController
  FireLimiter <|.. ReloadLimiter
  FireLimiter <|.. HeatLimiter
  FireLimiter <|.. AmmoLimiter
```

`LeggedLocomotion` and `AmmoLimiter` are future implementations, shown to demonstrate the extension points.

## 4. Extension points

| Interface | Slice implementations | Future | What it swaps |
|---|---|---|---|
| `Locomotion` | `TrackedLocomotion`, `WheeledLocomotion` (scout) | `LeggedLocomotion`, hover | Handling (speed, turn rate, strafing) and control mapping. All drive the same simple collision body |
| `Controller` | `PlayerController`, `AiController`, `ScoutController` | `RemoteController` (co-op) | Who drives a vehicle. Player and enemies share `Vehicle` |
| `FireLimiter` | `ReloadLimiter` (cannon), `HeatLimiter` (MG), `WindupLimiter` (enemy fire telegraph: the trigger must be held 0.5 s once the gun is otherwise ready; with `burstGap`, once per burst) | `AmmoLimiter`, burst, charge-up | How a weapon is gated. A weapon fires only if **all** its limiters allow |
| `PhysicsWorld` | `RapierPhysicsWorld` | test fakes | Collision/physics engine |
| `GameMode` | `WaveSurvivalMode`, `RoomClearMode` (Robokill-style, `?mode=rooms`, post-slice) | Expeditions | Spawning, progression and win/lose conditions. Vehicles, combat and AI are unchanged across modes |

**Content is data.** `VehicleDef`, `WeaponDef` and `ArmorDef` are typed TypeScript objects. Enemies carry the player's weapons through `tuneWeapon(base, tuning)` (P65): a pure function from one `WeaponDef` to another, so run upgrades can use it too. A chassis declares **hardpoints** (id, on turret or hull, position, size class, trigger) and a **loadout** (hardpoint → weapon); a weapon owns its **barrel** (length, radius, look, collides) and muzzles. Muzzle positions are derived (hardpoint + barrel length), and `createVehicle` rejects loadouts that don't fit (unknown hardpoint, a weapon bigger than it: small < medium < large, `fitsHardpoint`, P36, or one with more recoil than the vehicle takes, `withstandsRecoil`, P42). `VehicleFactory` assembles a `Vehicle` from a def. The insurgent tank is the player's classes plus a different def, faction and `AiController`.

## 5. One frame

1. **Input:** devices produce a `PlayerIntent` (throttle, turn, aim point, fire primary/secondary).
2. **Fixed-step simulation (60 Hz),** run 0..n times per frame to catch up:
   1. Each `Controller` produces a `VehicleCommand` from a `ControllerContext`: the tick, this tick's human commands, its own vehicle as a read-only `VehicleView`, and `world: SimQueries` (vehicles, `lineOfSight` by a thin swept cast, `firstVehicleHit` (what a shot along a line would strike first, M4-6), `findPath` with other tanks as extra cost, the nav grid). The types expose no way to change state, so rule 3 is enforced by the compiler (M4 plan D1).
   2. `Locomotion.step` turns each command into new velocities, traction-limited (engine, brakes, track grip; M2 plan D1); `PhysicsWorld` integrates them and resolves collisions `PhysicsBridge` keeps one body per vehicle and prop (diffing ids each tick, like `RenderBridge`), pushes velocities, Rapier steps, and each vehicle takes its resolved transform back (`syncFromPhysics`). Walls are static boxes added once.
   2b. Soldiers on foot (infantry plan): each is a `Vehicle` whose body is `passable`: only walls and cover stop it, vehicles and each other pass through, shots hit it. A moving vehicle of either side kills one it catches (`meet`, `Simulation.crush`); just before, he may dive aside (a shove, one roll per charge; from napalm landing beside him always, `leapFromFire`) and is then pinned: no moving or firing (`Infantry`); a blast just outside its radius pins too. Weapons with `throughInfantry` (cannons, gauss, railgun) fell soldiers and fly on at full strength (`castCircle`'s `skip` filter). Friendly fire hits them. AI tanks brake for their own (`ai/mindSoldiers`) and route around those in sight. Soldiers keep out of fire (`ai/fireSense`, `SimQueries.fires`). They path on their own grid (`SimQueries.footGrid`). One carrying fuel (`InfantryDef.fuel`) goes up when he falls: `burstFuelTanks`, just before removals. Soldiers never block sight, and mines and EMP ignore them.
   3. Turrets traverse toward aim (after physics, from the turret pivot; stabilized, so hull turning doesn't swing them; no aim point = hold heading). A gun on a hardpoint with `convergeFrom` (the walker's arms, P48, P50; a soldier's gun, held at his shoulder, P1) then turns in on its own so the line of its muzzles meets the aim point. Barrels are solid (M3-8b): each colliding barrel is a massless capsule on its vehicle's body, re-posed each tick to the turret's heading, so nosing in stops at the barrel; before the turret turns, the sim measures how deep each barrel would overlap anything (walls, props, hulls, and other tanks' barrels, checked segment to segment so two turrets turning in the same tick can't cross) at the new angle; a turn may never deepen the overlap, so the turret **stalls** as close as it can get, and a barrel already pushed in can only swing out. Each gun then sweeps a barrel-wide circle from its hardpoint origin to its muzzle: its **clearance** (0..1) is a safety net so shots never start inside or behind anything (M3-7). Shots stop at barrels and report `part: 'barrel'`; since M4-5 they deal damage at the armor's `barrel` multiplier (the front value, ×0.65). Each vehicle's `Reactor` (shared energy pool, walker spike) refills first; energy weapons draw on it through a `ReactorLimiter`. Then swarm launchers paint (walker spike: enemies in each held, loaded launcher's cone and sight build up paint time, `Painter` on the mount; on release the painted list goes to the volley), then each weapon's limiters advance and every held trigger whose limiters all allow fires: a `ShotFired` from the *clear* muzzle point (pivot + mount offset along the turret, cut short where blocked, so a barrel pressed against something hits it at once) and heading (turret + spread from the sim `Rng`).
   3c. A beam weapon (walker spike, the laser) fires no projectile: each tick it fires, a thin cast from the muzzle until it touches something; a tank there takes a tick of damage weakened by distance (`beamIntensity`), at the struck face; `ShotFired.reach` says how far it got.
   4. Projectiles (spawned from this tick's shots, at the muzzle) advance (a guided rocket first turns toward its shooter's aim point while the trigger that fired it is still held; a homing swarm rocket toward the tank its launcher painted, once its motor lights; walker spike): each sweeps a circle of its radius from where it was to where it will be (`PhysicsWorld.castCircle`, ignoring its shooter), so it can't tunnel and only hits real shapes. A hit stops it at the impact point (`ProjectileImpact`), parks it there for one more tick so the interpolated view reaches the surface, then removes it; hits go to `DamageResolver` (M3-4).
   5. A hull hit on a vehicle goes to `DamageResolver`: `ArmorProfile` picks the face (`struck`, the slice default: the face hit, from the cast normal; or `direction`: where the shot came from relative to the hull; both with ±45° front and rear arcs; `?armor=` overrides every def, M3 plan D5), and `damage = base × multiplier` comes off `Health`, emitting `Hit`. Barrel hits deal nothing. At 0 health the vehicle is removed at the end of the tick (`EntityDestroyed`); a vehicle already destroyed this tick takes no further hits. A hit on a destructible prop (a crate) from a `breaksCover` weapon (the cannon) removes it the same way (M3-5).
   6. `GameMode.update` (after removals, M5-1) spawns enemies and checks win/lose. The mode gets a `ModeContext` (tick, world, arena, events, `Rng`); unlike controllers it may add entities, since it is part of the rules. `WaveSurvivalMode`: each wave has one or more **lineups** (M7-2b; one is picked per run with the sim `Rng`), a lineup being timed **spawn groups** of `EnemyDef`s (vehicle + AI, `defs/enemies.ts`; one gate side by side, or spread), brought in by `GateSpawner`: each unit's gate is picked with the sim `Rng` (free gates at least `slots.playerDistance` from the player, P65; ones unused this wave first), glows for 1 s (`GateWarning`; `ArenaView` blinks the panel), and if its spots aren't clear when due (any tank within 3 u) it re-warns at another free gate or waits; a wave clears when every enemy it spawned is gone; phases banner → fighting → cleared → breather (the player is repaired by the wave's `repair` fraction as it starts, `BreatherStarted`); the player's tank missing ends the run (`RunEnded`).
   5a'. EMP (walker spike): a shot with `WeaponDef.emp` that goes off (lands, hits, or expires; inside `explode`) disables every tank of another side within its radius (`Disabled` on `Vehicle`, like `Burning`: refreshed, not stacked; ticked down after fire) and knocks out mines in it. A disabled tank's triggers count as released in `fireWeapons` and painting, and `aimTurret` holds the turret still. `EmpBurst`, `VehicleDisabled` events.
   5a''. Smoke (walker spike): a smoke launcher's shot (`WeaponDef.smoke`) pops a `Smoke` `Hazard` ahead of the turret instead of a projectile (`SmokePopped`); each tick it ages, thinning (its radius shrinking) over its last seconds, and is removed when clear. `WorldQueries.lineOfSight` is blind through any cloud (`throughSmoke` asks whether smoke is all that's in the way); shots, `firstVehicleHit` and `firstHitPoint` ignore it. So the AI, silhouettes and aim assist lose what's in or behind smoke with no code of their own. An AI also aims and fires on its way to a spot when it can see its target (`AiDef.engage.fireOnMove`, M7-2). An AI whose target only smoke hides goes `blind` (P69, `ai/SmokeWatch`: where the target last was, updated when it is hit): light tanks hide behind cover, heavies stand and fire there, scouts charge through (`AiDef.engage.smoke`, `ScoutAiDef.rush`).
   5a'''. Sentries (walker spike): a sentry deployer's shot (`WeaponDef.sentry`) adds a sentry `Vehicle` just behind the hull (`sentrySpot`) instead of a projectile (`SentryDeployed`); with no room there the deployer is held (`fireWeapons`' `mayFire`), nothing is spent and `DeployBlocked` is emitted once per press; the `SentryController` waits out its setup time (1 s) before aiming; it has `static` locomotion (an anchored, kinematic body: contacts can't move it), a `SentryController` and a `Lifetime`; after fire, vehicles with a lifetime age and one whose time is up is removed with `VehicleExpired` (no `Hit`). Enemies target it as any vehicle of the other side. An EMP disables sentries of either side (like mines); it spares only its own side's tanks.
   5a''''. Barricades (walker spike): a barricade deployer's shot (`WeaponDef.barricade`) stands a barricade `Prop` (kind `barricade`, with `health` and `owner`) ahead of the turret, square to its aim (`barricadeSpot`), instead of a projectile (`BarricadeDeployed`); no room there and the press is aborted like the sentry's. One each: a new one takes the old down (`BarricadeLowered`). Direct hits, beam ticks and blast splash (to its nearest point) take their damage off its health (`BarricadeHit`, no armor faces); at 0 it is removed. Placing or removing it marks the nav grid stale. It is crate height (`PROP_HEIGHT`), so lobs clear it.
   5a. Mines (walker spike): a mine layer's shot (`WeaponDef.deploy`) lays a mine `Hazard` at the muzzle point instead of a projectile (past `maxOnField`, the layer's oldest fizzles). Before fire and projectiles, `stepMines` ages each mine; one tripped by a blast, or armed with a tank of the other side within its trigger radius, goes off (`MineDetonated`) with its weapon's splash, sparing no one. Every blast (`blast`, shared with splash projectiles) and every burning napalm patch (`igniteMines`) trips mines within its radius; they go off the next tick, so chains ripple. `findPath` costs cells near enemy mines the vehicle can see (`MINE_AVOIDANCE`).
   5b. Fire (walker spike): before projectiles move, `burnPatches` hurts each tank on any napalm patch (`Hazard`; one patch's damage, never stacked, credited to whoever lit it, its own crew included), sets it burning and burns the patches down; then `burnVehicles` applies afterburn. A flame projector's droplet (a lobbed `Projectile`) that lands douses tanks near it and lights or refreshes a patch (`landFuel`). Patches have no physics body; `findPath` costs cells near them (`FIRE_AVOIDANCE`).
   6b. After removals, if props came or went (cover destroyed, a door shut or opened), the `NavGrid` is rebuilt from the walls and the props still standing (M4-2); `Simulation.navGrid` returns the new one.
   7. Events are emitted: `ShotTelegraphed` / `TelegraphCancelled` (a windup started or ended without a shot, M4-5), `ShotFired`, `Hit`, `EntityDestroyed`, `VehiclesCollided` (once per tank-vs-tank impact, with impulse), `WeaponStateChanged`, `BeamFired` (a hitscan shot's line, walker spike), `WaveStarted`, `GateWarning`, `WaveCleared`, `BreatherStarted`, `RunEnded`. `EventBus.emit` only queues them (typed by the `SimEvents` name → payload map).
3. **Render:** `RenderBridge` keeps one view per entity id, interpolates between the last two ticks, and applies state to Babylon nodes.
4. **React to events:** after the frame's ticks, `events.flush()` delivers the queue in emission order (M1 plan, D2), so subscribers never run mid-tick. VFX, camera shake, hit-stop, audio and HUD subscribe to simulation events. The simulation never calls "play explosion."

## 6. Render layer

- **`RenderBridge`:** maps entity id → view. Each frame it diffs the world's ids against its views (creating and disposing views) rather than listening to spawn/destroy events, so it can't fall out of step; then places each view at `lerp(previousTransform, transform, alpha)` (heading via `lerpAngle`). An entity type with no view throws.
- **`Renderer.warmUp`** (P59): before the game appears, draws one of each thing first seen in play (shots, casing, explosion, crate chunks) on the hidden canvas, so their shaders compile during loading. A new kind of material first drawn mid-run belongs here.
- **`ArenaView`:** static floor, walls and gate markers, built once from the sim's `Arena` (walls aren't entities). Pillars and crates are `Prop` entities with `PropView`s.
- **Dev panel** (`ui/DevPanel`, toggled with ` or the DEV tab bottom-right): every URL option, grouped, as toggles, dropdowns and a seed field; "Apply & reload" writes the non-default ones to the URL (`app/devQuery`) and reloads, "Reset all" clears them. Built from `DEBUG_PARAM_SPECS` in `debugParams.ts`, the one list of options; the parser accepts exactly those names and a test keeps the list and the parser in step, so **a new option goes in that list** and appears in the panel. Keys and clicks inside the panel never reach the game; ` never counts as "press any key".
- **Debug URL params** (`src/app/debugParams.ts`): `?fps=N` caps the render rate to mimic a slow machine; `?interp=off` draws raw ticks to show what interpolation hides; `?pad=` picks the gamepad scheme; `?grid=on` draws a 2 u floor grid; `?cam=slice|proto` picks the camera preset; `?armor=direction|struck` overrides every tank's armor face rule (default `struck`, M3-4); `?shake=off` / `?hitstop=off` turn off screen shake and hit-stop (M6-1b); `?shadows=off` turns off sun shadows (M6-7a); `?perf=off` hides the summary's "Performance" table (P23); `?assist=off` turns off controller aim assist (M5-8); `?bloom=off` turns off bloom (M6-5); `?res=1|1.5|2` caps the render pixel density (default 1.5, M7 quick wins: full Retina is 4× the pixels); `?arsenal=on` turns on the playground (ADR-0007: weapon picker, walker); `?mode=rooms` plays a generated floor of rooms ([plan](plans/rooms.md)): each session's floor comes from its seed (`generateFloor`), `Renderer.setArena` redraws the arena and camera bounds for it, doors are `Prop`s the mode adds and removes, and `ui/RoomMap` shows where you've been; `?mode=sandbox` swaps the wave run (the default since M5-1) for the debug scene and `?wave=N` starts the run at wave N; in the sandbox `?enemies=0..3` sets how many hunting insurgents the debug scene (`app/debugScene.ts`) spawns from the gates (default 1) and `?infantry=0..3` how many squads on foot (default 0, prototype) of the kind `?squad=rifles|rockets|guns|flamers`, `?dummies=on` adds still targets of every enemy kind (front, side and rear), `?dummies=soldiers` every kind of soldier in the open, beside a pillar and in front of a wall, for watching them die (each dummy back 2 s after it is destroyed, `DummyRange`), `?chassis=light|heavy|scout` puts you in an enemy's vehicle (`app/playerVehicle`, P31), `?chassis=soldier` on foot (Infantry 9: `defs/playerSoldier`, 1–4 refit his hands, V cycles three views, `InfantryView.seeThrough` in first person), `?respawn=off` stops your tank coming back 2 s after it's destroyed (`sim/debug/PlayerRespawn`, same weapons; on by default; walker spike; debug modes run together through `ModeGroup`), `?ai=on` draws each enemy's path, firing spot and state (`render/debug/AiDebugView`, `ui/AiStateLabels`), `?nav=on` tints blocked nav cells (`render/debug/NavGridView`), and `?hp=off` hides the `HealthOverlay` (on by default since M3 close): each hit's damage as a number floating up from the impact, and an enemy's health bar for ~2 s after each hit (`briefBarAlpha`, faded by color; P5), placed with `Renderer.screenPositionOf` / `groundToScreen` (M3-5).
- **Napalm (walker spike):** `HazardView` is an empty node; each frame `Renderer.drawNapalm` gathers every patch and every fuel droplet (at its height on the arc, `Projectile.airHeight`) and `Vfx.napalm` draws them in batches: `Scatter` (one particle system emitting at many queued spots: the stream, ground flames, smoke) and `FireGlows` (thin-instanced floor glows). Burning tanks use both too (P49, `vfx/tankFire`), plus an ember glow on the model (`BurnGlow`).
- **Views** (`TankView`, `ProjectileView` (prototype-style shell or tracer rod, tip at the front of the sim's collision circle, a motion streak one frame long, shared materials), `PropView`): own Babylon meshes; read-only access to entity state. `TankView` animates what the sim implies but doesn't model, from the vehicle's velocities after physics: treads scroll at their true surface speeds (left = forward + ω·d, right = forward − ω·d; equal and opposite when pivoting) and fade toward a plain track before the pattern could strobe; the hull pitches on a spring from the last tick's acceleration. `PrimitiveTankModel` builds the tracks and guns, and takes its hull and turret from a `TankBody` picked by `VehicleDef.look` (M7-2b2: `medium` for the player, after the Panzer IV, `light` after the Scorpion, `heavy` after the Abrams, `scout` after the Humvee, on a `WheelSet` instead of tracks: wheels roll and the front pair steers); where each gun's muzzle is drawn (height, pod lift, a lobbing gun's tilt) is `views/muzzlePose` (pure, P34–P35), which shots, flashes, casings and aim lines start from; `TankParts` makes the pieces and keeps the materials; each gun's shape is a builder in `guns/` picked by `barrel.model` (P32), placed back from the muzzle so it can't move it. It merges its parts per (moving node, material) after building (`Mesh.MergeMeshes`, then baked back into the node's space): 27 → 14 meshes per tank, with materials, recoil, turret and pitch unchanged (M7 performance). It draws through the `TankModel` interface (root, hull, turret, barrel, treads), so a glTF model can later replace `PrimitiveTankModel` without changing the view. `WalkerView` (playground) places a `WalkerModel` (after Halo's Mantis) and its procedural `LegRig`: `LegGait` plants and steps the feet, `bendLeg` is the 2-bone IK (both pure, tested). Both vehicles' guns are `FittedGun`s. The legs are cosmetic, with no simulation impact. `InfantryView` draws one soldier: `SoldierFigure` is one mesh on an fourteen-joint skeleton, its helmet and pack colored by kit, his gun where `defs/infantry` `HOLDS` says he holds it (the sim fires from the same place, P1; in first person the held gun is drawn higher and tips toward the aim, and the muzzle pose follows it); `soldierMotion` (how he is moving) → `bodyJoints` over `gait` (walk and run curves; the planted foot sets his height), all pure, tested. Killed, he falls by `deaths` (keyframed falls by cause, side and the room behind him) with each limb on a spring (`LooseBody`, T-188), and arms that would hold the body up off the floor turned down onto it (`layOut.limpArms`, T-190); burning, flames come off his body (`FallenSoldiers` keeps the dead for it). How he dies: `deathOf` (a `Hit` → cause and direction) → `deaths` (keyframed falls).
- **VFX (M6):** `Vfx` owns pooled Babylon `ParticleSystem`s built once from the data in `render/vfx/effects.ts` (effects as data, M6 plan D1–D2; a few systems per effect used round-robin, so bursts can overlap; particles in world space). Textures are drawn in code (`particleTextures.ts`). Impacts (M6-1a): `Renderer.impact(point, look, surface, normal)` fires the effects `impactEffects` picks: shells flash, then sparks off tanks, dust and grit off stone (walls, pillars), dust and splinters off crates; MG rounds a small version. The session knows each entity's surface from `EntitySpawned`, since a tank destroyed by a shot is gone when that shot's impact is delivered. Firing (M6-2a): `Renderer.shotFired` makes the gun's `TankView` recoil (`recoilOffset`: snap back, ease home; `RECOIL` per barrel look), bursts fire (and for the cannon smoke) forward from the muzzle, and flashes one of two pooled `MuzzleLights` (always enabled, zero brightness when idle, so Babylon never recompiles shaders). `ShellTrails`: one particle system for every cannon shell; each frame puffs are placed every 0.3 u along each shell's drawn path (`pointsAlong`), so fast shells leave no gaps, and they hold, swell and fade over ~1.2 s. Effects can hold their color for part of their life (`fadeFrom`), so smoke stays visible while it grows. `Renderer.render` calls `engine.beginFrame()`/`endFrame()` around `scene.render()`: Babylon's particle clock depends on it (M6-1c). Impact feel (M6-1b): `CameraShake` (trauma model: hits add trauma, it decays, the camera is nudged by `maxOffset × trauma²` along a smooth wobble; applied by `SliceCamera.follow` after clamping), fed by the session (your cannon small, you hit medium, a kill within 12 u medium; `SHAKE_TRAUMA`); hit flash (`TankModel.setFlash`, white-hot for 0.12 s on `Hit`); hit-stop (`app/HitStop`: the app doesn't tick for 60 ms after a kill *you* made; rendering carries on; presses made meanwhile are kept). `?shake=off`, `?hitstop=off`. Shadows (M6-7a): one 1024² PCF shadow map (2048² until the M7 quick wins) from the sun; meshes opt in with `castShadow` (`render/shadows.ts`: tank parts, pillars, crates, walls) and the map's caster list is a predicate over that registry, rebuilt each frame, so new and removed views need no wiring; floor and terrain receive. `?shadows=off`. Explosions (M6-3): a `Hit` that destroys a tank → `Renderer.explode` at the tank's last drawn position: fireball, blast sparks and debris bursts, a bright light (the muzzle-light pool at 5× for 0.35 s), a `SmokeColumns` column (one shared system; each column emits for 2 s via `emissionThisFrame`), and a `Scorches` burn mark (16 pooled floor discs, held then faded over 25 s). Casings (M6-2b): `Casings` pools brass cylinders (80 MG, 12 cannon) drawn as GPU thin instances, one mesh and draw call per kind (M7 performance), thrown from each gun's breech (the hardpoint's place on the turret, from the sim's `mountOrigin` + hardpoint offset; the cannon's case from the turret's back) on every `ShotFired`, yours and enemies' (the session schedules each by sim tick in a `TickQueue`: MG brass at once, out to the left, the coax's side; the cannon's case 0.4 s later, during the reload, from wherever the breech is then); `stepCasing` (pure) flies them under gravity and bounces them (MG twice, cannon three times) while their tumble slows, then they ease over 0.2 s into lying flat along the way they were pointing (`lyingYaw`, quaternion slerp: no snap), lie 3 s and fade over 1.5 s. Not collidable. Details (M6-4): a destroyed crate (`EntityDestroyed` for a crate the session saw spawn) → `Renderer.breakCrate`: wood dust, splinters and `CrateChunks` (80 boards, slats and chips on the casing flight math, drawn as thin instances of one box: one draw call; P3, P37). `TreadMarks`: dark prints laid every 0.45 u under each track (`trackPoints`; each track separately, so pivoting prints too), drawn as up to 1200 GPU thin instances of one mesh with per-print matrix and color alpha (never culled), held 3 s and faded over 4 s. Heat glow: every gun has its own barrel material and `TankModel.setGunHeat` adds `heatGlow(heat)` to it (on top of the hit flash; a continuous ramp from no glow through red and orange to white-hot, P2); `TankView` reads each weapon's heat limiter every frame. Bloom (M6-5, `render/bloom.ts`): Babylon's `DefaultRenderingPipeline` with only bloom (threshold 0.72, weight 0.35, kernel 48, half-resolution glow pass) and FXAA (rendering through the pipeline bypasses the canvas's own antialiasing; 4× MSAA until the M7 quick wins); image processing off. So only glowing things bloom: muzzle flashes, fire, sparks, tracers, hit and heat glows. `?bloom=off`. Silhouettes (M6-7b, `views/tank/TankSilhouette`): each tank also has a copy of its meshes with a reversed depth test (`GREATER`, no depth write), drawn so it appears only where the arena hides the tank. **Draw order is fixed by `RENDER_GROUP`** (`render/renderGroups.ts`): 0 arena (floor, walls, props, decals) → 1 silhouettes (tested against the arena's depth only, so a tank's own parts can't trigger its silhouette) → 2 tank models → 3 particles, projectiles, casings and crate chunks (so smoke and fire draw in front of tanks, and a casing flying over a tank isn't cover for its silhouette); groups 1–3 keep the depth buffer. Styles `flat` (see-through color; default, Brendan's pick) and `outline` (fresnel rim), `?silhouette=outline|flat|off`. Each frame `GameSession.silhouetted()` picks who shows: the player always, enemies only in the player's line of sight (GDD §7). Under a smoke screen (walker spike) the player's tank also gets a second copy drawn with the effects, after the smoke (`alphaIndex`), against its own depth (`GameSession.outlinedInSmoke`). Smoke screens are particles (`smokeScreen` scatter, placed by `SmokeScreens`); particles draw before see-through meshes in a group, so the outline lands on top. Still to come in M6: sound.
- **Chase view (V, `?view=top|chase|first`):** `LookCamera` poses the same Babylon camera from a `LookRig` behind the turret (or, by URL only, first person); `input/LookAim` (pure, tested) turns the mouse, trackpad or arrow keys into a look heading and lob range, which become an ordinary aim point: where a lob lands, or, with only straight-firing guns, the first thing under the crosshair (P1), so guns held to one side meet on it. `ui/HullCompass` and `ui/SteerDot` show the hull's facing and the steering cursor; `Renderer.edgePoint` places edge arrows for things behind you (T-182).
- **Camera (`SliceCamera`):** high angle between top-down and isometric, from a `CameraPreset` (`?cam=`). Eases after the followed tank's drawn position (frame-rate independent) and clamps its focus to frame the arena: sideways by the narrow bottom edge of the view (so the bottom corners can be reached), up and down by where the screen edges cross wall-top height (so whole walls fit). Measured by casting screen points onto those planes, again on every resize. `ArenaView` draws terrain beyond the walls for the wider top of the view.

## 6b. HUD

- **`Hud`** (`src/ui/Hud.ts`, M3-6): HTML panel bottom-left with the armor bar (pulses at ≤30%, GDD §7), the cannon's reload bar and the MG's heat bar (with its re-arm marker and an "Overheated" state). Updated once per frame from the player's `Vehicle`; never writes sim state.
- **`hudState(vehicle)`** turns the vehicle into plain numbers (armor fraction, one gauge per weapon: heat if the weapon has a `HeatLimiter`, otherwise reload progress), so the logic is unit-tested without a DOM (`tests/ui/`). New limiter kinds need a gauge here.
- **`TelegraphSigns`** (`src/ui/`, M4-5b): the enemy fire telegraph. On `ShotTelegraphed` an HTML hazard triangle appears over that gun's muzzle (placed by `Renderer.muzzleScreenPosition`: the sim's muzzle offset on the interpolated tank), fills yellow from the bottom over the windup and blinks for its last 30%; `ShotFired` or `TelegraphCancelled` removes it. Fixed size on screen, so it reads at any distance. The animation is the pure `telegraphSignFrame`, tested in `tests/ui/`.
- **Edge arrows** (M5-6b, `EdgeIndicators` + pure `edgeArrow`, tested): an orange-red chevron at the screen edge for each enemy outside the view, and a blinking yellow one for each gate in its spawn warning outside it; placed where the line from the screen center to the target crosses a 26 px inset border. Per session; colors change in script, not CSS animation (Safari stale paint).
- **Run line and banner** (M5-6a): the HUD's top line shows "Wave n / 5" and enemies left (alive + unspawned), or "Next wave in n" in the breather; hidden in the sandbox. `Banner` shows the big center text ("WAVE n / 5", "WAVE CLEARED", "VICTORY", "DESTROYED") while the mode's phase calls for it, so there are no UI timers. The pure `waveHudState(status)` decides both (tested in `tests/ui/`). On `BreatherStarted` the armor bar glows green and shows the amount gained (`Hud.flashRepair`).

## 6c. App flow (M5-4)

- **`GameFlow`** (pure, `tests/app/`): `title → playing ⇄ paused` (with the playground on, `title ⇄ loadout → playing`, P26), `playing → ending` on `RunEnded`, then `summary` after a real-time hold (1.5 s defeat, 2 s victory). `ticking` is true only while playing or ending: **pausing is the app not calling `tick()`**, so the sim never knows.
- **`GameSession`**: one run's `Simulation` (fresh seed, or `?seed=N`), its `WaveSurvivalMode` (or the sandbox scene), and the overlays that follow its entities. **Restart and "Title" dispose the session and build a new one**; `Renderer.resetWorld()` drops every view (a new sim numbers entities from 1 again) and snaps the camera. Renderer, input, HUD, banner and menus outlive sessions. While a new session is built (physics loads asynchronously) no frame is drawn.
- **Run stats** (M5-5): `RunStats` (pure, `tests/app/`) counts from sim events only: waves cleared, time (sim ticks at `RunEnded`, so pauses don't count), kills (player hits that destroyed), shots / hits / accuracy per weapon of the player's loadout (a hit = a player shot damaging an enemy tank, barrel included, once per shot per tank, so a blast across three tanks is three; a shot *landed* if it hit any; accuracy = landed / shots; crates and walls don't count) and the damage its shots did (P43; afterburn belongs to no weapon), kills by kind of vehicle and who destroyed the player (P47; `VehicleProfiles` makes their pictures by flattening the game's own models side-on, so a new vehicle needs no drawing), damage taken. Deployables (utility-only weapons) are counted apart (P4): used, and the damage and kills of what they placed (a sentry's hits are its owner's). The summary shows them as a table, with the seed, and under it a "Performance" table (P23, playtests): the run's lowest half-second fps and worst frame, from `RunPerformance` (pure, tested; play only, not the first second after starting or resuming).
- **Menus**: `MenuScreen` (HTML; mouse hover/click) for title, loadout (playground only, P26: rows whose weapon is stepped with left / right, then Start), pause (Resume / Restart / Title) and summary (stats table, Restart / Title, plus Loadout in the playground); keyboard and pad go through `MenuInput` (arrows/WS, Enter/Space, Esc; D-pad/stick, A, B, Start; edge-detected, `menuMapping.ts`, tested). P, Esc or Start pause and resume (P because browsers reserve Esc to leave fullscreen); the window losing focus pauses. `InputGate` holds back driving and firing after starting, resuming or restarting until every key and button is released, so the key that chose it doesn't reach the tank (aim passes).

## 7. Input

```
KeyboardMouseDevice ─┐                        ┌ intentToCommand(intent, player tank transform, last aim)
GamepadDevice ───────┼ InputManager.read(now) ┤   resolves stick aim and `direct` driving
  (?pad= scheme)     ┘  last-active wins      └▶ VehicleCommand ▶ tick(commands) ▶ PlayerController
```
- **Bindings are data** (`input/bindings.ts`): keys by `KeyboardEvent.code`, pad buttons and axes by standard-mapping index. Changing a binding is a one-line edit.
- `KeyboardMouseDevice`: WASD/arrows hull-relative driving, mouse aim (`Renderer.screenToGround`: camera ray ∩ floor), LMB/Space = primary, RMB/F = secondary, E = utility (walker spike: mines; pad X). Releases all keys on window blur.
- `GamepadDevice` (Xbox, standard mapping), scheme chosen with `?pad=`: `triggers` (default, GDD §3: RT/LT drive, left stick X turns, fire on bumpers), `tank` (left stick Y throttle, X turn), `direct` (left stick points where to go). Right stick aims through `StickAim` (M5-7, pure, tested): the aim only follows the stick pushed past half way (so its spring back to center never flicks the aim) and swings toward the stick's direction at up to 3 rad/s × push, holding otherwise (`STICK_AIM` in bindings). Radial deadzone 0.15. Browsers expose a pad only after a button press.
- **Crosshair** (`ui/Crosshair`, M5-7; weapon gauges P7; customizable P8; two circles P9): the reticle inside an inner circle (`ui/reticleGeometry`, pure, tested: the outer shape's and center mark's parts, each inside its bound; `centerPlace`: the center mark is the barrel marker, at the barrel point until it is within the inner circle plus `marks.snap`, P10), with the gauges of the secondary and primary triggers' weapons as arcs (or rounds) on a layer outside it, left and right, and the utility's charges as small circles at the bottom (`crosshairGauges`, pure: `hudState`'s gauges → side, fill, pips and armed rounds; `ringGeometry`, pure, driven by a `CrosshairStyle`: arcs, ticks and rounds as dashes (`dashSpans`, P13: `gap` round the ticks and between the utility's dashes, `roundGap` between a side's, P14–P15, by construction, tested), the swarm one dash per salvo; indicators drawn at `gauges.opacity`). Hit feedback (P13, `ui/hitMarker`, pure, tested): `GameSession` asks `RunStats.hitSource` whose each `Hit` was and calls `onPlayerHit` for your weapons' hits: a hitmarker at the center, red for a kill; deployables' hits show nothing (P14). Every size and mark is data (`ui/crosshairStyle`: `DEFAULT_CROSSHAIR`, `RETICLE_PRESETS`, `NUMBER_SPECS`; `clampStyle` keeps the rules: gauge spans within `SPAN_LIMITS`, the center mark `separation` clear of the shape, the outer circle `LAYER_GAP` outside the inner; `parseStyle` reads P8 saves too); `ui/CrosshairEditor` (a fold-out section of the weapon picker, `?arsenal=on`, its open state saved) edits it live, and `main.ts` saves it in localStorage (`hardpoint.crosshair`; your own default, "Set as default", in `hardpoint.crosshairDefault`; T-161). While playing, a reticle at the aim point, its center mark out where the barrel points at the same distance (interpolated turret heading) until the turret catches up, so you see it turning; the system cursor is hidden over the game. Mouse: the reticle is under the cursor. Controller (P6, replacing M5-8's first-hit reticle): the reticle sits on the aim-assist target when one is locked (`assistTarget`), otherwise at the pad range along the stick, stopped inside the walls (`app/padAim.ts` `rangedAimPoint`); off-screen it stops at the screen edge along the line (`clipToView`). `PadRange` (D-pad up/down, 4–18 u, `PAD_RANGE`) sets the stick aim's `distance`, so lobs land there; a locked enemy makes the aim a point on it. `ui/AimLine` (pad and mouse, under the crosshair; P6b; with the mouse, to the cursor, tagged LMB / RMB / E): `aimLinePlan` picks one straight line for the direct-fire guns and one arc per lobbed weapon, tagged with their trigger buttons when there are two or more; dotted to the first thing a shot would hit (`SimQueries.firstHitPoint`) and no further (P12; was gray on to the reticle), a lob arc to where it comes down, every path cut where it enters the reticle's inner circle (`clipToCircle`, P11). Arcs come from `Simulation.lobPreview` (the shell's own landing rules, no scatter, no `Rng` draw). Lobbed weapons also lock onto enemies behind cover (T-158).
- **Aim assist** (M5-8, controller only, `aimAssistTurn`, pure, tested): a visible enemy (line of sight) within 8° of the stick aim and 22 u pulls the held aim toward it at up to 1 rad/s (`StickAim.nudge`), which keeps you on a moving target; the stick turns at 3 rad/s, so you can always pull away. `AIM_ASSIST` in bindings; `?assist=off`.
- Devices output the same `PlayerIntent`; the pure mapping functions (`keyboardIntent`, `gamepadIntent`, `intentToCommand`) are unit-tested in `tests/input/`. The intent is sampled once per frame; every tick in that frame uses the same command.
- `PlayerController` returns its player's command from `tick(commands)`, or idle if there is none, so local input, replays and (later) network input are indistinguishable to the sim.

## 8. Determinism and testing

- No `Math.random()` or `Date.now()` in `src/sim/` (lint). Use `Rng` and tick counts.
- **Soak runs** (M7-4a, `tests/soak/`, `npm run soak`): whole runs of the slice with an AI pilot producing the player's commands (`hunter` fights like an insurgent; `wild` rams about at random; `patient` runs mostly hold fire, so enemies live and crowd), checked every tick: hull overlap, staying in the arena, finite numbers, no enemy stuck, every impact on the surface it hit, no soldier walking more than 10 u in sight and range of you before he shoots or reaches cover (`ran-past`, P2a), every run ending. `arsenal.test.ts` (M7-4b, `npm run soak:arsenal`) plays every weapon on every vehicle that can carry it the same way and checks each one fires; `rooms.test.ts` plays generated floors (`ROOM_SEEDS=`).
- Vitest covers the simulation directly. Examples:
  - A cannon hit 10° off the front deals front-armor damage.
  - `HeatLimiter` blocks fire at max heat and re-arms at the threshold.
  - A weapon with two limiters fires only when both allow it.
  - The AI finds a path around a crate.
  - The same seed and command stream produce the same final state.
- CI: lint (including import boundaries), typecheck, tests, build.

## 9. Coordinates and angles

The simulation is planar: positions are `Vec2` (x, z) on the ground plane, in units; rotation is a single **heading** in radians.

```
            +z  (up-screen, heading 0)
             ▲
             │
   -x ───────┼──────▶ +x  (heading +π/2)
             │
             ▼
            -z  (heading ±π)
```

- **Heading 0 faces +z.** Positive headings turn toward +x: clockwise seen from above (M1 plan, D3).
- **Forward = `(sin h, cos h)`** (`Vec2.fromHeading`); `Vec2.heading()` is the inverse (`atan2(x, z)`).
- This matches Babylon's `rotation.y`, so `render/coords.ts` passes the heading through unchanged and only maps `(x, z)` → `(x, 0, z)`. Rapier's rotation turns +x toward +y (sim +z), the opposite sense; that conversion lives only in `RapierPhysicsWorld` (M2-3).
- Angle helpers (`src/sim/core/angles.ts`): `wrapAngle` → [-π, π); `angleDelta(from, to)` is the signed shortest turn (positive = clockwise); `lerpAngle` blends along the shortest arc. Defs may write `degToRad(45)`, since the GDD states angles in degrees.
