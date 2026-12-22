# Plan: soldier models and ragdolls (P9, then P7)

_Approved by Brendan 2026-12-18. Models first, then the ragdoll. Steps in [`design/soldiers.md`](../design/soldiers.md) P7 and P9; this plan says how._

| Step | What | Status |
|---|---|---|
| M1 | Find free rigged soldier models (CC0 or CC-BY); Brendan picks and downloads; measure cost | Done 2026-12-21: doctortex's "Russian Soldier" (CC BY), 8k triangles |
| M2 | Spike: the pick as one mesh, its bones mapped to ours, one kit on the dummy range beside today's | Done 2026-12-21: riflemen, `?body=model` or `both`; D8 and D9 reversed (D11–D14) |
| M3a | A sheet per side: insurgents in the Ukrainian's tan digital camo with dark gray gear, the player's soldier in the Russian's green; carrier coyote on insurgents, dark olive on the player | Done 2026-12-21 (D15, D16) |
| M3b | Every kit wears the model, by default: a second mesh for the rocket grip; the machine gunner, rocket man and flamer marked by a tinted helmet and the code body's pack or fuel bottles | Done 2026-12-21 (D17–D19) |
| M3c | Elbows and wrists: one mesh for every kit, his arms bent at run time to each gun's grips; the elbows hinge and the arms' twist is spread along them (no pinch) | Done 2026-12-22 (D25–D28) |
| M3d | First person's arms: forearms and gloves in view | After the ragdoll |
| M3e | The sergeant's mark: a radio pack and whip antenna | After the ragdoll |
| M4 | The soldiers' guns from r2detta's low-poly weapon pack (Brendan's download, not built in code as first planned), each at its true size in his hands; a pistol grip; every finger rigged and wrapped round the grip | Done 2026-12-21 (D20–D24) |
| R1 | Ragdoll spike: Rapier 3D, one kind of death, beside today's | Not started |
| R2 | Ragdolls for every death; blasts throw bodies | Not started |

## Decisions (Brendan, 2026-12-18)
- **D1, soldiers:** a free rigged low-poly realistic model (glTF; CC0 or CC-BY, so it may sit in a public repo), not more shapes in code. Not Mixamo: its raw files can't be redistributed.
- **D2, animation stays procedural:** walking, aiming and falls are ours (`gait`, `bodyJoints`, `deaths`, later the ragdoll); the model brings a mesh and a humanoid skeleton, mapped to our 14 joints. Animations that come with it are unused.
- **D3, guns:** built in code (`soldierBody`), with more parts, bevels, sights, slings and magazines, to real proportions, muzzles still at `HOLDS`. Higher-detail guns, and the tanks' and vehicles' weapons, come up later.
- **D4, tools:** `@babylonjs/loaders` (glTF) and `@gltf-transform/cli` (dev: clean and shrink model files) approved; Blender is on Brendan's machine, scripted from the command line (`blender --background --python`) to rescale, reduce, rename bones and export. Brendan downloads the assets; Claude proposes them with links and licenses.
- **D5, order:** models first (M1–M4), then the ragdoll (R1–R2), then gore (P8), which needs bodies that land properly.

## Decisions (Brendan, 2026-12-21, M1)
- **D6, the model:** doctortex's "Russian Soldier" (Sketchfab, CC BY 4.0; credits in [`art/LICENSES.md`](../../art/LICENSES.md)), over the same author's Ukrainian soldier. Modern regular army; Tripo (AI text-to-3D) was tried first, but its downloads need a paid plan. Neither model carries insignia or anything national; the camo goes with the repaint (D8).
- **D7, 8k triangles a soldier** (the plan said 2–4k), from the test page on Brendan's Mac at 60 fps throughout (T-201):

  | Soldiers (8k, parts joined, shadows on) | Triangles | CPU | GPU | Draw calls |
  |---|---|---|---|---|
  | 20 | 161k | 2.7 ms | 6.2 ms | 126 |
  | 80 | 644k | 4.1 ms | 6.7 ms | 486 |
  | 200 | 1.6M | 11.3 ms | 8.3 ms | 1206 |

  Ten times the triangles cost 2 ms of GPU; what grows is CPU, per soldier: draw calls (3 parts, each drawn again for shadows) and the skeleton. 4k lost the chest straps and pouches up close and saves little.
- **D8, flat colors:** each part one solid color by kit and side, as today, stored on the mesh (vertex colors): no textures, and with the gun merged in, one mesh and one material a soldier, so one draw call and one for its shadow, like today's (3.6–4.3k triangles, 14 bones, 1 mesh).
- **D9, goggles over the eyes:** the model shows eyes in the balaclava's opening; the helmet's goggles come down over them, so faces stay covered.
- **D8 and D9 were reversed in M2** (D11, D12): kept here as decided at the time.
- **D10, fewer bones:** 50 come with it, 24 of them fingers; fingers fold into the hands (about 22 left), and only the joints `bodyJoints` drives move. Bodies that have settled stop updating their skeletons.

## Decisions (Brendan, 2026-12-21, M2)
- **D11, the original camo:** the flat colors (D8) looked worse; the model keeps its own textures, on one sheet (one material, one draw call, as D8 wanted; T-204).
- **D12, his eyes, goggles up:** the balaclava shows his eyes; the goggles stay on the helmet as the model has them. `fit_soldier.py` can still lower them (`GOGGLES=down`), but the helmet's strap stays up.
- **D13, a plate carrier, dark olive:** the Ukrainian's carrier, front and back, is painted onto the Russian's jacket (the two wear the same jacket mesh); dark olive over coyote and dark gray. Its rough spots up close are a follow-up.
- **D13 was changed in M3a** (D15): the insurgents' carrier is coyote; the player's stays dark olive.
- **D14, guns fit the soldier:** his arms are never stretched to a gun; the gun's place and shape change to fit his hands instead. His left hand holds the magazine well (T-203).

## Decisions (Brendan, 2026-12-21, M3a)
- **D15, the carrier by side:** coyote, the Ukrainian's own color (`add_carrier.py`'s default now), on the insurgents; dark olive on the player's soldier.
- **D16, a camo per side:** insurgents wear tan, the player's soldier keeps the Russian's green. Of the two ways tried, recoloring the Russian's own pattern tan and putting the Ukrainian's pattern on, Brendan picked the Ukrainian's (`tools/models/tan_camo.py`, `CAMO=pattern`): his jacket comes over as it is (the same mesh), his trousers' pattern is laid on the Russian's trousers and helmet cover. On the insurgents the olive gear (leg straps, knee pads, holster, gloves, face cover, goggle strap) is dark gray. One mesh, one sheet per side (`soldier.jpg`, `soldier_insurgent.jpg`; T-205).

