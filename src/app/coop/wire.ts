import type { SimDebugAction } from '../../sim/core/SimDebugAction';
import { Vec2 } from '../../sim/core/Vec2';
import type { VehicleCommand } from '../../sim/vehicles/VehicleCommand';
import type { Livery } from '../../sim/vehicles/VehicleDef';
import { WEAPONS } from '../../sim/defs/weapons';
import { TEST_SPAWNS } from '../testPanelActions';

/** A ground point as JSON: `[x, z]`. */
type WirePoint = readonly [number, number];

/** A `VehicleCommand` as JSON (ADR-0010): what crosses the network each tick. */
export interface WireCommand {
  readonly throttle: number;
  readonly turn: number;
  readonly aim?: WirePoint;
  readonly fire: readonly [boolean, boolean, boolean];
  readonly move?: WirePoint;
}

/**
 * A playtest-panel action as JSON. Enemies go as their spawn button's index,
 * since a def is not data to send; a refit's weapon as its id in `WEAPONS`
 * (the playground's picker; a weapon not there, a soldier's, doesn't go).
 */
export type WireAction =
  | { readonly kind: 'invincible'; readonly on: boolean }
  | { readonly kind: 'refill' }
  | {
      readonly kind: 'spawn';
      readonly enemy: number;
      readonly at: WirePoint;
      readonly facing: WirePoint;
    }
  | { readonly kind: 'spawnAtGate'; readonly enemy: number }
  | { readonly kind: 'killEnemies' }
  | { readonly kind: 'resetCover' }
  | { readonly kind: 'holdWaves'; readonly on: boolean }
  | { readonly kind: 'skipWave' }
  | { readonly kind: 'checkpoint'; readonly keepGoing: boolean }
  | { readonly kind: 'pickCard'; readonly player: number; readonly card: string }
  | { readonly kind: 'unlocks'; readonly player: number; readonly weapons: readonly string[] }
  | { readonly kind: 'boost'; readonly player: number; readonly boost: string }
  | {
      readonly kind: 'drive';
      readonly player: number;
      readonly vehicle: string;
      readonly weapons: Readonly<Record<string, string>>;
      readonly livery?: Livery;
    }
  | {
      readonly kind: 'refit';
      readonly vehicle: number;
      readonly hardpoint: string;
      readonly weapon: string;
    };

function point(v: Vec2): WirePoint {
  return [v.x, v.z];
}

function vec(p: WirePoint): Vec2 {
  return new Vec2(p[0], p[1]);
}

export function encodeCommand(command: VehicleCommand): WireCommand {
  return {
    throttle: command.throttle,
    turn: command.turn,
    ...(command.aimPoint === undefined ? {} : { aim: point(command.aimPoint) }),
    fire: [command.firePrimary, command.fireSecondary, command.fireUtility === true],
    ...(command.move === undefined ? {} : { move: point(command.move) }),
  };
}

export function decodeCommand(wire: WireCommand): VehicleCommand {
  return {
    throttle: wire.throttle,
    turn: wire.turn,
    aimPoint: wire.aim === undefined ? undefined : vec(wire.aim),
    firePrimary: wire.fire[0],
    fireSecondary: wire.fire[1],
    fireUtility: wire.fire[2],
    ...(wire.move === undefined ? {} : { move: vec(wire.move) }),
  };
}

/**
 * Both machines must feed the sim the very same numbers. JSON loses only the
 * sign of zero, so the local player's command goes through the wire too.
 */
export function roundTrip(command: VehicleCommand): VehicleCommand {
  return decodeCommand(JSON.parse(JSON.stringify(encodeCommand(command))) as WireCommand);
}

function spawnIndex(action: { readonly enemy: unknown }): number {
  return TEST_SPAWNS.findIndex(({ enemy }) => enemy === action.enemy);
}

/** The action as JSON, or undefined for one that can't go (a refit, an enemy with no button). */
export function encodeAction(action: SimDebugAction): WireAction | undefined {
  switch (action.kind) {
    case 'refit': {
      const weapon = Object.keys(WEAPONS).find((id) => WEAPONS[id] === action.weapon);
      return weapon === undefined
        ? undefined
        : { kind: 'refit', vehicle: action.vehicle, hardpoint: action.hardpoint, weapon };
    }
    case 'spawn': {
      const enemy = spawnIndex(action);
      return enemy < 0
        ? undefined
        : { kind: 'spawn', enemy, at: point(action.at), facing: point(action.facing) };
    }
    case 'spawnAtGate': {
      const enemy = spawnIndex(action);
      return enemy < 0 ? undefined : { kind: 'spawnAtGate', enemy };
    }
    default:
      return action;
  }
}

export function decodeAction(wire: WireAction): SimDebugAction | undefined {
  switch (wire.kind) {
    case 'refit': {
      const weapon = WEAPONS[wire.weapon];
      return weapon === undefined
        ? undefined
        : { kind: 'refit', vehicle: wire.vehicle, hardpoint: wire.hardpoint, weapon };
    }
    case 'spawn': {
      const spawn = TEST_SPAWNS[wire.enemy];
      return spawn === undefined
        ? undefined
        : { kind: 'spawn', enemy: spawn.enemy, at: vec(wire.at), facing: vec(wire.facing) };
    }
    case 'spawnAtGate': {
      const spawn = TEST_SPAWNS[wire.enemy];
      return spawn === undefined ? undefined : { kind: 'spawnAtGate', enemy: spawn.enemy };
    }
    default:
      return wire;
  }
}
