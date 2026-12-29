import type { EntityId } from '../core/Entity';
import type { Transform } from '../core/Transform';
import { Vec2 } from '../core/Vec2';
import { Prop } from '../arena/Prop';
import { PlayerController } from '../vehicles/controllers/PlayerController';
import { Vehicle } from '../vehicles/Vehicle';
import type { HullDef, VehicleDef } from '../vehicles/VehicleDef';
import type { PlayerId } from '../vehicles/VehicleCommand';
import { createVehicle } from '../vehicles/VehicleFactory';
import { allyPowerLimit, drawAllies, unitPower } from './drawAllies';
import type { ModeContext } from './GameMode';
import { openGround } from './openGround';
import { placeEnemy } from './placeEnemy';
import { roomFor } from './roomFor';
import type { AllyDef, EnemyDef } from './WaveDef';
import type { CardDef } from './CardDef';
import { boonedTank, boonedWeapon, NO_BOONS, withCard, type Boons } from './boons';
import type { WeaponDef } from '../combat/WeaponDef';

/** An allied unit as others read it: what it is, how many it came with, who it is. */
export interface AllyGroup {
  readonly def: EnemyDef;
  readonly size: number;
  readonly members: readonly EntityId[];
}

/** What the session reads of a mode with allies (wave runs, the campaign). */
export interface AlliedRun {
  readonly allyGroups: readonly AllyGroup[];
  isAlly(id: EntityId): boolean;
}

/** One allied unit, and its members still in the world. */
interface AllyUnit {
  readonly def: EnemyDef;
  /** How many it came with (a squad's soldiers), for its power left. */
  readonly size: number;
  /** Its members as placed, leader first (in the order `placeEnemy` makes them), gone or not. */
  slots: EntityId[];
  members: EntityId[];
}

/** One player in the run, and the tank they drive now (none while they wait to come back). */
interface Seat {
  readonly playerId: PlayerId;
  /** What they drive, as it comes. */
  def: VehicleDef;
  vehicle: EntityId | undefined;
  /** What their cards have done to their tank (the campaign); none elsewhere. */
  boons: Boons;
  /**
   * The weapons they carry, by hardpoint, before their boons: the vehicle's
   * own, then what they picked (the playground's picker) or won (cards).
   * Kept here, so a tank they come back in carries them too.
   */
  weapons: Readonly<Record<string, WeaponDef>>;
}

/** How far apart (u) the players' tanks stand, side by side. */
const SEAT_SPACING = 4;
/** Allies arrive this far (u) behind the players' line, this far apart across it. */
const ALLY_PLACE = { behind: 5, spacing: 6 } as const;

/** Where a mode wants a unit put: the spot it asks for, moved somewhere allowed (inside a room). */
export type KeepIn = (wanted: Vec2) => Vec2;
/** How far (u) from the players' start a unit is put when there is no room where it belongs. */
const NEAR_START = 25;
const ANYWHERE: KeepIn = (wanted) => wanted;

/**
 * The players' side of a run: a tank for each player (co-op, ADR-0010) and
 * the computer allies, placed in a line about a spot the mode gives. Shared by
 * the modes that have them, so wave runs and the campaign seat players and
 * draw allies the same way, with the same `Rng` draws.
 */
export class Team implements AlliedRun {
  private readonly seats: readonly Seat[];
  private allyUnits: AllyUnit[] = [];
  /** × every ally's armor (the campaign's field armor cards). */
  private allyArmor = 1;

  constructor(
    private readonly player: VehicleDef,
    players: readonly PlayerId[],
    private readonly allies: AllyDef | undefined,
  ) {
    this.seats = players.map((playerId) => ({
      playerId,
      def: player,
      vehicle: undefined,
      boons: NO_BOONS,
      weapons: player.loadout,
    }));
  }

  /** Every player in the run, first first. */
  get players(): readonly PlayerId[] {
    return this.seats.map((seat) => seat.playerId);
  }

  /** The tank `player` drives, as their cards have made it. */
  tankOf(player: PlayerId): VehicleDef {
    const seat = this.seats.find((candidate) => candidate.playerId === player);
    return seat === undefined ? this.player : this.tankFor(seat);
  }

  /**
   * A weapon fitted to a player's tank (the playground's picker, a tick
   * action): kept as what they carry, and given their boons. Returns what to
   * fit; a vehicle that is no player's gets `weapon` as it is.
   */
  fitting(vehicle: EntityId, hardpoint: string, weapon: WeaponDef): WeaponDef {
    const seat = this.seats.find((candidate) => candidate.vehicle === vehicle);
    if (seat === undefined) {
      return weapon;
    }
    seat.weapons = { ...seat.weapons, [hardpoint]: weapon };
    return boonedWeapon(weapon, seat.boons);
  }

