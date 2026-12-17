import { Color3, Mesh, MeshBuilder, StandardMaterial, TransformNode } from '@babylonjs/core';
import type { Scene, Color4 } from '@babylonjs/core';
import type { Faction } from '../../../sim/vehicles/Faction';
import type { SoldierKit } from '../../../sim/vehicles/InfantryDef';
import { toBabylonPosition, toBabylonRotationY } from '../../coords';
import { RENDER_GROUP } from '../../renderGroups';
import { castShadow } from '../../shadows';
import { fallAt, type SoldierPose } from './soldierMotion';

/**
 * Proportions (u). About 0.9 tall: a fifth taller than true beside a tank, so
 * a soldier reads as one from the game's camera.
 */
const BODY = {
  hip: 0.36,
  leg: { width: 0.11, depth: 0.13, apart: 0.075 },
  torso: { width: 0.3, height: 0.3, depth: 0.19 },
  arm: { width: 0.09, height: 0.1, depth: 0.28 },
  head: 0.17,
  helmet: { diameter: 0.25, height: 0.14 },
  rifle: { y: 0.55, right: 0.08 },
} as const;

interface Kit {
  readonly gun: {
    readonly width: number;
    readonly length: number;
    readonly raised: number;
    readonly forward: number;
  };
  readonly pack: { readonly width: number; readonly height: number; readonly depth: number };
  /** Helmet and pack color of a soldier worth shooting first; riflemen have none. */
  readonly mark?: Color4;
}

/** What each carries, big enough to tell apart from the game's camera. */
const KITS: Readonly<Record<SoldierKit, Kit>> = {
  rifle: {
    gun: { width: 0.05, length: 0.5, raised: 0, forward: 0 },
    pack: { width: 0.22, height: 0.22, depth: 0.1 },
  },
  'machine-gun': {
    gun: { width: 0.085, length: 0.72, raised: 0, forward: 0 },
    pack: { width: 0.3, height: 0.2, depth: 0.16 },
    mark: hex('#2f5f6b'),
  },
  rocket: {
    // On the shoulder, sticking out behind.
    gun: { width: 0.13, length: 0.85, raised: 0.14, forward: -0.3 },
    pack: { width: 0.24, height: 0.28, depth: 0.14 },
    mark: hex('#a8322a'),
  },
  flamer: {
    gun: { width: 0.07, length: 0.5, raised: 0, forward: 0 },
    pack: { width: 0.32, height: 0.34, depth: 0.2 },
    mark: hex('#d9701e'),
  },
};

/** How far (rad) the legs swing at a run. */
const SWING = 0.75;
/** Lying down, the figure's middle is this far (u) off the floor. */
const LYING_HEIGHT = 0.1;

interface Uniform {
  readonly cloth: Color4;
  readonly gear: Color4;
}

const UNIFORMS: Readonly<Record<Faction, Uniform>> = {
  player: { cloth: hex('#65774f'), gear: hex('#3f4a36') },
  insurgent: { cloth: hex('#d2aa68'), gear: hex('#54402a') },
};
const SKIN = hex('#c99b73');
const STEEL = hex('#33322f');

/**
 * One soldier (infantry plan): body, gear and rifle in a single mesh colored
 * by vertex, and two legs that swing from the hip. Three draw calls each, so a
 * squad costs about what a tank does.
 */
export class SoldierFigure {
  readonly root: TransformNode;
  /** Tips forward to lie down, back when hit. */
  private readonly body: TransformNode;
  private readonly legs: readonly [Mesh, Mesh];
  private readonly meshes: readonly Mesh[];

  constructor(
    private readonly scene: Scene,
    name: string,
    faction: Faction,
    kit: SoldierKit,
    material: StandardMaterial,
    parent: TransformNode,
  ) {
    const uniform = UNIFORMS[faction];
    this.root = new TransformNode(name, scene);
    this.root.parent = parent;
    this.body = new TransformNode(`${name}-body`, scene);
    this.body.parent = this.root;
    const trunk = buildTrunk(scene, `${name}-trunk`, uniform, kit);
    this.legs = [
      this.buildLeg(`${name}-left`, -1, uniform),
      this.buildLeg(`${name}-right`, 1, uniform),
    ];
    this.meshes = [trunk, ...this.legs];
    for (const mesh of this.meshes) {
      mesh.parent = this.body;
      mesh.material = material;
      mesh.isPickable = false;
      mesh.renderingGroupId = RENDER_GROUP.tanks;
      castShadow(mesh);
    }
  }

