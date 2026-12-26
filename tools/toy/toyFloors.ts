import { Color3, DynamicTexture, Matrix, MeshBuilder, StandardMaterial } from '@babylonjs/core';
import type { Mesh, Scene, Vector3 } from '@babylonjs/core';
import type { BrickBuilder } from './BrickBuilder';
import { PLATE, STUD } from './bricks';
import { TOY_COLORS } from './plastic';

export const FLOORS = ['mat', 'wood', 'rug', 'desk', 'sand', 'baseplate'] as const;
export type FloorKind = (typeof FLOORS)[number];

/** A seeded number in 0 … 1, so a floor draws the same every time. */
function noise(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

type Paint = (draw: CanvasRenderingContext2D, px: number) => void;

/** A toy battlefield play mat: grass, dirt patches, a printed road. */
const mat: Paint = (draw, px) => {
  draw.fillStyle = '#6f9a4c';
  draw.fillRect(0, 0, px, px);
  for (let i = 0; i < 9; i++) {
    draw.fillStyle = i % 2 ? '#b99a62' : '#82a95a';
    draw.beginPath();
    draw.ellipse(
      noise(i) * px,
      noise(i + 40) * px,
      60 + noise(i + 9) * 90,
      40 + noise(i + 3) * 60,
      noise(i + 7) * 3,
      0,
      Math.PI * 2,
    );
    draw.fill();
  }
  draw.fillStyle = '#6c6c66';
  draw.fillRect(px * 0.62, 0, px * 0.12, px);
  draw.fillStyle = '#e9e2c8';
  for (let y = 10; y < px; y += 60) {
    draw.fillRect(px * 0.675, y, px * 0.012, 30);
  }
};

/** Floorboards: long planks in a few shades, dark seams. */
const wood: Paint = (draw, px) => {
  const plank = px / 9;
  for (let i = 0; i < 9; i++) {
    for (let j = 0; j < 4; j++) {
      const shade = 150 + Math.round(noise(i * 7 + j) * 40);
      draw.fillStyle = `rgb(${String(shade)}, ${String(Math.round(shade * 0.72))}, ${String(Math.round(shade * 0.45))})`;
      const start = (j - noise(i)) * px * 0.45;
      draw.fillRect(i * plank, start, plank, px * 0.45);
      draw.fillStyle = 'rgba(40, 24, 10, 0.6)';
      draw.fillRect(i * plank, start, plank, 2);
    }
    draw.fillStyle = 'rgba(40, 24, 10, 0.7)';
    draw.fillRect(i * plank, 0, 2, px);
  }
};

/** A patterned rug. */
const rug: Paint = (draw, px) => {
  draw.fillStyle = '#8c2f2b';
  draw.fillRect(0, 0, px, px);
  draw.strokeStyle = '#e0c07a';
  draw.lineWidth = 14;
  draw.strokeRect(40, 40, px - 80, px - 80);
  draw.fillStyle = '#2f4f7a';
  for (let x = 120; x < px - 80; x += 120) {
    for (let y = 120; y < px - 80; y += 120) {
      draw.beginPath();
      draw.moveTo(x, y - 34);
      draw.lineTo(x + 34, y);
      draw.lineTo(x, y + 34);
      draw.lineTo(x - 34, y);
      draw.fill();
    }
  }
};

/** A light wooden desk with a sheet of lined paper on it. */
const desk: Paint = (draw, px) => {
  draw.fillStyle = '#c9a274';
  draw.fillRect(0, 0, px, px);
  for (let i = 0; i < 60; i++) {
    draw.strokeStyle = `rgba(110, 70, 30, ${String(0.05 + noise(i) * 0.12)})`;
    draw.lineWidth = 2 + noise(i + 5) * 4;
    draw.beginPath();
    const y = noise(i + 1) * px;
    draw.moveTo(0, y);
    draw.bezierCurveTo(px * 0.3, y + 20, px * 0.6, y - 20, px, y + 8);
    draw.stroke();
  }
  draw.fillStyle = '#f4f1e8';
  draw.fillRect(px * 0.08, px * 0.1, px * 0.5, px * 0.66);
  draw.strokeStyle = '#9bb5d6';
  draw.lineWidth = 2;
  for (let y = px * 0.16; y < px * 0.74; y += 24) {
    draw.beginPath();
    draw.moveTo(px * 0.08, y);
    draw.lineTo(px * 0.58, y);
    draw.stroke();
  }
};

/** Sandbox sand. */
const sand: Paint = (draw, px) => {
  draw.fillStyle = '#d8c08e';
  draw.fillRect(0, 0, px, px);
  for (let i = 0; i < 2500; i++) {
    const tone = noise(i) > 0.5 ? 'rgba(150, 120, 70, 0.25)' : 'rgba(250, 235, 200, 0.3)';
    draw.fillStyle = tone;
    draw.fillRect(noise(i + 1) * px, noise(i + 2) * px, 3, 3);
  }
};

const PAINTS: Readonly<Record<Exclude<FloorKind, 'baseplate'>, Paint>> = {
  mat,
  wood,
  rug,
  desk,
  sand,
};

/**
 * A square of floor `size` across at `center`. The baseplate is plastic with
 * a stud on every cell, from the brick builder; the others are painted.
 */
export function toyFloor(
  scene: Scene,
  kind: FloorKind,
  center: Vector3,
  size: number,
  bricks: BrickBuilder,
): Mesh {
  const ground = MeshBuilder.CreateGround(`floor-${kind}`, { width: size, height: size }, scene);
  ground.position = center;
  ground.receiveShadows = true;
  const look = new StandardMaterial(`floor-${kind}`, scene);
  look.specularColor = new Color3(0.04, 0.04, 0.04);
  if (kind === 'baseplate') {
    look.diffuseColor = Color3.FromHexString(TOY_COLORS.baseplate);
    look.specularColor = new Color3(0.3, 0.3, 0.3);
    look.specularPower = 40;
    // One plate the size of the floor, its top at floor level: a stud on every cell.
    const cells = Math.round(size / STUD);
    const place = Matrix.Translation(center.x - size / 2, center.y - PLATE, center.z - size / 2);
    bricks.addModel(
      [{ x: 0, z: 0, y: 0, w: cells, d: cells, h: 1, color: TOY_COLORS.baseplate }],
      place,
    );
    ground.setEnabled(false);
  } else {
    const px = 1024;
    const texture = new DynamicTexture(`floor-${kind}`, { width: px, height: px }, scene);
    PAINTS[kind](texture.getContext() as CanvasRenderingContext2D, px);
    texture.update();
    look.diffuseTexture = texture;
  }
  ground.material = look;
  return ground;
}
