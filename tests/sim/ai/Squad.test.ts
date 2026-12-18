import { describe, expect, it } from 'vitest';
import { Squad } from '../../../src/sim/ai/Squad';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { RIFLE_AI } from '../../../src/sim/defs/ai';

// Bounding (P2c): one team sets off only while the other holds its places and shoots.

const HERE = Vec2.ZERO;

/** Two men a team: 1, 2 base; 3, 4 flank. */
function squad(): Squad {
  const made = new Squad(RIFLE_AI.squad);
  made.report(1, 'base', HERE, true, false);
  made.report(2, 'base', HERE, true, false);
  made.report(3, 'flank', HERE, true, false);
  made.report(4, 'flank', HERE, true, false);
  return made;
}

describe('Squad: bounding (P2c)', () => {
  it('a man may set off while the other team holds and shoots', () => {
    expect(squad().mayMove(1, 10)).toBe(true);
  });

  it('nobody of the other team shooting, he holds', () => {
    const made = squad();
    made.report(3, 'flank', HERE, false, false);
    made.report(4, 'flank', HERE, false, false);
    expect(made.mayMove(1, 10)).toBe(false);
  });

  it('while one of the other team is on his way, he holds', () => {
    const made = squad();
    made.report(3, 'flank', HERE, false, true);
    expect(made.mayMove(1, 10)).toBe(false);
    // His own team moving is no bar.
    expect(made.mayMove(4, 10)).toBe(true);
  });

  it('with both teams wanting to go, the one that went last waits its turn', () => {
    const made = squad();
    // A flank man sets off; a base man who wants to go meanwhile is held, tick after tick.
    expect(made.mayMove(3, 20)).toBe(true);
    made.report(3, 'flank', HERE, false, true);
    for (let tick = 21; tick < 30; tick++) expect(made.mayMove(1, tick)).toBe(false);
    // The flank man gets there. His mate asks first, but it is the base's turn.
    made.report(3, 'flank', HERE, true, false);
    expect(made.mayMove(4, 30)).toBe(false);
    expect(made.mayMove(1, 30)).toBe(true);
  });

  it('the team that went last goes again if the other does not want to', () => {
    const made = squad();
    expect(made.mayMove(1, 10)).toBe(true);
    expect(made.mayMove(2, 40)).toBe(true);
  });

  it('with the other team all gone, he needs nobody', () => {
    const made = new Squad(RIFLE_AI.squad);
    made.report(1, 'base', HERE, false, false);
    expect(made.mayMove(1, 10)).toBe(true);
  });
});
