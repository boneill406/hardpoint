# Playing as a soldier (sandbox)

_Asked for by Brendan 2026-12-17: be an infantryman in the sandbox, from above, chase or first person, choosing infantry weapons. Built as Infantry 9 (2026-12-17)._

**How:** `?mode=sandbox&chassis=soldier` (in the dev panel: Game → chassis → on foot). Twin-stick, like the walker: WASD walks where you press, the mouse aims. Keys 1–4 pick rifle, machine gun, shoulder rocket, flamethrower (kept on restart). V cycles overhead, over the shoulder and first person. 30 health; no dives or pinning you didn't ask for; a tank that catches you still kills you.

**Built**
- `defs/playerSoldier`: `PLAYER_SOLDIER`, `SOLDIER_WEAPONS` (the squads' guns at full strength, no warning), `SOLDIER_KITS`, `kitOf`
- `vehicles/stopAtHulls`, from `Simulation.tick` after `drive`: every soldier, yours and theirs, stops at hulls and slides along them instead of walking through them (their bodies still pass through vehicles in the physics, so tanks can run them over)
- `app/onFoot` (`nextView`, `kitRefit`), `playerVehicle`, `debugParams`, `bindings.KIT_KEYS`; `main.ts`: twin-stick on foot, number keys queue a refit of `hands` and show a toast, no hull compass, no weapon picker on foot
- `lookPose`: `chaseFoot`, `firstFoot` (eyes at 0.88 u, below a crate), `rigFor`; `LookRig.near` and `eyes`
- `InfantryView`: picks the figure for the gun he carries (a refit rebuilds the view); `seeThrough` hides him and shows `soldierBody.buildHeldGun` (arms and gun), placed per gun (`HELD`) so the rocket tube doesn't fill the view; `Renderer` calls it for the followed soldier

**Not done:** a pad layout of its own (keyboard and mouse first); crouching or going prone yourself; a sprint.
