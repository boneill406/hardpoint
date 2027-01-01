import { describe, expect, it } from 'vitest';
import { controlsContent, keyName } from '../../src/app/controlsMenu';
import {
  CARD_KEYS,
  CHECKPOINT_KEYS,
  KEYBOARD_BINDINGS,
  KILL_BOARD_KEY,
  LOOK_KEYBOARD_BINDINGS,
  MENU_KEYS,
  PAD_SCHEMES,
  VIEW_KEY,
  WEAPON_PICKER_KEY,
  type KeyboardBindings,
  type PadScheme,
} from '../../src/input/bindings';
import { padButtonName } from '../../src/input/padButtonName';

/** The names in the screen's right-hand column. */
function namesShown(scheme: PadScheme): Set<string> {
  const values = (controlsContent(scheme, 'Back').tables ?? []).flatMap((table) =>
    table.rows.map(([, value]) => (typeof value === 'string' ? value : '')),
  );
  return new Set(values.flatMap((value) => value.split(/ \/ |, or /)));
}

function boundKeys({ look, mousePrimary, mouseSecondary, ...keys }: KeyboardBindings): string[] {
  expect([...mousePrimary, ...mouseSecondary]).toEqual([0, 2]);
  return [...Object.values(keys), ...Object.values(look ?? {})].flat();
}

describe('controls screen', () => {
  it('names every key bound to driving, firing, looking and the run', () => {
    const shown = namesShown(PAD_SCHEMES.triggers);
    const bound = [
      ...boundKeys(KEYBOARD_BINDINGS),
      ...boundKeys(LOOK_KEYBOARD_BINDINGS),
      ...MENU_KEYS.back,
      ...CARD_KEYS,
      ...Object.values(CHECKPOINT_KEYS),
      VIEW_KEY,
      KILL_BOARD_KEY,
      WEAPON_PICKER_KEY,
    ];
    for (const code of bound) {
      expect(shown, code).toContain(keyName(code));
    }
    expect(shown).toContain('Left click');
    expect(shown).toContain('Right click');
  });

  it("names each pad scheme's own fire buttons", () => {
    for (const scheme of Object.values(PAD_SCHEMES)) {
      const shown = namesShown(scheme);
      for (const button of [scheme.firePrimary, scheme.fireSecondary, scheme.fireUtility]) {
        expect(shown).toContain(padButtonName(button));
      }
    }
  });

  it('prints keys as the keyboard does', () => {
    expect(['KeyW', 'Digit1', 'ArrowUp', 'Escape', 'Space'].map(keyName)).toEqual([
      'W',
      '1',
      '↑',
      'Esc',
      'Space',
    ]);
  });
});

describe('controls screen on a phone', () => {
  it('shows the touch controls and the pad, and no keys', () => {
    const tables = controlsContent(PAD_SCHEMES.triggers, 'Back', true).tables ?? [];
    expect(tables.map(({ heading }) => heading)).toEqual(['Touch', 'Xbox controller']);
  });
});
