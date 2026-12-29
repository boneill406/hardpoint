import type { VehicleDef } from '../../src/sim/vehicles/VehicleDef';
import { playerVehicle, type ChassisName } from '../../src/app/playerVehicle';
import { refitsForChoice, type WeaponChoice } from '../../src/app/weaponChoice';
import type { Entity, EntityId } from '../../src/sim/core/Entity';
import { capsuleAxis, segmentDistance } from '../../src/sim/core/segments';
import { Simulation } from '../../src/sim/core/Simulation';
import type { SimEvents } from '../../src/sim/core/SimEvents';
import { Vec2 } from '../../src/sim/core/Vec2';
import type { ArenaDef } from '../../src/sim/arena/ArenaDef';
import { generateArena } from '../../src/sim/arena/generateArena';
import { Rng } from '../../src/sim/core/Rng';
import { canSee } from '../../src/sim/ai/gunnery';
import {
  FLAME_AI,
  GUNNER_AI,
  NAV_GRID,
  RIFLE_AI,
  ROCKET_AI,
  SERGEANT_AI,
} from '../../src/sim/defs/ai';
import type { SoldierKit } from '../../src/sim/vehicles/InfantryDef';
import { WAVE_ARENA } from '../../src/sim/defs/arenas';
import { SLICE_WAVES } from '../../src/sim/defs/waves';
import { Prop } from '../../src/sim/arena/Prop';
import type { WaveSurvivalDef } from '../../src/sim/modes/WaveDef';
import { WaveSurvivalMode } from '../../src/sim/modes/WaveSurvivalMode';
import { RapierPhysicsWorld } from '../../src/sim/physics/RapierPhysicsWorld';
import { aiDebugOf } from '../../src/sim/vehicles/controllers/AiDebug';
import { Vehicle } from '../../src/sim/vehicles/Vehicle';
import type { VehicleCommand } from '../../src/sim/vehicles/VehicleCommand';
import { hullBox, obstacleBox, penetration, seconds, type Box } from '../sim/physics/overlap';
import { createPilot, type PilotKind } from './pilots';

export type { PilotKind };

/**
 * Soak runs (M7-4a): whole runs of the real slice (its arena, waves and
 * physics) with a pilot in the player's seat and no graphics, checking rules
 * every tick that must hold in any run. Same options, same run, so a failure
 * is replayed by running its seed and pilot again.
 */
export interface SoakOptions {
  readonly seed: number;
  readonly pilot: PilotKind;
  /**
   * Holds fire most of the time, in a tank that can't be destroyed: enemies
   * live long enough to drive about, crowd and get in each other's way. An
   * ordinary run's perfect aim kills them seconds after they arrive.
   */
  readonly patient: boolean;
  /** What the pilot drives (default: the slice's tank), and the weapons picked for it (M7-4b). */
  readonly chassis?: ChassisName;
  /** One of the player's own vehicles, in place of `chassis`. */
  readonly vehicle?: VehicleDef;
  readonly weapons?: WeaponChoice;
  /** The arena, if not one generated from the seed (a wave map, `WAVE_MAPS`). */
  readonly arena?: ArenaDef;
  /** Can't be destroyed, but shoots as usual: the run lasts long enough to use everything. */
  readonly tough?: boolean;
  /** The run's waves, if not the slice's (squads on foot). */
  readonly waves?: WaveSurvivalDef;
  /** Stops here (s) without complaint, for pilots that can't be expected to win. */
  readonly stopAfter?: number;
}

export interface SoakProblem {
  readonly tick: number;
  readonly wave: number;
  readonly kind:
    'overlap' | 'outside' | 'not-a-number' | 'stuck' | 'phantom-hit' | 'endless' | 'ran-past';
  readonly detail: string;
}

export interface SoakResult {
  readonly options: SoakOptions;
  readonly outcome: 'victory' | 'defeat' | 'unfinished';
  readonly wave: number;
  readonly seconds: number;
  readonly problems: readonly SoakProblem[];
  /** Enemy shells that hurt another enemy, and times an enemy held fire for an ally (GDD §11). */
  readonly friendlyHits: number;
  readonly heldForAlly: number;
  /** Shots by weapon name, the pilot's only. */
  readonly shots: ReadonlyMap<string, number>;
  /** Deepest hull overlap and furthest impact from a surface seen (u), even when within tolerance. */
  readonly deepestOverlap: number;
  readonly furthestImpact: number;
}

