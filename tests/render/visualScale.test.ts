import { describe, expect, it } from 'vitest';
import {
  casingScaleOf,
  flameStretch,
  gunRecoil,
  RECOIL,
  visualScaleOf,
} from '../../src/render/vfx/effects';
import { degToRad } from '../../src/sim/core/angles';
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

  it('a heavy gun’s spent case is only a little bigger than its kind’s (P15)', () => {
    expect(casingScaleOf(MACHINE_GUN)).toBe(1);
    const heavy = casingScaleOf(HEAVY_CANNON);
    expect(heavy).toBeGreaterThan(casingScaleOf(LIGHT_CANNON));
    expect(heavy).toBeLessThan(1.1);
    expect(heavy / casingScaleOf(LIGHT_CANNON)).toBeLessThan(
      visualScaleOf(HEAVY_CANNON) / visualScaleOf(LIGHT_CANNON),
    );
  });
});

describe('flame stretch (walker spike)', () => {
  it('the flamethrower is unstretched; the projector runs longer and narrower; cover shortens it', () => {
    expect(flameStretch(6, degToRad(25)).speed).toBeCloseTo(1, 9);
    expect(flameStretch(6, degToRad(25)).spread).toBeCloseTo(1, 9);
    const projector = flameStretch(11, degToRad(12));
    expect(projector.speed).toBeCloseTo(11 / 6, 9);
    expect(projector.spread).toBeCloseTo(Math.tan(degToRad(6)) / Math.tan(degToRad(12.5)), 9);
    expect(flameStretch(3, degToRad(25)).speed).toBeCloseTo(0.5, 9);
  });
});
