import { clamp } from '../core/scalar';
import { Vec2 } from '../core/Vec2';

/**
 * A shove from a heavy hit (weapons design §10, heavy cannon), kept apart
 * from the vehicle's own driving. Each tick it adds a push that slows at a
 * fixed rate, like friction: a heavier vehicle starts slower (the hit gives it
 * `impulse / mass`) and so also stops sooner, and its slide shrinks with the
 * square of its mass. Locomotion only ever sees the vehicle's own motion, so
 * tracks and legs neither fight the shove nor learn it as their speed, and the
 * `Locomotion` interface needs no change (T-132).
 *
 * Physics returns one combined velocity, so `ownMotion` takes back out the
 * push added last tick, but only as much of it as is still there: a tank
 * shoved into a wall has lost the push, and none is taken off its own motion.
 */
export class Knockback {
  /** The push now (u/s). */
  private push = Vec2.ZERO;
  /** How fast the push slows, u/s². */
  private deceleration = 0;
  /** The push added to the velocity sent to physics last tick. */
  private lastPush = Vec2.ZERO;

  /** Adds a push of `velocity` (u/s) to any still going; it slows by `deceleration` u/s². */
  shove(velocity: Vec2, deceleration: number): void {
    this.push = this.push.add(velocity);
    this.deceleration = deceleration;
  }

  get active(): boolean {
    return this.push.length() > 0;
  }

  /** The vehicle's own velocity: `velocity` (from physics) without last tick's push, as far as it remains. */
  ownMotion(velocity: Vec2): Vec2 {
    const pushed = this.lastPush.length();
    if (pushed === 0) {
      return velocity;
    }
    const direction = this.lastPush.scale(1 / pushed);
    const remaining = clamp(velocity.dot(direction), 0, pushed);
    return velocity.sub(direction.scale(remaining));
  }

  /** This tick's push (added to the velocity sent to physics), then it slows by `deceleration × dt`. */
  step(dt: number): Vec2 {
    const push = this.push;
    this.lastPush = push;
    const speed = push.length();
    const slower = Math.max(0, speed - this.deceleration * dt);
    this.push = slower === 0 ? Vec2.ZERO : push.scale(slower / speed);
    return push;
  }

  /** For determinism checks. */
  snapshot(): Readonly<Record<string, number>> {
    return { x: this.push.x, z: this.push.z };
  }
}
