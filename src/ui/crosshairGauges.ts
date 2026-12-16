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

/** An arc that fills (heat, reload, the railgun's charge, the reactor's energy). */
export interface ArcGauge {
  readonly kind: 'arc';
  readonly side: GaugeSide;
  /** 0 … 1 along the arc, from its bottom end up. */
  readonly fill: number;
  /**
   * `heat`: colored by `fill` (the HUD's heat colors); `reload`: the HUD's
   * reload colors (darker tan filling, cream once `ready`);
   * `blocked`: gray (can't fire: the mortar moving); `charge`: the railgun
   * charging, its beam's blue (`chargeColor`, P20); `energy`: the HUD's reactor colors (P19).
   */
  readonly tone: 'heat' | 'reload' | 'blocked' | 'charge' | 'energy';
  /** Where an overheated gun or a locked reactor fires again, 0 … 1 along the arc: a small tick. */
  readonly marker: number | undefined;
  /** Overheated (the arc blinks red) or reactor locked (the tick does) until it reaches the marker. */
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
  /** Per round: loaded or not (Brendan, P7c: empty while reloading, filled once loaded). Drawn as dashes (P13). */
  readonly loaded: readonly boolean[];
  /** Per round: about to fire while the trigger is held (pod and swarm): drawn orange (Brendan). */
  readonly armed: readonly boolean[];
  /**
   * A magazine reloading (P18, Brendan): its loaded rounds stay the reloading
   * color, as on the HUD, until the whole magazine is back, then turn cream together.
   */
  readonly reloading: boolean;
}

/**
 * The crosshair's gauges for the player's weapons (P7): one per side, the
 * first weapon on each trigger. Heat and reload fill an arc; magazines,
 * deployables (stock) and the pod's and swarm's rounds are rounds (dashes, P13); the
 * railgun's charge and the reactor's energy are arcs (P19). Always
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
    gauges.push(gaugeFor(weapon, side));
  }
  return gauges;
}

/**
 * Everything a gauge's drawing depends on, as one string: the crosshair
 * redraws a side only when this changes (M7-3b). An alert blinks, so it also
 * depends on the blink (`blinkOn`); the railgun's blink follows its `fill`.
 */
export function gaugeKey(gauge: CrosshairGauge | undefined, blinkOn: boolean): string {
  if (gauge === undefined) {
    return '';
  }
  const alert = gauge.kind === 'arc' && gauge.alert;
  return JSON.stringify(gauge) + (alert && blinkOn ? '*' : '');
}

function gaugeFor(weapon: WeaponGauge, side: GaugeSide): CrosshairGauge {
  switch (weapon.kind) {
    case 'heat': {
      const fill = clamp01(weapon.heat);
      const base = { kind: 'arc', side, fill, tone: 'heat', marker: weapon.rearmAt } as const;
      return { ...base, alert: weapon.overheated, ready: !weapon.overheated };
    }
    case 'reload': {
      if (weapon.charging === true) {
        // The railgun (P19): its arc refills with the recharge, then again with the charge.
        const fill = clamp01(weapon.progress);
        return {
          kind: 'arc',
          side,
          fill,
          tone: 'charge',
          marker: undefined,
          alert: false,
          ready: true,
        };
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
        return { kind: 'rounds', side, loaded: salvos, armed, reloading: weapon.reloading };
      }
      return { kind: 'rounds', side, loaded, armed: weapon.armed, reloading: weapon.reloading };
    }
    case 'energy': {
      // The shared reactor, as the HUD's bar (P19): the tick is where a locked one frees up.
      const fill = clamp01(weapon.energy);
      const base = { kind: 'arc', side, fill, tone: 'energy', marker: weapon.rearmAt } as const;
      return { ...base, alert: weapon.locked, ready: !weapon.locked };
    }
  }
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

/** The railgun's charge, after its beam's blues (`RAIL_BEAM`): dull as it starts, bright cyan when full. */
const CHARGE_FROM = [62, 88, 140] as const;
const CHARGE_TO = [120, 210, 255] as const;

/** The railgun's charge color at `charge` (0 … 1), on the crosshair and the HUD alike (P20, Brendan). */
export function chargeColor(charge: number): readonly [number, number, number] {
  const t = clamp01(charge);
  return [
    Math.round(CHARGE_FROM[0] + (CHARGE_TO[0] - CHARGE_FROM[0]) * t),
    Math.round(CHARGE_FROM[1] + (CHARGE_TO[1] - CHARGE_FROM[1]) * t),
    Math.round(CHARGE_FROM[2] + (CHARGE_TO[2] - CHARGE_FROM[2]) * t),
  ];
}

/** The charge (0 … 1) from which the railgun's gauge blinks, how often, and how faint it gets. */
const CHARGE_BLINK = { from: 2 / 3, times: 2, dim: 0.2 } as const;

/**
 * The railgun gauge's brightness (× its opacity) at `charge` (P21, Brendan):
 * it blinks twice over the last third, so you see the shot coming, and is lit
 * as it fires. From the charge itself, so crosshair and HUD blink together.
 */
export function chargeBrightness(charge: number): number {
  const { from, times, dim } = CHARGE_BLINK;
  if (charge < from || charge >= 1) {
    return 1;
  }
  const blinks = ((charge - from) / (1 - from)) * times;
  return blinks % 1 < 0.5 ? dim : 1;
}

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
