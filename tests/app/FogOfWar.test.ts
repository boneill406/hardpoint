import { describe, expect, it } from 'vitest';
import { FogOfWar, type FogScene } from '../../src/app/FogOfWar';
import { Vec2 } from '../../src/sim/core/Vec2';

const BOUNDS = { minX: -20, maxX: 20, minZ: -20, maxZ: 20 };
const HULL = { length: 3, width: 2 };
const ENEMY = 9;
const wall = { center: new Vec2(0, 5), width: 8, depth: 1 };

function scene(enemy: Vec2, extra: Partial<FogScene> = {}): FogScene {
  return {
    eyes: [{ id: 1, at: Vec2.ZERO }],
    targets: [{ id: ENEMY, transform: { position: enemy, heading: 0 }, hull: HULL }],
    cover: [wall],
    bounds: BOUNDS,
    smoke: [],
    ...extra,
  };
}
const HIDDEN = new Vec2(0, 10);
const OPEN = new Vec2(0, -10);

describe('FogOfWar', () => {
  it('hides an enemy behind cover and shows one in the open', () => {
    const fog = new FogOfWar();
    fog.update(true, scene(HIDDEN), 1);
    expect(fog.sees(ENEMY)).toBe(false);
    expect(fog.fading.get(ENEMY)).toBe(0);
    fog.update(true, scene(OPEN), 1);
    expect(fog.sees(ENEMY)).toBe(true);
    expect(fog.fading.has(ENEMY)).toBe(false);
  });

  it('fades an enemy over 0.2 s each way', () => {
    const fog = new FogOfWar();
    fog.update(true, scene(OPEN), 1);
    fog.update(true, scene(HIDDEN), 0.1);
    expect(fog.fading.get(ENEMY)).toBeCloseTo(0.5);
    fog.update(true, scene(HIDDEN), 0.1);
    expect(fog.fading.get(ENEMY)).toBeCloseTo(0);
    fog.update(true, scene(OPEN), 0.05);
    expect(fog.fading.get(ENEMY)).toBeCloseTo(0.25);
  });

  it('shows an enemy once a corner of its hull sticks out, though its middle is hidden', () => {
    const fog = new FogOfWar();
    // Past the wall's end the sight line at z = 7 crosses x = 6.2.
    const middleHidden = new Vec2(5.7, 7);
    fog.update(true, scene(middleHidden, { targets: [] }), 1);
    fog.update(true, scene(middleHidden), 1);
    expect(fog.sees(ENEMY)).toBe(true);
    fog.update(true, scene(new Vec2(4, 8)), 1);
    expect(fog.sees(ENEMY)).toBe(false);
  });

  it('shows what an ally sees and you do not', () => {
    const fog = new FogOfWar();
    const eyes = [
      { id: 1, at: Vec2.ZERO },
      { id: 2, at: new Vec2(15, 12) },
    ];
    fog.update(true, scene(HIDDEN, { eyes }), 1);
    expect(fog.sees(ENEMY)).toBe(true);
  });

  it('hides an enemy behind smoke, but not one right beside you in it', () => {
    const fog = new FogOfWar();
    const smoke = [{ center: new Vec2(0, -5), radius: 3 }];
    fog.update(true, scene(OPEN, { smoke }), 1);
    expect(fog.sees(ENEMY)).toBe(false);
    fog.update(true, scene(new Vec2(0, -2.5), { smoke }), 1);
    expect(fog.sees(ENEMY)).toBe(true);
  });

  it('redraws the ground only when an eye or the cover moved', () => {
    const fog = new FogOfWar();
    fog.update(true, scene(OPEN), 1);
    expect(fog.takeGround()).toHaveLength(1);
    fog.update(true, scene(HIDDEN), 1);
    expect(fog.takeGround()).toBeUndefined();
    fog.update(true, scene(OPEN, { eyes: [{ id: 1, at: new Vec2(1, 0) }] }), 1);
    expect(fog.takeGround()).toHaveLength(1);
    fog.update(true, scene(HIDDEN, { cover: [] }), 1);
    expect(fog.takeGround()).toHaveLength(1);
    expect(fog.sees(ENEMY)).toBe(true);
  });

  it('brings your own sight up to date every frame and the others in turn', () => {
    const fog = new FogOfWar();
    const eyes = (shift: number): FogScene['eyes'] =>
      Array.from({ length: 7 }, (_, i) => ({ id: i + 1, at: new Vec2(i + shift, -3) }));
    fog.update(true, scene(OPEN, { eyes: eyes(0) }), 1);
    const moved = (): boolean[] => {
      const ground = fog.takeGround();
      return ground === undefined || ground === 'off'
        ? []
        : ground.map((fan, i) => fan.eye.x === i + 1);
    };
    fog.update(true, scene(OPEN, { eyes: eyes(1) }), 1);
    expect(moved()).toEqual([true, true, true, false, false, false, false]);
    fog.update(true, scene(OPEN, { eyes: eyes(1) }), 1);
    fog.update(true, scene(OPEN, { eyes: eyes(1) }), 1);
    expect(moved()).toEqual(Array(7).fill(true));
  });

  it('redraws the ground at most every 0.05 s', () => {
    const fog = new FogOfWar();
    const at = (x: number): FogScene => scene(OPEN, { eyes: [{ id: 1, at: new Vec2(x, 0) }] });
    fog.update(true, at(0), 0.016);
    expect(fog.takeGround()).toBeDefined();
    fog.update(true, at(1), 0.016);
    expect(fog.takeGround()).toBeUndefined();
    fog.update(true, at(1), 0.04);
    expect(fog.takeGround()).toBeDefined();
  });

  it('keeps the last sight when nobody on your side is left', () => {
    const fog = new FogOfWar();
    fog.update(true, scene(OPEN), 1);
    fog.takeGround();
    fog.update(true, scene(HIDDEN, { eyes: [] }), 1);
    expect(fog.takeGround()).toBeUndefined();
    expect(fog.sees(ENEMY)).toBe(false);
  });

  it('shows everyone at full strength when switched off, and lifts the dark once', () => {
    const fog = new FogOfWar();
    fog.update(true, scene(HIDDEN), 1);
    fog.takeGround();
    fog.update(false, scene(HIDDEN), 1);
    expect(fog.sees(ENEMY)).toBe(true);
    expect(fog.fading.size).toBe(0);
    expect(fog.takeGround()).toBe('off');
    expect(fog.takeGround()).toBeUndefined();
  });
});
