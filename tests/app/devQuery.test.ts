import { describe, expect, it } from 'vitest';
import { DEBUG_PARAM_SPECS } from '../../src/app/debugParams';
import { currentDevValues, devQuery } from '../../src/app/devQuery';

describe('devQuery', () => {
  it('is empty when everything is at its default', () => {
    expect(devQuery(currentDevValues('', DEBUG_PARAM_SPECS), DEBUG_PARAM_SPECS)).toBe('');
  });

  it('lists only changed options, in the panel order', () => {
    const values = { ...currentDevValues('', DEBUG_PARAM_SPECS), bloom: 'off', mode: 'sandbox' };
    expect(devQuery(values, DEBUG_PARAM_SPECS)).toBe('?mode=sandbox&bloom=off');
  });

  it('drops blank choices and trims text', () => {
    const values = { ...currentDevValues('', DEBUG_PARAM_SPECS), fps: '', seed: ' 42 ' };
    expect(devQuery(values, DEBUG_PARAM_SPECS)).toBe('?seed=42');
  });
});

describe('currentDevValues', () => {
  it('reads the URL, falling back to defaults', () => {
    const values = currentDevValues('?shake=off&wave=3', DEBUG_PARAM_SPECS);
    expect(values.shake).toBe('off');
    expect(values.wave).toBe('3');
    expect(values.bloom).toBe('on');
  });
});
