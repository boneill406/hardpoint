import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CROSSHAIR,
  LAYER_GAP,
  NUMBER_SPECS,
  RETICLE_PRESETS,
  SPAN_LIMITS,
  clampStyle,
  minDistance,
  presetOf,
  withPreset,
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

  it('P8 settings (a ring group) keep their ring size; the rest fills in from the default', () => {
    const style = parseStyle(
      '{"ring":{"radius":16,"thickness":3},"gauges":{"distance":24},"marks":{"center":"cross","centerSize":6,"barrel":"dot"}}',
    );
    expect(style.reticle.radius).toBe(16);
    expect(style.reticle.thickness).toBe(3);
    expect(style.reticle.shape).toBe(DEFAULT_CROSSHAIR.reticle.shape);
    expect(style.gauges.distance).toBe(24);
    // P8's barrel cross or dot became the center mark following the barrel (P10).
    expect(style.marks.barrel).toBe('follow');
    expect(style.marks).not.toHaveProperty('center');
    expect(style.marks).not.toHaveProperty('barrelSize');
    expect(style.gauges.opacity).toBe(DEFAULT_CROSSHAIR.gauges.opacity);
    expect(style.gauges.opacity).toBeLessThan(1);
  });

  it('out-of-range numbers and unknown choices are put right', () => {
    const style = parseStyle(
      '{"reticle":{"radius":999,"shape":"star","center":7},"gauges":{"gap":"wide","distance":999},"marks":{"slashes":1}}',
    );
    expect(style.reticle.radius).toBe(spec('radius').max);
    expect(style.reticle.shape).toBe(DEFAULT_CROSSHAIR.reticle.shape);
    expect(style.reticle.center).toBe(DEFAULT_CROSSHAIR.reticle.center);
    expect(style.gauges.gap).toBe(DEFAULT_CROSSHAIR.gauges.gap);
    expect(style.marks.slashes).toBe(true);
  });

  it('weapon icons are on by default, for saves from before them too, and can be turned off', () => {
    expect(DEFAULT_CROSSHAIR.marks.icons).toBe(true);
    const old = { ...DEFAULT_CROSSHAIR, marks: { ...DEFAULT_CROSSHAIR.marks } } as Record<
      string,
      unknown
    >;
    delete (old.marks as Record<string, unknown>).icons;
    expect(parseStyle(JSON.stringify(old)).marks.icons).toBe(true);
    const off = { ...DEFAULT_CROSSHAIR, marks: { ...DEFAULT_CROSSHAIR.marks, icons: false } };
    expect(parseStyle(JSON.stringify(off)).marks.icons).toBe(false);
  });

  it('one slider changes one value, clamped', () => {
    const style = withNumber(DEFAULT_CROSSHAIR, spec('distance'), 30);
    expect(numberOf(style, spec('distance'))).toBe(30);
    expect(style.reticle).toEqual(DEFAULT_CROSSHAIR.reticle);
    expect(numberOf(withNumber(DEFAULT_CROSSHAIR, spec('span'), -5), spec('span'))).toBe(
      spec('span').min,
    );
  });

  it('a gauge can never reach the top of the outer circle or the utility stretch', () => {
    expect(withNumber(DEFAULT_CROSSHAIR, spec('span'), 179).gauges.span).toBe(SPAN_LIMITS.max);
    expect(withNumber(DEFAULT_CROSSHAIR, spec('span'), 5).gauges.span).toBe(SPAN_LIMITS.min);
    // Each side's arc is centered on its side: 120° at most leaves 60° clear at top and bottom.
    expect(180 - SPAN_LIMITS.max).toBeGreaterThanOrEqual(60);
  });

  it('the outer circle stays clear of the inner one, pushed out as the reticle grows', () => {
    const grown = withNumber(DEFAULT_CROSSHAIR, spec('radius'), 25);
    const { reticle, gauges } = grown;
    expect(gauges.distance).toBeGreaterThanOrEqual(minDistance(reticle, gauges));
    expect(gauges.distance - gauges.thickness / 2).toBeGreaterThanOrEqual(
      reticle.radius + reticle.thickness / 2 + LAYER_GAP - 1e-9,
    );
    expect(withNumber(DEFAULT_CROSSHAIR, spec('distance'), 8).gauges.distance).toBeGreaterThan(
      DEFAULT_CROSSHAIR.reticle.radius,
    );
  });

  it('a center mark too big for its shape is shrunk to keep the separation', () => {
    const style = withNumber(DEFAULT_CROSSHAIR, spec('centerSize'), 20);
    const room = 2 * (DEFAULT_CROSSHAIR.reticle.radius - DEFAULT_CROSSHAIR.reticle.thickness / 2);
    expect(style.reticle.centerSize).toBeLessThan(room - 2 * style.reticle.separation);
  });

  it('a preset sets the shape and center mark, and is recognized again', () => {
    for (const preset of RETICLE_PRESETS) {
      const style = withPreset(DEFAULT_CROSSHAIR, preset);
      expect(style.reticle.shape).toBe(preset.shape);
      expect(style.reticle.center).toBe(preset.center);
      expect(presetOf(style)?.name).toBe(preset.name);
    }
    expect(presetOf(DEFAULT_CROSSHAIR)?.name).toBe('Four arcs + gap cross');
  });
});