  pose(pose: SoldierPose): void {
    this.root.position = toBabylonPosition(pose.position);
    this.root.rotation.y = toBabylonRotationY(pose.heading);
    const upright = 1 - pose.prone;
    this.body.rotation.x = (pose.prone * Math.PI) / 2;
    this.body.position.y = pose.prone * LYING_HEIGHT;
    // Lying down, the feet go back so the middle stays where it stood.
    this.body.position.z = -pose.prone * BODY.hip;
    const swing = Math.sin(pose.stride) * SWING * pose.effort * upright;
    this.legs[0].rotation.x = swing;
    this.legs[1].rotation.x = -swing;
  }

  /**
   * Hit: goes down where they stand, lies there a moment and fades. The figure
   * looks after itself from here, since its squad may already be gone.
   */
  fall(): void {
    this.root.parent = null;
    const look = new StandardMaterial(`${this.root.name}-fallen`, this.scene);
    look.specularColor = Color3.Black();
    for (const mesh of this.meshes) {
      mesh.material = look;
    }
    const from = this.body.rotation.x;
    let age = 0;
    const observer = this.scene.onBeforeRenderObservable.add(() => {
      age += this.scene.getEngine().getDeltaTime() / 1000;
      const now = fallAt(age);
      if (now === undefined) {
        this.scene.onBeforeRenderObservable.remove(observer);
        this.dispose();
        look.dispose();
        return;
      }
      // Someone already lying down stays as they are.
      this.body.rotation.x = from > 1 ? from : from - now.tip;
      this.body.position.y = LYING_HEIGHT * Math.min(1, now.tip);
      look.alpha = now.opacity;
    });
  }

  dispose(): void {
    this.root.dispose(false, false);
  }

  /** Hinged at the hip: the mesh's origin is its top. */
  private buildLeg(name: string, side: -1 | 1, uniform: Uniform): Mesh {
    const { width, depth, apart } = BODY.leg;
    const leg = box(this.scene, name, { width, height: BODY.hip, depth }, uniform.gear);
    leg.position.set(0, -BODY.hip / 2, 0);
    leg.bakeCurrentTransformIntoVertices();
    leg.position.set(side * apart, BODY.hip, 0);
    return leg;
  }
}

/** Everything above the hips, merged into one mesh. */
function buildTrunk(scene: Scene, name: string, uniform: Uniform, kit: SoldierKit): Mesh {
  const { hip, torso, arm, head, helmet, rifle } = BODY;
  const { gun, pack, mark } = KITS[kit];
  const hat = mark ?? uniform.gear;
  const chest = hip + torso.height / 2;
  const top = hip + torso.height;
  const parts = [
    at(box(scene, name, torso, uniform.cloth), 0, chest, 0),
    at(box(scene, name, pack, hat), 0, chest + 0.02, -(torso.depth + pack.depth) / 2),
    at(box(scene, name, arm, uniform.cloth), torso.width / 2, rifle.y, 0.1),
    at(box(scene, name, arm, uniform.cloth), -torso.width / 2 + 0.06, rifle.y, 0.14),
    at(box(scene, name, { width: head, height: head, depth: head }, SKIN), 0, top + head / 2, 0),
    at(
      MeshBuilder.CreateCylinder(
        name,
        {
          height: helmet.height,
          diameterTop: helmet.diameter * 0.6,
          diameterBottom: helmet.diameter,
          tessellation: 10,
          faceColors: [hat, hat, hat],
        },
        scene,
      ),
      0,
      top + head * 0.75 + helmet.height / 2,
      0,
    ),
    at(
      box(scene, name, { width: gun.width, height: gun.width * 1.4, depth: gun.length }, STEEL),
      rifle.right,
      rifle.y + gun.raised,
      gun.forward + gun.length / 2 - 0.05,
    ),
  ];
  const trunk = Mesh.MergeMeshes(parts, true);
  if (trunk === null) {
    throw new Error('A soldier has no parts');
  }
  trunk.name = name;
  return trunk;
}

function box(
  scene: Scene,
  name: string,
  size: { readonly width: number; readonly height: number; readonly depth: number },
  color: Color4,
): Mesh {
  const faceColors = Array.from({ length: 6 }, () => color);
  return MeshBuilder.CreateBox(name, { ...size, faceColors }, scene);
}

function at(mesh: Mesh, x: number, y: number, z: number): Mesh {
  mesh.position.set(x, y, z);
  return mesh;
}

function hex(color: string): Color4 {
  return Color3.FromHexString(color).toColor4(1);
}
