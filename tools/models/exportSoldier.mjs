// node tools/models/exportSoldier.mjs <reduced.glb> <out dir> [sheet name | -] [model name]
// The game's soldier from a posed, reduced one (fit_soldier.py, then gltf-transform simplify):
// soldier.json (his mesh in the game's space, tied to the game's 18 joints) and soldier.jpg (his
// texture sheet; or [sheet name], such as soldier_insurgent.jpg: each side's sheet, on the same
// mesh; `-` for none), or [model name] (another pose of him, on the same sheets; every kit has
// used the one rifle pose since M3c). The skeleton he came with is folded into ours: every Mixamo bone counts as the
// joint of ours it moves with (fingers with the hand, toes with the foot), so `SoldierFigure` drives
// him exactly as it drives the soldier built in code.
/* global process, console */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';

const JOINTS = [
  'body',
  'pelvis',
  'chest',
  'arms',
  'head',
  'thigh-left',
  'shin-left',
  'foot-left',
  'thigh-right',
  'shin-right',
  'foot-right',
  'arm-left',
  'arm-right',
  'forearm-left',
  'hand-left',
  'forearm-right',
  'hand-right',
  'gun',
];
/** At most this many joints move one vertex (the game's `numBoneInfluencers`). */
const INFLUENCES = 4;
/** Weights smaller than this are dropped, and the rest scaled back up to 1. */
const LEAST = 0.02;

const [src, outDir, sheet = 'soldier.jpg', modelName = 'soldier.json'] = process.argv.slice(2);
if (src === undefined || outDir === undefined || outDir.includes('/art/source')) {
  throw new Error(
    'usage: exportSoldier.mjs <reduced.glb> <out dir> [sheet name | -] [model name]; never into art/source',
  );
}

/** Which of our joints a Mixamo bone moves with. Left is his left: -x in the game. */
function jointOf(name) {
  const bone = name.replace(/^mixamorig:/, '').replace(/_\d+$/, '');
  if (bone === '_rootJoint' || bone === 'Hips') return 'pelvis';
  if (/^Spine\d?$/.test(bone) || /^(Left|Right)Shoulder$/.test(bone)) return 'chest';
  if (/^(Neck|Head|HeadTop_End)$/.test(bone)) return 'head';
  const side = bone.match(/^(Left|Right)(.+)$/);
  if (side === null) throw new Error(`no joint for bone ${name}`);
  const [, which, part] = side;
  const s = which.toLowerCase();
  if (part === 'UpLeg') return `thigh-${s}`;
  if (part === 'Leg') return `shin-${s}`;
  if (/^(Foot|ToeBase|Toe_End)$/.test(part)) return `foot-${s}`;
  // Each arm's twist bones (fit_soldier.py, T-212) go with the bone they spread the twist of.
  if (/^Arm(Twist\d+)?$/.test(part)) return `arm-${s}`;
  if (/^ForeArm(Twist\d+)?$/.test(part)) return `forearm-${s}`;
  // The hand and every finger: the fingers keep the curl they were baked in (fit_soldier.py).
  if (/^Hand/.test(part)) return `hand-${s}`;
  throw new Error(`no joint for bone ${name}`);
}

/** Column-major 4×4 product, as glTF stores matrices. */
function multiply(a, b) {
  const out = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      for (let k = 0; k < 4; k++) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
    }
  }
  return out;
}

function transform(m, [x, y, z], w = 1) {
  return [0, 1, 2].map((r) => m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r] * w);
}

const round = (digits) => (v) => Number(v.toFixed(digits));

const doc = await new NodeIO().read(src);
const root = doc.getRoot();
const { scale, lift, roles, arms } = root.listScenes()[0].getExtras().game;
if (arms === undefined) throw new Error('no arms in the extras: run fit_soldier.py again');
const node = root.listNodes().find((n) => n.getMesh() !== null && n.getSkin() !== null);
const skin = node.getSkin();
const [primitive, ...others] = node.getMesh().listPrimitives();
if (others.length > 0) throw new Error('expected one primitive: one mesh, one material');

// A skinned vertex is placed by its joints alone (the node's own transform doesn't count): at
// rest, every joint's world matrix times its inverse bind matrix is the same, the bind pose.
const ibm = skin.getInverseBindMatrices().getArray();
const bind = skin
  .listJoints()
  .map((joint, j) =>
    multiply(joint.getWorldMatrix(), Array.from(ibm.subarray(j * 16, j * 16 + 16))),
  );
const ours = skin.listJoints().map((joint) => JOINTS.indexOf(jointOf(joint.getName())));

const attribute = (name) => primitive.getAttribute(name);
const positions = attribute('POSITION');
const normals = attribute('NORMAL');
const uvs = attribute('TEXCOORD_0');
const joints = attribute('JOINTS_0');
const weights = attribute('WEIGHTS_0');
const role = attribute('_ROLE');
const count = positions.getCount();

