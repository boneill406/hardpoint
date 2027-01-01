import { DEV_PANEL_KEY, MENU_KEYS, MENU_STICK_THRESHOLD, PAD, TEST_PANEL_KEY } from './bindings';

/**
 * What menu input means (M5-4). `back` is Esc or B; `pause` is the pad's
 * Start; `any` is any press at all ("press any key / A" on the title).
 */
export type MenuAction =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'confirm'
  | 'back'
  | 'pause'
  | 'tabBefore'
  | 'tabAfter'
  /** The pad's View button, in play: overhead or chase. */
  | 'view'
  | 'any';

/** The parts of a pad the menus read, at one moment. */
export interface PadMenuSnapshot {
  readonly pressed: readonly boolean[];
  /** Left stick X: −1 left, +1 right. */
  readonly stickX: number;
  /** Left stick Y: −1 up, +1 down. */
  readonly stickY: number;
}

/** Actions for one key press (`KeyboardEvent.code`). */
export function keyMenuActions(code: string): MenuAction[] {
  if (code === DEV_PANEL_KEY || code === TEST_PANEL_KEY) {
    return []; // the panels' keys never start or steer a menu
  }
  const actions: MenuAction[] = ['any'];
  if (MENU_KEYS.up.includes(code)) actions.push('up');
  if (MENU_KEYS.down.includes(code)) actions.push('down');
  if (MENU_KEYS.left.includes(code)) actions.push('left');
  if (MENU_KEYS.right.includes(code)) actions.push('right');
  if (MENU_KEYS.confirm.includes(code)) actions.push('confirm');
  if (MENU_KEYS.back.includes(code)) actions.push('back');
  if (MENU_KEYS.tabBefore.includes(code)) actions.push('tabBefore');
  if (MENU_KEYS.tabAfter.includes(code)) actions.push('tabAfter');
  return actions;
}

type Direction = 'up' | 'down' | 'left' | 'right';

/** Where the stick is pushed (its stronger axis), once past the threshold. */
function stickDirection(pad: PadMenuSnapshot | undefined): Direction | undefined {
  if (pad === undefined) {
    return undefined;
  }
  const { stickX, stickY } = pad;
  if (Math.max(Math.abs(stickX), Math.abs(stickY)) <= MENU_STICK_THRESHOLD) {
    return undefined;
  }
  if (Math.abs(stickX) > Math.abs(stickY)) {
    return stickX < 0 ? 'left' : 'right';
  }
  return stickY < 0 ? 'up' : 'down';
}

const isSideways = (direction: Direction): boolean => direction === 'left' || direction === 'right';

/**
 * The stick's action: a new push, or a flick to the opposite side. Not a held
 * stick sliding round to the other axis, which would fire over and over when
 * held near a diagonal.
 */
function stickAction(
  prev: Direction | undefined,
  curr: Direction | undefined,
): Direction | undefined {
  const fresh = prev === undefined || (curr !== undefined && isSideways(prev) === isSideways(curr));
  return fresh && curr !== prev ? curr : undefined;
}

/**
 * Actions from a pad between two polls: only buttons that went down since
 * `prev` count, and the stick only when it crosses the threshold, so holding
 * a button or the stick doesn't repeat.
 */
export function padMenuActions(
  prev: PadMenuSnapshot | undefined,
  curr: PadMenuSnapshot,
): MenuAction[] {
  const pressedNow = (index: number): boolean =>
    curr.pressed[index] === true && prev?.pressed[index] !== true;
  const actions: MenuAction[] = [];
  if (curr.pressed.some((_, index) => pressedNow(index))) actions.push('any');
  const stick = stickAction(stickDirection(prev), stickDirection(curr));
  if (pressedNow(PAD.buttons.dpadUp) || stick === 'up') actions.push('up');
  if (pressedNow(PAD.buttons.dpadDown) || stick === 'down') actions.push('down');
  if (pressedNow(PAD.buttons.dpadLeft) || stick === 'left') actions.push('left');
  if (pressedNow(PAD.buttons.dpadRight) || stick === 'right') actions.push('right');
  if (pressedNow(PAD.buttons.a)) actions.push('confirm');
  if (pressedNow(PAD.buttons.b)) actions.push('back');
  if (pressedNow(PAD.buttons.lb)) actions.push('tabBefore');
  if (pressedNow(PAD.buttons.rb)) actions.push('tabAfter');
  if (pressedNow(PAD.buttons.start)) actions.push('pause');
  if (pressedNow(PAD.buttons.view)) actions.push('view');
  return actions;
}
