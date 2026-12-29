# Garage: main menu, store, garage, vehicles, records, paint

_Status: approved 2026-12-28; all seven steps built by 2026-12-29. Post-slice. Follows [menus](menus.md) and [boosts](boosts.md)._

Brendan (2026-12-28): "I think the menus and store need some development." His picks from the brainstorm: weapon cards first, then a garage; a controls screen; more in pause; a main menu with character; challenges, records, paint and decals, and vehicles to unlock ("even more vehicles to come"). His own ideas: a battle playing out behind the main menu ("you cant play but you can watch … maybe it's randomized. you dont see anyone spawn in, you just see the action already going"), and "Solo" and "Multiplayer" in place of Play and Co-op.

## Decisions

| # | Decision | Why, and the other options |
|---|---|---|
| G1 | Cards in the Store first, then the same cards in a garage that replaces Store and Loadout | Brendan's pick. Buying and equipping are one decision, but the cards are useful by themselves and the garage reuses them |
| G2 | Vehicles are bought with stars | Approved. [`expedition.md`](../design/expedition.md) has three parts found in play unlock a vehicle: kept for vehicles only expeditions offer |
| G3 | Vehicles are sidegrades (a heavy is tougher but slower), and no permanent stat upgrades are sold | "Unlock options, not power" (`expedition.md`) |
| G4 | The menu battle is a `GameMode` with the real AI on both sides; its first seconds are run unseen | The AI already fights for either side (allies). Nothing new to simulate |
| G5 | Its weapons are random from a tested list per vehicle, not any that fit | The AI's ranges and aim are tuned to its own guns |
| G6 | Low quality shows a still scene, and a setting turns the battle off | Slow Macs are limited by rendering |

## Build order

1. ✅ **Basics:** Solo / Multiplayer; a Controls screen; Settings (shake, hit-stop, aim assist: the ones that need no reload) and the crosshair editor from pause. With it, chase as the default view (Brendan) and looking around with the pad.
2. ✅ **Main menu** ([plan](menu-battle.md), 1.5.0): menu on the left, star count, the battle behind it (matchups of similar strength by threat; a slow camera; when one side wins, fade to a new fight).
3. ✅ **Store cards** (1.6.0; [plan](store-cards.md)): pictures from the game's own models, stat bars, tabs by mount, what you can afford, confirm to buy, Try it (the sandbox with that weapon fitted).
4. ✅ **Garage** (1.7.0; [plan](garage-screen.md)): your vehicle, its mounts and boost; buy and equip in one place. Replaces Store and Loadout.
5. ✅ **Vehicles** (1.8.0; [plan](vehicles.md)): scout, heavy, walker; balance, prices, loadouts. Later ones are data.
6. ✅ **Records and challenges** (1.9.0; [plan](records.md); lifetime [player stats](player-stats.md), built 2026-12-28): best wave per map on the map cards; goals that pay stars.
7. ✅ **Paint and decals** (1.11.0; [plan](paint.md)): last, so it covers every vehicle.

Each step's files and tests are agreed before its code.
