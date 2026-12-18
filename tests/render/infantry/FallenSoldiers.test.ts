import { NullEngine, Scene, StandardMaterial, TransformNode } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import { BODIES, bodyOpacity } from '../../../src/render/views/infantry/deaths';
import { FallenSoldiers } from '../../../src/render/views/infantry/FallenSoldiers';
import { SoldierFigure } from '../../../src/render/views/infantry/SoldierFigure';
import { standingAt } from '../../../src/render/views/infantry/soldierMotion';
import { casingOpacity } from '../../../src/render/vfx/casingMotion';
import { CASINGS, CRATE_CHUNKS } from '../../../src/render/vfx/effects';
import { Vec2 } from '../../../src/sim/core/Vec2';

/** `count` riflemen shot down in `scene`, one after another, each kept by `fallen`. */
function shootDown(scene: Scene, fallen: FallenSoldiers, count: number): SoldierFigure[] {
  const material = new StandardMaterial('cloth', scene);
  return Array.from({ length: count }, (_, i) => {
    const root = new TransformNode(`root-${i}`, scene);
    const figure = new SoldierFigure(scene, `man-${i}`, 'insurgent', 'rifle', material, root);
    figure.pose(standingAt(new Vec2(i, 0), 0));
    figure.fall({ cause: 'shot', push: 0, seed: i + 1 });
    fallen.add(figure);
    return figure;
  });
}

describe('remains stay on the field (P11)', () => {
  it('a body stays solid until told to go, then fades', () => {
    expect(bodyOpacity(600, undefined)).toBe(1);
    expect(bodyOpacity(10 + BODIES.fade / 2, 10)).toBeCloseTo(0.5, 9);
    expect(bodyOpacity(10 + BODIES.fade, 10)).toBeUndefined();
  });

  it(`up to ${BODIES.keep} lie there; one more, and the one down longest goes`, () => {
    const scene = new Scene(new NullEngine());
    const fallen = new FallenSoldiers();
    const bodies = shootDown(scene, fallen, BODIES.keep);
    expect(bodies.some(({ leaving }) => leaving)).toBe(false);
    const [next] = shootDown(scene, fallen, 1);
    expect(bodies[0]?.leaving).toBe(true);
    expect(bodies.slice(1).some(({ leaving }) => leaving)).toBe(false);
    expect(next?.leaving).toBe(false);
  });

  it('a new run takes every body away at once', () => {
    const scene = new Scene(new NullEngine());
    const fallen = new FallenSoldiers();
    const bodies = shootDown(scene, fallen, 3);
    fallen.clear();
    scene.onBeforeRenderObservable.notifyObservers(scene);
    expect(bodies.every(({ root }) => root.isDisposed())).toBe(true);
  });

  it('casings and crate debris never fade on their own', () => {
    expect(casingOpacity(3600, CASINGS.lie, CASINGS.fade)).toBe(1);
    expect(casingOpacity(3600, CRATE_CHUNKS.lie, CRATE_CHUNKS.fade)).toBe(1);
  });
});
