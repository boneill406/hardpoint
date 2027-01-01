import type { Vec2 } from '../sim/core/Vec2';

/**
 * How the player wants to drive. Most schemes give throttle and turn directly;
 * the `direct` gamepad scheme gives a world direction to head in, which
 * `intentToCommand` turns into throttle and turn using the tank's heading.
 */
export type DriveIntent =
  | { readonly kind: 'tank'; readonly throttle: number; readonly turn: number }
  /** `direction` is a world-space vector; its length (0..1) is how hard to drive. */
  | {
      readonly kind: 'direct';
      readonly direction: Vec2;
      /** Pushed well behind the hull, back up rather than turn round (the touch stick). */
      readonly backsUp?: boolean;
    };

/** Where the player wants the turret to point. `none` keeps the previous aim. */
export type AimIntent =
  | { readonly kind: 'point'; readonly point: Vec2 }
  /**
   * A world-space direction from the tank (gamepad right stick), aimed
   * `distance` u out (the pad's range, P6; a fixed 8 u if left out).
   */
  | { readonly kind: 'direction'; readonly direction: Vec2; readonly distance?: number }
  | { readonly kind: 'none' };

/** Looking around in the chase and first-person views (spike, `LookAim`). */
export interface LookIntent {
  /** Arrow keys: -1 left … 1 right. */
  readonly turn: number;
  /** Arrow keys: -1 nearer … 1 farther, for lobbed shots. */
  readonly range: number;
  /**
   * Where the cursor is from the middle of the screen, -1 … 1 (right and up
   * positive); undefined while the arrow keys are in charge.
   */
  readonly pointer: { readonly x: number; readonly y: number } | undefined;
  /** The pad's right stick, sideways: -1 left … 1 right, how hard it is pushed; undefined from the keyboard and mouse. */
  readonly stick?: number;
  /** A finger's travel since the last frame (px, right and up positive): the look turns with it. */
  readonly drag?: { readonly x: number; readonly y: number };
}

/**
 * What one input device says the player wants this frame (architecture.md §7).
 * Keyboard/mouse and gamepad both produce this, so nothing downstream knows
 * which device is in use. Lives outside the sim: `intentToCommand` turns it into
 * the sim's `VehicleCommand`.
 */
export interface PlayerIntent {
  readonly drive: DriveIntent;
  readonly aim: AimIntent;
  readonly firePrimary: boolean;
  readonly fireSecondary: boolean;
  /** The utility trigger (walker spike: deployables, the mine layer). */
  readonly fireUtility: boolean;
  /** D-pad up / down held (pad only): step the aim range (P6, `PadRange`). */
  readonly rangeUp?: boolean;
  readonly rangeDown?: boolean;
  /** For the chase and first-person views: from the keyboard and mouse only in them, from the pad always. */
  readonly look?: LookIntent;
}

export const NO_INTENT: PlayerIntent = {
  drive: { kind: 'tank', throttle: 0, turn: 0 },
  aim: { kind: 'none' },
  firePrimary: false,
  fireSecondary: false,
  fireUtility: false,
};

/** True if the intent asks for anything; used to decide which device the player is using. */
export function hasInput(intent: PlayerIntent): boolean {
  const { drive } = intent;
  const driving =
    drive.kind === 'tank'
      ? drive.throttle !== 0 || drive.turn !== 0
      : drive.direction.length() !== 0;
  return (
    driving ||
    intent.aim.kind !== 'none' ||
    intent.firePrimary ||
    intent.fireSecondary ||
    intent.fireUtility
  );
}