  /**
   * `player` drives `vehicle` from now on: it takes the place of the tank they
   * stand in (co-op, on a run's first tick), and they come back in it.
   */
  drive(context: ModeContext, player: PlayerId, vehicle: VehicleDef): void {
    const seat = this.seats.find((candidate) => candidate.playerId === player);
    if (seat === undefined) {
      return;
    }
    seat.def = this.player.invincible === true ? { ...vehicle, invincible: true } : vehicle;
    seat.weapons = seat.def.loadout;
    const now = seat.vehicle === undefined ? undefined : context.world.get(seat.vehicle);
    if (now === undefined) {
      return; // waiting to come back
    }
    context.world.remove(now.id);
    context.world.applyRemovals(); // now, not at the end of the tick: the new one stands in its place
    seat.vehicle = undefined;
    this.seat(context, seat, 0, now.transform, ANYWHERE);
  }

  /**
   * `player` plays `card` (the campaign): on their tank, it changes it now and
   * every tank they come back in; on allies, every ally now and later, or a
   * unit joins behind the players' line at `start`.
   */
  playCard(
    context: ModeContext,
    player: PlayerId,
    card: CardDef,
    start: Transform,
    keepIn: KeepIn = ANYWHERE,
  ): void {
    const { effect } = card;
    if (effect.kind === 'squad') {
      const unit: AllyUnit = {
        def: effect.unit,
        size: 1 + (effect.unit.followers?.length ?? 0),
        slots: [],
        members: [],
      };
      this.placeAlly(context, unit, this.allyUnits.length, start, keepIn);
      this.allyUnits.push(unit);
      return;
    }
    if (effect.kind === 'allyArmor') {
      this.allyArmor *= 1 + effect.share;
      for (const member of this.allyVehicles(context)) {
        member.health.grow(member.health.max * effect.share);
      }
      return;
    }
    const seat = this.seats.find((candidate) => candidate.playerId === player);
    if (seat === undefined) {
      return;
    }
    const before = this.tankFor(seat);
    if (effect.kind === 'weapon') {
      seat.weapons = { ...seat.weapons, [effect.hardpoint]: effect.weapon };
    } else {
      seat.boons = withCard(seat.boons, effect);
    }
    const after = this.tankFor(seat);
    const tank = seat.vehicle === undefined ? undefined : context.world.get(seat.vehicle);
    if (!(tank instanceof Vehicle)) {
      return; // waiting to come back: the tank they come back in has it
    }
    tank.health.grow(after.health - before.health);
    for (const hardpoint of refittedBy(effect, after)) {
      const weapon = after.loadout[hardpoint];
      if (weapon !== undefined) {
        tank.refit(hardpoint, weapon);
        context.events.emit('VehicleRefitted', {
          vehicle: tank.id,
          hardpoint,
          weapon: weapon.name,
        });
      }
    }
  }

  /** The tank a seat's player drives: their vehicle, with the weapons they carry and their boons. */
  private tankFor(seat: Seat): VehicleDef {
    const armed =
      seat.weapons === seat.def.loadout ? seat.def : { ...seat.def, loadout: seat.weapons };
    return boonedTank(armed, seat.boons);
  }

  /** The first player's tank id (undefined before it is placed, or while they wait to come back). */
  get firstVehicle(): EntityId | undefined {
    return this.seats[0]?.vehicle;
  }

  get allyGroups(): readonly AllyGroup[] {
    return this.allyUnits.map(({ def, size, members }) => ({ def, size, members: [...members] }));
  }

  isAlly(id: EntityId): boolean {
    return this.allyUnits.some((unit) => unit.members.includes(id));
  }

  /** The allies' members still in the world. */
  allyVehicles(context: ModeContext): Vehicle[] {
    return this.allyUnits.flatMap((unit) =>
      unit.members.flatMap((id) => {
        const member = context.world.get(id);
        return member instanceof Vehicle ? [member] : [];
      }),
    );
  }

