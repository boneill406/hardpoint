import { describe, expect, it } from 'vitest';
import { currentDevValues } from '../../src/app/devQuery';
import { DEBUG_PARAM_SPECS } from '../../src/app/debugParams';
import { STATS_PAGES } from '../../src/app/playerStatsMenu';
import { MODE_ENTRIES, TitleMenus } from '../../src/app/titleMenus';

const menusFor = (search: string): TitleMenus =>
  new TitleMenus(currentDevValues(search, DEBUG_PARAM_SPECS));

const indexOf = (name: string): number => MODE_ENTRIES.findIndex((entry) => entry.name === name);

describe('title menus', () => {
  it('Credits shows a box for each model and engine, and Back or Esc returns to the main menu', () => {
    const menus = menusFor('');
    expect(menus.choose(6)).toEqual({ kind: 'none' });
    const credits = menus.content();
    expect(credits.title).toBe('CREDITS');
    expect(credits.tables?.map((table) => table.heading)).toContain('Russian Soldier');
    expect(credits.items).toEqual(['Back']);
    menus.choose(0);
    expect(menus.content().title).toBe('HARDPOINT');
    menus.choose(6);
    expect(menus.back()).toEqual({ kind: 'none' });
    expect(menus.content().title).toBe('HARDPOINT');
  });

  it('Player stats opens on its overview; its pages switch in place, and Back or Esc leaves', () => {
    const menus = menusFor('');
    menus.setStats((page, back) => ({ title: page, items: [...STATS_PAGES, back] }));
    menus.choose(3);
    expect(menus.content().title).toBe('Overview');
    menus.choose(STATS_PAGES.indexOf('Weapons'));
    expect(menus.content().title).toBe('Weapons');
    menus.choose(STATS_PAGES.length);
    expect(menus.content().title).toBe('HARDPOINT');
    menus.choose(3);
    expect(menus.back()).toEqual({ kind: 'none' });
    expect(menus.content().title).toBe('HARDPOINT');
  });

  it('Challenges opens the page the app makes, and Back or Esc leaves', () => {
    const menus = menusFor('');
    menus.setProgress(
      (back) => ({ title: 'CHALLENGES', lines: ['3 to go'], items: [back] }),
      () => undefined,
    );
    menus.choose(2);
    expect(menus.content().lines).toEqual(['3 to go']);
    menus.choose(0);
    expect(menus.content().title).toBe('HARDPOINT');
    menus.choose(2);
    expect(menus.back()).toEqual({ kind: 'none' });
    expect(menus.content().title).toBe('HARDPOINT');
  });

  it('the main menu shows your stars, in a column beside the battle', () => {
    const menus = menusFor('');
    menus.setStars(12);
    expect(menus.content()).toMatchObject({ side: true, lines: ['12 ★'] });
    menus.choose(0);
    expect(menus.content().side).toBe(true);
  });

  it('the main menu shows which version this is, above any note; other screens do not', () => {
    const menus = menusFor('');
    expect(menus.content().lines).toEqual([]);
    menus.setVersion('Version 9041268');
    menus.note('That room has gone');
    expect(menus.content().lines).toEqual(['Version 9041268', 'That room has gone']);
    menus.choose(0);
    expect(menus.content().lines ?? []).not.toContain('Version 9041268');
  });

  it('Solo lists every mode; a mode shows its own options, then Start, highlighted first', () => {
    const menus = menusFor('');
    expect(menus.content().items).toEqual([
      'Solo',
      'Garage',
      'Challenges',
      'Player stats',
      'Controls',
      'Settings',
      'Credits',
    ]);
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

  it('Back goes a screen up, and Garage asks for the garage', () => {
    const menus = menusFor('');
    expect(menus.back()).toBeUndefined();
    menus.choose(0);
    menus.choose(indexOf('Rooms'));
    expect(menus.back()).toEqual({ kind: 'none' });
    expect(menus.content().title).toBe('SOLO');
    menus.back();
    expect(menus.choose(1)).toEqual({ kind: 'garage' });
  });

  it('Settings steps each setting from what was saved, and on leaving hands back the changes to save', () => {
    const menus = new TitleMenus(currentDevValues('', DEBUG_PARAM_SPECS), { shadows: 'off' });
    menus.choose(5);
    const items = menus.content().items;
    expect(items[2]).toEqual({ label: 'Shadows', value: 'off' });
    expect(items.at(-1)).toBe('Back');
    expect(menus.back()).toEqual({ kind: 'none' }); // nothing changed: no reload
    menus.choose(5);
    menus.step(0, 1); // quality: full → low
    expect(menus.back()).toEqual({
      kind: 'settings',
      settings: { shadows: 'off', quality: 'low' },
    });
    expect(menus.content().title).toBe('HARDPOINT');
    menus.choose(5);
    expect(menus.content().items[3]).toEqual({ label: 'Bloom', value: 'off' }); // as low quality has it
  });

  it('a setting changed from pause is kept when Settings saves', () => {
    const menus = menusFor('');
    menus.keepSetting('shake', 'off');
    menus.choose(5);
    menus.step(0, 1); // quality: full → low
    expect(menus.back()).toEqual({ kind: 'settings', settings: { shake: 'off', quality: 'low' } });
  });

  it('Controls opens the keys and buttons, and Back or Esc closes them', () => {
    const menus = menusFor('');
    menus.choose(4);
    expect(menus.content().title).toBe('CONTROLS');
    menus.choose(0);
    expect(menus.content().title).toBe('HARDPOINT');
    menus.choose(4);
    expect(menus.back()).toEqual({ kind: 'none' });
    expect(menus.content().title).toBe('HARDPOINT');
  });

  it("on a home network Multiplayer opens the dev server's lobby", () => {
    const menus = new TitleMenus(
      currentDevValues('', DEBUG_PARAM_SPECS),
      {},
      DEBUG_PARAM_SPECS,
      () => '',
      'lan',
    );
    expect(menus.content().items[1]).toBe('Multiplayer');
    expect(menus.choose(1)).toEqual({ kind: 'lan' });
  });

  describe('co-op lobby', () => {
    const lobby = (seat: number, ready: boolean, present = true) => ({
      seat,
      state: {
        players: [
          { present: true, ready: false },
          { present, ready },
        ],
        match: 'Campaign · Doors: open · Allies: on',
      },
    });

    it('player 1 sets the match, from the co-op modes only, and Done sends it without starting', () => {
      const menus = menusFor('?coop=on&res=2&mode=campaign');
      menus.setLobby(lobby(1, false));
      const shown = menus.content();
      expect(shown.title).toBe('CO-OP LOBBY');
      expect(shown.items).toEqual(['Match', 'Start', 'Garage', 'Settings', 'Leave']);
      expect(shown.lines?.[0]).toBe('Match: Campaign · Doors: shut · Allies: on');
      expect(menus.choose(1)).toEqual({ kind: 'none' }); // Start waits for player 2
      menus.choose(0);
      expect(menus.content().items).toEqual(['Wave survival', 'Campaign', 'Back']);
      menus.choose(1);
      expect(menus.content().items.at(-2)).toBe('Done');
      menus.step(0, 1); // doors open
      const done = menus.choose(2);
      expect(done.kind).toBe('setup');
      if (done.kind === 'setup') {
        expect(done.label).toBe('Campaign · Doors: open · Allies: on');
        expect(done.query).toContain('coop=on');
        expect(done.query).toContain('doors=open');
        expect(done.query).not.toContain('res='); // each Mac's own settings stay its own
      }
      expect(menus.content().title).toBe('CO-OP LOBBY');
    });

    it('player 1 starts once player 2 is ready', () => {
      const menus = menusFor('?coop=on');
      menus.setLobby(lobby(1, true));
      expect(menus.content().lines).toContain('Player 2: ready');
      expect(menus.choose(1)).toEqual({ kind: 'launch' });
    });

    it("player 2 sees player 1's match and says ready, or not", () => {
      const menus = menusFor('?coop=on');
      menus.setLobby(lobby(2, false));
      const shown = menus.content();
      expect(shown.items).toEqual(['Ready', 'Garage', 'Settings', 'Leave']);
      expect(shown.lines?.[0]).toBe('Match: Campaign · Doors: open · Allies: on');
      expect(shown.lines).toContain('Player 2 (you): not ready');
      expect(menus.choose(0)).toEqual({ kind: 'ready', on: true });
      menus.setLobby(lobby(2, true));
      expect(menus.content().items[0]).toBe('Not ready');
      expect(menus.choose(0)).toEqual({ kind: 'ready', on: false });
      expect(menus.choose(1)).toEqual({ kind: 'garage' });
    });

    it('says when player 2 is not here yet', () => {
      const menus = menusFor('?coop=on');
      menus.setLobby(lobby(1, false, false));
      expect(menus.content().lines).toContain('Player 2: not here yet');
      expect(menus.content().items).toEqual(['Match', 'Start', 'Garage', 'Settings', 'Leave']);
      expect(menus.choose(4)).toEqual({ kind: 'leave' });
    });
  });

  it("a mode's Map row opens the map browser; a card picks the map and goes back", () => {
    const menus = menusFor('');
    menus.choose(0);
    menus.choose(indexOf('Wave survival'));
    expect(menus.content().items[0]).toBe('Map: Generated ▸');
    menus.choose(0);
    const browser = menus.content();
    expect(browser.title).toBe('MAPS');
    expect(browser.columns).toBe(5);
    expect(browser.selected).toBe(0);
    expect(browser.hints?.[1]).toBe('40 × 34 · 8 gates · some cover');
    menus.choose(1); // Courtyard
    expect(menus.content().items[0]).toBe('Map: Courtyard ▸');
    const start = menus.choose(2);
    expect(start.kind === 'start' && start.query).toContain('map=courtyard');
    menus.choose(0);
    expect(menus.content().selected).toBe(1); // the browser opens on the map chosen
    menus.back();
    expect(menus.content().title).toBe('WAVE SURVIVAL');
  });

  it('in the co-op lobby the browser starts with the co-op arena, and the match names the map', () => {
    const menus = menusFor('?coop=on');
    menus.setLobby({ seat: 1, state: undefined });
    expect(menus.matchSetup().label).toBe('Wave survival · Map: Co-op arena · Allies: on');
    menus.choose(0); // Match
    menus.choose(0); // Wave survival
    menus.choose(0); // Map
    const browser = menus.content();
    expect(browser.items[0]).toEqual({ label: 'Co-op arena', picture: '' });
  });

  describe('hosted co-op (hosting plan step 4)', () => {
    const hostedMenus = (search = ''): TitleMenus =>
      new TitleMenus(
        currentDevValues(search, DEBUG_PARAM_SPECS),
        {},
        DEBUG_PARAM_SPECS,
        () => '',
        'rooms',
      );

    it('the main menu has Multiplayer, whose screen offers Host and Join', () => {
      const menus = hostedMenus();
      expect(menus.content().items).toEqual([
        'Solo',
        'Multiplayer',
        'Garage',
        'Challenges',
        'Player stats',
        'Controls',
        'Settings',
        'Credits',
      ]);
      menus.choose(1);
      expect(menus.content().title).toBe('MULTIPLAYER');
      expect(menus.content().items).toEqual(['Host', 'Join', 'Back']);
      expect(menus.choose(0)).toEqual({ kind: 'host' });
      menus.choose(2);
      expect(menus.content().title).toBe('HARDPOINT');
    });

    it('Join takes a typed or pasted code, tidied, and only a whole one', () => {
      const menus = hostedMenus();
      menus.choose(1);
      menus.choose(1);
      expect(menus.content().field).toEqual({ value: '', placeholder: 'K7MP3Q', length: 6 });
      expect(menus.type('k7m')).toBe('K7M');
      expect(menus.choose(0)).toEqual({ kind: 'none' });
      expect(menus.content().lines).toContain('A room code is 6 characters');
      expect(menus.type('https://x.workers.dev/?coop=host&room=k7mp3q')).toBe('K7MP3Q');
      expect(menus.content().lines).not.toContain('A room code is 6 characters');
      expect(menus.choose(0)).toEqual({ kind: 'join', code: 'K7MP3Q' });
      menus.back();
      expect(menus.content().title).toBe('MULTIPLAYER');
    });

    it("shows the app's note on the screen up now, until the screen changes", () => {
      const menus = hostedMenus();
      menus.choose(1);
      menus.note('Too many rooms made from here this hour: try again later');
      expect(menus.content().lines).toContain(
        'Too many rooms made from here this hour: try again later',
      );
      menus.back();
      expect(menus.content().lines).toEqual([]);
    });

    it("a room's lobby shows its code, with Copy link and Leave", () => {
      const menus = hostedMenus('?coop=host&room=K7MP3Q');
      menus.setLobby({
        seat: 1,
        room: 'K7MP3Q',
        state: {
          players: [
            { present: true, ready: false },
            { present: false, ready: false },
          ],
          match: undefined,
        },
      });
      const content = menus.content();
      expect(content.lines?.[0]).toBe('Room: K7MP3Q');
      expect(content.lines).toContain(
        'Waiting for player 2: send them the link (Copy link) or the code',
      );
      expect(content.items).toEqual(['Match', 'Start', 'Copy link', 'Garage', 'Settings', 'Leave']);
      expect(menus.choose(2)).toEqual({ kind: 'copyLink' });
      expect(menus.choose(5)).toEqual({ kind: 'leave' });
    });

    it("the lobby shows this page's ping, and its partner's once both are in (hosting plan step 6)", () => {
      const menus = hostedMenus('?coop=host&room=K7MP3Q');
      const players = (partnerIn: boolean) => ({
        players: [
          { present: true, ready: false },
          { present: partnerIn, ready: false },
        ],
        match: undefined,
      });
      menus.setLobby({ seat: 2, room: 'K7MP3Q', state: players(true) });
      expect(menus.content().lines?.some((line) => line.startsWith('Ping'))).toBe(false);
      menus.setLobby({
        seat: 2,
        room: 'K7MP3Q',
        state: players(true),
        ping: { you: 24, partner: 38 },
      });
      expect(menus.content().lines).toContain('Ping: you 24 ms · player 1 38 ms');
      menus.setLobby({
        seat: 1,
        room: 'K7MP3Q',
        state: players(false),
        ping: { you: 24, partner: 38 },
      });
      expect(menus.content().lines).toContain('Ping: you 24 ms');
    });

    it("the room's code rides along in the match player 1 sets", () => {
      const menus = hostedMenus('?coop=host&room=K7MP3Q');
      menus.setLobby({ seat: 1, room: 'K7MP3Q', state: undefined });
      expect(menus.matchSetup().query).toContain('room=K7MP3Q');
      expect(menus.matchSetup().query).toContain('coop=host');
    });
  });
});
