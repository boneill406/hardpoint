import type { WeaponSlot } from '../sim/vehicles/VehicleDef';
import type { WeaponGauge } from './hudState';

/**
 * Where a weapon's gauge sits on the crosshair (P7, Brendan): by trigger, so
 * it never moves whatever is fitted. Left trigger's weapon left, right
 * trigger's right (your hands), utility below.
 */
export type GaugeSide = 'left' | 'right' | 'bottom';

const SIDE_OF: Readonly<Record<WeaponSlot, GaugeSide>> = {
  secondary: 'left',
  primary: 'right',
  utility: 'bottom',
};

/** How a gauge is drawn this frame: plain numbers, so it's tested without a DOM. */
export type CrosshairGauge = ArcGauge | PipGauge;

/** An arc that fills (heat, reload; charge and energy as a placeholder). */
export interface ArcGauge {
  readonly kind: 'arc';
  readonly side: GaugeSide;
  /** 0 … 1 along the arc, from its bottom end up. */
  readonly fill: number;
  /**
   * `heat`: colored by `fill` (the HUD's heat colors); `reload`: cream;
   * `blocked`: gray (can't fire: the mortar moving); `placeholder`: a plain
   * dim arc (charge and energy, until Brendan decides their look).
   */
  readonly tone: 'heat' | 'reload' | 'blocked' | 'placeholder';
  /** A heat gun's re-arm point, 0 … 1 along the arc: a small tick. */
  readonly marker: number | undefined;
  /** Overheated: blinks red until it cools to the marker. */
  readonly alert: boolean;
  /** Ready and nothing changing: drawn faint (Brendan: dim when ready). */
  readonly dim: boolean;
  /** Ready to fire (a reload's flash when this turns true). */
  readonly ready: boolean;
}

/** One small plain circle per round or charge (Brendan): magazines and deployables. */
export interface PipGauge {
  readonly kind: 'pips';
  readonly side: GaugeSide;
  /** Per pip: 0 empty … 1 full; in between it's refilling (drawn as a clock wedge). */
  readonly pips: readonly number[];
  readonly dim: boolean;
}

/** Below this heat a gun counts as cold, so its gauge dims. */
const COLD = 0.02;

/**
 * The crosshair's gauges for the player's weapons (P7): one per side, the
 * first weapon on each trigger. Heat and reload fill an arc; magazines and
 * deployables (stock) are pips; charge and energy are a plain arc for now
 * (T-160). Each dims when full or ready and nothing is changing.
 */
export function crosshairGauges(weapons: readonly WeaponGauge[]): CrosshairGauge[] {
  const gauges: CrosshairGauge[] = [];
  const taken = new Set<GaugeSide>();
  for (const weapon of weapons) {
    const side = SIDE_OF[weapon.slot];
    if (taken.has(side)) {
      continue;
    }
    taken.add(side);
    gauges.push(gaugeFor(weapon, side));
  }
  return gauges;
}

function gaugeFor(weapon: WeaponGauge, side: GaugeSide): CrosshairGauge {
  switch (weapon.kind) {
    case 'heat': {
      const fill = clamp01(weapon.heat);
      const dim = fill < COLD && !weapon.overheated;
      const base = { kind: 'arc', side, fill, tone: 'heat', marker: weapon.rearmAt } as const;
      return { ...base, alert: weapon.overheated, dim, ready: !weapon.overheated };
    }
    case 'reload': {
      if (weapon.charging === true) {
        return placeholder(side, weapon.progress);
      }
      const fill = clamp01(weapon.progress);
      const tone = weapon.planted ? 'reload' : 'blocked';
      const ready = weapon.ready && weapon.planted;
      const dim = ready && fill >= 1;
      return { kind: 'arc', side, fill, tone, marker: undefined, alert: false, dim, ready };
    }
    case 'charge': {
      if (weapon.source === 'magazine' || weapon.source === 'stock') {
        const pips = weapon.rounds.map(clamp01);
        return { kind: 'pips', side, pips, dim: pips.every((pip) => pip >= 1) };
      }
      return placeholder(side, weapon.loaded / Math.max(1, weapon.rounds.length));
    }
    case 'energy':
      return placeholder(side, weapon.energy);
  }
}

/** Charge and energy weapons, until their look is decided (T-160): a plain dim arc. */
function placeholder(side: GaugeSide, fill: number): ArcGauge {
  return {
    kind: 'arc',
    side,
    fill: clamp01(fill),
    tone: 'placeholder',
    marker: undefined,
    alert: false,
    dim: true,
    ready: true,
  };
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** The HUD heat bar's colors (`Hud.ts`), as [at, r, g, b], so the arc warms the same way. */
const HEAT_STOPS: readonly (readonly [number, number, number, number])[] = [
  [0, 194, 204, 75],
  [0.25, 227, 208, 74],
  [0.5, 232, 145, 58],
  [0.75, 224, 83, 61],
  [1, 224, 83, 61],
];

/** A heat gauge's color at `heat` (0 … 1): yellow-green through orange to red, like the HUD bar. */
export function heatColor(heat: number): readonly [number, number, number] {
  const h = clamp01(heat);
  for (let i = 1; i < HEAT_STOPS.length; i++) {
    const below = HEAT_STOPS[i - 1];
    const above = HEAT_STOPS[i];
    if (below === undefined || above === undefined || h > above[0]) {
      continue;
    }
    const t = (h - below[0]) / (above[0] - below[0]);
    return [
      Math.round(below[1] + (above[1] - below[1]) * t),
      Math.round(below[2] + (above[2] - below[2]) * t),
      Math.round(below[3] + (above[3] - below[3]) * t),
    ];
  }
  return [224, 83, 61];
}
