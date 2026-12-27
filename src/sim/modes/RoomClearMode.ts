import type { GateDef } from '../arena/ArenaDef';
import type { DoorDef, FloorDef, RoomDef } from '../arena/FloorDef';
import { Prop } from '../arena/Prop';
import type { EntityId } from '../core/Entity';
import { secondsToTicks } from '../core/time';
import type { Vec2 } from '../core/Vec2';
import { PlayerController } from '../vehicles/controllers/PlayerController';
import { Vehicle } from '../vehicles/Vehicle';
import type { VehicleDef } from '../vehicles/VehicleDef';
import type { PlayerId } from '../vehicles/VehicleCommand';
import { createVehicle } from '../vehicles/VehicleFactory';
import type { EncounterDef } from './EncounterDef';
import { allAtOnce, fightScore, floorDifficulty } from './fightScore';
import { generateFight, mixOf, type Fight } from './generateFight';
import { GateSpawner } from './GateSpawner';
import { roomPlaces } from './roomPlaces';
import type { GameMode, ModeContext, RunOutcome } from './GameMode';
import type { LineupDef, SpawnSlotsDef, WaveTimingDef } from './WaveDef';

/** Everything a room-clearing run is made of, besides its floor (rule 8: content is data). */
export interface RoomClearDef {
  readonly player: VehicleDef;
  /** `banner`: from the doors shutting to the first enemies. `cleared`: how long "ROOM CLEARED" shows. */
  readonly timing: WaveTimingDef;
  readonly slots: SpawnSlotsDef;
  /** What rooms' fights are generated from, each to its room's difficulty. */
  readonly encounters: EncounterDef;
  /** Fraction of max armor repaired when a room is cleared. */
  readonly repair: number;
  /** How far (u) inside a room the player must be before its doors shut behind it. */
  readonly enterDepth: number;
  /**
   * How a room's enemies arrive (room arrivals plan): `inRoom`, all of them
   * standing in it the moment its doors shut, as in Robokill; `gates`, from its
   * gates over time, by their groups' `at`.
   */
  readonly arrival: 'inRoom' | 'gates';
}

/** `exploring`: no fight on, doors open. `locked`: the doors just shut. `fighting`: enemies are coming. */
export type RoomPhase = 'exploring' | 'locked' | 'fighting' | 'victory' | 'defeat';

/** What the HUD and the map show. Plain, read-only. */
export interface RoomStatus {
  readonly kind: 'rooms';
  readonly phase: RoomPhase;
  /** Fights won, of how many. */
  readonly cleared: number;
  readonly fights: number;
  readonly enemiesLeft: number;
  /** How hard the whole floor is (`floorDifficulty`), for the summary. */
  readonly difficulty: number;
  /** For a moment after a room is won. */
  readonly justCleared: boolean;
  /** The room the player is in, by id. */
  readonly room: number;
  readonly clearedRooms: readonly number[];
  /** The doors of the room being fought for stay open (the campaign's open doors). */
  readonly doorsStayOpen?: true;
}

/**
 * Room clearing, after Robokill (vision.md): a floor of connected rooms. Going
 * into an uncleared room shuts its doors and brings in its enemies; beating
 * them all opens every door on it, repairs some armor, and lets you into the
 * rooms beyond. Win by clearing every room, in any order; lose when your tank
 * is destroyed.
 *
 * Doors are `Prop`s: shut, one stands in the doorway; open, it is gone. So
 * shots, sight and enemy routes need nothing new. A room's fight is told as a
 * wave (`WaveStarted`, `WaveCleared`), so stats and the HUD work as they are.
 */
export class RoomClearMode implements GameMode {
  private phase: RoomPhase = 'exploring';
  private phaseTicks = 0;
  private room: RoomDef;
  private readonly cleared = new Set<number>();
  /** Shut doors by door id: the prop standing in each. */
  private readonly shut = new Map<number, EntityId>();
  private readonly enemies = new Set<EntityId>();
  private readonly spawner: GateSpawner;
  private playerVehicle: EntityId | undefined;
  private ended: RunOutcome | undefined;
  private readonly fights: number;
  private readonly planned = new Map<number, Fight>();

  constructor(
    private readonly def: RoomClearDef,
    readonly floor: FloorDef,
    private readonly options: {
      readonly playerId: PlayerId;
      /** Every room brings this instead of a generated fight (measuring one, in tests). */
      readonly fight?: LineupDef;
    },
  ) {
    const [start] = floor.rooms;
    if (start === undefined) {
      throw new RangeError('A floor needs at least one room');
    }
    this.room = start;
    this.fights = floor.rooms.filter((room) => room.difficulty > 0).length;
    this.spawner = new GateSpawner(def);
  }

