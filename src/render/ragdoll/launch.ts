import { Vector3 } from '@babylonjs/core';
import { Vec2 } from '../../sim/core/Vec2';
import type { Death, DeathCause } from '../views/infantry/deaths';

/**
 * How each death sets a corpse moving (ragdoll plan R2), u/s. `kick` is
 * given in full at his hips and less lower down, so he topples; `throw` to
 * all of him, so he leaves the ground. Brendan picked "lively": a man beside
 * a shell's burst goes about his height up and 3–4 u out, tumbling; at the
 * blast's edge he is only knocked over.
 */
export const LAUNCH = {
  /** Shot: knocked back along the hit, his feet staying put. */
  shot: { kick: 1.4 },
  /** A cannon's shell, a gauss slug or a rail through him: knocked off his feet. */
  shell: { kick: 3.2, out: 1.6, up: 1.4, tumble: 2.5 },
  /**
   * A blast, by how near its center he was (1 at it, 0 at its edge): `kick`
   * at the edge, `kick + more` at the center; out and up in full at the
   * center, none at the edge. Up 4.3 u/s lifts his hips about his height (0.95 u).
   */
  blast: { kick: 1.6, more: 1.6, out: 3.8, up: 4.3, tumble: 4.5 },
  /**
   * Run down: carried on at `carried` × the vehicle's speed, thrown off the
   * way it caught him at `aside`, and up at `up` plus `upBySpeed` per u/s of
   * its speed, his feet swept on ahead of him at `tumble` rad/s per u/s. With
   * no speed known (a still vehicle), knocked back as a shell.
   */
  runOver: { carried: 0.85, aside: 1.6, up: 0.8, upBySpeed: 0.25, kick: 1.2, tumble: 0.9 },
  /** No two the same: strength within ±`strength`, the way within ±`swerve` rad, and a twist about him of up to `twist` rad/s. */
  spread: { strength: 0.15, swerve: 0.25, twist: 1.2 },
} as const;

/** How a corpse starts moving: see `LAUNCH`. World, y up. */
export interface Launch {
  readonly kick: Vector3;
  readonly throw: Vector3;
  /** All of him turning about his hips (rad/s, world): a blast tips him over away from it, a hull sweeps his feet. */
  readonly tumble: Vector3;
}

/**
 * How `death` sets a soldier who stood at `at` moving. A burning man is
 * carried by his own run instead (`RagdollStart.carried`): nothing here.
 */
export function launch(death: Death, at: Vec2): Launch {
  const { strength, swerve, twist } = LAUNCH.spread;
  const scale = 1 + strength * (2 * unit(death.seed, 1) - 1);
  const away = Vec2.fromHeading(death.push + swerve * (2 * unit(death.seed, 2) - 1));
  const raw = rawLaunch(death, at, away);
  const thrown = raw.tumble.length() > 0;
  const spin = thrown ? twist * (2 * unit(death.seed, 3) - 1) : 0;
  return {
    kick: raw.kick.scale(scale),
    throw: raw.throw.scale(scale),
    tumble: raw.tumble.scale(scale).add(new Vector3(0, spin, 0)),
  };
}

function rawLaunch(death: Death, at: Vec2, away: Vec2): Launch {
  const cause: DeathCause = death.cause;
  switch (cause) {
    case 'shot':
      return { kick: along(away, LAUNCH.shot.kick), throw: Vector3.Zero(), tumble: Vector3.Zero() };
    case 'burned':
      return { kick: Vector3.Zero(), throw: Vector3.Zero(), tumble: Vector3.Zero() };
    case 'shell':
      return shellLaunch(away);
    case 'blast': {
      const { blast } = death;
      const near =
        blast === undefined || blast.radius <= 0
          ? 0.5
          : clamp01(1 - blast.center.distanceTo(at) / blast.radius);
      const { kick, more, out, up, tumble } = LAUNCH.blast;
      return {
        kick: along(away, kick + more * near),
        throw: along(away, out * near).add(new Vector3(0, up * near, 0)),
        tumble: topAway(away).scale(tumble * near),
      };
    }
    case 'run-over': {
      const { runBy } = death;
      const speed = runBy?.length() ?? 0;
      if (runBy === undefined || speed < 0.1) {
        return shellLaunch(away);
      }
      const { carried, aside, up, upBySpeed, kick, tumble } = LAUNCH.runOver;
      const onward = new Vector3(runBy.x, 0, runBy.z).scale(carried);
      return {
        kick: along(away, kick),
        throw: onward.add(along(away, aside)).add(new Vector3(0, up + upBySpeed * speed, 0)),
        // His feet go on with the hull: his top goes back the other way.
        tumble: topAway(runBy.scale(-1 / speed)).scale(tumble * speed),
      };
    }
  }
}

function shellLaunch(away: Vec2): Launch {
  const { kick, out, up, tumble } = LAUNCH.shell;
  return {
    kick: along(away, kick),
    throw: along(away, out).add(new Vector3(0, up, 0)),
    tumble: topAway(away).scale(tumble),
  };
}

/**
 * The turn (unit, rad/s per unit) that swings the top of him toward `away`
 * and his feet the other way: up × away, as the physics turns (v = ω × r).
 */
function topAway(away: Vec2): Vector3 {
  return Vector3.Cross(Vector3.Up(), new Vector3(away.x, 0, away.z)).normalize();
}

/** `away` (ground plane) at `speed`, as a world vector. */
function along(away: Vec2, speed: number): Vector3 {
  return new Vector3(away.x * speed, 0, away.z * speed);
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** A number in [0, 1) from `seed`, the same each time (one per `salt`). */
function unit(seed: number, salt: number): number {
  const n = Math.sin(seed * 91.345 + salt * 47.853) * 43758.5453;
  return n - Math.floor(n);
}
