import { Color3 } from '@babylonjs/core';
import type { GunContext } from './GunContext';

// Each takes the color of what it fires, so the gun and its shot match.
const COPPER = Color3.FromHexString('#b0703a');
const BLUE = Color3.FromHexString('#4aa8ff');
const RED = Color3.FromHexString('#ff3b30');
const GREEN = Color3.FromHexString('#58e06a');
const FLAME = Color3.FromHexString('#ff9a3c');
const FUEL_TANK = Color3.FromHexString('#8c3b2a');

/** A slim barrel through a row of copper coils. */
export function gauss(gun: GunContext): void {
  const { length } = gun;
  gun.tube(0.07, length, 0, gun.hot, { sides: 10 });
  const copper = gun.parts.material('copper', COPPER);
  for (let i = 0; i < 5; i++) {
    const front = -length * (0.06 + i * 0.14);
    gun.tube(0.18, 0.075, front, copper);
    gun.tube(0.13, 0.03, front - 0.075, gun.dark);
  }
  gun.box([0.2, 0.18, length * 0.26], -length * 0.74, gun.armor);
  gun.box([0.06, 0.19, length * 0.2], -length * 0.77, gun.glow('gauss-cell', BLUE, 0.5));
}

/** Two long flat rails with a lit gap between them, held by clamps. */
export function railgun(gun: GunContext): void {
  const { length } = gun;
  for (const x of [-0.075, 0.075]) {
    gun.box([0.06, 0.13, length], 0, gun.hot, { x });
  }
  gun.box([0.05, 0.05, length * 0.94], -0.04, gun.glow('rail-gap', BLUE, 0.45));
  for (let i = 0; i < 4; i++) {
    gun.box([0.25, 0.16, 0.07], -length * (0.1 + i * 0.19), gun.dark);
  }
  gun.box([0.28, 0.2, length * 0.24], -length * 0.76, gun.armor);
}

/** A square housing with cooling fins, and a lens on a short snout. */
export function laser(gun: GunContext): void {
  const { length } = gun;
  gun.tube(0.11, length * 0.4, -0.03, gun.hot);
  gun.tube(0.15, 0.06, -0.01, gun.dark);
  gun.tube(0.1, 0.03, 0, gun.glow('laser-lens', RED, 0.9));
  gun.box([0.18, 0.17, length * 0.62], -length * 0.38, gun.armor);
  for (let i = 0; i < 4; i++) {
    gun.box([0.26, 0.12, 0.03], -length * (0.46 + i * 0.12), gun.steel);
  }
  gun.box([0.04, 0.18, length * 0.5], -length * 0.42, gun.glow('laser-feed', RED, 0.5));
}

/** Three prongs round a glowing chamber. */
export function plasma(gun: GunContext): void {
  const { length } = gun;
  const glow = gun.glow('plasma-core', GREEN, 0.75);
  for (let i = 0; i < 3; i++) {
    const angle = Math.PI / 6 + (2 * Math.PI * i) / 3;
    const at = { x: Math.sin(angle) * 0.1, y: Math.cos(angle) * 0.1 };
    gun.tube(0.07, length * 0.42, 0, gun.hot, { ...at, mouth: 0.03, sides: 8 });
  }
  gun.tube(0.14, length * 0.2, -length * 0.2, glow, { mouth: 0.04 });
  gun.tube(0.27, 0.06, -length * 0.4, gun.dark);
  gun.tube(0.21, length * 0.2, -length * 0.48, glow);
  gun.tube(0.27, 0.06, -length * 0.68, gun.dark);
  gun.tube(0.23, length * 0.26, -length * 0.74, gun.armor);
}

/** A wide flared nozzle with a pilot flame, and two fuel bottles behind. */
export function flamethrower(gun: GunContext): void {
  const { length } = gun;
  gun.tube(0.11, length * 0.7, -0.2, gun.hot);
  gun.tube(0.13, 0.22, 0, gun.dark, { mouth: 0.26 });
  gun.tube(0.22, 0.02, 0.004, gun.bore);
  gun.tube(0.05, 0.1, 0, gun.glow('pilot', FLAME, 0.9), { y: 0.14, sides: 8 });
  const tank = gun.parts.material('fuel-tank', FUEL_TANK);
  for (const x of [-0.12, 0.12]) {
    gun.tube(0.14, length * 0.46, -length * 0.5, tank, { x });
    gun.tube(0.08, 0.05, -length * 0.5 + 0.05, gun.steel, { x });
  }
}

/** A long thin lance with a ringed nozzle, and a fuel line along it to one big bottle. */
export function flameProjector(gun: GunContext): void {
  const { length } = gun;
  gun.tube(0.08, length, 0, gun.hot, { sides: 10 });
  for (let i = 0; i < 3; i++) {
    gun.tube(0.16, 0.03, -0.02 - i * 0.07, gun.dark);
  }
  gun.tube(0.05, 0.08, -0.02, gun.glow('pilot', FLAME, 0.9), { y: 0.1, sides: 8 });
  gun.tube(0.04, length * 0.65, -0.24, gun.steel, { x: 0.08, sides: 6 });
  const tank = gun.parts.material('fuel-tank', FUEL_TANK);
  gun.tube(0.2, length * 0.32, -length * 0.68, tank);
  gun.tube(0.22, 0.04, -length * 0.8, gun.dark);
}
