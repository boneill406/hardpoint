/**
 * Toy look test (spike, 2026-12-26): what the game could look like as plastic toys, three
 * ways side by side: molded (army men and toy tanks, as cast in one plastic), bricks (everything
 * built of studded bricks, broken into bricks) and a mix (molded toys among brick walls). Each
 * column is a corner of an arena: your tank and an enemy's, soldiers, a wreck and cover.
 * Dev only: `npm run dev`, then /tools/toy-look.html. Drag to turn, scroll to zoom.
 * Query: show (all, molded, brick, mix), floor (auto, or mat, wood, rug, desk, sand, baseplate),
 * cam (game: the game's angle and distance; close; overview).
 */
import {
  ArcRotateCamera,
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  HemisphericLight,
  Matrix,
  Scene,
  ShadowGenerator,
  Vector3,
} from '@babylonjs/core';
import { CAMERA_PRESETS } from '../src/render/camera/SliceCamera';
import { INSURGENT_TANK, PLAYER_TANK } from '../src/sim/defs/vehicles';
import { BrickBuilder } from './toy/BrickBuilder';
import {
  BRICK_SIDES,
  brickFigure,
  brickPillar,
  brickTank,
  brickWallBroken,
  brickWreckDebris,
  brickWreckHull,
  brickWall,
  type BrickModel,
} from './toy/brickModels';
import type { Brick } from './toy/bricks';
import { armyMan, meltMark, MOLDED, toyTank } from './toy/moldedToys';
import { TOY_COLORS as C } from './toy/plastic';
import { FLOORS, toyFloor, type FloorKind } from './toy/toyFloors';
import { bookStack, letterBlock, pencil, sandbagWall } from './toy/toyProps';

const STYLES = ['molded', 'brick', 'mix'] as const;
type Style = (typeof STYLES)[number];
const SHOWS = ['all', ...STYLES] as const;
const CAMS = ['game', 'close', 'overview'] as const;
const FLOOR_CHOICES = ['auto', ...FLOORS] as const;
/** Each style's floor unless `floor` says otherwise. */
const OWN_FLOOR: Readonly<Record<Style, FloorKind>> = {
  molded: 'mat',
  brick: 'baseplate',
  mix: 'wood',
};
/** One column's square of floor (u), and how far apart columns stand. */
const PATCH = 16;
const APART = 18;

function param<T extends string>(name: string, options: readonly T[], fallback: T): T {
  const value = new URLSearchParams(location.search).get(name);
  return options.find((option) => option === value) ?? fallback;
}

function links(): string {
  const query = new URLSearchParams(location.search);
  const row = (name: string, options: readonly string[], current: string): string =>
    `${name}: ` +
    options
      .map((option) => {
        const next = new URLSearchParams(query);
        next.set(name, option);
        return `<a href="?${next.toString()}" class="${option === current ? 'on' : ''}">${option}</a>`;
      })
      .join('');
  return [
    row('show', SHOWS, param('show', SHOWS, 'all')),
    row('floor', FLOOR_CHOICES, param('floor', FLOOR_CHOICES, 'auto')),
    row('cam', CAMS, param('cam', CAMS, 'game')),
  ].join('<br>');
}

/** The model's frame to the world: turned by `heading` (0 faces +z, as the sim's), then placed. */
function placed(x: number, z: number, heading: number, y = 0): Matrix {
  return Matrix.RotationY(heading).multiply(Matrix.Translation(x, y, z));
}

/** Bricks knocked loose around a spot, each its own way up. */
function strew(
  bricks: BrickBuilder,
  loose: readonly Brick[],
  x: number,
  z: number,
  reach: number,
  seed: number,
): void {
  loose.forEach((brick, i) => {
    const angle = seed + i * 2.399;
    const out = 0.6 + (((i * 37) % 11) / 10) * reach;
    const flat = { ...brick, x: -brick.w / 2, z: -brick.d / 2, y: 0 };
    const tip = i % 3 === 0 ? Math.PI / 2 : 0;
    const place = Matrix.RotationYawPitchRoll(angle * 1.7, tip, 0).multiply(
      Matrix.Translation(
        x + Math.sin(angle) * out,
        tip === 0 ? 0 : (brick.d * 0.2) / 2,
        z + Math.cos(angle) * out,
      ),
    );
    bricks.addLoose(flat, place);
  });
}

