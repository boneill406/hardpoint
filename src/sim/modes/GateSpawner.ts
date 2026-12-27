import type { GateDef } from '../arena/ArenaDef';
import { Prop } from '../arena/Prop';
import { burnOutWreck, standingWrecks } from '../arena/burnOutWreck';
import { closestPointOnHull } from '../combat/splash';
import type { EntityId } from '../core/Entity';
import { secondsToTicks } from '../core/time';
import type { Transform } from '../core/Transform';
import { Vec2 } from '../core/Vec2';
import { WRECKS } from '../defs/wrecks';
import { Vehicle } from '../vehicles/Vehicle';
import type { ModeContext } from './GameMode';
import { openGround } from './openGround';
import { placeEnemy } from './placeEnemy';
import type { EnemyDef, SpawnGroupDef, WaveSurvivalDef } from './WaveDef';

/**
 * Tanks that come out of one gate together: a `one-gate` group, or one tank of
 * a `spread` group. Lifecycle: scheduled → warned (gate glowing) → spawned, or
 * waiting while every gate is blocked.
 */
interface SpawnUnit {
  readonly enemies: readonly EnemyDef[];
  readonly gateName: string | undefined;
  state: 'scheduled' | 'warned' | 'waiting';
  /** Scheduled: when to warn. Warned: when to emerge. (Ticks since the wave began.) */
  dueTick: number;
  gate: GateDef | undefined;
}

/**
 * Brings a wave's enemies in through the arena's gates (M5 plan D2–D4). Each
 * unit's gate glows for `warning` before its tanks emerge (`GateWarning`); a
 * gate is only used if its spawn spots are clear, otherwise the unit moves to
 * another free gate (warning again) or waits until one is free. Never puts a
 * tank on top of another.
 */
export class GateSpawner {
  private units: SpawnUnit[] = [];
  /** Which enemy each vehicle brought in belongs to, named by its first one. */
  private readonly enemyOf = new Map<EntityId, EntityId>();
  /** Gates used so far this wave, so later units prefer the others. */
  private readonly usedGates = new Set<string>();
  private readonly warningTicks: number;
  private gates: readonly GateDef[] | undefined;
  private players: readonly Vec2[] = [Vec2.ZERO];
  /** Wrecks in a gate's spawn spots, and the tick each was first seen there (wrecks plan W1). */
  private readonly blockingSince = new Map<EntityId, number>();

  constructor(private readonly def: Pick<WaveSurvivalDef, 'timing' | 'slots'>) {
    this.warningTicks = secondsToTicks(def.timing.warning);
  }

  /** Tanks this wave that haven't come out yet. */
  get remaining(): number {
    return this.units.reduce((sum, unit) => sum + unit.enemies.length, 0);
  }

  /**
   * Schedules a wave's groups: each emerges `at` after `startTick` (the end of
   * the banner), its gate warning `warning` before that. Only `gates` are
   * used, when given (a room's own); otherwise all the arena's.
   */
  beginWave(groups: readonly SpawnGroupDef[], startTick: number, gates?: readonly GateDef[]): void {
    this.gates = gates;
    this.usedGates.clear();
    this.units = groups.flatMap((group) => {
      const emerge = startTick + secondsToTicks(group.at);
      const dueTick = Math.max(0, emerge - this.warningTicks);
      const unit = (enemies: readonly EnemyDef[]): SpawnUnit => ({
        enemies,
        gateName: group.gate,
        state: 'scheduled',
        dueTick,
        gate: undefined,
      });
      return group.from === 'spread'
        ? group.enemies.map((enemy) => unit([enemy]))
        : [unit(group.enemies)];
    });
  }

  /**
   * One more unit, its gate warned at `waveTick` and emerging a warning
   * later, beside whatever is scheduled (the playtest panel's gate spawns).
   */
  bringIn(enemies: readonly EnemyDef[], waveTick: number): void {
    this.units.push({
      enemies,
      gateName: undefined,
      state: 'scheduled',
      dueTick: waveTick,
      gate: undefined,
    });
  }

