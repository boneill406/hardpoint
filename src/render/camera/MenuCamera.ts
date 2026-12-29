import { Vec2 } from '../../sim/core/Vec2';
import type { LookView } from './LookCamera';
import type { LookRig } from './lookPose';

const DEG = Math.PI / 180;

/** High enough that a pillar (2.5 u) hides no more than it does overhead, low enough to see the models. */
const RIG: LookRig = { ahead: -17, height: 16, pitch: 43 * DEG, fov: 48 * DEG };
/** The fight sits this far (u) right of the middle, clear of the menu's column. */
const ASIDE = 4.5;

/** How fast (rad/s) it drifts round the fight, and at most while it goes round something in the way. */
const DRIFT = 2.2 * DEG;
const ROUND = 10 * DEG;
/** How long (s) a change of turn takes to build up. */
const TURN_EASE = 1.5;
/** How often (s) it looks for a clearer side, how far round, and in what steps. */
const LOOK = { every: 0.5, steps: 6, step: 15 * DEG } as const;
/** Going round this much (rad) further is worth one more vehicle in view. */
const WORTH = 60 * DEG;
/** Only what is this near (u) the fight has to be in view, and this far (u) of ground before it clear. */
const NEAR = 11;
const CLEAR = 2.8;

/** A move to another fight takes about this long (s), never faster than this (u/s). */
const SETTLE = 2.2;
const FASTEST = 5;
/** It stays with a fight at least this long (s), then leaves only for one this much closer-fought. */
const DWELL = 12;
const CLOSER = 0.5;
/** A fight decided is watched this much longer (s). */
const LINGER = 2.5;
/** Further apart than this (u), two are no longer fighting each other. */
const APART = 28;

/** One vehicle, as the camera sees it. */
export interface Fighter {
  readonly id: number;
  readonly at: Vec2;
  readonly side: string;
}

/** Two enemies facing each other. */
interface Fight {
  readonly a: number;
  readonly b: number;
  readonly gap: number;
  readonly middle: Vec2;
}

/** Whether nothing stands between this vehicle and a point near it. */
export type ClearCheck = (fighter: Fighter, to: Vec2) => boolean;

/**
 * The battle behind the menu, filmed: a slow turn round one fight at a time.
 * It stays with a fight until it is decided or clearly outdone, so two fights
 * as close as each other don't pull it to and fro, and goes round to the side
 * nothing hides it from. Pure.
 */
export class MenuCamera {
  private focus: Vec2 | undefined;
  private velocity = Vec2.ZERO;
  private fight: Fight | undefined;
  /** Seconds on this fight, and since it was decided. */
  private watched = 0;
  private decided = 0;
  /** How fast it turns now, and which way it drifts. */
  private turning = DRIFT;
  private way: 1 | -1 = 1;
  private wanted = DRIFT;
  private untilLook = 0;

  constructor(private heading: number) {}

  /** Forgets where it was: the next view starts on the fight (while the picture is dark). */
  cut(): void {
    this.focus = undefined;
    this.velocity = Vec2.ZERO;
    this.fight = undefined;
    this.untilLook = 0;
  }

  /** This frame's view; undefined with nobody ever there. */
  update(
    fighters: readonly Fighter[],
    seconds: number,
    isClear: ClearCheck = () => true,
  ): LookView | undefined {
    const goal = this.follow(fighters, seconds);
    if (goal !== undefined) {
      this.move(goal, seconds);
    }
    if (this.focus === undefined) {
      return undefined;
    }
    this.untilLook -= seconds;
    if (this.untilLook <= 0) {
      this.untilLook = LOOK.every;
      this.wanted = this.turnFor(this.focus, fighters, isClear);
    }
    this.turning += (this.wanted - this.turning) * (1 - Math.exp(-seconds / TURN_EASE));
    this.heading += this.turning * seconds;
    const left = Vec2.fromHeading(this.heading - Math.PI / 2).scale(ASIDE);
    return { rig: RIG, heading: this.heading, pivot: left, at: this.focus };
  }

