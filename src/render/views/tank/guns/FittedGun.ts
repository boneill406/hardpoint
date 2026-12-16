import { TransformNode } from '@babylonjs/core';
import type { Color3, StandardMaterial } from '@babylonjs/core';
import type { WeaponDef } from '../../../../sim/combat/WeaponDef';
import type { TankBody } from '../bodies/TankBody';
import type { Point3 } from '../convexLoft';
import type { Palette } from '../palettes';
import type { TankParts } from '../TankParts';
import { heatDim, heatGlow, spinBlur } from '../tankMotion';
import { GunContext } from './GunContext';
import { GUN_MODELS } from './gunModels';

/**
 * One gun on a vehicle, tank or walker: its shape (`GUN_MODELS`, P32), built
 * back from the muzzle, and what moves and glows on it.
 */
export class FittedGun {
  /** Origin at the muzzle tip, +z along the barrel; sliding it back is recoil. */
  readonly node: TransformNode;
  /** Parts that turn on their own (the chain gun's barrels). */
  readonly spinners: readonly TransformNode[];
  /** Its own steel, so it can glow with heat alone. */
  private readonly hot: StandardMaterial;
  private readonly blur: StandardMaterial | undefined;
  private readonly steel: Color3;
  private heat = 0;
  private readonly length: number;

  /** `mount` is the hardpoint's place on `parent`; the muzzle is a barrel's length ahead of it. */
  constructor(
    parts: TankParts,
    id: string,
    weapon: WeaponDef,
    parent: TransformNode,
    private readonly mount: Point3,
    palette: Palette,
    bodyTube: TankBody['tube'],
  ) {
    const { length, model } = weapon.barrel;
    this.node = new TransformNode(`${parts.name}-gun-${id}`, parts.scene);
    this.node.parent = parent;
    this.length = length;
    this.place(0, 0);
    this.hot = parts.material(`barrel-${id}`, palette.steel.clone());
    this.steel = palette.steel;
    const context = new GunContext(parts, this.node, length, this.hot, palette, bodyTube);
    if (model !== undefined) {
      GUN_MODELS[model](context);
    }
    this.spinners = context.spinners;
    this.blur = context.blur;
  }

  /**
   * Poses the gun: slid `recoil` u along its barrel (negative = back) and
   * tipped up by `pitch` rad (a lobbing gun, P35) and turned `swing` rad to the
   * right (a walker's arm, P48), both about its hardpoint.
   */
  place(recoil: number, pitch: number, swing = 0): void {
    const [x, y, z] = this.mount;
    const along = this.length + recoil;
    const ahead = along * Math.cos(pitch);
    this.node.position.set(
      x + ahead * Math.sin(swing),
      y + along * Math.sin(pitch),
      z + ahead * Math.cos(swing),
    );
    this.node.rotation.x = -pitch;
    this.node.rotation.y = swing;
  }

  /**
   * Turns its spinning barrels, if it has any, to `angle` (rad). Near full
   * `speed` (0 … 1) they smear into a drum: frames are too far apart to show
   * the turning itself, so without it fast looks no faster than slow (P52).
   */
  spin(angle: number, speed: number): void {
    if (this.blur !== undefined) {
      this.blur.alpha = spinBlur(speed);
    }
    for (const node of this.spinners) {
      node.rotation.z = angle;
    }
  }

  /** 0 cold … 1 full. Returns whether that changed anything; `glow` then shows it. */
  setHeat(heat: number): boolean {
    const changed = heat !== this.heat;
    this.heat = heat;
    return changed;
  }

  /** Its heat, on top of the vehicle's hit flash (0 … 1). */
  glow(flash: number): void {
    const [r, g, b] = heatGlow(this.heat);
    this.hot.diffuseColor.copyFrom(this.steel).scaleInPlace(heatDim(this.heat));
    this.hot.emissiveColor.set(
      Math.min(1, flash + r),
      Math.min(1, flash * 0.92 + g),
      Math.min(1, flash * 0.8 + b),
    );
    this.blur?.diffuseColor.copyFrom(this.hot.diffuseColor);
    this.blur?.emissiveColor.copyFrom(this.hot.emissiveColor);
  }
}
