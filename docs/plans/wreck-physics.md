# Plan: wrecks you can shove, and wrecks that come apart in pieces of themselves

_Written by Claude 2026-12-24; approved by Brendan the same day (W6 "lighter": mass factor 1.5 instead of 3; W7 as planned; W6 first). His notes, 2026-12-23: "you can move vehicles around before they die but they become immovable after they die" (picked "Yes, heavy") and "when you blow up a wreckage, the debris looks less/unrelated to the wreckage prior" (picked "its own pieces"). His note on concrete, 2026-12-24, applies here too: destruction should come apart bit by bit, not all be pulverized at once. Follows the [wrecks plan](wrecks.md) (W1–W5)._

| Step | What | Status |
|---|---|---|
| W6 | Wrecks are heavy movable bodies: a ram nudges one, a tank pushing steadily slides it, soldiers still can't walk through | Done 2026-12-24 |
| W7 | A wreck sheds pieces of itself as it is shot, then falls apart into the rest (render only) | Done 2026-12-24 |

## W6: wrecks you can shove

**Approved 2026-12-24:** a new method on `PhysicsWorld`, one of the interfaces listed in CLAUDE.md.

- **D1, the body.** `PhysicsWorld.addMovableBox(spec)`: a box like a static one, plus `mass` and `friction`. It is a dynamic body in the scenery collision group, so everything that hits a wall hits it: tanks, soldiers, shots and barrels. It is never given a velocity. Only contacts move it, and damping brings it to rest within about half a second once nothing pushes. Only wrecks use it. Crates, pillars and barricades stay static.
- **D2, how heavy.** Its mass is the vehicle's mass × `WRECKS.massFactor` (1.5, Brendan: "lighter" than the 3 proposed). The damping is `WRECKS.friction`. Both live in `defs/wrecks.ts`. What that should feel like:
  - a medium tank ramming a light tank's wreck moves it clearly, about 1 u;
  - a medium tank pushing steadily slides it at about half its speed;
  - a heavy tank's wreck moves slowly for a scout.
  
  Tanks already shove each other by mass (M2-3b), so this is the same rule with a heavier body.
- **D3, the sim follows.** After each step, `PhysicsBridge` copies each movable prop's resolved transform back onto its `Prop`, the same way vehicles are synced. A wreck that has moved more than 0.5 u, or turned more than 10°, since the nav grids were last built marks them stale. They are then rebuilt after removals, as when a crate breaks. Sight, cover spots and gate checks read the prop, so they follow with no new code.
- **D4, the view follows.**
  - `WreckView` already places its mesh at the prop's interpolated transform.
  - Thrown parts and track links lying on the floor stay where they lie: their bones are re-expressed each frame against the mesh's current pose.
  - In the Jolt world, the wreck's shape is re-posed when it moves, and corpses against it are woken.
- **D6, found by the soak (2026-12-24).**
  - A wreck shoved fast onto a soldier (over 1 u/s, pressing over 0.1 u into him) crushes him, as a tank would, credited to the vehicle nearest it (`WRECKS.crush`). He used to sink into it.
  - A tank with no way to its goal (no path, or one that stops over 1.5 u short) takes a way through the wrecks if there is one, and shoves them aside as it goes: a third grid with no wrecks (`Simulation.shoveNav`, `WorldQueries.orShove`). Soldiers never do. Brendan, asked: "i think the enemies may occasionally strategically shove wrecks"; pushing one on purpose is for later.
- **D5, not in this step.**
  - A wreck doesn't coast on from its death speed. It stops where the hull hop leaves it, as now; a thrown track already shows the roll.
  - Shots don't push wrecks.
- **Tests:**
  - a tank driving into a wreck for 3 s moves it, by less than the tank's own drive;
  - a ram moves it, and it stops within a second;
  - a wreck nothing touches stays put;
  - a soldier can't walk through one;
  - the nav grid follows a wreck shoved 1 u;
  - same seed, same result.
  
  Then a full soak (a risky sim change).
- **Costs:**
  - a nav rebuild each time a shoved wreck passes 0.5 u (at most about twice a second while one is being pushed);
  - one dynamic body per wreck (12 at most).
  
  Both measured before merging.

## W7: a wreck comes apart in pieces of itself, bit by bit

Render only. No interface change, no new dependency.

- **D1, the cut.** When the wreck is baked, its mesh is also cut into 8–12 chunks: the turret (if it's still on), each track run, the guns, and the hull split into a grid of 2×3 to 3×4 cells across its footprint (cracked along the cell lines, burnt at the edges). Each chunk gets its own bone with a box around it, as thrown parts have since W3b.
- **D2, bit by bit.** Each `BarricadeHit` that takes the wreck past another quarter of its health breaks off the chunk nearest the hit. Guns and plates go first, the hull's cells last. The chunk is thrown in Jolt away from the shot. So a wreck under machine gun fire sheds pieces as it wears down. At 0 health the rest falls apart at once, with the small bang and scorch it has now.
- **D3, the stock debris.** The stock charred pieces (`WRECK_CHUNKS`, T-235) shrink to a spray of small bits and dust that goes with the big chunks.
- **D4, how long they stay.** The pieces lie in the Jolt world, at most 12 moving, as thrown parts do. Once the prop is gone they stay as the view's leftovers, like a burnt-out wreck, and sink after 20 s.
- **D5, what you can't do.** They are render only, like a thrown turret today: tanks drive through them and shots pass them.
- **D6, built (2026-12-24).**
  - In Jolt, a wreck's box and its pieces share a collision group (`GroupFilterTable`, sub-groups 0 and 1), so a piece breaking off a standing wreck isn't pushed out of it.
  - Wrecks with no physics yet keep their chunks and go at once, as before.
  - `tools/wreck-gallery.html?motion=0.5&apart=5` strikes every wreck a quarter of its health at a time, 1.2 s apart.
- **Checked:** `tools/wreck-gallery.html` with `apart=` for every vehicle; a wave run's frame rate with a few wrecks shot apart.
