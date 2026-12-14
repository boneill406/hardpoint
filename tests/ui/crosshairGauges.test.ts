import { describe, expect, it } from 'vitest';
import { crosshairGauges, heatColor } from '../../src/ui/crosshairGauges';
import type { ChargeGauge, HeatGauge, ReloadGauge } from '../../src/ui/hudState';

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
  it('the slice loadout: MG heat on the left, cannon reload on the right, mines as pips below', () => {
    const gauges = crosshairGauges([cannon(1), mg(0), pips('stock', [1, 1, 1])]);
    expect(gauges.map((gauge) => [gauge.side, gauge.kind])).toEqual([
      ['right', 'arc'],
      ['left', 'arc'],
      ['bottom', 'pips'],
    ]);
  });

  it('dims when ready and nothing is changing; brightens while reloading or hot', () => {
    const [readyCannon, coldMg, fullMines] = crosshairGauges([
      cannon(1),
      mg(0),
      pips('stock', [1, 1, 1]),
    ]);
    expect([readyCannon?.dim, coldMg?.dim, fullMines?.dim]).toEqual([true, true, true]);
    const [reloading, hot, spent] = crosshairGauges([
      cannon(0.4),
      mg(0.5),
      pips('stock', [1, 1, 0.2]),
    ]);
    expect([reloading?.dim, hot?.dim, spent?.dim]).toEqual([false, false, false]);
  });

  it('a heat arc fills with heat, has the re-arm tick, and alerts when overheated', () => {
    const [gauge] = crosshairGauges([mg(1, true)]);
    expect(gauge).toMatchObject({ kind: 'arc', tone: 'heat', fill: 1, marker: 0.3, alert: true });
  });

  it('a mortar that is moving shows its arc blocked, not ready', () => {
    const [gauge] = crosshairGauges([cannon(1, false)]);
    expect(gauge).toMatchObject({ tone: 'blocked', ready: false, dim: false });
  });

  it('magazines are pips too; charge and volley weapons get the plain placeholder arc', () => {
    const magazine = { ...pips('magazine', [1, 1, 0, 0]), slot: 'primary' as const };
    expect(crosshairGauges([magazine])[0]?.kind).toBe('pips');
    const pod = { ...pips('charge', [1, 1]), slot: 'primary' as const };
    expect(crosshairGauges([pod])[0]).toMatchObject({ kind: 'arc', tone: 'placeholder' });
  });

  it('only the first weapon on each trigger gets a gauge', () => {
    expect(crosshairGauges([cannon(1), cannon(0.5)])).toHaveLength(1);
  });
});

describe('heatColor', () => {
  it('matches the HUD heat bar: yellow-green cold, orange half way, red from three quarters', () => {
    expect(heatColor(0)).toEqual([194, 204, 75]);
    expect(heatColor(0.5)).toEqual([232, 145, 58]);
    expect(heatColor(0.9)).toEqual([224, 83, 61]);
  });
});
