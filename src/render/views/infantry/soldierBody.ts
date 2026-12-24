import { Color3, Mesh, MeshBuilder, VertexBuffer } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import { HOLDS } from '../../../sim/defs/infantry';
import type { Faction } from '../../../sim/vehicles/Faction';
import type { SoldierKit } from '../../../sim/vehicles/InfantryDef';
import type { LegShape } from './gait';
import { limb, paint, rounded, type Place, type Slice } from './softShapes';

/**
 * A soldier's shapes. Proportions (u): about 0.95 tall, a fifth taller than
 * true beside a tank, so he reads as one from the game's camera. Faces +z.
 */
export const HIP = { height: 0.46, apart: 0.062 } as const;
export const KNEE = 0.22;
/** Knee to ankle. */
export const SHIN = 0.2;
/** What finds the ground under him. */
export const LEG: LegShape = {
  thigh: KNEE,
  shin: SHIN,
  sole: 0.04,
  toe: 0.108,
  heel: 0.052,
  kneePad: 0.05,
};
/** Where his gun and arms swing from: between the shoulders. */
export const CHEST = 0.7;
export const NECK = 0.78;
export const SHOULDER = { height: 0.735, apart: 0.125 } as const;
/** How thick his upper arm is at the shoulder (u): lying on his side, he lies on it. */
export const UPPER_ARM_RADIUS = 0.047;
/** How far behind him (u) his rocket tube is open at the back, where its exhaust blasts out. */
export const TUBE_BACK = 0.3;

/**
 * Where on a soldier's texture sheet (glTF uv, v down) it is white: the parts
 * built here, colored by vertex, point there, so they look the same whether
 * his material has the model's sheet or none.
 */
export const BLANK_UV = [0.75, 0.25] as const;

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
  sergeant: hex('#3d4330'),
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

/** His joints, in the order of the skeleton's bones. */
export const JOINTS = [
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
  // Still while he lives, moving with `arms`; they come loose when he dies. The model soldier's
  // forearms and hands bend from them to reach his gun's grips (soldier models M3c); the body
  // built in code is rigid from the shoulder down.
  'arm-left',
  'arm-right',
  'forearm-left',
  'hand-left',
  'forearm-right',
  'hand-right',
  'gun',
] as const;
export type Joint = (typeof JOINTS)[number];

/**
 * The whole soldier in one mesh, standing straight, each part tied to the
 * joint it moves with: one draw call however many joints he has.
 */
export function buildSoldier(scene: Scene, faction: Faction, kit: SoldierKit): Mesh {
  const uniform = UNIFORMS[faction];
  const mark = MARKS[kit] ?? uniform.vest;
  const { hips, upper } = torso(scene, uniform);
  const grip = kit === 'rocket' ? ROCKET_GRIP : RIFLE_GRIP;
  return merge([
    ...tie(hips, 'pelvis'),
    ...tie([...upper, ...pack(scene, uniform, kit, mark)], 'chest'),
    ...tie(arm(scene, uniform, grip.left, -1), 'arm-left'),
    ...tie(arm(scene, uniform, grip.right, 1), 'arm-right'),
    ...tie(gun(scene, kit), 'gun'),
    ...tie(kit === 'sergeant' ? [...face(scene), ...cap(scene, mark)] : head(scene, mark), 'head'),
    ...leg(scene, uniform, 'left'),
    ...leg(scene, uniform, 'right'),
  ]);
}

/**
 * How much further back (u) a pack sits on the model soldier than on the body
 * built in code: his plate carrier stands out further from his back (M3b).
 */
export const MODEL_PACK_BACK = 0.03;

/**
 * The kit's mark on the model soldier's helmet (M3b): the machine gunner's,
 * rocket man's and flamer's, tinted over its camo (`soldierModel`), as are his
 * pack or fuel bottles. Riflemen wear none; the sergeant is told by his radio
 * and its antenna instead (M3e), his helmet left as it is.
 */
export function modelMark(kit: SoldierKit): Color3 | undefined {
  return kit === 'sergeant' ? undefined : MARKS[kit];
}

