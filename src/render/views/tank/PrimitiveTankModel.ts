import { castShadow } from '../../shadows';
import { RENDER_GROUP } from '../../renderGroups';
import { heatDim, heatGlow } from './tankMotion';
import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  StandardMaterial,
  Texture,
  TransformNode,
} from '@babylonjs/core';
import type { Material, Scene } from '@babylonjs/core';
import type { Faction } from '../../../sim/vehicles/Faction';
import type { WeaponDef } from '../../../sim/combat/WeaponDef';
import type { HardpointDef, HullDef, TankLook, VehicleDef } from '../../../sim/vehicles/VehicleDef';
import { HEAVY_BODY } from './bodies/heavyBody';
import { LIGHT_BODY } from './bodies/lightBody';
import { MEDIUM_BODY } from './bodies/mediumBody';
import { SCOUT_BODY } from './bodies/scoutBody';
import { HULL, type TankBody } from './bodies/TankBody';
import { PALETTES, type Palette } from './palettes';
import type { TankModel, TreadSurface } from './TankModel';
import { TankParts } from './TankParts';
import { WheelSet } from './WheelSet';

// Proportions follow the prototype's tank (mantis_breach v0.1.0, tank.js), slimmed
// so everything, tracks included, fits the hull footprint from the def: the
// collision box (CLAUDE.md rule 5). Cosmetic sizes only; nothing here affects play.

const TRACK_HEIGHT = 0.42;
/** Tread pad repeat (u). Long enough not to strobe at full speed (see `treadBlur`). */
const TREAD_PERIOD = 0.4;
/** The cannon's box muzzle brake (u); the gun node's origin is its front face. */
const BRAKE = { width: 0.2, height: 0.17, depth: 0.14 };
/** The thick sleeve half way along a heavy's tube (its bore evacuator): length (u) and width relative to the tube. */
const SLEEVE = { length: 0.3, width: 1.5 };

/** Which shape each `VehicleDef.look` gets (M7-2b2). */
const BODIES: Readonly<Record<TankLook, TankBody>> = {
  medium: MEDIUM_BODY,
  light: LIGHT_BODY,
  heavy: HEAVY_BODY,
  scout: SCOUT_BODY,
};
/** `thin-tube` barrels (the coax MG): tube diameter and a small round brake (u). */
const THIN_TUBE = { diameter: 0.07, brake: { diameter: 0.1, depth: 0.07 } };

/**
 * A tank built from Babylon primitives: side tracks with rounded ends and
 * scrolling tread pads, its guns, and a hull and turret from the `TankBody`
 * its def asks for (M7-2b2), so each kind of tank has a shape of its own.
 */
export class PrimitiveTankModel implements TankModel {
  readonly root: TransformNode;
  readonly hull: TransformNode;
  readonly turret: TransformNode;
  readonly guns: Record<string, TransformNode> = {};
  readonly leftTread: TreadSurface;
  readonly rightTread: TreadSurface;
  readonly halfTrackSpacing: number;
  readonly treadPeriod = TREAD_PERIOD;
  private readonly parts: TankParts;
  private readonly body: TankBody;
  private readonly wheels: WheelSet | undefined;
  /** Each gun's own barrel material, so one barrel can glow with heat (M6-4). */
  private readonly gunMaterials = new Map<string, StandardMaterial>();
  private readonly gunHeat = new Map<string, number>();
  /** Each gun's cold steel color, which dims as it heats (`heatDim`). */
  private readonly gunSteel = new Map<string, Color3>();
  private flash = 0;
  private readonly treadMaterials: StandardMaterial[] = [];
  private readonly textures: DynamicTexture[] = [];

