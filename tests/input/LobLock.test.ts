import { describe, expect, it } from 'vitest';
import { LOB_AIM } from '../../src/input/bindings';
import { LobLock, type LobTarget } from '../../src/input/LobLock';
import { lobFlightTime } from '../../src/sim/combat/landing';
import { degToRad } from '../../src/sim/core/angles';
import { Vec2 } from '../../src/sim/core/Vec2';

const ARC = { minRange: 8, maxRange: 35, flightTime: 1.5, flightTimeAtMax: 2.2 };
const at = (id: number, degrees: number, range: number, velocity = Vec2.ZERO): LobTarget => ({
  id,
  position: Vec2.fromHeading(degToRad(degrees)).scale(range),
  velocity,
});
const lock = (): LobLock => new LobLock(LOB_AIM);

describe('LobLock', () => {
  it('locks onto the enemy nearest the look, at its distance, and not one well off it', () => {
    const found = lock().update(0, Vec2.ZERO, [at(1, 12, 20), at(2, -5, 15)], ARC, 0.016);
    expect(found?.id).toBe(2);
    expect(found?.point.length()).toBeCloseTo(15);
    expect(lock().update(0, Vec2.ZERO, [at(1, 40, 20)], ARC, 0.016)).toBeUndefined();
  });

  it('aims where a moving enemy will be when the shell is down', () => {
    const velocity = new Vec2(4, -1);
    const target = at(1, 0, 20, velocity);
    const point = lock().update(0, Vec2.ZERO, [target], ARC, 0.016)?.point ?? Vec2.ZERO;
    const there = target.position.add(velocity.scale(lobFlightTime(ARC, point.length())));
    expect(point.distanceTo(there)).toBeLessThan(0.05);
  });

  it('keeps its enemy when another comes a little nearer the look', () => {
    const aim = lock();
    aim.update(0, Vec2.ZERO, [at(1, 5, 20), at(2, 9, 20)], ARC, 0.016);
    expect(aim.update(degToRad(9), Vec2.ZERO, [at(1, 5, 20), at(2, 9, 20)], ARC, 0.016)?.id).toBe(
      1,
    );
    expect(aim.update(degToRad(28), Vec2.ZERO, [at(1, 5, 20), at(2, 30, 20)], ARC, 0.016)?.id).toBe(
      2,
    );
  });

  it('leaves alone what the weapon could never reach', () => {
    expect(lock().update(0, Vec2.ZERO, [at(1, 0, 3)], ARC, 0.016)).toBeUndefined();
    expect(lock().update(0, Vec2.ZERO, [at(1, 0, 45)], ARC, 0.016)).toBeUndefined();
  });

  it('stops the lead where the enemy would run into something', () => {
    const wall = new Vec2(2, 20);
    const target = at(1, 0, 20, new Vec2(6, 0));
    expect(lock().update(0, Vec2.ZERO, [target], ARC, 0.016, () => wall)?.point).toBe(wall);
  });
});
