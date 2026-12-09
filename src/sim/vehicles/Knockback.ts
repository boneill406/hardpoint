import { clamp } from '../core/scalar';
import { Vec2 } from '../core/Vec2';

/**
 * A shove from a heavy hit (weapons design §10, heavy cannon), kept apart
 * from the vehicle's own driving. Each tick it adds a push that fades
 * linearly to nothing; locomotion only ever sees the vehicle's own motion, so
 * tracks and legs neither fight the shove nor learn it as their speed, and the
 * `Locomotion` interface needs no change.
 *
 * Physics returns one combined velocity, so `ownMotion` takes back out the
 * push added last tick, but only as much of it as is still there: a tank
 * shoved into a wall has lost the push, and none is taken off its own motion.
 */
export class Knockback {
  /** The push's speed when it started (u/s); it fades from here. */
  private start = Vec2.ZERO;
  private seconds = 0;
  private elapsed = 0;
  /** The push added to the velocity sent to physics last tick. */
  private lastPush = Vec2.ZERO;

  /** Adds a push of `velocity` (u/s) that fades over `seconds`; joins any push still going. */
  shove(velocity: Vec2, seconds: number): void {
    this.start = this.current().add(velocity);
    this.seconds = seconds;
    this.elapsed = 0;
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

  /** This tick's push (added to the velocity sent to physics), then the fade moves on by `dt`. */
  step(dt: number): Vec2 {
    const push = this.current();
    this.lastPush = push;
    if (this.elapsed < this.seconds) {
      this.elapsed += dt;
    }
    return push;
  }

  /** For determinism checks. */
  snapshot(): Readonly<Record<string, number>> {
    const push = this.current();
    return { x: push.x, z: push.z, elapsed: this.elapsed };
  }

  private current(): Vec2 {
    if (this.elapsed >= this.seconds) {
      return Vec2.ZERO;
    }
    return this.start.scale(1 - this.elapsed / this.seconds);
  }
}