/** How a run is judged. Distances in u, times in seconds. */
export const LIMITS = {
  /**
   * A hull may sink this far into anything for any length of time: about 3 px
   * on screen. The solver lets a full-speed ram in by up to ~0.07 (T-66).
   */
  overlap: 0.1,
  /** Shoving a tank that is pinned against cover can go deeper, but not this deep… */
  squeeze: 0.25,
  /** …nor past `overlap` for this long (two scouts crushed in a corner between a heavy and a ramming player took 0.8 s). */
  squeezeTime: 1,
  /** An impact may be this far off the hull, crate or wall it hit. */
  impact: 0.05,
  /**
   * Barrels turn after physics posed them, so a barrel impact may lag by a
   * tick's swing (0.13 at the muzzle) and the tank's drive (0.12), both flat out.
   */
  barrelImpact: 0.25,
  /** An enemy on its way somewhere must leave a circle this big… */
  stuckRadius: 0.5,
  /** …within this long: a wedged tank's three back-offs and replans take about 6 s. */
  stuckTime: 10,
  /** From first seeing your vehicle in his range, a soldier walks at most this far in sight of it and in range before his first shot or reaching cover (P2a). */
  ranPast: 10,
  runTime: 15 * 60,
} as const;

/** A patient pilot shoots for `spell` s out of `every` s. */
const PATIENCE = { every: 30, spell: 3 } as const;

interface Anchor {
  position: Vec2;
  tick: number;
  reported: boolean;
}

/** A soldier since he first saw your vehicle in his range: how far he has walked in sight of it and in range, until he shoots or reaches cover. */
interface Sighting {
  walked: number;
  last: Vec2;
  done: boolean;
}

/** How far each kind of soldier shoots (`InfantryAiDef.maxRange`). */
const SOLDIER_RANGE: Readonly<Record<SoldierKit, number>> = {
  rifle: RIFLE_AI.maxRange,
  sergeant: SERGEANT_AI.maxRange,
  'machine-gun': GUNNER_AI.maxRange,
  rocket: ROCKET_AI.maxRange,
  flamer: FLAME_AI.maxRange,
};

/** `watch` is called after every tick, to look into a failing run. */
export async function soakRun(
  options: SoakOptions,
  watch?: (simulation: Simulation, tick: number) => void,
): Promise<SoakResult> {
  const vehicle = options.vehicle ?? playerVehicle(options.chassis ?? 'tank');
  const unkillable = options.patient || options.tough === true;
  const player = unkillable ? { ...vehicle, health: 1e9 } : vehicle;
  const mode = new WaveSurvivalMode({ ...(options.waves ?? SLICE_WAVES), player }, { playerId: 1 });
  const simulation = new Simulation({
    seed: options.seed,
    physics: await RapierPhysicsWorld.create(),
    arena: options.arena ?? generateArena(new Rng(options.seed), WAVE_ARENA, NAV_GRID),
    mode,
  });
  try {
    return new SoakRun(options, simulation, mode).play(watch);
  } finally {
    simulation.dispose();
  }
}

class SoakRun {
  private tick = 0;
  private readonly problems: SoakProblem[] = [];
  private readonly walls: readonly Box[];
  /** Everything seen this tick or last, so an impact on something just destroyed can still be checked. */
  private known = new Map<EntityId, Entity>();
  private readonly anchors = new Map<EntityId, Anchor>();
  private readonly sightings = new Map<EntityId, Sighting>();
  private readonly holding = new Set<EntityId>();
  /** Sentries put down this tick or last: one can land on a shot already in the air there. */
  private readonly justPlaced = new Map<EntityId, number>();
  /** Contacts now deeper than `overlap` → since when, and whether reported. */
  private readonly overlapping = new Map<string, { since: number; reported: boolean }>();
  private readonly shots = new Map<string, number>();
  private friendlyHits = 0;
  private heldForAlly = 0;
  private deepestOverlap = 0;
  private furthestImpact = 0;

