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
import type { HardpointDef, HullDef, VehicleDef } from '../../../sim/vehicles/VehicleDef';
import type { TankModel, TreadSurface } from './TankModel';

// Proportions follow the prototype's tank (mantis_breach v0.1.0, tank.js), slimmed
// so everything, tracks included, fits the hull footprint from the def: the
// collision box (CLAUDE.md rule 5). Cosmetic sizes only; nothing here affects play.

/** The hull width these sizes were drawn for; other tanks' parts scale with theirs (M7-2b). */
const DRAWN_FOR_WIDTH = 1.6;
const TRACK = { width: 0.36, height: 0.42 };
/** Tread pad repeat (u). Long enough not to strobe at full speed (see `treadBlur`). */
const TREAD_PERIOD = 0.4;
const HULL = { bodyHeight: 0.42, bodyBottom: 0.15, deckThickness: 0.14 };
const TURRET = { radius: 0.48, height: 0.3, stretch: 1.25 };
/** `tube-brake` barrels (the cannon): tube radius and box muzzle brake (u); the gun node's origin is the brake's front face. */
const TUBE_BRAKE = { radius: 0.07, brake: { width: 0.2, height: 0.17, depth: 0.14 } };
/** `thin-tube` barrels (the coax MG): tube diameter and a small round brake (u). */
const THIN_TUBE = { diameter: 0.07, brake: { diameter: 0.1, depth: 0.07 } };

interface Palette {
  readonly armor: Color3;
  readonly armorLight: Color3;
  readonly armorDark: Color3;
  readonly track: Color3;
  readonly trackPad: Color3;
  readonly steel: Color3;
  readonly lamp: Color3;
}

const PALETTES: Readonly<Record<Faction, Palette>> = {
  // The prototype's olive drab.
  player: {
    armor: Color3.FromHexString('#526345'),
    armorLight: Color3.FromHexString('#788764'),
    armorDark: Color3.FromHexString('#354334'),
    track: Color3.FromHexString('#202729'),
    trackPad: Color3.FromHexString('#4a5250'),
    steel: Color3.FromHexString('#53605c'),
    lamp: Color3.FromHexString('#d0a33c'),
  },
  // Insurgent sand and rust (GDD §5).
  insurgent: {
    armor: Color3.FromHexString('#8a6a3e'),
    armorLight: Color3.FromHexString('#a88a58'),
    armorDark: Color3.FromHexString('#5a4528'),
    track: Color3.FromHexString('#2a2522'),
    trackPad: Color3.FromHexString('#57504a'),
    steel: Color3.FromHexString('#5f5a52'),
    lamp: Color3.FromHexString('#d06a3c'),
  },
};

