# Plan: soldier models and ragdolls (P9, then P7)

_Approved by Brendan 2026-12-18. Models first, then the ragdoll. Steps in [`design/soldiers.md`](../design/soldiers.md) P7 and P9; this plan says how._

| Step | What | Status |
|---|---|---|
| M1 | Find 3–4 free rigged soldier models (CC0 or CC-BY), with pictures, links and licenses; Brendan picks and downloads | Next |
| M2 | Spike: load the pick, map its bones to ours, one kit on the dummy range beside today's | Not started |
| M3 | Every kit: tints, helmets, cap, packs and tanks as parts on the head and chest; first person | Not started |
| M4 | Guns rebuilt in code, more detail, real proportions | Not started |
| R1 | Ragdoll spike: Rapier 3D, one kind of death, beside today's | Not started |
| R2 | Ragdolls for every death; blasts throw bodies | Not started |

## Decisions (Brendan, 2026-12-18)
- **D1, soldiers:** a free rigged low-poly realistic model (glTF; CC0 or CC-BY, so it may sit in a public repo), not more shapes in code. Not Mixamo: its raw files can't be redistributed.
- **D2, animation stays procedural:** walking, aiming and falls are ours (`gait`, `bodyJoints`, `deaths`, later the ragdoll); the model brings a mesh and a humanoid skeleton, mapped to our 14 joints. Animations that come with it are unused.
- **D3, guns:** built in code (`soldierBody`), with more parts, bevels, sights, slings and magazines, to real proportions, muzzles still at `HOLDS`. Higher-detail guns, and the tanks' and vehicles' weapons, come up later.
- **D4, tools:** `@babylonjs/loaders` (glTF) and `@gltf-transform/cli` (dev: clean and shrink model files) approved; Blender is on Brendan's machine, scripted from the command line (`blender --background --python`) to rescale, reduce, rename bones and export. Brendan downloads the assets; Claude proposes them with links and licenses.
- **D5, order:** models first (M1–M4), then the ragdoll (R1–R2), then gore (P8), which needs bodies that land properly.

## Models (M1–M4)
- **Budget:** about 2–4k triangles a soldier, one material a kit (a tint), so three squads and 40 bodies hold 60 fps.
- **Readable from overhead:** kit colors stay; helmets, the sergeant's cap, packs and fuel bottles are separate small meshes on the head and chest bones, bigger than life if they must be.
- **Files:** under `public/models/` (served as is), with a `LICENSES.md` naming each model, author, source and license (CC-BY credit also goes in the game's credits when there is a screen for it).
- **Code:** a glTF-backed body behind the same `SoldierFigure` interface, so views, deaths and first person don't change; `bodyJoints` drives the mapped bones. The procedural body stays until the new one is approved.
- **Tests:** every bone we drive exists in the mapping; the rest pose stands on the floor; the gun's muzzle lands at `HOLDS` (as today).

## Ragdoll (R1–R2)
- `@dimforge/rapier3d-compat` in the render layer only (approved 2026-12-17): one world per run, the floor, walls, pillars and crates as static shapes from the sim's arena; about 11 capsules a body with joint limits and mass.
- A fall starts from today's keyframes with joint motors holding the pose for 0.2–0.5 s, then lets go. The hit's direction and weapon give the push; blasts throw by distance.
- Fixed 60 Hz steps, drawn between; settled bodies sleep; at most about 12 simulating at once.
- **Tests:** every death rests on the floor within 2 cm and inside nothing; the same at 30, 60 and 144 fps; 15 active ragdolls step in under 1 ms.
