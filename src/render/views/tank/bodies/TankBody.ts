import type { TransformNode } from '@babylonjs/core';
import type { HullDef } from '../../../../sim/vehicles/VehicleDef';
import type { Palette } from '../palettes';
import type { TankParts } from '../TankParts';
import type { WheelSetDef } from '../WheelSet';

/** Heights (u) every body is built around, so guns, shots and effects line up on all of them. */
export const HULL = { bodyHeight: 0.42, bodyBottom: 0.15, deckThickness: 0.14 };

/** What a body builder gets: empty nodes to fill, and the hull footprint it must stay inside. */
export interface BodyContext {
  readonly parts: TankParts;
  readonly palette: Palette;
  /** Origin at the hull's middle (`HULL.bodyBottom` + half of `bodyHeight` up). */
  readonly hull: TransformNode;
  /** Origin at the turret pivot, on top of the deck. */
  readonly turret: TransformNode;
  readonly footprint: HullDef;
}

/**
 * One tank's shape (M7-2b2): everything but tracks and guns' tubes, which work
 * the same on all of them. Chosen by `VehicleDef.look`. Cosmetic only; the
 * footprint is the sim's collision box (CLAUDE.md rule 5).
 */
export interface TankBody {
  /** Width (u) of each track, or of the wheels. */
  readonly trackWidth: number;
  /** Wheels instead of tracks (the scout). */
  readonly wheels?: WheelSetDef;
  /** The cannon's tube: diameter (u), and whether it has a boxy brake, or a thick sleeve half way. */
  readonly tube: {
    readonly diameter: number;
    readonly brake: boolean;
    readonly sleeve: boolean;
  };
  build(context: BodyContext): void;
}
