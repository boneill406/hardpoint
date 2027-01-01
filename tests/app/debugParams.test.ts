import { describe, expect, it } from 'vitest';
import { DEBUG_PARAM_SPECS, readDebugParams } from '../../src/app/debugParams';

/** A value each text option takes (a number fits the rest). */
const TEXT_SAMPLES: Readonly<Record<string, string>> = { room: 'K7MP3Q' };

describe('readDebugParams', () => {
  it('reads valid parameters with no warnings', () => {
    const params = readDebugParams(
      '?fps=20&interp=off&pad=direct&grid=on&cam=proto&view=first&armor=struck&hp=off&fog=on&enemies=3&infantry=2&squad=rockets&dummies=on&respawn=off&invincible=on&coop=host&wrecks=off&allies=off&ai=on&nav=on&mode=sandbox&wave=4&arsenal=on&chassis=walker&seed=42&perf=off&shake=off&hitstop=off&shadows=off&assist=off&bloom=off&silhouette=outline&body=both&ragdoll=off&res=2&room=k7mp3q&battle=off',
    );
    expect(params).toEqual({
      fps: 20,
      interpolate: false,
      pad: 'direct',
      grid: true,
      cam: 'proto',
      touch: 'auto',
      view: 'first',
      armor: 'struck',
      hp: false,
      fog: true,
      battle: false,
      mode: 'sandbox',
      doors: 'shut',
      wave: 4,
      arsenal: true,
      chassis: 'walker',
      seed: 42,
      enemies: 3,
      infantry: 2,
      squad: 'rockets',
      dummies: 'on',
      respawn: false,
      invincible: true,
      coop: 'host',
      room: 'K7MP3Q',
      look: 'game',
      wrecks: false,
      allies: false,
      ai: true,
      nav: true,
      perf: false,
      shake: false,
      hitstop: false,
      shadows: false,
      quality: 'full',
      assist: false,
      bloom: false,
      silhouette: 'outline',
      body: 'both',
      ragdoll: false,
      res: 2,
      warnings: [],
    });
  });

  it('the walker needs the playground: without ?arsenal=on it falls back to the tank, with a warning', () => {
    const params = readDebugParams('?chassis=walker');
    expect(params.arsenal).toBe(false);
    expect(params.chassis).toBe('tank');
    expect(params.warnings).toEqual([
      'Ignoring ?chassis=walker: the walker needs ?arsenal=on (the playground)',
    ]);
  });

  it("the enemies' vehicles are for the sandbox: in a wave run you get the tank, with a warning", () => {
    expect(readDebugParams('?mode=sandbox&chassis=heavy')).toMatchObject({
      chassis: 'heavy',
      warnings: [],
    });
    expect(readDebugParams('?chassis=heavy')).toMatchObject({
      chassis: 'tank',
      warnings: ['Ignoring ?chassis=heavy: it needs ?mode=sandbox'],
    });
    expect(readDebugParams('?mode=sandbox&chassis=soldier').chassis).toBe('soldier');
    expect(readDebugParams('?chassis=soldier').chassis).toBe('tank');
  });

  it('defaults everything when there is no query string (pad: triggers, camera: slice, hp: on)', () => {
    expect(readDebugParams('')).toEqual({
      fps: undefined,
      interpolate: true,
      pad: 'triggers',
      grid: false,
      cam: 'slice',
      look: 'game',
      touch: 'auto',
      view: 'chase',
      armor: undefined,
      hp: true,
      fog: false,
      battle: true,
      mode: 'waves',
      doors: 'shut',
      wave: 1,
      arsenal: false,
      chassis: 'tank',
      seed: undefined,
      enemies: 1,
      infantry: 0,
      squad: 'rifles',
      dummies: 'off',
      respawn: true,
      invincible: false,
      coop: 'off',
      room: undefined,
      wrecks: true,
      allies: true,
      ai: false,
      nav: false,
      perf: true,
      shake: true,
      hitstop: true,
      shadows: true,
      quality: 'full',
      assist: true,
      bloom: true,
      silhouette: 'flat',
      body: 'model',
      ragdoll: true,
      res: 1.5,
      warnings: [],
    });
  });

  it('low quality turns resolution, shadows, bloom and ragdolls down, unless one is set on its own', () => {
    expect(readDebugParams('?quality=low')).toMatchObject({
      quality: 'low',
      res: 1,
      shadows: false,
      bloom: false,
      ragdoll: false,
    });
    expect(readDebugParams('?quality=low&shadows=on&res=1.5')).toMatchObject({
      res: 1.5,
      shadows: true,
      bloom: false,
    });
    expect(readDebugParams('?quality=potato').warnings).toHaveLength(1);
  });

  it('warns about ? used instead of &, and falls back to the default', () => {
    const params = readDebugParams('?pad=triggers?grid=on');
    expect(params.pad).toBe('triggers');
    expect(params.grid).toBe(false);
    expect(params.warnings).toEqual([
      'Ignoring ?pad=triggers?grid=on: expected tank | direct | triggers (separate parameters with &, not ?)',
    ]);
  });

  it('warns about unknown names and invalid values', () => {
    const { warnings } = readDebugParams(
      '?fsp=20&fps=-3&grid=yes&pad=toString&armor=angle&enemies=4',
    );
    expect(warnings).toEqual([
      `Unknown debug parameter "fsp" (known: ${DEBUG_PARAM_SPECS.map((spec) => spec.name).join(', ')})`,
      'Ignoring ?fps=-3: expected a positive number',
      'Ignoring ?pad=toString: expected tank | direct | triggers',
      'Ignoring ?armor=angle: expected direction | struck',
      'Ignoring ?enemies=4: expected a whole number 0–3',
      'Ignoring ?grid=yes: expected on | off',
    ]);
  });

  it('invincible is off unless ?invincible=on', () => {
    expect(readDebugParams('').invincible).toBe(false);
    expect(readDebugParams('?invincible=on')).toMatchObject({ invincible: true, warnings: [] });
  });

  it('the look is the game, or a toy look: classic (one color a side) or modern (painted)', () => {
    expect(readDebugParams('').look).toBe('game');
    expect(readDebugParams('?look=classic')).toMatchObject({ look: 'classic', warnings: [] });
    expect(readDebugParams('?look=modern')).toMatchObject({ look: 'modern', warnings: [] });
    const bad = readDebugParams('?look=toy');
    expect(bad.look).toBe('game');
    expect(bad.warnings).toEqual(['Ignoring ?look=toy: expected game | classic | modern']);
  });

  it('a wave map is one of the sketcher rooms by name; "generated", nothing or a bad name gives cover generated per run', () => {
    expect(readDebugParams('?map=corridors')).toMatchObject({ map: 'corridors', warnings: [] });
    expect(readDebugParams('?map=generated')).toMatchObject({ map: undefined, warnings: [] });
    expect(readDebugParams('').map).toBeUndefined();
    const bad = readDebugParams('?map=Corridors');
    expect(bad.map).toBeUndefined();
    expect(bad.warnings[0]).toMatch(/^Ignoring \?map=Corridors: expected generated \| courtyard/);
  });
});

