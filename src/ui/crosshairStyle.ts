/**
 * The crosshair's look as data (P8, Brendan: customize it in the game). Two
 * imaginary circles (P9, Brendan): the **inner** one holds the reticle (an
 * outer shape on it and a center mark inside, kept `separation` apart), the
 * **outer** one holds every weapon indicator, arcs and rounds alike. Every
 * size the crosshair draws comes from here, so the editor in the weapon picker
 * can change it live. Distances in px, angles in degrees.
 */
export interface CrosshairStyle {
  /** The reticle, inside the inner circle. */
  readonly reticle: {
    readonly shape: ReticleShape;
    /** The inner circle's radius: the outer shape sits on it. */
    readonly radius: number;
    readonly thickness: number;
    /** Arms (gap and T crosses), bracket legs, the four arcs' length (px). */
    readonly length: number;
    readonly center: CenterMark;
    /** The center mark's size across (px); capped so it stays `separation` clear of the shape. */
    readonly centerSize: number;
    /** The least space between the center mark and the outer shape (px). */
    readonly separation: number;
  };
  /** The weapon indicators, on the outer circle. */
  readonly gauges: {
    /** The outer circle's radius: every arc and round is centered on it. */
    readonly distance: number;
    /** The heat and reload arcs' thickness. */
    readonly thickness: number;
    /** Each side's arc length (degrees), bounded to its sub-arc (`SPAN_LIMITS`). */
    readonly span: number;
    /** A round's circle radius (its outline adds a little); shrunk only if rounds can't fit. */
    readonly pipRadius: number;
    /** Magazine circles, center to center (px); packed tighter if they can't fit. */
    readonly pipSpacing: number;
    /** The spacing around the slashes (px): arc end → slash, slash → mine, mine → mine. */
    readonly gap: number;
    /** Solve `gap` so every spacing around the slashes comes out equal (Brendan, P7d). */
    readonly evenSpacing: boolean;
    /** The indicators' opacity (0…1) next to the reticle's full strength (Brendan, P12: slightly faded). */
    readonly opacity: number;
  };
  readonly marks: {
    /**
     * Where the barrel points (P10, Brendan): `follow` = the center mark is
     * the barrel marker, leaving the center for the barrel point while the
     * turret catches up and snapping back within `snap`; `none` = no barrel
     * marker, the center mark stays put.
     */
    readonly barrel: BarrelMode;
    /** Snap distance (px) past the inner circle (negative: inside it). */
    readonly snap: number;
    /** Short ticks on the outer circle between the side arcs and the utility's rounds. */
    readonly slashes: boolean;
    readonly slashLength: number;
  };
}

/** How the barrel's aim is shown (P10). */
export type BarrelMode = 'follow' | 'none';

/** The reticle's outer shape, on the inner circle. */
export type ReticleShape = 'none' | 'ring' | 'arcs' | 'brackets' | 'gap-cross' | 't-cross';
/** The mark at the very center. */
export type CenterMark =
  'none' | 'dot' | 'cross' | 'gap-cross' | 'gap-square' | 'caret' | 'chevron' | 'diamond';

export const RETICLE_SHAPES: readonly { readonly id: ReticleShape; readonly label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'ring', label: 'Ring' },
  { id: 'arcs', label: 'Four arcs' },
  { id: 'brackets', label: 'Corner brackets' },
  { id: 'gap-cross', label: 'Gap cross' },
  { id: 't-cross', label: 'T-cross' },
];

export const CENTER_MARKS: readonly { readonly id: CenterMark; readonly label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'dot', label: 'Dot' },
  { id: 'cross', label: 'Cross' },
  { id: 'gap-cross', label: 'Gap cross' },
  { id: 'gap-square', label: 'Gap cross + square' },
  { id: 'caret', label: 'Caret' },
  { id: 'chevron', label: 'Chevron' },
  { id: 'diamond', label: 'Diamond' },
];

/** A ready-made reticle: sets the shape and the center mark (and their sizes) together. */
export interface ReticlePreset {
  readonly name: string;
  readonly shape: ReticleShape;
  readonly center: CenterMark;
  readonly centerSize: number;
  readonly length: number;
}

