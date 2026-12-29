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
  /** Health its shots took off enemies (P43). Afterburn isn't in it: burning is no weapon's shot. */
  readonly damage: number;
  /** Enemies it destroyed, those its fire burned to death included. */
  readonly kills: number;
}

/**
 * One deployable's use (P4, Brendan: accuracy made no sense for them): times
 * used, and the damage and kills of what it placed (a mine's blast, a sentry's gun).
 */
export interface DeployableStats {
  readonly weapon: string;
  readonly used: number;
  readonly damage: number;
  readonly kills: number;
}

/** How many of one kind of vehicle the player destroyed (P47). */
export interface KillCount {
  readonly vehicle: string;
  readonly count: number;
}

/** A finished (or running) run's numbers, for the summary screen (GDD §9). */
export interface RunStatsSummary {
  readonly wavesCleared: number;
  readonly seconds: number;
  readonly kills: number;
  /** `kills` by kind of vehicle, in the order first destroyed (the summary puts them weakest first, `weakestFirst`); names are `VehicleDef.name`. */
  readonly killsByVehicle: readonly KillCount[];
  /** The kind of vehicle that destroyed the player, or `YOURSELF`; undefined if they survived. */
  readonly defeatedBy: string | undefined;
  readonly weapons: readonly WeaponStats[];
  readonly deployables: readonly DeployableStats[];
  readonly damageTaken: number;
  /** Health taken off enemies by everything of yours: weapons, deployables, burning, running over. */
  readonly damageDealt: number;
  /** Enemies run over: in `kills`, but no weapon's. */
  readonly runOver: number;
  /** Times a vehicle of yours was destroyed. */
  readonly deaths: number;
  /** Of `deaths`, those by your own weapons or what they placed. */
  readonly selfInflicted: number;
  /** Friendly fire: your teammates (computer allies, the co-op partner) you destroyed, and the damage you did them. */
  readonly friendlyKills: readonly KillCount[];
  readonly friendlyDamage: number;
}

interface DeployableCounts {
  used: number;
  damage: number;
  kills: number;
}

interface Counts {
  fired: number;
  hit: number;
  landed: number;
  damage: number;
  kills: number;
}

/** `defeatedBy` when it was your own doing. */
export const YOURSELF = 'Yourself';

/** What the simulation calls a kill by driving over a soldier. */
const RUN_OVER = 'Run over';

/**
 * Counts a run's stats from simulation events only (M5-5, plan D11): no new
 * sim state, and nothing here can change the game. A **hit** is a player shot
 * damaging an enemy tank (barrel included), counted once per shot per tank (a
 * missile's direct hit and its splash on the same tank are one); crates and
 * walls don't count. A shot **landed** if it hit at least one tank.
 * A **kill** is a player hit that destroyed it. Hits on teammates (computer
 * allies, the co-op partner) are friendly fire, counted apart; hits on anyone's
 * sentry on your side don't count at all.
 *
 * **Deployables** (the utility slot: mines, sentry, …) are counted apart: times
 * used, plus the damage and kills of what they placed. A sentry's hits are its
 * owner's (P4; was T-154).
 */
export class RunStats {
  private wavesCleared = 0;
  private kills = 0;
  private damageTaken = 0;
  private damageDealt = 0;
  private runOver = 0;
  private deaths = 0;
  private selfInflicted = 0;
  private friendlyDamage = 0;
  private readonly friendlyKills = new Map<string, number>();
  /** Every vehicle of the player's side seen, and the sentries among them (anyone's). */
  private readonly friends = new Set<EntityId>();
  private readonly friendlySentries = new Set<EntityId>();
  /** The flame weapon that last burned each target, and the last one fired: who gets a kill by fire. */
  private readonly burnedBy = new Map<EntityId, string>();
  private lastFlame: string | undefined;
  private ticks = 0;
  /** What each vehicle seen this run is (`VehicleDef.name`), kept after it's gone. */
  private readonly vehicles = new Map<EntityId, string>();
  private readonly killsByVehicle = new Map<string, number>();
  private defeatedBy: string | undefined;
  private readonly weapons = new Map<string, Counts>();
  /**
   * Shots that have landed (a projectile, or a flamer's burst), and the tanks
   * each has hit (`shot:target`), so nothing counts twice.
   */
  private readonly shotsLanded = new Set<string>();
  /** Continuous weapons' bursts already counted as shots. */
  private readonly burstsFired = new Set<number>();
  private readonly shotTargets = new Set<string>();
  private readonly deployables = new Map<string, DeployableCounts>();
  /** The player's sentries, and the deployer each came from. */
  private readonly sentries = new Map<EntityId, string>();

  /**
   * `weapons`: the player's loadout, so a weapon never used still shows.
   * `isDeployable`: whether a weapon (by name) is a deployable, counted apart.
   */
  /** Every vehicle you have driven this run. */
  private readonly yours = new Set<EntityId>();

