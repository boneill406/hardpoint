# ADR-0008: Jolt Physics for corpses, in the render layer

- **Status:** Accepted; its loading bullet superseded by [ADR-0009](0009-jolt-for-wrecks.md) (Jolt loads at every start, for wrecks too)
- **Date:** 2026-12-23
- **Relates to:** ADR-0003 (simulation decoupled from rendering), ADR-0005 (Rapier 2D for simulation physics), [`plans/soldier-models.md`](../plans/soldier-models.md) R1 and R1b

## Context
Soldiers die in hand-made keyframed falls (T-188). Brendan wanted real ragdolls, and approved a second physics engine for corpses only, in the render layer (2026-12-17). Ragdoll R1 (2026-12-22) used Rapier 3D: the hand-made fall led, then the body went limp with joint motors easing toward its last pose. Brendan's verdict: "limbs flail and bend wrong".

Two spikes followed on 2026-12-23. `spike/ragdoll-pure` (Rapier 3D, limp at the hit, no hand-made fall) stopped the flailing. `spike/ragdoll-jolt` did the same in Jolt Physics, whose ragdolls have swing-twist joints (a cone and a twist, as a shoulder or hip turns) and hinges with limits, and which settle and sleep by themselves. Brendan compared the two and picked Jolt: "jolt is the best".

## Decision
**Corpses fall in Jolt Physics (`jolt-physics` 1.1.2, MIT, the WebAssembly build), in the render layer only.** Rapier 3D is removed.
- One `RagdollWorld` per game holds the floor, the arena's walls and the cover standing now as static shapes. A dead soldier is a `Ragdoll` of eleven bodies. Corpses touch only scenery, never each other, the living or tanks.
- The simulation never sees it: ESLint keeps `jolt-physics` out of `src/sim`, which stays 2D and deterministic on Rapier 2D (ADR-0005).
- Jolt loads in its own chunk (3.6 MB, 955 KB gzipped), fetched in `Renderer.warmUp` only with `?ragdoll=on`.
- Shot dead, he goes limp at the hit. Burning, he runs or flails alight first, then goes limp mid-fall carrying its motion (`Fall.limpAt`). Other causes keep their hand-made falls until R2.

## Alternatives considered
- **Keep Rapier 3D** (R1, or the pure spike). Smaller (1.7 MB gzipped) and the same family as the sim's engine. Its joints are generic six-axis joints: limits per axis, which a shoulder's cone fits badly, and its sleep dropped contacts with the floor when forced on corpses (T-217). The pure version looked better than R1, but worse than Jolt side by side.
- **Ammo.js / Bullet, Havok.** Bullet's JavaScript build is unmaintained. Havok (Babylon's own plugin) is free but proprietary, and would put corpses in Babylon's scene physics, which the render layer otherwise doesn't use.
- **Keep keyframed deaths only** (T-188). No dependency, but bodies don't react to cover, and Brendan wants ragdolls.

## Consequences
- ➕ Joints shaped like a man's: limbs stay at believable angles, and most corpses rest within about 1.5 s.
- ➕ Wrecks' deaths (P11b) can use the same world.
- ➖ Still a big optional download: 3.6 MB, 955 KB gzipped (Rapier 3D's was 1.7 MB gzipped), and a build warning that Vite externalized `node:module` (harmless: Jolt checks for Node at startup).
- ➖ A second physics engine with its own API and memory rules: Jolt hands back shared temporaries (body ids) that must be copied, and objects made with `new` must be freed with `jolt.destroy` (T-221).
- ➖ Deaths are less art-directed: physics decides how each shot man lies.

## Revisit when
Ragdolls go on by default (frame rate with a wave of squads on an M1 MacBook Air), R2 brings blasts that throw bodies, or the wrecks (P11b) need tank parts in the same world.
