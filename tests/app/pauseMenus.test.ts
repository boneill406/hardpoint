import { describe, expect, it } from 'vitest';
import { LIVE_SETTINGS, PauseMenus } from '../../src/app/pauseMenus';
import { SETTING_NAMES } from '../../src/app/settings';
import { PAD_SCHEMES } from '../../src/input/bindings';

const ON = { shake: true, hitstop: true, assist: true };
const menusFor = (coop = false): PauseMenus =>
  new PauseMenus({ scheme: () => PAD_SCHEMES.triggers, coop }, ON);

function open(menus: PauseMenus, item: string): void {
  menus.choose(menus.content().items.indexOf(item));
}

describe('PauseMenus', () => {
  it('opens on Resume, with the settings, the crosshair and the controls before leaving', () => {
    const menus = menusFor();
    expect(menus.content().items).toEqual([
      'Resume',
      'Restart',
      'Settings',
      'Crosshair',
      'Controls',
      'Title',
    ]);
    expect(menus.content().selected).toBe(0);
    expect(menus.choose(0)).toEqual({ kind: 'resume' });
    expect(menus.choose(1)).toEqual({ kind: 'restart' });
    expect(menus.choose(5)).toEqual({ kind: 'title' });
  });

  it('a setting stepped asks for the change and shows its new value', () => {
    const menus = menusFor();
    open(menus, 'Settings');
    expect(menus.step(0)).toEqual({ kind: 'setting', name: 'shake', on: false });
    expect(menus.content().items[0]).toEqual({ label: 'Shake', value: 'off' });
    expect(menus.step(0)).toEqual({ kind: 'setting', name: 'shake', on: true });
    expect(menus.step(3)).toEqual({ kind: 'none' }); // Back
  });

  it('every one of its settings is one the main menu saves too', () => {
    for (const name of LIVE_SETTINGS) {
      expect(SETTING_NAMES).toContain(name);
    }
  });

  it('Esc goes back a screen, and from the first one plays on', () => {
    const menus = menusFor();
    open(menus, 'Crosshair');
    expect(menus.editingCrosshair).toBe(true);
    expect(menus.back()).toEqual({ kind: 'none' });
    expect(menus.editingCrosshair).toBe(false);
    expect(menus.content().title).toBe('PAUSED');
    expect(menus.back()).toEqual({ kind: 'resume' });
  });

  it('co-op leaves for the lobby and offers no hit-stop', () => {
    const menus = menusFor(true);
    expect(menus.content().items.at(-1)).toBe('Lobby');
    open(menus, 'Settings');
    expect(menus.content().items).toEqual([
      { label: 'Shake', value: 'on' },
      { label: 'Aim assist', value: 'on' },
      'Back',
    ]);
    expect(menus.step(1)).toEqual({ kind: 'setting', name: 'assist', on: false });
  });
});