const out = {
  positions: [],
  normals: [],
  uvs: [],
  vertexRoles: [],
  vertexJoints: [],
  vertexWeights: [],
  indices: [],
};
for (let v = 0; v < count; v++) {
  // His bones' weights summed per joint of ours, the heaviest first.
  const sums = new Map();
  const js = joints.getElement(v, []);
  const ws = weights.getElement(v, []);
  js.forEach((j, k) => sums.set(ours[j], (sums.get(ours[j]) ?? 0) + ws[k]));
  const kept = [...sums]
    .filter(([, w]) => w >= LEAST)
    .sort((a, b) => b[1] - a[1])
    .slice(0, INFLUENCES);
  const total = kept.reduce((t, [, w]) => t + w, 0);
  const heaviest = js[ws.indexOf(Math.max(...ws))];
  // glTF space → the game's: his size, his hips at the game's height, and mirrored in x (the
  // figure faces +z with x to his right; glTF faces +z with x to his left).
  const [gx, gy, gz] = transform(bind[heaviest], positions.getElement(v, []));
  out.positions.push(-gx * scale, gy * scale + lift, gz * scale);
  const n = transform(bind[heaviest], normals.getElement(v, []), 0);
  const length = Math.hypot(...n);
  out.normals.push(-n[0] / length, n[1] / length, n[2] / length);
  out.uvs.push(...uvs.getElement(v, []));
  out.vertexRoles.push(Math.round(role.getScalar(v)));
  for (let k = 0; k < INFLUENCES; k++) {
    out.vertexJoints.push(kept[k]?.[0] ?? 0);
    out.vertexWeights.push(kept[k] === undefined ? 0 : kept[k][1] / total);
  }
}
// Triangles keep their order: glTF is right-handed and Babylon left-handed, so the mirror in x
// is what keeps their front faces in front (flipping them as well showed his insides).
const indices = primitive.getIndices().getArray();
out.indices.push(...indices);

// Each hand's middle as he holds the gun (the glove's vertices on that hand): where his fist closes.
const gloves = roles.indexOf('gloves');
function fistOf(side) {
  const joint = JOINTS.indexOf(`hand-${side}`);
  const sum = [0, 0, 0];
  let n = 0;
  for (let v = 0; v < count; v++) {
    if (out.vertexRoles[v] !== gloves || out.vertexJoints[v * INFLUENCES] !== joint) continue;
    for (let k = 0; k < 3; k++) sum[k] += out.positions[v * 3 + k];
    n++;
  }
  if (n === 0) throw new Error(`no glove on the ${side} hand`);
  return sum.map((c) => Number((c / n).toFixed(5)));
}
const armsOut = Object.fromEntries(
  ['left', 'right'].map((side) => [side, { ...arms[side], fist: fistOf(side) }]),
);

const file = {
  about:
    '"Russian Soldier" (https://skfb.ly/ot9wx) by doctortex, CC BY 4.0, with the plate carrier of his "Ukrainian Soldier" (https://skfb.ly/ot9Ny); posed and reduced for Hardpoint by tools/models. Credits: art/LICENSES.md',
  joints: JOINTS,
  roles,
  // His arms' joints as the mesh was baked (the rifle grip), and each palm's way and fist's middle.
  arms: armsOut,
  // The texture sheet's blank (white) quarter, for parts colored by vertex: glTF's uv, v down.
  blank: [0.75, 0.25],
  positions: out.positions.map(round(4)),
  normals: out.normals.map(round(3)),
  uvs: out.uvs.map(round(4)),
  vertexRoles: out.vertexRoles,
  vertexJoints: out.vertexJoints,
  vertexWeights: out.vertexWeights.map(round(3)),
  indices: out.indices,
};
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, modelName), JSON.stringify(file));
const texture = primitive.getMaterial().getBaseColorTexture();
if (texture.getMimeType() !== 'image/jpeg')
  throw new Error('expected a JPEG texture sheet (fit_soldier.py)');
if (sheet !== '-') writeFileSync(join(outDir, sheet), texture.getImage());

const ys = file.positions.filter((_, i) => i % 3 === 1);
console.log(
  'vertices',
  count,
  'triangles',
  indices.length / 3,
  'height',
  Math.min(...ys).toFixed(4),
  'to',
  Math.max(...ys).toFixed(4),
);
for (const name of [
  'mixamorig:LeftUpLeg',
  'mixamorig:LeftLeg',
  'mixamorig:LeftFoot',
  'mixamorig:LeftArm',
  'mixamorig:Neck',
]) {
  const joint = skin.listJoints().find((j) => j.getName().startsWith(name + '_'));
  const [x, y, z] = transform(joint.getWorldMatrix(), [0, 0, 0]);
  console.log(
    'joint',
    name.slice(10),
    [-x * scale, y * scale + lift, z * scale].map((n) => n.toFixed(4)).join(' '),
  );
}
