import type { GateDef } from '../arena/ArenaDef';
import type { DoorDef, FloorDef, RoomDef } from '../arena/FloorDef';
import { Prop } from '../arena/Prop';
import type { EntityId } from '../core/Entity';
import type { WeaponDef } from '../combat/WeaponDef';
import { secondsToTicks, TICK_RATE } from '../core/time';
import type { Transform } from '../core/Transform';
import { Vec2 } from '../core/Vec2';
import { WEAPONS } from '../defs/weapons';
import { Vehicle } from '../vehicles/Vehicle';
import type { VehicleDef } from '../vehicles/VehicleDef';
import type { PlayerId } from '../vehicles/VehicleCommand';
import type { EncounterDef } from './EncounterDef';
import { endlessEncounter } from './endlessWave';
import { floorDifficulty } from './fightScore';
import type { GameMode, ModeContext, RunOutcome } from './GameMode';
import { GateSpawner } from './GateSpawner';
import { generateFight, mixOf } from './generateFight';
import type { RoomStatus } from './RoomClearMode';
import { Team, type AllyGroup, type AlliedRun } from './Team';
import type { AllyDef, LineupDef, SpawnSlotsDef, WaveTimingDef } from './WaveDef';
import type { CardDef } from './CardDef';
import { cardApplies, cardAt, drawCards, offeredBy } from './boons';
import { boostById } from '../defs/boosts';

/** Everything a campaign is made of, besides its floor (rule 8: content is data). */
export interface CampaignDef {
  readonly player: VehicleDef;
  /** The wave run's beats, plus how long "ROOM CONQUERED" shows. */
  readonly timing: WaveTimingDef & { readonly conquered: number };
  readonly slots: SpawnSlotsDef;
  /** What waves are generated from; its limits grow with each room conquered (`endlessEncounter`). */
  readonly encounters: EncounterDef;
  readonly wavesPerRoom: number;
  /** A room's first wave scores its `difficulty`; each wave after scores this times the one before. */
  readonly waveGrowth: number;
  /** Share of full armor each player gets back in a breather between a room's waves. */
  readonly repair: number;
  /** How far (u) inside a new room the players must be before its doors shut. */
  readonly enterDepth: number;
  /** What a player may be offered after each room held (plan D7); none, no card phase. */
  readonly cards: readonly CardDef[];
  /** How many are offered each time, to pick one. */
  readonly cardsOffered: number;
  /** Rooms held per ally tier: more allies join (and stronger kinds) every this many rooms. */
  readonly roomsPerAllyTier: number;
  /** Share of full armor allies get back each time a room is held. */
  readonly allyRepair: number;
}

export interface CampaignOptions {
  readonly playerId: PlayerId;
  /** Co-op: the other players, each in a tank of their own. */
  readonly partners?: readonly PlayerId[];
  /** Co-op: this many times the enemies in each wave. */
  readonly crowd?: number;
  /** Computer allies: tier 1 at the start, a tier more every `roomsPerAllyTier` rooms held. */
  readonly allies?: AllyDef;
  /**
   * `shut` (default): a room's doors shut while it is fought for, room after
   * room. `open`: the rooms you hold stay open to it, a growing battlefield
   * where allies and enemies roam all of it.
   */
  readonly doors?: CampaignDoors;
}

export type CampaignDoors = 'shut' | 'open';

/** Units placed in a room stand at least this far (u) from its walls. */
const KEEP_FROM_WALLS = 3;

/**
 * The score 1-based `wave` of a room aims at: the room's difficulty for its
 * first, `waveGrowth` times more for each after, `crowd` times it in co-op.
 */
export function waveTarget(
  def: Pick<CampaignDef, 'waveGrowth'>,
  difficulty: number,
  wave: number,
  crowd = 1,
): number {
  return difficulty * def.waveGrowth ** (wave - 1) * crowd;
}

/**
 * `exploring`: no fight on; drive into a room beside one you hold.
 * `banner` → `fighting` → `cleared` → `breather`: a room's waves, as in a wave run.
 * `conquered`: its last wave beaten, for a moment before its doors open.
 */
export type CampaignPhase =
  | 'exploring'
  | 'banner'
  | 'fighting'
  | 'cleared'
  | 'breather'
  | 'conquered'
  | 'cards'
  | 'victory'
  | 'defeat';

/** A card as the HUD shows it. */
export interface CardFace {
  readonly id: string;
  readonly name: string;
  readonly text: string;
}

