import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Mesh, NullEngine, Scene, VertexBuffer, VertexData } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import {
  barrelOf,
  buildModelGun,
  CARRIED_GUNS,
  GUN_IDS,
  gunLiftOf,
  gunOf,
  HANDS,
  parseGunModels,
  placedCorners,
  placeGun,
  trueSizeOf,
  type GunId,
} from '../../../src/render/views/infantry/gunModels';
import { HOLDS } from '../../../src/sim/defs/infantry';
import { SOLDIER_KITS } from '../../../src/sim/defs/playerSoldier';
import type { Faction } from '../../../src/sim/vehicles/Faction';
import type { SoldierKit } from '../../../src/sim/vehicles/InfantryDef';

const raw = (): Record<string, unknown> =>
  JSON.parse(readFileSync(join(__dirname, '../../../public/models/guns.json'), 'utf8')) as Record<
    string,
    unknown
  >;
const guns = parseGunModels(raw());

/** Every soldier who carries a gun from the pack, and which. */
const carried: [Faction, SoldierKit, GunId][] = (['insurgent', 'player'] as const).flatMap(
  (faction) =>
    SOLDIER_KITS.flatMap((kit) => {
      const id = gunOf(faction, kit);
      return id === undefined ? [] : [[faction, kit, id] as [Faction, SoldierKit, GunId]];
    }),
);

describe('the gun file (soldier models M4)', () => {
  it.each(GUN_IDS)('keeps the %s within 1,500 triangles (T-208)', (id) => {
    expect(guns[id].indices.length / 3).toBeLessThanOrEqual(1500);
  });

  it.each(GUN_IDS)('faces the %s out, as Babylon draws its triangles', (id) => {
    // Babylon's own normals point out of each triangle's front: they must agree with the file's.
    const gun = guns[id];
    const computed: number[] = [];
    VertexData.ComputeNormals(gun.positions, gun.indices, computed);
    let agree = 0;
    for (let i = 0; i < computed.length; i += 3) {
      const dot =
        (computed[i] ?? 0) * (gun.normals[i] ?? 0) +
        (computed[i + 1] ?? 0) * (gun.normals[i + 1] ?? 0) +
        (computed[i + 2] ?? 0) * (gun.normals[i + 2] ?? 0);
      agree += dot > 0 ? 1 : 0;
    }
    expect(agree / (computed.length / 3)).toBeGreaterThan(0.95);
  });

  it('is refused if a gun is missing or points past its own corners', () => {
    const file = raw() as { guns: Record<string, Record<string, unknown>> };
    const rest = { ...file.guns };
    delete rest.ak47;
    expect(() => parseGunModels({ guns: rest })).toThrow(/ak47/);
    const broken = { ...file.guns, m60: { ...file.guns.m60, indices: [0, 1, 1e6] } };
    expect(() => parseGunModels({ guns: broken })).toThrow(/m60/);
  });
});

describe('who carries what (Brendan, 2026-12-21)', () => {
  it('arms insurgents with the AK, M60 and a Glock, and the player’s side with the M16, M249 and FN2000', () => {
    expect(CARRIED_GUNS.insurgent).toEqual({
      rifle: 'ak47',
      'machine-gun': 'm60',
      sergeant: 'glock17',
    });
    expect(CARRIED_GUNS.player).toEqual({
      rifle: 'm16a4',
      'machine-gun': 'm249',
      sergeant: 'fn2000',
    });
  });

  it('leaves the rocket tube and the flamer built in code: the pack has neither', () => {
    const scene = new Scene(new NullEngine());
    for (const faction of ['insurgent', 'player'] as const) {
      for (const kit of ['rocket', 'flamer'] as const) {
        expect(buildModelGun(scene, guns, faction, kit)).toBeUndefined();
      }
    }
    scene.dispose();
  });
});

describe('a gun in his hands (M4: the gun fits his arms)', () => {
  it.each(carried)('%s %s: the %s’s muzzle is where the sim fires from', (_, kit, id) => {
    const gun = guns[id];
    const corners = placedCorners(gun, placeGun(gun, id, kit));
    let front = Number.NEGATIVE_INFINITY;
    for (let i = 2; i < corners.length; i += 3) {
      front = Math.max(front, corners[i] ?? 0);
    }
    expect(front).toBeCloseTo(HOLDS[kit].reach, 3);
  });

  it.each(carried)('%s %s: the %s’s grip is in his right fist', (_, kit, id) => {
    const gun = guns[id];
    const { scale, offset } = placeGun(gun, id, kit);
    const grip = id === 'glock17' ? HANDS.pistol : HANDS.rifle;
    expect(gun.grip[1] * scale + offset[1]).toBeCloseTo(grip[1], 4);
    expect(gun.grip[2] * scale + offset[2]).toBeCloseTo(grip[2], 4);
  });

  it.each(carried)('%s %s: the %s is drawn near its true size', (_, kit, id) => {
    expect(trueSizeOf(guns[id], id, kit)).toBeGreaterThan(0.85);
    expect(trueSizeOf(guns[id], id, kit)).toBeLessThan(1.15);
  });

  it.each(carried)(
    '%s %s: the %s’s barrel is stretched or shortened less than it stands out',
    (_, kit, id) => {
      const gun = guns[id];
      const { scale, stretch } = placeGun(gun, id, kit);
      if (id === 'glock17') {
        expect(stretch).toBeCloseTo(0, 6);
      } else {
        expect(Math.abs(stretch)).toBeLessThan(barrelOf(id) * scale + 0.06);
        expect(stretch).toBeGreaterThan(-barrelOf(id) * scale);
      }
    },
  );

  it.each(carried)(
    '%s %s: the %s’s butt is at his shoulder, not through his back',
    (_, kit, id) => {
      if (id === 'glock17') {
        return;
      }
      const gun = guns[id];
      const { scale, offset } = placeGun(gun, id, kit);
      const butt = gun.butt * scale + offset[2];
      expect(butt).toBeGreaterThan(-0.06);
      expect(butt).toBeLessThan(0.06);
    },
  );

  it('draws shots from each gun’s own height: the pistol held up near his shoulders, the rest near the sim’s hold', () => {
    for (const [faction, kit, id] of carried) {
      const lift = gunLiftOf(guns, faction, kit);
      if (id === 'glock17') {
        expect(HOLDS[kit].height + lift).toBeGreaterThan(0.68);
      } else {
        expect(Math.abs(lift), `${faction} ${kit}`).toBeLessThan(0.03);
      }
    }
    expect(gunLiftOf(guns, 'insurgent', 'rocket')).toBe(0);
  });

  it('is one mesh colored by vertex, the file’s corners where his hands are', () => {
    const scene = new Scene(new NullEngine());
    const mesh = buildModelGun(scene, guns, 'insurgent', 'rifle');
    expect(mesh).toBeInstanceOf(Mesh);
    expect(mesh?.getTotalVertices()).toBe(guns.ak47.positions.length / 3);
    expect(mesh?.isVerticesDataPresent(VertexBuffer.ColorKind)).toBe(true);
    scene.dispose();
  });
});
