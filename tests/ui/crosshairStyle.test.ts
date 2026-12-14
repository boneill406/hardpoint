import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CROSSHAIR,
  NUMBER_SPECS,
  clampStyle,
  numberOf,
  parseStyle,
  serializeStyle,
  withNumber,
} from '../../src/ui/crosshairStyle';

const spec = (key: string) => {
  const found = NUMBER_SPECS.find((candidate) => candidate.key === key);
  if (found === undefined) throw new Error(key);
  return found;
};

describe('crosshair style', () => {
  it('the default sits inside every slider’s range', () => {
    expect(clampStyle(DEFAULT_CROSSHAIR)).toEqual(DEFAULT_CROSSHAIR);
  });

  it('saves and reads back unchanged', () => {
    expect(parseStyle(serializeStyle(DEFAULT_CROSSHAIR))).toEqual(DEFAULT_CROSSHAIR);
  });

  it('nothing saved, or unreadable text, gives the default', () => {
    expect(parseStyle(null)).toEqual(DEFAULT_CROSSHAIR);
    expect(parseStyle('not json')).toEqual(DEFAULT_CROSSHAIR);
    expect(parseStyle('42')).toEqual(DEFAULT_CROSSHAIR);
  });

  it('old or partial settings fill in from the default', () => {
    const style = parseStyle('{"ring":{"radius":20}}');
    expect(style.ring.radius).toBe(20);
    expect(style.ring.thickness).toBe(DEFAULT_CROSSHAIR.ring.thickness);
    expect(style.marks).toEqual(DEFAULT_CROSSHAIR.marks);
  });

  it('out-of-range numbers and unknown choices are put right', () => {
    const style = parseStyle(
      '{"ring":{"radius":999},"gauges":{"gap":"wide"},"marks":{"center":"star","slashes":1}}',
    );
    expect(style.ring.radius).toBe(spec('radius').max);
    expect(style.gauges.gap).toBe(DEFAULT_CROSSHAIR.gauges.gap);
    expect(style.marks.center).toBe(DEFAULT_CROSSHAIR.marks.center);
    expect(style.marks.slashes).toBe(true);
  });

  it('one slider changes one value, clamped', () => {
    const style = withNumber(DEFAULT_CROSSHAIR, spec('distance'), 30);
    expect(numberOf(style, spec('distance'))).toBe(30);
    expect(style.ring).toEqual(DEFAULT_CROSSHAIR.ring);
    expect(numberOf(withNumber(DEFAULT_CROSSHAIR, spec('distance'), -5), spec('distance'))).toBe(
      spec('distance').min,
    );
  });
});
