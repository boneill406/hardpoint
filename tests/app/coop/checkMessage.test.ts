import { describe, expect, it } from 'vitest';
import { checkMessage, MESSAGE_LIMITS } from '../../../src/app/coop/checkMessage';
import { COOP_SEATS } from '../../../src/app/coop/CoopLink';
import { encodeCommand, type WireAction } from '../../../src/app/coop/wire';
import { Vec2 } from '../../../src/sim/core/Vec2';

/** Every action kind, as the other page (player 2) sends it. */
const ACTIONS: readonly WireAction[] = [
  { kind: 'invincible', on: true },
  { kind: 'refill' },
  { kind: 'spawn', enemy: 2, at: [3.5, -4], facing: [0, 1] },
  { kind: 'spawnAtGate', enemy: 0 },
  { kind: 'killEnemies' },
  { kind: 'resetCover' },
  { kind: 'holdWaves', on: false },
  { kind: 'skipWave' },
  { kind: 'checkpoint', keepGoing: true },
  { kind: 'pickCard', player: 2, card: 'armor' },
  { kind: 'unlocks', player: 2, weapons: ['mortar', 'railgun'] },
  { kind: 'drive', player: 2, vehicle: 'scout', weapons: { main: 'heavy-mg' } },
  {
    kind: 'drive',
    player: 2,
    vehicle: 'scout',
    weapons: {},
    livery: { paint: 'paint-navy', decal: 'decal-star' },
  },
  { kind: 'boost', player: 2, boost: 'light-tank' },
  { kind: 'refit', vehicle: 7, hardpoint: 'turret', weapon: 'heavy-cannon' },
];

const COMMAND = encodeCommand({
  throttle: -1,
  turn: 0.4,
  aimPoint: new Vec2(12.25, -30.5),
  firePrimary: true,
  fireSecondary: false,
  fireUtility: true,
  move: new Vec2(1, 2),
});

/** As it crosses the wire: JSON and back, so only what JSON can carry. */
const wire = (message: unknown): unknown => JSON.parse(JSON.stringify(message));
const check = (message: unknown): unknown => checkMessage(wire(message), COOP_SEATS, 2);

describe('checking the other page\u2019s messages (hosting)', () => {
  it('passes everything the game sends', () => {
    const messages = [
      { type: 'input', tick: 12, input: { command: COMMAND, actions: ACTIONS } },
      { type: 'print', tick: 30, print: '41-9f3a22c1' },
      { type: 'pause', on: true },
      {
        type: 'ticks',
        from: 120,
        inputs: [
          [
            { command: COMMAND, actions: [{ kind: 'pickCard', player: 1, card: 'reload' }] },
            { command: COMMAND, actions: ACTIONS },
          ],
        ],
      },
      { type: 'hello', net: 'host', rules: { mode: 'campaign', doors: 'open' } },
    ];
    for (const message of messages) {
      expect(check(message)).toEqual(wire(message));
    }
  });

  it('drops a choice made for the other player', () => {
    for (const action of [
      { kind: 'pickCard', player: 1, card: 'armor' },
      { kind: 'boost', player: 1, boost: 'heavy-tank' },
      { kind: 'unlocks', player: 1, weapons: [] },
    ]) {
      expect(
        check({ type: 'input', tick: 1, input: { command: COMMAND, actions: [action] } }),
      ).toBe(undefined);
    }
    // In a host's batch, each seat's actions must be that seat's.
    const swapped = [
      [
        { command: COMMAND, actions: [{ kind: 'boost', player: 2, boost: 'armor' }] },
        { command: COMMAND, actions: [] },
      ],
    ];
    expect(check({ type: 'ticks', from: 0, inputs: swapped })).toBeUndefined();
  });

  it('drops what is malformed, out of range or oversized', () => {
    const input = (command: unknown, actions: unknown = []): unknown => ({
      type: 'input',
      tick: 1,
      input: { command, actions },
    });
    const bad: unknown[] = [
      null,
      'input',
      [],
      { type: 'nonsense' },
      { type: 'input', tick: -1, input: { command: COMMAND, actions: [] } },
      { type: 'input', tick: '3', input: { command: COMMAND, actions: [] } },
      input({ ...COMMAND, throttle: 50 }),
      input({ ...COMMAND, turn: null }), // NaN arrives as null
      input({ ...COMMAND, aim: [1e9, 0] }),
      input({ ...COMMAND, aim: [1] }),
      input({ ...COMMAND, fire: [true, false] }),
      input({ ...COMMAND, fire: [1, 0, 0] }),
      input(COMMAND, [{ kind: 'deleteEverything' }]),
      input(COMMAND, [{ kind: 'spawn', enemy: 1.5, at: [0, 0], facing: [0, 1] }]),
      input(
        COMMAND,
        Array.from({ length: MESSAGE_LIMITS.actions + 1 }, () => ({ kind: 'refill' })),
      ),
      input(COMMAND, [{ kind: 'boost', player: 2, boost: 'x'.repeat(MESSAGE_LIMITS.text + 1) }]),
      { type: 'pause', on: 'yes' },
      { type: 'hello', net: 'p2p', rules: {} },
      { type: 'hello', net: 'host', rules: { mode: 3 } },
      { type: 'ticks', from: 0, inputs: [[{ command: COMMAND, actions: [] }]] }, // one seat short
      {
        type: 'ticks',
        from: 0,
        inputs: Array.from({ length: MESSAGE_LIMITS.ticks + 1 }, () => []),
      },
    ];
    for (const message of bad) {
      expect(check(message), JSON.stringify(message)?.slice(0, 120)).toBeUndefined();
    }
  });
});