/**
 * A body made elsewhere (the model soldier, `soldierModel`) with this kit's gun
 * merged in (`model`, from the weapon pack, or else the one built here), and
 * for a kit with a mark his pack, fuel bottles or radio (the sergeant's) in it: the body
 * keeps its own uvs, the parts point at the sheet's blank corner.
 */
export function withKit(
  scene: Scene,
  body: Mesh,
  faction: Faction,
  kit: SoldierKit,
  model?: Mesh,
): Mesh {
  const parts = tie(gunParts(scene, kit, model), 'gun');
  const mark = MARKS[kit];
  if (mark !== undefined) {
    const packed = shiftBack(pack(scene, UNIFORMS[faction], kit, mark), MODEL_PACK_BACK);
    parts.push(...tie(packed, 'chest'));
  }
  return merge(parts, [body]);
}

/** Moves `parts` back (−z) by `by`. */
function shiftBack(parts: Mesh[], by: number): Mesh[] {
  for (const part of parts) {
    part.position.z -= by;
    part.bakeCurrentTransformIntoVertices();
  }
  return parts;
}

/**
 * Just the gun (`model`, or the one built here) and the arms holding it, where
 * he'd hold them: what he sees of himself. `arms` are the model soldier's own
 * (`buildFirstPersonArms`, M3d), textured; without them, the body built in
 * code's.
 */
export function buildHeldGun(
  scene: Scene,
  faction: Faction,
  kit: SoldierKit,
  model?: Mesh,
  arms?: Mesh,
): Mesh {
  if (arms !== undefined) {
    return merge(gunParts(scene, kit, model), [arms]);
  }
  const uniform = UNIFORMS[faction];
  const grip = kit === 'rocket' ? ROCKET_GRIP : RIFLE_GRIP;
  return merge([
    ...arm(scene, uniform, grip.left, -1),
    ...arm(scene, uniform, grip.right, 1),
    ...gunParts(scene, kit, model),
  ]);
}

/** His gun alone (`model`, or the one built here), for when he has dropped it. */
export function buildGun(scene: Scene, kit: SoldierKit, model?: Mesh): Mesh {
  return merge(gunParts(scene, kit, model));
}

/** The gun from the weapon pack when he has one (M4), or the one built here. */
function gunParts(scene: Scene, kit: SoldierKit, model: Mesh | undefined): Mesh[] {
  return model === undefined ? gun(scene, kit) : [model];
}

/** Thigh, shin with its knee pad, and boot, straight down from the hip. */
function leg(scene: Scene, { cloth, vest, boots }: Uniform, side: 'left' | 'right'): Mesh[] {
  const x = side === 'left' ? -HIP.apart : HIP.apart;
  const knee = HIP.height - KNEE;
  const ankle = knee - SHIN;
  return [
    ...tie(
      [limb(scene, [x, HIP.height, 0], [x, knee, 0], [0.066, 0.046], cloth, 1)],
      `thigh-${side}`,
    ),
    ...tie(
      [
        limb(scene, [x, knee, 0], [x, ankle + 0.05, -0.004], [0.046, 0.034], cloth, 1),
        limb(scene, [x, knee + 0.012, 0.028], [x, knee - 0.03, 0.03], [0.026, 0.024], vest),
        limb(scene, [x, ankle + 0.085, 0], [x, ankle + 0.02, 0], [0.04, 0.036], boots),
      ],
      `shin-${side}`,
    ),
    ...tie(
      [
        rounded(
          scene,
          [
            { y: 0, halfWidth: 0.038, halfDepth: 0.078, x, z: 0.028 },
            { y: 0.02, halfWidth: 0.04, halfDepth: 0.08, x, z: 0.028 },
            { y: 0.045, halfWidth: 0.034, halfDepth: 0.06, x, z: 0.015 },
            { y: 0.07, halfWidth: 0.03, halfDepth: 0.035, x, z: 0 },
          ],
          boots,
        ),
      ],
      `foot-${side}`,
    ),
  ];
}

