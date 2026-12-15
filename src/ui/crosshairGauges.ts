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
export type CrosshairGauge = ArcGauge | RoundsGauge;

/** An arc that fills (heat, reload; charge and energy as a placeholder). */
export interface ArcGauge {
  readonly kind: 'arc';
  readonly side: GaugeSide;
  /** The weapon's def name, for its icon (P17). */
  readonly name: string;
  /** 0 … 1 along the arc, from its bottom end up. */
  readonly fill: number;
  /**
   * `heat`: colored by `fill` (the HUD's heat colors); `reload`: the HUD's
   * reload colors (darker tan filling, cream once `ready`);
   * `blocked`: gray (can't fire: the mortar moving); `placeholder`: a plain
   * dim arc (charge and energy, until Brendan decides their look).
   */
  readonly tone: 'heat' | 'reload' | 'blocked' | 'placeholder';
  /** A heat gun's re-arm point, 0 … 1 along the arc: a small tick. */
  readonly marker: number | undefined;
  /** Overheated: blinks red until it cools to the marker. */
  readonly alert: boolean;
  /** Ready to fire (a reload turns cream). */
  readonly ready: boolean;
}

/**
 * One small plain circle per round or charge (Brendan): magazines, deployables,
 * and the rocket pod's and swarm's rounds (P7b).
 */
export interface RoundsGauge {
  readonly kind: 'rounds';
  readonly side: GaugeSide;
  /** The weapon's def name, for its icon (P17). */
  readonly name: string;
  /** Per round: loaded or not (Brendan, P7c: empty while reloading, filled once loaded). Drawn as dashes (P13). */
  readonly loaded: readonly boolean[];
  /** Per round: about to fire while the trigger is held (pod and swarm): drawn orange (Brendan). */
  readonly armed: readonly boolean[];
}

/**
 * The crosshair's gauges for the player's weapons (P7): one per side, the
 * first weapon on each trigger. Heat and reload fill an arc; magazines,
 * deployables (stock) and the pod's and swarm's rounds are rounds (dashes, P13); the
 * railgun's charge and energy weapons are a plain arc for now (T-160). Always
 * fully visible (Brendan, P7b: no fading when unused).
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
    gauges.push({ ...gaugeFor(weapon, side), name: weapon.name });
  }
  return gauges;
}

/** A gauge before its weapon's name is added. */
type Unnamed<T> = T extends CrosshairGauge ? Omit<T, 'name'> : never;

function gaugeFor(weapon: WeaponGauge, side: GaugeSide): Unnamed<CrosshairGauge> {
  switch (weapon.kind) {
    case 'heat': {
      const fill = clamp01(weapon.heat);
      const base = { kind: 'arc', side, fill, tone: 'heat', marker: weapon.rearmAt } as const;
      return { ...base, alert: weapon.overheated, ready: !weapon.overheated };
    }
    case 'reload': {
      if (weapon.charging === true) {
        return placeholder(side, weapon.progress);
      }
      const fill = clamp01(weapon.progress);
      const tone = weapon.planted ? 'reload' : 'blocked';
      const ready = weapon.ready && weapon.planted;
      return { kind: 'arc', side, fill, tone, marker: undefined, alert: false, ready };
    }
    case 'charge': {
      const loaded = weapon.rounds.map((round) => round >= LOADED);
      if (weapon.groupSize !== undefined && weapon.groupSize > 0) {
        // One round per salvo (the swarm: 18 rounds, 3 dashes; Brendan P12): full once its whole salvo is loaded, armed if any of it is.
        const salvos = groups(loaded, weapon.groupSize).map((salvo) => salvo.every(Boolean));
        const armed = groups(weapon.armed, weapon.groupSize).map((salvo) => salvo.some(Boolean));
        return { kind: 'rounds', side, loaded: salvos, armed };
      }
      return { kind: 'rounds', side, loaded, armed: weapon.armed };
    }
    case 'energy':
      return placeholder(side, weapon.energy);
  }
}

/** The railgun's charge and energy weapons, until their look is decided (T-160): a plain arc. */
function placeholder(side: GaugeSide, fill: number): Omit<ArcGauge, 'name'> {
  return {
    kind: 'arc',
    side,
    fill: clamp01(fill),
    tone: 'placeholder',
    marker: undefined,
    alert: false,
    ready: true,
  };
}

/** `values` in consecutive groups of `size`. */
function groups<T>(values: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < values.length; i += size) {
    out.push(values.slice(i, i + size));
  }
  return out;
}

/** A round counts as loaded once its reload is done (float error aside). */
const LOADED = 1 - 1e-6;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** The HUD heat bar's colors (`Hud.ts`), as [at, r, g, b], so the arc warms the same way. */
export const HEAT_STOPS: readonly (readonly [number, number, number, number])[] = [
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