  /**
   * Built from the vehicle def: hull footprint, turret pivot and each gun's
   * muzzle, so the drawn barrel tips are exactly where the sim fires from.
   */
  constructor(
    private readonly scene: Scene,
    private readonly name: string,
    def: VehicleDef,
    faction: Faction,
  ) {
    const footprint = def.hull;
    const palette = PALETTES[faction];
    this.parts = new TankParts(scene, name);
    this.body = BODIES[def.look ?? 'medium'];
    this.root = new TransformNode(name, scene);
    this.halfTrackSpacing = (footprint.width - this.body.trackWidth) / 2;

    if (this.body.wheels === undefined) {
      this.leftTread = this.buildTrack(-1, footprint, palette);
      this.rightTread = this.buildTrack(1, footprint, palette);
    } else {
      const { parts, root, halfTrackSpacing } = this;
      this.wheels = new WheelSet(parts, root, this.body.wheels, halfTrackSpacing, palette);
      this.leftTread = this.wheels.left;
      this.rightTread = this.wheels.right;
    }

    // Pivot at the hull's middle so pitching tilts the hull over the tracks.
    this.hull = new TransformNode(`${name}-hull`, scene);
    this.hull.parent = this.root;
    this.hull.position.y = HULL.bodyBottom + HULL.bodyHeight / 2;

    this.turret = new TransformNode(`${name}-turret`, scene);
    this.turret.parent = this.hull;
    this.turret.position.set(0, HULL.bodyHeight / 2 + HULL.deckThickness, def.turret.pivotForward);
    this.body.build({
      parts: this.parts,
      palette,
      hull: this.hull,
      turret: this.turret,
      footprint,
    });

    for (const hardpoint of def.hardpoints) {
      const weapon = def.loadout[hardpoint.id];
      if (weapon !== undefined) {
        this.guns[hardpoint.id] = this.buildGun(hardpoint, weapon, palette);
      }
    }
    // Fewer, bigger meshes: one per (moving part, material) instead of ~40 small ones (M7
    // performance: draw calls were most of the frame's CPU, and shadows and silhouettes
    // draw every mesh again). Each part keeps moving on its own node.
    const wheels = this.wheels?.nodes ?? [];
    for (const node of [
      this.root,
      this.hull,
      this.turret,
      ...Object.values(this.guns),
      ...wheels,
    ]) {
      this.mergeByMaterial(node);
    }
    for (const mesh of this.root.getChildMeshes()) {
      castShadow(mesh);
      // Drawn after silhouettes, over them (see RENDER_GROUP).
      mesh.renderingGroupId = RENDER_GROUP.tanks;
    }
  }

  /**
   * Merges `node`'s direct child meshes that share a material into one mesh
   * each, still parented to `node` (so it moves with it). Materials survive, so
   * flash, heat glow and tread scrolling (all material-based) are unaffected;
   * each tread has its own material, so it stays a mesh of its own.
   */
  private mergeByMaterial(node: TransformNode): void {
    const groups = new Map<Material, Mesh[]>();
    for (const mesh of node.getChildMeshes(true)) {
      if (!(mesh instanceof Mesh) || mesh.material === null) {
        continue;
      }
      const group = groups.get(mesh.material) ?? [];
      group.push(mesh);
      groups.set(mesh.material, group);
    }
    // Merged vertices come out in world space; bring them back into the node's own space.
    const toNode = node.computeWorldMatrix(true).clone().invert();
    for (const [material, meshes] of groups) {
      if (meshes.length < 2) {
        continue;
      }
      const merged = Mesh.MergeMeshes(meshes, true, true);
      if (merged === null) {
        continue;
      }
      merged.name = `${this.name}-${node.name}-${material.name}`;
      merged.bakeTransformIntoVertices(toNode);
      merged.parent = node;
      merged.material = material;
    }
  }

  steer(curvature: number): void {
    this.wheels?.steer(curvature);
  }

  setFlash(amount: number): void {
    this.flash = Math.max(0, Math.min(1, amount));
    this.applyEmissive();
  }

  setGunHeat(hardpoint: string, heat: number): void {
    if ((this.gunHeat.get(hardpoint) ?? 0) === heat) {
      return;
    }
    this.gunHeat.set(hardpoint, heat);
    this.applyEmissive();
  }

