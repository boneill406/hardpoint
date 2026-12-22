/**
 * Soldier close-up page (soldier models plan, M2): the game's own `SoldierFigure`, built in code
 * and as the model, side by side under the game's lights, standing, walking, running or falling.
 * Drag to turn the camera, scroll to zoom. Dev only: `npm run dev`, then /tools/soldier-look.html.
 * Query: pose (stand, walk, run, crouch, fall), cam (front, back, side, three, top), side (insurgent, player),
 * kit (rifle, sergeant, machine-gun, rocket, flamer), r (camera distance), x and y (what it looks at).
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
import { SoldierFigure } from '../src/render/views/infantry/SoldierFigure';
import { stepSoldier, standingAt } from '../src/render/views/infantry/soldierMotion';
import { loadSoldierModels, soldierTexture } from '../src/render/views/infantry/soldierModel';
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
    this.pose = stepSoldier(this.pose, new Vec2(0, this.walked), 0, false, seconds);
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
  const floor = MeshBuilder.CreateGround('floor', { width: 8, height: 8 }, scene);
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
  const stands = [
    new Stand(made('shapes', false), -APART / 2),
    new Stand(made('model', true), APART / 2),
  ];
  const pose = param('pose', POSES, 'stand');
  for (const stand of stands) {
    stand.step('stand', 1 / 60);
  }
  if (pose === 'fall') {
    stands.forEach((stand, i) => stand.figure.fall({ cause: 'shot', push: Math.PI, seed: i }));
  }
  engine.runRenderLoop(() => {
    const seconds = Math.min(engine.getDeltaTime() / 1000, 0.1);
    for (const stand of stands) {
      stand.step(pose, seconds);
    }
    scene.render();
  });
  window.addEventListener('resize', () => engine.resize());
}

void start();
