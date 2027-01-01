import { describe, expect, it } from 'vitest';
import { inSafariTab, usesTouch } from '../../src/app/touchScreen';

const phone = (): { matches: boolean } => ({ matches: true });
const laptop = (): { matches: boolean } => ({ matches: false });

describe('touch screen', () => {
  it('asks the browser unless the option says', () => {
    expect(usesTouch('auto', phone)).toBe(true);
    expect(usesTouch('auto', laptop)).toBe(false);
    expect(usesTouch('on', laptop)).toBe(true);
    expect(usesTouch('off', phone)).toBe(false);
  });

  it('suggests the Home Screen only in a Safari tab', () => {
    expect(inSafariTab({ standalone: false })).toBe(true);
    expect(inSafariTab({ standalone: true })).toBe(false); // opened from the Home Screen
    expect(inSafariTab({})).toBe(false); // not Safari
  });
});
