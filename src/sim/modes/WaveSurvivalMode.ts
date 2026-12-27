import type { EntityId } from '../core/Entity';
import { secondsToTicks, TICK_RATE } from '../core/time';
import type { Transform } from '../core/Transform';
import { Vec2 } from '../core/Vec2';
import { Prop } from '../arena/Prop';
import { PlayerController } from '../vehicles/controllers/PlayerController';
import { Vehicle } from '../vehicles/Vehicle';
import type { PlayerId } from '../vehicles/VehicleCommand';
import { createVehicle } from '../vehicles/VehicleFactory';
import { GateSpawner } from './GateSpawner';
import { openGround } from './openGround';
import { roomFor } from './roomFor';
import { placeEnemy } from './placeEnemy';
import type { GameMode, ModeContext, RunOutcome } from './GameMode';
import type { AllyDef, EndlessDef, EnemyDef, WaveDef, WaveSurvivalDef } from './WaveDef';
import { allyPowerLimit, allyTier, drawAllies, unitPower } from './drawAllies';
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

/** Allies start this far (u) behind the players' line, this far apart across it. */
const ALLY_PLACE = { behind: 5, spacing: 6 } as const;

/** An allied unit as others read it: what it is, how many it came with, who it is. */
export interface AllyGroup {
  readonly def: EnemyDef;
  readonly size: number;
  readonly members: readonly EntityId[];
}

/** One allied unit, and its members still in the world. */
interface AllyUnit {
  readonly def: EnemyDef;
  /** How many it came with (a squad's soldiers), for its power left. */
  readonly size: number;
  members: EntityId[];
}

/** How far apart (u) the players' tanks start, side by side. */
const SEAT_SPACING = 4;

/** One player in the run, and the tank they drive now (none while they wait to come back). */
interface Seat {
  readonly playerId: PlayerId;
  vehicle: EntityId | undefined;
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
export class WaveSurvivalMode implements GameMode {
  private phase: WavePhase = 'banner';
  private waveIndex: number;
  /** Ticks since the current phase began (wave phases count from the wave's start). */
  private phaseTicks = 0;
  /** Enemies spawned this wave; dead ones are dropped as they leave the world. */
  private readonly enemies = new Set<EntityId>();
  private readonly spawner: GateSpawner;
  private readonly seats: readonly Seat[];
  private readonly crowd: number;
  private allyUnits: AllyUnit[] = [];
  private readonly allies: AllyDef | undefined;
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
    this.seats = [options.playerId, ...(options.partners ?? [])].map((playerId) => ({
      playerId,
      vehicle: undefined,
    }));
    this.crowd = options.crowd ?? 1;
    this.allies = options.allies;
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
    return this.seats[0]?.vehicle;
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

  /** Whether `id` is one of the computer allies (for their stats). */
  /** The allied units out now, each with its members (some may be gone since): for the HUD. */
  get allyGroups(): readonly AllyGroup[] {
    return this.allyUnits.map(({ def, size, members }) => ({ def, size, members: [...members] }));
  }

