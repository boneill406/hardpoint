import { angleDelta, wrapAngle } from '../sim/core/angles';
import { Vec2 } from '../sim/core/Vec2';

/** Tuning for `StickAim` (`STICK_AIM` in bindings.ts). */
export interface StickAimDef {
  /** Stick push (0..1, after the deadzone) below which the aim holds. */
  readonly followFrom: number;
  /** Fastest the aim swings (rad/s), at full push. */
  readonly turnRate: number;
}

/**
 * Smooths right-stick aim (M5-7). The stick gives a direction; instead of
 * jumping the aim to it (twitchy, and the stick's return to center flicked the
 * aim), the aim direction swings toward it at a capped rate that scales with
 * how far the stick is pushed, and holds while the stick is near center. Pure
 * (time passed in), so it's unit-tested.
 */
export class StickAim {
  private angle: number | undefined;

  constructor(private readonly def: StickAimDef) {}

  /**
   * `stick`: world direction with length = push (0..1). Returns the aim
   * direction (unit), or undefined until the stick is first pushed.
   */
  update(stick: Vec2, frameSeconds: number): Vec2 | undefined {
    const push = Math.min(1, stick.length());
    if (push >= this.def.followFrom) {
      const target = stick.heading();
      if (this.angle === undefined) {
        this.angle = target;
      } else {
        const maxStep = this.def.turnRate * push * Math.max(0, frameSeconds);
        const step = Math.max(-maxStep, Math.min(maxStep, angleDelta(this.angle, target)));
        this.angle = wrapAngle(this.angle + step);
      }
    }
    return this.angle === undefined ? undefined : Vec2.fromHeading(this.angle);
  }

  /** Turns the held aim by `radians` (aim assist, M5-8) and returns the new direction. */
  nudge(radians: number): Vec2 | undefined {
    if (this.angle === undefined) {
      return undefined;
    }
    this.angle = wrapAngle(this.angle + radians);
    return Vec2.fromHeading(this.angle);
  }
}
