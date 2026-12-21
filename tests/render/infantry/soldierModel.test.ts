import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  type Mesh,
  NullEngine,
  Scene,
  StandardMaterial,
  TransformNode,
  VertexBuffer,
} from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import { SoldierFigure } from '../../../src/render/views/infantry/SoldierFigure';
import type { DeathCause } from '../../../src/render/views/infantry/deaths';
import {
  MODEL_INFLUENCES,
  parseSoldierModel,
  soldierTexture,
  type SoldierModel,
} from '../../../src/render/views/infantry/soldierModel';
import { standingAt } from '../../../src/render/views/infantry/soldierMotion';
import { Vec2 } from '../../../src/sim/core/Vec2';

const FILE = join(__dirname, '../../../public/models/soldier.json');
const raw = (): Record<string, unknown> =>
  JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, unknown>;
const model = parseSoldierModel(raw());
const count = model.positions.length / 3;

function heights(m: SoldierModel): number[] {
  return Array.from(m.positions).filter((_, i) => i % 3 === 1);
}

describe('the model soldier file (soldier models plan M2)', () => {
  it('stays within the 8k triangle budget (T-201)', () => {
    expect(model.indices.length / 3).toBeLessThanOrEqual(8500);
  });

  it('stands on the floor, a bit under a unit tall, as the soldier built in code does', () => {
    const ys = heights(model);
    expect(Math.min(...ys)).toBeCloseTo(0, 2);
    expect(Math.max(...ys)).toBeGreaterThan(0.9);
    expect(Math.max(...ys)).toBeLessThan(0.97);
  });

  it("ties every vertex to at most four of the game's joints, heaviest first, weights adding to 1", () => {
    for (let v = 0; v < count; v++) {
      const w = Array.from(model.vertexWeights.subarray(v * 4, v * 4 + MODEL_INFLUENCES));
      expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 2);
      for (let k = 1; k < w.length; k++) {
        // The figure finds the ground and lays him out by each vertex's first joint.
        expect(w[k - 1]).toBeGreaterThanOrEqual(w[k] ?? 0);
      }
    }
  });

  it('says what every vertex is wearing, from its own list of roles', () => {
    expect(model.roles).toContain('helmet');
    expect(Math.max(...model.vertexRoles)).toBeLessThan(model.roles.length);
  });

  it('is refused if its joints are not the game’s, as a stale export would be', () => {
    const stale = { ...raw(), joints: ['body', 'pelvis'] };
    expect(() => parseSoldierModel(stale)).toThrow(/joints/);
  });

  it('is refused if a list is short', () => {
    const file = raw();
    const short = { ...file, normals: (file.normals as number[]).slice(3) };
    expect(() => parseSoldierModel(short)).toThrow(/normals/);
  });
});

/** The model soldier's lowest point as he is posed now, in the scene. */
function lowestOf(figure: SoldierFigure): number {
  const mesh = figure.root.getChildMeshes()[0] as Mesh;
  mesh.skeleton?.prepare(true);
  const points = mesh.getPositionData(true) ?? [];
  let low = Number.POSITIVE_INFINITY;
  for (let i = 1; i < points.length; i += 3) {
    low = Math.min(low, points[i] ?? 0);
  }
  return low + figure.root.position.y;
}

function rifleman(scene: Scene): SoldierFigure {
  const root = new TransformNode('root', scene);
  return new SoldierFigure(
    scene,
    'man',
    'insurgent',
    'rifle',
    new StandardMaterial('cloth', scene),
    root,
    model,
  );
}

describe('the model soldier in the game (soldier models plan M2)', () => {
  it('is drawn textured for a rifleman, with his body and gun in one mesh', () => {
    const scene = new Scene(new NullEngine());
    const figure = rifleman(scene);
    expect(figure.textured).toBe(true);
    const meshes = figure.root.getChildMeshes();
    expect(meshes).toHaveLength(1);
    const mesh = meshes[0] as Mesh;
    expect(mesh.numBoneInfluencers).toBe(MODEL_INFLUENCES);
    expect(mesh.isVerticesDataPresent(VertexBuffer.UVKind)).toBe(true);
    expect(mesh.getTotalVertices()).toBeGreaterThan(count);
    scene.dispose();
  });

  it('wears a sheet per side, one sheet for every soldier of a side (M3a)', () => {
    const scene = new Scene(new NullEngine());
    const player = soldierTexture(scene, 'player');
    const insurgent = soldierTexture(scene, 'insurgent');
    expect(soldierTexture(scene, 'player')).toBe(player);
    expect(insurgent).not.toBe(player);
    expect(player.url).toMatch(/models\/soldier\.jpg$/);
    expect(insurgent.url).toMatch(/models\/soldier_insurgent\.jpg$/);
    scene.getEngine().dispose();
  });

  it('keeps the body built in code for kits the model does not wear yet', () => {
    const scene = new Scene(new NullEngine());
    const figure = new SoldierFigure(
      scene,
      'man',
      'insurgent',
      'rocket',
      new StandardMaterial('cloth', scene),
      new TransformNode('root', scene),
      model,
    );
    expect(figure.textured).toBe(false);
    scene.dispose();
  });

  it('walks and crouches without going into the floor', () => {
    const scene = new Scene(new NullEngine());
    const figure = rifleman(scene);
    for (const pose of [{}, { speed: 1.4, stride: 0.5, ready: 0.3 }, { crouch: 1 }]) {
      figure.pose({ ...standingAt(Vec2.ZERO, 0), ...pose });
      expect(lowestOf(figure)).toBeGreaterThan(-0.02);
    }
    scene.dispose();
  });

  it.each(['shot', 'shell', 'blast', 'run-over', 'burned'] as const)(
    'killed by %s, he falls and ends up lying on the floor',
    (cause: DeathCause) => {
      for (const push of [0, Math.PI]) {
        for (const seed of [0, 3, 7]) {
          const engine = new NullEngine();
          engine.getDeltaTime = () => 1000 / 30;
          const scene = new Scene(engine);
          const figure = rifleman(scene);
          figure.pose(standingAt(Vec2.ZERO, 0));
          figure.fall({ cause, push, seed });
          let lowest = Number.POSITIVE_INFINITY;
          for (let frame = 0; frame < 90; frame++) {
            scene.onBeforeRenderObservable.notifyObservers(scene);
            lowest = Math.min(lowest, lowestOf(figure));
          }
          const label = `push ${push.toFixed(1)}, seed ${String(seed)}`;
          expect(lowest, label).toBeGreaterThan(-0.01);
          expect(lowestOf(figure), label).toBeLessThan(0.03);
          scene.dispose();
        }
      }
    },
  );
});
