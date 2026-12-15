import type { LimiterStatus } from '../sim/combat/limiters/FireLimiter';
import type { WeaponMount } from '../sim/combat/WeaponMount';
import type { WeaponSlot } from '../sim/vehicles/VehicleDef';
import type { Vehicle } from '../sim/vehicles/Vehicle';

/** GDD §7: the armor bar pulses at or below this fraction. */
export const CRITICAL_ARMOR = 0.3;

/** Everything the HUD draws, as plain numbers: worked out here so it can be unit-tested without a DOM. */
export interface HudState {
  readonly armor: {
    readonly current: number;
    readonly max: number;
    /** 0..1 */
    readonly fraction: number;
    readonly critical: boolean;
  };
  readonly weapons: readonly WeaponGauge[];
}

/**
 * One bar per weapon. A reload-only weapon (cannon) shows reload progress; a
 * weapon with heat (MG) shows heat, since its cadence is too short to read.
 */
export type WeaponGauge = ReloadGauge | HeatGauge | ChargeGauge | EnergyGauge;

/**
 * A tap-or-charge weapon (walker spike missile pod): one pip per round, each
 * in a fixed place (Brendan), so a fired round's pip refills where it was.
 * `armed` marks the rounds in the volley being charged or fired: the pod fires
 * its loaded rounds from the left.
 */
export interface ChargeGauge {
  readonly kind: 'charge';
  /** Which limiter it shows: the crosshair draws magazines and stock as pips, charge and volley apart (P7). */
  readonly source: 'charge' | 'stock' | 'volley' | 'magazine';
  /** Rounds per salvo (the swarm's rack, P7d): the crosshair shows one pip per salvo (P12). */
  readonly groupSize?: number;
  readonly name: string;
  readonly slot: WeaponSlot;
  readonly phase: 'idle' | 'charging' | 'firing';
  readonly volley: number;
  /** Per round, in magazine order: 0 just fired … 1 loaded. */
  readonly rounds: readonly number[];
  /** Per round: part of the volley being charged or fired. */
  readonly armed: readonly boolean[];
  readonly loaded: number;
  /**
   * A magazine reloading as a whole (the autocannon): its pips fill but stay
   * muted, and the label says "Reloading", until the whole magazine is back.
   */
  readonly reloading: boolean;
}

export interface ReloadGauge {
  readonly kind: 'reload';
  readonly name: string;
  readonly slot: WeaponSlot;
  /** 0 just fired … 1 ready. */
  readonly progress: number;
  readonly ready: boolean;
  /** False while a weapon that needs the vehicle planted (the mortar) can't fire because it's moving. */
  readonly planted: boolean;
  /** A charge-and-release weapon (the railgun) being charged: the bar shows the charge. */
  readonly charging?: boolean;
}

/** An energy weapon (the laser): its vehicle's shared reactor. */
export interface EnergyGauge {
  readonly kind: 'energy';
  readonly name: string;
  readonly slot: WeaponSlot;
  /** 0 empty … 1 full. */
  readonly energy: number;
  /** Ran dry: nothing fires until it is back to `rearmAt` (the bar's marker). */
  readonly locked: boolean;
  readonly rearmAt: number;
  /** Charging up before it fires (the laser's `prime`). */
  readonly charging: boolean;
}

export interface HeatGauge {
  readonly kind: 'heat';
  readonly name: string;
  readonly slot: WeaponSlot;
  /** 0 cold … 1 full. */
  readonly heat: number;
  readonly overheated: boolean;
  /** Heat at which an overheated weapon fires again: the bar's marker. */
  readonly rearmAt: number;
  /** A spin-up gun's barrel spin (chain gun), 0 … 1; undefined for other guns. */
  readonly spin?: number;
}

/** The HUD's view of the player's tank this frame (read-only, M3 plan D10). */
export function hudState(vehicle: Vehicle): HudState {
  const { current, max } = vehicle.health;
  const fraction = current / max;
  return {
    armor: { current, max, fraction, critical: fraction <= CRITICAL_ARMOR },
    weapons: vehicle.mounts.map(gaugeFor),
  };
}