  constructor(
    private readonly options: SoakOptions,
    private readonly simulation: Simulation,
    private readonly mode: WaveSurvivalMode,
  ) {
    this.walls = (simulation.arena?.walls ?? []).map(obstacleBox);
    simulation.events.on('SentryDeployed', ({ sentry }) => this.justPlaced.set(sentry, this.tick));
    simulation.events.on('ProjectileImpact', (impact) => this.checkImpact(impact));
    simulation.events.on('ShotFired', ({ shooter, weapon }) => {
      if (shooter === mode.playerId) {
        this.shots.set(weapon, (this.shots.get(weapon) ?? 0) + 1);
      }
      const sighting = this.sightings.get(shooter);
      if (sighting !== undefined) {
        sighting.done = true;
      }
    });
    simulation.events.on('Hit', (hit) => {
      if (!(hit.damage >= 0)) {
        this.report('not-a-number', `${hit.weapon} did ${hit.damage} damage`);
      }
      if (this.isInsurgent(hit.attacker) && this.isInsurgent(hit.target)) {
        this.friendlyHits++;
      }
    });
  }

  play(watch?: (simulation: Simulation, tick: number) => void): SoakResult {
    const pilot = createPilot(
      this.options.pilot,
      this.options.seed,
      this.options.weapons !== undefined,
    );
    const { simulation, mode } = this;
    const limit = this.options.stopAfter ?? LIMITS.runTime;
    while (mode.outcome === undefined && this.tick < seconds(limit)) {
      this.known = new Map(simulation.world.all().map((entity) => [entity.id, entity]));
      const tank = mode.playerId === undefined ? undefined : simulation.world.get(mode.playerId);
      const commands =
        tank instanceof Vehicle
          ? new Map([[1, this.triggers(pilot.decide(this.tick, tank, simulation.queries))]])
          : new Map();
      const refits =
        this.tick === 0 && tank instanceof Vehicle
          ? refitsForChoice(tank, this.options.weapons ?? {})
          : [];
      simulation.tick(commands, refits);
      this.tick++;
      for (const entity of simulation.world.all()) {
        this.known.set(entity.id, entity);
      }
      simulation.events.flush();
      this.checkVehicles();
      watch?.(simulation, this.tick);
    }
    if (mode.outcome === undefined && this.options.stopAfter === undefined) {
      this.report('endless', `still in ${mode.status.phase}, ${mode.status.enemiesLeft} left`);
    }
    return {
      options: this.options,
      outcome: mode.outcome ?? 'unfinished',
      wave: mode.status.wave,
      seconds: this.tick / 60,
      problems: this.problems,
      friendlyHits: this.friendlyHits,
      heldForAlly: this.heldForAlly,
      shots: this.shots,
      deepestOverlap: this.deepestOverlap,
      furthestImpact: this.furthestImpact,
    };
  }

  /** A patient pilot fires for a short spell, then holds fire for a long one. */
  private triggers(command: VehicleCommand): VehicleCommand {
    const { every, spell } = PATIENCE;
    if (!this.options.patient || this.tick % seconds(every) >= seconds(every - spell)) {
      return command;
    }
    return { ...command, firePrimary: false, fireSecondary: false, fireUtility: false };
  }

  private checkVehicles(): void {
    const { world, arena } = this.simulation;
    const vehicles = world.ofType(Vehicle);
    const props = world
      .ofType(Prop)
      .map((prop) => ({ name: `${prop.kind} ${prop.id}`, box: propBox(prop) }));
    const walls = this.walls.map((box, i) => ({ name: `wall ${i}`, box }));
    vehicles.forEach((vehicle, i) => {
      const { position, heading } = vehicle.transform;
      const numbers = [
        position.x,
        position.z,
        heading,
        vehicle.turret.heading,
        vehicle.health.current,
      ];
      if (!numbers.every(Number.isFinite)) {
        this.report('not-a-number', `${label(vehicle)}: ${numbers.join(', ')}`);
        return;
      }
      if (arena?.contains(position) === false) {
        this.report('outside', `${label(vehicle)} at ${at(position)}`);
      }
      if (vehicle.infantry !== undefined) {
        this.checkSoldier(vehicle, [...walls, ...props]);
        return;
      }
      if (isRound(vehicle)) {
        return; // a sentry: it is anchored, and the overlap check is for boxes
      }
      const box = hullBox(vehicle.transform, vehicle.def.hull);
      const others = vehicles
        .filter((other, j) => j > i && !isRound(other))
        .map((other) => ({ name: label(other), box: hullBox(other.transform, other.def.hull) }));
      for (const obstacle of [...walls, ...props, ...others]) {
        this.checkOverlap(vehicle, box, obstacle);
      }
      this.checkProgress(vehicle);
    });
  }

