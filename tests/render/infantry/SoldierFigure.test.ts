import { NullEngine, Scene, StandardMaterial, TransformNode, type Mesh } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import { SoldierFigure } from '../../../src/render/views/infantry/SoldierFigure';
import type { Death, DeathCause } from '../../../src/render/views/infantry/deaths';
import { standingAt, type SoldierPose } from '../../../src/render/views/infantry/soldierMotion';
import type { CoverProbe } from '../../../src/render/views/infantry/clearOfCover';
import { Vec2 } from '../../../src/sim/core/Vec2';
import type { SoldierKit } from '../../../src/sim/vehicles/InfantryDef';

/** How high the lowest point of him is, gun and gear included. */
function lowest(kit: SoldierKit, pose: Partial<SoldierPose>): number {
  const scene = new Scene(new NullEngine());
  const root = new TransformNode('root', scene);
  const material = new StandardMaterial('cloth', scene);
  const figure = new SoldierFigure(scene, 'man', 'insurgent', kit, material, root);
  figure.pose({ ...standingAt(Vec2.ZERO, 0), ...pose });
  const mesh = figure.root.getChildMeshes()[0] as Mesh;
  mesh.skeleton?.prepare(true);
  const points = mesh.getPositionData(true) ?? [];
  let low = Number.POSITIVE_INFINITY;
  for (let i = 1; i < points.length; i += 3) {
    low = Math.min(low, points[i] ?? 0);
  }
  scene.dispose();
  return low;
}

const CAUSES: readonly DeathCause[] = ['shot', 'shell', 'blast', 'run-over', 'burned'];

describe('SoldierFigure', () => {
  // Anything below the floor shows in the "seen through cover" color.
  it.each(['rifle', 'machine-gun', 'rocket', 'flamer'] as const)(
    'no part of a %s soldier goes into the floor, lying, kneeling or standing',
    (kit) => {
      for (const prone of [0, 0.25, 0.5, 0.75, 1]) {
        expect(lowest(kit, { prone }), `prone ${String(prone)}`).toBeGreaterThan(0);
      }
      expect(lowest(kit, { crouch: 1 }), 'kneeling').toBeGreaterThan(0);
    },
  );

  it.each(CAUSES)(
    'killed by %s, he never sinks into the floor and ends up lying on it',
    (cause) => {
      for (const push of [0, Math.PI]) {
        for (const seed of [0, 1, 2, 3, 4, 5, 6, 7, 9]) {
          const { heights, gone } = death({ cause, push, seed });
          expect(Math.min(...heights), `${String(push)}, ${String(seed)}`).toBeGreaterThan(0);
          expect(heights.at(-1)).toBeLessThan(0.02);
          expect(gone).toBe(true);
        }
      }
    },
  );
});

/** Plays a death at 30 fps: the lowest point of him in each frame, and whether he is cleared away after. */
function death(how: Death): { heights: number[]; gone: boolean } {
  const engine = new NullEngine();
  engine.getDeltaTime = () => 1000 / 30;
  const scene = new Scene(engine);
  const root = new TransformNode('root', scene);
  const material = new StandardMaterial('cloth', scene);
  const figure = new SoldierFigure(scene, 'man', 'insurgent', 'rifle', material, root);
  figure.pose(standingAt(Vec2.ZERO, 0));
  const mesh = figure.root.getChildMeshes()[0] as Mesh;
  figure.fall(how);
  const heights: number[] = [];
  for (let frame = 0; frame < 90; frame++) {
    scene.onBeforeRenderObservable.notifyObservers(scene);
    mesh.skeleton?.prepare(true);
    const points = mesh.getPositionData(true) ?? [];
    let low = Number.POSITIVE_INFINITY;
    for (let i = 1; i < points.length; i += 3) {
      low = Math.min(low, points[i] ?? 0);
    }
    heights.push(low + figure.root.position.y);
  }
  for (let frame = 0; frame < 150; frame++) {
    scene.onBeforeRenderObservable.notifyObservers(scene);
  }
  const gone = mesh.isDisposed() && scene.meshes.length === 0;
  scene.dispose();
  return { heights, gone };
}

/** A crate whose near face is the line x = 0.5, beside him. */
const CRATE: CoverProbe = (from, to) =>
  to.x <= 0.5 ? undefined : from.lerp(to, (0.5 - from.x) / (to.x - from.x));

describe('a soldier falling beside a crate', () => {
  it.each(CAUSES)('killed by %s, no part of him ends up in it', (cause) => {
    for (const push of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      for (const seed of [0, 1, 2, 3, 4, 5]) {
        const engine = new NullEngine();
        engine.getDeltaTime = () => 1000 / 30;
        const scene = new Scene(engine);
        const figure = new SoldierFigure(
          scene,
          'man',
          'insurgent',
          'rifle',
          new StandardMaterial('cloth', scene),
          new TransformNode('root', scene),
        );
        figure.pose(standingAt(Vec2.ZERO, 0));
        const mesh = figure.root.getChildMeshes()[0] as Mesh;
        figure.fall({ cause, push, seed, probe: CRATE });
        for (let frame = 0; frame < 90; frame++) {
          scene.onBeforeRenderObservable.notifyObservers(scene);
        }
        mesh.computeWorldMatrix(true);
        mesh.skeleton?.prepare(true);
        const points = mesh.getPositionData(true) ?? [];
        let furthest = Number.NEGATIVE_INFINITY;
        for (let i = 0; i < points.length; i += 3) {
          furthest = Math.max(furthest, (points[i] ?? 0) + figure.root.position.x);
        }
        expect(furthest, `push ${push.toFixed(2)}, seed ${String(seed)}`).toBeLessThan(0.56);
        scene.dispose();
      }
    }
  });
});