export const RETICLE_PRESETS: readonly ReticlePreset[] = [
  { name: 'Ring', shape: 'ring', center: 'none', centerSize: 3, length: 6 },
  { name: 'Ring + dot', shape: 'ring', center: 'dot', centerSize: 3, length: 6 },
  { name: 'Ring + chevron', shape: 'ring', center: 'chevron', centerSize: 7, length: 6 },
  { name: 'Ring + diamond', shape: 'ring', center: 'diamond', centerSize: 6, length: 6 },
  { name: 'Gap cross', shape: 'gap-cross', center: 'none', centerSize: 3, length: 6 },
  { name: 'Gap cross + dot', shape: 'gap-cross', center: 'dot', centerSize: 2.5, length: 6 },
  { name: 'T-cross', shape: 't-cross', center: 'none', centerSize: 3, length: 6 },
  { name: 'Four arcs', shape: 'arcs', center: 'none', centerSize: 3, length: 10 },
  { name: 'Four arcs + dot', shape: 'arcs', center: 'dot', centerSize: 3, length: 10 },
  { name: 'Brackets + dot', shape: 'brackets', center: 'dot', centerSize: 3, length: 5 },
  { name: 'Dot', shape: 'none', center: 'dot', centerSize: 4, length: 6 },
  { name: 'Large dot', shape: 'none', center: 'dot', centerSize: 8, length: 6 },
  { name: 'Small cross', shape: 'none', center: 'cross', centerSize: 8, length: 6 },
  { name: 'Small gap cross', shape: 'none', center: 'gap-cross', centerSize: 10, length: 6 },
  { name: 'Gap cross + square', shape: 'none', center: 'gap-square', centerSize: 12, length: 6 },
  { name: 'Caret', shape: 'none', center: 'caret', centerSize: 8, length: 6 },
];

/** The look Brendan picked (P9, P10): ring and center dot (the dot follows the barrel), gauges outside, slashes. */
export const DEFAULT_CROSSHAIR: CrosshairStyle = {
  reticle: {
    shape: 'ring',
    radius: 13,
    thickness: 2.2,
    length: 6,
    center: 'dot',
    centerSize: 3,
    separation: 3,
  },
  gauges: {
    distance: 19,
    thickness: 2.2,
    span: 110,
    pipRadius: 1.5,
    pipSpacing: 6.2,
    gap: 2.76,
    evenSpacing: true,
    opacity: 0.7,
  },
  marks: {
    barrel: 'follow',
    snap: 0,
    slashes: true,
    slashLength: 4,
  },
};

/**
 * Each side's sub-arc (Brendan, P9): a gauge is never shorter than `min` nor
 * longer than `max` degrees, so it can't reach the top of the outer circle or
 * run into the utility's stretch at the bottom (at most 120° leaves 60° clear
 * at the top and the bottom).
 */
export const SPAN_LIMITS = { min: 40, max: 120 } as const;
/** The least space between the inner circle's shape and the outer circle's indicators (px). */
export const LAYER_GAP = 3;
/** The center marks' stroke width (px); a dot's outline. */
export const CENTER_STROKE = 1.3;