/** Every vertex of `parts` moves with `joint`, and with it alone. */
function tie(parts: Mesh[], joint: Joint): Mesh[] {
  const index = JOINTS.indexOf(joint);
  for (const part of parts) {
    const count = part.getTotalVertices();
    const indices = new Array<number>(count * 4).fill(0);
    const weights = new Array<number>(count * 4).fill(0);
    for (let i = 0; i < count; i++) {
      indices[i * 4] = index;
      weights[i * 4] = 1;
    }
    part.setVerticesData(VertexBuffer.MatricesIndicesKind, indices);
    part.setVerticesData(VertexBuffer.MatricesWeightsKind, weights);
  }
  return parts;
}

function torso(
  scene: Scene,
  { cloth, vest }: Uniform,
): { readonly hips: Mesh[]; readonly upper: Mesh[] } {
  const pouch = (x: number, z: number, width: number): Mesh =>
    box(scene, [width, 0.06, 0.035], [x, 0.545, z], shade(vest, 0.85));
  const belly: Slice = { y: 0.5, halfWidth: 0.102, halfDepth: 0.07 };
  const hips = [
    rounded(
      scene,
      [
        { y: 0.4, halfWidth: 0.07, halfDepth: 0.055 },
        { y: 0.44, halfWidth: 0.108, halfDepth: 0.075 },
        belly,
        { y: 0.53, halfWidth: 0.08, halfDepth: 0.055 },
      ],
      cloth,
      1,
    ),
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
  ];
  const upper = [
    // Waist to collar: widest across the chest, sloping to the neck.
    rounded(
      scene,
      [
        { y: 0.47, halfWidth: 0.085, halfDepth: 0.058 },
        belly,
        { y: 0.6, halfWidth: 0.118, halfDepth: 0.078 },
        { y: 0.7, halfWidth: 0.135, halfDepth: 0.08 },
        { y: 0.76, halfWidth: 0.11, halfDepth: 0.066 },
        { y: 0.79, halfWidth: 0.055, halfDepth: 0.05 },
      ],
      cloth,
      1,
    ),
    // The plate carrier over it, with its magazine pouches.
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
    pouch(-0.055, 0.1, 0.045),
    pouch(0, 0.106, 0.045),
    pouch(0.055, 0.1, 0.045),
  ];
  return { hips, upper };
}

function head(scene: Scene, helmet: Color3): Mesh[] {
  return [...face(scene), ...helmetShell(scene, helmet)];
}

/** The band round a sergeant's cap (P3): red, so you can pick him out of his squad. */
const CAP_BAND = hex('#8c2a22');

/**
 * A sergeant's peaked cap (P3) instead of a helmet: taller, flat on top,
 * with a band and a visor, so his outline differs from across the arena.
 */
function cap(scene: Scene, color: Color3): Mesh[] {
  return [
    rounded(
      scene,
      [
        { y: 0.868, halfWidth: 0.056, halfDepth: 0.064, z: -0.004 },
        { y: 0.9, halfWidth: 0.058, halfDepth: 0.066, z: -0.004 },
        { y: 0.94, halfWidth: 0.068, halfDepth: 0.08, z: 0.006 },
        { y: 0.965, halfWidth: 0.07, halfDepth: 0.082, z: 0.008 },
        { y: 0.972, halfWidth: 0.05, halfDepth: 0.06, z: 0.008 },
      ],
      color,
      0.8,
    ),
    box(scene, [0.118, 0.022, 0.13], [0, 0.888, -0.004], CAP_BAND),
    // The visor, tipped down a little at the front.
    box(scene, [0.1, 0.008, 0.05], [0, 0.878, 0.075], shade(color, 0.6)),
  ];
}

/** His neck, head and goggles: the same under a helmet or a cap. */
function face(scene: Scene): Mesh[] {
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
  ];
}

