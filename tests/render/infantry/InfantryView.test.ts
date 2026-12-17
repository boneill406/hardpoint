import { NullEngine, Scene } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import { InfantryView } from '../../../src/render/views/InfantryView';
import { FallenSoldiers } from '../../../src/render/views/infantry/FallenSoldiers';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { RIFLEMAN } from '../../../src/sim/defs/infantry';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';

describe('InfantryView', () => {
  it.each([true, false])(
    'once gone, a soldier leaves a body and his gun only if killed (%s)',
    (killed) => {
      const engine = new NullEngine();
      engine.getDeltaTime = () => 1000 / 30;
      const scene = new Scene(engine);
      const transform = { position: new Vec2(5, 3), heading: 0 };
      const soldier = createVehicle(RIFLEMAN, {
        transform,
        faction: 'insurgent',
        controller: new ScriptedController(() => IDLE_COMMAND),
      });
      if (soldier.infantry === undefined) throw new Error('not a soldier');
      const fallen = new FallenSoldiers();
      const view = new InfantryView(scene, 'man', soldier, soldier.infantry, 'flat', fallen);
      view.update(transform, { seconds: 1 / 30, alpha: 1 });
      if (killed) {
        view.slain({ cause: 'blast', push: 0, seed: 4 });
        soldier.health.damage(100);
      }
      view.dispose();
      for (let frame = 0; frame < 60; frame++) {
        scene.onBeforeRenderObservable.notifyObservers(scene);
      }
      expect(scene.meshes).toHaveLength(killed ? 2 : 0);
      if (killed) {
        // Thrown north from where he stood.
        const body = scene.getTransformNodeByName('man');
        expect(body?.position.x).toBeCloseTo(5);
        expect(body?.position.z).toBeGreaterThan(3.5);
      }
      scene.dispose();
    },
  );

  it('alight, he burns from places on his body, goes on burning as he falls, and goes out', () => {
    const engine = new NullEngine();
    engine.getDeltaTime = () => 1000 / 30;
    const scene = new Scene(engine);
    const transform = { position: new Vec2(5, 3), heading: 0 };
    const soldier = createVehicle(RIFLEMAN, {
      transform,
      faction: 'insurgent',
      controller: new ScriptedController(() => IDLE_COMMAND),
    });
    if (soldier.infantry === undefined) throw new Error('not a soldier');
    const fallen = new FallenSoldiers();
    const view = new InfantryView(scene, 'man', soldier, soldier.infantry, 'flat', fallen);
    view.update(transform, { seconds: 1 / 30, alpha: 1 });
    expect(view.burning()).toBeUndefined();
    soldier.burning.ignite({ seconds: 3, perSecond: 8 }, 1);
    const standing = view.burning()?.points ?? [];
    expect(Math.max(...standing.map(({ y }) => y))).toBeGreaterThan(0.7);
    for (const { x, z } of standing) {
      expect(Math.hypot(x - 5, z - 3)).toBeLessThan(0.4);
    }

    view.slain({ cause: 'burned', push: 0, seed: 0 });
    soldier.health.damage(100);
    view.dispose();
    const frames = (count: number): void => {
      for (let i = 0; i < count; i++) scene.onBeforeRenderObservable.notifyObservers(scene);
    };
    frames(60);
    const [lying] = fallen.burning();
    expect(lying?.strength).toBeGreaterThan(0.5);
    expect(Math.max(...(lying?.points ?? []).map(({ y }) => y))).toBeLessThan(0.45);
    frames(80);
    expect(fallen.burning()).toHaveLength(0);
    expect(scene.meshes.length).toBeGreaterThan(0);
    scene.dispose();
  });
});
