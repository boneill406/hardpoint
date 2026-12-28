import { describe, expect, it } from 'vitest';
import { readDebugParams } from '../../src/app/debugParams';
import {
  parseSettings,
  serializeSettings,
  settingValues,
  SETTING_NAMES,
  withSettings,
} from '../../src/app/settings';

describe('settings', () => {
  it('apply under the URL: an option the URL sets wins', () => {
    const settings = { shadows: 'off', quality: 'low', shake: 'off' };
    const debug = readDebugParams(withSettings('?shadows=on&mode=campaign', settings));
    expect(debug).toMatchObject({
      shadows: true,
      quality: 'low',
      bloom: false,
      shake: false,
      mode: 'campaign',
    });
  });

  it('read back what was saved, and drop what is not a setting or not a value it takes', () => {
    const saved = { res: '1', view: 'chase' };
    expect(parseSettings(serializeSettings(saved))).toEqual(saved);
    expect(parseSettings('{"res":"7","mode":"rooms","bloom":"off"}')).toEqual({ bloom: 'off' });
    expect(parseSettings('nope')).toEqual({});
    expect(parseSettings(null)).toEqual({});
  });

  it('every setting is an option with values to step through', () => {
    for (const name of SETTING_NAMES) {
      expect(settingValues(name).length, name).toBeGreaterThan(1);
    }
  });
});
