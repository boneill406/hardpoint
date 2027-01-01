import { describe, expect, it } from 'vitest';
import { LOB_AIM } from '../../src/input/bindings';
import { LobAim, type LobAimFrame } from '../../src/input/LobAim';
import { Vec2 } from '../../src/sim/core/Vec2';
import { MACHINE_GUN, MORTAR } from '../../src/sim/defs/weapons';

const LOB = MORTAR.projectile.arc;
const STRAIGHT = MACHINE_GUN.projectile.arc;
const NONE = { primary: false, secondary: false, utility: false };
const DT = 1 / 60;
const CROSSING = { id: 7, position: new Vec2(0, 20), velocity: new Vec2(4, 0) };
const frame = (changes: Partial<LobAimFrame> = {}): LobAimFrame => ({
  heading: 0,
  from: Vec2.ZERO,
  turretHeading: 0,
  byHand: new Vec2(0, 12),
  weapons: [
    { slot: 'primary', arc: LOB },
    { slot: 'secondary', arc: STRAIGHT },
  ],
  held: NONE,
  targets: [CROSSING],
  ...changes,
});
const SECOND: Partial<LobAimFrame> = {
  weapons: [
    { slot: 'primary', arc: STRAIGHT },
    { slot: 'secondary', arc: LOB },
  ],
};

describe('LobAim', () => {
  it('leaves the aim alone with nothing lobbed fitted', () => {
    const weapons = [{ slot: 'primary', arc: undefined }] as const;
    expect(new LobAim(LOB_AIM).update(frame({ weapons }), DT)).toBeUndefined();
  });

  it('goes where you set it by hand with nobody near the look', () => {
    const aimed = new LobAim(LOB_AIM).update(frame({ targets: [] }), DT);
    expect(aimed).toMatchObject({ point: new Vec2(0, 12), locked: undefined });
  });

  it('a lobbed main gun leads its enemy, but goes back to the crosshair while only the machine gun fires', () => {
    const aim = new LobAim(LOB_AIM);
    expect(aim.update(frame(), DT)?.point.x).toBeGreaterThan(3);
    const gunning = aim.update(frame({ held: { ...NONE, secondary: true } }), DT);
    expect(gunning?.point.x).toBeCloseTo(0);
    expect(gunning?.fire.secondary).toBe(true);
  });

  it('a lobbed second weapon turns the turret only while you fire it', () => {
    const aim = new LobAim(LOB_AIM);
    expect(aim.update(frame(SECOND), DT)?.point.x).toBeCloseTo(0);
    const fired = aim.update(frame({ ...SECOND, held: { ...NONE, secondary: true } }), DT);
    expect(fired?.point.x).toBeGreaterThan(3);
  });

  it('a tap waits for the turret to come round, then fires once', () => {
    const aim = new LobAim(LOB_AIM);
    const tap = aim.update(frame({ ...SECOND, held: { ...NONE, secondary: true } }), DT);
    expect(tap?.fire.secondary).toBe(false);
    const lead = tap?.point.heading() ?? 0;
    expect(aim.update(frame(SECOND), DT)?.fire.secondary).toBe(false);
    expect(aim.update(frame({ ...SECOND, turretHeading: lead }), DT)?.fire.secondary).toBe(true);
    expect(aim.update(frame({ ...SECOND, turretHeading: lead }), DT)?.fire.secondary).toBe(false);
  });

  it('a turret too slow to come round fires anyway before long', () => {
    const aim = new LobAim(LOB_AIM);
    const held = frame({ ...SECOND, held: { ...NONE, secondary: true } });
    const fired = Array.from({ length: 30 }, () => aim.update(held, DT)?.fire.secondary);
    const first = fired.indexOf(true);
    expect(first).toBeGreaterThan(5);
    expect(first * DT).toBeLessThan(LOB_AIM.patience + 0.05);
    expect(fired.slice(first).every((on) => on === true)).toBe(true);
  });
});
