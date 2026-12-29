# Main menu with a battle behind it (garage plan step 2)

_Status: built 2026-12-28 (1.5.0); looks and frame rate to be judged by Brendan. Part of the [garage plan](garage.md) (G4 to G6)._

Brendan: a battle playing out behind the main menu ("you cant play but you can watch … maybe it's randomized. you dont see anyone spawn in, you just see the action already going").

## What you'll see

- The menu in a column on the left, the title above it, your stars and the version. The battle fills the screen behind it, darkened only under the column.
- Two computer sides of about equal strength fighting on a random map, already under way when the picture fades in.
- A slow camera that drifts round the thick of the fight, low enough to see the models.
- When one side is gone, or after 90 s, a short hold, a fade, and a new fight on another map.
- No health bars, damage numbers, arrows, warning signs, fog, shake or hit-stop, and no playtest panel.

## Decisions

| # | Proposal | Why, and the other options |
|---|---|---|
| B1 | A new `GameMode`, `BattleMode`: two sides drawn to the same power with `drawAllies`, put down on opposite halves of the map | The real AI, weapons and wrecks, with no new fighting code. A recorded fight would always be the same one |
| B2 | It runs in a `GameSession`, whose "your tank" is then whichever vehicle the camera watches, and another when that one dies | The session already turns sim events into every effect. A second class would copy about 40 event handlers |
| B3 | The first 8 s are played fast behind the dark fade, a few ticks a frame | Nobody is seen arriving, and the page never freezes. Bodies, wrecks and scorch marks are already there |
| B4 | Sides carry their own guns for now | G5 wants random weapons from a tested list. That list is the enemy variants of [`enemy-variety.md`](../design/enemy-variety.md) §1; the battle picks them up when they exist |
| B5 | Maps: the wave maps and generated cover | Shows off the maps, Brendan's included |
| B6 | Low quality plays the opening, then holds it still; a Settings switch, Menu battle, turns it off everywhere (a plain backdrop) | G6: Liam's Mac is limited by rendering |
| B7 | Solo menus and the Store have the battle; the co-op lobby keeps its still scene. **Changed 2026-12-29 (Brendan): the lobby has one too**, each page its own | The lobby also has to keep the connection alive and hold each player's loadout. Worth adding once the rest works |

## Build order

1. **The fight** (sim): `BattleMode`, its numbers in `defs/menuBattle.ts` (power per side, most units, the time limit).
2. **Behind the menu** (app): `MenuBattle`, a small pure state machine (warming up → showing → over → fading), and the title state ticking it. The loadout screen takes the player's vehicle from its def, not from the session's tank.
3. **Camera** (render): `MenuCamera` beside `SliceCamera` and `LookCamera`.
4. **Menu layout** (UI): the left column, stars, version; the map browser and Store stay full width, over a darker battle.
5. **Settings switch and low quality**, then frame rate measured with it on and off.

## Files

| New | Changed |
|---|---|
| `src/sim/modes/BattleMode.ts` | `src/app/GameSession.ts` (the watched vehicle, no overlays) |
| `src/sim/defs/menuBattle.ts` | `src/app/main.ts` (title ticks the battle; new battle on return to the title) |
| `src/app/MenuBattle.ts` | `src/app/titleMenus.ts`, `src/ui/MenuScreen.ts` (column, stars) |
| `src/render/camera/MenuCamera.ts` | `src/render/Renderer.ts` (the camera, the fade) |
| | `src/app/debugParams.ts`, `src/app/settings.ts` (the switch) |

## Tests

- `BattleMode`: both sides within the power limit of each other; the same seed gives the same battle; nobody put down in cover or on another; says when a side is gone; the time limit.
- `MenuBattle`: the order of its states, the 8 s opening, a still scene on low quality, off.
- Title menu: stars shown; settings row saved.
- Soak: ten battles checked every tick by the soak's rules.
- By eye in headless Chrome: main menu, each submenu over it, the change to a new fight, back from a run to the title.

## Risks

- **Frame rate** on the menu, on Liam's Mac most of all: hence B6, and at most about 12 vehicles and soldiers a side.
- **Fights that stall:** two sides holding behind cover. The 90 s limit ends them.
- **Readability:** muzzle flashes behind text. The column's darkening is there for that; checked by eye.
