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
  type SoldierModels,
} from '../../../src/render/views/infantry/soldierModel';
import { buildGun } from '../../../src/render/views/infantry/soldierBody';
import { buildModelGun, parseGunModels } from '../../../src/render/views/infantry/gunModels';
import { SOLDIER_KITS } from '../../../src/sim/defs/playerSoldier';
import type { SoldierKit } from '../../../src/sim/vehicles/InfantryDef';
import { standingAt } from '../../../src/render/views/infantry/soldierMotion';
import { Vec2 } from '../../../src/sim/core/Vec2';

const MODELS = join(__dirname, '../../../public/models');
const raw = (file = 'soldier.json'): Record<string, unknown> =>
  JSON.parse(readFileSync(join(MODELS, file), 'utf8')) as Record<string, unknown>;
const model = parseSoldierModel(raw());
const guns = parseGunModels(raw('guns.json'));
const models: SoldierModels = { soldier: model, guns };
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

  it('says where each arm was baked bending (M3c): its joints and fist on him, a palm and a hinge', () => {
    for (const side of ['left', 'right'] as const) {
      const { shoulder, elbow, wrist, fist, palm, hinge } = model.arms[side];
      const length = (a: readonly number[], b: readonly number[] = [0, 0, 0]): number =>
        Math.hypot(...a.map((c, i) => c - (b[i] ?? 0)));
      // A man's arm: upper arm and forearm each about 28 cm (0.14 u), his fist past his wrist.
      expect(length(elbow, shoulder), side).toBeCloseTo(0.14, 1);
      expect(length(wrist, elbow), side).toBeCloseTo(0.14, 1);
      expect(length(fist, wrist), side).toBeGreaterThan(0.02);
      expect(length(palm), side).toBeCloseTo(1, 3);
      expect(length(hinge), side).toBeCloseTo(1, 3);
      // His shoulders at his sides, a little below his neck; his hands ahead of them, on the gun.
      expect(Math.sign(shoulder[0]), side).toBe(side === 'left' ? -1 : 1);
      expect(fist[2], side).toBeGreaterThan(shoulder[2] + 0.1);
    }
  });

  it('is refused without its arms, as an export from before M3c would be', () => {
    const old = raw();
    delete old.arms;
    expect(() => parseSoldierModel(old)).toThrow(/left shoulder/);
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

function soldier(scene: Scene, kit: SoldierKit = 'rifle'): SoldierFigure {
  const root = new TransformNode('root', scene);
  return new SoldierFigure(
    scene,
    'man',
    'insurgent',
    kit,
    new StandardMaterial('cloth', scene),
    root,
    models,
  );
}

/** How many vertices not of his body (gun, pack) were merged into it. */
function partsOf(figure: SoldierFigure): number {
  const mesh = figure.root.getChildMeshes()[0] as Mesh;
  return mesh.getTotalVertices() - model.positions.length / 3;
}

describe('the model soldier in the game (soldier models plan M2)', () => {
  it.each(SOLDIER_KITS)(
    'is drawn textured for every kit (%s), body and gun in one mesh (M3b)',
    (kit) => {
      const scene = new Scene(new NullEngine());
      const figure = soldier(scene, kit);
      expect(figure.textured).toBe(true);
      const meshes = figure.root.getChildMeshes();
      expect(meshes).toHaveLength(1);
      const mesh = meshes[0] as Mesh;
      expect(mesh.numBoneInfluencers).toBe(MODEL_INFLUENCES);
      expect(mesh.isVerticesDataPresent(VertexBuffer.UVKind)).toBe(true);
      expect(partsOf(figure)).toBeGreaterThan(0);
      scene.dispose();
    },
  );

  it('marks the machine gunner, rocket man and flamer with a pack and a tinted helmet; the sergeant a radio and no tint; riflemen neither', () => {
    const scene = new Scene(new NullEngine());
    const helmet = model.roles.indexOf('helmet');
    for (const kit of SOLDIER_KITS) {
      const figure = soldier(scene, kit);
      const gun = buildGun(scene, kit, buildModelGun(scene, guns, 'insurgent', kit));
      const packs = partsOf(figure) - gun.getTotalVertices();
      const colors =
        (figure.root.getChildMeshes()[0] as Mesh).getVerticesData(VertexBuffer.ColorKind) ?? [];
      const body = model;
      let tinted = 0;
      let elsewhere = 0;
      for (let v = 0; v < body.positions.length / 3; v++) {
        const white = [0, 1, 2].every((c) => colors[v * 4 + c] === 1);
        if (body.vertexRoles[v] === helmet) {
          tinted += white ? 0 : 1;
        } else {
          elsewhere += white ? 0 : 1;
        }
      }
      // The rest of him is white by vertex whatever his kit, so his sheet shows as it is.
      expect(elsewhere, kit).toBe(0);
      if (kit === 'rifle') {
        expect([packs, tinted], kit).toEqual([0, 0]);
      } else if (kit === 'sergeant') {
        // His radio (M3e), and his helmet as it is.
        expect(packs, kit).toBeGreaterThan(0);
        expect(tinted, kit).toBe(0);
      } else {
        expect(packs, kit).toBeGreaterThan(0);
        expect(tinted, kit).toBe(body.vertexRoles.filter((role) => role === helmet).length);
      }
    }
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

  it('is built in code without the models (`?body=shapes`)', () => {
    const scene = new Scene(new NullEngine());
    const figure = new SoldierFigure(
      scene,
      'man',
      'insurgent',
      'rocket',
      new StandardMaterial('cloth', scene),
      new TransformNode('root', scene),
    );
    expect(figure.textured).toBe(false);
    scene.dispose();
  });

  it('walks and crouches without going into the floor', () => {
    const scene = new Scene(new NullEngine());
    for (const kit of ['rifle', 'rocket', 'sergeant'] as const) {
      const figure = soldier(scene, kit);
      for (const pose of [{}, { speed: 1.4, stride: 0.5, ready: 0.3 }, { crouch: 1 }]) {
        figure.pose({ ...standingAt(Vec2.ZERO, 0), ...pose });
        expect(lowestOf(figure), kit).toBeGreaterThan(-0.02);
      }
    }
    scene.dispose();
  });

  it.each(['shot', 'shell', 'blast', 'run-over', 'burned'] as const)(
    'killed by %s, he falls and ends up lying on the floor',
    (cause: DeathCause) => {
      for (const [push, seed, kit] of [
        [0, 0, 'rifle'],
        [0, 3, 'flamer'],
        [0, 7, 'rocket'],
        [Math.PI, 0, 'machine-gun'],
        [Math.PI, 3, 'rocket'],
        [Math.PI, 7, 'sergeant'],
      ] as const) {
        {
          const engine = new NullEngine();
          engine.getDeltaTime = () => 1000 / 30;
          const scene = new Scene(engine);
          const figure = soldier(scene, kit);
          figure.pose(standingAt(Vec2.ZERO, 0));
          figure.fall({ cause, push, seed });
          let lowest = Number.POSITIVE_INFINITY;
          for (let frame = 0; frame < 90; frame++) {
            scene.onBeforeRenderObservable.notifyObservers(scene);
            lowest = Math.min(lowest, lowestOf(figure));
          }
          const label = `${kit}, push ${push.toFixed(1)}, seed ${String(seed)}`;
          expect(lowest, label).toBeGreaterThan(-0.01);
          expect(lowestOf(figure), label).toBeLessThan(0.03);
          scene.dispose();
        }
      }
    },
  );
});
