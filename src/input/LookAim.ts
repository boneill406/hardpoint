import { wrapAngle } from '../sim/core/angles';
import { clamp } from '../sim/core/scalar';
import type { LookIntent } from './PlayerIntent';

/** How the look keys and mouse move the aim (`LOOK_AIM` in bindings). */
export interface LookAimDef {
  /** rad/s at the first moment of a press, so a tap is a fine correction... */
  readonly slowTurn: number;
  /** ...rising to this, rad/s, after `rampSeconds` held. */
  readonly fastTurn: number;
  readonly rampSeconds: number;
  /** The pad's right stick: fully pushed turns at `fastTurn`; `curve` above 1 keeps small pushes fine. */
  readonly stick: { readonly curve: number };
  /** A finger dragged across the screen: rad turned and u of lob range for each px. */
  readonly drag: { readonly turn: number; readonly range: number };
  /** u/s the lob range changes while held. */
  readonly rangeRate: number;
  /**
   * Steering with the cursor (Brendan, for a trackpad): its distance from the
   * middle of the screen (0 … 1) sets how fast you turn.
   */
  readonly pointer: {
    /** No turning this close to the middle. */
    readonly still: number;
    /** `fastTurn` from here out. */
    readonly full: number;
    /** Above 1, speed builds slowly near the middle for fine aiming. */
    readonly curve: number;
  };
}

/** The nearest and farthest (u) the fitted lobbed weapons reach. */
export interface RangeLimits {
  readonly min: number;
  readonly max: number;
}

/**
 * Where the player looks in the chase and first-person views: a world
 * heading, which the camera faces and the turret swings to, and how far out a
 * lobbed shot should land. Pure (time passed in), so it's unit-tested.
 */
export class LookAim {
  private yaw = 0;
  private reach = 10;
  private heldFor = 0;
  private lastTurn = 0;

  constructor(private readonly def: LookAimDef) {}

  get heading(): number {
    return this.yaw;
  }

  get range(): number {
    return this.reach;
  }

  /** Faces `heading` at once: a new run, or just switched to one of these views. */
  face(heading: number): void {
    this.yaw = wrapAngle(heading);
    this.heldFor = 0;
  }

  /** Turns the look by `radians` at once: a finger's drag, aim assist. */
  turn(radians: number): void {
    this.yaw = wrapAngle(this.yaw + radians);
  }

  /** `rangeAt`: how far out the ground is at a cursor height (-1 bottom … 1 top), which a lob set by hand goes to. */
  update(
    look: LookIntent,
    limits: RangeLimits,
    seconds: number,
    rangeAt: (y: number) => number,
  ): void {
    // Each press, and each change of direction, starts slow again.
    this.heldFor = look.turn !== 0 && look.turn === this.lastTurn ? this.heldFor + seconds : 0;
    this.lastTurn = look.turn;
    if (look.pointer !== undefined) {
      const { x, y } = look.pointer;
      this.yaw = wrapAngle(this.yaw + this.pointerTurn(x) * seconds);
      this.reach = clamp(rangeAt(y), limits.min, limits.max);
      return;
    }
    if (look.drag !== undefined) {
      const { turn: perPx, range: rangePerPx } = this.def.drag;
      this.turn(look.drag.x * perPx);
      this.reach = clamp(this.reach + look.drag.y * rangePerPx, limits.min, limits.max);
      return;
    }
    const { slowTurn, fastTurn, rampSeconds } = this.def;
    const rate = slowTurn + (fastTurn - slowTurn) * Math.min(1, this.heldFor / rampSeconds);
    const turn = look.stick === undefined ? look.turn * rate : this.stickTurn(look.stick);
    this.yaw = wrapAngle(this.yaw + turn * seconds);
    this.reach = clamp(
      this.reach + look.range * this.def.rangeRate * seconds,
      limits.min,
      limits.max,
    );
  }

  /** rad/s for the pad's stick pushed `x` (-1 … 1) sideways. */
  private stickTurn(x: number): number {
    return Math.sign(x) * Math.abs(x) ** this.def.stick.curve * this.def.fastTurn;
  }

  /** rad/s for a cursor `x` (-1 … 1) to the side of the middle. */
  private pointerTurn(x: number): number {
    const { still, full, curve } = this.def.pointer;
    const push = clamp((Math.abs(x) - still) / (full - still), 0, 1);
    return Math.sign(x) * push ** curve * this.def.fastTurn;
  }
}
