# Weapons, upgrades and weapon HUD — design draft

_Draft, 2026-12-09. Post-slice (vision pillar 4; GDD §10 keeps upgrades out of the slice). Written from a design talk with Brendan; decisions marked **Decided**, the rest are proposals to settle before building. Prototyping happens on `spike/walker` (missile pod, heavy MG, the debug weapon picker)._

Serves pillar 3 (**few weapons, each distinct**) and pillar 4 (**your machine, your build**), and has to keep pillar 1 (**position is power**) intact.

## 1. Families and variants

**Decided:** weapons come in **families** and **variants**.

- A **family** is a behavior: how the weapon fires, travels and deals damage. A new family usually needs new sim code (a limiter, a projectile option, a status effect).
- A **variant** is a family's numbers: a new def in `src/sim/defs/weapons.ts`, no new code (CLAUDE.md rule 8).

**Variant rule (proposed):** a variant has to change *how you play*, not just the numbers. Light MG vs heavy MG passes (heat, stopping power, how long you can hold the trigger). A missile pod that is 10% faster fails. The vision rules out "large weapon catalogs", so families come first and variants arrive slowly.

**Each family has its own relationship to cover and position.** This is what keeps them distinct:

| Family | Behavior | Cover and position | Gated by |
|---|---|---|---|
| Cannons | Single shells, direct fire | Breaks crates; rewards side and rear shots | Reload (magazine for the autocannon) |
| Machine guns | Bullet stream | Stopped by cover; finishes damaged targets | Heat (spin-up for the chain gun) |
| Rockets and missiles | Self-propelled, splash | Hits groups; cover blocks splash | Magazine and charge, or lock-on |
| Launchers | Lobbed arc | Goes **over** cover; the landing spot is telegraphed | Reload; mortar has a minimum range |
| Penetrators | Kinetic slug that pierces | Goes **through** crates and lines of enemies | Charge (railgun) or magazine (gauss) |
| Flamers | Short cone, sets targets burning | Forces you to close in and flank | Fuel or heat |
| Energy | Draws on the chassis reactor | Beam rewards tracking; plasma ignores armor faces | Shared reactor pool (§3) |
| Deployables | Placed, not fired | Controls chokepoints and gates | Ammo (utility slot) |

## 2. Variants (Brendan's list)

