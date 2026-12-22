import { Mesh, VertexData } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import { HOLDS } from '../../../sim/defs/infantry';
import type { Faction } from '../../../sim/vehicles/Faction';
import type { SoldierKit } from '../../../sim/vehicles/InfantryDef';

/**
 * The guns soldiers carry, from r2detta's low-poly weapon pack (soldier models
 * M4; `tools/models/extract_guns.py` makes the file, `art/LICENSES.md`).
 */
export const GUN_IDS = ['ak47', 'm60', 'glock17', 'm16a4', 'm249', 'fn2000'] as const;
export type GunId = (typeof GUN_IDS)[number];

export const GUNS_URL = 'models/guns.json';

/**
 * Which gun each side's soldiers carry, by kit (Brendan, 2026-12-21). The
 * rocket man's tube and the flamer's projector stay built in code: the pack has
 * neither.
 */
export const CARRIED_GUNS: Readonly<Record<Faction, Partial<Record<SoldierKit, GunId>>>> = {
  insurgent: { rifle: 'ak47', 'machine-gun': 'm60', sergeant: 'glock17' },
  player: { rifle: 'm16a4', 'machine-gun': 'm249', sergeant: 'fn2000' },
};

/** How a gun is held: at his shoulder, or out in both hands. */
export type GunGrip = 'rifle' | 'pistol';

type Point = readonly [number, number, number];

/**
 * How each gun is fitted to him: at its true size, its grip in his right fist.
 * A shouldered gun's barrel, from `barrel` m behind the muzzle on, is then
 * stretched or shortened so the muzzle is where the sim fires from (`HOLDS`);
 * a pistol, which has no barrel standing out, is sized instead so its muzzle
 * lands there. His arms bend to each gun's grips (soldier models M3c): a
 * shouldered gun's `support` is where the middle of his left fist goes (the
 * gun's own units, as its grip), just under its handguard and no further
 * forward than his arm reaches.
 */
type GunFit =
  | {
      readonly grip: 'rifle';
      readonly length: number;
      readonly barrel: number;
      readonly support: Point;
    }
  | { readonly grip: 'pistol'; readonly length: number };

/** `length`: the real gun's, m. The pack draws them at their own sizes. */
const FITS: Readonly<Record<GunId, GunFit>> = {
  // The back of the handguard, just ahead of the magazine.
  ak47: { grip: 'rifle', length: 0.88, barrel: 0.1, support: [0, -0.04, -0.34] },
  // The back half of the handguard.
  m16a4: { grip: 'rifle', length: 1.0, barrel: 0.1, support: [0, -0.05, -0.5] },
  // Under the front of the receiver: the handguard is past his reach.
  m60: { grip: 'rifle', length: 1.105, barrel: 0.06, support: [0, -0.095, -0.64] },
  // The back of the handguard.
  m249: { grip: 'rifle', length: 1.04, barrel: 0.04, support: [0, -0.09, -0.5] },
  // The forend of the bullpup, ahead of its trigger.
  fn2000: { grip: 'rifle', length: 0.69, barrel: 0.05, support: [0, -0.095, -0.22] },
  glock17: { grip: 'pistol', length: 0.186 },
};

/** Units of him per real meter: his hips are 0.46 u up, a man's about 0.92 m. */
export const U_PER_M = 0.5;

/**
 * Where his right fist closes (u): on a rifle's grip, where the baked rifleman's
 * hand is (`fit_soldier.py`), and out in front of him on a pistol's, where his
 * arms reach it (soldier models M3c, `heldArms`). The middle of his glove there,
 * but the rifle's 1.3 cm higher: his fist is taller than the grip, and the gun
 * sits in its lower part, the back of his hand under the receiver, not over it.
 */
export const HANDS: Readonly<Record<GunGrip, readonly [number, number, number]>> = {
  rifle: [0.069, 0.581, 0.146],
  pistol: [0.04, 0.69, 0.255],
};