  /** The players' tanks still in the world; a seat whose tank is gone waits to be seated again. */
  standing(context: ModeContext): Vehicle[] {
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
   * Puts every player without a tank in a new one: the first at `start`, the
   * others beside it (to the right, `SEAT_SPACING` apart), each moved to the
   * nearest open ground if something stands there.
   */
  seatAll(context: ModeContext, start: Transform, keepIn: KeepIn = ANYWHERE): void {
    this.standing(context);
    this.seats.forEach((seat, index) => {
      if (seat.vehicle === undefined) {
        this.seat(context, seat, index, start, keepIn);
      }
    });
  }

  /**
   * Allies arrive for `tier`: a random mix spending what the units still out
   * leave of the tier's power limit (a squad counts by the share of its men
   * still up), at most `mostUnits` in all, behind the players' line at `start`.
   */
  reinforce(context: ModeContext, tier: number, start: Transform, keepIn: KeepIn = ANYWHERE): void {
    const def = this.allies;
    if (def === undefined) {
      return;
    }
    const out = this.allyUnits.reduce(
      (sum, unit) => sum + (unitPower(unit.def) * unit.members.length) / unit.size,
      0,
    );
    const room = def.mostUnits - this.allyUnits.length;
    const arrivals = drawAllies(context.rng, def, tier, allyPowerLimit(def, tier) - out, room);
    arrivals.forEach((unit, index) => {
      const size = 1 + (unit.followers?.length ?? 0);
      const placed: AllyUnit = { def: unit, size, slots: [], members: [] };
      this.placeAlly(context, placed, index, start, keepIn);
      this.allyUnits.push(placed);
    });
  }

  /** The allies still out get `share` of their full armor back; units with no one left are gone. */
  repairAllies(context: ModeContext, share = 1): void {
    for (const unit of this.allyUnits) {
      unit.members = unit.members.filter((id) => context.world.get(id) !== undefined);
      for (const id of unit.members) {
        const member = context.world.get(id);
        if (member instanceof Vehicle) {
          member.health.repair(member.health.max * share);
        }
      }
    }
    this.allyUnits = this.allyUnits.filter((unit) => unit.members.length > 0);
  }

  /**
   * Allies with anyone outside `inside` (a room about to shut, the campaign)
   * are taken up and put down again behind the players' line at `start`: the
   * same unit, each member as hurt as he was, the fallen still fallen. Left
   * outside, they and the enemies would hunt each other through shut doors.
   */
  gather(
    context: ModeContext,
    start: Transform,
    inside: (at: Vec2) => boolean,
    keepIn: KeepIn = ANYWHERE,
  ): void {
    this.allyUnits.forEach((unit, place) => {
      const before = unit.slots.map((id) => {
        const member = context.world.get(id);
        return member instanceof Vehicle ? member : undefined;
      });
      if (before.every((member) => member === undefined || inside(member.transform.position))) {
        return;
      }
      before.forEach((member) => member !== undefined && context.world.remove(member.id));
      this.placeAlly(context, unit, place, start, keepIn);
      unit.slots.forEach((id, slot) => {
        const now = context.world.get(id);
        const was = before[slot];
        if (!(now instanceof Vehicle)) {
          return;
        }
        if (was === undefined) {
          context.world.remove(id);
        } else {
          now.health.damage(now.health.max - was.health.current);
        }
      });
      unit.members = unit.slots.filter((_, slot) => before[slot] !== undefined);
    });
  }

  private seat(
    context: ModeContext,
    seat: Seat,
    index: number,
    start: Transform,
    keepIn: KeepIn,
  ): void {
    const right = Vec2.fromHeading(start.heading + Math.PI / 2);
    const wanted = keepIn(start.position.add(right.scale(SEAT_SPACING * index)));
    const open = openGround(
      context.arena,
      context.world.ofType(Prop),
      context.world.ofType(Vehicle),
    );
    const transform = placeNear(seat.def.hull, wanted, start, open);
    const vehicle = context.world.add(
      createVehicle(this.tankFor(seat), {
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
  private placeAlly(
    context: ModeContext,
    unit: AllyUnit,
    place: number,
    start: Transform,
    keepIn: KeepIn,
  ): void {
    const forward = Vec2.fromHeading(start.heading);
    const right = Vec2.fromHeading(start.heading + Math.PI / 2);
    const players = this.seats.length;
    const middle = start.position.add(right.scale((SEAT_SPACING * (players - 1)) / 2));
    const across = (place % 2 === 0 ? 1 : -1) * Math.ceil(place / 2);
    const wanted = keepIn(
      middle
        .sub(forward.scale(ALLY_PLACE.behind))
        .add(right.scale(across * ALLY_PLACE.spacing + ALLY_PLACE.spacing / 2)),
    );
    const open = openGround(
      context.arena,
      context.world.ofType(Prop),
      context.world.ofType(Vehicle),
    );
    const transform = placeNear(unit.def.vehicle.hull, wanted, start, open);
    unit.slots = placeEnemy(unit.def, transform, open, 'player').map((vehicle) => {
      vehicle.health.grow(vehicle.health.max * (this.allyArmor - 1));
      return context.world.add(vehicle).id;
    });
    unit.members = [...unit.slots];
  }
}

/**
 * Where a vehicle that wants to stand at `wanted` is put: the nearest open
 * ground to it, or, when a start against a wall leaves none there (Alcoves
 * put allies outside the arena), the nearest to the players' start.
 */
function placeNear(
  hull: HullDef,
  wanted: Vec2,
  start: Transform,
  open: (point: Vec2) => boolean,
): Transform {
  const ahead = Vec2.fromHeading(start.heading).scale(10);
  return (
    roomFor(hull, wanted, wanted.add(ahead), open) ??
    roomFor(hull, start.position, start.position.add(ahead), open, NEAR_START) ??
    start
  );
}

/** The hardpoints a card changes the weapon on: its own, every one for a weapon's numbers, none for armor. */
function refittedBy(effect: CardDef['effect'], tank: VehicleDef): readonly string[] {
  switch (effect.kind) {
    case 'weapon':
      return [effect.hardpoint];
    case 'reload':
    case 'cooling':
    case 'charges':
      return Object.keys(tank.loadout);
    default:
      return [];
  }
}
