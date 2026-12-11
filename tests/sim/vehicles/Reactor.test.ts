import { describe, expect, it } from 'vitest';
import { TICK_SECONDS } from '../../../src/sim/core/time';
import { DEFAULT_REACTOR } from '../../../src/sim/defs/reactor';
import { Reactor } from '../../../src/sim/vehicles/Reactor';

// Weapons design §3: 100 energy, refills 25/s once nothing has drawn for 0.5 s, locks at 0 until 30%.

function ticks(reactor: Reactor, count: number, draw = 0): void {
  for (let i = 0; i < count; i++) {
    reactor.update(TICK_SECONDS);
    if (draw > 0) {
      reactor.draw(draw);
    }
  }
}

describe('Reactor', () => {
  it('starts full and drawing takes energy', () => {
    const reactor = new Reactor(DEFAULT_REACTOR);
    expect(reactor.fraction).toBe(1);
    reactor.draw(40);
    expect(reactor.energy).toBe(60);
    expect(reactor.canDraw).toBe(true);
  });

  it('refills at 25/s only once nothing has drawn for 0.5 s', () => {
    const reactor = new Reactor(DEFAULT_REACTOR);
    reactor.draw(50);
    ticks(reactor, 29);
    expect(reactor.energy).toBe(50);
    ticks(reactor, 1 + 60);
    // Refilling from the 30th tick on: 61 ticks at 25/s.
    expect(reactor.energy).toBeCloseTo(50 + 25 * 61 * TICK_SECONDS, 6);
  });

  it('never goes past full', () => {
    const reactor = new Reactor(DEFAULT_REACTOR);
    reactor.draw(1);
    ticks(reactor, 300);
    expect(reactor.energy).toBe(100);
  });

  it('run dry, it locks until it is back to 30%', () => {
    const reactor = new Reactor(DEFAULT_REACTOR);
    reactor.draw(120);
    expect(reactor.energy).toBe(0);
    expect(reactor.locked).toBe(true);
    expect(reactor.canDraw).toBe(false);
    // 0.5 s delay, then 1.2 s to reach 30: about 102 ticks.
    ticks(reactor, 100);
    expect(reactor.locked).toBe(true);
    ticks(reactor, 3);
    expect(reactor.locked).toBe(false);
    expect(reactor.canDraw).toBe(true);
  });

  it('drawing every tick holds the refill off', () => {
    const reactor = new Reactor(DEFAULT_REACTOR);
    ticks(reactor, 60, 0.5);
    expect(reactor.energy).toBeCloseTo(70, 6);
  });
});