function gaugeFor(mount: WeaponMount): WeaponGauge {
  const { weapon, hardpoint } = mount;
  const statuses = weapon.describe();
  const name = weapon.def.name;
  const slot = hardpoint.trigger;
  for (const status of statuses) {
    if (status.kind === 'charge') {
      const { rounds } = status;
      const loaded = rounds.filter(isLoaded).length;
      return {
        kind: 'charge',
        source: 'charge',
        name,
        slot,
        phase: status.phase,
        volley: status.volley,
        armed: armedRounds(rounds, status.phase === 'idle' ? 0 : status.volley),
        rounds,
        loaded,
        reloading: false,
      };
    }
    if (status.kind === 'stock') {
      // Mines (walker spike): the pod's pips. Spent ones on the left, so they
      // empty left to right (Brendan, P16); the one coming back next to the
      // loaded ones.
      const rounds = [...status.rounds].reverse();
      const { count } = status;
      return {
        kind: 'charge',
        source: 'stock',
        name,
        slot,
        phase: 'idle',
        volley: 0,
        armed: rounds.map(() => false),
        rounds,
        loaded: count,
        reloading: false,
      };
    }
    if (status.kind === 'reactor') {
      const { energy, locked, rearmAt } = status;
      const prime = statuses.find((entry) => entry.kind === 'prime');
      const charging = prime?.kind === 'prime' && prime.phase === 'charging';
      return { kind: 'energy', name, slot, energy, locked, rearmAt, charging };
    }
    if (status.kind === 'volley') {
      // The swarm's rack as the pod's pips (Brendan): fixed places, each
      // refilling on its own; while held, the ones the release will fire light up.
      const { rounds, loaded } = status;
      // The rounds the release will fire: all of them with targets painted, else one salvo.
      const rack = weapon.def.limiters.find((limiter) => limiter.kind === 'volley');
      const salvo = rack?.kind === 'volley' ? rack.groupSize : loaded;
      const painted = (mount.painter?.targets.length ?? 0) > 0;
      const firing = painted ? loaded : Math.min(loaded, salvo);
      return {
        kind: 'charge',
        source: 'volley',
        ...(rack?.kind === 'volley' ? { groupSize: rack.groupSize } : {}),
        name,
        slot,
        phase: status.phase === 'held' ? 'charging' : status.phase === 'firing' ? 'firing' : 'idle',
        volley: status.phase === 'held' ? firing : 0,
        armed: armedRounds(rounds, status.phase === 'held' ? firing : 0),
        rounds,
        loaded,
        reloading: false,
      };
    }
    if (status.kind === 'magazine') {
      // Shown as the pod's pips (Brendan: fixed places): loaded rounds full
      // from the left, and while reloading they refill one after another, left
      // to right (Brendan), across the reload. Display only: the magazine is
      // usable once the whole reload is done.
      const rounds = Array.from({ length: status.rounds }, (_, i) => {
        if (!status.reloading) {
          return i < status.loaded ? 1 : 0;
        }
        return Math.min(1, Math.max(0, status.reload * status.rounds - i));
      });
      return {
        kind: 'charge',
        source: 'magazine',
        name,
        slot,
        phase: 'idle',
        volley: 0,
        armed: rounds.map(() => false),
        rounds,
        loaded: status.loaded,
        reloading: status.reloading,
      };
    }
    if (status.kind === 'heat') {
      const def = weapon.def.limiters.find((limiter) => limiter.kind === 'heat');
      return {
        kind: 'heat',
        name,
        slot,
        heat: status.heat,
        overheated: status.overheated,
        rearmAt: def?.kind === 'heat' ? def.rearmAt : 0,
        ...spinOf(statuses),
      };
    }
  }
  const release = statuses.find((status) => status.kind === 'release');
  if (release !== undefined) {
    // The railgun: the bar fills with the recharge, then again with the charge.
    const charging = release.phase === 'charging' || release.phase === 'charged';
    return {
      kind: 'reload',
      name,
      slot,
      progress: release.progress,
      ready: release.phase !== 'recharging',
      planted: mount.planted,
      charging,
    };
  }
  const progress = Math.min(
    1,
    ...statuses.map((status) => (status.kind === 'reload' ? status.progress : 1)),
  );
  return { kind: 'reload', name, slot, progress, ready: weapon.canFire(), planted: mount.planted };
}

/** A spin-up gun's spin, as an optional gauge field. */
function spinOf(statuses: readonly LimiterStatus[]): { spin?: number } {
  const spin = statuses.find((status) => status.kind === 'spin');
  return spin?.kind === 'spin' ? { spin: spin.spin } : {};
}

/** Reload progress rounds to just under 1 while the last tick's float error settles. */
function isLoaded(round: number): boolean {
  return round >= 1 - 1e-6;
}

/** The first `volley` loaded rounds from the left: the ones the pod will fire (`ChargeLimiter`). */
function armedRounds(rounds: readonly number[], volley: number): boolean[] {
  let left = volley;
  return rounds.map((round) => {
    if (left > 0 && isLoaded(round)) {
      left--;
      return true;
    }
    return false;
  });
}
