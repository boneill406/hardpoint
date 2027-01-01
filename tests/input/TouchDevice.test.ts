import { describe, expect, it } from 'vitest';
import { TOUCH_STICK } from '../../src/input/bindings';
import type { PlayerIntent } from '../../src/input/PlayerIntent';
import { TouchDevice } from '../../src/input/TouchDevice';
import type { Vec2 } from '../../src/sim/core/Vec2';

const pushed = (intent: PlayerIntent): Vec2 => {
  if (intent.drive.kind !== 'direct') throw new Error('touch drives where you push');
  return intent.drive.direction;
};

function looking(): TouchDevice {
  const device = new TouchDevice();
  device.setLooking(true);
  return device;
}

describe('TouchDevice', () => {
  it('drives the way the left thumb is pushed from where it landed, up the screen being ahead', () => {
    const device = looking();
    device.press(1, 'drive', 100, 300, 0);
    expect(pushed(device.read()).length()).toBe(0);
    device.move(1, 100, 300 - TOUCH_STICK.radius / 2, 1);
    expect(pushed(device.read()).z).toBeCloseTo(0.5);
    device.move(1, 100 + TOUCH_STICK.radius, 300, 2);
    expect(pushed(device.read()).x).toBeGreaterThan(0.8);
    device.release(1);
    expect(pushed(device.read()).length()).toBe(0);
  });

  it('a stick pushed too far follows the thumb, so turning back answers at once', () => {
    const device = looking();
    device.press(1, 'drive', 100, 300, 0);
    device.move(1, 100, 100, 1);
    expect(pushed(device.read()).z).toBeCloseTo(1);
    device.move(1, 100, 100 + 2 * TOUCH_STICK.radius, 2);
    expect(pushed(device.read()).z).toBeLessThan(-0.9);
  });

  it('turns the look by how far the right thumb went since the last frame, once', () => {
    const device = looking();
    device.press(2, 'look', 600, 200, 0);
    device.move(2, 630, 190, 1);
    device.move(2, 640, 180, 2);
    expect(device.read().look?.drag).toEqual({ x: 40, y: 20 });
    expect(device.read().look?.drag?.x).toBe(0);
  });

  it('fires while a button is held, and still looks when dragged from it', () => {
    const device = looking();
    device.press(1, 'primary', 800, 330, 0);
    device.press(2, 'secondary', 700, 360, 0);
    device.move(1, 780, 330, 1);
    const intent = device.read();
    expect([intent.firePrimary, intent.fireSecondary, intent.fireUtility]).toEqual([
      true,
      true,
      false,
    ]);
    expect(intent.look?.drag?.x).toBe(-20);
    device.release(1);
    expect(device.read().firePrimary).toBe(false);
  });

  it('a tap shorter than a frame still fires once', () => {
    const device = looking();
    device.press(1, 'utility', 800, 200, 0);
    device.release(1);
    expect(device.read().fireUtility).toBe(true);
    expect(device.read().fireUtility).toBe(false);
  });

  it('a second finger on the left half does not take the stick over', () => {
    const device = looking();
    device.press(1, 'drive', 100, 300, 0);
    device.press(2, 'drive', 250, 100, 1);
    device.move(2, 300, 100, 2);
    expect(pushed(device.read()).length()).toBe(0);
  });

  it('overhead, the right thumb points the gun, which stays there once it is up', () => {
    const device = new TouchDevice();
    device.press(1, 'look', 600, 200, 0);
    device.move(1, 605, 200, 1);
    expect(device.read().aim.kind).toBe('none'); // barely moved
    device.move(1, 640, 200, 2);
    device.release(1);
    const { aim } = device.read();
    expect(aim.kind === 'direction' && aim.direction.x).toBeCloseTo(1);
  });

  it('only counts as aiming with the right thumb down', () => {
    const device = looking();
    device.press(1, 'drive', 100, 300, 0);
    expect(device.aiming).toBe(false);
    device.press(2, 'primary', 800, 330, 0);
    expect(device.aiming).toBe(true);
  });

  it('touching the screen to get the controls back does nothing else', () => {
    const device = looking();
    device.wake(50);
    expect(device.lastActivityMs).toBe(50);
    expect(device.read().firePrimary).toBe(false);
  });

  it('lets go of everything on a pause', () => {
    const device = looking();
    device.press(1, 'drive', 100, 300, 0);
    device.move(1, 100, 200, 1);
    device.press(2, 'primary', 800, 330, 1);
    device.releaseAll();
    const intent = device.read();
    expect(pushed(intent).length()).toBe(0);
    expect(intent.firePrimary).toBe(false);
  });
});
