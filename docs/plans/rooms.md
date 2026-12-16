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
| D3 | Room size | All 32 × 26 u, close to the slice's arena, so its enemies and tuning carry over | Mixed sizes (corridors, big halls) would add variety; needs the grid to allow rooms two cells wide |
| D4 | Cover | 4–7 pieces placed, each with a mirrored or turned twin, so rooms look designed. Every door, gate and the middle are checked reachable on the enemies' own routing grid | Templates per room type: see D2 |
| D5 | Enemies | The slice's five waves, by how far the room is from the start | Own encounters per room (guards already inside, ambushes): the next thing to add if the mode is fun |
| D6 | Doors | `Prop`s that stand in the doorway or don't: shots, sight and routes needed nothing new | Sliding doors with their own entity: looks better, can come later on the render side |
| D7 | Repair | 25% per room cleared | Pickups, or a repair room |
| D8 | Map | Top left: cleared rooms, the ones you can reach, doors. The rest stays hidden | Show the whole floor; or no map |

## Build order
1. ✅ `generateFloor` (layout, cover, reachability check), tested on 40 seeds
2. ✅ `RoomClearMode`, tested; a soak run that plays whole floors
3. ✅ App, camera, shadows near the view only, HUD text, room map, `?mode=rooms`
4. ⬜ Brendan plays it (questions in [`../pending.md`](../pending.md))

## Ideas for later
Loot or an upgrade pick per room · room types (arena, corridor, ambush, repair, boss) · a boss in the last room · locked doors with a key · several floors in a run · enemies that start inside.