/** One player's offer after a room is held, and what they picked. */
export interface CardOffer {
  readonly player: PlayerId;
  readonly cards: readonly CardFace[];
  readonly picked: string | undefined;
}

/** What the HUD shows. Plain, read-only. */
export interface CampaignStatus {
  readonly kind: 'campaign';
  readonly phase: CampaignPhase;
  /** The wave in the room being fought, 1-based, of how many. */
  readonly wave: number;
  readonly waves: number;
  /** Rooms conquered, of how many there are to conquer. */
  readonly conquered: number;
  readonly fights: number;
  readonly enemiesLeft: number;
  readonly secondsLeft: number;
  /** One player is in a new room and its doors wait for the others. */
  readonly waiting: boolean;
  /** In the card phase: each player's three cards and their pick. */
  readonly offers: readonly CardOffer[];
}

/**
 * The campaign (plan: docs/plans/campaign.md): a floor of big rooms, each
 * held by five waves. You start in a quiet room; drive into any room beside
 * one you hold and, once every player is in, its doors shut and its waves
 * come from its own gates, each wave harder than the last and every room
 * harder the further it is from the start (`RoomDef.difficulty`). Beat the
 * fifth and the room is yours: everyone is repaired and rearmed, a fallen
 * player is back, allies are repaired and more join (a tier more each room),
 * and its doors open. Win by conquering every room; lose when every player's
 * tank is gone at once.
 *
 * Doors are `Prop`s, as in rooms mode. Each wave is told as a wave
 * (`WaveStarted`, `WaveCleared`, `BreatherStarted`), so stats, sounds and the
 * HUD's repair flash work as they are.
 */
export class CampaignMode implements GameMode, AlliedRun {
  private phase: CampaignPhase = 'exploring';
  /** The players who have played their boost this match (one each). */
  private readonly boosted = new Set<PlayerId>();
  private phaseTicks = 0;
  private room: RoomDef;
  private waveIndex = 0;
  private waiting = false;
  private readonly conquered = new Set<number>();
  /** Shut doors by door id: the prop standing in each. */
  private readonly shut = new Map<number, EntityId>();
  /** Doors to shut that something stood in: tried again each tick of the fight. */
  private readonly toShut = new Set<DoorDef>();
  private readonly enemies = new Set<EntityId>();
  private readonly spawner: GateSpawner;
  private readonly team: Team;
  private readonly crowd: number;
  private readonly doors: CampaignDoors;
  private readonly fights: number;
  /** Mixes of enemies waves have had, so the next one differs if it can. */
  private readonly seenMixes = new Set<string>();
  private ended: RunOutcome | undefined;
  private held = false;
  /** The card phase's offers, by player, with the full cards; empty outside it. */
  private offers: { player: PlayerId; cards: CardDef[]; picked: string | undefined }[] = [];
  /** Each player's unlocked weapons, by name (`unlock`); a player missing here may be offered any. */
  private readonly unlocked = new Map<PlayerId, ReadonlySet<string>>();
  private readonly ticks: {
    readonly banner: number;
    readonly cleared: number;
    readonly breather: number;
    readonly conquered: number;
  };

  constructor(
    private readonly def: CampaignDef,
    readonly floor: FloorDef,
    options: CampaignOptions,
  ) {
    const [start] = floor.rooms;
    if (start === undefined) {
      throw new RangeError('A floor needs at least one room');
    }
    if (def.wavesPerRoom < 1) {
      throw new RangeError(`A room needs at least one wave, got ${def.wavesPerRoom}`);
    }
    this.room = start;
    this.fights = floor.rooms.filter((room) => room.difficulty > 0).length;
    this.team = new Team(
      def.player,
      [options.playerId, ...(options.partners ?? [])],
      options.allies,
    );
    this.crowd = options.crowd ?? 1;
    this.doors = options.doors ?? 'shut';
    this.spawner = new GateSpawner(def);
    this.ticks = {
      banner: secondsToTicks(def.timing.banner),
      cleared: secondsToTicks(def.timing.cleared),
      breather: secondsToTicks(def.timing.breather),
      conquered: secondsToTicks(def.timing.conquered),
    };
  }

  get outcome(): RunOutcome | undefined {
    return this.ended;
  }

  /** The first player's tank id (undefined before `start`, or while they wait to come back). */
  get playerId(): EntityId | undefined {
    return this.team.firstVehicle;
  }

