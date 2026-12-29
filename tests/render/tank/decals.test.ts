import { NullEngine, Scene, TransformNode, Vector3, VertexBuffer } from '@babylonjs/core';
import type { Mesh } from '@babylonjs/core';
import { afterAll, describe, expect, it } from 'vitest';
import { addDecals } from '../../../src/render/views/tank/addDecals';
import { HEAVY_BODY } from '../../../src/render/views/tank/bodies/heavyBody';
import { LIGHT_BODY } from '../../../src/render/views/tank/bodies/lightBody';
import { MEDIUM_BODY } from '../../../src/render/views/tank/bodies/mediumBody';
import { SCOUT_BODY } from '../../../src/render/views/tank/bodies/scoutBody';
import { DECAL_SHAPES } from '../../../src/render/views/tank/decalShapes';
import { PAINT_COLORS } from '../../../src/render/views/tank/paints';
import { PALETTES } from '../../../src/render/views/tank/palettes';
import { TankParts } from '../../../src/render/views/tank/TankParts';
import { DECALS, FACTORY_PAINT, NO_DECAL, PAINTS } from '../../../src/sim/defs/liveries';
import { HEAVY_TANK, INSURGENT_TANK, PLAYER_TANK, SCOUT } from '../../../src/sim/defs/vehicles';

const engine = new NullEngine();
const scene = new Scene(engine);
afterAll(() => engine.dispose());

const BODIES = [
  { name: 'medium', body: MEDIUM_BODY, footprint: PLAYER_TANK.hull },
  { name: 'light', body: LIGHT_BODY, footprint: INSURGENT_TANK.hull },
  { name: 'heavy', body: HEAVY_BODY, footprint: HEAVY_TANK.hull },
  { name: 'scout', body: SCOUT_BODY, footprint: SCOUT.hull },
];

describe('paints and decals', () => {
  it('everything sold has a look, and every look is sold', () => {
    const sold = (items: readonly { id: string }[], plain: string): string[] =>
      items.map(({ id }) => id).filter((id) => id !== plain);
    expect(Object.keys(PAINT_COLORS).sort()).toEqual(sold(PAINTS, FACTORY_PAINT).sort());
    expect(Object.keys(DECAL_SHAPES).sort()).toEqual(sold(DECALS, NO_DECAL).sort());
  });

  it('decals are convex pieces that stay within their size', () => {
    for (const [id, pieces] of Object.entries(DECAL_SHAPES)) {
      for (const { points } of pieces) {
        const turns = points.map(([x, y], i) => {
          const [bx, by] = points[(i + 1) % points.length] ?? [0, 0];
          const [cx, cy] = points[(i + 2) % points.length] ?? [0, 0];
          return (bx - x) * (cy - by) - (by - y) * (cx - bx);
        });
        const oneWay = turns.every((t) => t > -1e-9) || turns.every((t) => t < 1e-9);
        expect(oneWay, `${id} is not convex`).toBe(true);
        expect(Math.max(...points.flat().map(Math.abs)), id).toBeLessThan(0.56);
      }
    }
  });

  it.each(BODIES)('a $name body wears its decal on every spot, just off the plate', (each) => {
    const { body, footprint, name } = each;
    const parts = new TankParts(scene, name);
    const hull = new TransformNode('hull', scene);
    const turret = new TransformNode('turret', scene);
    turret.parent = hull;
    turret.position.set(0, 0.35, 0.1);
    body.build({ parts, palette: PALETTES.player, hull, turret, footprint });
    addDecals(parts, { hull, turret }, body.decals, { decal: 'decal-bolt' }, PALETTES.player);
    const laid = hull.getChildMeshes().filter((mesh) => mesh.name === `${name}-decal`) as Mesh[];
    expect(laid).toHaveLength(body.decals.length * 2);
    laid.forEach((mesh, i) => {
      const spot = body.decals[Math.floor(i / 2)];
      if (spot === undefined) {
        throw new Error('no spot');
      }
      expect(mesh.parent?.name).toBe(spot.on);
      const [x = 0, y = 0, z = 0] = mesh.getVerticesData(VertexBuffer.PositionKind) ?? [];
      const offLine = Vector3.Cross(
        new Vector3(x, y, z).subtract(new Vector3(...spot.from)),
        new Vector3(...spot.toward),
      );
      expect(offLine.length()).toBeLessThan(spot.size);
    });
  });
});
