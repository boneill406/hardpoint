import type { EntityId } from '../sim/core/Entity';
import type { SimEvents } from '../sim/core/SimEvents';
import { TICK_RATE } from '../sim/core/time';

/** One weapon's shots and hits, in the order the player first fired it. */
export interface WeaponStats {
  readonly weapon: string;
  readonly fired: number;
  /** Enemy tanks hit: one per shot per tank, so a slug through two tanks or a blast across three counts each. */
  readonly hit: number;
  /** Shots that hit at least one tank: accuracy is `landed / fired`, never above 100%. */
  readonly landed: number;
}

/** A finished (or running) run's numbers, for the summary screen (GDD §9). */
export interface RunStatsSummary {
  readonly wavesCleared: number;
  readonly seconds: number;
  readonly kills: number;
  readonly weapons: readonly WeaponStats[];
  readonly damageTaken: number;
}

interface Counts {
  fired: number;
  hit: number;
  landed: number;
}

/**
 * Counts a run's stats from simulation events only (M5-5, plan D11): no new
 * sim state, and nothing here can change the game. A **hit** is a player shot
 * damaging an enemy tank (barrel included), counted once per shot per tank (a
 * missile's direct hit and its splash on the same tank are one); crates and
 * walls don't count. A shot **landed** if it hit at least one tank.
 * A **kill** is a player hit that destroyed it. The player is the only tank on
 * its side, so any vehicle the player hits is an enemy.
 */
export class RunStats {
  private wavesCleared = 0;
  private kills = 0;
  private damageTaken = 0;
  private ticks = 0;
  private readonly weapons = new Map<string, Counts>();
  /** Shots that have landed, and the tanks each has hit (`shot:target`), so nothing counts twice. */
  private readonly shotsLanded = new Set<EntityId>();
  private readonly shotTargets = new Set<string>();

  /** `weapons`: the player's loadout, so a weapon never fired still shows ("no shots"). */
  constructor(
    private readonly playerId: EntityId,
    weapons: readonly string[] = [],
  ) {
    for (const weapon of weapons) {
      this.weaponEntry(weapon);
    }
  }

  onShotFired({ shooter, weapon }: SimEvents['ShotFired']): void {
    if (shooter === this.playerId) {
      this.weaponEntry(weapon).fired++;
    }
  }

  onHit({ attacker, target, weapon, damage, destroyed, projectile }: SimEvents['Hit']): void {
    if (target === this.playerId) {
      this.damageTaken += damage;
      return;
    }
    if (attacker !== this.playerId) {
      return;
    }
    const entry = this.weaponEntry(weapon);
    if (projectile === undefined) {
      entry.hit++;
      entry.landed++;
    } else {
      this.countShotHit(entry, projectile, target);
    }
    if (destroyed) {
      this.kills++;
    }
  }

  onWaveCleared(): void {
    this.wavesCleared++;
  }

  /** The run's length in sim ticks (pauses and menus don't tick, so don't count). */
  setTicks(ticks: number): void {
    this.ticks = ticks;
  }

  summary(): RunStatsSummary {
    return {
      wavesCleared: this.wavesCleared,
      seconds: this.ticks / TICK_RATE,
      kills: this.kills,
      weapons: [...this.weapons].map(([weapon, counts]) => ({ weapon, ...counts })),
      damageTaken: this.damageTaken,
    };
  }

  /** A shot's hit on `target`: a new tank for this shot is a hit; its first is also a landed shot. */
  private countShotHit(entry: Counts, projectile: EntityId, target: EntityId): void {
    const key = `${projectile}:${target}`;
    if (!this.shotTargets.has(key)) {
      this.shotTargets.add(key);
      entry.hit++;
    }
    if (!this.shotsLanded.has(projectile)) {
      this.shotsLanded.add(projectile);
      entry.landed++;
    }
  }

  private weaponEntry(weapon: string): Counts {
    const existing = this.weapons.get(weapon);
    if (existing !== undefined) {
      return existing;
    }
    const entry = { fired: 0, hit: 0, landed: 0 };
    this.weapons.set(weapon, entry);
    return entry;
  }
}

/** "2:05" (minutes and whole seconds, rounded down). */
export function formatRunTime(seconds: number): string {
  const whole = Math.floor(Math.max(0, seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** "15 hits · 12 / 20 shots landed (60%)"; "no shots" when the weapon wasn't fired. */
export function formatAccuracy({ fired, hit, landed }: WeaponStats): string {
  if (fired === 0) {
    return 'no shots';
  }
  const percent = Math.round((landed / fired) * 100);
  return `${hit} hits · ${landed} / ${fired} shots landed (${percent}%)`;
}
