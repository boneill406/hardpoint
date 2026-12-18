import {
  NullEngine,
  Scene,
  StandardMaterial,
  TransformNode,
  VertexBuffer,
  type Mesh,
} from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import { SoldierFigure } from '../../../src/render/views/infantry/SoldierFigure';
import type { Death, DeathCause } from '../../../src/render/views/infantry/deaths';
import { standingAt, type SoldierPose } from '../../../src/render/views/infantry/soldierMotion';
import type { CoverProbe } from '../../../src/render/views/infantry/clearOfCover';
import {
  buildGun,
  type Joint,
  JOINTS,
  SHOULDER,
} from '../../../src/render/views/infantry/soldierBody';
import { HOLDS } from '../../../src/sim/defs/infantry';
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

/** Plays a death at 30 fps: the lowest point of him in each frame, and whether he is cleared away once told to go (P11). */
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
  figure.leave();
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

describe('his gun is drawn where he holds it (P1)', () => {
  it.each(['rifle', 'machine-gun', 'rocket', 'flamer'] as const)(
    "the %s's muzzle is where his shots leave from",
    (kit) => {
      const scene = new Scene(new NullEngine());
      const points = buildGun(scene, kit).getPositionData() ?? [];
      const { right, reach, height } = HOLDS[kit];
      let tip = Number.NEGATIVE_INFINITY;
      for (let i = 2; i < points.length; i += 3) {
        tip = Math.max(tip, points[i] ?? 0);
      }
      expect(tip).toBeCloseTo(reach, 3);
      // The end of the barrel is centered on the line his shots leave along.
      const end = { x: 0, y: 0, count: 0 };
      for (let i = 0; i < points.length; i += 3) {
        if ((points[i + 2] ?? 0) > reach - 0.01) {
          end.x += points[i] ?? 0;
          end.y += points[i + 1] ?? 0;
          end.count += 1;
        }
      }
      expect(end.x / end.count).toBeCloseTo(right, 3);
      expect(end.y / end.count).toBeCloseTo(height, 3);
      scene.dispose();
    },
  );
});

describe('a dead man lies on the floor (P1)', () => {
  const STARTS: Readonly<Record<string, Partial<SoldierPose>>> = {
    standing: {},
    walking: { speed: 1.4, stride: 1.1, ready: 0.3 },
    'face down': { prone: 1 },
  };

  // Seeds 6 to 11 fall mirrored: his arms hold the gun differently, so they aren't mirror images.
  it.each(CAUSES)(
    'killed by %s, mirrored or not, he rests on his body, never held up on a hand or forearm',
    (cause) => {
      for (const kit of ['rifle', 'rocket'] as const) {
        for (const [name, start] of Object.entries(STARTS)) {
          for (const push of [0, Math.PI]) {
            for (let seed = 0; seed < 12; seed++) {
              const { lowest, restOfHim } = atRest(kit, start, { cause, push, seed });
              const label = `${kit}, ${name}, push ${push.toFixed(1)}, seed ${String(seed)}`;
              expect(lowest, label).toBeGreaterThan(0);
              expect(lowest, label).toBeLessThan(0.02);
              expect(restOfHim - lowest, label).toBeLessThan(0.02);
            }
          }
        }
      }
    },
  );
});

/** A part of his arm this near (u) his shoulder, as he stands, is his shoulder: on his side, he lies on it. */
const SHOULDER_REACH = 0.1;

/** How low he lies once his fall is over, and how low all of him but his forearms and hands does. */
function atRest(
  kit: SoldierKit,
  start: Partial<SoldierPose>,
  how: Death,
): { lowest: number; restOfHim: number } {
  const engine = new NullEngine();
  engine.getDeltaTime = () => 1000 / 30;
  const scene = new Scene(engine);
  const figure = new SoldierFigure(
    scene,
    'man',
    'insurgent',
    kit,
    new StandardMaterial('cloth', scene),
    new TransformNode('root', scene),
  );
  figure.pose({ ...standingAt(Vec2.ZERO, 0), ...start });
  const mesh = figure.root.getChildMeshes()[0] as Mesh;
  figure.fall(how);
  for (let frame = 0; frame < 105; frame++) {
    scene.onBeforeRenderObservable.notifyObservers(scene);
  }
  mesh.skeleton?.prepare(true);
  const points = mesh.getPositionData(true) ?? [];
  const standing = mesh.getVerticesData(VertexBuffer.PositionKind) ?? [];
  const joints = mesh.getVerticesData(VertexBuffer.MatricesIndicesKind) ?? [];
  const arms = new Set(
    ['arm-left', 'arm-right', 'gun'].map((joint) => JOINTS.indexOf(joint as Joint)),
  );
  const nearShoulder = (i: number): boolean =>
    Math.hypot(
      Math.abs(standing[i] ?? 0) - SHOULDER.apart,
      (standing[i + 1] ?? 0) - SHOULDER.height,
      standing[i + 2] ?? 0,
    ) < SHOULDER_REACH;
  let lowest = Number.POSITIVE_INFINITY;
  let restOfHim = Number.POSITIVE_INFINITY;
  for (let i = 0, v = 0; i < points.length; i += 3, v += 4) {
    const y = (points[i + 1] ?? 0) + figure.root.position.y;
    lowest = Math.min(lowest, y);
    if (!arms.has(joints[v] ?? 0) || nearShoulder(i)) {
      restOfHim = Math.min(restOfHim, y);
    }
  }
  scene.dispose();
  return { lowest, restOfHim };
}