| Family | Variants | Notes |
|---|---|---|
| Cannons | **Heavy high-velocity cannon** (the tank's), **light cannon** (less damage, faster reload), **autocannon** | Autocannon: **cannon family**, the light end. Its identity is explosive shells in short magazine bursts, not a heat-gated stream. Small splash; chips crates |
| Machine guns | **Light MG** (the coax), **heavy MG** (.50 cal style; the walker's), **chain gun** (Apache style) | Chain gun: spin-up limiter. The rate ramps up while held, then it's the highest rate in the game |
| Rockets and missiles | **Dumb rocket cluster** (today's pod: magazine, proportional charge), **heavy rocket** (slow, big blast, single), **lock-on missiles** | Lock-on: hold the reticle on a target briefly (lock ring on the HUD), then missiles steer. AI can use it too, which gives the player something to dodge |
| Launchers | **Mortar** (long range, minimum range, landing marker), **grenade launcher or cannon** (short range, bounces, fuse) | |
| Penetrators | **Railgun** (charge, instant line, pierces everything, visible aim line while charging), **gauss gun** (no charge, fast slug, magazine, pierces one) | |
| Flamers | Short and wide, long and narrow | Varying range (Brendan) |
| Energy | **Laser beam** (instant; damage climbs the longer you stay on one target), **plasma** (slow glowing bolts that ignore armor faces) | Needs the reactor discussion (§3) |
| Deployables | **Mines**; later smoke, a drone or turret | |

## 3. Energy weapons and the reactor pool

**Decided; first-version details in §10 Energy.** Energy weapons don't use ammo or heat of their own. They all draw on one **reactor pool** on the chassis, which refills over time. Fitting two energy weapons is then a real build choice, because they compete for the same power.

Answered for the first version (§10 Energy): weapons lock at zero until 30%; size is a chassis stat raised by upgrades; one shared HUD bar. Still open: whether anything else (shields, a boost, the stomp) draws power.

## 4. Slots and hardpoints

- **Today:** hardpoints have a size (small or large), sit on the turret or the hull, and are fired by a trigger (primary or secondary). `createVehicle` rejects weapons that don't fit.
- **Decided:** a third trigger, **utility** (E / pad X): mines, smoke, later a sentry; the walker's stomp could go here.
- **Built (P36, P42):** small, **medium** and large. A weapon fits a hardpoint of its size **or bigger** (`fitsHardpoint`), so a big mount can always carry a small gun. Each weapon also has a **recoil** level, and each vehicle a limit (`maxRecoil`, `withstandsRecoil`), which kept cannons off a scout while its mount was medium. Since P56 sizes alone do that, so no vehicle needs the limit at present. Brendan: revisit if he doesn't like the recoil limit.

| Size | Low recoil | Medium recoil | High recoil |
|---|---|---|---|
| Small | Machine gun, heavy MG (since 1.14.0), light missile pod, grenade launcher, every deployable | | |
| Medium | Chain gun, missile pod, flamethrower | Light cannon, autocannon, gauss gun | |
| Large | Heavy rocket, swarm launcher, laser, plasma caster, flame projector | | Heavy cannon, mortar, railgun |

| Vehicle | Hardpoints | Recoil limit |
|---|---|---|
| Player's medium tank | Main **large**, coax **small** (the secondary is a sidekick, Brendan), rear **small** (utility) | High |
| Light tank | Main **medium** | Medium |
| Heavy tank | Main **large**, roof **small** | High |
| Scout | Roof **small** (P56) | Low |
| Walker | Both arms **medium** | Medium |

- **Later:** which weapons are allowed as primary or secondary (Brendan: "eventually it will be constrained"). The picker and loadout screen keep to sizes and triggers; the sim's debug `refit` doesn't check.

## 5. Upgrades

**Decided:** start with **(a) in-run picks**. In each breather between waves, the player chooses **1 of 3 cards**. A garage with credits between runs may come later, on top.

Card kinds:
- **Tier up:** Mk I → II → III. Data changes to the def (damage, reload, heat, spread).
- **Mod:** changes behavior; 1–2 per weapon. This is where variety comes from. Examples:
  - Cannon: explosive shell (splash) or armor-piercing (pierces a crate).
  - MG: incendiary rounds (burning) or a longer barrel (tighter spread, slower heat).
  - Missiles: tighter volley or proximity fuses.
- **Swap:** replace a weapon with another that fits the hardpoint ("replace your MG with a chain gun"). Swaps give runs the Robokill loot feeling.
- **Chassis:** armor plates per face (more front armor, less speed: ties into pillar 1), engine, turret drive. Uses the mass/power budget in the backlog.

## 6. Architecture

- **Builds stay data.** The backlog's pure `resolveBuild(build, parts) → VehicleDef` applies tiers, mods and swaps to defs, so `Vehicle`, the factory and the sim don't change. Tiers and mods are **serializable modifiers** (for save data and co-op), not code.
- **New behavior is contained.** The missile pod already showed the pattern: `ChargeLimiter`, `projectile.launchSpeed` / `ignition` / `acceleration`, `WeaponDef.splash`. Each new family should be one more piece like these:

| Mechanic | Where it lives | Families |
|---|---|---|
| Spin-up | New `FireLimiter` | Chain gun |
| Magazine and burst | New `FireLimiter` (or a generalized `ChargeLimiter`) | Autocannon, gauss |
| Homing and lock-on | Projectile steering, plus a lock step on the weapon | Lock-on missiles |
| Lobbed arc | Projectile option: no collision in flight, lands at the aim point; render draws the arc | Mortar, grenades |
| Pierce | Projectile option: carries on through N hits | Railgun, gauss, AP mod |
| Instant line (hitscan) | A weapon that resolves its shot in the same tick, no projectile | Railgun, laser |
| Continuous beam | Hitscan every tick while held | Laser |
| Burning | Status effect on `Health` (damage over time), shown on the target | Flamer, incendiary |
| Reactor | Chassis resource shared by energy weapons | Energy |
| Deployables | A placed entity (a `Prop`-like mine) | Mines |

- **The sim is flat.** "Over cover" has to be modeled. A lobbed shell ignores collisions in flight and lands at its target point; the height only exists in the render layer. That keeps it deterministic, and the landing marker keeps it readable (pillar 2).

## 7. HUD

- **Indicators at the crosshair:** reload ring (primary), heat arc (MG), charge or lock ring (missiles). Your eyes stay on the aim instead of the bottom-left corner.
- **Hit markers colored by armor face** (front dull, side normal, rear bright). This teaches pillar 1 without text.
- **Damage direction on your own hull:** a small top-down hull icon that flashes the face you were hit on, plus an arrow toward the shooter.
- **Weapon panel per slot:** icon, button glyph (keyboard or pad), and state (pips, heat, reload, charge). Mods show as small chips.
- **Breather cards:** the 1-of-3 pick (§5).

## 8. Build order (proposed)

1. Breather upgrade cards with tiers and swaps, using only existing behavior (cannon, light cannon, autocannon, light and heavy MG, rocket pod), to prove the loop.
2. Launchers (mortar): the biggest new tactical effect on cover.
3. Penetrators (railgun, gauss).
4. Lock-on missiles.
5. Flamers and burning.
6. Energy weapons and the reactor.
7. Deployables and the utility slot.

Crosshair indicators and face-colored hit markers can come earlier: they help the slice too.

## 9. Open questions

- Reactor: other draws (§3).
- Finite ammo and fuel: every weapon reloads or recovers forever today. A fuel limiter for flamers (and ammo for others) may come later.
- Which weapons are primary-only and which secondary-only.
- How enemies use the new weapons (which insurgent variants get which families).
- How strong in-run picks are, and whether a run's picks carry over to anything.
- Where card choices come from: fully random, or weighted by what you already have?

## 10. Family designs

Worked through one family at a time with Brendan. Numbers are starting values for playtests. "Base" is the variant a run starts with; the others come as upgrade cards or swaps.

### Cannons (2026-12-09)

**Decided:** the **light cannon is the base**. On `spike/walker` the tank already starts with it (the slice's 50-damage cannon is removed; the GDD still describes the slice's).

Shared: single shells, direct fire, reload-gated, damage by armor face, recoil, smoke trail.

| | Light cannon (base) | Heavy cannon | Autocannon |
|---|---|---|---|
| Identity | Forgiving all-rounder: a miss costs little | Every shot matters; best at punishing an exposed side or rear | Commit to a burst, then you're exposed while reloading |
| Damage | 25 | ~55 | 12 per round + small splash (~4 within 0.6 u) |
| Rate | Reload ~0.9 s | Reload 2.5 s (P29; was 1.8, then 3) | **Full auto while held** (decided), 6 rounds/s, magazine of 6, ~2 s reload |
| Damage per second | ~28 | ~22 | ~72 per magazine, ~25 averaged |
| Shell speed | ~80 u/s | ~110 u/s (high velocity) | ~85 u/s, 2° spread |
| Insurgent (60 HP), side / front | 3 / 4 hits | 2 / 2 | ~5 / ~8 rounds |
| Cover (with crate health) | Breaks a crate in 2 hits | 1 hit | Chips: about 6 rounds |
| Extras | | **Knockback** on the target and a **bigger recoil kick** on your own tank (decided: probably both) | |
| HUD | Reload bar or ring | Reload bar or ring | Pips (the missile pod's) |

Decided:
- **Crate health:** yes, eventually. Replaces the yes/no `breaksCover` with damage to cover per hit, so cover is worn down rather than switched off. It's a game-wide change: every weapon gets a cover damage value.
- **Autocannon reload:** only when the magazine is empty, for now. *Future:* also top up on its own after ~1.5 s of not firing.

To build:
- ~~Light and heavy cannon defs.~~ Done on `spike/walker`; the tank now fires the light cannon and the old cannon is gone.
- ~~A per-weapon look scale~~ Done: `WeaponDef.visualScale` (shell, trail, flash, light, recoil, casing, impact, shake).
- ~~`MagazineLimiter`~~ Done (rounds, interval, reload on empty); the autocannon is in the picker. Gauss will use it too.
- ~~Knockback and a bigger recoil kick~~ Done: `WeaponDef.knockback` (a fading push, T-132) and a hull kick on firing (render).
- Crate health, when we do it.

Mods that fit (upgrade cards):
- **HE shell:** adds splash.
- **AP shell:** passes through one crate.
- **Autoloader:** faster reload, lower damage.
- **Tiers:** Mk II/III raise damage and reload speed.

### Machine guns (2026-12-09)

**Decided:** the **light MG is the base** (today's coax).

Shared: a stream of bullets, heat-gated, tracers, damage by armor face. Stopped by cover; never breaks it outright.

| | Light MG (base) | Heavy MG (.50 cal) | Chain gun (Apache) |
|---|---|---|---|
| Identity | Chip damage and finishing off damaged targets; always available | Slower, punchier, wears down cover | Spin up, then a wall of fire; plant and hose |
| Damage per round | 2 (M7-2; was 3) | 4 (P27; was 6) | 2 (P27; was 3) |
| Rate | 12/s | **8/s** (decided) | Spins up from 6 to 20/s over ~1 s of holding |
| Damage per second | 24 | 30 | Up to 40 at full spin |
| Rounds to overheat | 30 | 36 | ~70 (about 3–4 s at full spin) |
| Spread | 1° | 1.5° | 1.5° at low spin, widening to 3° at full spin |
| Cover (with crate health) | Barely scratches it | Chips crates (~20 rounds) | Scratches it |
| Hardpoint size | Small | **Medium** (decided) | **Medium** (decided) |
| Extras | | Bigger tracer, slower thump, bigger casings, slight shake on firing | Spin falls off over ~0.8 s (P53) after release, so a quick re-press fires almost at once; from rest it takes 0.25 s to reach 30%, where firing starts (P54). **Slows the turret while spun up** (decided) |
| HUD | Heat bar | Heat bar | Heat bar + spin indicator |

To build:
- ~~Heavy MG def~~ Done on `spike/walker`: 6 damage (4 since P27), 36 rounds, 7.5/s (8/s isn't a whole number of ticks), visual scale 1.4 with a slight firing shake. Chipping waits for crate health.
- Chain gun (in the picker on `spike/walker`: `SpinLimiter`, spread and turret-slow hooks built; spinning barrels drawn since P32):
  - **`SpinLimiter`:** spin rises while held and falls after release; a round leaves each time a barrel comes to the top, so barrel speed, fire rate and the HUD's spin are one number (P51).
  - **Spread from the limiter:** the weapon asks its limiters for the current spread (the same hook as tap vs volley spread).
  - **Turret slow:** the weapon reports a traverse factor while spun up, and the turret's traverse rate is multiplied by the lowest factor among the vehicle's weapons.
  - Render: a barrel cluster spinning at the sim's spin rate.

Mods that fit (upgrade cards):
- **Incendiary rounds:** targets burn (needs flamers' burning status).
- **Long barrel:** tighter spread, slower heat.
- **Belt feed:** more rounds before overheating.
- **AP rounds:** the heavy MG chips cover faster.

### Rockets and missiles (2026-12-09)

**Decided:** the **rocket pod is the base** (built on `spike/walker`).

Shared: self-propelled (pop, coast, kick), splash, smoke trails. Cover blocks splash; direct hits damage cover. **Counterplay (decided):** homing missiles have a capped turn rate, so sharp moves can shake them and cover catches them. How well this works depends on missile vs vehicle speed; tune in play.

| | Rocket pod (base) | Heavy rocket, guided | Swarm launcher |
|---|---|---|---|
| Identity | Volleys that blanket an area | One slow, devastating shot you steer in yourself | Paint a group, release, micro-rockets home in: pressure on many |
| Trigger | Tap = 1; hold = proportional volley | **Steers toward the crosshair while held** (decided: trial); release, it flies straight | Hold and sweep to paint; release fires |
| Rounds | 6, each reloading 4 s | 1, reload ~3.5 s | 18 micro-rockets, whole rack reloads in ~6 s |
| Damage | 10 direct + 8 splash (1.5 u) | ~40 direct + ~25 splash (3 u), knockback | 4 each + 1.5 splash (0.5 u); 72 if all hit one target |
| Flight | 5 → 38 u/s | 3 → 25 u/s, turns up to ~2 rad/s while guided; big trail, enemies see it coming | 4 → 30 u/s, homing at up to 4 rad/s, 1.6 s flight |
| Cover | Splash blocked by cover | Big blast damages crates in the radius (with crate health) | Rockets fly into cover if the target ducks |
| HUD | Pips | Single pip / reload | Paint markers on targets; rack pips |

**Swarm launcher (Brendan's idea; numbers by Claude):**
- An enemy is **painted** after ~0.25 s inside a ~6° cone around the aim line, with line of sight. Up to **6** painted.
- **Release** ripples the 18 rockets over ~0.55 s, split evenly between painted targets (18 on one, 3 each on six).
- With nothing painted, they fire unguided toward the aim point in a spread.

**Decided:**
- **Single-target lock-on as a swarm mod**, not a fourth variant ("Hunter warheads": 4 bigger missiles, one target, faster lock).
- **Area painting with rockets arcing over cover** stays out of the missile family (going over cover is the launchers' job). Parked as a possible launcher mod, "barrage".

Fallback: if guiding the heavy rocket doesn't play well, it becomes a dumb heavy rocket (a def change).

To build:
- ~~**Painting / targeting step in the sim**~~ Done on `spike/walker` (2026-12-10): `WeaponDef.paint { range 30, angle 12°, paintSeconds 0.25, maxTargets 6 }`; `Painter` on the mount; `Simulation.paintTargets` tests enemies' hulls against the cone along the turret's aim (`hullInCone`) with line of sight from the turret pivot, while the trigger is held and the rack is loaded. Painted stays painted until release.
- ~~**Homing projectiles**~~ Done: `projectile.homing { turnRate }`; each rocket gets the next painted target in turn at launch and, once its motor lights, turns toward that tank's position (pure pursuit, T-141). Target gone: straight on.
- ~~**Swarm rack**~~ Done: `VolleyLimiter` (hold as long as you like; **each round reloads on its own in 6 s, in fixed pips, like the pod's** (Brendan, 2026-12-10; first built reloading in one go)). **Release rule (Brendan, 2026-12-10, second pass):** nothing painted, a release fires **one unguided salvo of 6** (a third of the rack); with targets painted it fires **every loaded rocket, shared between the targets rocket by rocket** as it fires (1 target: 18; 2: 9 each; 3: 6 each; at most 3). Either way in bursts of 6 a tick apart, 0.2 s between bursts. (First pass: one group of 6 per target, so the targets were hit one after another.) The HUD lights the pips the release will fire. The swarm launcher is in the picker: 18 × (5 + 2 splash over 0.5 u; was 4 + 1.5), fanned 10° (20°, then 14°: a tapped salvo spread too wide, Brendan). **Launch (Brendan: curve in, not a straight line):** out of the tube at 3 u/s, motor lights at 0.2 s, 60 u/s² up to 30 u/s; homing turn rate builds from 0 to 5 rad/s over 0.4 s after lighting (`homing.rampSeconds`), so rockets fly out along the fan and arc onto their targets.
- ~~**Guided projectiles**~~ Done on `spike/walker` (2026-12-10): `projectile.guidance { turnRate }`; each tick, while the trigger that fired it is held, the rocket turns toward the shooter's aim point at up to `turnRate`. **Let go once and it flies straight for good** (Brendan: no re-grab); also straight once the shooter is gone. The heavy rocket is in the picker: 48 direct + 30 splash (3 u), 3 → 25 u/s after a 0.25 s coast, 2 rad/s, one per pull (`semi`), 5 s reload, knockback 80 (Brendan: slower reload, a little more damage than the first 40 / 25 and 3.5 s).
- **Knockback** (shared with the heavy cannon).
- Bigger blast effect for the heavy rocket.
- **HUD:** ~~paint markers~~ first version done (`ui/PaintMarkers`: red corner brackets over painted tanks while held; the indicators pass may restyle it); ~~rack pips~~ done (the pod's pips).
- **Later:** a "missile lock" warning when enemies get lock-on weapons.

Mods that fit (upgrade cards):
- **More tubes:** a bigger magazine.
- **Thermobaric:** bigger splash, less direct damage.
- **Quick reload.**
- **Tandem warhead:** heavy rocket, more damage to the struck face.
- **Hunter warheads:** the swarm's single-target mode (above).

### Launchers (2026-12-09)

**Decided:** the **grenade launcher is the base**.

Shared: shells are lobbed, so they fly **over cover** and land at the point you aim at, then explode with splash. The landing spot is marked on the ground: the telegraph (pillar 2), for your shots and enemies'. This is the family that answers an enemy hiding behind a crate.

| | Grenade launcher (base) | Mortar |
|---|---|---|
| Identity | Lob grenades over nearby cover; bank them, or hold them and detonate on your timing | Long-range artillery: plant, then shell what's behind cover |
| Range | 4–14 u | 8–35 u (a real dead zone up close) |
| Flight | ~0.6 s, low arc (~2 u high) | 1.5–2.2 s, high arc (~8 u high), a shadow under the shell |
| Rate | Semi-auto, 2/s, 6 rounds, reload ~2.5 s | **Single shell** (decided), reload 5 s (was 3; Brendan, 2026-12-15) |
| Damage | ~18 splash, 1.8 u | **42 splash** (raised; decided), 2.5 u, damages crates (with crate health) |
| Accuracy | Lands at the aim point, then bounces | Scatter grows with range (up to ±1.5 u at max) |
| Restriction | | **Only fires when stopped** (decided): below ~0.3 u/s for ~0.5 s ("planted") |
| HUD | Pips; landing ring at the aim point | Landing ring and range readout; red "out of range" inside 8 u; "planted" indicator |

**Grenade fuse (decided; Brendan's idea, after Halo):** the grenade leaves the tube on **press**.
- **Tap** (released within 0.25 s): it bounces and rolls, then explodes on a **1 s fuse**.
- **Hold:** it bounces and rolls, and explodes **when you let go**, or after a **3 s** maximum fuse, whichever comes first. One remote grenade at a time.
- **Either mode:** a grenade that touches a tank explodes at once.

**How the arc works in a flat sim:** when fired, the shell takes a target point: the aim point, clamped to the weapon's range and scattered for the mortar. It then flies straight along the ground plane, timed to arrive after its flight time, without colliding in flight. On arrival it explodes (the mortar) or starts rolling (a grenade). Splash reuses the missile code; cover blocks it the same way, except for the prop the shell lands on. Height only exists in the render layer: a parabola from flight progress, plus a shadow blob on the floor.

To build:
- ~~**Shots carry a target point**~~ Done: the landing point is worked out at firing (`ArcLaunch`).
- ~~**Arc projectile option**~~ Done: `projectile.arc { minRange, maxRange, flightTime, apex }`.
- ~~**Grenade rolling phase**~~ Done.
- ~~**Detonate on release**~~ Done: the grenade reads its trigger each tick; `SemiLimiter` makes it one per pull.
- ~~**Stationary firing**~~ Done: `WeaponDef.stationary { maxSpeed, settleTime }`, tracked per mount (`WeaponMount.planted`); the HUD reads "Can't fire: moving".
- ~~**Mortar range, flight and scatter**~~ Done: `arc.flightTimeAtMax`, `arc.scatterAtMax` (sim `Rng`).
- **Landing ring** at the target point; for enemy mortars it's the warning. *Parked (Brendan, 2026-12-10):* goes with the later indicators and crosshair pass, not weapon dev.
- **Render:** arcing shells, ground shadow, mortar launch thump and smoke. On the walker, the feet plant when the mortar is planted.

Mods that fit (upgrade cards):
- **Barrage:** the mortar paints an area and drops 4 shells across it (from the missile discussion).
- **Cluster shell:** splits into bomblets.
- **Smoke round:** blocks line of sight; needs smoke.
- **Sticky grenades.**
- **Airburst:** explodes above, ignoring cover for splash.

### Penetrators (2026-12-09)

**Decided:** the **gauss gun is the base**.

Shared: kinetic slugs that **pierce**, damaging each thing they pass through. **Crates and tanks are pierced; pillars and walls stop them** (decided), so hard cover still works. Each hit is judged by armor face, and damage drops with each thing pierced.

| | Gauss gun (base) | Railgun |
|---|---|---|
| Identity | Fast, precise slugs that punch through one thing | Charge, then an instant line through everything in it |
| Delivery | Very fast projectile (~160 u/s) | **Hitscan**: resolved in the tick it fires |
| Trigger | Semi-auto | Hold to charge ~1.2 s; **fires by itself once charged** (changed 2026-12-10). **Released early: nothing fires** (decided); the charge is lost |
| Rate | Magazine of 4, 0.35 s between, reload ~2.5 s | One shot, then 3.5 s to recharge (was 2; Brendan, 2026-12-15) |
| Damage | 22; pierces **1** crate or tank, continuing at 60% | 70; through every crate and tank in the line (100% → 70% → 50%…) |
| Extras | Small knockback | Turret turns slower while charging; bright beam that lingers ~0.4 s, big flash, strong shake |
| Telegraph | | A **visible aim line** while charging, yours and enemies'. **For readability only** (decided): the AI doesn't react to it |
| HUD | Pips | Charge ring at the crosshair |

To build:
- ~~**Pierce (gauss)**~~ Done on `spike/walker`: `WeaponDef.pierce { count, falloff }`; the sweep re-casts past each body (T-137). A barrel hit counts as its tank. **Crates are pierced and stay standing** (Brendan, 2026-12-10); they get chipped once crate health exists.
- ~~**Hitscan (railgun)**~~ Done on `spike/walker`: a projectile that crosses its range in one tick (`projectile.hitscan`), resolved by the gauss sweep; `BeamFired { shooter, weapon, from, to }` draws the beam.
- ~~**Charge-and-release limiter**~~ Done: `ReleaseLimiter`. **Changed (Brendan, 2026-12-10):** it fires by itself once charged, rather than on release; it can't be held charged (`maxHold` 0; a short hold window is one def value away). Released early: nothing.
- ~~**Slug look**~~ Done on `spike/walker`: white-hot core, blue glow, a trail of light that fades in ~0.45 s (`SlugTrails`), blue muzzle flash, light and sparks. The railgun's beam can reuse the trail, thicker and longer.
- **Charging aim line** (parked with the indicators pass): render-only, from the weapon's charge state.
- ~~**Turret slow while charging**~~ Done: half speed, through `traverseFactor`.

Mods that fit (upgrade cards):
- **Capacitor:** faster charge.
- **Overcharge:** hold past full for +30% damage, then it vents and the recharge is longer.
- **Tungsten slugs:** the gauss gun pierces 2.
- **Rapid cycle:** the gauss gun gets a bigger magazine and less damage.

### Flamers (2026-12-09)

**Decided:** the **flamethrower is the base**.

Shared: short range, continuous fire while held, damage every tick to everything in a **cone**. Flames don't go round corners: each target needs line of sight from the nozzle. **Crates stop flames and burn** (decided; they take damage once crates have health). The family answers enemies rushing you or hugging nearby cover.

**Fuel (decided):** a `HeatLimiter` for now, so fuel recovers on its own like the MG's heat. Every weapon can fire forever today; a finite **fuel limiter** (like an `AmmoLimiter`) may come later, together with any decision about finite ammo.

| | Flamethrower (base) | Flame projector |
|---|---|---|
| Identity | Wide, short gout of fire | Vietnam-era armored flamethrower: a tight stream of burning fuel lobbed long range, leaving burning napalm where it lands |
| Range | 6 u | 4.5–15 u, arcing over cover its arc clears (was 3–18 u) |
| Delivery | 25° cone (35° looked too broad, 2026-12-10) | One lobbed droplet per tick to the aim point (0.35 s at 4.5 u → 0.8 s at 15 u; arc 1 → 3.5 u high; scatter up to 0.3 u) |
| Damage | ~30/s to each target in the cone | 22/s to tanks within 1 u of where fuel lands; a fire patch (0.9 u, 2.5 s after the last fuel (was 4 s), 12/s, never stacked) |
| Fuel | ~3 s of fire from full, recovers in ~2.5 s | 2 s of fire (was 4 s), slower recovery (3.5 s) |
| While firing | | Turret at half speed |
| Hardpoint | Medium | Large |

**Napalm launcher scrapped (Brendan, 2026-12-10):** its burning ground went to the flame projector instead. The first projector (12° cone to 11 u, built earlier the same day) was replaced by the arcing stream; the flamethrower stays the only cone weapon.

**Flame projector (rework, built on `spike/walker`, 2026-12-10):** droplets are lobbed `Projectile`s with no hits in flight (a tank between you and the aim point isn't hit by the stream passing over it; T-139). Landing: a tick of 22/s (side multiplier) to every tank within 1 u (yours included) and burning; then the shooter's patch within 0.6 u is refreshed, or a new one lit. At most 80 patches; the oldest goes out first. Patches are `Hazard` entities (ADR-0006); see T-140 for how they deal damage. **Patches hurt your own tank** (decided). The AI paths round fire (`FIRE_AVOIDANCE`). **Toned down after Brendan's first play** (far too strong against the dummies): numbers above. Possibly a later-stage weapon, balanced against tougher enemies.

**Burning (decided):** a tank set alight keeps burning for 1.5 s after leaving the flame, at ~8/s, with flames on it. **Napalm patches hurt your own tank too** (decided): the risk that pays for the area denial.

To build:
- ~~**Cone weapon**~~ Done on `spike/walker` (`WeaponDef.cone`, `Simulation.flame`; `Hit.continuous` / `burst`, `ShotFired.burst`; T-138). Was: a new delivery. Each tick, gather vehicles and crates within range and angle, check line of sight, deal `damage × dt`. A `FlameTick` event (or a flag on `Hit`) so the HUD, damage numbers and stats don't count 60 hits a second.
- ~~**Burn status**~~ Done: `Burning` on `Vehicle` (one fire, refreshed, not stacked), ticked by the sim after flames; napalm patches will reuse it.
- ~~**Fire patches**~~ Done: `Hazard` entity (ADR-0006, Brendan approved), AI path cost near them.
- **Render:** flame streams, flames on burning tanks, the projector's fuel stream, ground flames, smoke and floor glow done (first pass).

Mods that fit (upgrade cards):
- **Pressurized tank:** +30% range.
- **Wide nozzle:** wider cone, shorter range.
- **Sticky fuel:** burning lasts twice as long.
- **Fuel recycler:** faster fuel recovery.

### Energy (2026-12-09)

**Decided:** the **laser is the base**.

Shared: no ammo or heat of their own; every energy weapon draws on the chassis **reactor** (§3). They answer armor and tracking: the laser rewards staying on a target, plasma ignores armor faces.

**Laser as built (spike/walker, 2026-12-10; Brendan changed the design during the build):** **no ramp.** Hold **0.5 s to charge** (`PrimeLimiter`; 0.35 s felt abrupt, Brendan, 2026-12-10: revisit once the charge has a look and sound, like the railgun but shorter; a red glow gathers at the emitter), then a **full-power beam every tick while held**; let go (or run the reactor dry) and it charges again; the charge only counts while the reactor can fire. **No range limit:** it runs until it touches something, **weakening with distance** (`beamIntensity`: full to 6 u, falling evenly to 30% at 30 u and beyond; the beam fades along its length to match). 40/s at full strength, **struck face** multiplier (Brendan). Draws **25/s** (a true 4 s from full; Brendan). Red beam (Brendan). The HUD shows the reactor bar per energy weapon ("Charging", "Locked", re-arm marker at 30%); the shared bar with cost ticks waits for plasma (T-143).

**Reactor (decided):**
- **Pool:** 100 energy; refills at 25/s, starting 0.5 s after you stop drawing.
- **At zero:** weapons **lock** until it's back to 30%, like the MG overheating. The chassis never slows (pillar 1).
- **Size:** a chassis stat, raised by upgrade cards.
- **Other draws** (shields, boost, stomp): not now; the pool is built so they can draw later.
- **HUD:** one shared bar, with a tick showing what each fitted energy weapon costs.

| | Laser (base) | Plasma caster |
|---|---|---|
| Identity | Continuous beam; the longer you hold it on one target, the harder it burns | Slow glowing bolts that ignore armor faces |
| Delivery | Instant beam, 20 u, **stopped by all cover** (decided) | Bolt at ~25 u/s (dodgeable), 0.4 s apart |
| Damage | Ramps 10/s → 40/s over 1.5 s on one target; resets on a new target or a break | 30 per bolt, **always ×1.0** (decided), whatever face it hits |
| Draw | 30/s while firing (~4 s from full) | 30 per bolt (3 from full; 20 and 5 until P30) |
| Crates | Burn slowly (with crate health) | Heavy damage, small splash |
| Look | Thin bright beam that thickens and shifts color as it ramps | Glowing bolts that light the floor as they pass |

To build:
- **`Reactor` on `Vehicle`:** one shared pool, ticked once per vehicle tick.
- **`ReactorLimiter`** per energy weapon, holding the vehicle's reactor; `createLimiter` is passed it. The `FireLimiter` interface doesn't change.
- ~~**`Reactor` on `Vehicle`**~~, ~~**`ReactorLimiter`**~~, ~~**beam delivery**~~: done on `spike/walker` (2026-12-10), see below.
- **Beam delivery (as built):** each tick it fires, a thin cast from the muzzle until it touches something (`WeaponDef.beam`); damage `damage`/s × the tick × `beamIntensity` at the struck face (continuous `Hit`, one burst per hold).
- **`ignoresFaces`** on the weapon def; `DamageResolver` uses ×1.0.
- **Render:** beam mesh (shared with the railgun), glowing plasma bolts with a light.

**Numbers in this file are from when each weapon was built; the current ones are in [`weapon-balance.md`](weapon-balance.md).**

**Plasma caster, P30 (2026-12-16):** a bolt every **0.5 s** for **30 reactor**, so 3 from full: as first built, below, it beat every other weapon, the heavy tank above all (4 bolts from any side; that now takes a refill).

**As built (spike/walker, 2026-12-10):** green **teardrop** bolts (Brendan) at **40 u/s** (first 25; Brendan: a little faster, still slower than any gun's round), 1.2 s life, one every 0.4 s while held (`reload`), 30 each at **×1.0 whatever face they hit**, barrel included (`WeaponDef.ignoresFaces`; the `Hit` still reports the face). **20 reactor per bolt** (`ReactorLimiter.drawPerShot`), **and only with all 20 there** (Brendan: a bolt at 4% was a free shot; below its cost it waits and the reactor refills without locking): 5 from full, then the reactor locks until 30%, shared with the laser. **Breaks crates** in one hit until crates have health (Brendan; T-145). **Splash 2 u, up to 18** (×1.0, like all splash; Brendan, second pass: "make it different enough"; first built without, then 1.5 u / 12 felt too weak), drawn as a green pop and spatter with a green flash (`Vfx.plasmaBlast`, no smoke). Look: a white-green core in a see-through green teardrop (round head, tapering tail) with a short streak, a soft green glow on the floor under it (T-144), a green muzzle flash and light, a green-white pop and falling green spatter on impact. In the picker.

Mods that fit (upgrade cards):
- **Capacitor bank:** +40 reactor.
- **Focusing lens:** the laser ramps twice as fast.
- **Overcharged plasma:** bigger bolts with splash, costing more.
- **Efficient coils:** −25% draw.

### Deployables (2026-12-09)

**Decided:** **mines are the base**, and deployables get a third trigger, **utility** (E / pad X; decided; §4).

Shared: placed, not fired; they control chokepoints and gates. Gated by **charges** that recover one at a time (close to the `AmmoLimiter` in the architecture diagram, with recovery).

| | Mines (base) | Smoke launcher | Sentry turret (built) |
|---|---|---|---|
| Identity | Drop behind you; punish whoever follows | Block sight lines to cross open ground or break a fight | A second gun that holds a spot |
| Placement | Dropped at the hull's rear | Lobbed ~6 u ahead (launcher arc) | Placed in front |
| Effect | Arms after 1 s; triggers when a tank is within 1.2 u; 40 splash, 2 u. **Hurts you too** (decided) | 4 u cloud for 6 s; **blocks sight only** (decided): nobody sees or aims through it, shots pass | Light MG, 60 health, 15 s, one at a time |
| Charges | 3, one back every 6 s; at most 4 on the field | 2, one back every 10 s | 1, back 20 s after it dies or expires |
| Readability | A light that blinks faster as a tank nears | | |

To build:
- ~~**Utility trigger:**~~ Done on `spike/walker` (2026-12-10): `WeaponSlot` `'utility'`, optional `VehicleCommand.fireUtility` (`triggerHeld`), `PlayerIntent.fireUtility`, E / pad X (every pad scheme).
- ~~**`Hazard` entity:**~~ Done (ADR-0006); since mines, a `Hazard` holds its effect as a component: `FirePatch` or `Mine` (smoke later).
- **Smoke and sight:** `lineOfSight` and `firstVehicleHit` treat clouds as blocking; projectiles ignore them. The silhouette rule follows.
- **AI:** avoids mines it can see (path cost, like napalm patches); its aim stops at smoke. Later, an insurgent variant that drops mines while retreating.
- ~~**Sentry:**~~ Built, see below.

**Mines as built (spike/walker, 2026-12-10; Brendan's picks from a questionnaire):** `MINE_LAYER` on a new rear hull hardpoint (`rear`, utility) of the player tank: press E / pad X to drop one 1.5 u behind the hull (`WeaponDef.deploy`; `semi` + new `StockLimiter`: **3 charges, 30 s each** (first 3 × 6 s, then 4 × 6 s, then 4 × 15 s; Brendan)). It arms after 1 s; then a tank **of the other side** whose hull comes within 1.2 u sets it off (**your own never go off under you**, Brendan; their blast still hurts you): the weapon's splash, 40 over **2.6 u** (first 2; Brendan: a little wider), credited to the layer, sparing no one. **A blast reaching a mine, or burning napalm touching it (Brendan), trips it, and it goes off a tick later**, so mines chain (Brendan; T-148). At most 4 of yours on the field: a 5th **fizzles the oldest** quietly (Brendan; he leaned toward finite mines topped up by ammo pickups: pickups are on the backlog, recharge stands in). **AI paths round enemy mines it can see** (`MINE_AVOIDANCE`, line of sight at path time; Brendan). Look: a squat dark disc with a red lamp, dark until armed, then blinking 1/s far off up to 8/s as an enemy closes in (`MineView`, `mineBlinkRate`); a rocket's blast when it goes off. HUD: one pip per charge, like the pod's. The picker's utility slot lists only deployables, and the gun slots no longer list them (Brendan).

**EMP launcher as built (spike/walker, 2026-12-10; Brendan's idea and picks from two questionnaires):** a utility deployable (the picker's utility slot: mine layer *or* EMP). Press E / pad X to **lob an EMP grenade from the turret** along its aim, 4–16 u (`WeaponDef.launchFrom: 'turret'`, though it sits on the rear utility hardpoint; Brendan: first thrown from the rear deck; T-149). Where it lands (or what it hits first), every tank of another side with any hull within **5 u** is **disabled for 4 s** (first 2.5; Brendan: too weak): **can't fire** (every trigger counts as released, so windups, telegraphs and charges cancel), **its turret freezes**, and it **drives at half speed** (`emp.speedFactor`; Brendan). **Cover doesn't shield it.** **Mines within 5 u are knocked out** for the same 4 s (lamp dark, can't go off, blasts don't trip them), then re-arm. No damage; your side is never disabled. **1 charge, back after 60 s** (first 15; Brendan: no spamming deployables). Look: a **polished steel ball with two glowing blue bands**, 0.28 u across (`visualScale` 1.4; Brendan: the first, a ball in a translucent glow, looked flat; then too small to make out, then at 1.8 too big); a sharp blue-white flash and **jagged lightning from the burst to every tank and mine it knocks out**, following them, with a fork each, a white core in a blue glow, gone in 0.4 s (`EmpBolts`; Brendan: the crackling ring read as one cartoony arc; with nothing caught it lashes at the floor 4 times), sparks where each bolt lands; disabled tanks have **3 small jagged arcs jumping across the hull** (`ElectricArcs`, `jaggedLine`; Brendan: a whole-tank blue tint looked wrong, the treads weren't tinted; an aura round the tank was too much, and so were wider arcs), and crackle with sparks and small arc flashes. **Knocked-out mines keep their lamp dark** and get 2 tiny arcs and the odd spark over them (Brendan: a flickering blue lamp was distracting). `WeaponDef.emp`, `Disabled` on `Vehicle`, `EmpBurst` / `VehicleDisabled` events.

**Smoke launcher as built (spike/walker, 2026-12-10; Brendan's picks):** a utility deployable (picker utility slot). Press E / pad X to **pop a smoke screen round your own tank**, centered on it, from an **air burst overhead** (Brendan's pick; replaces "lobbed ~6 u ahead" in the table; first built 1.5 u ahead along the turret, then as a ring of canisters, which looked odd), **5.5 u radius, 11 s** (first 9; Brendan: hold longer), thinning (shrinking) over the last 3.5 s (first 2.5; Brendan: it vanished abruptly) (Brendan: bigger and longer than the table's 4 u / 6 s). **1 charge, back after 60 s** (first 2 × 10 s, then 1 × 15 s; Brendan). **Blocks sight only:** `lineOfSight` is blind through it (in, out or across; T-152); shots pass, and so do the ally check and the pad crosshair, which follow shots. So enemies **lose you**: they hold fire and, after the usual 1.5 s, **reposition** to a spot that can see you; **half the time**, when smoke alone hides you, they first **fire blind** for 1.5 s at where they last saw you, the aim wandering ±1.5 u (`AiDef.engage.blindFire`; Brendan: "sometimes"; T-151). It doesn't path round clouds. Enemies in smoke get no silhouette and no aim assist. Look: **the same particle smoke as shell trails and wreck columns** (Brendan, after two custom looks that read badly: big fading puffs, then shaded camera-facing sheets): a **canister thrown up off the turret** (tumbling, 0.35 s; Brendan) that bursts 3 u over the tank, its smoke falling and spreading, then light-gray puffs emitted continuously all through the cloud (150/s at 0.8 alpha; Brendan: enemies still showed through at 120/s and 0.68; from an area that spreads from the middle over 0.35 s; Brendan: the first particle pass formed too slowly and thinly and was a little dark), full from birth, held, then fading, so it billows on its own; once the sim has thinned it to 60%, emission stops and the puffs already out fade together; each puff fades in over its first 8% (Brendan: tapering the rate left sparse puffs popping in and fading, like cut-out splotches) (`SmokeScreens` places them; `smokeScreen`, `smokeBurst` effects). **Your tank's outline shows over your smoke**, fading in over the last 2.5 u into a screen and out as it thins (Brendan: it snapped on and off for the whole tank; smoke writes no depth, so it can't follow the cloud's edge per pixel as cover's does), enemies' never. `Smoke` on `Hazard`, `WeaponDef.smoke`, `SmokePopped`.

**Sentry turret as built (spike/walker, 2026-12-11; Brendan's picks):** a utility deployable (picker: "Sentry turret"). Press E / pad X to drop a **sentry** just **behind** your hull (0.4 u off it; Brendan: first built ahead, then other sides when blocked, which was unpredictable and got in the way of driving), facing where your turret faces. **If anything is in the way the press is aborted**: nothing placed, nothing spent, "Sentry deployment obstructed" on screen, and it won't go off later unless you press again (Brendan). It **lands folded, the three legs swing down and lift it, the turret rises and the lamp lights**, and only then (1 s; first 0.6) does it aim or fire (Brendan's picks; first it just popped into existence). It is a **`Vehicle` that never moves** (`StaticLocomotion`) and **can't be pushed** (an anchored, kinematic body): a round 1 u stand, **60 health**, every face ×1, with the **light MG** on a turret that swivels at 5 rad/s. It shoots the **nearest enemy it can see within 16 u** once its gun is within 3°, never through an ally (`SentryController`, `SENTRY_AI`); no telegraph. **Enemies shoot it** like any of your tanks (the AI's nearest hostile), so it draws fire. **20 s**, then it shuts down (`Lifetime`; was 15 s in the table); **1 charge, back after 60 s** (was "20 s after it dies"; Brendan: no spamming deployables); one at a time (another shuts the old one down). Look: three splayed legs, a hub, a small turret block with one barrel (Brendan: smaller than a tank, 3–4 legs); dust where it lands; a lamp, green while watching and red while it has a target (Brendan), that blinks at even, shortening intervals over its last 5 s (Brendan: the first blink jumped about); a small blast when destroyed, sparks and smoke when it shuts down. **An EMP knocks a sentry out like a mine, whoever's EMP it is** (Brendan): no firing, turret frozen, the same arcs and crackle as a tank, and its lamp goes dark. Later (Brendan): other sentry guns, such as a light missile battery.

**Barricade as built (spike/walker, 2026-12-11; Brendan's picks):** a utility deployable (picker: "Barricade"). Press E / pad X to stand a **3 u steel barricade** up **ahead of your tank, square to your turret's aim**, 0.5 u past your hull and longest barrel. **Crate height**: direct shots stop on it, yours included, while lobbed shots (grenades, mortars, napalm, EMP) clear it, as they do crates. **150 health; every direct hit wears it down** at the weapon's damage (no armor faces), beams and blast splash too (Brendan); flames and napalm don't (T-155). No time limit; **1 charge, back after 60 s**, one at a time (a new one takes the old down). Blocked: aborted, "Barricade deployment obstructed", nothing spent. Tanks path round it (the nav grid is rebuilt when it goes up or down) and can't see through it. Look: a base rail and three steel panels with a yellow stripe, braced behind, swinging up one after another (~0.4 s); it wears in three clear steps (Brendan: a smooth darkening didn't read): below 2/3 health it bursts sparks, goes darker and its panels knock back and askew; below 1/3 more so, spitting sparks (no smoke: Brendan, steel doesn't smoke); it flashes when hit; sparks, smoke and dust when shot down. A held front shield and an overshield are still undecided (`pending.md` item 15).

**Ideas (Brendan, 2026-12-10):**
- ~~**EMP / electronics disabling**~~ Built, see below.
- **Ammo pickups** (for mines and other limited stock): a pickup entity, spawning and collecting. Post-slice backlog.

Mods that fit (upgrade cards):
- **Extra charge.**
- **Shaped charge:** mines hit harder, smaller radius.
- **Thick smoke:** lasts longer.
- **Sentry ammo:** heavy MG on the sentry.

## Playground (now)

On `spike/walker`, **L** opens the debug weapon picker: choose the primary and secondary weapon from every def, mid-run, no restart. The choice is kept on restart. Any weapon goes in either slot for now. Defs added for trying families: light cannon, heavy cannon, autocannon, chain gun (and the heavy MG at spec), grenade launcher, mortar, gauss gun, railgun, flamethrower, flame projector. In the sandbox, `?dummies=on` dummies respawn 2 s after dying.

## Automatic guns (Brendan's idea, 2026-12-28; not decided)

Brendan: "you can make it so coax light weapons fire manually, but you can also have auto-firing turrets depending on your tank build. think about how the panzer iv has a front mounted machine gun on the body, not the turret. maybe that fires automatically at enemies in front of you."

**Proposal (Claude):** a hardpoint that fires by itself instead of on a trigger.

| Gun | Covers | Good against | Which vehicles |
|---|---|---|---|
| **Hull machine gun** | A narrow arc ahead of the hull (about 30° each way) | Soldiers in front | Medium tank |
| **Roof gun** | All round, slowly | Soldiers closing in from the sides | Heavy tank |

- **It rewards facing them.** The hull gun covers only where your front armor points, so turning into a fight gains you its fire. That is pillar 1.
- **It must stay a helper:** light rounds, soldiers first, short bursts, and a range shorter than the coax's. If it wins fights alone, the player has less to do.
- **It costs something:** a build choice in the garage (step 4), against extra armor or another charge, not a free extra.
- **How:** targeting as the sentry's (`SentryController`: nearest in arc and sight), run in the simulation so co-op agrees. The hardpoint's `trigger` is one of three slots today, so this adds a fourth, automatic kind.
