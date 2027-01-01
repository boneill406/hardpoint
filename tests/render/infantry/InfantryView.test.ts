import { type Mesh, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import { InfantryView } from '../../../src/render/views/InfantryView';
import { FallenSoldiers } from '../../../src/render/views/infantry/FallenSoldiers';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { ScriptedController } from '../../../src/sim/debug/ScriptedController';
import { HOLDS, RIFLEMAN } from '../../../src/sim/defs/infantry';
import { PLAYER_SOLDIER, SOLDIER_KITS, SOLDIER_WEAPONS } from '../../../src/sim/defs/playerSoldier';
import { IDLE_COMMAND } from '../../../src/sim/vehicles/VehicleCommand';
import { createVehicle } from '../../../src/sim/vehicles/VehicleFactory';

describe('InfantryView', () => {
  it.each([true, false])(
    'once gone, a soldier leaves a body and his gun only if killed (%s)',
    (killed) => {
      const engine = new NullEngine();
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
        fallen.update(1 / 30);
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

  it.each([true, false])('stopped, a rifleman kneels only behind low cover (%s)', (cover) => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const transform = { position: Vec2.ZERO, heading: 0 };
    const soldier = createVehicle(RIFLEMAN, {
      transform,
      faction: 'insurgent',
      controller: new ScriptedController(() => IDLE_COMMAND),
    });
    if (soldier.infantry === undefined) throw new Error('not a soldier');
    const view = new InfantryView(
      scene,
      'man',
      soldier,
      soldier.infantry,
      'off',
      new FallenSoldiers(),
      undefined,
      () => cover,
    );
    const gun = (): number => view.muzzlePose(soldier.mounts[0]?.hardpoint.id ?? '')?.height ?? 0;
    view.update(transform, { seconds: 1 / 30, alpha: 1 });
    const standing = gun();
    for (let i = 0; i < 60; i++) view.update(transform, { seconds: 1 / 30, alpha: 1 });
    expect(standing - gun() > 0.1).toBe(cover);
    scene.dispose();
  });

  it('alight, he burns from places on his body, goes on burning as he falls, and goes out', () => {
    const engine = new NullEngine();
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
      for (let i = 0; i < count; i++) fallen.update(1 / 30);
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

describe('seen through his eyes (P1)', () => {
  it.each(SOLDIER_KITS)('the %s is drawn with its muzzle where his shots start', (kit) => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const transform = { position: new Vec2(2, 1), heading: 0.4 };
    const soldier = createVehicle(
      { ...PLAYER_SOLDIER, loadout: { hands: SOLDIER_WEAPONS[kit] } },
      { transform, faction: 'player', controller: new ScriptedController(() => IDLE_COMMAND) },
    );
    const [mount] = soldier.mounts;
    if (soldier.infantry === undefined || mount === undefined) throw new Error('not a soldier');
    // Aiming at something close, up and to his right: the gun has to turn in to meet it.
    soldier.applyCommand({ ...IDLE_COMMAND, aimPoint: new Vec2(3.2, 3.5) });
    for (let tick = 0; tick < 120; tick++) soldier.aimTurret(1 / 60);
    const view = new InfantryView(
      scene,
      'man',
      soldier,
      soldier.infantry,
      'flat',
      new FallenSoldiers(),
    );
    view.seeThrough(true);
    for (let frame = 0; frame < 60; frame++) view.update(transform, { seconds: 1 / 30, alpha: 1 });

    const pose = view.muzzlePose('hands');
    const held = scene.getMeshByName('man-held') as Mesh;
    const world = held.computeWorldMatrix(true);
    const points = held.getPositionData() ?? [];
    const { reach } = HOLDS[kit];
    const tip = new Vector3();
    let count = 0;
    for (let i = 0; i < points.length; i += 3) {
      if ((points[i + 2] ?? 0) > reach - 0.01) {
        tip.addInPlace(new Vector3(points[i], points[i + 1], points[i + 2]));
        count += 1;
      }
    }
    const drawn = Vector3.TransformCoordinates(tip.scale(1 / count), world);
    const facing = Vec2.fromHeading(soldier.launchFacing(mount));
    const starts = soldier.muzzlePosition(mount).sub(facing.scale(pose?.setback ?? 0));
    expect(drawn.x).toBeCloseTo(starts.x, 2);
    expect(drawn.z).toBeCloseTo(starts.z, 2);
    expect(drawn.y).toBeCloseTo(pose?.height ?? 0, 2);
    scene.dispose();
  });
});
