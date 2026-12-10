# ADR-0006: `Hazard`, a fourth kind of entity

- **Status:** Accepted (on `spike/walker`; confirm when the spike's weapons are merged)
- **Date:** 2026-12-10
- **Extends:** ADR-0004 and CLAUDE.md rule 7 (`Entity → Vehicle | Projectile | Prop` becomes `Entity → Vehicle | Projectile | Prop | Hazard`). The rule itself (one level of inheritance at most) is unchanged.

## Context
The flame projector rework (walker spike, weapons design §10) leaves **burning napalm** where its stream lands: a patch that sits in the world for a few seconds, hurts any tank on it (its owner's too), sets it burning and is avoided by the AI. The design already plans more things like it: **mines** and **smoke clouds** (weapons design, deployables).

None of the existing entities fits:
- A `Projectile` moves, sweeps for hits and is removed when it lands or expires. A patch never moves, never collides and reacts to what is *on* it.
- A `Prop` is cover: it has a physics body, blocks shots, tanks and line of sight, and is part of the nav grid.
- Keeping patches as plain data in `Simulation` (not entities) would hide them from snapshots, `World` queries and the render bridge, which all work on entities.

## Decision
Add **`Hazard extends Entity`** (`src/sim/hazards/Hazard.ts`): a position, the patch's numbers (`FirePatchDef`: radius, seconds, damage per second), the burn it sets, its owner and seconds left. It is in snapshots like every entity.

- **No physics body.** `PhysicsBridge.createBody` returns nothing for it, so tanks drive through and shots fly over.
- **Rules live in `Simulation`,** like every other system (rule 7 keeps behavior out of entities): `burnPatches` each tick before `burnVehicles` damages each tank on any patch once (no stacking), credited to the owner, ignites it and burns the patches down; `landFuel` lights or refreshes patches.
- **AI:** `WorldQueries.findPath` adds path cost near patches (`FIRE_AVOIDANCE`), as it does near other tanks. Controllers still see the world only through `SimQueries`.
- **Render:** `RenderBridge` gives each a `HazardView` (an empty node: every entity needs a view); `Renderer` batches all patches into one particle system and one thin-instanced glow mesh per frame.

For now `Hazard` is the fire patch only. Mines and smoke will widen it then (a `kind`, or a def with the behavior's data), decided when they're built.

## Alternatives considered
- **A non-moving `Projectile`.** No new class, but every projectile path (sweep, impacts, pierce, lifetime, stats) would need "unless it's a patch" checks, and the meaning of `Projectile` would blur.
- **Patches as state inside `Simulation`.** Cheapest, but invisible to snapshots, `World.ofType`, the render bridge and AI queries; each would need a special path.
- **A component on a generic entity (ECS style).** Rejected for the whole project by ADR-0004.

## Consequences
- ➕ Area effects get one home; mines and smoke slot in without touching projectiles or props.
- ➕ Snapshots, determinism tests, `World` queries and the render bridge work unchanged.
- ➖ One more subclass to handle wherever code switches on entity type (`RenderBridge.createView` throws for unknown types, so a missing view fails loudly).
- ➖ Up to 80 patches are 80 entities: fine at this scale, but the per-tick checks are O(tanks × patches).

## Revisit when
Mines or smoke are built (decide how one `Hazard` class carries different behavior), or patch counts make the per-tick checks show up in profiles.
