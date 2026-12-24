import { HAND_FLAMER, SHOULDER_ROCKET } from '../../../sim/defs/infantry';
import { WEAPONS } from '../../../sim/defs/weapons';
import type { SimEvents } from '../../../sim/core/SimEvents';
import type { Vec2 } from '../../../sim/core/Vec2';
import type { Death, DeathCause } from './deaths';

const KNOWN = [...Object.values(WEAPONS), SHOULDER_ROCKET, HAND_FLAMER];

/** How the soldier at `at` dies of `hit`, pushed away from where it struck him (or from what drove over him). */
export function deathOf(hit: SimEvents['Hit'], at: Vec2, attackerAt: Vec2 | undefined): Death {
  const cause = causeOf(hit);
  const from = cause === 'run-over' ? (attackerAt ?? hit.point) : hit.point;
  const away = at.sub(from);
  // Struck dead center there is no telling: away from whoever did it.
  const push = away.length() > 1e-3 || attackerAt === undefined ? away : at.sub(attackerAt);
  return { cause, push: push.heading(), seed: hit.target };
}

/** A blast that went off (`Explosion`), as `blastOf` matches it to the soldiers it killed. */
export interface Blast {
  readonly center: Vec2;
  readonly radius: number;
  readonly weapon: string;
}

/** How far (u) past a blast's radius its splash hit may land: the point is on his hull, not at his middle. */
const BLAST_SLACK = 0.5;

/**
 * Which of the `recent` blasts (oldest first) killed with `hit` (ragdoll plan
 * R2): a splash hit's point is the nearest of him to the blast, not where it
 * went off, so the newest blast of the same weapon that reached that point.
 */
export function blastOf(
  hit: SimEvents['Hit'],
  recent: readonly Blast[],
): { readonly center: Vec2; readonly radius: number } | undefined {
  if (hit.splash !== true) {
    return undefined;
  }
  for (let i = recent.length - 1; i >= 0; i--) {
    const blast = recent[i];
    if (
      blast !== undefined &&
      blast.weapon === hit.weapon &&
      blast.center.distanceTo(hit.point) <= blast.radius + BLAST_SLACK
    ) {
      return { center: blast.center, radius: blast.radius };
    }
  }
  return undefined;
}

function causeOf(hit: SimEvents['Hit']): DeathCause {
  if (hit.weapon === 'Run over') {
    return 'run-over';
  }
  // Tuned copies keep the name (`tuneWeapon`), so enemies' guns are found too.
  const weapon = KNOWN.find(({ name }) => name === hit.weapon);
  // A laser's damage comes every tick too, but it sets nothing alight.
  const fire = weapon?.cone !== undefined || weapon?.napalm !== undefined;
  if (hit.burning === true || (hit.continuous === true && fire)) {
    return 'burned';
  }
  if (hit.continuous === true) {
    return 'shot';
  }
  if (hit.splash === true || weapon?.splash !== undefined) {
    return 'blast';
  }
  return weapon?.throughInfantry === true ? 'shell' : 'shot';
}
