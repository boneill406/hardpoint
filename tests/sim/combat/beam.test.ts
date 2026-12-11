import { describe, expect, it } from 'vitest';
import { beamIntensity } from '../../../src/sim/combat/beam';

const BEAM = { range: 100, falloff: { fullTo: 6, farAt: 30, farFraction: 0.3 } };

describe('beamIntensity', () => {
  it('is full out to fullTo, falls evenly to farFraction at farAt, and stays there', () => {
    expect(beamIntensity(BEAM, 0)).toBe(1);
    expect(beamIntensity(BEAM, 6)).toBe(1);
    expect(beamIntensity(BEAM, 18)).toBeCloseTo(0.65, 9);
    expect(beamIntensity(BEAM, 30)).toBe(0.3);
    expect(beamIntensity(BEAM, 60)).toBe(0.3);
  });
});
