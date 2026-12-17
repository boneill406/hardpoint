import { describe, expect, it } from 'vitest';
import { deathOf } from '../../../src/render/views/infantry/deathOf';
import { chooseFall } from '../../../src/render/views/infantry/deaths';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';

const HIT: SimEvents['Hit'] = {
  target: 7,
  attacker: 1,
  weapon: 'Machine gun',
  face: 'front',
  damage: 4,
  healthLeft: 0,
  destroyed: true,
  // Struck on his south side: pushed north (+z).
  point: new Vec2(0, -0.2),
};

describe('deathOf', () => {
  it('tells bullets, shells, blasts, fire and tracks apart', () => {
    const cause = (hit: Partial<SimEvents['Hit']>): string =>
      deathOf({ ...HIT, ...hit }, Vec2.ZERO, undefined).cause;
    expect(cause({})).toBe('shot');
    expect(cause({ weapon: 'Rifle' })).toBe('shot');
    expect(cause({ weapon: 'Light cannon' })).toBe('shell');
    expect(cause({ weapon: 'Shoulder rocket' })).toBe('blast');
    expect(cause({ weapon: 'Fuel tank', splash: true })).toBe('blast');
    expect(cause({ weapon: 'Burning', burning: true })).toBe('burned');
    expect(cause({ weapon: 'Flamethrower', continuous: true })).toBe('burned');
    expect(cause({ weapon: 'Run over' })).toBe('run-over');
  });

  it('he is driven away from where he was hit, or from what ran him over', () => {
    expect(deathOf(HIT, Vec2.ZERO, undefined).push).toBeCloseTo(0);
    const east = deathOf({ ...HIT, weapon: 'Run over' }, Vec2.ZERO, new Vec2(-2, 0));
    expect(east.push).toBeCloseTo(Math.PI / 2);
  });
});

describe('chooseFall', () => {
  it('shot from the front he goes back or crumples; from behind, forward', () => {
    const names = (push: number): Set<string> =>
      new Set([0, 1, 2, 3].map((seed) => chooseFall({ cause: 'shot', push, seed }, 0, false).name));
    expect(names(Math.PI).size).toBe(4);
    expect(names(Math.PI)).not.toContain('forward');
    expect(names(0)).toContain('forward');
    expect(names(0)).not.toContain('backward');
  });

  it('a blast throws him further than a bullet, and one lying down just goes limp', () => {
    const fall = (cause: 'shot' | 'blast', down: boolean): ReturnType<typeof chooseFall> =>
      chooseFall({ cause, push: Math.PI, seed: 0 }, 0, down);
    expect(fall('blast', false).thrown?.far).toBeGreaterThan(fall('shot', false).thrown?.far ?? 0);
    expect(fall('shot', true).name).toBe('already down');
    expect(fall('blast', true).thrown).toBeDefined();
  });
});
