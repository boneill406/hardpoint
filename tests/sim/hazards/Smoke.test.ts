import { describe, expect, it } from 'vitest';
import { Smoke } from '../../../src/sim/hazards/Smoke';

const DEF = { radius: 5, seconds: 4, thinSeconds: 1, ahead: 1 };

function aged(smoke: Smoke, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    smoke.step(1 / 60);
  }
}

describe('Smoke', () => {
  it('blocks its full radius until it starts to thin', () => {
    const smoke = new Smoke(DEF);
    expect(smoke.radius).toBe(5);
    aged(smoke, 3);
    expect(smoke.radius).toBeCloseTo(5, 9);
  });

  it('shrinks to nothing over its last second', () => {
    const smoke = new Smoke(DEF);
    aged(smoke, 3.5);
    expect(smoke.radius).toBeCloseTo(2.5, 6);
    expect(smoke.strength).toBeCloseTo(0.5, 6);
  });

  it('reports cleared on the tick it runs out', () => {
    const smoke = new Smoke(DEF);
    let cleared = false;
    let ticks = 0;
    while (!cleared) {
      cleared = smoke.step(1 / 60);
      ticks++;
    }
    expect(ticks).toBe(240);
    expect(smoke.radius).toBe(0);
  });
});