  isAlly(id: EntityId): boolean {
    return this.allyUnits.some((unit) => unit.members.includes(id));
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

  start(context: ModeContext): void {
    this.seats.forEach((seat, index) => this.seat(context, seat, index));
    this.reinforceAllies(context, this.waveIndex + 1);
    this.beginWave(context);
  }

  update(context: ModeContext): void {
    if (this.ended !== undefined) {
      return;
    }
    const standing = this.standing(context);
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

  /** The players' tanks still in the world; a seat whose tank is gone waits for the breather. */
  private standing(context: ModeContext): Vehicle[] {
    const vehicles: Vehicle[] = [];
    for (const seat of this.seats) {
      const vehicle = seat.vehicle === undefined ? undefined : context.world.get(seat.vehicle);
      if (vehicle instanceof Vehicle) {
        vehicles.push(vehicle);
      } else {
        seat.vehicle = undefined;
      }
    }
    return vehicles;
  }

  /**
   * Puts `seat`'s player in a new tank: the first at the arena's start, the
   * others beside it (to the right, `SEAT_SPACING` apart), each moved to the
   * nearest open ground if something stands there.
   */
  private seat(context: ModeContext, seat: Seat, index: number): void {
    const start = context.arena.def.playerStart;
    const forward = Vec2.fromHeading(start.heading);
    const right = Vec2.fromHeading(start.heading + Math.PI / 2);
    const wanted = start.position.add(right.scale(SEAT_SPACING * index));
    const open = openGround(
      context.arena,
      context.world.ofType(Prop),
      context.world.ofType(Vehicle),
    );
    const found = roomFor(this.def.player.hull, wanted, wanted.add(forward.scale(10)), open);
    const transform: Transform = found ?? { position: wanted, heading: start.heading };
    const vehicle = context.world.add(
      createVehicle(this.def.player, {
        transform,
        faction: 'player',
        controller: new PlayerController(seat.playerId),
      }),
    );
    seat.vehicle = vehicle.id;
  }

  /**
   * Puts an allied unit behind the players' line: units side by side across
   * it, middle first, each at the nearest open ground; a squad in ranks.
   */
  private placeAlly(context: ModeContext, unit: AllyUnit, place: number): void {
    const start = context.arena.def.playerStart;
    const forward = Vec2.fromHeading(start.heading);
    const right = Vec2.fromHeading(start.heading + Math.PI / 2);
    const players = this.seats.length;
    const middle = start.position.add(right.scale((SEAT_SPACING * (players - 1)) / 2));
    const across = (place % 2 === 0 ? 1 : -1) * Math.ceil(place / 2);
    const wanted = middle
      .sub(forward.scale(ALLY_PLACE.behind))
      .add(right.scale(across * ALLY_PLACE.spacing + ALLY_PLACE.spacing / 2));
    const open = openGround(
      context.arena,
      context.world.ofType(Prop),
      context.world.ofType(Vehicle),
    );
    const found = roomFor(unit.def.vehicle.hull, wanted, wanted.add(forward.scale(10)), open);
    const transform: Transform = found ?? { position: wanted, heading: start.heading };
    unit.members = placeEnemy(unit.def, transform, open, 'player').map(
      (vehicle) => context.world.add(vehicle).id,
    );
  }

  /**
   * Allies arrive for 1-based `wave`'s tier: a random mix spending what the
   * units still out leave of the tier's power limit (a squad counts by the
   * share of its men still up), at most `mostUnits` in all.
   */
  private reinforceAllies(context: ModeContext, wave: number): void {
    const def = this.allies;
    if (def === undefined) {
      return;
    }
    const tier = allyTier(wave);
    const out = this.allyUnits.reduce(
      (sum, unit) => sum + (unitPower(unit.def) * unit.members.length) / unit.size,
      0,
    );
    const room = def.mostUnits - this.allyUnits.length;
    const arrivals = drawAllies(context.rng, def, tier, allyPowerLimit(def, tier) - out, room);
    arrivals.forEach((unit, index) => {
      const placed: AllyUnit = { def: unit, size: 1 + (unit.followers?.length ?? 0), members: [] };
      this.placeAlly(context, placed, index);
      this.allyUnits.push(placed);
    });
  }

  /** At a checkpoint: the allies still out are repaired; units with no one left are gone. */
  private repairAllies(context: ModeContext): void {
    for (const unit of this.allyUnits) {
      unit.members = unit.members.filter((id) => context.world.get(id) !== undefined);
      for (const id of unit.members) {
        const member = context.world.get(id);
        if (member instanceof Vehicle) {
          member.health.repair(member.health.max);
        }
      }
    }
    this.allyUnits = this.allyUnits.filter((unit) => unit.members.length > 0);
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
    this.standing(context);
    this.seats.forEach((seat, index) => {
      if (seat.vehicle === undefined) {
        this.seat(context, seat, index);
      }
    });
    for (const vehicle of this.standing(context)) {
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
    this.repairAllies(context);
    this.reinforceAllies(context, this.waveIndex + 2); // the coming wave's tier
    this.standing(context);
    this.seats.forEach((seat, index) => {
      if (seat.vehicle === undefined) {
        this.seat(context, seat, index);
      }
    });
    for (const vehicle of this.standing(context)) {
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
