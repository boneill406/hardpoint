import { type Color3, Mesh, Texture, VertexData } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import type { Faction } from '../../../sim/vehicles/Faction';
import type { SoldierKit } from '../../../sim/vehicles/InfantryDef';
import type { ArmRest } from './armReach';
import { buildModelGun, loadGunModels, type GunModels } from './gunModels';
import { firstPersonArms } from './firstPersonArms';
import { type ArmSide, heldArms } from './heldArms';
import { BLANK_UV, JOINTS, modelMark, withKit } from './soldierBody';

/**
 * Which soldier body is drawn (`?body=`, soldier models plan M2): the one built
 * in code, the downloaded model, or both, every other soldier, to compare.
 */
export const SOLDIER_BODIES = ['shapes', 'model', 'both'] as const;
export type SoldierBodies = (typeof SOLDIER_BODIES)[number];

/**
 * Where the game's soldier model is served from (`tools/models` makes it): one
 * mesh, baked holding a rifle, whose arms bend to every other gun's grips
 * (soldier models M3c; until then the rocket man and the pistol had a mesh each).
 */
const MODEL_URL = 'models/soldier.json';
/**
 * His texture sheet for each side, on the same mesh: the player's soldier in
 * the Russian's own green camo, insurgents in the Ukrainian's tan digital camo
 * with dark gray gear (soldier models M3a, `tan_camo.py`).
 */
const TEXTURE_URLS: Readonly<Record<Faction, string>> = {
  player: 'models/soldier.jpg',
  insurgent: 'models/soldier_insurgent.jpg',
};

/** How many joints move one of his vertices (`Mesh.numBoneInfluencers`). */
export const MODEL_INFLUENCES = 4;

/**
 * The downloaded soldier, already fitted to the game (soldier models plan M2):
 * his mesh in the figure's space (faces +z, feet at 0), every vertex tied to up
 * to four of our `JOINTS`, the heaviest first, and his texture sheet.
 */
export interface SoldierModel {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly uvs: Float32Array;
  /** Per vertex, an index into `roles`: what he is wearing there (cloth, helmet, skin…). */
  readonly vertexRoles: Uint8Array;
  readonly roles: readonly string[];
  /** Per vertex, four indices into `JOINTS`, the heaviest first, and their weights. */
  readonly vertexJoints: Float32Array;
  readonly vertexWeights: Float32Array;
  readonly indices: Uint32Array;
  /** His arms as the mesh was baked: where they bend, and how (M3c). */
  readonly arms: Readonly<Record<ArmSide, ArmRest>>;
}

/** What `exportSoldier.mjs` writes. */
interface ModelFile {
  readonly joints: readonly string[];
  readonly roles: readonly string[];
  readonly blank: readonly number[];
  readonly positions: readonly number[];
  readonly normals: readonly number[];
  readonly uvs: readonly number[];
  readonly vertexRoles: readonly number[];
  readonly vertexJoints: readonly number[];
  readonly vertexWeights: readonly number[];
  readonly indices: readonly number[];
  readonly arms: unknown;
}

/** Checks a model file against the game it is drawn in, so a stale or broken one fails at load. */
export function parseSoldierModel(data: unknown): SoldierModel {
  const file = data as Partial<ModelFile>;
  const lists = [
    'joints',
    'roles',
    'blank',
    'positions',
    'normals',
    'uvs',
    'vertexRoles',
    'vertexJoints',
    'vertexWeights',
    'indices',
  ] as const;
  for (const list of lists) {
    if (!Array.isArray(file[list])) {
      throw new Error(`soldier model: no ${list}`);
    }
  }
  const model = file as ModelFile;
  if (model.joints.join() !== JOINTS.join()) {
    throw new Error('soldier model: its joints are not the game’s (re-export it)');
  }
  if (model.blank[0] !== BLANK_UV[0] || model.blank[1] !== BLANK_UV[1]) {
    throw new Error('soldier model: its blank corner is not where the game’s parts point');
  }
  const count = model.positions.length / 3;
  const expected = [
    ['normals', count * 3],
    ['uvs', count * 2],
    ['vertexRoles', count],
    ['vertexJoints', count * MODEL_INFLUENCES],
    ['vertexWeights', count * MODEL_INFLUENCES],
  ] as const;
  for (const [list, length] of expected) {
    if (model[list].length !== length) {
      throw new Error(`soldier model: ${list} has the wrong length`);
    }
  }
  if (model.indices.some((i) => i >= count)) {
    throw new Error('soldier model: a triangle uses a vertex it does not have');
  }
  return {
    arms: { left: parseArm(model.arms, 'left'), right: parseArm(model.arms, 'right') },
    positions: Float32Array.from(model.positions),
    normals: Float32Array.from(model.normals),
    uvs: Float32Array.from(model.uvs),
    vertexRoles: Uint8Array.from(model.vertexRoles),
    roles: model.roles,
    vertexJoints: Float32Array.from(model.vertexJoints),
    vertexWeights: Float32Array.from(model.vertexWeights),
    indices: Uint32Array.from(model.indices),
  };
}

