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
