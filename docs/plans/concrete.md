# Plan: destructible concrete barriers and walls

_Written by Claude 2026-12-23 while Brendan was away. He asked for it after the wrecks ("after the wreckage can you do destructible concrete?", then "do all the wreckage stuff now ... then concrete"). The decisions below were made in his absence; Brendan pre-approved them (2026-12-23: "i pre-approve your concrete plans and we can refactor later if needed"), so they stand until a playtest says otherwise. Beyond the slice: like the generated cover (P65), it changes the arena, not the rules of the slice's tanks._

| Step | What | Status |
|---|---|---|
| C1 | Concrete in the sim: two kinds of prop, worn by hits, small arms can't scratch it; laid out in generated wave arenas, rooms and the sandbox | Built 2026-12-23, reverted 2026-12-24 (tabled) |
| C2 | Its look: chipped where it is hit, and broken into rubble and dust when it goes | Built 2026-12-23, reverted 2026-12-24 (tabled) |

**Tabled 2026-12-24.** Brendan, after playing it: "when it's damaged, the whole thing is pulverized. i think we should revert the destructible concrete change for now and table it." A barrier or block went from whole (a chip or two) to gone in one break; destruction should take it apart bit by bit. The note was about "the concrete and general destruction", so it applies to crates and wrecks shot apart too. The code is in commit `4ecc2fc` (reverted in the next commit) for when it comes back. The grid fix its soak found (turned boxes, `BoxDef.heading`) stays.

## Decisions (Claude, 2026-12-23; pre-approved by Brendan)
- **D1, two kinds.** A **barrier** (a Jersey barrier, 2.4 × 0.6 u, 0.9 u tall: it hides a hull to the deck, lobs fly over it) and a **wall** (a run of 3 to 5 blocks, each 1.5 × 0.7 u and 2 u tall, as tall as the arena's walls). A wall's blocks are props of their own, so it breaks a block at a time: shoot a hole through it and drive through.
- **D2, tougher than a crate, not forever.** A barrier has 40 health, a wall block 60. Every hit loses 5 to the concrete first (`CONCRETE.hardness`): the light cannon (25) breaks a barrier in two shots and a block in three; the heavy cannon (55) a barrier in one; rockets and blasts work too, splash included. Machine guns (2–4 a round), soldiers' rifles and beam ticks do nothing. So it is cover against small arms for good, and against cannons for a while.
- **D3, where.** In every generated wave arena and room, half the pairs that would be pillars are concrete instead (`CoverDef.concrete`: half of those barriers, half walls; crates are unchanged, and a barrier or wall counts as a pillar toward the arena's 6–8), placed by the same mirrored strewing as the rest. The sandbox has two barriers by the player's start and a wall on each side. The slice arena itself (the fallback layout) is unchanged.
- **D4, the look.** Gray concrete with a lighter top edge. A hit chips it where it struck: a dent as deep as the damage, the broken face lighter, the rim darker. When it goes: a cloud of concrete dust, gray chunks, slabs and grit thrown from its footprint (`CONCRETE_CHUNKS`), lying for good like crate boards (P11).
- **D5, the AI.** Concrete is cover like any prop: the nav grids, sight and cover spots see it with no code of their own, and a block shot away reopens the grid as a crate does.

## Not in this step
- Rebar showing in the holes, cracks that run, a wall falling over in one piece.
- Concrete in the slice's own fallback arena, or sandbags (a low wall shots pass over, `design/props.md` §2).