/**
 * A tank built from Babylon primitives, to the prototype's design: broad low
 * hull with a sloped glacis, side tracks with rounded ends and scrolling tread
 * pads, a stretched hexagonal turret with hatch, mantlet, barrel and coaxial MG.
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
  private readonly scale: number;
  private readonly trackWidth: number;
  private readonly materials = new Map<string, StandardMaterial>();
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
    this.scale = footprint.width / DRAWN_FOR_WIDTH;
    this.trackWidth = TRACK.width * this.scale;
    this.root = new TransformNode(name, scene);
    this.halfTrackSpacing = footprint.width / 2 - this.trackWidth / 2;

    this.leftTread = this.buildTrack(-1, footprint, palette);
    this.rightTread = this.buildTrack(1, footprint, palette);

    // Pivot at the hull's middle so pitching tilts the hull over the tracks.
    this.hull = new TransformNode(`${name}-hull`, scene);
    this.hull.parent = this.root;
    this.hull.position.y = HULL.bodyBottom + HULL.bodyHeight / 2;
    this.buildHull(footprint, palette);

    this.turret = new TransformNode(`${name}-turret`, scene);
    this.turret.parent = this.hull;
    this.turret.position.set(0, HULL.bodyHeight / 2 + HULL.deckThickness, def.turret.pivotForward);
    this.buildTurret(palette);

    for (const hardpoint of def.hardpoints) {
      const weapon = def.loadout[hardpoint.id];
      if (weapon !== undefined) {
        this.guns[hardpoint.id] = this.buildGun(hardpoint, weapon, palette);
      }
    }
    // Fewer, bigger meshes: one per (moving part, material) instead of ~40 small ones (M7
    // performance: draw calls were most of the frame's CPU, and shadows and silhouettes
    // draw every mesh again). Each part keeps moving on its own node.
    for (const node of [this.root, this.hull, this.turret, ...Object.values(this.guns)]) {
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
    for (const material of [...this.materials.values(), ...this.treadMaterials]) {
      material.emissiveColor.set(glow, glow * 0.92, glow * 0.8);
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
    for (const material of [...this.materials.values(), ...this.treadMaterials]) {
      material.dispose();
    }
    for (const texture of this.textures) {
      texture.dispose();
    }
  }

  private buildTrack(side: -1 | 1, footprint: HullDef, palette: Palette): TreadSurface {
    const x = side * this.halfTrackSpacing;
    const radius = TRACK.height / 2;
    const runLength = footprint.length - 2 * radius;
    const trackMat = this.material('track', palette.track);

    const body = this.box(
      'track-body',
      { width: this.trackWidth, height: TRACK.height, depth: runLength },
      trackMat,
    );
    body.parent = this.root;
    body.position.set(x, radius, 0);
    for (const end of [-1, 1]) {
      // Drive sprocket and idler: cylinders across the track give it rounded ends.
      const wheel = MeshBuilder.CreateCylinder(
        `${this.name}-track-wheel`,
        { diameter: TRACK.height, height: this.trackWidth, tessellation: 14 },
        this.scene,
      );
      wheel.material = trackMat;
      wheel.rotation.z = Math.PI / 2;
      wheel.parent = this.root;
      wheel.position.set(x, radius, end * (runLength / 2));
    }

    const surface = MeshBuilder.CreateGround(
      `${this.name}-tread`,
      { width: this.trackWidth * 0.92, height: runLength },
      this.scene,
    );
    surface.parent = this.root;
    surface.position.set(x, TRACK.height + 0.004, 0);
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

  private buildHull(footprint: HullDef, palette: Palette): void {
    const innerWidth = footprint.width - 2 * this.trackWidth + 0.04;
    const lower = this.box(
      'hull-lower',
      { width: innerWidth, height: HULL.bodyHeight, depth: footprint.length * 0.92 },
      this.material('armor', palette.armor),
    );
    lower.parent = this.hull;

    const deckY = HULL.bodyHeight / 2 + HULL.deckThickness / 2;
    const deck = this.box(
      'hull-deck',
      { width: innerWidth + 0.1, height: HULL.deckThickness, depth: footprint.length * 0.72 },
      this.material('armor-light', palette.armorLight),
    );
    deck.parent = this.hull;
    deck.position.set(0, deckY, -0.08);

    // Sloped glacis plate across the nose.
    const glacis = this.box(
      'hull-glacis',
      { width: innerWidth + 0.06, height: 0.08, depth: 0.42 },
      this.material('armor', palette.armor),
    );
    glacis.parent = this.hull;
    glacis.position.set(0, deckY - 0.05, footprint.length * 0.36);
    glacis.rotation.x = 0.42; // front edge down (positive rotation.x = nose down)

    const dark = this.material('armor-dark', palette.armorDark);
    const engineDeck = this.box(
      'hull-engine-deck',
      { width: innerWidth * 0.75, height: 0.06, depth: 0.32 },
      dark,
    );
    engineDeck.parent = this.hull;
    engineDeck.position.set(0, deckY + 0.08, -footprint.length * 0.38);

    const steel = this.material('steel', palette.steel);
    for (let i = -2; i <= 2; i++) {
      const vent = this.box('hull-vent', { width: 0.09, height: 0.05, depth: 0.24 }, steel);
      vent.parent = this.hull;
      vent.position.set(i * 0.13, deckY + 0.1, -footprint.length * 0.38);
    }

    const lamp = this.material('lamp', palette.lamp);
    lamp.emissiveColor = palette.lamp.scale(0.6);
    for (const side of [-1, 1]) {
      const light = this.box('hull-lamp', { width: 0.1, height: 0.06, depth: 0.1 }, lamp);
      light.parent = this.hull;
      light.position.set(side * innerWidth * 0.38, deckY + 0.04, footprint.length * 0.3);
    }
  }

  private buildTurret(palette: Palette): void {
    const radius = TURRET.radius * this.scale;
    const height = TURRET.height * this.scale;
    const dark = this.material('armor-dark', palette.armorDark);
    const ring = MeshBuilder.CreateCylinder(
      `${this.name}-turret-ring`,
      { diameter: radius * 1.7, height: 0.1, tessellation: 16 },
      this.scene,
    );
    ring.material = dark;
    ring.parent = this.turret;
    ring.position.y = 0.05;

    const body = MeshBuilder.CreateCylinder(
      `${this.name}-turret-body`,
      { diameter: radius * 2, height: height, tessellation: 6 },
      this.scene,
    );
    body.material = this.material('armor', palette.armor);
    body.parent = this.turret;
    body.scaling.z = TURRET.stretch;
    body.position.y = 0.1 + height / 2;

    const top = MeshBuilder.CreateCylinder(
      `${this.name}-turret-top`,
      { diameter: radius * 1.45, height: 0.06, tessellation: 6 },
      this.scene,
    );
    top.material = this.material('armor-light', palette.armorLight);
    top.parent = this.turret;
    top.scaling.z = TURRET.stretch;
    top.position.y = 0.1 + height + 0.03;

    const hatch = MeshBuilder.CreateCylinder(
      `${this.name}-turret-hatch`,
      { diameter: 0.26, height: 0.05, tessellation: 12 },
      this.scene,
    );
    hatch.material = dark;
    hatch.parent = this.turret;
    hatch.position.set(-0.14 * this.scale, 0.1 + height + 0.08, -0.12 * this.scale);

    const mantlet = this.box('turret-mantlet', { width: 0.36, height: 0.22, depth: 0.2 }, dark);
    mantlet.parent = this.turret;
    mantlet.position.set(0, 0.26, radius * TURRET.stretch - 0.02);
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
    const tube = this.material(`barrel-${hardpoint.id}`, palette.steel);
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

  /** A tube from the hardpoint to a box muzzle brake at the tip (the cannon). */
  private buildTubeBrake(
    gun: TransformNode,
    length: number,
    palette: Palette,
    tubeMaterial: StandardMaterial,
  ): void {
    const { brake: drawn } = TUBE_BRAKE;
    const brake = {
      width: drawn.width * this.scale,
      height: drawn.height * this.scale,
      depth: drawn.depth,
    };
    const tubeLength = length - brake.depth / 2;
    const tube = MeshBuilder.CreateCylinder(
      `${this.name}-barrel-tube`,
      { diameter: TUBE_BRAKE.radius * 2 * this.scale, height: tubeLength, tessellation: 12 },
      this.scene,
    );
    tube.material = tubeMaterial;
    tube.parent = gun;
    tube.rotation.x = Math.PI / 2;
    tube.position.z = -brake.depth / 2 - tubeLength / 2;

    const brakeBox = this.box(
      'barrel-brake',
      brake,
      this.material('armor-dark', palette.armorDark),
    );
    brakeBox.parent = gun;
    brakeBox.position.z = -brake.depth / 2;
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
    brakeRing.material = this.material('armor-dark', palette.armorDark);
    brakeRing.parent = gun;
    brakeRing.rotation.x = Math.PI / 2;
    brakeRing.position.z = -brake.depth / 2;
  }

  private box(
    part: string,
    size: { width: number; height: number; depth: number },
    material: StandardMaterial,
  ): Mesh {
    const mesh = MeshBuilder.CreateBox(`${this.name}-${part}`, size, this.scene);
    mesh.material = material;
    return mesh;
  }

  /** One shared material per part role; matte, like the rest of the slice's placeholder look. */
  private material(role: string, color: Color3): StandardMaterial {
    const existing = this.materials.get(role);
    if (existing !== undefined) {
      return existing;
    }
    const material = new StandardMaterial(`${this.name}-${role}-mat`, this.scene);
    material.diffuseColor = color;
    material.specularColor = new Color3(0.08, 0.08, 0.08);
    this.materials.set(role, material);
    return material;
  }
}
