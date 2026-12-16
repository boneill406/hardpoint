import { describe, expect, it } from 'vitest';
import { PAD } from '../../src/input/bindings';
import { padButtonName } from '../../src/input/padButtonName';

describe('padButtonName', () => {
  it('names the fire buttons as printed on an Xbox pad', () => {
    expect(padButtonName(PAD.buttons.rt)).toBe('RT');
    expect(padButtonName(PAD.buttons.lb)).toBe('LB');
    expect(padButtonName(PAD.buttons.x)).toBe('X');
  });

  it('falls back to the index for a button with no name', () => {
    expect(padButtonName(16)).toBe('B16');
  });
});
