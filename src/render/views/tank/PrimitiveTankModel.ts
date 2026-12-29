import { castShadow } from '../../shadows';
import { RENDER_GROUP } from '../../renderGroups';
import {
  Color3,
  DynamicTexture,
  MeshBuilder,
  StandardMaterial,
  Texture,
  TransformNode,
} from '@babylonjs/core';
import type { Scene, Mesh } from '@babylonjs/core';
import type { Faction } from '../../../sim/vehicles/Faction';
import type { HullDef, TankLook, VehicleDef } from '../../../sim/vehicles/VehicleDef';
import { HEAVY_BODY } from './bodies/heavyBody';
import { LIGHT_BODY } from './bodies/lightBody';
import { MEDIUM_BODY } from './bodies/mediumBody';
import { SCOUT_BODY } from './bodies/scoutBody';
import { FittedGun } from './guns/FittedGun';
import { addDecals } from './addDecals';
import { mergeByMaterial } from './mergeByMaterial';
import { HULL } from './bodies/hullHeights';
import type { TankBody } from './bodies/TankBody';
import { paletteFor, type Palette } from './palettes';
import type { TankModel, TreadSurface } from './TankModel';
import { TankParts } from './TankParts';
import { TANK_FIRE } from '../../vfx/effects';
import { WheelSet } from './WheelSet';

// Proportions follow the prototype's tank (mantis_breach v0.1.0, tank.js), slimmed
// so everything, tracks included, fits the hull footprint from the def: the
// collision box (CLAUDE.md rule 5). Cosmetic sizes only; nothing here affects play.

const TRACK_HEIGHT = 0.42;
/** Tread pad repeat (u). Long enough not to strobe at full speed (see `treadBlur`). */
const TREAD_PERIOD = 0.4;

/** Which shape each `VehicleDef.look` gets (M7-2b2). */
const BODIES: Readonly<Record<TankLook, TankBody>> = {
  medium: MEDIUM_BODY,
  light: LIGHT_BODY,
  heavy: HEAVY_BODY,
  scout: SCOUT_BODY,
};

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
  private readonly fitted = new Map<string, FittedGun>();
  private flash = 0;
  private burning = 0;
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
    const palette = paletteFor(faction, def.livery);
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
    addDecals(this.parts, this, this.body.decals, def.livery, palette);

    for (const hardpoint of def.hardpoints) {
      const weapon = def.loadout[hardpoint.id];
      if (weapon !== undefined) {
        const parent = hardpoint.on === 'turret' ? this.turret : this.hull;
        const { at, height, id } = hardpoint;
        const mount = [at.right, height, at.forward] as const;
        const { parts, body } = this;
        const gun = new FittedGun(parts, id, weapon, parent, mount, palette, body.tube);
        this.fitted.set(id, gun);
        this.guns[id] = gun.node;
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
      ...[...this.fitted.values()].flatMap((gun) => gun.spinners),
    ]) {
      mergeByMaterial(node, name);
    }
    for (const mesh of this.root.getChildMeshes()) {
      castShadow(mesh);
      // Drawn after silhouettes, over them (see RENDER_GROUP).
      mesh.renderingGroupId = RENDER_GROUP.tanks;
    }
  }

  /** Each wheel's spinning node, left rear and front, then right (a wheeled body's; none on tracks): a wreck splays them. */
  get wheelNodes(): readonly TransformNode[] {
    return this.wheels?.nodes ?? [];
  }

  steer(curvature: number): void {
    this.wheels?.steer(curvature);
  }

  poseGun(hardpoint: string, recoil: number, pitch: number): void {
    this.fitted.get(hardpoint)?.place(recoil, pitch);
  }

  spinGun(hardpoint: string, angle: number, speed: number): void {
    this.fitted.get(hardpoint)?.spin(angle, speed);
  }

  setFlash(amount: number): void {
    this.flash = Math.max(0, Math.min(1, amount));
    this.applyEmissive();
  }

  setBurning(amount: number): void {
    if (amount !== this.burning) {
      this.burning = amount;
      this.applyEmissive();
    }
  }

  setGunHeat(hardpoint: string, heat: number): void {
    if (this.fitted.get(hardpoint)?.setHeat(heat) === true) {
      this.applyEmissive();
    }
  }

  /** Every material's glow: the hit flash, embers if it's on fire, plus heat on a hot barrel. */
  private applyEmissive(): void {
    const glow = this.flash;
    const [r, g, b] = TANK_FIRE.ember.color;
    const { burning } = this;
    for (const material of [...this.parts.materials.values(), ...this.treadMaterials]) {
      const own = this.parts.glows.get(material);
      material.emissiveColor.set(
        Math.min(1, glow + burning * r + (own?.r ?? 0)),
        Math.min(1, glow * 0.92 + burning * g + (own?.g ?? 0)),
        Math.min(1, glow * 0.8 + burning * b + (own?.b ?? 0)),
      );
    }
    for (const gun of this.fitted.values()) {
      gun.glow(glow);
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
}
