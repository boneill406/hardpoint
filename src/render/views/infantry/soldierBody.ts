import { Color3, Mesh, MeshBuilder } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import type { Faction } from '../../../sim/vehicles/Faction';
import type { SoldierKit } from '../../../sim/vehicles/InfantryDef';
import { limb, paint, rounded, type Place } from './softShapes';

/**
 * A soldier's shapes. Proportions (u): about 0.95 tall, a fifth taller than
 * true beside a tank, so he reads as one from the game's camera. Faces +z.
 */
export const HIP = { height: 0.46, apart: 0.062 } as const;
export const KNEE = 0.22;
/** Knee to ankle, and knee to the bottom of the boot. */
const SHIN = 0.2;
export const SOLE = SHIN + 0.04;
const SHOULDER = { height: 0.735, apart: 0.125 } as const;

interface Uniform {
  readonly cloth: Color3;
  readonly vest: Color3;
  readonly boots: Color3;
}

const UNIFORMS: Readonly<Record<Faction, Uniform>> = {
  player: { cloth: hex('#66744f'), vest: hex('#3c4633'), boots: hex('#2a2823') },
  insurgent: { cloth: hex('#b7955f'), vest: hex('#5a4a33'), boots: hex('#35291e') },
};
const SKIN = hex('#b98a66');
const STEEL = hex('#2b2b2a');
const WOOD = hex('#5a3d27');

/** Helmet and pack color of a soldier worth shooting first; riflemen wear the vest's. */
const MARKS: Partial<Record<SoldierKit, Color3>> = {
  'machine-gun': hex('#2f5f6b'),
  rocket: hex('#96352c'),
  flamer: hex('#c2651f'),
};

/** Where each hand holds, and the elbow on the way there: right, then left. */
interface Grip {
  readonly right: { readonly elbow: Place; readonly hand: Place };
  readonly left: { readonly elbow: Place; readonly hand: Place };
}

const RIFLE_GRIP: Grip = {
  right: { elbow: [0.185, 0.615, 0.02], hand: [0.07, 0.6, 0.13] },
  left: { elbow: [-0.11, 0.6, 0.14], hand: [0.045, 0.6, 0.29] },
};
/** A tube on the shoulder: both hands under it. */
const ROCKET_GRIP: Grip = {
  right: { elbow: [0.19, 0.64, 0.13], hand: [0.13, 0.76, 0.17] },
  left: { elbow: [-0.06, 0.64, 0.2], hand: [0.1, 0.76, 0.29] },
};

/** Everything above the hips, in one mesh. */
export function buildTrunk(scene: Scene, faction: Faction, kit: SoldierKit): Mesh {
  const uniform = UNIFORMS[faction];
  const mark = MARKS[kit] ?? uniform.vest;
  return merge([
    ...torso(scene, uniform),
    ...head(scene, mark),
    ...arms(scene, uniform, kit === 'rocket' ? ROCKET_GRIP : RIFLE_GRIP),
    ...pack(scene, uniform, kit, mark),
    ...gun(scene, kit),
  ]);
}

/** Hinged at the hip, the mesh's origin. */
export function buildThigh(scene: Scene, faction: Faction): Mesh {
  const { cloth } = UNIFORMS[faction];
  return limb(scene, [0, 0, 0], [0, -KNEE, 0], [0.064, 0.046], cloth, 1);
}

/** Shin, knee pad and boot, hinged at the knee. */
export function buildShin(scene: Scene, faction: Faction): Mesh {
  const { cloth, vest, boots } = UNIFORMS[faction];
  const sole = -SOLE;
  return merge([
    limb(scene, [0, 0, 0], [0, -SHIN * 0.7, 0], [0.045, 0.037], cloth, 1),
    limb(scene, [0, 0.012, 0.028], [0, -0.03, 0.03], [0.026, 0.024], vest),
    limb(scene, [0, -SHIN * 0.55, 0], [0, -SHIN, 0], [0.042, 0.04], boots),
    rounded(
      scene,
      [
        { y: sole, halfWidth: 0.038, halfDepth: 0.078, z: 0.028 },
        { y: sole + 0.02, halfWidth: 0.04, halfDepth: 0.08, z: 0.028 },
        { y: sole + 0.045, halfWidth: 0.034, halfDepth: 0.06, z: 0.015 },
        { y: sole + 0.07, halfWidth: 0.03, halfDepth: 0.035, z: 0 },
      ],
      boots,
    ),
  ]);
}