  constructor(
    playerId: EntityId,
    weapons: readonly string[] = [],
    private readonly isDeployable: (weapon: string) => boolean = () => false,
  ) {
    this.yours.add(playerId);
    this.setLoadout(weapons);
  }

  /**
   * Another vehicle of yours: the sandbox brings your tank back as a new one
   * (`PlayerRespawn`), and its shots and hits are yours too (playtest G18).
   */
  onPlayerVehicle(id: EntityId): void {
    this.yours.add(id);
  }

  /**
   * What the player carries now, after a refit too (P26): weapons it no longer
   * carries are dropped unless they were used, so the summary never lists a
   * gun the run didn't have.
   */
  setLoadout(weapons: readonly string[]): void {
    for (const [weapon, { fired, hit }] of this.weapons) {
      if (fired === 0 && hit === 0) this.weapons.delete(weapon);
    }
    for (const [weapon, { used, damage }] of this.deployables) {
      if (used === 0 && damage === 0) this.deployables.delete(weapon);
    }
    for (const weapon of weapons) {
      if (this.isDeployable(weapon)) {
        this.deployableEntry(weapon);
      } else {
        this.weaponEntry(weapon);
      }
    }
  }

  /** A vehicle is in the world: its name, for the kills by kind and who won (P47), and whether it is on your side. */
  onVehicleSeen(id: EntityId, name: string, friend = false): void {
    this.vehicles.set(id, name);
    if (friend) {
      this.friends.add(id);
    }
  }

  /** One of the player's sentries went down: its hits are the player's, under its deployer. */
  onSentryDeployed({ sentry, owner, weapon }: SimEvents['SentryDeployed']): void {
    if (this.friends.has(owner)) {
      this.friendlySentries.add(sentry);
    }
    if (this.yours.has(owner)) {
      this.sentries.set(sentry, weapon);
    }
  }

  /** A continuous weapon (the flamethrower) fires every tick: one burst (trigger hold) is one shot. */
  onShotFired({ shooter, weapon, burst }: SimEvents['ShotFired']): void {
    if (!this.yours.has(shooter)) {
      return;
    }
    if (this.isDeployable(weapon)) {
      this.deployableEntry(weapon).used++;
      return;
    }
    if (burst !== undefined) {
      this.lastFlame = weapon;
      if (this.burstsFired.has(burst)) {
        return;
      }
      this.burstsFired.add(burst);
    }
    this.weaponEntry(weapon).fired++;
  }

  /**
   * Whose a hit on an enemy was, for the crosshair's hit feedback (P13):
   * one of the player's weapons, something their utility placed (a sentry's
   * gun, a mine, napalm), or neither (an enemy's hit, a hit on the player or
   * their
   * own side). The same attribution as the summary's counts.
   */
  hitSource(hit: SimEvents['Hit']): 'weapon' | 'deployable' | undefined {
    const { attacker, target, weapon } = hit;
    if (this.yours.has(target) || this.sentries.has(target) || this.friends.has(target)) {
      return undefined;
    }
    if (this.sentries.has(attacker)) {
      return 'deployable';
    }
    if (!this.yours.has(attacker)) {
      return undefined;
    }
    return this.isDeployable(weapon) ? 'deployable' : 'weapon';
  }

  onHit(hit: SimEvents['Hit']): void {
    const { attacker, target, weapon, damage, destroyed, projectile, burst } = hit;
    if (this.yours.has(target)) {
      this.damageTaken += damage;
      if (destroyed) {
        this.deaths++;
        const own = this.yours.has(attacker) || this.sentries.has(attacker);
        this.selfInflicted += own ? 1 : 0;
        this.defeatedBy = own ? YOURSELF : this.vehicles.get(attacker);
      }
      return;
    }
    if (this.friends.has(target) || this.sentries.has(target)) {
      this.countFriendlyFire(hit);
      return;
    }
    const sentryDeployer = this.sentries.get(attacker);
    if (sentryDeployer !== undefined) {
      this.countDeployableHit(sentryDeployer, hit);
      return;
    }
    if (!this.yours.has(attacker)) {
      return;
    }
    if (this.isDeployable(weapon)) {
      this.countDeployableHit(weapon, hit);
      return;
    }
    this.damageDealt += damage;
    if (destroyed) {
      this.countKill(target);
    }
    // Afterburn kills count, but burning is no shot of any weapon's.
    if (hit.burning === true) {
      if (destroyed) {
        this.creditFire(hit);
      }
      return;
    }
    const entry = this.weaponEntry(weapon);
    entry.damage += damage;
    entry.kills += destroyed ? 1 : 0;
    if (burst !== undefined) {
      this.burnedBy.set(target, weapon);
    }
    const shot =
      burst !== undefined
        ? `burst ${burst}`
        : projectile !== undefined
          ? `shot ${projectile}`
          : undefined;
    if (shot === undefined) {
      entry.hit++;
      entry.landed++;
    } else {
      this.countShotHit(entry, shot, target);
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
      killsByVehicle: [...this.killsByVehicle].map(([vehicle, count]) => ({ vehicle, count })),
      defeatedBy: this.defeatedBy,
      weapons: [...this.weapons].map(([weapon, counts]) => ({ weapon, ...counts })),
      deployables: [...this.deployables].map(([weapon, counts]) => ({ weapon, ...counts })),
      damageTaken: this.damageTaken,
      damageDealt: this.damageDealt,
      runOver: this.runOver,
      deaths: this.deaths,
      selfInflicted: this.selfInflicted,
      friendlyKills: [...this.friendlyKills].map(([vehicle, count]) => ({ vehicle, count })),
      friendlyDamage: this.friendlyDamage,
    };
  }

