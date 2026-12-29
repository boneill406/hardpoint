import type { EntityId } from '../core/Entity';
import type { WeaponDef } from '../combat/WeaponDef';
import { secondsToTicks, TICK_RATE } from '../core/time';
import type { Vec2 } from '../core/Vec2';
import type { PlayerId } from '../vehicles/VehicleCommand';
import type { VehicleDef } from '../vehicles/VehicleDef';
import { GateSpawner } from './GateSpawner';
import type { GameMode, ModeContext, RunOutcome } from './GameMode';
import type { AllyDef, EndlessDef, WaveDef, WaveSurvivalDef } from './WaveDef';
import { boostById } from '../defs/boosts';
import { allyTier } from './drawAllies';
import { Team, type AllyGroup, type AlliedRun } from './Team';
import { averageScore, crowded, endlessEncounter, endlessTarget } from './endlessWave';
import { generateFight, mixOf } from './generateFight';

/**
 * Where a run is (M5 plan): the banner before a wave, fighting it, the
 * "WAVE CLEARED" beat, the breather between waves, or the end. Endless runs
 * stop at a checkpoint every few waves until the players choose (`choose`).
 */
export type WavePhase =
  'banner' | 'fighting' | 'cleared' | 'checkpoint' | 'breather' | 'victory' | 'defeat';

/** What the HUD shows (M5-6a). Plain numbers, read-only. */
export interface WaveStatus {
  readonly phase: WavePhase;
  /** 1-based. */
  readonly wave: number;
  readonly waves: number;
  /** Waves go on past `waves` (endless waves): show no total. */
  readonly endless: boolean;
  /** Alive plus not yet spawned, this wave. */
  readonly enemiesLeft: number;
  /** Time left in a timed phase (banner, cleared, breather), else 0. */
  readonly secondsLeft: number;
}

export interface WaveSurvivalOptions {
  /** Whose input drives the player's tank. */
  readonly playerId: PlayerId;
  /** 1-based wave to start at (`?wave=N`, for testing); default 1. */
  readonly startWave?: number;
  /**
   * Co-op (ADR-0010): the other players, each in a tank of their own beside
   * the first. One destroyed comes back at the next breather; the run is
   * lost only when every player's tank is gone at once.
   */
  readonly partners?: readonly PlayerId[];
  /** Co-op: this many times the enemies in each wave (1.5 for two players); default 1. */
  readonly crowd?: number;
  /**
   * Computer allies: units on your side, run by the enemies' AI, placed
   * behind you. A random mix within the tier's power at the start, topped up
   * the same way at each checkpoint (`drawAllies`); survivors are repaired.
   */
  readonly allies?: AllyDef;
}

/**
 * The slice's game mode (GDD §2): survive five waves of insurgents. Each wave
 * is a list of timed spawn groups (M5 plan D2); the wave is cleared when every
 * enemy it spawned has been destroyed, by anyone. Which of a wave's lineups
 * comes is picked per run (M7-2b). The player losing all armor
 * ends the run at once, in any phase.
 *
 * Time is counted in ticks and gates are picked with the simulation's `Rng`,
 * so the same seed and inputs give the same run.
 */
export class WaveSurvivalMode implements GameMode, AlliedRun {
  private phase: WavePhase = 'banner';
  /** The players who have played their boost this match (one each). */
  private readonly boosted = new Set<PlayerId>();
  private waveIndex: number;
  /** Ticks since the current phase began (wave phases count from the wave's start). */
  private phaseTicks = 0;
  /** Enemies spawned this wave; dead ones are dropped as they leave the world. */
  private readonly enemies = new Set<EntityId>();
  private readonly spawner: GateSpawner;
  private readonly team: Team;
  private readonly crowd: number;
  /** The wave being fought when it is a generated one (endless waves). */
  private generated: WaveDef | undefined;
  /** Mixes of enemies generated waves have had, so the next one differs. */
  private readonly seenMixes = new Set<string>();
  private ended: RunOutcome | undefined;
  /** The playtest panel's hold: the run's clock stopped (`hold`). */
  private held = false;
  private readonly ticks: {
    readonly banner: number;
    readonly cleared: number;
    readonly breather: number;
  };