  get allyGroups(): readonly AllyGroup[] {
    return this.team.allyGroups;
  }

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

  get status(): CampaignStatus {
    return {
      kind: 'campaign',
      phase: this.phase,
      wave: this.waveIndex + 1,
      waves: this.def.wavesPerRoom,
      conquered: this.conqueredFights,
      fights: this.fights,
      enemiesLeft: this.fighting
        ? this.spawner.remaining + this.spawner.enemiesAmong(this.enemies)
        : 0,
      secondsLeft: this.secondsLeft(),
      waiting: this.waiting,
      offers: this.offers.map(({ player, cards, picked }) => ({
        player,
        cards: cards.map(({ id, name, text }) => ({ id, name, text })),
        picked,
      })),
    };
  }

  /** Where the run is on the floor, as rooms mode tells it, for the room map. */
  get mapStatus(): RoomStatus {
    const inRoom = ['banner', 'fighting', 'cleared', 'breather'].includes(this.phase);
    return {
      kind: 'rooms',
      phase:
        this.phase === 'victory' || this.phase === 'defeat'
          ? this.phase
          : inRoom
            ? 'fighting'
            : 'exploring',
      cleared: this.conqueredFights,
      fights: this.fights,
      enemiesLeft: this.status.enemiesLeft,
      difficulty: floorDifficulty(this.floor),
      justCleared: false,
      room: this.room.id,
      clearedRooms: [...this.conquered],
      ...(this.doors === 'open' ? { doorsStayOpen: true } : {}),
    };
  }

  /** True while the playtest panel holds the run (`hold`). */
  get holding(): boolean {
    return this.held;
  }

  /** The playtest panel's hold: no spawn comes due and no countdown runs until released. */
  hold(on: boolean): void {
    this.held = on;
  }

  /** This wave's enemies still in the world (the playtest panel destroys them before `skip`). */
  get waveEnemies(): readonly EntityId[] {
    return [...this.enemies];
  }

  /**
   * The playtest panel's skip: the wave in progress is cleared now, or the
   * beat after it ends now. Its enemies are the caller's to destroy first.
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
        this.startBreather(context);
        break;
      case 'breather':
        this.nextWave(context);
        break;
      case 'conquered':
        this.offerCards(context);
        break;
      case 'cards':
        this.openUp(context);
        break;
      case 'exploring':
      case 'victory':
      case 'defeat':
        break;
    }
  }

  /**
   * `player`'s boost for this match (boosts plan, a first-tick action): an
   * ally or a buff is played as a card; the head start, before any room is
   * taken, offers them cards as if one room were held, picked as after a
   * room. One per player; the star booster is the app's.
   */
  boost(context: ModeContext, player: PlayerId, id: string): void {
    const boost = boostById(id);
    if (boost === undefined || this.boosted.has(player) || this.ended !== undefined) {
      return;
    }
    this.boosted.add(player);
    const { effect } = boost;
    if (effect.kind === 'card') {
      this.team.playCard(context, player, effect.card, this.rallyPoint(context), this.keepIn);
    } else if (effect.kind === 'headStart') {
      this.headStart(context, player);
    }
  }

  private headStart(context: ModeContext, player: PlayerId): void {
    const fresh =
      this.conqueredFights === 0 && (this.phase === 'exploring' || this.phase === 'cards');
    if (!fresh) {
      return;
    }
    const cards = drawCards(
      context.rng,
      this.cardsAt(1),
      this.def.cardsOffered,
      (card) => cardApplies(card, this.team.tankOf(player)) && this.owns(player, card),
    );
    if (cards.length === 0) {
      return;
    }
    this.offers = [...this.offers, { player, cards, picked: undefined }];
    if (this.phase !== 'cards') {
      this.enter('cards');
    }
  }

  /** Campaigns have no checkpoints to choose at (endless waves' do). */
  choose(): void {}

