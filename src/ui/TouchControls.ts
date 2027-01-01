import { TOUCH_STICK } from '../input/bindings';
import type { TouchDevice, TouchZone } from '../input/TouchDevice';
import type { WeaponSlot } from '../sim/vehicles/VehicleDef';

const CSS = `
.touch-controls { position: fixed; inset: 0; z-index: 30; touch-action: none; user-select: none; -webkit-user-select: none; }
.touch-controls[hidden] { display: none; }
.touch-half { position: absolute; top: 0; bottom: 0; }
.touch-half.drive { left: 0; width: 42%; }
.touch-half.look { right: 0; width: 58%; }
.touch-show { transition: opacity 0.2s; }
.touch-controls.asleep .touch-show { opacity: 0; }
.touch-ring, .touch-thumb { position: absolute; border-radius: 50%; pointer-events: none; transform: translate(-50%, -50%); }
.touch-ring { width: ${2 * TOUCH_STICK.radius}px; height: ${2 * TOUCH_STICK.radius}px; box-sizing: border-box;
  border: 2px solid rgba(242, 230, 184, 0.35); background: rgba(14, 16, 15, 0.22); }
.touch-thumb { width: 46px; height: 46px; background: rgba(242, 230, 184, 0.5); }
.touch-controls button { position: absolute; display: flex; align-items: center; justify-content: center; padding: 0;
  color: #f2e6b8; font: 600 12px/1.1 ui-monospace, Menlo, monospace; touch-action: none;
  background: rgba(14, 16, 15, 0.45); border: 2px solid rgba(242, 230, 184, 0.5); border-radius: 50%; }
.touch-controls button[hidden] { display: none; }
.touch-controls button.down { background: rgba(242, 230, 184, 0.45); }
.touch-controls button img { width: 72%; height: 72%; object-fit: contain; pointer-events: none; }
.touch-controls .fire-primary { right: calc(26px + env(safe-area-inset-right)); bottom: calc(34px + env(safe-area-inset-bottom)); width: 88px; height: 88px; }
.touch-controls .fire-secondary { right: calc(128px + env(safe-area-inset-right)); bottom: calc(18px + env(safe-area-inset-bottom)); width: 66px; height: 66px; }
.touch-controls .fire-utility { right: calc(38px + env(safe-area-inset-right)); bottom: calc(136px + env(safe-area-inset-bottom)); width: 62px; height: 62px; }
.touch-controls .touch-pause, .touch-controls .touch-view { top: calc(10px + env(safe-area-inset-top)); width: 44px; height: 44px; }
.touch-controls .touch-pause { right: calc(14px + env(safe-area-inset-right)); }
.touch-controls .touch-view { right: calc(68px + env(safe-area-inset-right)); }
`;

const PAUSE_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>';
const EYE_ICON =
  '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>';

const SLOTS: readonly WeaponSlot[] = ['primary', 'secondary', 'utility'];
/** Where the stick waits with no thumb on it: px from the left and the bottom, inside the phone's rounded corner. */
const REST = { left: 104, bottom: 92 } as const;

/** A weapon on a fire button. */
export interface TouchWeapon {
  readonly name: string;
  readonly picture: string;
}

/**
 * The controls drawn on a phone's screen (mobile plan): a stick under the
 * left thumb, the rest of the screen to look around, and a button for each
 * weapon fitted. It only hands fingers to the `TouchDevice`, which makes the
 * intent. While a controller is in use it is invisible, and the first touch
 * only brings it back.
 */
export class TouchControls {
  private readonly root = document.createElement('div');
  private readonly ring = document.createElement('div');
  private readonly thumb = document.createElement('div');
  private readonly fire = new Map<WeaponSlot, HTMLButtonElement>();
  private readonly shown = new Map<WeaponSlot, string | undefined>();
  private asleep = false;

  constructor(
    parent: HTMLElement,
    private readonly device: TouchDevice,
    onPause: () => void,
    onView: () => void,
  ) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    this.root.className = 'touch-controls';
    this.root.hidden = true;
    for (const zone of ['drive', 'look'] as const) {
      const half = document.createElement('div');
      half.className = `touch-half ${zone}`;
      this.takesFingers(half, zone);
      this.root.append(half);
    }
    this.ring.className = 'touch-ring touch-show';
    this.thumb.className = 'touch-thumb touch-show';
    this.root.append(this.ring, this.thumb);
    for (const slot of SLOTS) {
      const button = this.button(`fire-${slot}`, slot);
      button.hidden = true;
      this.takesFingers(button, slot);
      this.fire.set(slot, button);
    }
    this.tap(this.button('touch-pause', 'Pause', PAUSE_ICON), onPause);
    this.tap(this.button('touch-view', 'Change view', EYE_ICON), onView);
    this.root.addEventListener('pointermove', (event) => {
      device.move(event.pointerId, event.clientX, event.clientY, event.timeStamp);
    });
    for (const type of ['pointerup', 'pointercancel'] as const) {
      this.root.addEventListener(type, (event) => device.release(event.pointerId));
    }
    window.addEventListener('blur', () => device.releaseAll());
    parent.append(this.root);
  }

  /** What each fire button fires; one with nothing fitted is hidden. */
  setWeapons(weapons: Readonly<Partial<Record<WeaponSlot, TouchWeapon>>>): void {
    for (const [slot, button] of this.fire) {
      const weapon = weapons[slot];
      if (weapon?.name === this.shown.get(slot)) {
        continue;
      }
      this.shown.set(slot, weapon?.name);
      button.hidden = weapon === undefined;
      if (weapon !== undefined) {
        const image = document.createElement('img');
        image.src = weapon.picture;
        image.alt = weapon.name;
        image.draggable = false;
        button.replaceChildren(image);
      }
    }
  }

  /** Once a frame: on screen while playing, faded out while the controller is in use. */
  update(playing: boolean, controllerInUse: boolean): void {
    if (this.root.hidden === playing) {
      this.root.hidden = !playing;
      this.device.releaseAll(); // fingers from before a pause, or still down from a menu
    }
    if (!playing) {
      return;
    }
    if (controllerInUse !== this.asleep) {
      this.asleep = controllerInUse;
      this.root.classList.toggle('asleep', controllerInUse);
    }
    const stick = this.device.stick;
    const rest = { x: REST.left, y: this.root.clientHeight - REST.bottom };
    place(this.ring, stick?.from ?? rest);
    place(this.thumb, stick?.at ?? rest);
  }

  private takesFingers(element: HTMLElement, zone: TouchZone): void {
    element.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      if (this.asleep) {
        this.device.wake(event.timeStamp);
        return;
      }
      element.setPointerCapture(event.pointerId);
      element.classList.add('down');
      this.device.press(event.pointerId, zone, event.clientX, event.clientY, event.timeStamp);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      element.addEventListener(type, () => element.classList.remove('down'));
    }
  }

  private tap(button: HTMLButtonElement, act: () => void): void {
    button.addEventListener('pointerdown', (event) => {
      if (this.asleep) {
        this.device.wake(event.timeStamp);
      } else {
        act();
      }
    });
  }

  private button(className: string, label: string, icon = ''): HTMLButtonElement {
    const button = document.createElement('button');
    button.className = `${className} touch-show`;
    button.setAttribute('aria-label', label);
    button.innerHTML = icon;
    this.root.append(button);
    return button;
  }
}

function place(element: HTMLElement, at: { readonly x: number; readonly y: number }): void {
  element.style.left = `${at.x}px`;
  element.style.top = `${at.y}px`;
}