function torso(scene: Scene, { cloth, vest }: Uniform): Mesh[] {
  const pouch = (x: number, z: number, width: number): Mesh =>
    box(scene, [width, 0.06, 0.035], [x, 0.545, z], shade(vest, 0.85));
  return [
    // Hips to collar: narrow at the belt, widest across the chest, sloping to the neck.
    rounded(
      scene,
      [
        { y: 0.4, halfWidth: 0.07, halfDepth: 0.055 },
        { y: 0.44, halfWidth: 0.108, halfDepth: 0.075 },
        { y: 0.5, halfWidth: 0.102, halfDepth: 0.07 },
        { y: 0.6, halfWidth: 0.118, halfDepth: 0.078 },
        { y: 0.7, halfWidth: 0.135, halfDepth: 0.08 },
        { y: 0.76, halfWidth: 0.11, halfDepth: 0.066 },
        { y: 0.79, halfWidth: 0.055, halfDepth: 0.05 },
      ],
      cloth,
      1,
    ),
    // The plate carrier over it.
    rounded(
      scene,
      [
        { y: 0.515, halfWidth: 0.108, halfDepth: 0.082 },
        { y: 0.53, halfWidth: 0.122, halfDepth: 0.094 },
        { y: 0.68, halfWidth: 0.126, halfDepth: 0.098 },
        { y: 0.735, halfWidth: 0.098, halfDepth: 0.084 },
        { y: 0.75, halfWidth: 0.08, halfDepth: 0.07 },
      ],
      vest,
      0.6,
    ),
    // Belt and magazine pouches.
    rounded(
      scene,
      [
        { y: 0.465, halfWidth: 0.108, halfDepth: 0.076 },
        { y: 0.47, halfWidth: 0.113, halfDepth: 0.081 },
        { y: 0.49, halfWidth: 0.113, halfDepth: 0.081 },
        { y: 0.495, halfWidth: 0.108, halfDepth: 0.076 },
      ],
      shade(vest, 0.7),
    ),
    pouch(-0.055, 0.1, 0.045),
    pouch(0, 0.106, 0.045),
    pouch(0.055, 0.1, 0.045),
  ];
}

function head(scene: Scene, helmet: Color3): Mesh[] {
  return [
    limb(scene, [0, 0.77, 0.005], [0, 0.81, 0.01], [0.034, 0.034], SKIN),
    rounded(
      scene,
      [
        { y: 0.795, halfWidth: 0.026, halfDepth: 0.03, z: 0.022 },
        { y: 0.815, halfWidth: 0.043, halfDepth: 0.05, z: 0.014 },
        { y: 0.85, halfWidth: 0.051, halfDepth: 0.06, z: 0.008 },
        { y: 0.9, halfWidth: 0.05, halfDepth: 0.06, z: 0.004 },
      ],
      SKIN,
    ),
    // Goggles, so there is a front to him.
    rounded(
      scene,
      [
        { y: 0.848, halfWidth: 0.038, halfDepth: 0.02, z: 0.052 },
        { y: 0.856, halfWidth: 0.045, halfDepth: 0.024, z: 0.052 },
        { y: 0.872, halfWidth: 0.045, halfDepth: 0.024, z: 0.052 },
        { y: 0.88, halfWidth: 0.038, halfDepth: 0.02, z: 0.052 },
      ],
      STEEL,
    ),
    // Low at the back and sides, a short brim in front, a round crown.
    rounded(
      scene,
      [
        { y: 0.862, halfWidth: 0.064, halfDepth: 0.07, z: -0.012 },
        { y: 0.88, halfWidth: 0.074, halfDepth: 0.088, z: 0.002 },
        { y: 0.905, halfWidth: 0.071, halfDepth: 0.083, z: 0 },
        { y: 0.935, halfWidth: 0.06, halfDepth: 0.07, z: -0.002 },
        { y: 0.955, halfWidth: 0.04, halfDepth: 0.047, z: -0.003 },
        { y: 0.962, halfWidth: 0.018, halfDepth: 0.02, z: -0.003 },
      ],
      helmet,
      0.8,
    ),
  ];
}

function arms(scene: Scene, { cloth, vest }: Uniform, grip: Grip): Mesh[] {
  return ([1, -1] as const).flatMap((side) => {
    const { elbow, hand } = side === 1 ? grip.right : grip.left;
    const shoulder: Place = [side * SHOULDER.apart, SHOULDER.height, 0];
    return [
      limb(scene, shoulder, elbow, [0.047, 0.036], cloth, 1),
      limb(scene, elbow, hand, [0.036, 0.026], cloth, 1),
      limb(
        scene,
        hand,
        [hand[0] - side * 0.012, hand[1] + 0.005, hand[2] + 0.02],
        [0.027, 0.023],
        vest,
      ),
    ];
  });
}