  /** Where the fight it watches is now; picks another when that one is over. */
  private follow(fighters: readonly Fighter[], seconds: number): Vec2 | undefined {
    const fights = fightsIn(fighters);
    this.watched += seconds;
    const { fight } = this;
    const now = fights.find(({ a, b }) => a === fight?.a && b === fight.b);
    if (fight !== undefined && (now === undefined || now.gap > APART)) {
      this.decided += seconds;
      if (this.decided < LINGER) {
        return fight.middle;
      }
    }
    const next = this.nearestTo(fights);
    if (next === undefined) {
      this.fight = undefined;
      return middleOf(fighters);
    }
    const stay =
      now !== undefined &&
      now.gap <= APART &&
      (this.watched < DWELL || next.gap > now.gap * CLOSER);
    if (!stay) {
      this.watched = 0;
    }
    this.decided = 0;
    this.fight = stay ? now : next;
    return this.fight.middle;
  }

  /** The closest-fought, one near what it already shows before one across the map. */
  private nearestTo(fights: readonly Fight[]): Fight | undefined {
    const { focus } = this;
    const cost = ({ gap, middle }: Fight): number =>
      gap + (focus === undefined ? 0 : middle.distanceTo(focus) / 2);
    return fights.reduce<Fight | undefined>(
      (best, fight) => (best === undefined || cost(fight) < cost(best) ? fight : best),
      undefined,
    );
  }

  /** Toward `goal` as a spring that never overshoots: it sets off and arrives gently. */
  private move(goal: Vec2, seconds: number): void {
    if (this.focus === undefined) {
      this.focus = goal;
      return;
    }
    const omega = 2 / SETTLE;
    const pull = goal.sub(this.focus).scale(omega * omega);
    const damped = this.velocity.add(pull.scale(seconds));
    const velocity = damped.scale(1 / (1 + 2 * omega * seconds));
    const speed = velocity.length();
    this.velocity = speed > FASTEST ? velocity.scale(FASTEST / speed) : velocity;
    this.focus = this.focus.add(this.velocity.scale(seconds));
  }

  /** How fast to turn: the slow drift, or faster round to the nearest side with more of the fight in view. */
  private turnFor(focus: Vec2, fighters: readonly Fighter[], isClear: ClearCheck): number {
    const near = fighters.filter(({ at }) => at.distanceTo(focus) < NEAR);
    const hidden = (turn: number): number => {
      const back = Vec2.fromHeading(this.heading + turn).scale(-CLEAR);
      return near.filter((fighter) => !isClear(fighter, fighter.at.add(back))).length;
    };
    let best = { turn: 0, cost: hidden(0) };
    for (let i = 1; i <= LOOK.steps && best.cost > 0; i++) {
      for (const side of [this.way, -this.way]) {
        const turn = side * i * LOOK.step;
        const cost = hidden(turn) + Math.abs(turn) / WORTH;
        best = cost < best.cost ? { turn, cost } : best;
      }
    }
    if (best.turn === 0) {
      return this.way * DRIFT;
    }
    this.way = best.turn > 0 ? 1 : -1;
    return this.way * ROUND;
  }
}

/** Every pair of enemies, once each. */
function fightsIn(fighters: readonly Fighter[]): Fight[] {
  return fighters.flatMap((a) =>
    fighters
      .filter((b) => a.side < b.side)
      .map((b) => ({
        a: a.id,
        b: b.id,
        gap: a.at.distanceTo(b.at),
        middle: a.at.lerp(b.at, 0.5),
      })),
  );
}

function middleOf(fighters: readonly Fighter[]): Vec2 | undefined {
  const sum = fighters.reduce((total, { at }) => total.add(at), Vec2.ZERO);
  return fighters.length === 0 ? undefined : sum.scale(1 / fighters.length);
}
