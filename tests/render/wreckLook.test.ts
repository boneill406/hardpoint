import { describe, expect, it } from 'vitest';
import {
  charred,
  DIE_DOWN,
  WRECK_LOOK,
  wreckFire,
  wreckJitter,
  wreckSink,
  wreckSmoke,
} from '../../src/render/views/wreck/wreckLook';

describe('wreckLook (wrecks plan W2)', () => {
  it('burns fully at first, dies down over its last seconds, then is out for good', () => {
    const { burns } = WRECK_LOOK.fire.brewedUp;
    expect(wreckFire(0)).toBe(1);
    expect(wreckFire(burns - DIE_DOWN - 0.01)).toBe(1);
    const dying = wreckFire(burns - DIE_DOWN / 2);
    expect(dying).toBeGreaterThan(0);
    expect(dying).toBeLessThan(1);
    expect(wreckFire(burns)).toBe(0);
    expect(wreckFire(600)).toBe(0);
  });

  it('a tank knocked out burns small and short, one brewed up longest (W3)', () => {
    const { knockedOut, brewedUp } = WRECK_LOOK.fire;
    expect(wreckFire(0, 'knockedOut')).toBeLessThan(wreckFire(0, 'brewedUp'));
    expect(knockedOut.burns).toBeLessThan(brewedUp.burns);
    expect(wreckFire(knockedOut.burns + 0.1, 'knockedOut')).toBe(0);
    expect(wreckFire(knockedOut.burns + 0.1, 'brewedUp')).toBe(1);
  });

  it('smokes thick and black, then thin, then a little for as long as it stands', () => {
    const early = wreckSmoke(1);
    const later = wreckSmoke(40);
    const always = wreckSmoke(3600);
    expect(early.heavy).toBe(true);
    expect(later.heavy).toBe(false);
    expect(always.heavy).toBe(false);
    expect(early.perSecond).toBeGreaterThan(later.perSecond);
    expect(later.perSecond).toBeGreaterThan(always.perSecond);
    expect(always.perSecond).toBeGreaterThan(0);
  });

  it('burnt out, it sinks all the way into the floor by the end of its time, easing in', () => {
    const { seconds, depth } = WRECK_LOOK.sink;
    expect(wreckSink(0)).toBe(0);
    expect(wreckSink(seconds / 2)).toBeLessThan(depth / 2);
    expect(wreckSink(seconds)).toBe(depth);
    expect(wreckSink(seconds * 2)).toBe(depth);
  });

  it('charred colors are dark, keep a hint of their own, and two paints stay apart', () => {
    const green = charred([0.3, 0.42, 0.2]);
    const tan = charred([0.6, 0.5, 0.32]);
    for (const value of [...green, ...tan]) {
      expect(value).toBeLessThan(0.17);
    }
    expect(green[1]).toBeGreaterThan(green[0]);
    expect(tan[0]).toBeGreaterThan(green[0]);
  });

  it("each wreck's differences come from its vehicle's id: within ±1, the same every time", () => {
    const values = Array.from({ length: 50 }, (_, id) => wreckJitter(id + 1, 1));
    expect(values.every((value) => value >= -1 && value <= 1)).toBe(true);
    expect(new Set(values.map((value) => value.toFixed(3))).size).toBeGreaterThan(40);
    expect(wreckJitter(7, 2)).toBe(wreckJitter(7, 2));
    expect(wreckJitter(7, 2)).not.toBe(wreckJitter(7, 3));
  });
});
