import { TransformNode } from '@babylonjs/core';
import type { Palette } from './palettes';
import type { TankParts } from './TankParts';
import type { TreadSurface } from './TankModel';

export interface WheelSetDef {
  readonly diameter: number;
  readonly width: number;
  /** How far the axles sit ahead of and behind the hull's middle (u). */
  readonly axle: number;
}

/** Lugs round a tire: enough to see it roll. */
const LUGS = 8;

/**
 * Four wheels in place of tracks (M7-2b3). They roll through the same
 * `TreadSurface` the tank view already drives tracks with, one per side, and
 * the front pair steers.
 */
export class WheelSet {
  readonly left: TreadSurface;
  readonly right: TreadSurface;
  /** Every node that moves on its own, for merging each one's pieces. */
  readonly nodes: TransformNode[] = [];
  private readonly steering: TransformNode[] = [];

  constructor(
    private readonly parts: TankParts,
    private readonly root: TransformNode,
    private readonly def: WheelSetDef,
    halfSpacing: number,
    palette: Palette,
  ) {
    this.left = this.side(-halfSpacing, palette);
    this.right = this.side(halfSpacing, palette);
  }

  /** Turns the front wheels to follow a path of this curvature (rad of turn per u driven). */
  steer(curvature: number): void {
    const angle = Math.atan(curvature * 2 * this.def.axle);
    for (const node of this.steering) {
      node.rotation.y = angle;
    }
  }

  private side(x: number, palette: Palette): TreadSurface {
    const wheels = [-1, 1].map((end) => this.wheel(x, end, palette));
    const radius = this.def.diameter / 2;
    return {
      scrollTo: (distance) => {
        for (const wheel of wheels) {
          wheel.rotation.x = (distance / radius) % (2 * Math.PI);
        }
      },
      // Lugs at speed already read as a spinning tire.
      setBlur: () => undefined,
    };
  }

  private wheel(x: number, end: number, palette: Palette): TransformNode {
    const { diameter, width, axle } = this.def;
    const { scene, name } = this.parts;
    const mount = new TransformNode(`${name}-wheel-mount`, scene);
    mount.parent = this.root;
    mount.position.set(x, diameter / 2, end * axle);
    if (end > 0) {
      this.steering.push(mount);
    }
    const wheel = new TransformNode(`${name}-wheel`, scene);
    wheel.parent = mount;
    this.nodes.push(wheel);

    const tire = this.parts.disc(
      'tire',
      { diameter: diameter * 0.94, height: width, sides: 18 },
      this.parts.material('track', palette.track),
      { parent: wheel },
    );
    tire.rotation.z = Math.PI / 2;
    const hub = this.parts.disc(
      'hub',
      { diameter: diameter * 0.45, height: width + 0.02, sides: 8 },
      this.parts.material('steel', palette.steel),
      { parent: wheel },
    );
    hub.rotation.z = Math.PI / 2;
    const lug = this.parts.material('track-pad', palette.trackPad);
    for (let i = 0; i < LUGS; i++) {
      const angle = (2 * Math.PI * i) / LUGS;
      const out = diameter / 2 - 0.02;
      this.parts.box('lug', [width * 0.9, 0.04, 0.07], lug, {
        parent: wheel,
        at: [0, Math.cos(angle) * out, Math.sin(angle) * out],
        pitch: angle,
      });
    }
    return wheel;
  }
}
