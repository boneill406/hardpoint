# Architecture Decision Records

| # | Title | Status |
|---|---|---|
| [0001](0001-co-op-ready-simulation.md) | Co-op-ready simulation, no netcode in the slice | Accepted |
| [0002](0002-technology-stack.md) | Technology stack — Babylon.js + Rapier + TypeScript | Accepted (physics row superseded by 0005) |
| [0003](0003-simulation-decoupled-from-rendering.md) | Simulation decoupled from rendering | Accepted |
| [0004](0004-oop-composition-over-ecs.md) | Object-oriented composition instead of an ECS library | Accepted |
| [0005](0005-rapier-2d-physics.md) | Rapier 2D for simulation physics | Accepted |
| [0006](0006-hazard-entity.md) | `Hazard`, a fourth kind of entity | Accepted |
| [0007](0007-playground-on-main.md) | Post-slice content on `main`, behind a playground switch | Accepted |
| [0008](0008-jolt-for-corpses.md) | Jolt Physics for corpses, in the render layer | Accepted (loading bullet superseded by 0009) |
| [0009](0009-jolt-for-wrecks.md) | Jolt Physics loads at every start, for wrecks too | Accepted |

**Format:** Context → Decision → Alternatives considered → Consequences → Revisit when. Never edit an accepted ADR's decision; supersede it with a new ADR.

**Pending:** asset pipeline (Blender → glTF), level authoring, co-op networking model.
