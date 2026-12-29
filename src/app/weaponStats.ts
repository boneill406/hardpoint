import type { WeaponDef } from '../sim/combat/WeaponDef';
import { Weapon } from '../sim/combat/Weapon';
import { TICK_SECONDS } from '../sim/core/time';
import { DEFAULT_REACTOR } from '../sim/defs/reactor';
import { WEAPONS } from '../sim/defs/weapons';
import { Reactor } from '../sim/vehicles/Reactor';
import { isDeployable } from './weaponChoice';

/** One line on a weapon's or vehicle's card: a number, and a bar when it has something to be measured against. */
export interface Stat {
  readonly label: string;
  readonly text: string;
  /** 0..1 of the best there is; no bar without one. */
  readonly share?: number;
}

/** How long (s) a gun's rate is measured over: long enough for several reloads or overheats. */
const MEASURED = 40;
/** Trigger habits tried (s held, then a tick let go; Infinity: never): the best one counts. */
const HOLDS = [Infinity, TICK_SECONDS, 0.25, 0.5, 1.25, 2.6];
/** Reaching this far (u) or more is anywhere you can see: no arena is wider inside its walls. */
const FAR = 60;

/** What a weapon managed over `MEASURED` s. */
interface Firing {
  readonly shotsPerSecond: number;
  /** Share of the time a target kept in its fire was still burning. */
  readonly burning: number;
  /** Share of the time the ground it set alight was burning. */
  readonly patch: number;
}

/**
 * Fires the real weapon for `MEASURED` s, reloads and cooling included, with
 * the trigger worked as well as can be: measured, not worked out from its
 * numbers, so no kind of limiter needs a formula here.
 */
function fire(def: WeaponDef): Firing {
  const ticks = Math.round(MEASURED / TICK_SECONDS);
  const results = HOLDS.map((hold): Firing => {
    const reactor = new Reactor(DEFAULT_REACTOR);
    const weapon = new Weapon(def, reactor);
    const cycle = Math.round(hold / TICK_SECONDS) + 1;
    let shots = 0;
    let burning = 0;
    let patch = 0;
    let since = Infinity;
    for (let tick = 0; tick < ticks; tick++) {
      const held = hold === Infinity || tick % cycle !== cycle - 1;
      reactor.update(TICK_SECONDS);
      if (!held) {
        weapon.planVolley(true); // the swarm launcher with its targets painted: the whole rack
      }
      weapon.update(TICK_SECONDS, held);
      since += TICK_SECONDS;
      if ((held || weapon.firesUnheld()) && weapon.tryFire()) {
        shots++;
        since = 0;
      }
      burning += since <= (def.burn?.seconds ?? -1) ? 1 : 0;
      patch += since <= (def.napalm?.patch.seconds ?? -1) ? 1 : 0;
    }
    return { shotsPerSecond: shots / MEASURED, burning: burning / ticks, patch: patch / ticks };
  });
  return results.reduce((a, b) => (b.shotsPerSecond > a.shotsPerSecond ? b : a));
}

/** Shots per second kept up over a long fight. */
export function shotsPerSecond(def: WeaponDef): number {
  return fire(def).shotsPerSecond;
}

/** Whether `damage` is per second of fire on the target rather than per shot (flames, the laser). */
function isStream(def: WeaponDef): boolean {
  return def.cone !== undefined || def.beam !== undefined || def.napalm !== undefined;
}

/** What one shot takes off a target it catches squarely, before armor. */
function shotDamage(def: WeaponDef): number {
  return Math.max(def.damage, def.splash?.damage ?? 0);
}

/** Damage per second kept up over a long fight, reloads, cooling and fire included, before armor. */
export function sustainedDamage(def: WeaponDef): number {
  const perShot = isStream(def) ? def.damage * TICK_SECONDS : shotDamage(def);
  const { shotsPerSecond: rate, burning, patch } = fire(def);
  return (
    rate * perShot +
    burning * (def.burn?.perSecond ?? 0) +
    patch * (def.napalm?.patch.perSecond ?? 0)
  );
}

