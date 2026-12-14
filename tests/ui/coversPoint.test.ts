import { describe, expect, it } from 'vitest';
import { coversPoint } from '../../src/ui/coversPoint';

const PANEL = { left: 16, top: 600, right: 256, bottom: 700 };

describe('coversPoint', () => {
  it('covers a tank drawn under the panel', () => {
    expect(coversPoint(PANEL, { x: 100, y: 650 }, 30)).toBe(true);
  });

  it('covers a tank whose edge reaches under the panel', () => {
    expect(coversPoint(PANEL, { x: 280, y: 650 }, 30)).toBe(true);
  });

  it('leaves a tank clear of the panel alone', () => {
    expect(coversPoint(PANEL, { x: 300, y: 650 }, 30)).toBe(false);
    expect(coversPoint(PANEL, { x: 100, y: 500 }, 30)).toBe(false);
  });
});
