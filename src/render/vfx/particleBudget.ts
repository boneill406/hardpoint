import { TICK_RATE } from '../../sim/core/time';
import type { BurstEffectDef } from './effects';

/** Particle systems per burst effect, used in turn, so bursts can overlap. */
export const POOL_SIZE = 6;

/**
 * Particles one pooled system must hold: every burst still alive if the effect
 * fires every tick (a flamethrower), each system taking every `POOL_SIZE`th
 * burst. A full system silently drops new particles, so a continuous effect
 * sized for two bursts came out in waves (Brendan: the flames pulsed).
 */
export function systemCapacity(def: BurstEffectDef): number {
  const burstsAlive = Math.ceil((def.lifetime[1] * TICK_RATE) / POOL_SIZE) + 1;
  return Math.max(4, def.count * burstsAlive);
}
