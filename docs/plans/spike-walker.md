# Spike: walker prototype

_Branch `spike/walker`, **not merged** (Brendan, 2026-12-09). Outside the slice; if it's kept, it becomes post-slice backlog work with its own milestone. If it's dropped, tag `spike/walker` and delete the branch (CLAUDE.md workflow 4)._

## Design (Brendan's picks)
- **Two legs**, heavy and deliberate.
- **Twin-stick:** left stick (or WASD, screen-relative) walks that way; right stick (or mouse) aims the torso. Strafes; no tank-style pivot.
- **Arms:** right arm heavy machine gun (primary: RT / LMB / Space), left arm missile pod (secondary: LT / RMB / F).
- **Missiles:** dumb rockets with splash. **Tap** = one missile, fired on release, then 0.75 s. **Hold** = charge for 2 s, then a salvo of **6** fires by itself (5 ticks apart), then 4 s. Charging starts only once the pod is ready. Cover blocks splash; splash never breaks crates (direct hits do); no self-damage. Homing or lock-on later, maybe.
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
| W7 | `ChargeLimiter` (new `FireLimiter`) does tap / charge / salvo / both cooldowns; `FireLimiter.firesUnheld?()` (approved interface change) lets it fire on release and finish a salvo with the trigger up | Firing styles are limiters (architecture.md §4); the weapon still fires only if every limiter allows |
| W8 | Rockets: `projectile.launchSpeed` + `acceleration` (12 → 35 u/s), 8° spread, 1.5 s flight | Visibly leave the pod; a salvo fans out |
| W9 | `WeaponDef.splash { radius, damage }`: on impact or at the end of flight, `Explosion` event, then each vehicle within the radius (measured to its hull's nearest point) takes linear falloff as a side hit (×1.0). Not the shooter, not the direct-hit target. A thin line from the blast to the target's centre must not meet cover (walls, props); tanks don't shield each other (T-129, T-130) | Predictable: cover protects, crowds don't |
| W10 | `Hit` carries `projectile` and `splash`; `RunStats` counts one hit per shot, so accuracy stays ≤ 100% | A salvo can damage several tanks per missile |
| W11 | Visuals: missile model (dark body, flame), short streak, the shell smoke trail, backblast at launch, small fireball and light per blast, light shake per nearby blast, no casings; the pod glows orange as it charges, the HMG as it heats; HUD bar reads Ready / Charging / Firing / Reloading | Readable without new systems |

## Steps
| Step | What | Status |
|---|---|---|
| 1 | Movement: `move`, `LeggedLocomotion`, circle hull, `WALKER` def (`HEAVY_MG`, placeholder `MISSILE_POD`), twin-stick input, `?chassis=`, placeholder `WalkerView` (boxes, static legs) | Done |
| 2 | Mech model: hips, twisting torso, arm guns, cockpit | |
| 3 | Procedural legs: two-bone IK; planted feet fixed; steps on distance / angle error, alternating, never both up; body bob; footfall dust and prints | |
| 4 | Missiles: tap or charged salvo of 6, splash (W7–W11) | Done |
| later | Stomp | |
