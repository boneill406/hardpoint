# Model scripts

How a downloaded soldier becomes a game model ([plan](../../docs/plans/soldier-models.md)). Each script reads one file and writes a new one: the downloads in `art/source/` are never changed (they are read-only, and every script refuses to write there). `art/source/` and the copies in `public/models/candidates/` are gitignored until a model is picked and finished; credits are in [`art/LICENSES.md`](../../art/LICENSES.md).

Blender is scripted from the command line (`/Applications/Blender.app/Contents/MacOS/Blender -b --python <script> -- <args>`). In Claude Code's sandbox it crashes looking for the GPU, so run it outside the sandbox.

| Step | Command | What it does |
|---|---|---|
| 1 | `node tools/models/fixMaterials.mjs in.glb fixed.glb` | The doctortex soldiers mark every material see-through ("blend") and double-sided, so the clothes draw like glass and faces vanish. Makes clothes opaque and the skin and eyes cut-out, and converts the old specular-glossiness materials to metal-roughness |
| 2 | `blender … trim_hidden_skin.py -- fixed.glb trimmed.glb` | Drops meshes with no skeleton (a stray icosphere) and the skin hidden under the clothes (about half of it, ~1.3k triangles) |
| 3 | `blender … lower_arms.py -- trimmed.glb posed.glb` | Lowers the arms 62° out of the T-pose and bakes that in as the rest pose |
| 4 | `npx gltf-transform simplify posed.glb 8k.glb --ratio R --error 0.02` | Reduces triangles (meshoptimizer: keeps texture seams, unlike Blender's Decimate, which tore the camo). R = target ÷ current |
| 5 | `npx gltf-transform resize 8k.glb small.glb --width 1024 --height 1024` | Textures to 1k |
| 6 | `blender … join_by_material.py -- small.glb joined.glb` | Joins the parts that share a material: 9 draw calls a soldier → 3 |

Previews: `render_front_back.py` (front and back, one model per call for a clean frame) and `render_lineup.py` (models side by side: the game camera at game size, close up, and clay with no textures, for the shape alone).

Test page: `npm run dev`, then `/tools/soldier-perf.html` (`tools/soldierPerf.ts`): many copies of a candidate walking under the game's camera, lights, shadows and bloom, with frame times and draw calls. Its walk is a crude swing of seven bones for the per-frame cost only; in the game the model is driven by `gait` and `bodyJoints`.