  /** Every material's glow: the hit flash, plus heat on a hot barrel. */
  private applyEmissive(): void {
    const glow = this.flash;
    for (const material of [...this.parts.materials.values(), ...this.treadMaterials]) {
      const own = this.parts.glows.get(material);
      material.emissiveColor.set(
        Math.min(1, glow + (own?.r ?? 0)),
        Math.min(1, glow * 0.92 + (own?.g ?? 0)),
        Math.min(1, glow * 0.8 + (own?.b ?? 0)),
      );
    }
    for (const [hardpoint, material] of this.gunMaterials) {
      const heat = this.gunHeat.get(hardpoint) ?? 0;
      const [r, g, b] = heatGlow(heat);
      const steel = this.gunSteel.get(hardpoint);
      if (steel !== undefined) {
        material.diffuseColor.copyFrom(steel).scaleInPlace(heatDim(heat));
      }
      material.emissiveColor.set(
        Math.min(1, glow + r),
        Math.min(1, glow * 0.92 + g),
        Math.min(1, glow * 0.8 + b),
      );
    }
  }

  dispose(): void {
    // false: also dispose child meshes; materials and textures are tracked separately.
    this.root.dispose(false, false);
    for (const material of [...this.parts.materials.values(), ...this.treadMaterials]) {
      material.dispose();
    }
    for (const texture of this.textures) {
      texture.dispose();
    }
  }

  private buildTrack(side: -1 | 1, footprint: HullDef, palette: Palette): TreadSurface {
    const x = side * this.halfTrackSpacing;
    const radius = TRACK_HEIGHT / 2;
    const runLength = footprint.length - 2 * radius;
    const trackMat = this.parts.material('track', palette.track);

    this.parts.box('track-body', [this.body.trackWidth, TRACK_HEIGHT, runLength], trackMat, {
      parent: this.root,
      at: [x, radius, 0],
    });
    for (const end of [-1, 1]) {
      // Drive sprocket and idler: cylinders across the track give it rounded ends.
      const wheel = MeshBuilder.CreateCylinder(
        `${this.name}-track-wheel`,
        { diameter: TRACK_HEIGHT, height: this.body.trackWidth, tessellation: 14 },
        this.scene,
      );
      wheel.material = trackMat;
      wheel.rotation.z = Math.PI / 2;
      wheel.parent = this.root;
      wheel.position.set(x, radius, end * (runLength / 2));
    }

    const surface = MeshBuilder.CreateGround(
      `${this.name}-tread`,
      { width: this.body.trackWidth * 0.92, height: runLength },
      this.scene,
    );
    surface.parent = this.root;
    surface.position.set(x, TRACK_HEIGHT + 0.004, 0);
    return this.treadSurface(surface, runLength, palette);
  }

  /** A tread pattern on the track's top run: dark base with lighter pads, repeating every period. */
  private treadSurface(surface: Mesh, runLength: number, palette: Palette): TreadSurface {
    const texture = new DynamicTexture(
      `${this.name}-tread-tex`,
      { width: 16, height: 64 },
      this.scene,
      true,
    );
    const context = texture.getContext();
    context.fillStyle = palette.track.toHexString();
    context.fillRect(0, 0, 16, 64);
    context.fillStyle = palette.trackPad.toHexString();
    context.fillRect(0, 8, 16, 34);
    texture.update();
    // DynamicTexture defaults to clamping; the pattern must tile along the track.
    texture.wrapU = Texture.WRAP_ADDRESSMODE;
    texture.wrapV = Texture.WRAP_ADDRESSMODE;
    texture.vScale = runLength / TREAD_PERIOD;
    this.textures.push(texture);

    // Its own material per track: each fades independently (`setBlur`).
    const material = new StandardMaterial(`${this.name}-tread-mat`, this.scene);
    material.diffuseTexture = texture;
    material.specularColor = Color3.Black();
    this.treadMaterials.push(material);
    surface.material = material;

    return {
      // The texture's v runs along +z; moving the pattern forward means reducing the offset.
      scrollTo: (distance) => {
        texture.vOffset = -distance / TREAD_PERIOD;
      },
      // Fading the pads out reveals the plain track underneath: a cheap motion blur.
      setBlur: (amount) => {
        material.alpha = 1 - 0.85 * amount;
      },
    };
  }

