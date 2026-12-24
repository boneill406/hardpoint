# Plan: a room's enemies are already there when you go in

_Written by Claude 2026-12-23 while Brendan was away. His request: "in rooms mode, rather than staggering enemies from different doors, you go into a room and they all spawn at the same time, like in robokill where the enemies were already in the room when you go in". Built in his absence on the same terms as the concrete plan ("we can refactor later if needed"). Rooms mode is post-slice (`?mode=rooms`); wave survival is unchanged._

| Step | What | Status |
|---|---|---|
| A1 | When a room's doors shut, its whole fight is put down at once inside the room, away from you, instead of coming in from its gates over time | Done 2026-12-23 |

## Decisions (Claude, 2026-12-23)
- **D1, when.** At the moment the doors shut (as now, 3.5 u inside), every enemy of the room's fight appears at once, whatever its group's `at`. They act at once, as in Robokill: no hold. The "WAVE" banner still shows, and the room counts as fighting once it ends, as before.
- **D2, where.** Spots inside the room (an inset of `slots.inset` from its walls), clear of walls, cover, doors and hulls by the vehicle's half-diagonal and a margin, at least `slots.playerDistance` (9 u) from you and `slots.clearance` (3 u) from each other. Picked with the sim `Rng` from the farther half of what's left, so they stand across the room from the door you came in by, not always in the same corners. Each faces you. A squad is put down in ranks from its spot, as from a gate (`placeEnemy`).
- **D3, as data.** `RoomClearDef.arrival`: `'inRoom'` (the default now) or `'gates'` (as before: warnings, gates ahead of you, groups by their `at`). An enemy with no room for it anywhere comes in from a gate as before, so a crowded room never loses one.
- **D4, no gate warnings** in `'inRoom'`: nothing comes through a gate, so no gate blinks.
- **D5, scored as it arrives.** A room's fight is generated and scored all at once (`allAtOnce`, then `fightScore`), so the generator picks smaller lineups for the same room difficulty and rooms stay as hard as their difficulty says. Measured with the soak pilot, the all-at-once score holds: five tanks together score 137 and cost 136.

## Not in this step
- Rooms filled ahead of time, their enemies waiting until you come in (seen through an open door); that needs a held AI that the debug overlays and soaks still see through.
- Enemies appearing in view: they pop in as the doors slam (T-244).
