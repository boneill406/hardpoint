# Spike: walker prototype

_Branch `spike/walker`, started 2026-12-09. **Closed 2026-12-13: merged to `main` behind the playground switch** (`?arsenal=on`, ADR-0007; `plans/spike-wrapup.md`); the branch tip is tagged `spike/walker`. Steps 2 and 3 (mech model, procedural legs) continue on `spike/walker-legs` from `main`, then a playtest decides keep or drop._

## Design (Brendan's picks)
- **Two legs**, heavy and deliberate.
- **Twin-stick:** left stick (or WASD, screen-relative) walks that way; right stick (or mouse) aims the torso. Strafes; no tank-style pivot.
- **Arms:** right arm heavy machine gun (primary: RT / LMB / Space), left arm missile pod (secondary: LT / RMB / F).
- **Missiles:** dumb rockets with splash. A **magazine of 6**, each round reloading on its own (4 s). **Hold** adds rounds to a volley (3 s for all six; half the charge = three; only loaded rounds count), **release** fires them; six fire by themselves. A **tap** fires one. 0.25 s gap after a volley. 6° spread for all. HUD pips stay in place; the pod's tube glows only for salvos (2+), not taps. Cover blocks splash; splash never breaks crates (direct hits do); no self-damage. Homing or lock-on later, maybe.
- **Stomp:** later.
- **Leg turning must follow the feet** (Brendan): planted feet never slide or rotate; a step is triggered by distance or angle error; never both feet off the ground; the hips' turn rate is capped so steps can keep up.

## Decisions
| # | Decision | Why |
|---|---|---|
| W1 | `VehicleCommand.move?: Vec2` (world direction, length 0..1); tracked locomotion ignores it, legged ignores throttle/turn (T-127) | Approved interface change; one command shape for every vehicle |
| W2 | `LeggedLocomotion`: velocity eases toward `move × topSpeed` (accel / stop times); hips turn toward the walking direction at a capped rate (`turnRate`, gain 4) | Heavy feel; the cap is what lets the procedural steps keep up (step 3) |
| W3 | Round hull (`HullDef.shape: 'circle'`, diameter `width`) → Rapier ball collider | Approved; turns and strafes without catching corners |
| W4 | Torso = the existing `Turret`; arms = turret hardpoints | No new sim class; aim, barrels, clearance and limiters all reused |
| W5 | `?chassis=walker` (dev panel, Game group) picks the player def for waves and sandbox; the pad then uses `WALKER_PAD_SCHEME` whatever `?pad=` says | One switch to try it in real fights |
| W6 | Arm guns sit at the height shots fly (~0.85 u), so shots leave the drawn muzzles (T-128) | Shot height is per projectile look, not per gun |
| W7 | `ChargeLimiter` (new `FireLimiter`): magazine with per-round reload timers, proportional charge, auto-fire at a full magazine, gap after a volley; `FireLimiter.firesUnheld?()` (approved interface change) lets it fire on release and finish a volley with the trigger up (rework 2026-12-09: replaced the fixed 6-salvo and its cooldowns) | Firing styles are limiters (architecture.md §4); the weapon still fires only if every limiter allows |
| W8 | Rockets: `projectile.launchSpeed`, `ignition`, `acceleration`: pop out at 5 u/s, coast 0.12 s, then 150 u/s² up to 38 u/s; flame and smoke only once the motor lights; 6° spread, 1.5 s flight | A visible pop, then a kick; a volley fans out |
| W9 | `WeaponDef.splash { radius, damage }`: on impact or at the end of flight, `Explosion` event, then each vehicle within the radius (measured to its hull's nearest point) takes linear falloff as a side hit (×1.0). Not the shooter, not the direct-hit target. A thin line from the blast to the target's center must not meet cover (walls, props); tanks don't shield each other (T-129, T-130) | Predictable: cover protects, crowds don't |
| W10 | `Hit` carries `projectile` and `splash`; `RunStats` counts one hit per shot, so accuracy stays ≤ 100% | A salvo can damage several tanks per missile |
| W11 | Visuals: missile model, short streak, its own thinner trail (`MISSILE_TRAIL`), backblast at launch; blast = fireball, sparks, a puff of smoke hanging ~1 s, bright brief light, light shake per nearby blast; no casings, columns or scorches. Pod glows orange with a salvo (2+) being charged and while it fires, never for taps; the HMG with heat. HUD: 6 pips in fixed places, each filling as it reloads, the volley's rounds orange | Readable without new systems |

## Steps
| Step | What | Status |
|---|---|---|
| 1 | Movement: `move`, `LeggedLocomotion`, circle hull, `WALKER` def (`HEAVY_MG`, placeholder `MISSILE_POD`), twin-stick input, `?chassis=`, placeholder `WalkerView` (boxes, static legs) | Done |
| 2 | Mech model: hips, twisting torso, arm guns, cockpit | Done 2026-12-16 |
| 3 | Procedural legs: two-bone IK; planted feet fixed; steps on distance / angle error, alternating, never both up; body bob; footfall dust and prints | Done 2026-12-16; playtest next: keep or drop |
| 4 | Missiles: tap or proportional charged volley from a 6-round magazine, splash (W7–W11) | Done (reworked once) |
| later | Stomp | |
