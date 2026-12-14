import { describe, expect, it } from 'vitest';
import { PadRange } from '../../src/input/PadRange';

const DEF = { start: 8, min: 4, max: 18, step: 2 };

describe('PadRange', () => {
  it('starts at the def start', () => {
    expect(new PadRange(DEF).value).toBe(8);
  });

  it('steps once per press, not every frame it is held', () => {
    const range = new PadRange(DEF);
    expect(range.update(true, false)).toBe(true);
    expect(range.update(true, false)).toBe(false);
    expect(range.value).toBe(10);
    range.update(false, false);
    range.update(false, true);
    range.update(false, true);
    expect(range.value).toBe(8);
  });

  it('stays within min and max', () => {
    const range = new PadRange(DEF);
    for (let i = 0; i < 10; i++) {
      range.update(true, false);
      range.update(false, false);
    }
    expect(range.value).toBe(18);
    for (let i = 0; i < 10; i++) {
      range.update(false, true);
      range.update(false, false);
    }
    expect(range.value).toBe(4);
    expect(range.update(false, true)).toBe(false);
  });
});