  start(context: ModeContext): void {
    const start = context.arena.def.playerStart;
    this.team.seatAll(context, start);
    this.team.reinforce(context, 1, start);
    for (const room of this.floor.rooms) {
      if (room.difficulty === 0) {
        this.conquered.add(room.id);
      }
    }
    for (const door of this.floor.doors) {
      if (!this.leadsOn(door)) {
        this.shutDoor(context, door);
      }
    }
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
      case 'exploring':
        this.explore(context, standing);
        break;
      case 'banner':
      case 'fighting':
        this.shutWaiting(context);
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
      case 'breather':
        if (this.phaseTicks >= this.ticks.breather) {
          this.nextWave(context);
        }
        break;
      case 'conquered':
        if (this.phaseTicks >= this.ticks.conquered) {
          this.offerCards(context);
        }
        break;
      case 'cards':
        break; // waits for every player's pick (`pick`)
      case 'victory':
      case 'defeat':
        break;
    }
  }

  private get fighting(): boolean {
    return this.phase === 'banner' || this.phase === 'fighting';
  }

  private get conqueredFights(): number {
    return this.floor.rooms.filter((room) => room.difficulty > 0 && this.conquered.has(room.id))
      .length;
  }

  /** A door stands open while either side is held: that is how you get into the next room. */
  private leadsOn(door: DoorDef): boolean {
    return door.rooms.some((id) => this.conquered.has(id));
  }

  /**
   * No fight on: notes the room the first player is in, and once a player is
   * well inside a room not yet held starts its waves. Doors shut: only once
   * every other player is in it too (they are waited for), and its doors shut
   * behind them. Doors open: at once, and the rooms you hold stay open to it.
   */
  private explore(context: ModeContext, standing: readonly Vehicle[]): void {
    const [first] = standing;
    const here = first === undefined ? undefined : this.roomAt(first.transform.position, 0);
    if (here !== undefined) {
      this.room = here;
    }
    const entered = standing
      .map((vehicle) => this.roomAt(vehicle.transform.position, this.def.enterDepth))
      .find((room) => room !== undefined && !this.conquered.has(room.id));
    if (entered === undefined) {
      this.waiting = false;
      return;
    }
    if (this.doors === 'open') {
      this.room = entered;
      this.waiting = false;
      this.waveIndex = 0;
      this.beginWave(context);
      return;
    }
    const all = standing.every((vehicle) => this.inside(entered, vehicle.transform.position, 1));
    this.waiting = !all;
    if (all) {
      this.room = entered;
      this.waiting = false;
      this.team.gather(
        context,
        this.entryRally(context, entered),
        (at) => this.inside(entered, at, 0),
        this.keepIn,
      );
      for (const door of this.doorsOf(entered)) {
        this.shutDoor(context, door);
      }
      this.waveIndex = 0;
      this.beginWave(context);
    }
  }

  private roomAt(position: Vec2, margin: number): RoomDef | undefined {
    return this.floor.rooms.find((room) => this.inside(room, position, margin));
  }

  private inside(room: RoomDef, position: Vec2, margin: number): boolean {
    const { x, z } = position.sub(room.center);
    return Math.abs(x) <= room.width / 2 - margin && Math.abs(z) <= room.depth / 2 - margin;
  }

  private beginWave(context: ModeContext): void {
    this.enter('banner');
    this.enemies.clear();
    const lineup = this.lineupFor(context);
    this.spawner.beginWave(lineup, this.ticks.banner, this.roomGates(context));
    context.events.emit('WaveStarted', {
      wave: this.waveIndex + 1,
      waves: this.def.wavesPerRoom,
      enemies: lineup.reduce((sum, group) => sum + group.enemies.length, 0),
    });
  }

  /**
   * The wave's fight: generated to the room's difficulty, `waveGrowth` times
   * harder each wave, more of everything allowed for each room conquered, and
   * `crowd` times it in co-op.
   */
  private lineupFor(context: ModeContext): LineupDef {
    const target = waveTarget(this.def, this.room.difficulty, this.waveIndex + 1, this.crowd);
    const encounter = endlessEncounter(this.def.encounters, this.conqueredFights, this.crowd);
    const fight = generateFight(context.rng, encounter, target, this.seenMixes);
    this.seenMixes.add(mixOf(fight.lineup));
    return fight.lineup;
  }

  private roomGates(context: ModeContext): GateDef[] {
    return context.arena.def.gates.filter((gate) => this.room.gates.includes(gate.name));
  }

  private updateWave(context: ModeContext, players: readonly Vec2[]): void {
    if (this.phase === 'banner' && this.phaseTicks >= this.ticks.banner) {
      this.phase = 'fighting'; // the spawner's clock runs on from the wave's start
    }
    for (const id of this.spawner.update(context, this.phaseTicks, players)) {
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

  private clearIfDone(context: ModeContext): void {
    if (this.phase !== 'fighting' || this.spawner.remaining > 0 || this.enemies.size > 0) {
      return;
    }
    context.events.emit('WaveCleared', { wave: this.waveIndex + 1 });
    if (this.waveIndex + 1 < this.def.wavesPerRoom) {
      this.enter('cleared');
    } else {
      this.conquer(context);
    }
  }

  /** "WAVE CLEARED" is over: players repaired by `repair`, a fallen one back, and the countdown. */
  private startBreather(context: ModeContext): void {
    this.enter('breather');
    this.team.seatAll(context, this.rallyPoint(context), this.keepIn);
    for (const vehicle of this.team.standing(context)) {
      const repaired = vehicle.health.repair(this.def.repair * vehicle.health.max);
      context.events.emit('BreatherStarted', {
        wave: this.waveIndex + 1,
        seconds: this.def.timing.breather,
        repaired,
        healthNow: vehicle.health.current,
        vehicle: vehicle.id,
      });
    }
  }

  private nextWave(context: ModeContext): void {
    this.waveIndex++;
    this.beginWave(context);
  }

  /**
   * The room's last wave is beaten: it is held. Players back, at full armor
   * with fresh weapons; allies repaired and more drawn for the next tier. The
   * last room held wins the campaign.
   */
  private conquer(context: ModeContext): void {
    this.conquered.add(this.room.id);
    if (this.conqueredFights === this.fights) {
      this.end(context, 'victory');
      return;
    }
    this.enter('conquered');
    const start = this.rallyPoint(context);
    this.team.repairAllies(context, this.def.allyRepair);
    const tier = Math.floor(this.conqueredFights / this.def.roomsPerAllyTier) + 1;
    this.team.reinforce(context, tier, start, this.keepIn);
    this.team.seatAll(context, start, this.keepIn);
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
  }

  /**
   * "ROOM TAKEN" is over: each player is offered `cardsOffered` cards that
   * would do something for them, drawn for each alone (they may share some,
   * all or none), with the sim's `Rng` so co-op peers agree. With none to offer, the doors open at once.
   */
  private offerCards(context: ModeContext): void {
    this.offers = this.team.players.map((player) => ({
      player,
      cards: drawCards(
        context.rng,
        this.cardsNow(),
        this.def.cardsOffered,
        (card) => cardApplies(card, this.team.tankOf(player)) && this.owns(player, card),
      ),
      picked: undefined,
    }));
    this.offers = this.offers.filter((offer) => offer.cards.length > 0);
    if (this.offers.length === 0) {
      this.openUp(context);
      return;
    }
    this.enter('cards');
  }

  /**
   * The weapons `player` has unlocked (`unlocks`, ids in `WEAPONS`): their
   * weapon cards offer only those. A player who sent none (the playground,
   * tests) may be offered any.
   */
  unlock(player: PlayerId, weapons: readonly string[]): void {
    const names = weapons.flatMap((id) => {
      const weapon = WEAPONS[id];
      return weapon === undefined ? [] : [weapon.name];
    });
    this.unlocked.set(player, new Set(names));
  }

  /** Whether `player` may be offered `card`: a weapon card only for a weapon they have unlocked. */
  private owns(player: PlayerId, card: CardDef): boolean {
    const names = this.unlocked.get(player);
    return (
      card.effect.kind !== 'weapon' || names === undefined || names.has(card.effect.weapon.name)
    );
  }

  /** The cards that may be offered now, each as strong as the rooms held make it. */
  private cardsNow(): CardDef[] {
    return this.cardsAt(this.conqueredFights);
  }

  /** The cards on offer once `held` rooms are held, at their shares then. */
  private cardsAt(held: number): CardDef[] {
    return this.def.cards.filter((card) => offeredBy(card, held)).map((card) => cardAt(card, held));
  }

  /**
   * `player` picks `card` from their offer (a tick action, so co-op peers
   * both get it): it is played at once, and once every player has picked,
   * the doors open. Anything not on offer is ignored.
   */
  pick(context: ModeContext, player: PlayerId, card: string): void {
    if (this.phase !== 'cards') {
      return;
    }
    const offer = this.offers.find((candidate) => candidate.player === player);
    const chosen = offer?.cards.find((candidate) => candidate.id === card);
    if (offer === undefined || chosen === undefined || offer.picked !== undefined) {
      return;
    }
    offer.picked = chosen.id;
    this.team.playCard(context, player, chosen, this.rallyPoint(context), this.keepIn);
    if (this.offers.every((candidate) => candidate.picked !== undefined)) {
      this.openUp(context);
    }
  }

  /** "ROOM CONQUERED" is over: its doors open, and the rooms beside it can be taken. */
  private openUp(context: ModeContext): void {
    this.enter('exploring');
    this.offers = [];
    this.toShut.clear();
    for (const door of this.doorsOf(this.room)) {
      this.openDoor(context, door);
    }
  }

  /**
   * Where players coming back and allies joining are placed: by the first
   * player still standing (else mid-room), facing away from the room's
   * middle, so "behind" the line is toward the middle, never through a wall.
   */
  private rallyPoint(context: ModeContext): Transform {
    const [first] = this.team.standing(context);
    if (first === undefined) {
      return { position: this.room.center, heading: 0 };
    }
    const at = first.transform.position;
    const out = at.sub(this.room.center);
    return { position: at, heading: out.length() > 0.1 ? out.heading() : first.transform.heading };
  }

  /**
   * Where allies left outside are put down as a room shuts: by the first
   * player, facing into the room, so "behind" the line is back toward the
   * door they came in by (held off the wall by `keepIn`): beside the players,
   * never in their way. `rallyPoint`'s line faces out of the room, which here,
   * a step inside the door, would put them in the players' path (Brendan's
   * playtest, 2026-12-28: he drove into his own allies every room).
   */
  private entryRally(context: ModeContext, room: RoomDef): Transform {
    const [first] = this.team.standing(context);
    if (first === undefined) {
      return { position: room.center, heading: 0 };
    }
    const at = first.transform.position;
    const inward = room.center.sub(at);
    return {
      position: at,
      heading: inward.length() > 0.1 ? inward.heading() : first.transform.heading,
    };
  }

  /** A spot pulled inside the room being fought for, a tank's length from its walls. */
  private readonly keepIn = (wanted: Vec2): Vec2 => {
    const { center, width, depth } = this.room;
    const half = { x: width / 2 - KEEP_FROM_WALLS, z: depth / 2 - KEEP_FROM_WALLS };
    const { x, z } = wanted.sub(center);
    return center.add(
      new Vec2(Math.max(-half.x, Math.min(half.x, x)), Math.max(-half.z, Math.min(half.z, z))),
    );
  };

  private doorsOf(room: RoomDef): DoorDef[] {
    return this.floor.doors.filter((door) => door.rooms.includes(room.id));
  }

  /**
   * Shuts a door, unless something stands in it (an ally in the doorway): it
   * must never close on a tank, so it is tried again each tick of the fight.
   */
  private shutDoor(context: ModeContext, door: DoorDef): void {
    if (this.shut.has(door.id)) {
      return;
    }
    const { center, width, depth } = door.box;
    const blocked = context.world.ofType(Vehicle).some((vehicle) => {
      const reach = Math.hypot(vehicle.def.hull.length, vehicle.def.hull.width) / 2;
      const { x, z } = vehicle.transform.position.sub(center);
      return Math.abs(x) < width / 2 + reach && Math.abs(z) < depth / 2 + reach;
    });
    if (blocked) {
      this.toShut.add(door);
      return;
    }
    this.toShut.delete(door);
    const transform = { position: center, heading: 0 };
    this.shut.set(
      door.id,
      context.world.add(new Prop(transform, 'door', { width, depth }, false)).id,
    );
  }

  private shutWaiting(context: ModeContext): void {
    for (const door of [...this.toShut]) {
      this.shutDoor(context, door);
    }
  }

  private openDoor(context: ModeContext, door: DoorDef): void {
    const prop = this.shut.get(door.id);
    if (prop !== undefined) {
      context.world.remove(prop);
      this.shut.delete(door.id);
    }
  }

  private enter(phase: CampaignPhase): void {
    this.phase = phase;
    this.phaseTicks = 0;
  }

  private end(context: ModeContext, outcome: RunOutcome): void {
    this.ended = outcome;
    this.enter(outcome);
    this.spawner.cancel();
    context.events.emit('RunEnded', { outcome, wave: this.conqueredFights });
  }

  private secondsLeft(): number {
    const length =
      this.phase === 'banner'
        ? this.ticks.banner
        : this.phase === 'cleared'
          ? this.ticks.cleared
          : this.phase === 'breather'
            ? this.ticks.breather
            : this.phase === 'conquered'
              ? this.ticks.conquered
              : 0;
    return Math.max(0, length - this.phaseTicks) / TICK_RATE;
  }
}
