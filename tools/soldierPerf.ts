/**
 * Soldier model test page (soldier models plan, M1): many copies of one candidate model,
 * each with its own skeleton swinging its legs and arms every frame, under the game's camera
 * angle, sun shadows, bloom and render resolution, so the frame rate is what the game would
 * pay for that many skinned soldiers. Dev only: served by `npm run dev` at
 * /tools/soldier-perf.html, never built. Query: model, lod, parts, n, shadows, walk, r (camera distance).
 */
import '@babylonjs/loaders/glTF';
import {
  ArcRotateCamera,
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  EngineInstrumentation,
  HemisphericLight,
  LoadAssetContainerAsync,
  MeshBuilder,
  Quaternion,
  Scene,
  SceneInstrumentation,
  ShadowGenerator,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';
import type { AbstractMesh, TransformNode } from '@babylonjs/core';
import { createBloom } from '../src/render/bloom';

const MODELS = ['russian', 'ukrainian'] as const;
const LODS = ['full', '8k', '4k'] as const;
const COUNTS = [1, 20, 40, 80, 120, 200] as const;
/** `split`: the model's 9 parts, a draw call each; `joined`: parts sharing a material merged (3). */
const PARTS = ['split', 'joined'] as const;
/** The game's soldier, boots to helmet top (u). */
const SOLDIER_HEIGHT = 0.96;
/** The slice camera preset (`SliceCamera`): 58° up, 34 u away, 0.75 rad field of view. */
const CAMERA = { elevation: (58 * Math.PI) / 180, distance: 34, fov: 0.75 };
const RENDER_SCALE = 1.5;
const SPACING = 1.4;

interface Swing {
  readonly node: TransformNode;
  readonly rest: Quaternion;
  /** The body's left-right axis in this bone's own frame: legs and arms swing about it. */
  readonly axis: Vector3;
  /** Radians of swing at full stride, and whether it only bends one way (knees). */
  readonly amount: number;
  readonly oneWay: boolean;
  /** 0 or π: left and right legs, and arms against legs, swing opposite. */
  readonly offset: number;
}

interface Walker {
  readonly swings: readonly Swing[];
  readonly phase: number;
  readonly pace: number;
}

/** Which bones swing, by Mixamo name part: [name, amount, one way, offset]. */
const SWINGS: readonly (readonly [string, number, boolean, number])[] = [
  ['LeftUpLeg_', 0.45, false, 0],
  ['RightUpLeg_', 0.45, false, Math.PI],
  ['LeftLeg_', 0.7, true, Math.PI / 2],
  ['RightLeg_', 0.7, true, Math.PI * 1.5],
  ['LeftArm_', 0.3, false, Math.PI],
  ['RightArm_', 0.3, false, 0],
  ['Spine1_', 0.05, false, 0],
];

function param<T extends string>(name: string, options: readonly T[], fallback: T): T {
  const value = new URLSearchParams(location.search).get(name);
  return options.find((o) => o === value) ?? fallback;
}

function count(): number {
  const n = Number(new URLSearchParams(location.search).get('n') ?? 80);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.round(n), 400) : 80;
}

function link(label: string, key: string, value: string, on: boolean): string {
  const query = new URLSearchParams(location.search);
  query.set(key, value);
  return `<a class="${on ? 'on' : ''}" href="?${query.toString()}">${label}</a>`;
}

function showLinks(
  model: string,
  lod: string,
  parts: string,
  n: number,
  shadows: boolean,
  walk: boolean,
): void {
  const rows = [
    'model ' + MODELS.map((m) => link(m, 'model', m, m === model)).join(''),
    'triangles ' + LODS.map((l) => link(l, 'lod', l, l === lod)).join(''),
    'parts ' + PARTS.map((p) => link(p, 'parts', p, p === parts)).join(''),
    'soldiers ' + COUNTS.map((c) => link(String(c), 'n', String(c), c === n)).join(''),
    'shadows ' + link('on', 'shadows', 'on', shadows) + link('off', 'shadows', 'off', !shadows),
    'walk ' + link('on', 'walk', 'on', walk) + link('off', 'walk', 'off', !walk),
  ];
  const element = document.getElementById('links');
  if (element) element.innerHTML = rows.join('<br>');
}

function joint(nodes: readonly TransformNode[], part: string): TransformNode | undefined {
  return nodes.find((n) => n.name.includes(part));
}

/** The soldier's left-right axis in world space: from his right hip joint to his left. */
function lateral(nodes: readonly TransformNode[]): Vector3 {
  const left = joint(nodes, 'LeftUpLeg_');
  const right = joint(nodes, 'RightUpLeg_');
  if (!left || !right) return Vector3.Right();
  return left.getAbsolutePosition().subtract(right.getAbsolutePosition()).normalize();
}

function walker(nodes: readonly TransformNode[]): Walker {
  for (const n of nodes) n.computeWorldMatrix(true);
  const side = lateral(nodes);
  const swings: Swing[] = [];
  for (const [part, amount, oneWay, offset] of SWINGS) {
    const node = joint(nodes, part);
    if (!node) continue;
    const rest = (node.rotationQuaternion ?? Quaternion.FromEulerVector(node.rotation)).clone();
    const toLocal = node.getWorldMatrix().clone().invert();
    const axis = Vector3.TransformNormal(side, toLocal).normalize();
    swings.push({ node, rest, axis, amount, oneWay, offset });
  }
  return { swings, phase: Math.random() * Math.PI * 2, pace: 7 + Math.random() * 2 };
}

