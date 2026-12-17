# Room clearing: a first playable version

_Requested by Brendan 2026-12-16, to be built while he was away. Post-slice work (milestones backlog, "Room-clearing mode"): reachable only with `?mode=rooms`; the slice is unchanged. Decisions below are Claude's, for Brendan to confirm or change after playing._

**Goal:** a floor of connected rooms, different every run. Go into a room and its doors shut; beat what comes out of its gates and the doors open onto the next ones. Clear every room to win.

## How a run works

```mermaid
stateDiagram-v2
  [*] --> exploring
  exploring --> locked: you are 3.5 u inside an uncleared room
  locked --> fighting: 1.5 s later, gates warn and open
  fighting --> exploring: all enemies gone (repair 25%)
  fighting --> victory: that was the last room
  fighting --> defeat: your tank is destroyed
```

## Decisions

| # | Decision | Choice | Other options, and why not (yet) |
|---|---|---|---|
| D1 | How rooms are joined | **One continuous map**, all built at the start | *Load one room at a time*: cheaper, and rooms could be any size, but it needs a transition and you can't see what's ahead. *Endless streaming*: suits a survival mode, not "clear the floor" |
| D2 | Layout | Rooms grow one at a time on a 3 × 4 grid from the seed, and some neighbors get a second way round (35%) | *Hand-made floors*: better paced, but few. *Hand-made rooms joined at random* (Robokill, Spelunky): likely the best long-term mix; the generator's output (`FloorDef`) already allows it |
| D3 | Room size | All 40 × 34 u since P66 (were 32 × 26, too small to use cover in: Brendan) | Mixed sizes (corridors, big halls) would add variety; needs the grid to allow rooms two cells wide |
| D4 | Cover | 6–10 pieces placed (4–7 until P66), each with a mirrored or turned twin, so rooms look designed. Every door, gate and the middle are checked reachable on the enemies' own routing grid | Templates per room type: see D2 |
| D5 | Enemies | ~~The slice's five waves, by how far the room is from the start~~ Generated to a difficulty score that rises with distance from the start (P63, below) | Own encounters per room (guards already inside, ambushes): the next thing to add if the mode is fun |
| D6 | Doors | `Prop`s that stand in the doorway or don't: shots, sight and routes needed nothing new | Sliding doors with their own entity: looks better, can come later on the render side |
| D7 | Repair | 25% per room cleared | Pickups, or a repair room |
| D8 | Map | Top left: cleared rooms, the ones you can reach, doors. The rest stays hidden | Show the whole floor; or no map |

**Where enemies come from (P65, P66):** gates on any wall but the one you came in by, and at least 9 u from you when they are picked. So the way you came in stays safe, and cover has a far side.

## Build order
1. ✅ `generateFloor` (layout, cover, reachability check), tested on 40 seeds
2. ✅ `RoomClearMode`, tested; a soak run that plays whole floors
3. ✅ App, camera, shadows near the view only, HUD text, room map, `?mode=rooms`
4. ⬜ Brendan plays it (questions in [`../pending.md`](../pending.md))

## Difficulty score and generated fights (P63, 2026-12-16)
Asked for by Brendan: rooms get their own fights, generated from a score instead of written by hand.

**Score = the armor a fight is expected to cost** (you have 100). Each enemy has two numbers (`threat` in `defs/enemies.ts`): how long it takes to beat and the damage it does per second until then. Enemies are beaten in order of arrival, so number, kind and spacing all count in one sum (`fightScore`).

| | Seconds to beat | Damage a second | Alone |
|---|---|---|---|
| Scout | 1.5 | 1 | 2 |
| Light tank | 3 | 2.2 | 7 |
| Heavy tank | 8 | 6.2 | 50 |

```mermaid
flowchart LR
  F["Floor plan<br/>first 8, last 55.3"] --> R["Each room's difficulty,<br/>rising from the start"]
  R --> G["generateFight:<br/>draw squads and gaps<br/>until the score fits"]
  T["threat per enemy"] --> S[fightScore] --> G
  E["Rules: 6 enemies, 1 heavy,<br/>no mix twice on a floor"] --> G
  G --> M["RoomClearMode"]
```

- **To make a floor harder or easier:** `ROOM_FLOOR.difficulty`. To change what fights are made of: `ROOM_ENCOUNTERS`.
- **After changing a vehicle, gun or AI:** `FIGHT_TRIES=60 npx vitest run tests/soak/fightScore.test.ts` prints score against measured damage.
- **Not counted yet:** the room's own cover and size, and your loadout (the numbers assume the default weapons). Scaling to your loadout would multiply a room's difficulty; not built, since it isn't decided.

## Ideas for later
Loot or an upgrade pick per room · room types (arena, corridor, ambush, repair, boss) · a boss in the last room · locked doors with a key · several floors in a run · enemies that start inside.