/**
 * One gun from the file, in its own meters: facing +z, its bore on y = 0 and
 * its muzzle at z = 0; flat-shaded, a color per corner.
 */
export interface GunModel {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  /** Per corner, red, green, blue and alpha. */
  readonly colors: Float32Array;
  readonly indices: Uint32Array;
  /** The z of its rearmost point. */
  readonly butt: number;
  /** Where his right hand closes on it. */
  readonly grip: readonly [number, number, number];
}

export type GunModels = Readonly<Record<GunId, GunModel>>;

/** What `extract_guns.py` writes for each gun. */
interface GunFile {
  readonly positions: readonly number[];
  readonly normals: readonly number[];
  readonly palette: readonly (readonly number[])[];
  readonly paint: readonly number[];
  readonly indices: readonly number[];
  readonly butt: number;
  readonly grip: readonly number[];
}

/** Checks the gun file against the game, so a stale or broken one fails at load. */
export function parseGunModels(data: unknown): GunModels {
  const guns = (data as { guns?: Record<string, Partial<GunFile>> }).guns;
  if (guns === undefined) {
    throw new Error('gun models: no guns');
  }
  const parsed = {} as Record<GunId, GunModel>;
  for (const id of GUN_IDS) {
    const gun = guns[id];
    if (gun === undefined) {
      throw new Error(`gun models: no ${id}`);
    }
    parsed[id] = parseGun(id, gun);
  }
  return parsed;
}

function parseGun(id: GunId, gun: Partial<GunFile>): GunModel {
  const { positions, normals, palette, paint, indices, butt, grip } = gun;
  if (
    positions === undefined ||
    normals === undefined ||
    palette === undefined ||
    paint === undefined ||
    indices === undefined ||
    butt === undefined ||
    grip?.length !== 3
  ) {
    throw new Error(`gun models: ${id} is missing a list`);
  }
  const count = positions.length / 3;
  if (normals.length !== count * 3 || paint.length !== count) {
    throw new Error(`gun models: ${id}'s lists differ in length`);
  }
  if (indices.some((i) => i >= count) || paint.some((i) => i >= palette.length)) {
    throw new Error(`gun models: ${id} points past its own lists`);
  }
  const colors = new Float32Array(count * 4);
  paint.forEach((index, i) => {
    const [r = 1, g = 1, b = 1] = palette[index] ?? [];
    colors.set([r, g, b, 1], i * 4);
  });
  return {
    positions: Float32Array.from(positions),
    normals: Float32Array.from(normals),
    colors,
    indices: Uint32Array.from(indices),
    butt,
    grip: [grip[0] ?? 0, grip[1] ?? 0, grip[2] ?? 0],
  };
}

/** Fetches the gun file. */
export async function loadGunModels(): Promise<GunModels> {
  const response = await fetch(`${import.meta.env.BASE_URL}${GUNS_URL}`);
  if (!response.ok) {
    throw new Error(`gun models: ${GUNS_URL} ${String(response.status)}`);
  }
  return parseGunModels(await response.json());
}

/** The gun this side's soldier of this kit carries; undefined when his gun is built in code. */
export function gunOf(faction: Faction, kit: SoldierKit): GunId | undefined {
  return CARRIED_GUNS[faction][kit];
}

/** How the gun this soldier carries is held. */
export function gripOf(faction: Faction, kit: SoldierKit): GunGrip | undefined {
  const id = gunOf(faction, kit);
  return id === undefined ? undefined : FITS[id].grip;
}

/** Where a gun is put and how it is stretched: corner (x, y, z) m → u in his space. */
export interface GunPlacement {
  readonly scale: number;
  /** Added after scaling. */
  readonly offset: readonly [number, number, number];
  /** Corners ahead of this z (m, the gun's own) move this much further forward (u). */
  readonly barrelFrom: number;
  readonly stretch: number;
}

