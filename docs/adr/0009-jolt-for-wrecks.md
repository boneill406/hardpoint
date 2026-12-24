# ADR-0009: Jolt Physics loads at every start, for wrecks too

- **Status:** Accepted (as part of the approved [wrecks plan](../plans/wrecks.md), W3b)
- **Date:** 2026-12-23
- **Supersedes:** ADR-0008's bullet "fetched in `Renderer.warmUp` only with `?ragdoll=on`". The rest of ADR-0008 stands.

## Context
ADR-0008 put corpses in Jolt Physics, in the render layer, loaded only with `?ragdoll=on`. The wrecks plan (approved by Brendan 2026-12-23) has a vehicle's death move in the same world (W3b): its turret thrown tumbling, torn-off plates bouncing off crates and walls. The plan's cost line already said Jolt would load at every start, in the background. Wrecks are on by default, so their physics can't wait behind a debug option.

## Decision
**Jolt loads at every start, in the background (`Renderer.loadPhysics`), into the same `RagdollWorld`.**
- Without `?ragdoll=on` the game doesn't wait for it, and soldiers still fall keyframed. With it, `warmUp` waits, as before.
- A wreck left before Jolt has loaded, or if it fails to load, lies as W3a lays it (only its hull hops). Nothing else depends on it.
- Thrown parts (`ThrownPart`) are boxes on the corpses' layer: they touch the floor, the walls and the cover standing (a wreck's box there is as high as its slumped deck), never corpses or each other. At rest, or after 8 s, a part leaves the world and keeps its pose.

## Alternatives considered
- **Wreck motion only with `?ragdoll=on`.** No extra download, but the motion Brendan asked for would be off by default.
- **Hand-made motion (keyframed arcs, no physics).** No download, but parts wouldn't react to the cover they hit, which is why Jolt was picked for corpses.

## Consequences
- ➕ Vehicles die in motion by default; corpses and wreck parts share one world and its rules.
- ➖ Every visit downloads 955 KB more (gzipped), in the background, cached after the first time.
- ➖ The first wrecks of a run may come before Jolt has loaded, and lie still.

## Revisit when
The download matters (a slow connection, a mobile build), or parts need to touch each other or corpses.
