import { describe, expect, it } from 'vitest';
import { casingOf } from '../../src/render/vfx/effects';
import { AUTOCANNON, LASER, LIGHT_CANNON, MACHINE_GUN } from '../../src/sim/defs/weapons';

describe('casingOf', () => {
  it('an automatic cannon throws its own case as each round fires; a loaded gun during the reload', () => {
    expect(casingOf(AUTOCANNON)).toBe('autocannon');
    expect(casingOf(LIGHT_CANNON)).toBe('cannon');
    expect(casingOf(MACHINE_GUN)).toBe('mg');
    expect(casingOf(LASER)).toBeUndefined();
  });
});
