import { describe, expect, it } from 'vitest';
import { gunRecoil, RECOIL, visualScaleOf } from '../../src/render/vfx/effects';
import { HEAVY_CANNON, LIGHT_CANNON, MACHINE_GUN } from '../../src/sim/defs/weapons';

describe('weapon visual scale', () => {
  it('defaults to 1 when a weapon sets none', () => {
    expect(visualScaleOf(MACHINE_GUN)).toBe(1);
    expect(gunRecoil(MACHINE_GUN)).toEqual(RECOIL['thin-tube']);
  });

  it('the heavy cannon kicks further and returns slower than the light one', () => {
    const light = gunRecoil(LIGHT_CANNON);
    const heavy = gunRecoil(HEAVY_CANNON);
    expect(heavy.kick).toBeGreaterThan(light.kick);
    expect(heavy.returnTime).toBeGreaterThan(light.returnTime);
  });
});