function pack(scene: Scene, { vest }: Uniform, kit: SoldierKit, mark: Color3): Mesh[] {
  if (kit === 'flamer') {
    // Two fuel bottles and the hose to the gun.
    return [
      limb(scene, [-0.058, 0.55, -0.145], [-0.058, 0.76, -0.145], [0.055, 0.055], mark),
      limb(scene, [0.058, 0.55, -0.145], [0.058, 0.76, -0.145], [0.055, 0.055], mark),
      limb(scene, [0, 0.83, -0.14], [0, 0.78, -0.14], [0.02, 0.024], STEEL),
      limb(scene, [0.1, 0.52, -0.12], [0.16, 0.5, 0.02], [0.014, 0.014], STEEL),
      limb(scene, [0.16, 0.5, 0.02], [0.08, 0.57, 0.16], [0.014, 0.014], STEEL),
    ];
  }
  const tall = kit === 'rocket' ? 0.05 : 0;
  return [
    rounded(
      scene,
      [
        { y: 0.53 - tall, halfWidth: 0.075, halfDepth: 0.035, z: -0.12 },
        { y: 0.55 - tall, halfWidth: 0.092, halfDepth: 0.052, z: -0.125 },
        { y: 0.68, halfWidth: 0.09, halfDepth: 0.05, z: -0.122 },
        { y: 0.72, halfWidth: 0.065, halfDepth: 0.03, z: -0.112 },
      ],
      mark,
      0.8,
    ),
    // A rolled mat under it.
    limb(scene, [-0.07, 0.505 - tall, -0.12], [0.07, 0.505 - tall, -0.12], [0.03, 0.03], vest, 0.6),
  ];
}

/** Muzzles end about where the sim's shots start: 0.42 u ahead. */
function gun(scene: Scene, kit: SoldierKit): Mesh[] {
  const x = 0.06;
  const y = 0.625;
  const tube = (from: number, to: number, radius: number, color = STEEL, up = 0): Mesh =>
    limb(scene, [x, y + up, from], [x, y + up, to], [radius, radius], color);
  switch (kit) {
    case 'rifle':
      return [
        box(scene, [0.024, 0.05, 0.12], [x, y - 0.012, 0.03], WOOD),
        box(scene, [0.028, 0.048, 0.15], [x, y, 0.16], STEEL),
        box(scene, [0.03, 0.036, 0.11], [x, y + 0.002, 0.285], WOOD),
        box(scene, [0.02, 0.085, 0.034], [x, y - 0.06, 0.2], STEEL),
        tube(0.33, 0.47, 0.009),
        box(scene, [0.008, 0.026, 0.01], [x, y + 0.02, 0.44], STEEL),
      ];
    case 'machine-gun':
      return [
        box(scene, [0.03, 0.06, 0.13], [x, y - 0.012, 0.02], STEEL),
        box(scene, [0.05, 0.07, 0.2], [x, y, 0.17], STEEL),
        box(scene, [0.07, 0.085, 0.1], [x - 0.035, y - 0.07, 0.19], shade(STEEL, 1.5)),
        tube(0.27, 0.44, 0.021),
        tube(0.44, 0.6, 0.012),
        limb(scene, [x, y - 0.015, 0.5], [x - 0.035, y - 0.02, 0.38], [0.007, 0.006], STEEL),
        limb(scene, [x, y - 0.015, 0.5], [x + 0.035, y - 0.02, 0.38], [0.007, 0.006], STEEL),
      ];
    case 'rocket': {
      const up = 0.2;
      return [
        limb(scene, [0.12, y + up, -0.24], [0.12, y + up, 0.4], [0.04, 0.04], hex('#4d5238')),
        limb(scene, [0.12, y + up, -0.3], [0.12, y + up, -0.22], [0.058, 0.042], STEEL),
        limb(scene, [0.12, y + up, 0.38], [0.12, y + up, 0.44], [0.052, 0.052], STEEL),
        box(scene, [0.02, 0.07, 0.03], [0.12, y + up - 0.06, 0.17], STEEL),
        box(scene, [0.03, 0.045, 0.06], [0.065, y + up + 0.02, 0.12], STEEL),
      ];
    }
    case 'flamer':
      return [
        box(scene, [0.03, 0.05, 0.16], [x, y - 0.005, 0.1], STEEL),
        tube(0.16, 0.4, 0.02),
        tube(0.4, 0.45, 0.032),
        limb(scene, [x, y - 0.035, 0.2], [x, y - 0.035, 0.43], [0.01, 0.01], hex('#8a6a35')),
      ];
  }
}

function box(scene: Scene, [width, height, depth]: Place, [x, y, z]: Place, color: Color3): Mesh {
  const mesh = MeshBuilder.CreateBox('soldier-part', { width, height, depth }, scene);
  mesh.position.set(x, y, z);
  return paint(mesh, color);
}

function merge(parts: Mesh[]): Mesh {
  for (const part of parts) {
    // Merging needs every part to carry the same kinds of data; nothing here is textured.
    part.removeVerticesData('uv');
  }
  const merged = Mesh.MergeMeshes(parts, true);
  if (merged === null) {
    throw new Error('A soldier has no parts');
  }
  return merged;
}

function shade(color: Color3, by: number): Color3 {
  return new Color3(color.r * by, color.g * by, color.b * by);
}

function hex(color: string): Color3 {
  return Color3.FromHexString(color);
}
