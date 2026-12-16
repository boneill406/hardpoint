import { Color3 } from '@babylonjs/core';
import { POD_LIFT } from '../../muzzlePose';
import type { GunContext } from './GunContext';

const WARHEAD = Color3.FromHexString('#b8472e');

/** A short fat barrel in front of a six-round revolver drum. */
export function grenadeLauncher(gun: GunContext): void {
  const { length } = gun;
  gun.tube(0.15, length * 0.3, 0, gun.hot);
  gun.tube(0.2, 0.07, 0, gun.dark);
  mouth(gun, 0.13);
  const drum = length * 0.42;
  const front = -length * 0.24; // clear of the turret's front, which hides the back third of a gun
  gun.tube(0.31, drum, front, gun.armor, { sides: 6 });
  for (let i = 0; i < 6; i++) {
    const angle = (2 * Math.PI * i) / 6;
    const at = { x: Math.sin(angle) * 0.115, y: Math.cos(angle) * 0.115 };
    gun.tube(0.09, drum + 0.03, front + 0.015, gun.dark, { ...at, sides: 8 });
  }
}

/** A stubby, very wide tube with reinforcing bands and a flared mouth. */
export function mortar(gun: GunContext): void {
  const { length } = gun;
  gun.tube(0.24, length, 0, gun.hot);
  gun.tube(0.25, 0.12, 0, gun.dark, { mouth: 0.32 });
  mouth(gun, 0.24);
  for (const at of [0.35, 0.55]) {
    gun.tube(0.28, 0.05, -length * at, gun.dark);
  }
  gun.box([0.36, 0.24, length * 0.3], -length * 0.7, gun.armor);
}

/** A boxy pod: two columns of two tubes, with warheads showing. */
export function missilePod(gun: GunContext): void {
  const { length } = gun;
  const depth = length + 0.1;
  gun.box([0.36, 0.3, depth], -0.02, gun.light, { y: POD_LIFT });
  // Its own steel: the walker's pod glows as it charges a salvo.
  gun.box([0.39, 0.33, 0.06], 0, gun.hot, { y: POD_LIFT });
  gun.box([0.39, 0.33, 0.06], -depth * 0.6, gun.hot, { y: POD_LIFT });
  gun.box([0.04, 0.32, depth * 0.8], -0.08, gun.dark, { y: POD_LIFT });
  for (const x of [-0.1, 0.1]) {
    for (const y of [POD_LIFT - 0.07, POD_LIFT + 0.07]) {
      gun.tube(0.12, 0.05, 0.008, gun.bore, { x, y });
      warhead(gun, x, y, 0.07);
    }
  }
}

/** The small pod (P42): two tubes side by side in a slim box. */
export function lightMissilePod(gun: GunContext): void {
  const { length } = gun;
  const depth = length + 0.1;
  gun.box([0.25, 0.14, depth], -0.02, gun.dark, { y: POD_LIFT });
  gun.box([0.27, 0.16, 0.05], 0, gun.hot, { y: POD_LIFT });
  for (const x of [-0.06, 0.06]) {
    gun.tube(0.1, 0.05, 0.008, gun.bore, { x, y: POD_LIFT });
    warhead(gun, x, POD_LIFT, 0.06);
  }
}

/** One big launch tube with bands, a sight box and its rocket's nose sticking out. */
export function heavyRocket(gun: GunContext): void {
  const { length } = gun;
  gun.tube(0.3, length + 0.12, 0, gun.armor, { sides: 16 });
  for (const at of [0, 0.45, 0.9]) {
    gun.tube(0.34, 0.06, -length * at, gun.dark, { sides: 16 });
  }
  gun.tube(0.26, 0.02, 0.008, gun.bore, { sides: 16 });
  warhead(gun, 0, 0, 0.18);
  gun.box([0.1, 0.1, 0.2], -length * 0.5, gun.steel, { x: 0.17, y: 0.1 });
}

/** A wide flat rack: three columns of small tubes, two deep. */
export function swarmLauncher(gun: GunContext): void {
  const { length } = gun;
  const depth = length + 0.06;
  gun.box([0.42, 0.24, depth], -0.02, gun.light, { y: POD_LIFT });
  gun.box([0.45, 0.27, 0.04], 0, gun.dark, { y: POD_LIFT });
  for (const x of [-0.06, 0.06]) {
    gun.box([0.03, 0.25, depth * 0.85], -0.06, gun.dark, { x, y: POD_LIFT });
  }
  for (const x of [-0.12, 0, 0.12]) {
    for (const y of [POD_LIFT - 0.055, POD_LIFT + 0.055]) {
      gun.tube(0.085, 0.05, 0.008, gun.bore, { x, y, sides: 10 });
      warhead(gun, x, y, 0.05);
    }
  }
}

/** The dark inside of a tube, just proud of its end. */
function mouth(gun: GunContext, diameter: number): void {
  gun.tube(diameter, 0.02, 0.004, gun.bore);
}

/** A missile's red nose in its tube. */
function warhead(gun: GunContext, x: number, y: number, diameter: number): void {
  const red = gun.parts.material('warhead', WARHEAD);
  gun.tube(diameter, 0.07, 0.05, red, { x, y, mouth: 0.01, sides: 10 });
}
