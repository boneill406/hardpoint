# Side-view war mode (draft)

_2026-12-28. Brendan's idea, with Claude's proposals; he approved a one-level prototype after step 2 of the [garage plan](../plans/garage.md). Nothing is built. Beyond the slice._

Brendan: "ever heard of 'black navy war'? it's a game played from the side looking onward with simplified models (just silhouettes). you have a base and the enemy has a base. you collect money over time and with kills, which you can use to buy units and upgrades. you win by destroying the other base. there are bosses in each level. can we do something like this as a separate arcade gamemode, except you aren't on the sea. you're fighting on land and in air. we can use the vehicles and weapons we already have, so it stays consistent with the game, plus some vehicles."

## How it plays (proposal)
- **Two bases,** one at each end of a strip of ground. Destroy theirs to win.
- **Money** comes in steadily and from kills. It buys units, more income, or guns for your base; that choice is the heart of it.
- **Orders:** your army advances, holds or falls back. Now and then you aim an artillery strike yourself.
- **A boss** in each level.

## Units
Costs, health and damage start from the game's own defs and are then tuned for this mode.

| Unit | Layer | Job | Exists today |
|---|---|---|---|
| Rifle squad | Ground | Cheap, holds ground | Yes |
| Rocket team | Ground | Hurts armor, can hit aircraft | Yes |
| Scout | Ground | Fast, raids | Yes |
| Light tank, heavy tank | Ground | The line | Yes |
| Walker | Ground | Expensive, breaks a line | Yes |
| **Howitzer** (Brendan) | Ground | Very long range, slow, weak up close: must be guarded | New |
| **Anti-air vehicle** | Ground | Clears the sky, weak against tanks | New |
| **Drone** | Air | Cheap, dives and explodes | New |
| **Helicopter** | Air | Hovers and wears tanks down | New |
| **Attack plane** | Air | One fast pass with bombs or rockets | New |

**Bosses:** a giant walker, a gunship, an armored train.

## Howitzer and mortar
A mortar is a short tube lobbing slow shells steeply over a shorter range. A howitzer is a longer, heavier gun: bigger, faster shells, far more range. As the player's tank gun it would be a second mortar (which already reaches 35 u in 40 × 34 arenas), against "few weapons, each distinct". It fits here, and in the main game as an **enemy artillery vehicle** whose shell is announced by a circle on the ground.

## Building it
- **Looks:** black silhouettes from the game's own models seen side-on (`render/pictures/ModelPictures` draws them from any angle; the flat silhouettes the summary had went in 1.12.0), drawn flat, so it should be light on slow Macs.
- **Simulation:** its own small one. The main one is seen from above and has no height (ADR-0005). It stays under `src/sim`'s rules: pure, seeded, fixed tick. Armor by face, cover and pathfinding don't carry over. Needs an ADR first.

## Prototype
One level: two bases, money, and four ground units (rifle squad, scout, light tank, heavy tank) against a simple computer opponent. **The question it answers:** is choosing what to buy, and when, fun by itself? If so: air, then the howitzer and anti-air, then bosses.