  /** How many enemies the vehicles `ids` are: the soldiers of a squad count as one between them. */
  enemiesAmong(ids: ReadonlySet<EntityId>): number {
    return new Set([...ids].map((id) => this.enemyOf.get(id) ?? id)).size;
  }

  /**
   * Puts `enemy` down at `transform` now, not at a gate (a room's fight, room
   * arrivals plan): a squad in ranks from there, as at a gate. Counted as one
   * enemy by `enemiesAmong`, like those it brings in itself.
   */
  putDown(context: ModeContext, enemy: EnemyDef, transform: Transform): EntityId[] {
    const { world, arena } = context;
    const open = openGround(arena, world.ofType(Prop), world.ofType(Vehicle));
    const ids = placeEnemy(enemy, transform, open).map((vehicle) => world.add(vehicle).id);
    ids.forEach((id) => this.enemyOf.set(id, ids[0] ?? id));
    return ids;
  }

  /** Stops all pending spawns (the run ended). */
  cancel(): void {
    this.units = [];
  }

  /**
   * Warns and spawns what is due at `waveTick`, away from the players (one, or
   * both in co-op); returns the ids of tanks spawned.
   */
  update(context: ModeContext, waveTick: number, players: Vec2 | readonly Vec2[]): EntityId[] {
    this.players = players instanceof Vec2 ? [players] : players;
    this.burnOutBlockingWrecks(context);
    const spawned: EntityId[] = [];
    for (const unit of [...this.units]) {
      if (unit.state === 'scheduled' && waveTick >= unit.dueTick) {
        this.announce(context, unit, waveTick);
      } else if (unit.state === 'waiting') {
        this.announce(context, unit, waveTick);
      } else if (unit.state === 'warned' && waveTick >= unit.dueTick) {
        const gate = unit.gate;
        if (gate !== undefined && this.isClear(context, gate, unit.enemies.length)) {
          spawned.push(...this.spawn(context, gate, unit.enemies));
          this.units = this.units.filter((other) => other !== unit);
        } else {
          this.announce(context, unit, waveTick);
        }
      }
    }
    return spawned;
  }

  /** Picks a free gate and starts its warning; with none free, waits. */
  private announce(context: ModeContext, unit: SpawnUnit, waveTick: number): void {
    const free = this.gatesAway(context).filter((gate) =>
      this.isClear(context, gate, unit.enemies.length),
    );
    const named = free.find((gate) => gate.name === unit.gateName);
    const gate = named ?? this.pickGate(context, free);
    if (gate === undefined) {
      unit.state = 'waiting';
      unit.gate = undefined;
      return;
    }
    this.usedGates.add(gate.name);
    unit.state = 'warned';
    unit.gate = gate;
    unit.dueTick = waveTick + this.warningTicks;
    context.events.emit('GateWarning', {
      gate: gate.name,
      count: unit.enemies.length,
      seconds: this.def.timing.warning,
    });
  }

  /**
   * The gates far enough from the player (P65). A blocked one is worth waiting
   * for rather than coming out behind the player; only with every gate near
   * are they all allowed.
   */
  private gatesAway(context: ModeContext): readonly GateDef[] {
    const gates = this.gates ?? context.arena.def.gates;
    const { playerDistance } = this.def.slots;
    const away = gates.filter((gate) =>
      this.players.every((player) => gate.position.distanceTo(player) >= playerDistance),
    );
    return away.length > 0 ? away : gates;
  }

  /** A random gate among `candidates`, ones unused this wave first. */
  private pickGate(context: ModeContext, candidates: readonly GateDef[]): GateDef | undefined {
    const fresh = candidates.filter((gate) => !this.usedGates.has(gate.name));
    const pool = fresh.length > 0 ? fresh : candidates;
    return pool.length === 0 ? undefined : context.rng.pick(pool);
  }

