import { Color3, MeshBuilder, StandardMaterial, TransformNode } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import type { WeaponDef } from '../../sim/combat/WeaponDef';
import { Health } from '../../sim/combat/Health';
import { Prop } from '../../sim/arena/Prop';
import type { Transform } from '../../sim/core/Transform';
import { Vec2 } from '../../sim/core/Vec2';
import { IDLE_COMMAND } from '../../sim/vehicles/VehicleCommand';
import type { Faction } from '../../sim/vehicles/Faction';
import type { VehicleDef } from '../../sim/vehicles/VehicleDef';
import { createVehicle } from '../../sim/vehicles/VehicleFactory';
import type { RenderBridge } from '../RenderBridge';
import { BarricadeView } from '../views/BarricadeView';
import { MINE_LOOK } from '../views/mineBlink';
import { MEDIUM_BODY } from '../views/tank/bodies/mediumBody';
import { FittedGun } from '../views/tank/guns/FittedGun';
import { paletteFor } from '../views/tank/palettes';
import { TankParts } from '../views/tank/TankParts';
import { modelTriangles } from './modelTriangles';
import {
  seenSize,
  softRaster,
  type PictureSize,
  type PictureView,
  type Triangle,
} from './softRaster';

/** From ahead of its right side and above, its nose to the right of the picture. */
const VIEW: PictureView = { yaw: 1.05, pitch: 0.42 };
/** px, twice the size they are shown at (Retina). */
const GUN_PICTURE: PictureSize = { width: 288, height: 168, least: 0.42, margin: 10 };
const VEHICLE_PICTURE: PictureSize = { width: 480, height: 300, margin: 6 };
/** A listed vehicle (the summary, the stats page, the kill board): px per u, twice what it is shown at. */
const LISTED_SCALE = 48;
/** How much bigger than a tank's scale a listed soldier is drawn: at it he would be a few pixels. */
const LISTED_SOLDIER = 2.5;
/** Dark parts are lifted toward this gray, to read against a dark card. */
const LIFT = 0.16;
/** Long enough for anything that unfolds or rises to have done so (s). */
const SETTLED = 60;
const NAME = 'picture';
/** Where a squad's soldiers stand for their picture (u): side by side from its angle, none hiding another. */
const SQUAD_SPOTS: readonly Vec2[] = [Vec2.ZERO, new Vec2(-0.42, 0.34), new Vec2(0.08, -0.58)];
const AT_REST: Transform = { position: Vec2.ZERO, heading: 0 };

/** A vehicle's picture for a list, and the size to show it at (u): all to one scale, but for soldiers, who are enlarged. */
export interface ListedPicture {
  /** An image URL. */
  readonly src: string;
  readonly width: number;
  readonly height: number;
}

/**
 * Pictures of weapons and vehicles in color (store cards, garage plan step 3),
 * made once each from the models the game itself draws,
 * so a new weapon needs no drawing. A deployable shows what
 * it puts down.
 */
export class ModelPictures {
  private readonly made = new Map<WeaponDef | VehicleDef, string>();
  private readonly listed: Readonly<Record<Faction, Map<VehicleDef, ListedPicture>>> = {
    player: new Map(),
    insurgent: new Map(),
  };

  constructor(
    private readonly scene: Scene,
    private readonly bridge: RenderBridge,
  ) {}

  /** An image URL of the gun by itself, or what a deployable puts down. */
  weapon(def: WeaponDef): string {
    return this.keep(def, GUN_PICTURE, () => this.buildWeapon(def));
  }

  /** An image URL of a squad, the first of them in front, in your colors. */
  squad(leader: VehicleDef, others: readonly VehicleDef[]): string {
    return this.keep(leader, VEHICLE_PICTURE, () => {
      const men = [leader, ...others].slice(0, SQUAD_SPOTS.length);
      const views = men.map((def, i) => this.buildVehicle(def, SQUAD_SPOTS[i]));
      return { dispose: () => views.forEach((view) => view.dispose()) };
    });
  }

  /** An image URL of the vehicle in your colors. */
  vehicle(def: VehicleDef): string {
    return this.keep(def, VEHICLE_PICTURE, () => this.buildVehicle(def));
  }

  /** The vehicle in a side's colors, sized to stand in a line with others (P47). */
  listedVehicle(def: VehicleDef, faction: Faction): ListedPicture {
    let picture = this.listed[faction].get(def);
    if (picture === undefined) {
      const triangles = this.trianglesOf(() => this.buildVehicle(def, Vec2.ZERO, faction));
      const seen = seenSize(triangles, VIEW);
      const grown = def.infantry === undefined ? 1 : LISTED_SOLDIER;
      const width = Math.max(1, Math.ceil(seen.width * grown * LISTED_SCALE));
      const height = Math.max(1, Math.ceil(seen.height * grown * LISTED_SCALE));
      picture = {
        src: toImage(triangles, { width, height, margin: 0 }),
        width: width / LISTED_SCALE,
        height: height / LISTED_SCALE,
      };
      this.listed[faction].set(def, picture);
    }
    return picture;
  }

