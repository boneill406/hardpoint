import { Color3 } from '@babylonjs/core';
import type { Mesh, StandardMaterial } from '@babylonjs/core';
import { MINE_LOOK } from '../../mineBlink';
import type { GunContext } from './GunContext';

// What a utility slot carries, stowed on the rear deck: each shows what it
// puts down. They have no barrel, so they are placed from the hardpoint, which
// is behind the hull (where things are dropped); everything here sits forward
// of it, over the deck, so nothing sticks out of the hull's collision box.

/** The deck's top above the hardpoint, and how far ahead of it the hull's back edge is (u). */
const DECK = 0.39;
const EDGE = 0.32;

const EMP_CORE = Color3.FromHexString('#2a6fb0');
const LAMP_RED = Color3.FromHexString('#ff3b30');
const HAZARD = Color3.FromHexString('#d9a92a');
const PLATE = Color3.FromHexString('#4a524c');
const CANISTER = Color3.FromHexString('#9a9d92');

/** Two racks of mines on edge, like plates in a rack, behind a chute. */
export function mineRack(gun: GunContext): void {
  box(gun, [0.82, 0.05, 0.34], [0, 0, 0], gun.dark);
  const body = gun.parts.material('mine', Color3.FromHexString(MINE_LOOK.body));
  for (const x of [-0.22, 0.22]) {
    for (let i = 0; i < 3; i++) {
      // Lying tilted back, so the round lids show from the high camera.
      const at = [x, 0.11 + i * 0.015, 0.02 + i * 0.1] as const;
      const mine = disc(gun, 0.3, 0.06, at, body);
      mine.rotation.x = -0.5;
      const lamp = disc(gun, 0.08, 0.075, at, gun.glow('mine-lamp', LAMP_RED, 0.5));
      lamp.rotation.x = -0.5;
    }
  }
  for (const x of [-0.42, 0, 0.42]) {
    box(gun, [0.04, 0.16, 0.34], [x, 0.04, 0], gun.steel);
  }
}

/** A squat emitter: a blue core between steel rings, on a round base. */
export function empEmitter(gun: GunContext): void {
  box(gun, [0.6, 0.06, 0.34], [0, 0, 0], gun.dark);
  disc(gun, 0.2, 0.3, [0, 0.16, 0.17], gun.glow('emp-core', EMP_CORE, 0.35), 16);
  for (const y of [0.08, 0.17, 0.26]) {
    disc(gun, 0.36, 0.035, [0, y, 0.17], gun.steel, 16);
  }
  for (const x of [-0.24, 0.24]) {
    box(gun, [0.1, 0.16, 0.26], [x, 0.04, 0.04], gun.armor);
  }
}

/** Two banks of smoke dischargers, fanned outward. */
export function smokeBanks(gun: GunContext): void {
  for (const side of [-1, 1]) {
    box(gun, [0.34, 0.07, 0.3], [side * 0.26, 0, 0.02], gun.dark);
    const pale = gun.parts.material('smoke-canister', CANISTER);
    for (let i = 0; i < 3; i++) {
      const at = [side * (0.13 + i * 0.12), 0.13, 0.17] as const;
      const tube = disc(gun, 0.13, 0.22, at, gun.armor, 10);
      const cap = disc(gun, 0.1, 0.24, at, pale, 10);
      for (const mesh of [tube, cap]) {
        mesh.rotation.z = -side * (0.15 + i * 0.22);
      }
    }
  }
}

/** The sentry folded up: its round base, its block, and its gun laid across. */
export function stowedSentry(gun: GunContext): void {
  box(gun, [0.74, 0.05, 0.34], [0, 0, 0], gun.dark);
  disc(gun, 0.34, 0.09, [-0.1, 0.09, 0.17], gun.steel, 16);
  box(gun, [0.26, 0.14, 0.24], [-0.1, 0.13, 0.05], gun.light);
  const barrel = disc(gun, 0.07, 0.36, [0.2, 0.2, 0.17], gun.steel, 10);
  barrel.rotation.z = Math.PI / 2;
  disc(
    gun,
    0.08,
    0.04,
    [-0.1, 0.29, 0.17],
    gun.glow('sentry-lamp', new Color3(0.35, 1, 0.45), 0.6),
  );
}

/** The barricade's plates stacked flat, with its hazard stripes on top. */
export function plateStack(gun: GunContext): void {
  const plate = gun.parts.material('barricade-plate', PLATE);
  const stripe = gun.parts.material('barricade-stripe', HAZARD);
  for (let i = 0; i < 3; i++) {
    box(gun, [0.86 - i * 0.04, 0.045, 0.34 - i * 0.02], [0, i * 0.06, 0.005 * i], plate);
  }
  for (const x of [-0.3, -0.1, 0.1, 0.3]) {
    const mark = box(gun, [0.07, 0.012, 0.3], [x, 0.165, 0.02], stripe);
    mark.rotation.y = 0.35;
  }
  for (const x of [-0.36, 0.36]) {
    box(gun, [0.05, 0.2, 0.36], [x, -0.01, -0.01], gun.dark);
  }
}

type At = readonly [right: number, up: number, forward: number];

/** A box standing on the deck at `at` (its back edge `forward` of the hull's). */
function box(gun: GunContext, size: At, [x, up, forward]: At, material: StandardMaterial): Mesh {
  const [, height, length] = size;
  const y = DECK + up + height / 2;
  return gun.box(size, EDGE + forward + length, material, { x, y });
}

/** An upright cylinder centered `up` above the deck. */
function disc(
  gun: GunContext,
  diameter: number,
  height: number,
  [x, up, forward]: At,
  material: StandardMaterial,
  sides = 14,
): Mesh {
  return gun.parts.disc('gun', { diameter, height, sides }, material, {
    parent: gun.gun,
    at: [x, DECK + up, EDGE + forward],
  });
}