  constructor(
    private readonly def: WaveSurvivalDef,
    options: WaveSurvivalOptions,
  ) {
    if (def.waves.some((wave) => wave.lineups.length === 0)) {
      throw new RangeError('Every wave needs at least one lineup');
    }
    if (def.waves.length === 0) {
      throw new RangeError('A wave-survival run needs at least one wave');
    }
    const start = options.startWave ?? 1;
    if (!Number.isInteger(start) || start < 1 || start > def.waves.length) {
      throw new RangeError(`startWave must be 1–${def.waves.length}, got ${start}`);
    }
    this.waveIndex = start - 1;
    this.team = new Team(
      def.player,
      [options.playerId, ...(options.partners ?? [])],
      options.allies,
    );
    this.crowd = options.crowd ?? 1;
    this.spawner = new GateSpawner(def);
    this.ticks = {
      banner: secondsToTicks(def.timing.banner),
      cleared: secondsToTicks(def.timing.cleared),
      breather: secondsToTicks(def.timing.breather),
    };
  }

  get outcome(): RunOutcome | undefined {
    return this.ended;
  }

  /** The first player's tank id (undefined before `start`, or while they wait to come back). */
  get playerId(): EntityId | undefined {
    return this.team.firstVehicle;
  }

  get status(): WaveStatus {
    return {
      phase: this.phase,
      wave: this.waveIndex + 1,
      waves: this.def.waves.length,
      endless: this.def.endless !== undefined,
      enemiesLeft: this.enemiesLeft(),
      secondsLeft: this.secondsLeft(),
    };
  }

  /** The allied units out now, each with its members (some may be gone since): for the HUD. */
  get allyGroups(): readonly AllyGroup[] {
    return this.team.allyGroups;
  }

  /** Whether `id` is one of the computer allies (for their stats). */
  isAlly(id: EntityId): boolean {
    return this.team.isAlly(id);
  }

  /** A refit of a player's tank (the playground's picker): kept for the tank they come back in (`Team`). */
  fitting(vehicle: EntityId, hardpoint: string, weapon: WeaponDef): WeaponDef {
    return this.team.fitting(vehicle, hardpoint, weapon);
  }

  /** A player's own vehicle, brought on the first tick (co-op, `Team.drive`). */
  drive(context: ModeContext, player: PlayerId, vehicle: VehicleDef): void {
    this.team.drive(context, player, vehicle);
  }

  /** True while the playtest panel holds the run (`hold`). */
  get holding(): boolean {
    return this.held;
  }

  /**
   * Stops the run's clock (the playtest panel): no spawn comes due, no
   * countdown runs, until released. Enemies already out fight on, and losing
   * your tank still ends the run.
   */
  hold(on: boolean): void {
    this.held = on;
  }

  /** This wave's enemies still in the world (the playtest panel destroys them before `skip`). */
  get waveEnemies(): readonly EntityId[] {
    return [...this.enemies];
  }

  /**
   * The playtest panel's skip: the wave in progress is cleared now (nothing
   * more comes; `WaveCleared`, then the breather with its repair), or the
   * "cleared" beat or breather ends now. Its enemies are the caller's to
   * destroy first.
   */
  skip(context: ModeContext): void {
    if (this.ended !== undefined) {
      return;
    }
    switch (this.phase) {
      case 'banner':
      case 'fighting':
        this.spawner.cancel();
        this.enemies.clear();
        this.phase = 'fighting';
        this.clearIfDone(context);
        break;
      case 'cleared':
      case 'checkpoint':
        this.startBreather(context);
        break;
      case 'breather':
        this.waveIndex++;
        this.beginWave(context);
        break;
      case 'victory':
      case 'defeat':
        break;
    }
  }

  /**
   * The players' choice at a checkpoint: keep going (the breather, then the
   * next wave) or end the run here, a victory. Anything else ignores it.
   */
  choose(context: ModeContext, keepGoing: boolean): void {
    if (this.phase !== 'checkpoint' || this.ended !== undefined) {
      return;
    }
    if (keepGoing) {
      this.startBreather(context);
    } else {
      this.end(context, 'victory');
    }
  }

