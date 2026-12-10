import { describe, expect, it } from 'vitest';
import { WeaponMount } from '../../../src/sim/combat/WeaponMount';
import { LIGHT_CANNON, MORTAR } from '../../../src/sim/defs/weapons';
import { PLAYER_TANK } from '../../../src/sim/defs/vehicles';

const HARDPOINT = PLAYER_TANK.hardpoints[0]!;
const TICK = 1 / 60;

function settle(mount: WeaponMount, speed: number, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    mount.updatePlanted(speed, TICK);
  }
}

describe('WeaponMount planted (stationary weapons)', () => {
  it('a weapon without a stationary rule is always planted', () => {
    const mount = new WeaponMount(HARDPOINT, LIGHT_CANNON);
    settle(mount, 8, 1);
    expect(mount.planted).toBe(true);
  });

  it('the mortar plants after 0.5 s below 0.3 u/s', () => {
    const mount = new WeaponMount(HARDPOINT, MORTAR);
    settle(mount, 0.2, 29);
    expect(mount.planted).toBe(false);
    settle(mount, 0.2, 1);
    expect(mount.planted).toBe(true);
  });

  it('moving resets the settle time', () => {
    const mount = new WeaponMount(HARDPOINT, MORTAR);
    settle(mount, 0, 25);
    settle(mount, 1, 1);
    settle(mount, 0, 25);
    expect(mount.planted).toBe(false);
  });
});
