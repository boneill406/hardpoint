# Model scripts

How a downloaded soldier becomes a game model ([plan](../../docs/plans/soldier-models.md)). Each script reads one file and writes a new one: the downloads in `art/source/` are never changed (they are read-only, and every script refuses to write there). `art/source/` and the copies in `public/models/candidates/` are gitignored until a model is picked and finished; credits are in [`art/LICENSES.md`](../../art/LICENSES.md).

Blender is scripted from the command line (`/Applications/Blender.app/Contents/MacOS/Blender -b --python <script> -- <args>`). In Claude Code's sandbox it crashes looking for the GPU, so run it outside the sandbox.

**The game's soldier** (`public/models/soldier.json` and `soldier.jpg`, soldier models M2), from the downloads:

| Step | Command | What it does |
|---|---|---|
| 1 | `node tools/models/fixMaterials.mjs russian_soldier.glb fixed.glb` (and the Ukrainian) | The doctortex soldiers mark every material see-through ("blend") and double-sided, so the clothes draw like glass and faces vanish. Makes clothes opaque and the skin and eyes cut-out, and converts the old specular-glossiness materials to metal-roughness |
| 2 | `blender … trim_hidden_skin.py -- fixed.glb trimmed.glb` (both) | Drops meshes with no skeleton (a stray icosphere) and the skin hidden under the clothes (about 1.1k faces); only clothing hides skin, not the eyelashes |
| 3 | `blender … add_carrier.py -- russian_trimmed.glb ukrainian_trimmed.glb carrier.glb` | Paints the Ukrainian's plate carrier, front and back, onto the Russian's jacket (they wear the same jacket mesh): found by its color, cleaned up, painted `CARRIER_COLOR` (dark olive) keeping its stitching |
| 4 | `blender … fit_soldier.py -- carrier.glb posed.glb [previews]` | One mesh for the game: a role per piece (cloth, helmet, skin…), his three textures on one 2048 sheet (the fourth quarter white, for parts colored by vertex), lashes dropped, fingers curled, arms posed onto the rifle and baked, scaled so his hips are at 0.46 u and his soles on the floor. `GOGGLES=down` lowers the goggles over his eyes |
| 5 | `npx gltf-transform simplify posed.glb reduced.glb --ratio 0.54 --error 0.02` | 14k → about 7.7k triangles (meshoptimizer: keeps texture seams, unlike Blender's Decimate, which tore the camo) |
| 6 | `node tools/models/exportSoldier.mjs reduced.glb public/models` | Folds his 50 bones into the game's 14 joints (4 a vertex, heaviest first), turns him into the figure's space (mirrored in x) and writes `soldier.json` and `soldier.jpg`. The game checks the file as it loads (`soldierModel`) |

**Candidates** (M1, for the test page): steps 1 and 2, then `lower_arms.py` (arms 62° down out of the T-pose, baked as the rest pose), simplify as in step 5, `npx gltf-transform resize … --width 1024 --height 1024`, and `join_by_material.py` (parts sharing a material joined: 9 draw calls a soldier → 3).

Previews: `render_front_back.py` (front and back, one model per call for a clean frame) and `render_lineup.py` (models side by side: the game camera at game size, close up, and clay with no textures, for the shape alone).

Pages (`npm run dev`): `/tools/soldier-look.html` (`tools/soldierLook.ts`) shows the game's own figure up close, built in code beside the model, standing, walking, running, kneeling or falling, from any side. `/tools/soldier-perf.html` (`tools/soldierPerf.ts`): many copies of a candidate walking under the game's camera, lights, shadows and bloom, with frame times and draw calls. Its walk is a crude swing of seven bones for the per-frame cost only; in the game the model is driven by `gait` and `bodyJoints`.
