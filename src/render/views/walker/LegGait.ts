import { angleDelta, lerpAngle } from '../../../sim/core/angles';
import { Vec2 } from '../../../sim/core/Vec2';

/** The hips' motion this frame, from the sim. */
export interface HipMotion {
  readonly position: Vec2;
  readonly heading: number;
  readonly velocity: Vec2;
  readonly angularVelocity: number;
}

/** One foot on (or over) the floor. */
export interface Foot {
  readonly position: Vec2;
  readonly heading: number;
  /** 0 planted … 1 the top of its step. */
  readonly lift: number;
}

/** A foot came down: dust and a print go here. */
export interface Footfall {
  readonly position: Vec2;
  readonly heading: number;
}

/** Distances in u, times in s, angles in rad. */
export const GAIT = {
  /** How far each foot stands to the side of the hips' middle. */
  spread: 0.52,
  /** A foot never comes down nearer the middle than this, so the legs can't cross. */
  minSide: 0.2,
  toeOut: 0.14,
  stepTime: 0.3,
  /** A planted foot left this far behind hurries the other one down. */
  hurryBeyond: 0.8,
  hurriedStepTime: 0.18,
  /** How far, or how turned, a foot may be from where it should stand before it steps. */
  stepDistance: 0.28,
  stepAngle: 0.35,
  /** Standing still, it tidies its stance to within this. */
  restDistance: 0.12,
  restAngle: 0.15,
  restSpeed: 0.2,
} as const;

interface Swing {
  readonly foot: 0 | 1;
  readonly from: Foot;
  progress: number;
}

const SIDES = [-1, 1] as const;

/**
 * Where a walker's feet go (plan step 3; Brendan's rules): a planted foot
 * never slides or turns; one steps when it is too far, or too turned, from
 * where it should stand; and only one is ever off the floor. Pure and
 * cosmetic: the sim moves the hips, the feet only keep up.
 */
export class LegGait {
  private readonly standing: [Foot, Foot];
  private swing: Swing | undefined;

  constructor(hips: HipMotion) {
    this.standing = [this.landing(0, hips, 0), this.landing(1, hips, 0)];
  }

  /** Left, then right. */
  get feet(): readonly [Foot, Foot] {
    return this.standing;
  }

  update(hips: HipMotion, seconds: number): Footfall[] {
    this.swing ??= this.nextStep(hips);
    const { swing } = this;
    if (swing === undefined) {
      return [];
    }
    const stepTime = this.stepTime(swing, hips);
    swing.progress = Math.min(1, swing.progress + seconds / stepTime);
    const { progress, from } = swing;
    const to = this.landing(swing.foot, hips, (1 - progress) * stepTime);
    if (progress >= 1) {
      this.standing[swing.foot] = to;
      this.swing = undefined;
      return [{ position: to.position, heading: to.heading }];
    }
    const eased = progress * progress * (3 - 2 * progress);
    this.standing[swing.foot] = {
      position: from.position.add(to.position.sub(from.position).scale(eased)),
      heading: lerpAngle(from.heading, to.heading, eased),
      lift: Math.sin(Math.PI * progress),
    };
    return [];
  }

  /**
   * Where a foot should come down `secondsAhead` from now: beside the hips as
   * they will be, and ahead by half the ground they cover in a step, so they
   * pass over it half way through its time on the floor.
   */
  private landing(foot: 0 | 1, hips: HipMotion, secondsAhead: number): Foot {
    const side = SIDES[foot];
    const heading = hips.heading + hips.angularVelocity * secondsAhead;
    const forward = Vec2.fromHeading(heading);
    const right = Vec2.fromHeading(heading + Math.PI / 2);
    const lead = hips.velocity.scale(GAIT.stepTime / 2);
    const sideways = Math.max(GAIT.minSide, GAIT.spread + side * lead.dot(right));
    return {
      position: hips.position
        .add(hips.velocity.scale(secondsAhead))
        .add(right.scale(side * sideways))
        .add(forward.scale(lead.dot(forward))),
      heading: heading + side * GAIT.toeOut,
      lift: 0,
    };
  }

  /** The foot most out of place steps, if it is out of place enough. */
  private nextStep(hips: HipMotion): Swing | undefined {
    const resting = hips.velocity.length() < GAIT.restSpeed;
    const distance = resting ? GAIT.restDistance : GAIT.stepDistance;
    const angle = resting ? GAIT.restAngle : GAIT.stepAngle;
    const errors = ([0, 1] as const).map((foot) => {
      const now = this.standing[foot];
      const ideal = this.landing(foot, hips, 0);
      const turned = Math.abs(angleDelta(now.heading, ideal.heading));
      return Math.max(now.position.distanceTo(ideal.position) / distance, turned / angle);
    });
    const [left = 0, right = 0] = errors;
    if (Math.max(left, right) < 1) {
      return undefined;
    }
    const foot = left >= right ? 0 : 1;
    return { foot, from: this.standing[foot], progress: 0 };
  }

  private stepTime(swing: Swing, hips: HipMotion): number {
    const planted = this.standing[swing.foot === 0 ? 1 : 0];
    const behind = planted.position.distanceTo(hips.position);
    return behind > GAIT.hurryBeyond ? GAIT.hurriedStepTime : GAIT.stepTime;
  }
}
