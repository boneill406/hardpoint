import { describe, expect, it } from 'vitest';
import { currentDevValues } from '../../src/app/devQuery';
import { DEBUG_PARAM_SPECS } from '../../src/app/debugParams';
import { MODE_ENTRIES, TitleMenus } from '../../src/app/titleMenus';

const menusFor = (search: string): TitleMenus =>
  new TitleMenus(currentDevValues(search, DEBUG_PARAM_SPECS));

const indexOf = (name: string): number => MODE_ENTRIES.findIndex((entry) => entry.name === name);

describe('title menus', () => {
  it('Play lists every mode; a mode shows its own options, then Start, highlighted first', () => {
    const menus = menusFor('');
    expect(menus.content().items).toEqual(['Play', 'Store', 'Settings']);
    menus.choose(0);
    expect(menus.content().items).toEqual([...MODE_ENTRIES.map((entry) => entry.name), 'Back']);
    menus.choose(indexOf('Campaign'));
    const setup = menus.content();
    expect(setup.title).toBe('CAMPAIGN');
    expect(setup.items).toEqual([
      { label: 'Doors', value: 'shut' },
      { label: 'Allies', value: 'on' },
      'Start',
      'Back',
    ]);
    expect(setup.selected).toBe(2);
    menus.step(0, 1);
    expect(menus.content(0).selected).toBe(0); // the highlight stays on the row changed
  });

  it('Start gives the query for the match: the mode, its options as chosen, dev options kept', () => {
    const menus = menusFor('?invincible=on&arsenal=on');
    menus.choose(0);
    menus.choose(indexOf('Campaign'));
    menus.step(0, 1); // doors: shut → open
    menus.step(1, 1); // allies: on → off
    expect(menus.choose(2)).toEqual({
      kind: 'start',
      query: '?mode=campaign&doors=open&invincible=on&allies=off',
    });
  });

  it('turns the playground on for the sandbox, off for the rest, and drives the tank outside the sandbox', () => {
    const sandbox = menusFor('?chassis=heavy');
    sandbox.choose(0);
    sandbox.choose(indexOf('Sandbox'));
    const options = MODE_ENTRIES[indexOf('Sandbox')]?.options.length ?? 0;
    const started = sandbox.choose(options);
    expect(started.kind === 'start' && started.query).toContain('arsenal=on');
    expect(started.kind === 'start' && started.query).toContain('chassis=heavy');
    const waves = menusFor('?mode=sandbox&arsenal=on&chassis=heavy');
    waves.choose(0);
    waves.choose(indexOf('Wave survival'));
    expect(waves.choose(2)).toEqual({ kind: 'start', query: '' });
  });

  it('Back goes a screen up, and Store asks for the store', () => {
    const menus = menusFor('');
    expect(menus.back()).toBeUndefined();
    menus.choose(0);
    menus.choose(indexOf('Rooms'));
    expect(menus.back()).toEqual({ kind: 'none' });
    expect(menus.content().title).toBe('PLAY');
    menus.back();
    expect(menus.choose(1)).toEqual({ kind: 'store' });
  });

  it('Settings steps each setting from what was saved, and on leaving hands back the changes to save', () => {
    const menus = new TitleMenus(currentDevValues('', DEBUG_PARAM_SPECS), { shadows: 'off' });
    menus.choose(2);
    const items = menus.content().items;
    expect(items[2]).toEqual({ label: 'Shadows', value: 'off' });
    expect(items.at(-1)).toBe('Back');
    expect(menus.back()).toEqual({ kind: 'none' }); // nothing changed: no reload
    menus.choose(2);
    menus.step(0, 1); // quality: full → low
    expect(menus.back()).toEqual({
      kind: 'settings',
      settings: { shadows: 'off', quality: 'low' },
    });
    expect(menus.content().title).toBe('HARDPOINT');
    menus.choose(2);
    expect(menus.content().items[3]).toEqual({ label: 'Bloom', value: 'off' }); // as low quality has it
  });
});
