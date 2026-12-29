import { STICK_AIM, type PadScheme } from './bindings';
import { gamepadIntent } from './gamepadMapping';
import type { InputDevice } from './InputDevice';
import { hasInput, NO_INTENT, type PlayerIntent } from './PlayerIntent';
import { StickAim } from './StickAim';
import { Vec2 } from '../sim/core/Vec2';

/**
 * Xbox (or any "standard" mapping) gamepad, polled each frame (architecture.md
 * §7). Browsers only expose a pad after a button press, so it appears the first
 * time you press something. Uses the first connected pad.
 */
export class GamepadDevice implements InputDevice {
  readonly name = 'gamepad';
  private activityMs = Number.NEGATIVE_INFINITY;
  private readonly aim = new StickAim(STICK_AIM);
  private lastReadMs: number | undefined;

  /** `scheme` is asked for each frame: a walker drives by another than a tank. */
  constructor(private readonly scheme: () => PadScheme) {}

  get lastActivityMs(): number {
    return this.activityMs;
  }

  read(nowMs: number): PlayerIntent {
    const pad = navigator.getGamepads().find((candidate) => candidate?.connected === true);
    if (pad === undefined || pad === null) {
      return NO_INTENT;
    }
    const raw = gamepadIntent(
      { axes: pad.axes, buttons: pad.buttons.map((button) => button.value) },
      this.scheme(),
    );
    // Activity from the raw sticks, so a held aim doesn't keep the pad "in use" forever.
    if (hasInput(raw)) {
      this.activityMs = nowMs;
    }
    const seconds = this.lastReadMs === undefined ? 0 : (nowMs - this.lastReadMs) / 1000;
    this.lastReadMs = nowMs;
    const stick = raw.aim.kind === 'direction' ? raw.aim.direction : Vec2.ZERO;
    const direction = this.aim.update(stick, seconds);
    return {
      ...raw,
      aim: direction === undefined ? { kind: 'none' } : { kind: 'direction', direction },
    };
  }

  /** Aim assist (M5-8): turn the held stick aim by `radians`; returns the new aim direction. */
  nudgeAim(radians: number): Vec2 | undefined {
    return this.aim.nudge(radians);
  }

  dispose(): void {
    // Polled, no listeners to remove.
  }
}
