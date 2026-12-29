import {
  CARD_KEYS,
  CHECKPOINT_KEYS,
  KEYBOARD_BINDINGS,
  KILL_BOARD_KEY,
  LOOK_KEYBOARD_BINDINGS,
  MENU_KEYS,
  PAD,
  VIEW_KEY,
  WEAPON_PICKER_KEY,
  type PadScheme,
} from '../input/bindings';
import { padButtonName } from '../input/padButtonName';
import type { MenuContent, MenuRow, MenuTable } from '../ui/MenuScreen';

/** Keys whose `KeyboardEvent.code` isn't what is printed on them. */
const KEY_NAMES: Readonly<Record<string, string>> = {
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Escape: 'Esc',
};

const MOUSE_NAMES: Readonly<Record<number, string>> = { 0: 'Left click', 2: 'Right click' };

/** A key as printed on the keyboard: `KeyW` → W, `Digit1` → 1. */
export function keyName(code: string): string {
  return KEY_NAMES[code] ?? code.replace(/^(Key|Digit)/, '');
}

const keys = (codes: readonly string[]): string => codes.map(keyName).join(' / ');

const fire = (codes: readonly string[], buttons: readonly number[]): string =>
  [...buttons.map((button) => MOUSE_NAMES[button] ?? `Mouse ${button}`), keys(codes)].join(' / ');

/**
 * The Controls screen (garage plan step 1), from the main menu and from
 * pause: read off the bindings themselves, so it can't fall behind them.
 */
export function controlsContent(scheme: PadScheme, back: string): MenuContent {
  return {
    title: 'CONTROLS',
    tables: [keyboardTable(), padTable(scheme), viewTable()],
    items: [back],
    selected: 0,
  };
}

function keyboardTable(): MenuTable {
  const drive = LOOK_KEYBOARD_BINDINGS;
  return {
    heading: 'Keyboard and mouse',
    rows: [
      ['Forward / reverse', keys([...drive.forward, ...drive.back])],
      ['Turn', keys([...drive.left, ...drive.right])],
      ['Primary weapon', fire(drive.firePrimary, drive.mousePrimary)],
      ['Secondary weapon', fire(drive.fireSecondary, drive.mouseSecondary)],
      ['Utility', keys(drive.fireUtility)],
      ['Pause', keys(MENU_KEYS.back)],
      ['Kills (hold)', keys([KILL_BOARD_KEY])],
      ['Swap weapons, once unlocked', keys([WEAPON_PICKER_KEY])],
      ['Pick a card', keys(CARD_KEYS)],
      ['Checkpoint: go on / end', keys([CHECKPOINT_KEYS.keepGoing, CHECKPOINT_KEYS.end])],
    ],
  };
}

function viewTable(): MenuTable {
  const { look } = LOOK_KEYBOARD_BINDINGS;
  const arrows = [KEYBOARD_BINDINGS.forward, KEYBOARD_BINDINGS.back].concat([
    KEYBOARD_BINDINGS.left,
    KEYBOARD_BINDINGS.right,
  ]);
  const drivesOverhead = arrows.flat().filter((code) => code.startsWith('Arrow'));
  const lookRows: MenuRow[] =
    look === undefined
      ? []
      : [
          ['Chase: look left / right', `Mouse, or ${keys([...look.left, ...look.right])}`],
          ['Chase: lob farther / nearer', `Mouse, or ${keys([...look.farther, ...look.nearer])}`],
        ];
  return {
    heading: 'Views',
    rows: [
      ['Chase or overhead', keys([VIEW_KEY])],
      ...lookRows,
      ['Overhead: aim', 'Mouse'],
      ['Overhead: also drive', keys(drivesOverhead)],
    ],
  };
}

function padTable(scheme: PadScheme): MenuTable {
  return {
    heading: 'Xbox controller',
    rows: [
      ...padDriving(scheme),
      ['Aim', 'Right stick'],
      ['Primary weapon', padButtonName(scheme.firePrimary)],
      ['Secondary weapon', padButtonName(scheme.fireSecondary)],
      ['Utility', padButtonName(scheme.fireUtility)],
      ['Lob farther / nearer', 'D-pad ↑ / ↓'],
      ['Pause', padButtonName(PAD.buttons.start)],
    ],
  };
}

function padDriving(scheme: PadScheme): MenuRow[] {
  switch (scheme.drive) {
    case 'triggers':
      return [
        [
          'Forward / reverse',
          `${padButtonName(PAD.buttons.rt)} / ${padButtonName(PAD.buttons.lt)}`,
        ],
        ['Turn', 'Left stick'],
      ];
    case 'tank':
      return [['Drive and turn', 'Left stick']];
    case 'direct':
      return [['Drive where you point', 'Left stick']];
  }
}