function addBrickModel(bricks: BrickBuilder, model: BrickModel, place: Matrix): void {
  bricks.addModel(model.bricks, place, model.rounds);
}

interface Column {
  readonly scene: Scene;
  readonly shadows: ShadowGenerator;
  readonly bricks: BrickBuilder;
  readonly x: number;
}

/** Army men and toy tanks: your side bottom left, theirs top right, a burnt toy and its turret. */
function moldedArmies({ scene, shadows, x }: Column): void {
  const mine = toyTank(scene, 'mine', PLAYER_TANK, 'player', shadows);
  mine.root.position = new Vector3(x - 3, 0, -4.5);
  mine.root.rotation.y = 0.25;
  const theirs = toyTank(scene, 'theirs', INSURGENT_TANK, 'insurgent', shadows);
  theirs.root.position = new Vector3(x + 3.5, 0, 4);
  theirs.root.rotation.y = Math.PI - 0.35;
  const men: [
    number,
    number,
    number,
    'player' | 'insurgent',
    'aim' | 'kneel' | 'prone' | 'limp',
  ][] = [
    [-5.6, -1.2, 0.4, 'player', 'aim'],
    [-4.5, -0.3, 0.2, 'player', 'kneel'],
    [-6.4, -2.9, 0.5, 'player', 'prone'],
    [5.2, 1.2, Math.PI + 0.3, 'insurgent', 'aim'],
    [6.3, 0.2, Math.PI + 0.5, 'insurgent', 'kneel'],
    [-3.2, 4.6, 1.2, 'insurgent', 'limp'],
  ];
  men.forEach(([mx, mz, heading, side, pose], i) => {
    armyMan(
      scene,
      `man-${String(x)}-${String(i)}`,
      side,
      i === 1 ? 'machine-gun' : 'rifle',
      pose,
      new Vector3(x + mx, 0, mz),
      heading,
      shadows,
    );
  });
  // A toy tank knocked over and burnt: on its side, its turret popped off and upside down.
  const wreck = toyTank(scene, 'wreck', INSURGENT_TANK, 'insurgent', shadows);
  wreck.root.position = new Vector3(x + 5.6, 0.82, -5.4);
  wreck.root.rotation = new Vector3(0, 0.6, Math.PI / 2);
  wreck.turret.setParent(null);
  wreck.turret.position = new Vector3(x + 3.5, 0.55, -6.3);
  wreck.turret.rotation = new Vector3(0.3, 1.1, 1.35);
  meltMark(scene, new Vector3(x + 5.4, 0, -5.2), 1.0);
}

function brickArmies({ bricks, x }: Column): void {
  addBrickModel(bricks, brickTank(BRICK_SIDES.player), placed(x - 3, -4.5, 0.25));
  addBrickModel(bricks, brickTank(BRICK_SIDES.insurgent), placed(x + 3.5, 4, Math.PI - 0.35));
  addBrickModel(bricks, brickFigure(BRICK_SIDES.player), placed(x - 5.6, -1.2, 0.4));
  addBrickModel(bricks, brickFigure(BRICK_SIDES.player, true), placed(x - 4.5, -0.3, 0.2));
  addBrickModel(bricks, brickFigure(BRICK_SIDES.insurgent), placed(x + 5.2, 1.2, Math.PI + 0.3));
  addBrickModel(
    bricks,
    brickFigure(BRICK_SIDES.insurgent, true),
    placed(x + 6.3, 0.2, Math.PI + 0.5),
  );
  // One knocked flat, on his back.
  addBrickModel(
    bricks,
    brickFigure(BRICK_SIDES.insurgent),
    Matrix.RotationX(-Math.PI / 2).multiply(placed(x - 3.2, 4.6, 1.2, 0.2)),
  );
  // Shot apart: the hull blackened and gap-toothed, the turret's bricks all about it.
  addBrickModel(bricks, brickWreckHull(BRICK_SIDES.insurgent), placed(x + 5.6, -5.4, 0.6));
  strew(bricks, brickWreckDebris(BRICK_SIDES.insurgent), x + 5.6, -5.4, 2.2, 0.4);
}

