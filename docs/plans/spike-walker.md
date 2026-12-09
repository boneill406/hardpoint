# Spike: walker prototype

_Branch `spike/walker`, **not merged** (Brendan, 2026-12-09). Outside the slice; if it's kept, it becomes post-slice backlog work with its own milestone. If it's dropped, tag `spike/walker` and delete the branch (CLAUDE.md workflow 4)._

## Design (Brendan's picks)
- **Two legs**, heavy and deliberate.
- **Twin-stick:** left stick (or WASD, screen-relative) walks that way; right stick (or mouse) aims the torso. Strafes; no tank-style pivot.
- **Arms:** right arm heavy machine gun (primary: RT / LMB / Space), left arm missile pod (secondary: LT / RMB / F).
- **Missiles:** option (a), a dumb salvo with splash damage, for now. Homing or lock-on later, maybe.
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

## Steps
| Step | What | Status |
|---|---|---|
| 1 | Movement: `move`, `LeggedLocomotion`, circle hull, `WALKER` def (`HEAVY_MG`, placeholder `MISSILE_POD`), twin-stick input, `?chassis=`, placeholder `WalkerView` (boxes, static legs) | Done |
| 2 | Mech model: hips, twisting torso, arm guns, cockpit | |
| 3 | Procedural legs: two-bone IK; planted feet fixed; steps on distance / angle error, alternating, never both up; body bob; footfall dust and prints | |
| 4 | Missiles: salvo, splash damage in the sim (`DamageResolver` radius), smoke trails | |
| later | Stomp | |