  /** Vehicles pass through soldiers; walls and cover stop them. The circle is checked as the box inside it. */
  private checkSoldier(soldier: Vehicle, solid: readonly { name: string; box: Box }[]): void {
    const half = (soldier.def.hull.width / 2) * Math.SQRT1_2;
    const center = soldier.transform.position;
    const box = { center, halfX: half, halfZ: half, heading: 0 };
    for (const obstacle of solid) {
      this.checkOverlap(soldier, box, obstacle);
    }
    this.checkProgress(soldier);
    this.checkContact(soldier);
  }

  /** Seeing your vehicle in his range, a soldier doesn't walk on past it: he shoots, or gets into cover (P2a). */
  private checkContact(soldier: Vehicle): void {
    const sighting = this.sightings.get(soldier.id);
    const position = soldier.transform.position;
    if (sighting === undefined) {
      if (soldier.faction === 'insurgent' && this.seesYouInRange(soldier)) {
        this.sightings.set(soldier.id, { walked: 0, last: position, done: false });
      }
      return;
    }
    if (sighting.done) {
      return;
    }
    // Walking after you, once you have driven out of his range, is no running past.
    if (this.seesYouInRange(soldier)) {
      sighting.walked += position.distanceTo(sighting.last);
    }
    sighting.last = position;
    const state = aiDebugOf(soldier.controller)?.state;
    if (state === 'cover' || state === 'peek') {
      sighting.done = true;
    } else if (sighting.walked > LIMITS.ranPast) {
      sighting.done = true;
      this.report(
        'ran-past',
        `${label(soldier)} walked ${sighting.walked.toFixed(1)} u, now ${at(position)}`,
      );
    }
  }

  private seesYouInRange(soldier: Vehicle): boolean {
    const id = this.mode.playerId;
    const you = id === undefined ? undefined : this.simulation.world.get(id);
    const kit = soldier.infantry?.def.kit;
    if (!(you instanceof Vehicle) || kit === undefined) {
      return false;
    }
    const near =
      you.transform.position.distanceTo(soldier.transform.position) <= SOLDIER_RANGE[kit];
    return near && canSee(this.simulation.queries, soldier, you);
  }

  /** One report per contact, once it is too deep or has lasted too long. */
  private checkOverlap(vehicle: Vehicle, box: Box, obstacle: { name: string; box: Box }): void {
    const depth = penetration(box, obstacle.box);
    const key = `${vehicle.id} ${obstacle.name}`;
    this.deepestOverlap = Math.max(this.deepestOverlap, depth);
    if (depth <= LIMITS.overlap) {
      this.overlapping.delete(key);
      return;
    }
    const contact = this.overlapping.get(key) ?? { since: this.tick, reported: false };
    this.overlapping.set(key, contact);
    const lasting = this.tick - contact.since >= seconds(LIMITS.squeezeTime);
    if (!contact.reported && (depth > LIMITS.squeeze || lasting)) {
      contact.reported = true;
      this.report(
        'overlap',
        `${label(vehicle)} ${depth.toFixed(3)} u into ${obstacle.name} at ${at(box.center)}`,
      );
    }
  }