function brickCover({ bricks, x }: Column): void {
  const broken = brickWallBroken(14, 6, C.brickGray);
  bricks.addModel(broken.standing, placed(x - 2.2, 1.4, 0.1));
  strew(bricks, broken.knocked, x - 2.4, 2.4, 1.4, 2.1);
  bricks.addModel(brickWall(16, 4, C.brickDarkTan), placed(x + 0.2, 6.2, 0));
  bricks.addModel(brickPillar(6, 6, C.brickRed), placed(x + 4.6, -2, 0));
}

function moldedCover({ scene, shadows, x }: Column): void {
  letterBlock(scene, 'A', '#b5362c', 1.5, new Vector3(x - 2.6, 0, 1.6), 0.3, shadows);
  letterBlock(scene, 'B', '#2f5f9e', 1.5, new Vector3(x - 1.0, 0, 1.3), -0.2, shadows);
  letterBlock(scene, 'C', '#3a7d3c', 1.5, new Vector3(x - 1.9, 1.5, 1.45), 0.6, shadows);
  sandbagWall(scene, MOLDED.insurgent.body, new Vector3(x + 1.2, 0, 4.0), Math.PI, shadows);
  bookStack(scene, ['#264d73', '#7a2b2b', '#2f5e3b'], new Vector3(x + 4.8, 0, -2), shadows);
  pencil(scene, new Vector3(x - 1, 0, -7.2), 0.15, shadows);
}

function mixCover(column: Column): void {
  brickCover(column);
  letterBlock(
    column.scene,
    'H',
    '#c28a2a',
    1.4,
    new Vector3(column.x - 6.3, 0, 4.6),
    0.4,
    column.shadows,
  );
}

function buildColumn(style: Style, column: Column): void {
  const floor = param('floor', FLOOR_CHOICES, 'auto');
  const kind = floor === 'auto' ? OWN_FLOOR[style] : floor;
  toyFloor(column.scene, kind, new Vector3(column.x, 0, 0), PATCH, column.bricks);
  if (style === 'brick') {
    brickArmies(column);
    brickCover(column);
  } else {
    moldedArmies(column);
    if (style === 'molded') {
      moldedCover(column);
    } else {
      mixCover(column);
    }
  }
}

function main(): void {
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  const engine = new Engine(canvas, true);
  engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 2));
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.13, 0.12, 0.11, 1);
  const sky = new HemisphericLight('sky', new Vector3(0, 1, 0), scene);
  sky.intensity = 0.55;
  sky.groundColor = new Color3(0.2, 0.2, 0.25);
  const sun = new DirectionalLight('sun', new Vector3(-0.4, -1, 0.6).normalize(), scene);
  sun.intensity = 0.8;
  sun.position = new Vector3(24, 60, -36);
  const shadows = new ShadowGenerator(2048, sun);
  shadows.usePercentageCloserFiltering = true;
  shadows.bias = 0.0015;

  const show = param('show', SHOWS, 'all');
  const styles: readonly Style[] = show === 'all' ? STYLES : [show];
  const bricks = new BrickBuilder();
  styles.forEach((style, i) => {
    buildColumn(style, { scene, shadows, bricks, x: (i - (styles.length - 1) / 2) * APART });
  });
  bricks.build(scene, shadows);

  const cam = param('cam', CAMS, 'game');
  const { elevation, distance, fov } = CAMERA_PRESETS.slice;
  const radius = cam === 'game' ? distance : cam === 'close' ? 13 : 30 + styles.length * 18;
  const camera = new ArcRotateCamera(
    'camera',
    -Math.PI / 2,
    Math.PI / 2 - elevation,
    radius,
    Vector3.Zero(),
    scene,
  );
  camera.fov = fov;
  camera.lowerRadiusLimit = 4;
  camera.wheelPrecision = 20;
  camera.attachControl(canvas, true);
  if (styles.length > 1 && cam !== 'overview') {
    // The game's view takes in about one column: the first in view, the others a drag away.
    camera.target = new Vector3((-(styles.length - 1) / 2) * APART, 0, 0);
  }

  const panel = document.getElementById('links');
  if (panel !== null) {
    panel.innerHTML = links();
  }
  let frames = 0;
  engine.runRenderLoop(() => {
    scene.render();
    frames += 1;
    if (frames === 10) {
      document.body.dataset.ready = 'yes';
    }
  });
  window.addEventListener('resize', () => {
    engine.resize();
  });
}

main();
