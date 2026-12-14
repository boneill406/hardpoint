/**
 * The crosshair's look as data (P8, Brendan: customize it in the game). Every
 * size the crosshair draws comes from here, so the editor in the weapon picker
 * can change it live. Distances in px, angles in degrees.
 */
export interface CrosshairStyle {
  /** The full ring at the center. */
  readonly ring: {
    readonly radius: number;
    readonly thickness: number;
  };
  /** The weapon gauges, on a layer outside the ring. */
  readonly gauges: {
    /** How far out the gauges sit (px from the center). */
    readonly distance: number;
    /** The heat and reload arcs' thickness. */
    readonly thickness: number;
    /** Each side's arc length (degrees). */
    readonly span: number;
    /** A round's circle radius (its outline adds a little). */
    readonly pipRadius: number;
    /** Magazine circles, center to center (px). */
    readonly pipSpacing: number;
    /** The spacing around the slashes (px): arc end → slash, slash → mine, mine → mine. */
    readonly gap: number;
    /** Solve `gap` so every spacing around the slashes comes out equal (Brendan, P7d). */
    readonly evenSpacing: boolean;
  };
  readonly marks: {
    readonly center: 'none' | 'dot' | 'cross';
    readonly centerSize: number;
    /** Where the barrel points right now. */
    readonly barrel: 'cross' | 'dot';
    readonly barrelSize: number;
    /** Short diagonal strokes continuing the side arcs' bottom ends, fencing off the mines. */
    readonly slashes: boolean;
    readonly slashLength: number;
  };
}

/** The look Brendan settled on (P8): a full ring, gauges outside it, slashes, a barrel cross. */
export const DEFAULT_CROSSHAIR: CrosshairStyle = {
  ring: { radius: 13, thickness: 2.2 },
  gauges: {
    distance: 19,
    thickness: 2.2,
    span: 110,
    pipRadius: 1.5,
    pipSpacing: 6.2,
    gap: 2.76,
    evenSpacing: true,
  },
  marks: {
    center: 'none',
    centerSize: 6,
    barrel: 'cross',
    barrelSize: 9,
    slashes: true,
    slashLength: 4,
  },
};

/** A numeric setting's slider: its path in the style, label, and range. */
export interface NumberSpec {
  readonly group: 'ring' | 'gauges' | 'marks';
  readonly key: string;
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

/** Every numeric setting, in editor order: the one list the editor and `clampStyle` share. */
export const NUMBER_SPECS: readonly NumberSpec[] = [
  { group: 'ring', key: 'radius', label: 'Ring size', min: 6, max: 30, step: 0.5 },
  { group: 'ring', key: 'thickness', label: 'Ring width', min: 0.5, max: 5, step: 0.1 },
  { group: 'gauges', key: 'distance', label: 'Gauge distance', min: 8, max: 45, step: 0.5 },
  { group: 'gauges', key: 'thickness', label: 'Gauge width', min: 0.5, max: 5, step: 0.1 },
  { group: 'gauges', key: 'span', label: 'Gauge length', min: 40, max: 150, step: 1 },
  { group: 'gauges', key: 'pipRadius', label: 'Circle size', min: 0.8, max: 4, step: 0.1 },
  { group: 'gauges', key: 'pipSpacing', label: 'Circle spacing', min: 3, max: 14, step: 0.1 },
  { group: 'gauges', key: 'gap', label: 'Gap', min: 0.5, max: 10, step: 0.1 },
  { group: 'marks', key: 'centerSize', label: 'Center size', min: 2, max: 16, step: 0.5 },
  { group: 'marks', key: 'barrelSize', label: 'Barrel size', min: 4, max: 20, step: 0.5 },
  { group: 'marks', key: 'slashLength', label: 'Slash length', min: 1, max: 12, step: 0.5 },
];

const CENTER_MARKS = ['none', 'dot', 'cross'] as const;
const BARREL_MARKS = ['cross', 'dot'] as const;

/** `style` with every number inside its slider's range and every choice a known one. */
export function clampStyle(style: CrosshairStyle): CrosshairStyle {
  const groups = {
    ring: { ...style.ring } as Record<string, unknown>,
    gauges: { ...style.gauges } as Record<string, unknown>,
    marks: { ...style.marks } as Record<string, unknown>,
  };
  for (const spec of NUMBER_SPECS) {
    const group = groups[spec.group];
    const value = group[spec.key];
    const fallback = (DEFAULT_CROSSHAIR[spec.group] as unknown as Record<string, number>)[spec.key];
    const number =
      typeof value === 'number' && Number.isFinite(value) ? value : (fallback ?? spec.min);
    group[spec.key] = Math.min(spec.max, Math.max(spec.min, number));
  }
  const marks = groups.marks as unknown as CrosshairStyle['marks'];
  const gauges = groups.gauges as unknown as CrosshairStyle['gauges'];
  return {
    ring: groups.ring as unknown as CrosshairStyle['ring'],
    gauges: {
      ...gauges,
      evenSpacing: typeof gauges.evenSpacing === 'boolean' ? gauges.evenSpacing : true,
    },
    marks: {
      ...marks,
      center: CENTER_MARKS.includes(marks.center) ? marks.center : DEFAULT_CROSSHAIR.marks.center,
      barrel: BARREL_MARKS.includes(marks.barrel) ? marks.barrel : DEFAULT_CROSSHAIR.marks.barrel,
      slashes: typeof marks.slashes === 'boolean' ? marks.slashes : true,
    },
  };
}

/**
 * A saved style (JSON) read back: missing or bad parts take the defaults and
 * numbers are clamped, so old or hand-edited settings never break the
 * crosshair. Unreadable text gives the defaults.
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
  const saved = raw as Partial<Record<'ring' | 'gauges' | 'marks', unknown>>;
  const part = <K extends 'ring' | 'gauges' | 'marks'>(key: K): CrosshairStyle[K] => {
    const value = saved[key];
    const object = typeof value === 'object' && value !== null ? value : {};
    return { ...DEFAULT_CROSSHAIR[key], ...object };
  };
  return clampStyle({ ring: part('ring'), gauges: part('gauges'), marks: part('marks') });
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
