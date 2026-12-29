# Architecture Decision Records

| # | Title | Status |
|---|---|---|
| [0001](0001-co-op-ready-simulation.md) | Co-op-ready simulation, no netcode in the slice | Accepted (rule 5 superseded by 0010) |
| [0002](0002-technology-stack.md) | Technology stack — Babylon.js + Rapier + TypeScript | Accepted (physics row superseded by 0005) |
| [0003](0003-simulation-decoupled-from-rendering.md) | Simulation decoupled from rendering | Accepted |
| [0004](0004-oop-composition-over-ecs.md) | Object-oriented composition instead of an ECS library | Accepted |
| [0005](0005-rapier-2d-physics.md) | Rapier 2D for simulation physics | Accepted |
| [0006](0006-hazard-entity.md) | `Hazard`, a fourth kind of entity | Accepted |
| [0007](0007-playground-on-main.md) | Post-slice content on `main`, behind a playground switch | Accepted |
| [0008](0008-jolt-for-corpses.md) | Jolt Physics for corpses, in the render layer | Accepted (loading bullet superseded by 0009) |
| [0009](0009-jolt-for-wrecks.md) | Jolt Physics loads at every start, for wrecks too | Accepted |
| [0010](0010-lockstep-coop.md) | Lockstep co-op over a home network, through the dev server | Accepted (transport superseded by 0012) |
| [0011](0011-host-scheduled-coop.md) | Host-scheduled co-op, a second way to play 0010's | Accepted |
| [0012](0012-hosted-relay-cloudflare.md) | The game and its co-op relay hosted on Cloudflare | Accepted (deploys by hand superseded by 0013) |
| [0013](0013-deploy-on-merge.md) | Every merge to `main` deploys the hosted game | Accepted |

**Format:** Context → Decision → Alternatives considered → Consequences → Revisit when. Never edit an accepted ADR's decision; supersede it with a new ADR.

**Pending:** asset pipeline (Blender → glTF), level authoring.
