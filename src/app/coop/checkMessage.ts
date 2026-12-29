import type { PlayerId } from '../../sim/vehicles/VehicleCommand';
import type { CoopMessage } from './CoopLink';
import type { TickInput } from './Lockstep';
import type { WireAction, WireCommand } from './wire';

/**
 * What the other page sent, checked before the game uses it (hosting plan,
 * 2026-12-28): over the internet it comes through a relay from someone else's
 * machine, and TypeScript's types only hold for our own code. A message is
 * passed on whole or not at all: anything malformed, out of range, oversized,
 * or acting for a player that isn't theirs, is dropped.
 */
export function checkMessage(
  data: unknown,
  seats: readonly PlayerId[],
  partner: PlayerId,
): CoopMessage | undefined {
  if (!isRecord(data)) {
    return undefined;
  }
  switch (data.type) {
    case 'input':
      return isTick(data.tick) && isTickInput(data.input, partner)
        ? (data as CoopMessage)
        : undefined;
    case 'print':
      return isTick(data.tick) && isText(data.print) ? (data as CoopMessage) : undefined;
    case 'pause':
      return typeof data.on === 'boolean' ? (data as CoopMessage) : undefined;
    case 'ticks':
      return isTick(data.from) && isTicks(data.inputs, seats) ? (data as CoopMessage) : undefined;
    case 'hello':
      return (data.net === 'lockstep' || data.net === 'host') && isRules(data.rules)
        ? (data as CoopMessage)
        : undefined;
    default:
      return undefined;
  }
}

/** Limits on what one message may hold: far above what the game sends, far below harm. */
export const MESSAGE_LIMITS = {
  /** Ticks in one host-mode batch (the guest catches up at 10 a frame). */
  ticks: 600,
  /** Actions in one tick's input. */
  actions: 16,
  /** Characters in any string. */
  text: 256,
  /** Weapons in an unlocks list, rules in a hello. */
  entries: 64,
  /** How far from the origin (u) a point may lie: arenas are a few hundred across. */
  reach: 10_000,
} as const;

function isTicks(data: unknown, seats: readonly PlayerId[]): boolean {
  return (
    Array.isArray(data) &&
    data.length <= MESSAGE_LIMITS.ticks &&
    data.every(
      (inputs: unknown) =>
        Array.isArray(inputs) &&
        inputs.length === seats.length &&
        inputs.every((input: unknown, seat) => isTickInput(input, seats[seat] ?? 0)),
    )
  );
}

/** One player's input for a tick, its actions only theirs. */
function isTickInput(data: unknown, player: PlayerId): data is TickInput {
  return (
    isRecord(data) &&
    isCommand(data.command) &&
    Array.isArray(data.actions) &&
    data.actions.length <= MESSAGE_LIMITS.actions &&
    data.actions.every((action: unknown) => isAction(action, player))
  );
}

function isCommand(data: unknown): data is WireCommand {
  return (
    isRecord(data) &&
    isUnit(data.throttle) &&
    isUnit(data.turn) &&
    (data.aim === undefined || isPoint(data.aim)) &&
    (data.move === undefined || isPoint(data.move)) &&
    Array.isArray(data.fire) &&
    data.fire.length === 3 &&
    data.fire.every((held: unknown) => typeof held === 'boolean')
  );
}

function isAction(data: unknown, player: PlayerId): data is WireAction {
  if (!isRecord(data)) {
    return false;
  }
  switch (data.kind) {
    case 'refill':
    case 'killEnemies':
    case 'resetCover':
    case 'skipWave':
      return true;
    case 'invincible':
    case 'holdWaves':
      return typeof data.on === 'boolean';
    case 'checkpoint':
      return typeof data.keepGoing === 'boolean';
    case 'spawn':
      return isIndex(data.enemy) && isPoint(data.at) && isPoint(data.facing);
    case 'spawnAtGate':
      return isIndex(data.enemy);
    case 'pickCard':
      return data.player === player && isText(data.card);
    case 'boost':
      return data.player === player && isText(data.boost);
    case 'unlocks':
      return (
        data.player === player &&
        Array.isArray(data.weapons) &&
        data.weapons.length <= MESSAGE_LIMITS.entries &&
        data.weapons.every(isText)
      );
    case 'drive':
      return (
        data.player === player &&
        isText(data.vehicle) &&
        isRecord(data.weapons) &&
        Object.keys(data.weapons).length <= MESSAGE_LIMITS.entries &&
        Object.entries(data.weapons).every(([mount, weapon]) => isText(mount) && isText(weapon)) &&
        (data.livery === undefined || isLivery(data.livery))
      );
    case 'refit':
      return isIndex(data.vehicle) && isText(data.hardpoint) && isText(data.weapon);
    default:
      return false;
  }
}

function isLivery(data: unknown): boolean {
  return (
    isRecord(data) &&
    (data.paint === undefined || isText(data.paint)) &&
    (data.decal === undefined || isText(data.decal))
  );
}

function isRules(data: unknown): boolean {
  return (
    isRecord(data) &&
    Object.keys(data).length <= MESSAGE_LIMITS.entries &&
    Object.entries(data).every(([name, value]) => isText(name) && isText(value))
  );
}

function isRecord(data: unknown): data is Readonly<Record<string, unknown>> {
  return typeof data === 'object' && data !== null && !Array.isArray(data);
}

function isTick(data: unknown): boolean {
  return Number.isSafeInteger(data) && (data as number) >= 0;
}

function isIndex(data: unknown): boolean {
  return Number.isSafeInteger(data) && (data as number) >= 0;
}

/** A drive or turn amount: −1 to 1, with room to spare, since dropping a real one would stall the game. */
function isUnit(data: unknown): boolean {
  return typeof data === 'number' && Number.isFinite(data) && Math.abs(data) <= 1.5;
}

function isPoint(data: unknown): boolean {
  return (
    Array.isArray(data) &&
    data.length === 2 &&
    data.every(
      (n: unknown) =>
        typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= MESSAGE_LIMITS.reach,
    )
  );
}

function isText(data: unknown): data is string {
  return typeof data === 'string' && data.length <= MESSAGE_LIMITS.text;
}
