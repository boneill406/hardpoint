import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Vector3 } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import {
  firstPersonArms,
  layThumb,
  SEEN_JOINTS,
} from '../../../src/render/views/infantry/firstPersonArms';
import { parseGunModels } from '../../../src/render/views/infantry/gunModels';
import { armReaches, heldArms } from '../../../src/render/views/infantry/heldArms';
import { JOINTS } from '../../../src/render/views/infantry/soldierBody';
import { parseSoldierModel } from '../../../src/render/views/infantry/soldierModel';
import { SOLDIER_KITS } from '../../../src/sim/defs/playerSoldier';

const MODELS = join(__dirname, '../../../public/models');
const raw = (file = 'soldier.json'): Record<string, unknown> =>
  JSON.parse(readFileSync(join(MODELS, file), 'utf8')) as Record<string, unknown>;
const model = parseSoldierModel(raw());
const guns = parseGunModels(raw('guns.json'));

/** How many of the model's vertices are tied first to the joints you see. */
function seenVertices(): number {
  const seen = new Set(SEEN_JOINTS.map((joint) => JOINTS.indexOf(joint)));
  let count = 0;
  for (let v = 0; v < model.positions.length / 3; v++) {
    count += seen.has(model.vertexJoints[v * 4] ?? -1) ? 1 : 0;
  }
  return count;
}

describe("first person's arms (soldier models M3d)", () => {
  it('keeps only his forearms and hands, in whole triangles', () => {
    const arms = firstPersonArms(model, {});
    const count = arms.positions.length / 3;
    expect(count).toBe(seenVertices());
    expect(count).toBeLessThan(model.positions.length / 3 / 4);
    expect(arms.indices.length % 3).toBe(0);
    expect(arms.indices.length).toBeGreaterThan(300);
    expect(Math.max(...arms.indices)).toBeLessThan(count);
    expect(arms.uvs.length).toBe(count * 2);
  });

  it.each(SOLDIER_KITS)("closes the %s's hands where his arms hold his gun", (kit) => {
    for (const faction of ['player', 'insurgent'] as const) {
      const reaches = armReaches(guns, faction, kit);
      const arms = firstPersonArms(model, heldArms(model.arms, guns, faction, kit));
      for (const [side, reach] of Object.entries(reaches)) {
        const fist = Vector3.FromArray([...reach.fist]);
        // Some of his glove is within 2 cm (u) of where his fist goes.
        let nearest = Number.POSITIVE_INFINITY;
        for (let n = 0; n < arms.positions.length / 3; n++) {
          nearest = Math.min(
            nearest,
            Vector3.Distance(Vector3.FromArray(arms.positions, n * 3), fist),
          );
        }
        expect(nearest, `${faction} ${kit} ${side}`).toBeLessThan(0.02);
      }
    }
  });

  it('lays a thumb along the gun: turned about its root to point forward', () => {
    const positions = new Float32Array([0, 1, 0, 0, 2, 0]);
    const normals = new Float32Array([1, 0, 0, 1, 0, 0]);
    layThumb(positions, normals, [0, 1], Vector3.Zero(), new Vector3(0, 0, 1));
    expect([...positions].map((x) => +x.toFixed(6))).toEqual([0, 0, 1, 0, 0, 2]);
    expect([...normals].map((x) => +x.toFixed(6))).toEqual([1, 0, 0, 1, 0, 0]);
  });
});
