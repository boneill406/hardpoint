import { NullEngine, Scene } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import { InfantryView } from '../../../src/render/views/InfantryView';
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
      const view = new InfantryView(scene, 'man', soldier, soldier.infantry, 'flat');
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
});