/** One arm's joints, fist, palm and hinge, each three numbers. */
function parseArm(arms: unknown, side: ArmSide): ArmRest {
  const arm = (arms as Partial<Record<ArmSide, Record<string, unknown>>> | undefined)?.[side];
  const point = (name: keyof ArmRest): readonly [number, number, number] => {
    const value = arm?.[name];
    if (!Array.isArray(value) || value.length !== 3 || !value.every((c) => typeof c === 'number')) {
      throw new Error(`soldier model: no ${side} ${name} (re-export it)`);
    }
    return [value[0] as number, value[1] as number, value[2] as number];
  };
  return {
    shoulder: point('shoulder'),
    elbow: point('elbow'),
    wrist: point('wrist'),
    fist: point('fist'),
    palm: point('palm'),
    hinge: point('hinge'),
  };
}

/** The model soldier and the guns his kits carry (M4). */
export interface SoldierModels {
  readonly soldier: SoldierModel;
  readonly guns: GunModels;
}

/** Fetches the models; their textures load with the first soldier drawn (`soldierTexture`). */
export async function loadSoldierModels(): Promise<SoldierModels> {
  const [soldier, guns] = await Promise.all([fetchModel(MODEL_URL), loadGunModels()]);
  return { soldier, guns };
}

async function fetchModel(url: string): Promise<SoldierModel> {
  const response = await fetch(`${import.meta.env.BASE_URL}${url}`);
  if (!response.ok) {
    throw new Error(`soldier model: ${url} ${String(response.status)}`);
  }
  return parseSoldierModel(await response.json());
}

const textures = new WeakMap<Scene, Map<Faction, Texture>>();

/**
 * His texture sheet for a side: one for every soldier of that side in the
 * scene, so each is fetched and uploaded once.
 */
export function soldierTexture(scene: Scene, faction: Faction): Texture {
  let sheets = textures.get(scene);
  if (sheets === undefined) {
    sheets = new Map();
    textures.set(scene, sheets);
  }
  let texture = sheets.get(faction);
  if (texture === undefined) {
    // The model's uvs are glTF's: v runs down from the image's top.
    texture = new Texture(soldierSheetUrl(faction), scene, {
      invertY: false,
    });
    texture.name = `soldier-sheet-${faction}`;
    sheets.set(faction, texture);
  }
  return texture;
}

/** Where a side's sheet is served from. */
export function soldierSheetUrl(faction: Faction): string {
  return `${import.meta.env.BASE_URL}${TEXTURE_URLS[faction]}`;
}

/**
 * The model soldier in one mesh, standing straight, tied to our joints, with
 * his gun (from the weapon pack, or built in code for the rocket and flamer)
 * and kit marks built in code merged in (`soldierBody`'s, pointing at
 * the sheet's blank corner and colored by vertex): one draw call, as the
 * soldier built in code is.
 */
export function buildModelSoldier(
  scene: Scene,
  models: SoldierModels,
  faction: Faction,
  kit: SoldierKit,
): Mesh {
  const body = modelBody(scene, models.soldier, modelMark(kit));
  return withKit(scene, body, faction, kit, buildModelGun(scene, models.guns, faction, kit));
}

/**
 * His own forearms and gloves holding `kit`'s gun, for first person (M3d):
 * baked, textured by his sheet, white by vertex like his body.
 */
export function buildFirstPersonArms(
  scene: Scene,
  models: SoldierModels,
  faction: Faction,
  kit: SoldierKit,
): Mesh {
  const { soldier, guns } = models;
  const arms = firstPersonArms(soldier, heldArms(soldier.arms, guns, faction, kit));
  const data = new VertexData();
  data.positions = arms.positions;
  data.normals = arms.normals;
  data.uvs = arms.uvs;
  data.indices = arms.indices;
  data.colors = new Float32Array((arms.positions.length / 3) * 4).fill(1);
  const mesh = new Mesh('soldier-arms', scene);
  data.applyToMesh(mesh);
  return mesh;
}

/**
 * How strongly the kit's mark is laid over his helmet's camo (M3b): the vertex
 * color multiplies the sheet, so the mark is brightened to make up for the camo
 * under it being darker than white, and the pattern still shows through.
 */
const HELMET_TINT = 1.5;

/**
 * His body alone, white by vertex, so the texture shows as it is; with a mark,
 * his helmet tinted with it, which reads from the camera high above as the
 * colored helmet of the body built in code does (a band round it did not).
 */
function modelBody(scene: Scene, model: SoldierModel, mark?: Color3): Mesh {
  const data = new VertexData();
  data.positions = model.positions;
  data.normals = model.normals;
  data.uvs = model.uvs;
  data.indices = model.indices;
  data.matricesIndices = model.vertexJoints;
  data.matricesWeights = model.vertexWeights;
  const colors = new Float32Array((model.positions.length / 3) * 4).fill(1);
  if (mark !== undefined) {
    const helmet = model.roles.indexOf('helmet');
    const tint = [mark.r, mark.g, mark.b].map((c) => c * HELMET_TINT);
    model.vertexRoles.forEach((role, v) => {
      if (role === helmet) {
        colors.set(tint, v * 4);
      }
    });
  }
  data.colors = colors;
  const mesh = new Mesh('soldier-model', scene);
  data.applyToMesh(mesh);
  return mesh;
}