  get outcome(): RunOutcome | undefined {
    return this.ended;
  }

  get status(): RoomStatus {
    const clearedTicks = secondsToTicks(this.def.timing.cleared);
    return {
      kind: 'rooms',
      phase: this.phase,
      cleared: this.clearedFights,
      fights: this.fights,
      enemiesLeft: this.spawner.remaining + this.spawner.enemiesAmong(this.enemies),
      difficulty: floorDifficulty(this.floor),
      justCleared:
        this.phase === 'exploring' && this.clearedFights > 0 && this.phaseTicks < clearedTicks,
      room: this.room.id,
      clearedRooms: [...this.cleared],
    };
  }

  /** Each room's fight, by room id, once the run has started. */
  get plannedFights(): ReadonlyMap<number, Fight> {
    return this.planned;
  }

  start(context: ModeContext): void {
    this.planFights(context);
    const player = context.world.add(
      createVehicle(this.def.player, {
        transform: context.arena.def.playerStart,
        faction: 'player',
        controller: new PlayerController(this.options.playerId),
      }),
    );
    this.playerVehicle = player.id;
    for (const room of this.floor.rooms) {
      if (room.difficulty === 0) {
        this.cleared.add(room.id);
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
    const player = this.player(context);
    if (player === undefined) {
      this.end(context, 'defeat');
      return;
    }
    this.phaseTicks++;
    if (this.phase === 'exploring') {
      this.explore(context, player);
    } else {
      this.fight(context, player);
    }
  }

  /** Every room's fight is settled up front, so no two on a floor bring the same mix of enemies if it can be helped. */
  private planFights(context: ModeContext): void {
    const seen = new Set<string>();
    for (const room of this.floor.rooms) {
      if (room.difficulty > 0) {
        const { fight: fixed } = this.options;
        const fight =
          fixed === undefined
            ? generateFight(context.rng, this.def.encounters, room.difficulty, seen, (lineup) =>
                this.scoreOf(lineup),
              )
            : { lineup: fixed, score: this.scoreOf(fixed) };
        seen.add(mixOf(fight.lineup));
        this.planned.set(room.id, fight);
      }
    }
  }

  /** A fight's score as it will arrive: all at once when its enemies stand in the room. */
  private scoreOf(lineup: LineupDef): number {
    return fightScore(this.def.arrival === 'inRoom' ? allAtOnce(lineup) : lineup);
  }

  private get clearedFights(): number {
    return this.floor.rooms.filter((room) => room.difficulty > 0 && this.cleared.has(room.id))
      .length;
  }

  private player(context: ModeContext): Vehicle | undefined {
    const found =
      this.playerVehicle === undefined ? undefined : context.world.get(this.playerVehicle);
    return found instanceof Vehicle ? found : undefined;
  }

  /** A door stands open while either side is cleared: that is how you get into the next room. */
  private leadsOn(door: DoorDef): boolean {
    return door.rooms.some((id) => this.cleared.has(id));
  }

  /** No fight on: notes which room the player is in, and starts an uncleared one's fight once well inside. */
  private explore(context: ModeContext, player: Vehicle): void {
    const { position } = player.transform;
    const inside = this.floor.rooms.find((room) => {
      const margin = this.cleared.has(room.id) ? 0 : this.def.enterDepth;
      const { x, z } = position.sub(room.center);
      return Math.abs(x) <= room.width / 2 - margin && Math.abs(z) <= room.depth / 2 - margin;
    });
    if (inside === undefined) {
      return;
    }
    this.room = inside;
    if (!this.cleared.has(inside.id)) {
      this.lock(context, player);
    }
  }

  private lock(context: ModeContext, player: Vehicle): void {
    this.enter('locked');
    for (const door of this.doorsOf(this.room)) {
      this.shutDoor(context, door);
    }
    const fight = this.planned.get(this.room.id);
    if (fight === undefined) {
      throw new Error(`No fight planned for room ${this.room.id}`);
    }
    this.enemies.clear();
    const lineup =
      this.def.arrival === 'inRoom' ? this.putDownAll(context, player, fight.lineup) : fight.lineup;
    this.spawner.beginWave(
      lineup,
      secondsToTicks(this.def.timing.banner),
      this.gatesAhead(context, player.transform.position),
    );
    context.events.emit('WaveStarted', {
      wave: this.clearedFights + 1,
      waves: this.fights,
      enemies: this.spawner.remaining + this.spawner.enemiesAmong(this.enemies),
    });
  }

  /**
   * Puts the whole fight down in the room at once (room arrivals plan D1–D2),
   * away from the player and facing them. Returns what found no room, to come
   * in from a gate instead, so a crowded room loses no one (D3).
   */
  private putDownAll(context: ModeContext, player: Vehicle, lineup: LineupDef): LineupDef {
    const enemies = lineup.flatMap((group) => group.enemies);
    const standing = {
      arena: context.arena,
      props: context.world.ofType(Prop),
      vehicles: context.world.ofType(Vehicle),
    };
    const at = player.transform.position;
    const places = roomPlaces(context.rng, this.room, enemies, at, standing, this.def.slots);
    const left = enemies.filter((enemy, i) => {
      const place = places[i];
      if (place === undefined) {
        return true;
      }
      for (const id of this.spawner.putDown(context, enemy, place)) {
        this.enemies.add(id);
      }
      return false;
    });
    return left.length === 0 ? [] : [{ at: 0, from: 'spread', enemies: left }];
  }

  /**
   * The room's gates, but for any on the wall the player came in through
   * (P66): that side stays safe all fight, so there is somewhere to fall back
   * to and cover has a far side.
   */
  private gatesAhead(context: ModeContext, player: Vec2): GateDef[] {
    const { center, width, depth } = this.room;
    const { x, z } = player.sub(center);
    const bySide = width / 2 - Math.abs(x) < depth / 2 - Math.abs(z);
    const behind = (gate: GateDef): boolean => {
      const at = gate.position.sub(center);
      return bySide
        ? Math.abs(at.x - Math.sign(x) * (width / 2)) < 1
        : Math.abs(at.z - Math.sign(z) * (depth / 2)) < 1;
    };
    const gates = context.arena.def.gates.filter((gate) => this.room.gates.includes(gate.name));
    const ahead = gates.filter((gate) => !behind(gate));
    return ahead.length > 0 ? ahead : gates;
  }

  private fight(context: ModeContext, player: Vehicle): void {
    if (this.phase === 'locked' && this.phaseTicks >= secondsToTicks(this.def.timing.banner)) {
      this.phase = 'fighting'; // the spawner's clock runs on from the doors shutting
    }
    for (const id of this.spawner.update(context, this.phaseTicks, player.transform.position)) {
      this.enemies.add(id);
    }
    for (const id of [...this.enemies]) {
      if (context.world.get(id) === undefined) {
        this.enemies.delete(id);
      }
    }
    if (this.phase === 'fighting' && this.spawner.remaining === 0 && this.enemies.size === 0) {
      this.clearRoom(context, player);
    }
  }

  private clearRoom(context: ModeContext, player: Vehicle): void {
    this.cleared.add(this.room.id);
    context.events.emit('WaveCleared', { wave: this.clearedFights });
    if (this.clearedFights === this.fights) {
      this.end(context, 'victory');
      return;
    }
    this.enter('exploring');
    for (const door of this.doorsOf(this.room)) {
      this.openDoor(context, door);
    }
    context.events.emit('BreatherStarted', {
      wave: this.clearedFights,
      seconds: 0,
      repaired: player.health.repair(this.def.repair * player.health.max),
      healthNow: player.health.current,
    });
  }

  private doorsOf(room: RoomDef): DoorDef[] {
    return this.floor.doors.filter((door) => door.rooms.includes(room.id));
  }

  /** Shuts a door, unless something stands in it (your own sentry): it must never close on a tank. */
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
    if (!blocked) {
      const transform = { position: center, heading: 0 };
      this.shut.set(
        door.id,
        context.world.add(new Prop(transform, 'door', { width, depth }, false)).id,
      );
    }
  }

  private openDoor(context: ModeContext, door: DoorDef): void {
    const prop = this.shut.get(door.id);
    if (prop !== undefined) {
      context.world.remove(prop);
      this.shut.delete(door.id);
    }
  }

  private enter(phase: RoomPhase): void {
    this.phase = phase;
    this.phaseTicks = 0;
  }

  private end(context: ModeContext, outcome: RunOutcome): void {
    this.ended = outcome;
    this.enter(outcome);
    this.spawner.cancel();
    context.events.emit('RunEnded', { outcome, wave: this.clearedFights });
  }
}