## Decisions (Brendan, 2026-12-21, M3b)
- **D17, the model for everyone:** every soldier, both sides and every kit, wears the model by default; `?body=shapes` brings back the body built in code, `both` shows the two side by side.
- **D18, kit marks:** Brendan picked packs and a helmet band in the kit's color. The packs and fuel bottles are the code body's, set 3 cm further back to clear the plate carrier. The band was built (a strip round the helmet under the goggle strap) but could not be seen from the game's camera: from above and in front the helmet's crown and lip hide it. So the helmet itself is tinted in the kit's color, over the camo, which reads as the code body's colored helmet does (T-207). Brendan to confirm in play.
- **D19, the sergeant:** no mark for now: on the model he looks like a rifleman but for his submachine gun.

## Decisions (Brendan, 2026-12-21, M4)
- **D20, which guns:** insurgents carry the AK47 (riflemen), the M60 (machine gunners) and a Glock 17 (the sergeant); the player's side the M16A4, the M249 and the FN2000. The rocket tube and flamer stay built in code: the pack has neither. The sergeant's shots are unchanged (a submachine gun's bursts from a pistol: a machine pistol).
- **D21, real finishes:** black steel, wood stock and handguard on the AK, black and flat dark earth polymer; the pack's own shade of each part is kept as a tone on its finish so parts read apart (Brendan found them flat).
- **D22, about 1,200 triangles a gun, measured:** a lossless cleanup brings them to 384–1,456 (T-208).
- **D23, hands on the gun:** the right hand on the pistol grip, the left on the handguard (Brendan), which D14's square stance could not reach: he stands bladed, his chest turned 30° and his left shoulder forward. The guns are their true size against him (0.5 u a meter); the machine guns' and sergeant's holds come in to where those guns end (T-211). Supersedes D14's left hand on the magazine well.
- **D24, fingers:** the download's hand is rigged as a mitten; every finger gets its own three bones (Brendan) and wraps the grip instead of closing into a fist (T-210).

## Decisions (2026-12-22, M3c; planned with Brendan, approved as proposed)
- **D25, elbows that hinge:** "the elbows look pretty weird, like the point at which a long balloon for balloon animals is twisted"; "the elbow is still messed up and the upper arm is all weird still" (Brendan). The bake had turned the whole palm turn on the forearm bone. Now each elbow only hinges, and each arm's twist is spread over eight twist bones on the upper arm and eight on the forearm, as a real arm's is (T-212).
- **D26, arms bent at run time:** one mesh, the rifle bake, for every kit; the rocket and pistol meshes go. The game solves each arm once per soldier (`armReach`): the elbow out toward a hint, the hand turned about the forearm to a palm, the wrist bent toward a grip, the fist closed on its mark (T-213). Supersedes the baked grips of D17 (rocket) and D23 (pistol); the bladed stance stays.
- **D27, wrists (Brendan asked for them in M4):** "the hand positioning is still weird on the guns" (Brendan). The wrist bends up to 35°, so each hand's knuckles lie along what it holds and its fingers curl round it: the left hand palm up under each handguard and tube, knuckles along the barrel; both hands round the pistol's raked grip, the left over the right's fingers; the rocket man's right fist round the tube's grip. The left hand's place on each gun is picked by eye (`gunModels` `support`).
- **D28, the sergeant's reach:** his hold 0.34 → 0.33 u, so his arms reach the pistol at its true size (T-211). The support arm is nearly straight on the AK (165°): the guns sit about 7 cm (u) forward of a shouldered rifle's place; moving them back is a change to the sim's holds, left for Brendan to call (dev log follow-up).

## Models (M1–M4)
- **Budget:** about 8k triangles a soldier (D7), one mesh and one material (D11), so three squads and 40 bodies hold 60 fps.
- **Readable from overhead:** kit colors stay; helmets, the sergeant's cap, packs and fuel bottles are separate small meshes on the head and chest bones, bigger than life if they must be.
- **Files:** the downloads in `art/source/` (read-only, gitignored), finished models under `public/models/` (served as is), credits in `art/LICENSES.md` (CC-BY credit also goes in the game's credits when there is a screen for it). The steps from one to the other are scripts in [`tools/models/`](../../tools/models/README.md); the test page `tools/soldier-perf.html` measures a candidate's cost.
- **Code:** a glTF-backed body behind the same `SoldierFigure` interface, so views, deaths and first person don't change; `bodyJoints` drives the mapped bones. The procedural body stays until the new one is approved.
- **Tests:** every bone we drive exists in the mapping; the rest pose stands on the floor; the gun's muzzle lands at `HOLDS` (as today).

## Ragdoll (R1–R2)
- `@dimforge/rapier3d-compat` in the render layer only (approved 2026-12-17): one world per run, the floor, walls, pillars and crates as static shapes from the sim's arena; about 11 capsules a body with joint limits and mass.
- A fall starts from today's keyframes with joint motors holding the pose for 0.2–0.5 s, then lets go. The hit's direction and weapon give the push; blasts throw by distance.
- Fixed 60 Hz steps, drawn between; settled bodies sleep; at most about 12 simulating at once.
- **Tests:** every death rests on the floor within 2 cm and inside nothing; the same at 30, 60 and 144 fps; 15 active ragdolls step in under 1 ms.
