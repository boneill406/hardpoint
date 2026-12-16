import { approach, clamp } from '../../core/scalar';

/** Below this forward speed (u/s) the vehicle counts as stopped, so it can shift gear. */
const STOPPED_SPEED = 0.05;
/** Absorbs float error when summing tick lengths into the shift time (12 × 1/60 ≠ 0.2 exactly). */
const SHIFT_EPSILON = 1e-9;

type Gear = 1 | -1;

/** Engine, brakes and gearbox: what tracks and wheels have in common. */
export interface DrivetrainDef {
  /** Forward top speed, u/s. */
  readonly topSpeed: number;
  /** Reverse top speed as a fraction of `topSpeed`. */
  readonly reverseFactor: number;
  /** Seconds from rest to top speed at full throttle. Sets engine force: mass × topSpeed / accelTime. */
  readonly accelTime: number;
  /** Seconds from top speed to rest with no throttle. */
  readonly stopTime: number;
  /** Seconds the vehicle sits stopped when changing between forward and reverse (gear change). 0 = none. */
  readonly shiftTime: number;
}

/**
 * Throttle → speed along the hull (M2 plan D1), shared by `TrackedLocomotion`
 * and `WheeledLocomotion` (M7-2b3).
 *
 * Gearbox: asking for the opposite direction brakes to a stop, sits still for
 * `shiftTime`, then engages. Releasing the throttle doesn't shift, so stopping
 * and pulling away the same way is immediate. It keeps the gear, so one
 * instance per vehicle.
 */
export class Drivetrain {
  private gear: Gear = 1;
  /** Seconds spent stopped while waiting to engage the other gear. */
  private shiftElapsed = 0;

  constructor(private readonly def: DrivetrainDef) {}

  /** The speed along the hull after this tick, through the gearbox. */
  step(throttle: number, currentSpeed: number, dt: number): number {
    const target = this.targetSpeed(throttle);
    const wanted = Math.sign(target);

    if (wanted !== 0 && wanted !== this.gear) {
      const braked = approach(currentSpeed, 0, this.brakeRate() * dt);
      if (Math.abs(braked) > STOPPED_SPEED) {
        this.shiftElapsed = 0;
        return braked;
      }
      this.shiftElapsed += dt;
      if (this.shiftElapsed + SHIFT_EPSILON < this.def.shiftTime) {
        return 0;
      }
      // Engaged: pull away from a standstill this same tick.
      this.gear = wanted > 0 ? 1 : -1;
      this.shiftElapsed = 0;
      return approach(0, target, this.forwardRate(0, target) * dt);
    }

    this.shiftElapsed = 0;
    return approach(currentSpeed, target, this.forwardRate(currentSpeed, target) * dt);
  }

  snapshot(): Readonly<Record<string, number>> {
    return { gear: this.gear, shiftElapsed: this.shiftElapsed };
  }

  /** Throttle → signed speed along the hull; reverse is slower than forward. */
  private targetSpeed(throttle: number): number {
    const t = clamp(throttle, -1, 1);
    const factor = t >= 0 ? 1 : this.def.reverseFactor;
    return t * this.def.topSpeed * factor;
  }

  /** Engine rate when speeding up in the same direction; brake rate when slowing or reversing. */
  private forwardRate(current: number, target: number): number {
    const speedingUp = current * target >= 0 && Math.abs(target) > Math.abs(current);
    return speedingUp ? this.def.topSpeed / this.def.accelTime : this.brakeRate();
  }

  private brakeRate(): number {
    return this.def.topSpeed / this.def.stopTime;
  }
}
