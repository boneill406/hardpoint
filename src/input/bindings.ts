// Control bindings as data (M2 plan D6). Changing a binding means editing a
// line here; nothing else in the game refers to specific keys or buttons.

/** Keyboard actions → `KeyboardEvent.code` values (physical keys, so layout-independent). */
export interface KeyboardBindings {
  readonly forward: readonly string[];
  readonly back: readonly string[];
  readonly left: readonly string[];
  readonly right: readonly string[];
  readonly firePrimary: readonly string[];
  readonly fireSecondary: readonly string[];
  /** Deployables (walker spike: mines). */
  readonly fireUtility: readonly string[];
  /** `MouseEvent.button` values: 0 = left, 2 = right. */
  readonly mousePrimary: readonly number[];
  readonly mouseSecondary: readonly number[];
  /** Looking around, in the chase and first-person views only. */
  readonly look?: {
    readonly left: readonly string[];
    readonly right: readonly string[];
    readonly farther: readonly string[];
    readonly nearer: readonly string[];
  };
}

export const KEYBOARD_BINDINGS: KeyboardBindings = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  firePrimary: ['Space'],
  fireSecondary: ['KeyF'],
  // G as well: on foot, a grenade (P3).
  fireUtility: ['KeyE', 'KeyG'],
  mousePrimary: [0],
  mouseSecondary: [2],
};

/** Chase and first-person views (spike, Brendan): WASD drives, the arrows look around and set the lob distance. */
export const LOOK_KEYBOARD_BINDINGS: KeyboardBindings = {
  ...KEYBOARD_BINDINGS,
  forward: ['KeyW'],
  back: ['KeyS'],
  left: ['KeyA'],
  right: ['KeyD'],
  look: {
    left: ['ArrowLeft'],
    right: ['ArrowRight'],
    farther: ['ArrowUp'],
    nearer: ['ArrowDown'],
  },
};

/** Look speeds: a tap nudges the aim, holding swings it. */
export const LOOK_AIM = {
  slowTurn: 0.5,
  fastTurn: 2.6,
  rampSeconds: 0.4,
  stick: { curve: 1.6 },
  drag: { turn: 0.0065, range: 0.06 },
  rangeRate: 9,
  pointer: { still: 0.06, full: 0.8, curve: 1.6 },
} as const;

/** Lobbing in the chase and first-person views (`LobAim`). First guesses: wide enough to only point roughly. */
export const LOB_AIM = {
  cone: (14 * Math.PI) / 180,
  keepCone: (20 * Math.PI) / 180,
  slack: 3,
  steady: 0.25,
  aligned: (4 * Math.PI) / 180,
  patience: 0.3,
} as const;

/** Switches between the overhead and chase views. */
export const VIEW_KEY = 'KeyV';

/** On foot: pick a weapon, in the order of `SOLDIER_KITS`. */
export const KIT_KEYS: readonly string[] = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'];

/**
 * Indices in the browser's "standard" gamepad mapping (an Xbox pad reports it).
 * https://w3c.github.io/gamepad/#remapping
 */
export const PAD = {
  axes: { leftX: 0, leftY: 1, rightX: 2, rightY: 3 },
  buttons: {
    a: 0,
    b: 1,
    x: 2,
    lb: 4,
    rb: 5,
    lt: 6,
    rt: 7,
    /** The two squares left of the Xbox button. */
    view: 8,
    start: 9,
    dpadUp: 12,
    dpadDown: 13,
    dpadLeft: 14,
    dpadRight: 15,
  },
} as const;

export type PadSchemeName = 'tank' | 'direct' | 'triggers';

/**
 * A gamepad control scheme, chosen with `?pad=` so schemes can be compared in
 * play. `drive` picks how the sticks/triggers drive; fire buttons are indices
 * into `Gamepad.buttons`. The right stick always aims.
 */
export interface PadScheme {
  /**
   * `tank`: left stick Y = throttle, X = turn (GDD §3).
   * `direct`: left stick points where to go; the tank turns toward it and drives.
   * `triggers`: RT = forward, LT = reverse (analog), left stick X = turn.
   */
  readonly drive: PadSchemeName;
  readonly firePrimary: number;
  readonly fireSecondary: number;
  /** Deployables (walker spike: mines). */
  readonly fireUtility: number;
}

export const PAD_SCHEMES: Readonly<Record<PadSchemeName, PadScheme>> = {
  tank: {
    drive: 'tank',
    firePrimary: PAD.buttons.rt,
    fireSecondary: PAD.buttons.lt,
    fireUtility: PAD.buttons.x,
  },
  direct: {
    drive: 'direct',
    firePrimary: PAD.buttons.rt,
    fireSecondary: PAD.buttons.lt,
    fireUtility: PAD.buttons.x,
  },
  triggers: {
    drive: 'triggers',
    firePrimary: PAD.buttons.rb,
    fireSecondary: PAD.buttons.lb,
    fireUtility: PAD.buttons.x,
  },
};

