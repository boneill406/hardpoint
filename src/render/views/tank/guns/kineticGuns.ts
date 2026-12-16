import { ROTARY_BARRELS } from '../tankMotion';
import type { GunContext } from './GunContext';

// Guns that fire bullets and shells. Seen from high above, so what tells them
// apart is their outline from the top: brakes, jackets, drums and boxes.

/** The cannon's box muzzle brake (u). */
const BRAKE = { width: 0.2, height: 0.17, depth: 0.14 };
/** A heavy's bore evacuator: the thick sleeve half way along its tube. */
const SLEEVE = { length: 0.3, width: 1.5 };

/** A tube in its tank's own style: boxy or double-baffle brake (medium), plain (light) or sleeved (heavy). */
export function cannon(gun: GunContext): void {
  const { diameter, brake, sleeve } = gun.bodyTube;
  const front = brake === 'none' ? 0 : BRAKE.depth / 2;
  gun.tube(diameter, gun.length - front, -front, gun.hot);
  if (brake === 'box') {
    gun.box([BRAKE.width, BRAKE.height, BRAKE.depth], 0, gun.dark);
  } else if (brake === 'baffles') {
    for (const front of [0, -0.1]) {
      gun.tube(0.21, 0.05, front, gun.dark);
    }
    gun.tube(diameter * 1.15, 0.2, -0.01, gun.steel);
  } else {
    gun.tube(diameter * 1.25, 0.06, 0, gun.dark);
  }
  if (sleeve) {
    gun.tube(diameter * SLEEVE.width, SLEEVE.length, -(gun.length - SLEEVE.length) / 2, gun.hot);
  }
}

/** Thick stepped tube, bore evacuator, and a wide two-chamber brake. */
export function heavyCannon(gun: GunContext): void {
  const { length } = gun;
  gun.tube(0.17, length - 0.1, -0.1, gun.hot);
  gun.tube(0.25, length * 0.3, -length * 0.7, gun.armor);
  gun.tube(0.23, 0.26, -length * 0.38, gun.steel);
  for (const front of [0, -0.14]) {
    gun.box([0.32, 0.18, 0.08], front, gun.dark);
  }
  gun.box([0.2, 0.15, 0.24], -0.01, gun.steel);
}

/** Slim tube with a recoil spring round its root, a slotted brake and an ammunition box. */
export function autocannon(gun: GunContext): void {
  const { length } = gun;
  gun.tube(0.09, length, 0, gun.hot);
  gun.tube(0.14, 0.14, 0, gun.dark);
  const spring = length * 0.45;
  gun.tube(0.12, spring, -length + spring, gun.steel);
  for (let i = 0; i < 5; i++) {
    gun.tube(0.17, 0.035, -length + spring - 0.02 - (i * spring) / 5, gun.dark);
  }
  gun.box([0.16, 0.16, 0.24], -length * 0.5, gun.armor, { x: 0.15 });
}

/** A light gun in a vented cooling jacket. */
export function machineGun(gun: GunContext): void {
  const { length } = gun;
  gun.tube(0.055, length, 0, gun.hot, { sides: 8 });
  gun.tube(0.09, 0.07, 0, gun.dark, { sides: 10 });
  const jacket = length * 0.55;
  gun.tube(0.1, jacket, -length + jacket, gun.steel, { sides: 8 });
  for (let i = 0; i < 3; i++) {
    gun.tube(0.106, 0.025, -length + jacket * (0.85 - i * 0.27), gun.bore, { sides: 8 });
  }
}

/** Longer and fatter, with cooling rings, a flared flash hider and a square receiver. */
export function heavyMg(gun: GunContext): void {
  const { length } = gun;
  gun.tube(0.08, length, 0, gun.hot, { sides: 10 });
  gun.tube(0.08, 0.12, 0, gun.dark, { mouth: 0.15 });
  for (let i = 0; i < 4; i++) {
    gun.tube(0.13, 0.03, -length * (0.2 + i * 0.08), gun.steel);
  }
  gun.box([0.17, 0.16, length * 0.5], -length * 0.5, gun.dark);
  gun.box([0.13, 0.14, 0.16], -length * 0.5, gun.armor, { x: -0.14 });
}

/** Six long, thin barrels in a ring that turns, held by two plates, out of a drum-shaped motor housing. */
export function rotary(gun: GunContext): void {
  const { length } = gun;
  const housing = length * 0.3;
  const parent = gun.spinner();
  for (let i = 0; i < ROTARY_BARRELS; i++) {
    const angle = (2 * Math.PI * i) / ROTARY_BARRELS;
    const [x, y] = [Math.sin(angle) * 0.055, Math.cos(angle) * 0.055];
    gun.tube(0.04, length - housing, 0, gun.hot, { x, y, sides: 8, parent });
  }
  gun.tube(0.04, length - housing, -0.03, gun.bore, { sides: 8, parent });
  for (const front of [-0.04, -length * 0.42]) {
    gun.tube(0.165, 0.04, front, gun.dark, { sides: ROTARY_BARRELS * 2, parent });
    // A pale bolt on the rim, so the turning shows even though the ring repeats itself.
    gun.tube(0.05, 0.042, front + 0.001, gun.light, { y: 0.065, sides: 6, parent });
  }
  gun.tube(0.152, length - housing - 0.01, -0.005, gun.spinBlur());
  gun.tube(0.2, housing, -length + housing, gun.armor);
  gun.tube(0.215, 0.04, -length + housing, gun.dark);
  gun.box([0.11, 0.12, housing * 0.9], -length + housing * 0.95, gun.dark, { x: -0.13 });
}