  /** Your hit, or your sentry's, on a teammate: its damage, and who it was if it destroyed them. Not on a sentry. */
  private countFriendlyFire({ attacker, target, damage, destroyed }: SimEvents['Hit']): void {
    const byYou = this.yours.has(attacker) || this.sentries.has(attacker);
    if (!byYou || this.sentries.has(target) || this.friendlySentries.has(target)) {
      return;
    }
    this.friendlyDamage += damage;
    const name = this.vehicles.get(target);
    if (destroyed && name !== undefined) {
      this.friendlyKills.set(name, (this.friendlyKills.get(name) ?? 0) + 1);
    }
  }

  /**
   * A kill that was no shot's: run over, or burned to death, which goes to the
   * flame weapon that last burned it (one that only met burning ground never
   * was hit: then the last flame weapon fired).
   */
  private creditFire({ target, weapon }: SimEvents['Hit']): void {
    if (weapon === RUN_OVER) {
      this.runOver++;
      return;
    }
    const flame = this.burnedBy.get(target) ?? this.lastFlame;
    if (flame !== undefined) {
      this.weaponEntry(flame).kills++;
    }
  }

  /** A shot's hit on `target`: a new tank for this shot is a hit; its first is also a landed shot. */
  private countShotHit(entry: Counts, shot: string, target: EntityId): void {
    const key = `${shot}:${target}`;
    if (!this.shotTargets.has(key)) {
      this.shotTargets.add(key);
      entry.hit++;
    }
    if (!this.shotsLanded.has(shot)) {
      this.shotsLanded.add(shot);
      entry.landed++;
    }
  }

  /** A hit by something a deployable placed: its damage, and a kill if it destroyed. */
  private countDeployableHit(
    weapon: string,
    { target, damage, destroyed }: SimEvents['Hit'],
  ): void {
    const entry = this.deployableEntry(weapon);
    this.damageDealt += damage;
    entry.damage += damage;
    if (destroyed) {
      entry.kills++;
      this.countKill(target);
    }
  }

  private countKill(target: EntityId): void {
    this.kills++;
    const name = this.vehicles.get(target);
    if (name !== undefined) {
      this.killsByVehicle.set(name, (this.killsByVehicle.get(name) ?? 0) + 1);
    }
  }

  private deployableEntry(weapon: string): DeployableCounts {
    const existing = this.deployables.get(weapon);
    if (existing !== undefined) {
      return existing;
    }
    const entry = { used: 0, damage: 0, kills: 0 };
    this.deployables.set(weapon, entry);
    return entry;
  }

  private weaponEntry(weapon: string): Counts {
    const existing = this.weapons.get(weapon);
    if (existing !== undefined) {
      return existing;
    }
    const entry = { fired: 0, hit: 0, landed: 0, damage: 0, kills: 0 };
    this.weapons.set(weapon, entry);
    return entry;
  }
}

/** "2:05" (minutes and whole seconds, rounded down). */
export function formatRunTime(seconds: number): string {
  const whole = Math.floor(Math.max(0, seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** Shots landed out of shots fired, and damage: "12 / 20 (60%) · 285 damage" (P43); "no shots" if never fired. */
export function formatAccuracy({ fired, landed, damage }: WeaponStats): string {
  if (fired === 0) {
    return 'no shots';
  }
  const percent = Math.round((landed / fired) * 100);
  return `${landed} / ${fired} (${percent}%) · ${Math.round(damage)} damage`;
}

/** "3 used · 64 damage · 1 kill"; damage once it has done some, kills always (Brendan); "not used" otherwise. */
export function formatDeployable({ used, damage, kills }: DeployableStats): string {
  if (used === 0) {
    return 'not used';
  }
  const parts = [`${used} used`];
  if (damage > 0) {
    parts.push(`${Math.round(damage)} damage`);
  }
  parts.push(`${kills} ${kills === 1 ? 'kill' : 'kills'}`);
  return parts.join(' · ');
}
