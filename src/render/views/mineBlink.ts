/** How a mine looks (walker spike): sizes in u, colours as hex. */
export const MINE_LOOK = {
  diameter: 0.55,
  height: 0.1,
  lamp: 0.1,
  body: '#2b2f2a',
  lampOff: '#2a0606',
  lampOn: '#ff2a1a',
  /** Knocked out by an EMP: the lamp flickers this blue instead (Brendan). */
  lampShorted: '#4fb8ff',
  /** Chance a frame the shorted lamp is lit. */
  shortedFlicker: 0.3,
  /** Part of each blink the lamp is lit. */
  duty: 0.35,
  /** Blinks per second with no threat near, and at the trigger radius. */
  slowRate: 1,
  fastRate: 8,
  /** Beyond this distance (u) from the mine, a tank doesn't speed the blink. */
  farDistance: 10,
} as const;

/**
 * Blinks per second for a mine whose nearest threatening tank is `distance`
 * u away (its centre): slow when nothing is near, rising evenly to fast as the
 * tank reaches the trigger radius plus about half a hull. Pure, so it is unit-tested.
 */
export function mineBlinkRate(distance: number, triggerRadius: number): number {
  const near = triggerRadius + 0.8;
  const { slowRate, fastRate, farDistance } = MINE_LOOK;
  if (distance >= farDistance) {
    return slowRate;
  }
  if (distance <= near) {
    return fastRate;
  }
  const t = (farDistance - distance) / (farDistance - near);
  return slowRate + (fastRate - slowRate) * t;
}
