import { describe, expect, it } from 'vitest';
import { MENU_BATTLE_TIMES, MenuBattle } from '../../src/app/MenuBattle';

/** Plays one at 10 frames a second; `overAt`: when (s shown) a side is gone. */
function play(still: boolean, overAt: number, seconds: number) {
  const battle = new MenuBattle(still);
  let ticks = 0;
  const steps = [];
  for (let time = 0; time < seconds;) {
    const step = battle.step(0.1, ticks, time > overAt);
    steps.push(step);
    ticks += step.ticks;
    if (step.run !== 'opening') time += 0.1;
    if (step.next) break;
  }
  return { steps, ticks };
}

describe('MenuBattle', () => {
  it('fights its opening in the dark, a few ticks a frame, then the picture comes up', () => {
    const { steps, ticks } = play(false, Infinity, 3);
    const opening = steps.filter((step) => step.run === 'opening');
    expect(opening.every((step) => step.dark === 1 && step.ticks <= 12)).toBe(true);
    expect(ticks).toBe(MENU_BATTLE_TIMES.opening * 60);
    expect(steps.at(-1)).toMatchObject({ run: 'play', dark: 0, next: false });
  });

  it('once a side is gone it holds, goes dark and asks for the next', () => {
    const { steps } = play(false, 10, 60);
    const last = steps.at(-1);
    expect(last).toMatchObject({ dark: 1, next: true });
    const shown = steps.filter((step) => step.run === 'play').length / 10;
    expect(shown).toBeGreaterThan(10 + MENU_BATTLE_TIMES.hold);
    expect(shown).toBeLessThan(10 + MENU_BATTLE_TIMES.hold + MENU_BATTLE_TIMES.fall + 1);
  });

  it('a fight nobody wins ends after its longest time', () => {
    const { steps } = play(false, Infinity, 200);
    expect(steps.at(-1)?.next).toBe(true);
    expect(steps.length / 10).toBeLessThan(MENU_BATTLE_TIMES.longest + 15);
  });

  it('held still (low quality), it comes up and stays, whatever happens', () => {
    const { steps } = play(true, 5, 200);
    expect(steps.at(-1)).toEqual({ run: 'still', ticks: 0, dark: 0, next: false });
    expect(steps.some((step) => step.next)).toBe(false);
  });
});