  /**
   * A gun node at the muzzle tip, on the turret or the hull, with the weapon's
   * barrel built backwards from there to the hardpoint. Barrel looks are
   * interchangeable: a new look is a new builder here (or a model, later).
   */
  private buildGun(hardpoint: HardpointDef, weapon: WeaponDef, palette: Palette): TransformNode {
    const gun = new TransformNode(`${this.name}-gun-${hardpoint.id}`, this.scene);
    gun.parent = hardpoint.on === 'turret' ? this.turret : this.hull;
    gun.position.set(
      hardpoint.at.right,
      hardpoint.height,
      hardpoint.at.forward + weapon.barrel.length,
    );
    // Each gun's tube gets its own material (same steel look), so it can glow with heat alone.
    const tube = this.parts.material(`barrel-${hardpoint.id}`, palette.steel);
    this.gunMaterials.set(hardpoint.id, tube);
    // Its own color object: the palette's is shared, and this one dims with heat.
    this.gunSteel.set(hardpoint.id, tube.diffuseColor.clone());
    tube.diffuseColor = tube.diffuseColor.clone();
    switch (weapon.barrel.look) {
      case 'tube-brake':
        this.buildTubeBrake(gun, weapon.barrel.length, palette, tube);
        break;
      case 'thin-tube':
        this.buildThinTube(gun, weapon.barrel.length, palette, tube);
        break;
    }
    return gun;
  }

  /** The cannon: a tube from the hardpoint, in its body's style (box brake, plain, or sleeved). */
  private buildTubeBrake(
    gun: TransformNode,
    length: number,
    palette: Palette,
    tubeMaterial: StandardMaterial,
  ): void {
    const { diameter, brake, sleeve } = this.body.tube;
    const dark = this.parts.material('armor-dark', palette.armorDark);
    const front = brake ? BRAKE.depth / 2 : 0;
    this.tube(gun, diameter, length - front, -front, tubeMaterial);
    if (brake) {
      this.parts.box('barrel-brake', [BRAKE.width, BRAKE.height, BRAKE.depth], dark, {
        parent: gun,
        at: [0, 0, -BRAKE.depth / 2],
      });
    } else {
      // A thin collar, so a plain tube still ends in something.
      this.tube(gun, diameter * 1.25, 0.06, 0, dark);
    }
    if (sleeve) {
      const start = -(length - SLEEVE.length) / 2;
      this.tube(gun, diameter * SLEEVE.width, SLEEVE.length, start, tubeMaterial);
    }
  }

  /** A cylinder along the gun, `length` back from `front` (0 = the muzzle). */
  private tube(
    gun: TransformNode,
    diameter: number,
    length: number,
    front: number,
    material: StandardMaterial,
  ): void {
    const tube = this.parts.disc('barrel', { diameter, height: length, sides: 12 }, material, {
      parent: gun,
      at: [0, 0, front - length / 2],
    });
    tube.rotation.x = Math.PI / 2;
  }

  /** A thin tube with a small round brake (the coaxial MG; Brendan asked for the brake). */
  private buildThinTube(
    gun: TransformNode,
    length: number,
    palette: Palette,
    tubeMaterial: StandardMaterial,
  ): void {
    const { brake } = THIN_TUBE;
    const tubeLength = length - brake.depth;
    const tube = MeshBuilder.CreateCylinder(
      `${this.name}-thin-tube`,
      { diameter: THIN_TUBE.diameter, height: tubeLength, tessellation: 8 },
      this.scene,
    );
    tube.material = tubeMaterial;
    tube.parent = gun;
    tube.rotation.x = Math.PI / 2;
    tube.position.z = -brake.depth - tubeLength / 2;

    const brakeRing = MeshBuilder.CreateCylinder(
      `${this.name}-thin-tube-brake`,
      { diameter: brake.diameter, height: brake.depth, tessellation: 10 },
      this.scene,
    );
    brakeRing.material = this.parts.material('armor-dark', palette.armorDark);
    brakeRing.parent = gun;
    brakeRing.rotation.x = Math.PI / 2;
    brakeRing.position.z = -brake.depth / 2;
  }
}
