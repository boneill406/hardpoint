// node tools/models/fixMaterials.mjs <in.glb> <out.glb>
// Copy of a downloaded soldier with sane materials: spec-gloss converted to metal-rough,
// clothes opaque, the skin/eyes material alpha-tested. Never writes the source.
/* global process, console */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { metalRough } from '@gltf-transform/functions';
const [src, dst] = process.argv.slice(2);
if (src === dst || dst.includes('/art/source/')) throw new Error('never overwrite the source');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
await doc.transform(metalRough());
for (const m of doc.getRoot().listMaterials()) {
  const skin = m.getName().startsWith('PackedMaterial0');
  m.setAlphaMode(skin ? 'MASK' : 'OPAQUE');
  if (skin) m.setAlphaCutoff(0.5);
  m.setDoubleSided(false);
  console.log(
    'MAT',
    m.getName(),
    m.getAlphaMode(),
    'metal',
    m.getMetallicFactor(),
    'rough',
    m.getRoughnessFactor(),
  );
}
await io.write(dst, doc);
