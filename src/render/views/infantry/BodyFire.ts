import { Color3, type StandardMaterial } from '@babylonjs/core';
import { SOLDIER_FIRE } from '../../vfx/effects';

/** The fire on a man who fell alight: it holds, dies down, and leaves him charred. */
export class BodyFire {
  private age = 0;

  /** 1 burning fully … 0 out. */
  get strength(): number {
    const { holds, diesDown } = SOLDIER_FIRE;
    return Math.max(0, Math.min(1, 1 - (this.age - holds) / diesDown));
  }

  /** One frame: blackens `look`, with an ember glow while it burns. */
  burn(seconds: number, look: StandardMaterial): void {
    this.age += seconds;
    const { charred, charring, ember } = SOLDIER_FIRE;
    const black = Math.min(1, this.age / charring);
    const shade = 1 + (charred - 1) * black;
    look.diffuseColor.set(shade, shade, shade);
    look.emissiveColor = Color3.FromArray(ember).scale(this.strength);
  }
}