function stride(w: Walker, seconds: number): void {
  for (const s of w.swings) {
    const wave = Math.sin(seconds * w.pace + w.phase + s.offset);
    const angle = s.amount * (s.oneWay ? Math.max(0, wave) : wave);
    const turn = Quaternion.RotationAxis(s.axis, angle);
    s.node.rotationQuaternion = s.rest.multiply(turn);
  }
}

async function main(): Promise<void> {
  const model = param('model', MODELS, 'russian');
  const lod = param('lod', LODS, '8k');
  const n = count();
  const parts = param('parts', PARTS, 'joined');
  const shadows = param('shadows', ['on', 'off'], 'on') === 'on';
  const walk = param('walk', ['on', 'off'], 'on') === 'on';
  showLinks(model, lod, parts, n, shadows, walk);

  const canvas = document.getElementById('view') as HTMLCanvasElement;
  const engine = new Engine(canvas, true, undefined, true);
  engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, RENDER_SCALE));
  const scene = new Scene(engine);
  scene.skipPointerMovePicking = true;
  scene.clearColor = new Color4(0.2, 0.19, 0.17, 1);

  const camera = new ArcRotateCamera(
    'camera',
    -Math.PI / 2,
    Math.PI / 2 - CAMERA.elevation,
    Number(new URLSearchParams(location.search).get('r') ?? CAMERA.distance),
    new Vector3(0, 0.5, 0),
    scene,
  );
  camera.fov = CAMERA.fov;
  camera.lowerRadiusLimit = 1.5;
  camera.wheelDeltaPercentage = 0.02;
  camera.minZ = 0.05;
  camera.attachControl(canvas, true);

  const sky = new HemisphericLight('sky', new Vector3(0, 1, 0), scene);
  // The game's lights (`Renderer.createLights`).
  sky.intensity = 0.55;
  sky.groundColor = new Color3(0.2, 0.2, 0.25);
  const direction = new Vector3(-0.4, -1, 0.6).normalize();
  const sun = new DirectionalLight('sun', direction, scene);
  sun.position = direction.scale(-60);
  sun.intensity = 0.8;
  const shadow = shadows ? new ShadowGenerator(1024, sun) : undefined;
  if (shadow) {
    shadow.usePercentageCloserFiltering = true;
    shadow.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
    shadow.bias = 0.004;
    shadow.normalBias = 0.02;
  }

  const ground = MeshBuilder.CreateGround('ground', { width: 80, height: 80 }, scene);
  const groundMaterial = new StandardMaterial('ground', scene);
  groundMaterial.diffuseColor = new Color3(0.52, 0.47, 0.39);
  groundMaterial.specularColor = Color3.Black();
  ground.material = groundMaterial;
  ground.receiveShadows = true;

  const container = await LoadAssetContainerAsync(
    `/models/candidates/${model}_${lod}${parts === 'joined' ? '_joined' : ''}.glb`,
    scene,
  );
  const columns = Math.ceil(Math.sqrt(n * 1.6));
  const walkers: Walker[] = [];
  let scale = 1;
  let soldierTriangles = 0;
  for (let i = 0; i < n; i++) {
    const copy = container.instantiateModelsToScene((name) => name, false, {
      doNotInstantiate: true,
    });
    const root = copy.rootNodes[0] as TransformNode;
    if (i === 0) {
      const { min, max } = root.getHierarchyBoundingVectors(true);
      scale = SOLDIER_HEIGHT / (max.y - min.y);
    }
    root.scaling.scaleInPlace(scale);
    const column = i % columns;
    const row = Math.floor(i / columns);
    root.position = new Vector3(
      (column - (columns - 1) / 2) * SPACING,
      0,
      (row - (Math.ceil(n / columns) - 1) / 2) * SPACING,
    );
    root.rotationQuaternion = null;
    root.rotation.y = Math.PI + (Math.random() - 0.5) * 1.2;
    const meshes: AbstractMesh[] = root.getChildMeshes(false);
    for (const mesh of meshes) {
      shadow?.addShadowCaster(mesh, false);
      if (i === 0) soldierTriangles += (mesh.getTotalIndices() || mesh.getTotalVertices()) / 3;
    }
    walkers.push(walker(root.getChildTransformNodes(false)));
  }
  container.removeAllFromScene();

  createBloom(scene, camera);

  const sceneStats = new SceneInstrumentation(scene);
  sceneStats.captureFrameTime = true;
  const engineStats = new EngineInstrumentation(engine);
  engineStats.captureGPUFrameTime = true;
  const stats = document.getElementById('stats');
  let next = 0;
  const started = performance.now();

  engine.runRenderLoop(() => {
    const seconds = (performance.now() - started) / 1000;
    if (walk) for (const w of walkers) stride(w, seconds);
    scene.render();
    if (stats && seconds > next) {
      next = seconds + 0.5;
      const gpu = engineStats.gpuFrameTimeCounter.lastSecAverage * 1e-6;
      stats.textContent = [
        `fps          ${engine.getFps().toFixed(0)}`,
        `frame (CPU)  ${sceneStats.frameTimeCounter.lastSecAverage.toFixed(2)} ms`,
        `frame (GPU)  ${gpu > 0 ? gpu.toFixed(2) + ' ms' : 'n/a in this browser'}`,
        `draw calls   ${sceneStats.drawCallsCounter.current}`,
        `per soldier  ${Math.round(soldierTriangles)} triangles, ${walkers[0]?.swings.length ?? 0} bones swung`,
        `all soldiers ${Math.round((soldierTriangles * n) / 1000)}k triangles (+ shadow pass)`,
        `drag to orbit, scroll to zoom`,
      ].join('\n');
    }
  });
  window.addEventListener('resize', () => engine.resize());
}

void main();
