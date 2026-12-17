import { NullEngine, Scene, StandardMaterial, TransformNode, type Mesh } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import { SoldierFigure } from '../../../src/render/views/infantry/SoldierFigure';
import { standingAt, type SoldierPose } from '../../../src/render/views/infantry/soldierMotion';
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
});