/** Where `gun` goes in his hands for `kit` (pure: tested). */
export function placeGun(gun: GunModel, id: GunId, kit: SoldierKit): GunPlacement {
  const { right, reach } = HOLDS[kit];
  const fit = FITS[id];
  const [, handY, handZ] = HANDS[fit.grip];
  const scale =
    fit.grip === 'pistol' ? (reach - handZ) / -gun.grip[2] : (U_PER_M * fit.length) / -gun.butt;
  const y = handY - gun.grip[1] * scale;
  const z = handZ - gun.grip[2] * scale;
  const barrelFrom = fit.grip === 'pistol' ? 0 : -fit.barrel;
  return { scale, offset: [right, y, z], barrelFrom, stretch: reach - z };
}

/**
 * How far (u) above the sim's hold height (`HOLDS`, which is only drawn) this
 * soldier's gun is: its muzzle flash and shots are drawn from there. The
 * pistol rides higher than the player's FN2000 on the same hold (M4).
 */
export function gunLiftOf(guns: GunModels, faction: Faction, kit: SoldierKit): number {
  const id = gunOf(faction, kit);
  return id === undefined ? 0 : placeGun(guns[id], id, kit).offset[1] - HOLDS[kit].height;
}

/** How big `gun` is drawn against its true size (1: true). */
export function trueSizeOf(gun: GunModel, id: GunId, kit: SoldierKit): number {
  return (placeGun(gun, id, kit).scale * -gun.butt) / (U_PER_M * FITS[id].length);
}

/** How far (m, the gun's own) its barrel stands out, the part `placeGun` may stretch; 0 for a pistol. */
export function barrelOf(id: GunId): number {
  const fit = FITS[id];
  return fit.grip === 'pistol' ? 0 : fit.barrel;
}

/** Where his hands close on `gun`, held for `kit`, in his space (u; soldier models M3c). */
export interface HandsOn {
  /** The point on its grip his right fist closes on. */
  readonly grip: Point;
  /** Where the middle of his left fist goes on a shouldered gun. */
  readonly support?: Point;
}

/** Where his hands go on `gun` (pure: tested). */
export function handsOn(gun: GunModel, id: GunId, kit: SoldierKit): HandsOn {
  const placement = placeGun(gun, id, kit);
  const fit = FITS[id];
  const grip = placedPoint(gun.grip, placement);
  return fit.grip === 'rifle' ? { grip, support: placedPoint(fit.support, placement) } : { grip };
}

/** One of the gun's own points where `placement` puts it. */
function placedPoint([x, y, z]: Point, placement: GunPlacement): Point {
  const { scale, offset, barrelFrom, stretch } = placement;
  return [
    x * scale + offset[0],
    y * scale + offset[1],
    z * scale + offset[2] + (z > barrelFrom ? stretch : 0),
  ];
}

/** `gun`'s corners where `placement` puts them. */
export function placedCorners(gun: GunModel, placement: GunPlacement): Float32Array {
  const { scale, offset, barrelFrom, stretch } = placement;
  const out = new Float32Array(gun.positions.length);
  for (let i = 0; i < gun.positions.length; i += 3) {
    const z = gun.positions[i + 2] ?? 0;
    out[i] = (gun.positions[i] ?? 0) * scale + offset[0];
    out[i + 1] = (gun.positions[i + 1] ?? 0) * scale + offset[1];
    out[i + 2] = z * scale + offset[2] + (z > barrelFrom ? stretch : 0);
  }
  return out;
}

/** This soldier's gun from the pack, in his hands, colored by vertex; undefined for a gun built in code. */
export function buildModelGun(
  scene: Scene,
  guns: GunModels,
  faction: Faction,
  kit: SoldierKit,
): Mesh | undefined {
  const id = gunOf(faction, kit);
  if (id === undefined) {
    return undefined;
  }
  const gun = guns[id];
  const mesh = new Mesh(`gun-${id}`, scene);
  const data = new VertexData();
  data.positions = placedCorners(gun, placeGun(gun, id, kit));
  data.normals = gun.normals;
  data.colors = gun.colors;
  data.indices = gun.indices;
  data.applyToMesh(mesh);
  return mesh;
}