/** Low at the back and sides, a short brim in front, a round crown. */
function helmetShell(scene: Scene, helmet: Color3): Mesh[] {
  return [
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

function arm(scene: Scene, { cloth, vest }: Uniform, grip: Grip['left'], side: 1 | -1): Mesh[] {
  const { elbow, hand } = grip;
  const shoulder: Place = [side * SHOULDER.apart, SHOULDER.height, 0];
  const knuckles: Place = [hand[0] - side * 0.012, hand[1] + 0.005, hand[2] + 0.02];
  return [
    limb(scene, shoulder, elbow, [UPPER_ARM_RADIUS, 0.036], cloth, 1),
    limb(scene, elbow, hand, [0.036, 0.026], cloth, 1),
    limb(scene, hand, knuckles, [0.027, 0.023], vest),
  ];
}

function pack(scene: Scene, { vest }: Uniform, kit: SoldierKit, mark: Color3): Mesh[] {
  if (kit === 'sergeant') {
    return radio(scene, mark);
  }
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

/**
 * The sergeant's radio (M3e): a squared-off pack, its dials on top, and a whip
 * antenna from its left corner, a knob at its tip. The whip stands along his
 * spine, flush with the pack's back, leaning out a little to his left: lying
 * on his back, it lies on the floor, neither through it nor propping him up. The whip is
 * drawn about three and a half times as thick as a real one and reaches a head above his
 * helmet, so the squad's leader can be picked out from the game's camera
 * (T-253): thinner, it broke up into a dotted hairline there.
 */
export const RADIO = {
  /** The pack's middle and half its size (u), on the body built in code. */
  center: [0, 0.6375, -0.124],
  half: [0.082, 0.0975, 0.045],
  /** Where the whip leaves the pack, and where its tip is (u). */
  whipFoot: [-0.06, 0.745, -0.155],
  whipTip: [-0.085, 1.17, -0.16],
  /** Its radius at the foot and at the tip. */
  whip: [0.011, 0.008],
  /** The knob's radius. */
  knob: 0.014,
} as const;

function radio(scene: Scene, mark: Color3): Mesh[] {
  const dials = shade(mark, 0.55);
  const [x, y, z] = RADIO.whipFoot;
  const [tipX, tipY, tipZ] = RADIO.whipTip;
  const [, middle, back] = RADIO.center;
  const [halfWidth, halfHeight, halfDepth] = RADIO.half;
  const bottom = middle - halfHeight;
  const top = middle + halfHeight;
  // Its edges rounded off: a little smaller at the bottom and top.
  const edge = { halfWidth: halfWidth - 0.012, halfDepth: halfDepth - 0.01, z: back + 0.004 };
  return [
    rounded(
      scene,
      [
        { y: bottom, ...edge },
        { y: bottom + 0.015, halfWidth, halfDepth, z: back },
        { y: top - 0.02, halfWidth, halfDepth, z: back },
        { y: top, ...edge },
      ],
      mark,
      0.5,
    ),
    // Two knobs and the handset's socket on top, and the whip's base.
    limb(scene, [0.03, 0.73, -0.12], [0.03, 0.755, -0.12], [0.012, 0.012], dials),
    limb(scene, [0.0, 0.73, -0.112], [0.0, 0.75, -0.112], [0.01, 0.01], dials),
    box(scene, [0.03, 0.02, 0.02], [0.05, 0.735, -0.145], dials),
    limb(scene, [x, 0.72, z], [x, y + 0.02, z], [0.013, 0.011], STEEL),
    limb(scene, RADIO.whipFoot, RADIO.whipTip, RADIO.whip, STEEL),
    limb(scene, RADIO.whipTip, [tipX, tipY + 0.012, tipZ], [RADIO.knob, RADIO.knob], STEEL),
  ];
}

/** How far (× its radius) a limb's rounded end reaches past its end point (`softShapes.limb`). */
const ROUNDED_END = 0.9;

/**
 * His gun, where `HOLDS` says he holds it (P1): its muzzle is where the sim's
 * shots leave, so what you see fire is what fires.
 */
function gun(scene: Scene, kit: SoldierKit): Mesh[] {
  const { right: x, height: y, reach } = HOLDS[kit];
  const tube = (from: number, to: number, radius: number, color = STEEL): Mesh =>
    limb(scene, [x, y, from], [x, y, to], [radius, radius], color);
  /** The last tube, its rounded end at the tip. */
  const muzzle = (from: number, radius: number, color = STEEL): Mesh =>
    tube(from, reach - ROUNDED_END * radius, radius, color);
  switch (kit) {
    case 'sergeant':
      // A submachine gun (P3): folding wire stock, short receiver, the magazine straight down, a short barrel.
      return [
        limb(scene, [x, y - 0.02, -0.06], [x, y - 0.005, 0.05], [0.006, 0.006], STEEL),
        box(scene, [0.03, 0.05, 0.17], [x, y, 0.13], STEEL),
        box(scene, [0.02, 0.11, 0.028], [x, y - 0.075, 0.17], STEEL),
        box(scene, [0.02, 0.06, 0.025], [x, y - 0.045, 0.085], WOOD),
        tube(0.215, 0.33, 0.016),
        muzzle(0.33, 0.009),
      ];
    case 'rifle':
      return [
        box(scene, [0.024, 0.05, 0.12], [x, y - 0.012, 0.03], WOOD),
        box(scene, [0.028, 0.048, 0.15], [x, y, 0.16], STEEL),
        box(scene, [0.03, 0.036, 0.11], [x, y + 0.002, 0.285], WOOD),
        box(scene, [0.02, 0.085, 0.034], [x, y - 0.06, 0.2], STEEL),
        muzzle(0.33, 0.009),
        box(scene, [0.008, 0.026, 0.01], [x, y + 0.02, 0.44], STEEL),
      ];
    case 'machine-gun':
      return [
        box(scene, [0.03, 0.06, 0.13], [x, y - 0.012, 0.02], STEEL),
        box(scene, [0.05, 0.07, 0.2], [x, y, 0.17], STEEL),
        box(scene, [0.07, 0.085, 0.1], [x - 0.035, y - 0.07, 0.19], shade(STEEL, 1.5)),
        tube(0.27, 0.44, 0.021),
        muzzle(0.44, 0.012),
        limb(scene, [x, y - 0.015, 0.5], [x - 0.035, y - 0.02, 0.38], [0.007, 0.006], STEEL),
        limb(scene, [x, y - 0.015, 0.5], [x + 0.035, y - 0.02, 0.38], [0.007, 0.006], STEEL),
      ];
    case 'rocket':
      return [
        limb(scene, [x, y, -0.24], [x, y, 0.4], [0.04, 0.04], hex('#4d5238')),
        limb(scene, [x, y, -TUBE_BACK], [x, y, -0.22], [0.058, 0.042], STEEL),
        muzzle(0.38, 0.052),
        box(scene, [0.02, 0.07, 0.03], [x, y - 0.06, 0.17], STEEL),
        box(scene, [0.03, 0.045, 0.06], [x - 0.055, y + 0.02, 0.12], STEEL),
      ];
    case 'flamer':
      return [
        box(scene, [0.03, 0.05, 0.16], [x, y - 0.005, 0.1], STEEL),
        tube(0.16, 0.4, 0.02),
        muzzle(0.4, 0.032),
        limb(scene, [x, y - 0.035, 0.2], [x, y - 0.035, 0.43], [0.01, 0.01], hex('#8a6a35')),
      ];
  }
}

function box(scene: Scene, [width, height, depth]: Place, [x, y, z]: Place, color: Color3): Mesh {
  const mesh = MeshBuilder.CreateBox('soldier-part', { width, height, depth }, scene);
  mesh.position.set(x, y, z);
  mesh.bakeCurrentTransformIntoVertices();
  return paint(mesh, color);
}

/** `parts` (built here, colored by vertex) and `textured` (with their own uvs) in one mesh. */
function merge(parts: Mesh[], textured: readonly Mesh[] = []): Mesh {
  for (const part of parts) {
    // Merging needs every part to carry the same kinds of data.
    const count = part.getTotalVertices();
    const uvs = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      uvs[i * 2] = BLANK_UV[0];
      uvs[i * 2 + 1] = BLANK_UV[1];
    }
    part.setVerticesData(VertexBuffer.UVKind, uvs);
  }
  const merged = Mesh.MergeMeshes([...textured, ...parts], true);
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
