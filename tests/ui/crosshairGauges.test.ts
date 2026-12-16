import { describe, expect, it } from 'vitest';
import {
  chargeBrightness,
  chargeColor,
  crosshairGauges,
  heatColor,
  gaugeKey,
} from '../../src/ui/crosshairGauges';
import type { ChargeGauge, EnergyGauge, HeatGauge, ReloadGauge } from '../../src/ui/hudState';

const cannon = (progress: number, planted = true): ReloadGauge => ({
  kind: 'reload',
  name: 'Light cannon',
  slot: 'primary',
  progress,
  ready: progress >= 1,
  planted,
});
const mg = (heat: number, overheated = false): HeatGauge => ({
  kind: 'heat',
  name: 'Machine gun',
  slot: 'secondary',
  heat,
  overheated,
  rearmAt: 0.3,
});
const pips = (source: ChargeGauge['source'], rounds: number[]): ChargeGauge => ({
  kind: 'charge',
  source,
  name: 'Mine layer',
  slot: 'utility',
  phase: 'idle',
  volley: 0,
  rounds,
  armed: rounds.map(() => false),
  loaded: rounds.filter((round) => round >= 1).length,
  reloading: false,
});

describe('crosshairGauges', () => {
  it('the slice loadout: MG heat on the left, cannon reload on the right, mines as rounds below', () => {
    const gauges = crosshairGauges([cannon(1), mg(0), pips('stock', [1, 1, 1])]);
    expect(gauges.map((gauge) => [gauge.side, gauge.kind])).toEqual([
      ['right', 'arc'],
      ['left', 'arc'],
      ['bottom', 'rounds'],
    ]);
  });

  it('a heat arc fills with heat, has the re-arm tick, and alerts when overheated', () => {
    const [gauge] = crosshairGauges([mg(1, true)]);
    expect(gauge).toMatchObject({ kind: 'arc', tone: 'heat', fill: 1, marker: 0.3, alert: true });
  });

  it('a mortar that is moving shows its arc blocked, not ready', () => {
    const [gauge] = crosshairGauges([cannon(1, false)]);
    expect(gauge).toMatchObject({ tone: 'blocked', ready: false });
  });

  it('a reloading magazine says so, so its loaded rounds keep the reloading color (P18)', () => {
    const magazine = {
      ...pips('magazine', [1, 1, 0.4, 0]),
      slot: 'primary' as const,
      reloading: true,
    };
    expect(crosshairGauges([magazine])[0]).toMatchObject({
      loaded: [true, true, false, false],
      reloading: true,
    });
    const full = { ...magazine, rounds: [1, 1, 1, 1], reloading: false };
    expect(crosshairGauges([full])[0]).toMatchObject({ reloading: false });
  });

  it('magazines are rounds too', () => {
    const magazine = { ...pips('magazine', [1, 1, 0, 0]), slot: 'primary' as const };
    expect(crosshairGauges([magazine])[0]).toMatchObject({
      kind: 'rounds',
      loaded: [true, true, false, false],
    });
  });

  it("the rocket pod's rounds are rounds, the ones about to fire marked armed", () => {
    const pod = {
      ...pips('charge', [1, 1, 1, 0.5]),
      slot: 'primary' as const,
      phase: 'charging' as const,
      armed: [true, true, false, false],
    };
    expect(crosshairGauges([pod])[0]).toMatchObject({
      kind: 'rounds',
      armed: [true, true, false, false],
    });
  });

  it('a round still reloading shows empty, not part-filled', () => {
    const gauge = crosshairGauges([pips('stock', [1, 0.6, 0])])[0];
    expect(gauge).toMatchObject({ loaded: [true, false, false] });
  });

  it("the swarm's 18 rounds are three rounds, one per salvo: full once a whole salvo is loaded", () => {
    // Salvo 1 loaded; salvo 2 one round short; salvo 3 empty.
    const rounds = Array.from({ length: 18 }, (_, i) => (i < 11 ? 1 : i === 11 ? 0.4 : 0));
    const armed = rounds.map((_, i) => i < 6);
    const swarm = {
      ...pips('volley', rounds),
      slot: 'secondary' as const,
      groupSize: 6,
      armed,
    };
    expect(crosshairGauges([swarm])[0]).toMatchObject({
      kind: 'rounds',
      loaded: [true, false, false],
      armed: [true, false, false],
    });
  });

  it('the railgun recharges as a reload, then fills again in its own color as it charges (P19)', () => {
    expect(crosshairGauges([cannon(0.5)])[0]).toMatchObject({ tone: 'reload', ready: false });
    const charging = { ...cannon(0.5), ready: true, charging: true };
    expect(crosshairGauges([charging])[0]).toMatchObject({ tone: 'charge', fill: 0.5 });
  });

  it('an energy weapon shows the reactor: its energy, the re-arm tick, an alert while locked (P19)', () => {
    const laser = (energy: number, locked: boolean): EnergyGauge => ({
      kind: 'energy',
      name: 'Laser',
      slot: 'primary',
      energy,
      locked,
      rearmAt: 0.25,
      charging: false,
    });
    const arc = { kind: 'arc', tone: 'energy', marker: 0.25 };
    expect(crosshairGauges([laser(0.6, false)])[0]).toMatchObject({
      ...arc,
      fill: 0.6,
      alert: false,
    });
    expect(crosshairGauges([laser(0.1, true)])[0]).toMatchObject({
      ...arc,
      fill: 0.1,
      alert: true,
    });
  });

  it('only the first weapon on each trigger gets a gauge', () => {
    expect(crosshairGauges([cannon(1), cannon(0.5)])).toHaveLength(1);
  });
});