  private keep(
    def: WeaponDef | VehicleDef,
    size: PictureSize,
    build: () => { dispose(): void },
  ): string {
    let picture = this.made.get(def);
    if (picture === undefined) {
      picture = toImage(this.trianglesOf(build), size);
      this.made.set(def, picture);
    }
    return picture;
  }

  /** Builds something in the scene, reads its triangles and takes it away again, before any frame is drawn. */
  private trianglesOf(build: () => { dispose(): void }): Triangle[] {
    const before = new Set(this.scene.meshes);
    const built = build();
    const triangles = this.scene.meshes
      .filter((mesh) => !before.has(mesh) && mesh.isEnabled() && mesh.isVisible)
      .filter((mesh) => (mesh.material?.alpha ?? 1) > 0.5)
      .flatMap(modelTriangles);
    built.dispose();
    return triangles;
  }

  private buildVehicle(
    def: VehicleDef,
    position = Vec2.ZERO,
    faction: Faction = 'player',
  ): { dispose(): void } {
    const place: Transform = { position, heading: 0 };
    // Never added to a world: just something for the view to read.
    const vehicle = createVehicle(def, {
      transform: place,
      faction,
      controller: { decide: () => IDLE_COMMAND },
    });
    const view = this.bridge.createVehicleView(vehicle, NAME);
    // A soldier is made standing, as his picture should be; left longer, some would kneel.
    view.update(place, { seconds: def.infantry === undefined ? SETTLED : 0, alpha: 1 });
    return view;
  }

  private buildWeapon(def: WeaponDef): { dispose(): void } {
    if (def.sentry !== undefined) {
      return this.buildVehicle(def.sentry.vehicle);
    }
    if (def.barricade !== undefined) {
      const { width, depth, health } = def.barricade;
      const prop = new Prop(AT_REST, 'barricade', { width, depth }, true, {
        health: new Health(health),
      });
      const view = new BarricadeView(this.scene, NAME, prop);
      view.update(AT_REST, { seconds: SETTLED, alpha: 1 });
      return view;
    }
    if (def.deploy !== undefined) {
      return this.buildMine();
    }
    if (def.smoke !== undefined || def.emp !== undefined) {
      return this.buildCanister(def.emp === undefined ? '#c9ccc4' : '#5cc8ff');
    }
    const parts = new TankParts(this.scene, NAME);
    const root = new TransformNode(NAME, this.scene);
    const gun = new FittedGun(
      parts,
      'gun',
      def,
      root,
      [0, 0, 0],
      paletteFor('player'),
      MEDIUM_BODY.tube,
    );
    gun.glow(0);
    return { dispose: () => root.dispose(false, true) };
  }

  private buildMine(): { dispose(): void } {
    const root = new TransformNode(NAME, this.scene);
    const { diameter, height, lamp } = MINE_LOOK;
    this.cylinder(root, diameter, height, height / 2, MINE_LOOK.body);
    this.cylinder(root, diameter * 0.62, height * 0.5, height * 1.2, '#4a504c');
    this.cylinder(root, lamp, lamp, height * 1.45 + lamp / 2, '#ff4a34');
    return { dispose: () => root.dispose(false, true) };
  }

  /** A thrown canister standing up, banded in its color: what the smoke and EMP launchers fire. */
  private buildCanister(band: string): { dispose(): void } {
    const root = new TransformNode(NAME, this.scene);
    this.cylinder(root, 0.2, 0.34, 0.17, '#69716c');
    this.cylinder(root, 0.21, 0.045, 0.08, band);
    this.cylinder(root, 0.21, 0.045, 0.26, band);
    this.cylinder(root, 0.11, 0.07, 0.375, '#3b413e');
    return { dispose: () => root.dispose(false, true) };
  }

  private cylinder(
    parent: TransformNode,
    diameter: number,
    height: number,
    y: number,
    color: string,
  ): void {
    const mesh = MeshBuilder.CreateCylinder(
      NAME,
      { diameter, height, tessellation: 24 },
      this.scene,
    );
    const material = new StandardMaterial(NAME, this.scene);
    material.diffuseColor = Color3.FromHexString(color);
    mesh.material = material;
    mesh.parent = parent;
    mesh.position.y = y;
  }
}

function toImage(triangles: readonly Triangle[], size: PictureSize): string {
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const lifted = triangles.map(({ corners, color: [r, g, b] }) => ({
    corners,
    color: [lift(r), lift(g), lift(b)] as const,
  }));
  const pixels = softRaster(lifted, VIEW, size);
  canvas.getContext('2d')?.putImageData(new ImageData(pixels, size.width, size.height), 0, 0);
  return canvas.toDataURL();
}

function lift(channel: number): number {
  return LIFT + (1 - LIFT) * Math.min(1, channel);
}