  /** An enemy that is on its way somewhere has to get somewhere. Engaging, it may stand still. */
  private checkProgress(vehicle: Vehicle): void {
    const debug = aiDebugOf(vehicle.controller);
    if (debug === undefined) {
      return;
    }
    const { state, allyInLine } = debug;
    if (allyInLine && !this.holding.has(vehicle.id)) {
      this.heldForAlly++;
    }
    if (allyInLine) {
      this.holding.add(vehicle.id);
    } else {
      this.holding.delete(vehicle.id);
    }
    const { position } = vehicle.transform;
    const anchor = this.anchors.get(vehicle.id);
    const travelling = state === 'advance' || state === 'reposition' || state === 'circle';
    if (
      !travelling ||
      anchor === undefined ||
      anchor.position.distanceTo(position) > LIMITS.stuckRadius
    ) {
      this.anchors.set(vehicle.id, { position, tick: this.tick, reported: false });
      return;
    }
    if (!anchor.reported && this.tick - anchor.tick > seconds(LIMITS.stuckTime)) {
      anchor.reported = true;
      this.report('stuck', `${label(vehicle)} (${state}) at ${at(position)}`);
    }
  }

  /** A shot only ever stops on something: its impact must lie on what it says it hit. */
  private checkImpact(impact: SimEvents['ProjectileImpact']): void {
    const { point, part } = impact;
    const placed = impact.target === undefined ? undefined : this.justPlaced.get(impact.target);
    if (placed !== undefined && this.tick - placed <= 1) {
      return;
    }
    const target = impact.target === undefined ? undefined : this.known.get(impact.target);
    const gap =
      target === undefined
        ? Math.min(...this.walls.map((box) => distanceToBox(point, box)))
        : distanceTo(point, target, part);
    this.furthestImpact = Math.max(this.furthestImpact, part === 'barrel' ? 0 : gap);
    if (gap > (part === 'barrel' ? LIMITS.barrelImpact : LIMITS.impact)) {
      const name = target === undefined ? 'a wall' : `${part} of ${label(target)}`;
      this.report(
        'phantom-hit',
        `${impact.weapon} at ${at(point)}, ${gap.toFixed(3)} u from ${name}`,
      );
    }
  }

  private isInsurgent(id: EntityId): boolean {
    const entity = this.known.get(id);
    return entity instanceof Vehicle && entity.faction === 'insurgent';
  }

  private report(kind: SoakProblem['kind'], detail: string): void {
    this.problems.push({ tick: this.tick, wave: this.mode.status.wave, kind, detail });
  }
}

/** A sentry's hull is a circle, which the box checks don't fit. */
function isRound(vehicle: Vehicle): boolean {
  return vehicle.def.hull.shape === 'circle';
}

function propBox(prop: Prop): Box {
  const { position, heading } = prop.transform;
  return { center: position, halfX: prop.size.width / 2, halfZ: prop.size.depth / 2, heading };
}

function distanceTo(point: Vec2, target: Entity, part: 'body' | 'barrel'): number {
  if (target instanceof Vehicle) {
    if (part === 'body' && isRound(target)) {
      const outside = point.distanceTo(target.transform.position) - target.def.hull.width / 2;
      // A tank can stand over a soldier and fire: that shot hits him from inside his circle.
      return target.infantry === undefined ? Math.abs(outside) : Math.max(0, outside);
    }
    if (part === 'body') {
      return distanceToBox(point, hullBox(target.transform, target.def.hull));
    }
    const gaps = target.mounts.map((mount) => {
      const barrel = target.barrelSegment(mount);
      const axis = capsuleAxis(barrel.from, barrel.to, barrel.radius);
      return Math.abs(segmentDistance(point, point, axis.from, axis.to) - barrel.radius);
    });
    return Math.min(...gaps);
  }
  return target instanceof Prop ? distanceToBox(point, propBox(target)) : 0;
}

/** Distance from a point to a box's outline, from inside or outside. */
function distanceToBox(point: Vec2, box: Box): number {
  const offset = point.sub(box.center);
  const x = Math.abs(offset.dot(Vec2.fromHeading(box.heading + Math.PI / 2))) - box.halfX;
  const z = Math.abs(offset.dot(Vec2.fromHeading(box.heading))) - box.halfZ;
  return x <= 0 && z <= 0 ? -Math.max(x, z) : Math.hypot(Math.max(0, x), Math.max(0, z));
}

const at = (point: Vec2): string => `(${point.x.toFixed(2)}, ${point.z.toFixed(2)})`;

function label(entity: Entity): string {
  const name =
    entity instanceof Vehicle ? entity.def.name : entity instanceof Prop ? entity.kind : 'entity';
  return `${name} ${entity.id}`;
}
