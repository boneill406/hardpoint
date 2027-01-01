/**
 * Soldier close-up page (soldier models plan, M2): the game's own `SoldierFigure`, built in code
 * and as the model, side by side under the game's lights, standing, walking, running or falling.
 * Drag to turn the camera, scroll to zoom. Dev only: `npm run dev`, then /tools/soldier-look.html.
 * Query: pose (stand, walk, run, crouch, fall), cam (front, back, side, three, top), side (insurgent, player),
 * kit (rifle, sergeant, machine-gun, rocket, flamer), r (camera distance), x and y (what it looks at).
 * Falling (pose=fall): seed (which fall), push (the way the shot pushes him, rad), ragdoll=on (limp
 * into the physics, ragdoll plan R1b), count (that many model soldiers in a row, seeds counting up),
 * cover=crate|pillar (a block behind them to fall against), at (seconds: the falls and physics stop there),
 * cause (shot, shell, blast, run-over, burned: how they die; default shot), near (a blast's center this far
 * behind him, u, of its 2.5 u reach; ragdoll plan R2), speed (u/s of what ran him down).
 */
import {
  ArcRotateCamera,
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  HemisphericLight,
  MeshBuilder,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import { RagdollWorld } from '../src/render/ragdoll/RagdollWorld';
import { DEATH_CAUSES } from '../src/render/views/infantry/deaths';
import { SoldierFigure } from '../src/render/views/infantry/SoldierFigure';
import { stepSoldier, standingAt } from '../src/render/views/infantry/soldierMotion';
import { loadSoldierModels, soldierTexture } from '../src/render/views/infantry/soldierModel';
import { Arena } from '../src/sim/arena/Arena';
import { Prop, type PropKind } from '../src/sim/arena/Prop';
import { EventBus } from '../src/sim/core/EventBus';
import type { SimEvents } from '../src/sim/core/SimEvents';
import { World } from '../src/sim/core/World';
import { PROP_HEIGHT, SLICE_ARENA } from '../src/sim/defs/arenas';
import { SOLDIER_KITS } from '../src/sim/defs/playerSoldier';
import { Vec2 } from '../src/sim/core/Vec2';
import type { Faction } from '../src/sim/vehicles/Faction';

const POSES = ['stand', 'walk', 'run', 'crouch', 'fall'] as const;
type Pose = (typeof POSES)[number];
const CAMS = ['front', 'back', 'side', 'three', 'top'] as const;
const SIDES: readonly Faction[] = ['insurgent', 'player'];
/** Camera heading (rad, about the vertical) and height angle for each view. */
const VIEWS: Readonly<Record<(typeof CAMS)[number], readonly [number, number]>> = {
  front: [Math.PI / 2, 1.45],
  back: [-Math.PI / 2, 1.45],
  side: [0, 1.45],
  three: [Math.PI / 4, 1.2],
  top: [Math.PI / 2, 0.55],
};
const SPEEDS: Readonly<Record<Pose, number>> = {
  stand: 0,
  walk: 1.4,
  run: 3.2,
  crouch: 1,
  fall: 0,
};
/** How far apart (u) the two soldiers stand. */
const APART = 0.7;
/** How far apart (u) a row of soldiers stands (`count`): room for each to lie. */
const ROW_APART = 1.3;
/** Cover behind them (`cover`): how far behind (u, center) and its size. */
const COVER = { behind: 1.1, depth: 0.8 } as const;
const COVERS: readonly PropKind[] = ['crate', 'pillar'];

function param<T extends string>(name: string, options: readonly T[], fallback: T): T {
  const value = new URLSearchParams(location.search).get(name);
  return options.find((o) => o === value) ?? fallback;
}

function links(): string {
  const query = new URLSearchParams(location.search);
  const row = (key: string, options: readonly string[], current: string): string =>
    options
      .map((option) => {
        const next = new URLSearchParams(query);
        next.set(key, option);
        const on = option === current ? ' class="on"' : '';
        return `<a${on} href="?${next.toString()}">${option}</a>`;
      })
      .join(' ');
  return [
    `pose: ${row('pose', POSES, param('pose', POSES, 'stand'))}`,
    `camera: ${row('cam', CAMS, param('cam', CAMS, 'three'))}`,
    `side: ${row('side', SIDES, param('side', SIDES, 'insurgent'))}`,
    `kit: ${row('kit', SOLDIER_KITS, param('kit', SOLDIER_KITS, 'rifle'))}`,
    'the model wears the camo; the other is built in code',
  ].join('<br>');
}

/** One soldier, walking on the spot (his feet go through the stride, he stays put). */
class Stand {
  private pose = standingAt(Vec2.ZERO, 0);
  private walked = 0;

  constructor(
    readonly figure: SoldierFigure,
    private readonly x: number,
  ) {
    figure.root.position.x = x;
  }

  step(pose: Pose, seconds: number): void {
    if (pose === 'fall') {
      return;
    }
    this.walked += SPEEDS[pose] * seconds;
    // He walks along z; the root is moved back so he stays in view.
    this.pose = stepSoldier(this.pose, new Vec2(0, this.walked), 0, false, false, seconds);
    this.figure.pose(this.pose);
    this.figure.root.position.set(this.x, this.figure.root.position.y, 0);
  }
}

async function start(): Promise<void> {
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  document.getElementById('links')!.innerHTML = links();
  const engine = new Engine(canvas, true, undefined, true);
  engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 2));
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.42, 0.42, 0.4, 1);
  const sky = new HemisphericLight('sky', new Vector3(0, 1, 0), scene);
  sky.intensity = 0.55;
  const sun = new DirectionalLight('sun', new Vector3(-0.4, -1, 0.6), scene);
  sun.intensity = 0.8;
  sun.position = new Vector3(4, 10, -6);
  const shadows = new ShadowGenerator(1024, sun);
  shadows.usePercentageCloserFiltering = true;
  const floor = MeshBuilder.CreateGround('floor', { width: 16, height: 16 }, scene);
  const floorLook = new StandardMaterial('floor', scene);
  floorLook.diffuseColor = new Color3(0.36, 0.35, 0.31);
  floorLook.specularColor = Color3.Black();
  floor.material = floorLook;
  floor.receiveShadows = true;

  const query = new URLSearchParams(location.search);
  // `a` and `b` turn the camera to any heading and height (rad), for close looks at his hands.
  const [viewHeading, viewHeight] = VIEWS[param('cam', CAMS, 'three')];
  const heading = Number(query.get('a') ?? viewHeading);
  const height = Number(query.get('b') ?? viewHeight);
  const distance = Number(query.get('r') ?? 2.6);
  const at = new Vector3(
    Number(query.get('x') ?? 0),
    Number(query.get('y') ?? 0.5),
    Number(query.get('z') ?? 0),
  );
  const camera = new ArcRotateCamera('camera', heading, height, distance, at, scene);
  camera.minZ = 0.05;
  camera.wheelPrecision = 80;
  camera.attachControl(canvas, true);

  const models = await loadSoldierModels();
  const side = param('side', SIDES, 'insurgent');
  const kit = param('kit', SOLDIER_KITS, 'rifle');
  const root = new TransformNode('soldiers', scene);
  const made = (name: string, withModel: boolean): SoldierFigure => {
    const material = new StandardMaterial(name, scene);
    material.specularColor = Color3.Black();
    const figure = new SoldierFigure(
      scene,
      name,
      side,
      kit,
      material,
      root,
      withModel ? models : undefined,
    );
    if (figure.textured) {
      material.diffuseTexture = soldierTexture(scene, side);
    }
    for (const mesh of figure.root.getChildMeshes()) {
      shadows.addShadowCaster(mesh);
    }
    return figure;
  };
  const count = Math.max(0, Math.floor(Number(query.get('count') ?? 0)));
  const stands =
    count > 0
      ? Array.from(
          { length: count },
          (_, i) => new Stand(made(`model-${i}`, true), (i - (count - 1) / 2) * ROW_APART),
        )
      : [new Stand(made('shapes', false), -APART / 2), new Stand(made('model', true), APART / 2)];
  const pose = param('pose', POSES, 'stand');
  for (const stand of stands) {
    stand.step('stand', 1 / 60);
  }
  const width = count > 0 ? count * ROW_APART : 2 * APART;
  const ragdoll = query.get('ragdoll') === 'on' ? await ragdollWorld(scene, width) : undefined;
  if (pose === 'fall') {
    const seed = Number(query.get('seed') ?? 0);
    const push = Number(query.get('push') ?? Math.PI);
    const cause = DEATH_CAUSES.find((name) => name === query.get('cause')) ?? 'shot';
    const away = Vec2.fromHeading(push);
    const near = Number(query.get('near') ?? 0.3);
    const speed = Number(query.get('speed') ?? 5);
    stands.forEach((stand, i) => {
      const { x, z } = stand.figure.root.getAbsolutePosition();
      const at = new Vec2(x, z);
      stand.figure.fall({
        cause,
        push,
        seed: seed + i,
        blast: { center: at.sub(away.scale(near)), radius: 2.5 },
        runBy: away.scale(speed),
        ...(ragdoll?.causes.includes(cause) === true ? { ragdoll } : {}),
      });
    });
  }
  // `at`: the physics runs that long up front, then stops, so a still picture catches the fall.
  const stopAt = query.get('at');
  if (stopAt !== null) {
    // The falls advance on the frame's time: run them at 60 fps up front, undrawn.
    let frame = 1000 / 60;
    engine.getDeltaTime = (): number => frame;
    for (let t = 0; t < Number(stopAt); t += 1 / 60) {
      ragdoll?.step(1 / 60);
      for (const stand of stands) {
        stand.figure.advance(1 / 60);
      }
    }
    // Then held there: no time passes for them.
    frame = 0;
  }
  let frames = 0;
  engine.runRenderLoop(() => {
    const seconds = Math.min(engine.getDeltaTime() / 1000, 0.1);
    for (const stand of stands) {
      stand.step(pose, seconds);
    }
    if (stopAt === null) {
      ragdoll?.step(seconds);
      for (const stand of stands) {
        stand.figure.advance(seconds);
      }
    }
    scene.render();
    // For screenshot scripts: the page is drawn.
    frames += 1;
    if (frames === 10) {
      document.body.dataset.ready = 'yes';
    }
  });
  window.addEventListener('resize', () => engine.resize());
}

/**
 * The physics the dead fall in, with cover behind the soldiers if `cover` asks
 * (drawn as a gray block): a crate or a pillar `width` wide.
 */
async function ragdollWorld(scene: Scene, width: number): Promise<RagdollWorld> {
  const arena = new Arena(SLICE_ARENA);
  const physics = await RagdollWorld.load(arena);
  const kind = param('cover', COVERS, 'crate');
  if (new URLSearchParams(location.search).get('cover') === null) {
    return physics;
  }
  const world = new World(new EventBus<SimEvents>());
  const at = new Vec2(0, -COVER.behind);
  const prop = new Prop({ position: at, heading: 0 }, kind, { width, depth: COVER.depth }, false);
  world.add(prop);
  physics.syncProps(world.all());
  const height = PROP_HEIGHT[kind];
  const block = MeshBuilder.CreateBox('cover', { width, depth: COVER.depth, height }, scene);
  block.position.set(at.x, height / 2, at.z);
  const look = new StandardMaterial('cover', scene);
  look.diffuseColor = new Color3(0.55, 0.53, 0.48);
  look.specularColor = Color3.Black();
  block.material = look;
  return physics;
}

void start();
