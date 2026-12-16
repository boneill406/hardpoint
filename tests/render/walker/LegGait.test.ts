import { describe, expect, it } from 'vitest';
import { LegGait, type Foot, type HipMotion } from '../../../src/render/views/walker/LegGait';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { WALKER } from '../../../src/sim/defs/vehicles';

const FRAME = 1 / 60;
const { topSpeed, turnRate } = WALKER.locomotion as { topSpeed: number; turnRate: number };

interface Walk {
  readonly frames: readonly { readonly hips: HipMotion; readonly feet: readonly [Foot, Foot] }[];
  readonly footfalls: number;
}

/** Hips moving steadily for `seconds`, then standing for `rest`. */
function walk(velocity: Vec2, turning: number, seconds: number, rest = 0, frame = FRAME): Walk {
  let hips: HipMotion = { position: Vec2.ZERO, heading: 0, velocity, angularVelocity: turning };
  const gait = new LegGait({ ...hips, velocity: Vec2.ZERO, angularVelocity: 0 });
  const frames: Walk['frames'][number][] = [{ hips, feet: [...gait.feet] }];
  let footfalls = 0;
  for (let t = 0; t < seconds + rest; t += frame) {
    const moving = t < seconds;
    hips = {
      position: moving ? hips.position.add(velocity.scale(frame)) : hips.position,
      heading: moving ? hips.heading + turning * frame : hips.heading,
      velocity: moving ? velocity : Vec2.ZERO,
      angularVelocity: moving ? turning : 0,
    };
    footfalls += gait.update(hips, frame).length;
    frames.push({ hips, feet: [...gait.feet] });
  }
  return { frames, footfalls };
}

const WALKS: readonly (readonly [string, Walk])[] = [
  ['forward at full speed', walk(new Vec2(0, topSpeed), 0, 4)],
  ['slowly', walk(new Vec2(0, 1), 0, 4)],
  ['sideways', walk(new Vec2(topSpeed, 0), 0, 4)],
  ['backward while turning', walk(new Vec2(0, -topSpeed), turnRate, 4)],
  ['turning on the spot', walk(Vec2.ZERO, turnRate, 4)],
];

describe('LegGait (Brendan’s rules for the walker’s feet)', () => {
  it.each(WALKS)(
    '%s: planted feet never slide or turn, and one is always down',
    (_name, { frames, footfalls }) => {
      expect(footfalls).toBeGreaterThan(4);
      for (let i = 1; i < frames.length; i++) {
        const [before, now] = [frames[i - 1]?.feet, frames[i]?.feet];
        if (before === undefined || now === undefined) throw new Error('no frame');
        expect(now.some((foot) => foot.lift === 0)).toBe(true);
        now.forEach((foot, side) => {
          const was = before[side];
          if (was?.lift === 0 && foot.lift === 0) {
            expect(foot.position.distanceTo(was.position)).toBe(0);
            expect(foot.heading).toBe(was.heading);
          }
        });
      }
    },
  );

  it('steps with the left and right in turn', () => {
    const [, forward] = WALKS[0] ?? [];
    const order: number[] = [];
    for (const { feet } of forward?.frames ?? []) {
      const up = feet.findIndex((foot) => foot.lift > 0);
      if (up >= 0 && order.at(-1) !== up) order.push(up);
    }
    expect(order.length).toBeGreaterThan(8);
  });

  it('stands still with its feet beside its hips, and then leaves them alone', () => {
    const { frames } = walk(new Vec2(0, topSpeed), 0, 1.5, 2);
    const last = frames.at(-1);
    const earlier = frames.at(-30);
    expect(last?.feet).toEqual(earlier?.feet);
    for (const foot of last?.feet ?? []) {
      expect(foot.lift).toBe(0);
      expect(foot.position.distanceTo(last?.hips.position ?? Vec2.ZERO)).toBeLessThan(0.7);
    }
  });

  it('keeps up on a slow machine (20 fps)', () => {
    const { frames } = walk(new Vec2(0, topSpeed), 0, 3, 0, 1 / 20);
    for (const { hips, feet } of frames) {
      for (const foot of feet) {
        expect(foot.position.distanceTo(hips.position)).toBeLessThan(1.5);
      }
    }
  });
});
