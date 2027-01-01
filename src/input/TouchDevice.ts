import { Vec2 } from '../sim/core/Vec2';
import type { WeaponSlot } from '../sim/vehicles/VehicleDef';
import { TOUCH_STICK } from './bindings';
import type { InputDevice } from './InputDevice';
import type { AimIntent, DriveIntent, PlayerIntent } from './PlayerIntent';

/** What a finger came down on: the left half (drive), the right half (look), or a fire button. */
export type TouchZone = 'drive' | 'look' | WeaponSlot;

interface Point {
  readonly x: number;
  readonly y: number;
}

interface Finger {
  readonly zone: TouchZone;
  /** Where it came down; the drive stick's middle follows the thumb once it is fully pushed. */
  from: Point;
  at: Point;
}

/**
 * A touch screen (mobile plan): the left thumb is a stick wherever it lands,
 * the right one drags to look, and a fire button does both. Told of fingers
 * by `ui/TouchControls`; holds no DOM, so it's unit-tested.
 */
export class TouchDevice implements InputDevice {
  readonly name = 'touch';
  private activityMs = Number.NEGATIVE_INFINITY;
  private readonly fingers = new Map<number, Finger>();
  /** Pressed since the last read, even if already let go: a quick tap still fires. */
  private readonly tapped = new Set<TouchZone>();
  /** How far the look has been dragged since the last read (px, screen axes). */
  private dragged: Point = { x: 0, y: 0 };
  private looking = false;
  /** Overhead: where the gun was last pointed, held once the thumb is up. */
  private aim: Vec2 | undefined;

  get lastActivityMs(): number {
    return this.activityMs;
  }

  /** The stick as it should be drawn: its middle and the thumb (px); undefined with no thumb on it. */
  get stick(): { readonly from: Point; readonly at: Point } | undefined {
    return [...this.fingers.values()].find(({ zone }) => zone === 'drive');
  }

  /** Whether the right thumb is down: aim assist only helps a thumb that is aiming. */
  get aiming(): boolean {
    return [...this.fingers.values()].some(({ zone }) => zone !== 'drive');
  }

  /** Chase and first person: drags turn the view. Overhead, they point the gun. */
  setLooking(looking: boolean): void {
    this.looking = looking;
    this.aim = undefined;
  }

  /** The screen was touched while the pad was in use: the touch controls are back, and nothing else. */
  wake(nowMs: number): void {
    this.activityMs = nowMs;
  }

  press(id: number, zone: TouchZone, x: number, y: number, nowMs: number): void {
    this.activityMs = nowMs;
    if (zone === 'drive' && this.stick !== undefined) {
      return; // one thumb drives; a palm or a second finger doesn't take over
    }
    this.fingers.set(id, { zone, from: { x, y }, at: { x, y } });
    this.tapped.add(zone);
  }

  move(id: number, x: number, y: number, nowMs: number): void {
    const finger = this.fingers.get(id);
    if (finger === undefined) {
      return;
    }
    this.activityMs = nowMs;
    if (finger.zone === 'drive') {
      finger.from = trailing(finger.from, { x, y }, TOUCH_STICK.radius);
    } else {
      this.dragged = {
        x: this.dragged.x + x - finger.at.x,
        y: this.dragged.y + y - finger.at.y,
      };
    }
    finger.at = { x, y };
    this.pointGun(finger);
  }

  release(id: number): void {
    this.fingers.delete(id);
  }

  /** Every finger up: paused, or the page left. */
  releaseAll(): void {
    this.fingers.clear();
    this.tapped.clear();
    this.dragged = { x: 0, y: 0 };
  }

  /** Aim assist overhead: turns the held aim by `radians`; returns it. */
  nudgeAim(radians: number): Vec2 | undefined {
    this.aim = this.aim && Vec2.fromHeading(this.aim.heading() + radians);
    return this.aim;
  }

  read(): PlayerIntent {
    const held = new Set<TouchZone>(this.tapped);
    for (const { zone } of this.fingers.values()) {
      held.add(zone);
    }
    const aim: AimIntent =
      this.looking || this.aim === undefined
        ? { kind: 'none' }
        : { kind: 'direction', direction: this.aim };
    const intent: PlayerIntent = {
      drive: this.drive(),
      aim,
      firePrimary: held.has('primary'),
      fireSecondary: held.has('secondary'),
      fireUtility: held.has('utility'),
      look: {
        turn: 0,
        range: 0,
        pointer: undefined,
        drag: { x: this.dragged.x, y: -this.dragged.y },
      },
    };
    this.tapped.clear();
    this.dragged = { x: 0, y: 0 };
    return intent;
  }

  dispose(): void {
    this.releaseAll();
  }

  /** Where the left thumb pushes, up the screen being ahead (+z). */
  private drive(): DriveIntent {
    const { stick } = this;
    const push =
      stick === undefined
        ? Vec2.ZERO
        : new Vec2(stick.at.x - stick.from.x, stick.from.y - stick.at.y).scale(
            1 / TOUCH_STICK.radius,
          );
    const direction = push.length() < TOUCH_STICK.deadzone ? Vec2.ZERO : push;
    return { kind: 'direct', direction, backsUp: true };
  }

  /** Overhead: the gun points the way the thumb has gone from where it came down. */
  private pointGun({ zone, from, at }: Finger): void {
    const way = new Vec2(at.x - from.x, from.y - at.y);
    if (!this.looking && zone !== 'drive' && way.length() >= TOUCH_STICK.aimFrom) {
      this.aim = way.normalize();
    }
  }
}

/** `from`, pulled along so it is never more than `reach` from `at`. */
function trailing(from: Point, at: Point, reach: number): Point {
  const away = Math.hypot(at.x - from.x, at.y - from.y);
  if (away <= reach) {
    return from;
  }
  const keep = reach / away;
  return { x: at.x + (from.x - at.x) * keep, y: at.y + (from.y - at.y) * keep };
}
