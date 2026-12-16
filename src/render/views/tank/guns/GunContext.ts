import { Color3, TransformNode } from '@babylonjs/core';
import type { Mesh, StandardMaterial } from '@babylonjs/core';
import type { TankBody } from '../bodies/TankBody';
import type { Palette } from '../palettes';
import type { TankParts } from '../TankParts';

/** Near black: bores and tube mouths. */
const BORE = Color3.FromHexString('#14181a');

interface TubeOptions {
  /** Off the gun's axis (u): right and up. */
  readonly x?: number;
  readonly y?: number;
  /** Diameter at the front, when it flares or tapers. */
  readonly mouth?: number;
  readonly sides?: number;
  readonly parent?: TransformNode;
}

/**
 * What a gun builder works with (P32). Everything is placed along the gun:
 * 0 is the muzzle, where the sim's shots start, and `length` back from it is
 * the hardpoint, so a builder can't move the muzzle.
 */
export class GunContext {
  /** Parts that turn on their own (the chain gun's barrels). */
  readonly spinners: TransformNode[] = [];
  /** What spinning barrels smear into at speed, if the gun has any. */
  blur: StandardMaterial | undefined;

  constructor(
    readonly parts: TankParts,
    readonly gun: TransformNode,
    readonly length: number,
    /** This gun's own steel, which glows as the gun heats up. */
    readonly hot: StandardMaterial,
    readonly palette: Palette,
    /** The cannon tube of the body it is on. */
    readonly bodyTube: TankBody['tube'],
  ) {}

  get dark(): StandardMaterial {
    return this.parts.material('armor-dark', this.palette.armorDark);
  }

  get armor(): StandardMaterial {
    return this.parts.material('armor', this.palette.armor);
  }

  get light(): StandardMaterial {
    return this.parts.material('armor-light', this.palette.armorLight);
  }

  get steel(): StandardMaterial {
    return this.parts.material('steel', this.palette.steel);
  }

  get bore(): StandardMaterial {
    return this.parts.material('bore', BORE);
  }

  /** A part that gives off its own light (coils, lenses, pilot flames). */
  glow(role: string, color: Color3, strength: number): StandardMaterial {
    return this.parts.glowing(role, color, color.scale(strength));
  }

  /** A round part, from `front` (0 = the muzzle, negative = behind it) back over `length`. */
  tube(
    diameter: number,
    length: number,
    front: number,
    material: StandardMaterial,
    { x = 0, y = 0, mouth, sides = 12, parent = this.gun }: TubeOptions = {},
  ): Mesh {
    const size = { diameter, height: length, sides, top: mouth ?? diameter };
    const tube = this.parts.disc('gun', size, material, {
      parent,
      at: [x, y, front - length / 2],
    });
    tube.rotation.x = Math.PI / 2;
    return tube;
  }

  /** A box `[width, height, length]`, its front face at `front`. */
  box(
    size: readonly [number, number, number],
    front: number,
    material: StandardMaterial,
    { x = 0, y = 0 }: { readonly x?: number; readonly y?: number } = {},
  ): Mesh {
    return this.parts.box('gun', size, material, {
      parent: this.gun,
      at: [x, y, front - size[2] / 2],
    });
  }

  /** For a sleeve round the spinning barrels: clear at rest, it fades in with speed (P52). */
  spinBlur(): StandardMaterial {
    this.blur = this.parts.material(`${this.gun.name}-blur`, this.palette.steel.clone());
    this.blur.alpha = 0;
    return this.blur;
  }

  /** A node on the gun's axis that turns on its own; build onto it with `parent`. */
  spinner(): TransformNode {
    const node = new TransformNode(`${this.gun.name}-spin`, this.parts.scene);
    node.parent = this.gun;
    this.spinners.push(node);
    return node;
  }
}