/**
 * Walker spike: twin-stick. Left stick walks that way (`direct`), right stick
 * aims, and each trigger fires its own arm (RT right-arm chain gun, LT left-arm
 * missiles). Used whatever `?pad=` says when `?chassis=walker`.
 */
export const WALKER_PAD_SCHEME: PadScheme = {
  drive: 'direct',
  firePrimary: PAD.buttons.rt,
  fireSecondary: PAD.buttons.lt,
  fireUtility: PAD.buttons.x,
};

/** Stick input inside this radius counts as zero (worn sticks rest slightly off-center). */
export const STICK_DEADZONE = 0.15;
/** A trigger counts as pressed (for firing) beyond this value. */
export const TRIGGER_THRESHOLD = 0.5;

/**
 * Menu keys (M5-4): `KeyboardEvent.code` values. `back` also pauses and resumes
 * during play. P is there because browsers reserve Esc to leave fullscreen
 * (Safari can't be stopped), so Esc pauses *and* exits fullscreen (M5-4b).
 */
export interface MenuKeyBindings {
  readonly up: readonly string[];
  readonly down: readonly string[];
  readonly left: readonly string[];
  readonly right: readonly string[];
  readonly confirm: readonly string[];
  readonly back: readonly string[];
  /** Q / E: a menu's tabs. */
  readonly tabBefore: readonly string[];
  readonly tabAfter: readonly string[];
}

export const MENU_KEYS: MenuKeyBindings = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  confirm: ['Enter', 'Space'],
  back: ['Escape', 'KeyP'],
  tabBefore: ['KeyQ'],
  tabAfter: ['KeyE'],
};

/** The left stick moves the menu highlight once it passes this (then must return first). */
export const MENU_STICK_THRESHOLD = 0.5;

/**
 * Right-stick aim (M5-7, Brendan: "aiming is hard with the right joystick").
 * The aim only follows the stick once it is pushed past `followFrom` (so the
 * stick springing back to center doesn't flick it), and then swings toward the
 * stick's direction at up to `turnRate` rad/s × how far it's pushed (lower
 * sensitivity; small pushes are fine control). Below `followFrom` the aim holds.
 */
export const STICK_AIM = { followFrom: 0.5, turnRate: 3 } as const;

/**
 * Controller aim assist (M5-8): a visible enemy within `cone` rad of the aim
 * and `range` u pulls it at up to `pullRate` rad/s (the stick turns at 3, so
 * you can always pull away). `?assist=off` turns it off.
 */
export const AIM_ASSIST = { cone: (8 * Math.PI) / 180, range: 22, pullRate: 1 } as const;

/**
 * The on-screen stick (mobile plan): `radius` px is a full push; past it the
 * stick's middle follows the thumb, so turning back is felt at once. In the
 * overhead view the right thumb points the gun once `aimFrom` px from where
 * it came down.
 */
export const TOUCH_STICK = { radius: 52, deadzone: 0.16, aimFrom: 14 } as const;

/** Aim assist for a thumb in the chase view (mobile plan P5): only while the right thumb is down. */
export const TOUCH_ASSIST = { cone: (7 * Math.PI) / 180, range: 24, pullRate: 0.7 } as const;

/**
 * The pad's aim range when nothing is locked (P6, Brendan): starts at 8 u (the
 * old fixed distance), 4–18 u, D-pad up/down in 2 u steps.
 */
export const PAD_RANGE = { start: 8, min: 4, max: 18, step: 2 } as const;

/** Opens and closes the dev panel (the key left of 1). Never counts as "press any key". */
export const DEV_PANEL_KEY = 'Backquote';

/** Opens and closes the playtest panel (`ui/TestPanel`). Never counts as "press any key". */
export const TEST_PANEL_KEY = 'KeyT';

/** Opens the debug weapon picker (walker spike): swap the player's two weapons mid-run. */
export const WEAPON_PICKER_KEY = 'KeyL';

/** Held: the kill board, each player's kills by kind of enemy (`ui/KillBoard`). */
export const KILL_BOARD_KEY = 'Tab';

/** An endless run's checkpoint (`ui/CheckpointPrompt`): keep going, or end the run a victory. */
export const CHECKPOINT_KEYS = { keepGoing: 'Enter', end: 'Backspace' } as const;

/** A campaign room held (`ui/CardPick`): the first, second and third card. */
export const CARD_KEYS = ['Digit1', 'Digit2', 'Digit3'] as const;
