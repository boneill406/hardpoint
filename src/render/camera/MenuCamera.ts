import { Vec2 } from '../../sim/core/Vec2';
import type { LookView } from './LookCamera';
import type { LookRig } from './lookPose';

const DEG = Math.PI / 180;

/** Above every wall, low enough to see the models. */
const RIG: LookRig = { ahead: -19, height: 11, pitch: 27 * DEG, fov: 48 * DEG };
/** How fast (rad/s) it drifts round the fight. */
const DRIFT = 2.2 * DEG;
/** How fast (1/s) it follows the fight as it moves. */
const EASE = 0.45;
/** The fight sits this far (u) right of the middle, clear of the menu's column. */
const ASIDE = 4.5;

/** One vehicle, as the camera sees it. */
export interface Fighter {
  readonly at: Vec2;
  readonly side: string;
}

/** The battle behind the menu, filmed: a slow turn round the thick of the fight. Pure. */
export class MenuCamera {
  private focus: Vec2 | undefined;

  constructor(private heading: number) {}

  /** This frame's view; undefined with nobody ever there. */
  update(fighters: readonly Fighter[], seconds: number): LookView | undefined {
    this.heading += DRIFT * seconds;
    const thick = thickOfTheFight(fighters);
    if (thick !== undefined) {
      this.focus = this.focus?.lerp(thick, 1 - Math.exp(-EASE * seconds)) ?? thick;
    }
    if (this.focus === undefined) {
      return undefined;
    }
    const left = Vec2.fromHeading(this.heading - Math.PI / 2).scale(ASIDE);
    return { rig: RIG, heading: this.heading, pivot: left, at: this.focus };
  }
}

/** Halfway between the two enemies nearest each other; with one side left, the middle of it. */
export function thickOfTheFight(fighters: readonly Fighter[]): Vec2 | undefined {
  let best: { readonly gap: number; readonly middle: Vec2 } | undefined;
  for (const a of fighters) {
    for (const b of fighters) {
      const gap = a.at.distanceTo(b.at);
      if (a.side < b.side && (best === undefined || gap < best.gap)) {
        best = { gap, middle: a.at.lerp(b.at, 0.5) };
      }
    }
  }
  if (best !== undefined) {
    return best.middle;
  }
  const sum = fighters.reduce((total, { at }) => total.add(at), Vec2.ZERO);
  return fighters.length === 0 ? undefined : sum.scale(1 / fighters.length);
}