  /**
   * `player`'s boost for this match (boosts plan, a first-tick action): an
   * ally or a buff is played as a card; the head start, while wave 1 is still
   * on its banner, moves the run on to its wave with that wave's allies (the
   * waves skipped are never cleared, so they earn no stars). One per player;
   * the star booster is the app's.
   */
  boost(context: ModeContext, player: PlayerId, id: string): void {
    const boost = boostById(id);
    if (boost === undefined || this.boosted.has(player) || this.ended !== undefined) {
      return;
    }
    this.boosted.add(player);
    const start = context.arena.def.playerStart;
    const { effect } = boost;
    if (effect.kind === 'card') {
      this.team.playCard(context, player, effect.card, start);
    } else if (effect.kind === 'headStart') {
      this.headStart(context, effect.wave);
    }
  }

  private headStart(context: ModeContext, wave: number): void {
    const reachable = wave <= this.def.waves.length || this.def.endless !== undefined;
    const fresh = this.waveIndex === 0 && this.phase === 'banner' && this.enemies.size === 0;
    if (!reachable || !fresh || wave <= 1) {
      return;
    }
    this.waveIndex = wave - 1;
    this.team.reinforce(context, allyTier(wave), context.arena.def.playerStart);
    this.beginWave(context);
  }

  start(context: ModeContext): void {
    const start = context.arena.def.playerStart;
    this.team.seatAll(context, start);
    this.team.reinforce(context, allyTier(this.waveIndex + 1), start);
    this.beginWave(context);
  }

  update(context: ModeContext): void {
    if (this.ended !== undefined) {
      return;
    }
    const standing = this.team.standing(context);
    if (standing.length === 0) {
      this.end(context, 'defeat');
      return;
    }
    if (this.held) {
      this.dropTheDead(context);
      return;
    }
    this.phaseTicks++;
    switch (this.phase) {
      case 'banner':
      case 'fighting':
        this.updateWave(
          context,
          standing.map((vehicle) => vehicle.transform.position),
        );
        break;
      case 'cleared':
        if (this.phaseTicks >= this.ticks.cleared) {
          this.startBreather(context);
        }
        break;
      case 'checkpoint':
        break; // waits for the players (`choose`)
      case 'breather':
        if (this.phaseTicks >= this.ticks.breather) {
          this.waveIndex++;
          this.beginWave(context);
        }
        break;
      case 'victory':
      case 'defeat':
        break;
    }
  }

  private get wave(): WaveDef {
    const wave = this.def.waves[this.waveIndex] ?? this.generated;
    if (wave === undefined) {
      throw new Error(`No wave ${this.waveIndex + 1}`);
    }
    return wave;
  }

  private beginWave(context: ModeContext): void {
    this.enter('banner');
    this.enemies.clear();
    const lineup = this.lineupFor(context);
    this.spawner.beginWave(lineup, this.ticks.banner);
    context.events.emit('WaveStarted', {
      wave: this.waveIndex + 1,
      waves: this.def.waves.length,
      enemies: lineup.reduce((sum, group) => sum + group.enemies.length, 0),
    });
  }

  /**
   * This wave's fight: one of a listed wave's lineups (crowded in co-op), or,
   * past them, a generated one that scores `growth` times the one before.
   */
  private lineupFor(context: ModeContext): WaveDef['lineups'][number] {
    const listed = this.def.waves[this.waveIndex];
    if (listed !== undefined) {
      this.generated = undefined;
      const lineup = context.rng.pick(listed.lineups);
      return this.crowd === 1 ? lineup : crowded(lineup, this.crowd);
    }
    const endless = this.endlessDef();
    const last = this.def.waves[this.def.waves.length - 1];
    const step = this.waveIndex + 1 - this.def.waves.length;
    const base = last === undefined ? 0 : averageScore(last);
    const target = endlessTarget(base, step, endless.growth) * this.crowd;
    const encounter = endlessEncounter(endless.encounters, step, this.crowd);
    const fight = generateFight(context.rng, encounter, target, this.seenMixes);
    this.seenMixes.add(mixOf(fight.lineup));
    this.generated = { lineups: [fight.lineup], repair: endless.repair };
    return fight.lineup;
  }