describe("DEBUG_PARAM_SPECS (the dev panel's list)", () => {
  it('describes every option the parser reads, once each', () => {
    const names = DEBUG_PARAM_SPECS.map((spec) => spec.name);
    expect(new Set(names).size).toBe(names.length);
    const parsed = Object.keys(readDebugParams('')).filter((key) => key !== 'warnings');
    // Parsed field names differ from URL names in one place: `interpolate` is `?interp=`.
    const urlNames = parsed.map((key) => (key === 'interpolate' ? 'interp' : key));
    expect(new Set(names)).toEqual(new Set(urlNames));
  });

  it("every choice's default is one of its options, and every listed value parses without a warning", () => {
    for (const spec of DEBUG_PARAM_SPECS) {
      const values =
        spec.kind === 'toggle'
          ? ['on', 'off']
          : spec.kind === 'choice'
            ? spec.options
            : [TEXT_SAMPLES[spec.name] ?? '42'];
      if (spec.kind === 'choice') {
        expect(spec.options).toContain(spec.default);
      }
      for (const value of values.filter((v) => v !== '')) {
        // The walker needs the playground (ADR-0007), the enemies' vehicles the sandbox (P31).
        const needs = spec.name === 'chassis' ? 'arsenal=on&mode=sandbox&' : '';
        expect(
          readDebugParams(`?${needs}${spec.name}=${value}`).warnings,
          `${spec.name}=${value}`,
        ).toEqual([]);
      }
    }
  });

  it('reads a room code in capitals, and warns about one that is not a code (hosting plan step 4)', () => {
    expect(readDebugParams('?room=K7MP3Q').room).toBe('K7MP3Q');
    const params = readDebugParams('?room=K7');
    expect(params.room).toBeUndefined();
    expect(params.warnings).toEqual(['Ignoring ?room=K7: expected a 6-character room code']);
  });
});