  /**
   * True if nothing is in the way of the spots `count` tanks need: no tank
   * (the player included), and no barricade stood up or wreck left in the gate
   * (a tank used to appear inside it, M7-4b). The arena's own cover is laid out clear of gates.
   */
  private isClear(context: ModeContext, gate: GateDef, count: number): boolean {
    const { clearance } = this.def.slots;
    const vehicles = context.world.ofType(Vehicle);
    const placed = context.world
      .ofType(Prop)
      .filter((prop) => prop.kind === 'barricade' || prop.kind === 'wreck');
    return this.spots(gate, count).every(
      ({ position }) =>
        vehicles.every((vehicle) => vehicle.transform.position.distanceTo(position) >= clearance) &&
        placed.every((prop) => !this.blocks(prop, position)),
    );
  }

  /** A placed prop (barricade or wreck) too near a spawn spot for a tank to come out there. */
  private blocks({ size, transform }: Prop, spot: Vec2): boolean {
    const box = { length: size.depth, width: size.width };
    const nearest = closestPointOnHull(box, transform, spot);
    return nearest.distanceTo(spot) < this.def.slots.barricadeClearance;
  }

  /**
   * A wreck in any gate's spawn spots burns out after `WRECKS.gateBurnout`
   * (wrecks plan W1), so no gate is shut for good. Barricades are their
   * owner's to take down.
   */
  private burnOutBlockingWrecks(context: ModeContext): void {
    const gates = this.gates ?? context.arena.def.gates;
    const spots = gates.flatMap((gate) => [...this.spots(gate, 1), ...this.spots(gate, 2)]);
    const due = secondsToTicks(WRECKS.gateBurnout);
    const blocking = new Set<EntityId>();
    for (const wreck of standingWrecks(context.world)) {
      if (!spots.some(({ position }) => this.blocks(wreck, position))) {
        continue;
      }
      blocking.add(wreck.id);
      const since = this.blockingSince.get(wreck.id) ?? context.tick;
      this.blockingSince.set(wreck.id, since);
      if (context.tick - since >= due) {
        burnOutWreck(context.world, context.events, wreck);
      }
    }
    for (const id of [...this.blockingSince.keys()]) {
      if (!blocking.has(id)) {
        this.blockingSince.delete(id);
      }
    }
  }

  private spawn(context: ModeContext, gate: GateDef, enemies: readonly EnemyDef[]): EntityId[] {
    const spots = this.spots(gate, enemies.length);
    const { world, arena } = context;
    const open = openGround(arena, world.ofType(Prop), world.ofType(Vehicle));
    return enemies.flatMap((enemy, i) => {
      const transform = spots[i];
      if (transform === undefined) {
        return [];
      }
      // A squad spreads out (P2b), but only in its own lane: the tank beside it comes out after it.
      const own = transform.position;
      const inLane = (point: Vec2): boolean =>
        spots.every(({ position }) => point.distanceTo(position) >= point.distanceTo(own));
      const isOpen = (point: Vec2): boolean => open(point) && inLane(point);
      const ids = placeEnemy(enemy, transform, isOpen).map((vehicle) => world.add(vehicle).id);
      ids.forEach((id) => this.enemyOf.set(id, ids[0] ?? id));
      return ids;
    });
  }

  /**
   * Where `count` tanks appear at `gate`, facing in, `inset` inside it: one
   * tank centered, two side by side `spacing` apart.
   */
  private spots(gate: GateDef, count: number): Transform[] {
    const { inset, spacing } = this.def.slots;
    const inward = Vec2.fromHeading(gate.heading);
    const across = Vec2.fromHeading(gate.heading + Math.PI / 2);
    const center = gate.position.add(inward.scale(inset));
    const offsets =
      count === 1 ? [0] : Array.from({ length: count }, (_, i) => i - (count - 1) / 2);
    return offsets.map((offset) => ({
      position: center.add(across.scale(offset * spacing)),
      heading: gate.heading,
    }));
  }
}
