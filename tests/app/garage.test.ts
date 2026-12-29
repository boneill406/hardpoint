import { describe, expect, it } from 'vitest';
import { NEW_GARAGE, parseGarage, serializeGarage, withLoadout } from '../../src/app/garage';

describe('garage', () => {
  it('keeps the weapons fitted to each vehicle between visits', () => {
    const tank = withLoadout(NEW_GARAGE, 'tank', { primary: 'laser' });
    const both = withLoadout(tank, 'walker', { secondary: 'machine-gun' });
    expect(parseGarage(serializeGarage(both)).vehicle).toBe('walker');
    expect(parseGarage(serializeGarage(both)).loadouts).toEqual({
      tank: { primary: 'laser' },
      walker: { secondary: 'machine-gun' },
    });
  });

  it('leaves out weapons the game no longer has, and anything unreadable', () => {
    const text = JSON.stringify({
      loadouts: { tank: { primary: 'gone', hull: 'laser' }, heavy: 3 },
    });
    expect(parseGarage(text).loadouts).toEqual({ tank: {}, heavy: {} });
    for (const bad of [null, 'not json', '7', '{"loadouts":null}']) {
      expect(parseGarage(bad)).toEqual(NEW_GARAGE);
    }
  });
});