describe('gaugeKey', () => {
  const key = (weapon: Parameters<typeof crosshairGauges>[0][number], blinkOn = true): string =>
    gaugeKey(crosshairGauges([weapon])[0], blinkOn);

  it('stays the same while nothing to draw changes, whatever the blink (M7-3b)', () => {
    expect(key(cannon(1), true)).toBe(key(cannon(1), false));
    expect(key(pips('stock', [1, 1, 0]))).toBe(key(pips('stock', [1, 1, 0])));
  });

  it('changes with the fill, the rounds, and the blink of an overheated gun', () => {
    expect(key(cannon(0.5))).not.toBe(key(cannon(0.51)));
    expect(key(pips('stock', [1, 1, 0]))).not.toBe(key(pips('stock', [1, 0, 0])));
    expect(key(mg(1, true), true)).not.toBe(key(mg(1, true), false));
    expect(gaugeKey(undefined, true)).not.toBe(key(cannon(1)));
  });
});

describe('chargeColor', () => {
  it('starts a dull blue and brightens all the way to full charge (P20)', () => {
    expect(chargeColor(0)).toEqual([62, 88, 140]);
    expect(chargeColor(1)).toEqual([120, 210, 255]);
    const steps = [0, 0.25, 0.5, 0.75, 1].map((charge) => chargeColor(charge));
    for (const [i, [r, g, b]] of steps.entries()) {
      expect(b).toBeGreaterThan(g);
      expect(g).toBeGreaterThan(r);
      const before = steps[i - 1];
      if (before !== undefined) {
        expect(r + g + b).toBeGreaterThan(before[0] + before[1] + before[2]);
      }
    }
  });

  it('stays in range past either end', () => {
    expect(chargeColor(-1)).toEqual(chargeColor(0));
    expect(chargeColor(2)).toEqual(chargeColor(1));
  });
});

describe('chargeBrightness', () => {
  it('blinks exactly twice late in the charge, and is lit as it fires (P21)', () => {
    // The railgun's 1.2 s charge, tick by tick.
    const ticks = 72;
    const lit = Array.from({ length: ticks + 1 }, (_, i) => chargeBrightness(i / ticks) === 1);
    const dips = lit.filter((on, i) => !on && lit[i - 1] === true).length;
    expect(dips).toBe(2);
    expect(lit.slice(0, ticks / 2)).not.toContain(false);
    expect(lit.slice(-3)).toEqual([true, true, true]);
  });
});

describe('heatColor', () => {
  it('matches the HUD heat bar: yellow-green cold, orange half way, red from three quarters', () => {
    expect(heatColor(0)).toEqual([194, 204, 75]);
    expect(heatColor(0.5)).toEqual([232, 145, 58]);
    expect(heatColor(0.9)).toEqual([224, 83, 61]);
  });
});