  private endlessDef(): EndlessDef {
    if (this.def.endless === undefined) {
      throw new Error(`No wave ${this.waveIndex + 1}, and the run isn't endless`);
    }
    return this.def.endless;
  }

  /** Banner and fighting: spawn what is due, drop the dead, check for a clear. */
  private updateWave(context: ModeContext, player: readonly Vec2[]): void {
    if (this.phase === 'banner' && this.phaseTicks >= this.ticks.banner) {
      this.phase = 'fighting';
    }
    for (const id of this.spawner.update(context, this.phaseTicks, player)) {
      this.enemies.add(id);
    }
    this.dropTheDead(context);
    this.clearIfDone(context);
  }

  private dropTheDead(context: ModeContext): void {
    for (const id of [...this.enemies]) {
      if (context.world.get(id) === undefined) {
        this.enemies.delete(id);
      }
    }
  }

  /** Fighting, with nothing left to come and no one left standing: the wave is cleared. */
  private clearIfDone(context: ModeContext): void {
    if (this.phase === 'fighting' && this.spawner.remaining === 0 && this.enemies.size === 0) {
      context.events.emit('WaveCleared', { wave: this.waveIndex + 1 });
      const endless = this.def.endless;
      const wave = this.waveIndex + 1;
      if (endless !== undefined && wave % endless.checkpointEvery === 0) {
        this.reachCheckpoint(context);
      } else if (endless === undefined && this.waveIndex === this.def.waves.length - 1) {
        this.end(context, 'victory');
      } else {
        this.enter('cleared');
      }
    }
  }

  /**
   * "WAVE CLEARED" is over: repair the players by the wave's `repair` and
   * start the countdown (M5 plan D6). In co-op, a player whose tank was
   * destroyed comes back in a new one, at full armor.
   */
  private startBreather(context: ModeContext): void {
    this.enter('breather');
    this.team.seatAll(context, context.arena.def.playerStart);
    for (const vehicle of this.team.standing(context)) {
      const repaired = vehicle.health.repair(this.wave.repair * vehicle.health.max);
      context.events.emit('BreatherStarted', {
        wave: this.waveIndex + 1,
        seconds: this.def.timing.breather,
        repaired,
        healthNow: vehicle.health.current,
        vehicle: vehicle.id,
      });
    }
  }

  /**
   * A checkpoint (endless waves): everyone fallen is back, every tank has
   * full armor and fresh weapons, and the run waits for the players' choice.
   */
  private reachCheckpoint(context: ModeContext): void {
    this.enter('checkpoint');
    const start = context.arena.def.playerStart;
    this.team.repairAllies(context);
    this.team.reinforce(context, allyTier(this.waveIndex + 2), start); // the coming wave's tier
    this.team.seatAll(context, start);
    for (const vehicle of this.team.standing(context)) {
      vehicle.health.repair(vehicle.health.max);
      vehicle.rearm();
      for (const mount of vehicle.mounts) {
        context.events.emit('VehicleRefitted', {
          vehicle: vehicle.id,
          hardpoint: mount.hardpoint.id,
          weapon: mount.weapon.def.name,
        });
      }
    }
    context.events.emit('CheckpointReached', { wave: this.waveIndex + 1 });
  }

  private enter(phase: WavePhase): void {
    this.phase = phase;
    this.phaseTicks = 0;
  }

  private end(context: ModeContext, outcome: RunOutcome): void {
    this.ended = outcome;
    this.enter(outcome);
    this.spawner.cancel();
    context.events.emit('RunEnded', { outcome, wave: this.waveIndex + 1 });
  }

  private enemiesLeft(): number {
    if (this.phase !== 'banner' && this.phase !== 'fighting') {
      return 0;
    }
    return this.spawner.remaining + this.spawner.enemiesAmong(this.enemies);
  }

  private secondsLeft(): number {
    const length =
      this.phase === 'banner'
        ? this.ticks.banner
        : this.phase === 'cleared'
          ? this.ticks.cleared
          : this.phase === 'breather'
            ? this.ticks.breather
            : 0;
    return Math.max(0, length - this.phaseTicks) / TICK_RATE;
  }
}
