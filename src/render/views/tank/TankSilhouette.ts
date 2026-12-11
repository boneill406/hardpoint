import { Color3, Constants, FresnelParameters, StandardMaterial } from '@babylonjs/core';
import type { AbstractMesh, Mesh, Scene, TransformNode } from '@babylonjs/core';
import type { Faction } from '../../../sim/vehicles/Faction';
import { RENDER_GROUP } from '../../renderGroups';

/** How a hidden tank shows through cover (M6-7b, Brendan picks in play via the dev panel). */
export type SilhouetteStyle = 'flat' | 'outline' | 'off';

const COLOURS: Readonly<Record<Faction, Color3>> = {
  player: new Color3(0.45, 0.8, 1),
  insurgent: new Color3(1, 0.36, 0.26),
};

/** One shared material per (scene, style, faction). */
const materials = new WeakMap<Scene, Map<string, StandardMaterial>>();

/**
 * A tank's silhouette through cover (M6-7b, GDD §7): a second copy of each of
 * its meshes, drawn after the arena but before the tanks (`RENDER_GROUP`) with
 * a reversed depth test, so it only appears where the arena (a pillar, crate,
 * wall) is in front of the tank, never where the tank's own parts overlap.
 * `flat` is a see-through solid colour; `outline` a glowing rim (fresnel), so
 * the shape reads without a blob. The copies share the originals' geometry
 * and parents, so they move, turn and recoil with the tank. Who gets one is
 * decided each frame (`setVisible`): the player always, enemies only in the
 * player's line of sight. Never casts or receives shadows; not pickable.
 */
export class TankSilhouette {
  private readonly copies: AbstractMesh[] = [];
  /** Copies drawn over smoke (walker spike), made the first time they're needed. */
  private smokeCopies: AbstractMesh[] | undefined;

  constructor(
    private readonly scene: Scene,
    private readonly root: TransformNode,
    style: Exclude<SilhouetteStyle, 'off'>,
    private readonly faction: Faction,
  ) {
    const material = silhouetteMaterial(scene, style, faction);
    for (const mesh of root.getChildMeshes(false)) {
      const copy = (mesh as Mesh).clone(`${mesh.name}-silhouette`, mesh.parent, true);
      if (copy === null) {
        continue;
      }
      copy.material = material;
      copy.renderingGroupId = RENDER_GROUP.silhouettes;
      copy.isPickable = false;
      copy.receiveShadows = false;
      copy.setEnabled(false);
      this.copies.push(copy);
    }
  }

  /**
   * `inSmoke` (0 … 1): also show it over smoke, that strongly (walker spike;
   * Brendan: your tank's outline under your own smoke screen, like behind
   * cover, fading rather than snapping on). Smoke writes no depth, so this
   * can't follow the cloud's edge pixel by pixel as cover's does.
   */
  setVisible(visible: boolean, inSmoke = 0): void {
    for (const copy of this.copies) {
      if (copy.isEnabled() !== visible) {
        copy.setEnabled(visible);
      }
    }
    const smoky = visible && inSmoke > 0;
    if (smoky && this.smokeCopies === undefined) {
      this.smokeCopies = this.copyAll(smokeOutlineMaterial(this.scene, this.faction));
    }
    if (smoky) {
      smokeOutlineMaterial(this.scene, this.faction).alpha = SMOKE_OUTLINE_ALPHA * inSmoke;
    }
    for (const copy of this.smokeCopies ?? []) {
      if (copy.isEnabled() !== smoky) {
        copy.setEnabled(smoky);
      }
    }
  }

  dispose(): void {
    for (const copy of [...this.copies, ...(this.smokeCopies ?? [])]) {
      copy.dispose();
    }
    this.copies.length = 0;
    this.smokeCopies = undefined;
  }

  /** Over smoke: with the effects, after the smoke (`alphaIndex`), only where the tank itself is in front. */
  private copyAll(material: StandardMaterial): AbstractMesh[] {
    const copies: AbstractMesh[] = [];
    for (const mesh of this.root.getChildMeshes(false)) {
      if (mesh.name.endsWith('-silhouette')) {
        continue;
      }
      const copy = (mesh as Mesh).clone(`${mesh.name}-smoke-outline`, mesh.parent, true);
      if (copy === null) {
        continue;
      }
      copy.material = material;
      copy.renderingGroupId = RENDER_GROUP.effects;
      copy.alphaIndex = SMOKE_OUTLINE_ALPHA_INDEX;
      copy.isPickable = false;
      copy.receiveShadows = false;
      copy.setEnabled(false);
      copies.push(copy);
    }
    return copies;
  }
}

/** The outline's strength fully in smoke. */
const SMOKE_OUTLINE_ALPHA = 0.45;

/** Drawn after the smoke screens (alphaIndex 0) in the effects group. */
const SMOKE_OUTLINE_ALPHA_INDEX = 1000;

/**
 * The see-through colour, tested against the tank's own depth (it drew
 * before the effects), nudged forward so it never loses to itself.
 */
function smokeOutlineMaterial(scene: Scene, faction: Faction): StandardMaterial {
  let cache = materials.get(scene);
  if (cache === undefined) {
    cache = new Map();
    materials.set(scene, cache);
  }
  const key = `smoke-${faction}`;
  const existing = cache.get(key);
  if (existing !== undefined) {
    return existing;
  }
  const material = new StandardMaterial(`silhouette-${key}`, scene);
  material.disableLighting = true;
  material.diffuseColor = Color3.Black();
  material.specularColor = Color3.Black();
  material.emissiveColor = COLOURS[faction];
  material.alpha = SMOKE_OUTLINE_ALPHA;
  material.disableDepthWrite = true;
  material.zOffset = -2;
  cache.set(key, material);
  return material;
}

function silhouetteMaterial(
  scene: Scene,
  style: Exclude<SilhouetteStyle, 'off'>,
  faction: Faction,
): StandardMaterial {
  let cache = materials.get(scene);
  if (cache === undefined) {
    cache = new Map();
    materials.set(scene, cache);
  }
  const key = `${style}-${faction}`;
  const existing = cache.get(key);
  if (existing !== undefined) {
    return existing;
  }
  const colour = COLOURS[faction];
  const material = new StandardMaterial(`silhouette-${key}`, scene);
  material.disableLighting = true;
  material.diffuseColor = Color3.Black();
  material.specularColor = Color3.Black();
  material.emissiveColor = colour;
  // Only where something nearer already drew: the hidden part of the tank.
  material.depthFunction = Constants.GREATER;
  material.disableDepthWrite = true;
  if (style === 'flat') {
    material.alpha = 0.55;
  } else {
    // Clear in the middle, bright at the edges: an outline of the hidden shape.
    material.alpha = 1;
    const rim = new FresnelParameters();
    rim.leftColor = Color3.White();
    rim.rightColor = Color3.Black();
    rim.bias = 0.15;
    rim.power = 2;
    material.opacityFresnelParameters = rim;
    material.emissiveFresnelParameters = rim.clone();
    material.emissiveFresnelParameters.leftColor = colour;
    material.emissiveFresnelParameters.rightColor = colour.scale(0.4);
  }
  cache.set(key, material);
  return material;
}
