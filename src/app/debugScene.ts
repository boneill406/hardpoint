import type { Simulation } from '../sim/core/Simulation';
import { Vec2 } from '../sim/core/Vec2';
import type { DummySpot } from '../sim/debug/DummyRange';
import { SLICE_ARENA } from '../sim/defs/arenas';
import { openGround } from '../sim/modes/openGround';
import { placeEnemy } from '../sim/modes/placeEnemy';
import { Prop } from '../sim/arena/Prop';
import { Vehicle } from '../sim/vehicles/Vehicle';
import { SQUADS, type SquadKind } from './squads';
import { LIGHT } from '../sim/defs/enemies';
import type { EnemyDef } from '../sim/modes/WaveDef';
import { HEAVY_TANK, INSURGENT_TANK, SCOUT } from '../sim/defs/vehicles';
import {
  FLAME_SOLDIER,
  MACHINE_GUNNER,
  RIFLEMAN,
  ROCKET_SOLDIER,
  SERGEANT,
} from '../sim/defs/infantry';
import type { VehicleDef } from '../sim/vehicles/VehicleDef';
import { PlayerController } from '../sim/vehicles/controllers/PlayerController';
import { createVehicle } from '../sim/vehicles/VehicleFactory';
import type { PlayerId } from '../sim/vehicles/VehicleCommand';

export interface DebugSceneOptions {
  readonly playerId: PlayerId;
  /** Hunting insurgents (0–3), from the top, then left, then right gate. */
  readonly enemies: number;
  /** Squads on foot (0–3), from the left, then right, then top gate (infantry plan). */
  readonly infantry: number;
  /** Which kind of squad. */
  readonly squad: SquadKind;
  /** The player's vehicle (the tank, or the walker spike's mech). */
  readonly player: VehicleDef;
}

/** Gate order for `?enemies=N`. */
const GATE_ORDER = ['top', 'left', 'right'];
/** ...and for `?infantry=N`, so a tank and a squad come from different gates. */
const SQUAD_GATE_ORDER = ['left', 'right', 'top'];
/** How far inside its gate an insurgent starts (u): clear of the wall, barrel included. */
const SPAWN_INSET = 2.5;
/** Squads start further in, clear of a tank from the same gate. */
const SQUAD_INSET = 6;

/**
 * Armor test dummies (M3 plan D8): one of every enemy, idle, in open ground ahead of the
 * player start, showing it their front, side and rear.
 */
const DUMMIES = [
  ...faces(SCOUT, [new Vec2(-12.5, -12.5), new Vec2(-3.5, -5.5), new Vec2(12.5, -12.5)]),
  ...faces(HEAVY_TANK, [new Vec2(-8, -14.5), new Vec2(0, -14), new Vec2(8, -14.5)]),
  ...faces(INSURGENT_TANK, [new Vec2(-6, -9), new Vec2(0, -9.5), new Vec2(6, -9)]),
];

/** Seconds before a destroyed dummy comes back (Brendan), once its spot is clear. */
export const DUMMY_RESPAWN_SECONDS = 2;

/** Seconds before your tank comes back in the sandbox (`?respawn=`, walker spike). */
export const PLAYER_RESPAWN_SECONDS = 2;

/**
 * The debug scene until waves arrive in M5 (M4 plan D14): the player at the
 * start and up to three hunting insurgents from the gates. Hunters are not
 * respawned (reload the page); the dummies are, by `DummyRange` (`dummySpots`).
 */
export function populateDebugScene(simulation: Simulation, options: DebugSceneOptions): void {
  simulation.world.add(
    createVehicle(options.player, {
      transform: SLICE_ARENA.playerStart,
      faction: 'player',
      controller: new PlayerController(options.playerId),
    }),
  );
  for (const name of GATE_ORDER.slice(0, options.enemies)) {
    addFromGate(simulation, name, LIGHT, SPAWN_INSET);
  }
  for (const name of SQUAD_GATE_ORDER.slice(0, options.infantry)) {
    addFromGate(simulation, name, SQUADS[options.squad], SQUAD_INSET);
  }
}

function addFromGate(simulation: Simulation, name: string, enemy: EnemyDef, inset: number): void {
  const gate = SLICE_ARENA.gates.find((g) => g.name === name);
  if (gate === undefined) {
    return;
  }
  const position = gate.position.add(Vec2.fromHeading(gate.heading).scale(inset));
  const { world, arena } = simulation;
  const isOpen =
    arena === undefined ? undefined : openGround(arena, world.ofType(Prop), world.ofType(Vehicle));
  for (const vehicle of placeEnemy(enemy, { position, heading: gate.heading }, isOpen)) {
    simulation.world.add(vehicle);
  }
}

/**
 * Soldier dummies (`?dummies=soldiers`), for watching them die: every kind,
 * in three rows, since what is behind a man changes how he falls. Out in the
 * open ahead of the center pillar; beside the side pillars (a wall to his
 * side); in front of the long top walls (a wall behind him). Spots clear of
 * the slice arena's cover by at least 0.4 u.
 */
const SOLDIER_KINDS = [RIFLEMAN, SERGEANT, MACHINE_GUNNER, ROCKET_SOLDIER, FLAME_SOLDIER] as const;
const SOLDIER_ROWS: readonly (readonly Vec2[])[] = [
  [new Vec2(-8, -2), new Vec2(-4, -2), new Vec2(0, -2), new Vec2(4, -2), new Vec2(8, -2)],
  [
    new Vec2(-12.6, 6.5),
    new Vec2(-12.6, 8),
    new Vec2(-12.6, 9.5),
    new Vec2(12.6, 6.5),
    new Vec2(12.6, 9.5),
  ],
  [
    new Vec2(-7.5, 12.6),
    new Vec2(-6, 12.6),
    new Vec2(-4.5, 12.6),
    new Vec2(5, 12.6),
    new Vec2(7, 12.6),
  ],
];

/**
 * The dummies' spots for `DummyRange`: the armor dummies (`on`), each
 * showing the player start one face, or the soldiers, facing it.
 */
export function dummySpots(kind: 'on' | 'soldiers'): DummySpot[] {
  return kind === 'soldiers' ? soldierSpots() : armorSpots();
}

function soldierSpots(): DummySpot[] {
  const start = SLICE_ARENA.playerStart.position;
  return SOLDIER_ROWS.flatMap((row) =>
    row.flatMap((position, i) => {
      const def = SOLDIER_KINDS[i];
      const heading = start.sub(position).heading();
      return def === undefined ? [] : [{ def, transform: { position, heading } }];
    }),
  );
}

function armorSpots(): DummySpot[] {
  return DUMMIES.map((dummy) => {
    // Nose toward the player start, then turned so the chosen face points at it.
    const towardStart = SLICE_ARENA.playerStart.position.sub(dummy.position).heading();
    return {
      def: dummy.def,
      transform: { position: dummy.position, heading: towardStart + dummy.shows },
    };
  });
}

/** The same vehicle three times, showing its front, its side and its rear. */
function faces(
  def: VehicleDef,
  spots: readonly [Vec2, Vec2, Vec2],
): { def: VehicleDef; position: Vec2; shows: number }[] {
  return spots.map((position, i) => ({ def, position, shows: (i * Math.PI) / 2 }));
}