/** How far (u) it reaches; `FAR` for anything that crosses the arena. */
export function reach(def: WeaponDef): number {
  const { arc, speed, lifetime } = def.projectile;
  const range =
    def.cone?.range ?? arc?.maxRange ?? (def.beam === undefined ? speed * lifetime : FAR);
  return Math.min(FAR, range);
}

interface Best {
  readonly shot: number;
  readonly sustained: number;
}
let best: Best | undefined;
const measured = new Map<WeaponDef, number>();

/** `sustainedDamage`, measured once per weapon. */
function sustained(def: WeaponDef): number {
  const known = measured.get(def) ?? sustainedDamage(def);
  measured.set(def, known);
  return known;
}

/** The strongest there are, which the bars are measured against. */
function strongest(): Best {
  const guns = Object.values(WEAPONS).filter((def) => !isDeployable(def));
  best ??= {
    shot: Math.max(...guns.filter((def) => !isStream(def)).map(shotDamage)),
    sustained: Math.max(...guns.map(sustained)),
  };
  return best;
}

/** A weapon's numbers for its card: guns by damage and reach, deployables by what they put down. */
export function weaponStats(def: WeaponDef): Stat[] {
  if (isDeployable(def)) {
    return deployableStats(def);
  }
  const top = strongest();
  const hit = shotDamage(def);
  const range = reach(def);
  return [
    isStream(def)
      ? { label: 'Damage', text: `${def.damage} a second` }
      : { label: 'Damage', text: `${hit} a hit`, share: hit / top.shot },
    {
      label: 'Over time',
      text: `${Math.round(sustained(def))} a second`,
      share: sustained(def) / top.sustained,
    },
    {
      label: 'Range',
      text: range >= FAR ? 'Anywhere in sight' : `${Math.round(range)} u`,
      share: range / FAR,
    },
    ...(def.splash === undefined ? [] : [{ label: 'Blast', text: `${def.splash.radius} u` }]),
  ];
}

function deployableStats(def: WeaponDef): Stat[] {
  const stats: Stat[] = [];
  const add = (label: string, text: string): void => void stats.push({ label, text });
  if (def.splash !== undefined) {
    add('Damage', `${def.splash.damage}`);
    add('Blast', `${def.splash.radius} u`);
  }
  if (def.emp !== undefined) {
    add('Knocks out', `${def.emp.seconds} s, within ${def.emp.radius} u`);
  }
  if (def.smoke !== undefined) {
    add('Cloud', `${def.smoke.radius} u round you, ${def.smoke.seconds} s`);
  }
  if (def.sentry !== undefined) {
    const { health, lifetime } = def.sentry.vehicle;
    add('Armor', `${health}`);
    add('Fights for', `${lifetime ?? 0} s`);
  }
  if (def.barricade !== undefined) {
    add('Armor', `${def.barricade.health}`);
    add('Width', `${def.barricade.width} u`);
  }
  const stock = def.limiters.find((limiter) => limiter.kind === 'stock');
  if (stock?.kind === 'stock') {
    const each = stock.charges > 1 ? ' each' : '';
    add('Charges', `${stock.charges}, back in ${stock.rechargeSeconds} s${each}`);
  }
  return stats;
}

/** What sets a weapon apart, in a few words each. */
export function weaponTraits(def: WeaponDef): string[] {
  const traits: readonly (readonly [boolean, string])[] = [
    [def.breaksCover, 'Breaks crates'],
    [def.throughInfantry === true, 'Goes through soldiers'],
    [def.pierce !== undefined, 'Goes through tanks'],
    [def.projectile.arc !== undefined, 'Lobs over cover'],
    [def.projectile.guidance !== undefined, 'You steer it'],
    [def.projectile.homing !== undefined, 'Homes in'],
    [def.burn !== undefined, 'Sets fire'],
    [def.ignoresFaces === true, 'Ignores where armor is thick'],
    [def.stationary !== undefined, 'Only standing still'],
  ];
  return traits.filter(([has]) => has).map(([, words]) => words);
}