/** A numeric setting's slider: its path in the style, label, and range. */
export interface NumberSpec {
  readonly group: 'reticle' | 'gauges' | 'marks';
  readonly key: string;
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

/** Every numeric setting, in editor order: the one list the editor and `clampStyle` share. */
export const NUMBER_SPECS: readonly NumberSpec[] = [
  { group: 'reticle', key: 'radius', label: 'Size', min: 4, max: 30, step: 0.5 },
  { group: 'reticle', key: 'thickness', label: 'Width', min: 0.5, max: 5, step: 0.1 },
  { group: 'reticle', key: 'length', label: 'Arm length', min: 1, max: 20, step: 0.5 },
  { group: 'reticle', key: 'centerSize', label: 'Center size', min: 1.5, max: 20, step: 0.5 },
  { group: 'reticle', key: 'separation', label: 'Separation', min: 0, max: 10, step: 0.5 },
  { group: 'gauges', key: 'distance', label: 'Distance', min: 8, max: 50, step: 0.5 },
  { group: 'gauges', key: 'thickness', label: 'Width', min: 0.5, max: 5, step: 0.1 },
  {
    group: 'gauges',
    key: 'span',
    label: 'Length',
    min: SPAN_LIMITS.min,
    max: SPAN_LIMITS.max,
    step: 1,
  },
  { group: 'gauges', key: 'pipRadius', label: 'Circle size', min: 0.8, max: 4, step: 0.1 },
  { group: 'gauges', key: 'pipSpacing', label: 'Circle spacing', min: 3, max: 14, step: 0.1 },
  { group: 'gauges', key: 'gap', label: 'Gap', min: 0.5, max: 10, step: 0.1 },
  { group: 'gauges', key: 'opacity', label: 'Opacity', min: 0.2, max: 1, step: 0.05 },
  { group: 'marks', key: 'snap', label: 'Barrel snap', min: -10, max: 15, step: 0.5 },
  { group: 'marks', key: 'slashLength', label: 'Slash length', min: 1, max: 12, step: 0.5 },
];

const BARREL_MODES = ['follow', 'none'] as const;

/**
 * How far the outer shape reaches in toward the center (px from it, to the
 * stroke's inner edge): where the center mark must stop, less `separation`.
 * No shape: the inner circle itself.
 */
export function shapeInnerEdge(reticle: CrosshairStyle['reticle']): number {
  const { shape, radius, thickness, length } = reticle;
  switch (shape) {
    case 'none':
      return radius;
    case 'ring':
    case 'arcs':
      return radius - thickness / 2;
    case 'brackets':
      return radius * Math.SQRT1_2 - thickness / 2;
    case 'gap-cross':
    case 't-cross':
      return radius - length - thickness / 2;
  }
}

/** The longest arms (px) a cross shape can have: they stop short of the center by `thickness`. */
export function maxArmLength(reticle: CrosshairStyle['reticle']): number {
  return Math.max(1, reticle.radius - reticle.thickness);
}

/**
 * `style` with every number inside its slider's range, every choice a known
 * one, and the circles' rules kept (P9): arms shorter than the radius, the
 * center mark `separation` clear of the shape (shrunk, then the separation
 * cut, if it must be), and the outer circle `LAYER_GAP` clear of the inner one
 * (pushed out with it).
 */
export function clampStyle(style: CrosshairStyle): CrosshairStyle {
  const groups = {
    reticle: { ...style.reticle } as Record<string, unknown>,
    gauges: { ...style.gauges } as Record<string, unknown>,
    marks: { ...style.marks } as Record<string, unknown>,
  };
  for (const spec of NUMBER_SPECS) {
    const group = groups[spec.group];
    const value = group[spec.key];
    const fallback = (DEFAULT_CROSSHAIR[spec.group] as unknown as Record<string, number>)[spec.key];
    const number =
      typeof value === 'number' && Number.isFinite(value) ? value : (fallback ?? spec.min);
    group[spec.key] = clamp(number, spec.min, spec.max);
  }
  const rawReticle = groups.reticle as unknown as CrosshairStyle['reticle'];
  const rawGauges = groups.gauges as unknown as CrosshairStyle['gauges'];
  const rawMarks = groups.marks as unknown as CrosshairStyle['marks'];
  const reticle = fitCenter(fitArms(knownChoices(rawReticle)));
  // Only the known fields: stale keys from older saves are dropped.
  const gauges: CrosshairStyle['gauges'] = {
    distance: Math.max(rawGauges.distance, minDistance(reticle, rawGauges)),
    thickness: rawGauges.thickness,
    span: rawGauges.span,
    pipRadius: rawGauges.pipRadius,
    pipSpacing: rawGauges.pipSpacing,
    gap: rawGauges.gap,
    opacity: rawGauges.opacity,
    evenSpacing: typeof rawGauges.evenSpacing === 'boolean' ? rawGauges.evenSpacing : true,
  };
  const marks: CrosshairStyle['marks'] = {
    barrel: BARREL_MODES.includes(rawMarks.barrel)
      ? rawMarks.barrel
      : DEFAULT_CROSSHAIR.marks.barrel,
    snap: rawMarks.snap,
    slashes: typeof rawMarks.slashes === 'boolean' ? rawMarks.slashes : true,
    slashLength: rawMarks.slashLength,
  };
  return { reticle, gauges, marks };
}

/** The nearest the outer circle may be: past the reticle, the layer gap, half the widest indicator. */
export function minDistance(
  reticle: CrosshairStyle['reticle'],
  gauges: Pick<CrosshairStyle['gauges'], 'thickness' | 'pipRadius'>,
): number {
  const reach = reticle.shape === 'none' ? 0 : reticle.radius + reticle.thickness / 2;
  const centerReach = reticle.center === 'none' ? 0 : reticle.centerSize / 2 + CENTER_STROKE / 2;
  const indicator = Math.max(gauges.thickness / 2, gauges.pipRadius + 0.4);
  return Math.max(reach, centerReach) + LAYER_GAP + indicator;
}

/** The preset `style` matches, if any (the editor shows "Custom" otherwise). */
export function presetOf(style: CrosshairStyle): ReticlePreset | undefined {
  return RETICLE_PRESETS.find(
    (preset) =>
      preset.shape === style.reticle.shape &&
      preset.center === style.reticle.center &&
      preset.centerSize === style.reticle.centerSize &&
      preset.length === style.reticle.length,
  );
}

/** `style` with a preset's shape, center mark and sizes. */
export function withPreset(style: CrosshairStyle, preset: ReticlePreset): CrosshairStyle {
  const { shape, center, centerSize, length } = preset;
  return clampStyle({ ...style, reticle: { ...style.reticle, shape, center, centerSize, length } });
}

/**
 * A saved style (JSON) read back: missing or bad parts take the defaults and
 * numbers are clamped, so old or hand-edited settings never break the
 * crosshair. P8 saves (a `ring` group) keep their ring's size. Unreadable text
 * gives the defaults.
 */
export function parseStyle(text: string | null): CrosshairStyle {
  if (text === null) {
    return DEFAULT_CROSSHAIR;
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return DEFAULT_CROSSHAIR;
  }
  if (typeof raw !== 'object' || raw === null) {
    return DEFAULT_CROSSHAIR;
  }
  const saved = raw as Partial<Record<'reticle' | 'ring' | 'gauges' | 'marks', unknown>>;
  const reticle = {
    ...DEFAULT_CROSSHAIR.reticle,
    ...pick(objectOf(saved.ring), ['radius', 'thickness']),
    ...objectOf(saved.reticle),
  };
  const gauges = { ...DEFAULT_CROSSHAIR.gauges, ...objectOf(saved.gauges) };
  const marks = { ...DEFAULT_CROSSHAIR.marks, ...objectOf(saved.marks) };
  return clampStyle({
    reticle: reticle,
    gauges: gauges,
    marks: marks,
  });
}

/** The style as JSON, for saving and for "Copy settings". */
export function serializeStyle(style: CrosshairStyle): string {
  return JSON.stringify(style);
}

/** `style` with one numeric setting changed (clamped). */
export function withNumber(style: CrosshairStyle, spec: NumberSpec, value: number): CrosshairStyle {
  const group = { ...style[spec.group], [spec.key]: value };
  return clampStyle({ ...style, [spec.group]: group });
}

/** A numeric setting's current value. */
export function numberOf(style: CrosshairStyle, spec: NumberSpec): number {
  const value = (style[spec.group] as unknown as Record<string, unknown>)[spec.key];
  return typeof value === 'number' ? value : spec.min;
}

function knownChoices(reticle: CrosshairStyle['reticle']): CrosshairStyle['reticle'] {
  const shape = RETICLE_SHAPES.some((option) => option.id === reticle.shape)
    ? reticle.shape
    : DEFAULT_CROSSHAIR.reticle.shape;
  const center = CENTER_MARKS.some((option) => option.id === reticle.center)
    ? reticle.center
    : DEFAULT_CROSSHAIR.reticle.center;
  const { radius, thickness, length, centerSize, separation } = reticle;
  return { shape, radius, thickness, length, center, centerSize, separation };
}

/**
 * Arms shorter than the radius; with a center mark, short enough to leave
 * room for the smallest one (a cross's arms are what reach in toward it).
 */
function fitArms(reticle: CrosshairStyle['reticle']): CrosshairStyle['reticle'] {
  let length = Math.min(reticle.length, maxArmLength(reticle));
  const crossed = reticle.shape === 'gap-cross' || reticle.shape === 't-cross';
  if (crossed && reticle.center !== 'none') {
    const room = reticle.radius - reticle.thickness / 2 - sizeSpec().min / 2 - CENTER_STROKE / 2;
    length = Math.max(Math.min(length, roundDown(room)), Math.min(1, length));
  }
  return { ...reticle, length };
}

/** Shrinks the center mark (to the slider's least), then cuts the separation, until it is clear of the shape. */
function fitCenter(reticle: CrosshairStyle['reticle']): CrosshairStyle['reticle'] {
  if (reticle.center === 'none') {
    return reticle;
  }
  const edge = shapeInnerEdge(reticle);
  const least = sizeSpec().min;
  const largest = 2 * (edge - reticle.separation - CENTER_STROKE / 2);
  if (largest >= least) {
    return { ...reticle, centerSize: Math.min(reticle.centerSize, roundDown(largest)) };
  }
  const separation = Math.max(0, edge - least / 2 - CENTER_STROKE / 2);
  return { ...reticle, centerSize: least, separation: roundDown(separation) };
}

function sizeSpec(): NumberSpec {
  const spec = NUMBER_SPECS.find((candidate) => candidate.key === 'centerSize');
  if (spec === undefined) {
    throw new Error('centerSize spec missing');
  }
  return spec;
}

function objectOf(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function pick(source: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    if (key in source) {
      out[key] = source[key];
    }
  }
  return out;
}

/** Down to a hundredth, so a fitted size never sits a rounding error past its bound. */
function roundDown(value: number): number {
  return Math.floor(value * 100) / 100;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
