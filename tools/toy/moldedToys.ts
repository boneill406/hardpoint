import {
  Color3,
  Mesh,
  MeshBuilder,
  StandardMaterial,
  TransformNode,
  VertexBuffer,
  Vector3,
} from '@babylonjs/core';
import type { AbstractMesh, Scene, ShadowGenerator } from '@babylonjs/core';
import { PrimitiveTankModel } from '../../src/render/views/tank/PrimitiveTankModel';
import { SoldierFigure } from '../../src/render/views/infantry/SoldierFigure';
import { standingAt, type SoldierPose } from '../../src/render/views/infantry/soldierMotion';
import type { SoldierKit } from '../../src/sim/vehicles/InfantryDef';
import type { Faction } from '../../src/sim/vehicles/Faction';
import type { VehicleDef } from '../../src/sim/vehicles/VehicleDef';
import { Vec2 } from '../../src/sim/core/Vec2';
import { plastic, TOY_COLORS as C } from './plastic';

/** A side's molded plastic: the body, and the darker shade for tracks and the base. */
export const MOLDED = {
  player: { body: C.armyGreen, dark: C.armyGreenDark },
  insurgent: { body: C.armyTan, dark: C.armyTanDark },
} as const;

/** Drops a mesh's own colors, so the plastic's one color is all it shows. */
function castInPlastic(mesh: AbstractMesh, look: StandardMaterial): void {
  if (mesh instanceof Mesh && mesh.isVerticesDataPresent(VertexBuffer.ColorKind)) {
    mesh.removeVerticesData(VertexBuffer.ColorKind);
  }
  mesh.material = look;
}

function brightness(mesh: AbstractMesh): number {
  const look = mesh.material;
  if (!(look instanceof StandardMaterial)) {
    return 1;
  }
  const { r, g, b } = look.diffuseColor;
  return (r + g + b) / 3;
}

/**
 * A toy tank: the game's own model cast in one plastic, its running gear in
 * the darker shade, as a molded toy would be.
 */
export function toyTank(
  scene: Scene,
  name: string,
  def: VehicleDef,
  faction: Faction,
  shadows: ShadowGenerator,
): PrimitiveTankModel {
  const model = new PrimitiveTankModel(scene, name, def, faction);
  const colors = MOLDED[faction === 'player' ? 'player' : 'insurgent'];
  const body = plastic(scene, colors.body);
  const dark = plastic(scene, colors.dark);
  for (const mesh of model.root.getChildMeshes()) {
    castInPlastic(mesh, brightness(mesh) < 0.2 ? dark : body);
    mesh.receiveShadows = true;
    shadows.addShadowCaster(mesh);
  }
  return model;
}

export type ArmyPose = 'aim' | 'kneel' | 'prone' | 'limp';

const POSES: Readonly<Record<Exclude<ArmyPose, 'limp'>, Partial<SoldierPose>>> = {
  aim: {},
  kneel: { crouch: 1 },
  prone: { prone: 1 },
};

/**
 * A plastic soldier: the game's jointed soldier body (the one built in code)
 * in one color, on the flat oval base army men stand on. Jointed, so the
 * ragdoll would still work on him; `limp` lies him down as a corpse would.
 */
export function armyMan(
  scene: Scene,
  name: string,
  faction: Faction,
  kit: SoldierKit,
  pose: ArmyPose,
  place: Vector3,
  heading: number,
  shadows: ShadowGenerator,
): TransformNode {
  const holder = new TransformNode(`${name}-holder`, scene);
  const colors = MOLDED[faction === 'player' ? 'player' : 'insurgent'];
  const look = plastic(scene, colors.body);
  const figure = new SoldierFigure(scene, name, faction, kit, look, holder);
  const at = { ...standingAt(Vec2.ZERO, 0), ...(pose === 'limp' ? {} : POSES[pose]) };
  figure.pose(at);
  for (const mesh of figure.root.getChildMeshes()) {
    castInPlastic(mesh, look);
    mesh.receiveShadows = true;
    shadows.addShadowCaster(mesh);
  }
  if (pose === 'limp') {
    // Knocked flat: on his back, turned a little, his base in the air.
    figure.root.rotation.x = -Math.PI / 2;
    figure.root.position.y = 0.16;
  } else {
    const base = MeshBuilder.CreateCylinder(
      `${name}-base`,
      { diameter: 1, height: 0.05, tessellation: 28 },
      scene,
    );
    base.scaling = new Vector3(pose === 'prone' ? 0.7 : 0.55, 1, pose === 'prone' ? 1.6 : 0.42);
    base.position.y = 0.025;
    base.material = look;
    base.parent = holder;
    base.receiveShadows = true;
    shadows.addShadowCaster(base);
    figure.root.position.y = 0.05;
  }
  holder.position = place;
  holder.rotation.y = heading;
  return holder;
}

/** A dark, glossy patch where plastic melted. */
export function meltMark(scene: Scene, place: Vector3, size: number): void {
  const mark = MeshBuilder.CreateDisc('melt', { radius: size, tessellation: 24 }, scene);
  mark.rotation.x = Math.PI / 2;
  mark.position = place.add(new Vector3(0, 0.012, 0));
  mark.scaling = new Vector3(1, 0.7, 1);
  const look = new StandardMaterial('melt', scene);
  look.diffuseColor = new Color3(0.05, 0.05, 0.05);
  look.specularColor = new Color3(0.6, 0.6, 0.6);
  look.specularPower = 80;
  look.alpha = 0.85;
  mark.material = look;
  mark.receiveShadows = true;
}
