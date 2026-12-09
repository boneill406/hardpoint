import { degToRad } from '../core/angles';
import type { WeaponDef } from '../combat/WeaponDef';

// Weapon tuning (GDD §4, §5; M3 plan starting values). Designer terms: rounds
// per second, rounds to overheat. Every timing is a whole number of 60 Hz
// ticks (M3 plan D13; tested).

/** Heavy and deliberate: breaks cover; one shot per reload. */
export const CANNON: WeaponDef = {
  name: 'Cannon',
  size: 'large',
  barrel: { length: 1.05, radius: 0.1, look: 'tube-brake', collides: true },
  muzzles: [{ right: 0 }],
  damage: 50,
  // 90 u/s: faster than the prototype's 68 (Brendan: felt slow), still slower than the MG.
  projectile: { speed: 90, radius: 0.07, lifetime: 2, look: 'shell' },
  spread: 0,
  breaksCover: true,
  limiters: [{ kind: 'reload', seconds: 1.5 }],
};

/** Fast chip damage: 12 rounds/s (raised from 10 in play), overheats after 30 (2.5 s), re-arms at 30% heat. */
export const MACHINE_GUN: WeaponDef = {
  name: 'Machine gun',
  size: 'small',
  barrel: { length: 0.47, radius: 0.05, look: 'thin-tube', collides: true },
  muzzles: [{ right: 0 }],
  damage: 3,
  projectile: { speed: 100, radius: 0.04, lifetime: 2, look: 'tracer' },
  spread: degToRad(1),
  breaksCover: false,
  limiters: [
    { kind: 'reload', seconds: 5 / 60 }, // 12 rounds/s: exactly 5 ticks between rounds
    { kind: 'heat', roundsToOverheat: 30, coolPerSecond: 0.25, rearmAt: 0.3 },
  ],
};

/** The insurgent tank's gun: weaker and less accurate than the player's (GDD §5). */
export const INSURGENT_CANNON: WeaponDef = {
  name: 'Insurgent cannon',
  size: 'large',
  barrel: { length: 1.05, radius: 0.1, look: 'tube-brake', collides: true },
  muzzles: [{ right: 0 }],
  damage: 12,
  projectile: { speed: 70, radius: 0.07, lifetime: 2, look: 'shell' },
  spread: degToRad(3),
  breaksCover: true,
  limiters: [
    { kind: 'reload', seconds: 2.4 },
    // Fire telegraph (GDD §5): 0.5 s hazard sign over the barrel before each shot (M4 plan D11).
    { kind: 'windup', seconds: 0.5 },
  ],
};

/**
 * Walker spike: the right arm's heavy machine gun. Slower and harder-hitting
 * than the tank's coax, and it runs longer before overheating. Placeholder numbers.
 */
export const HEAVY_MG: WeaponDef = {
  name: 'Heavy machine gun',
  size: 'small',
  barrel: { length: 0.7, radius: 0.07, look: 'thin-tube', collides: true },
  muzzles: [{ right: 0 }],
  damage: 5,
  projectile: { speed: 95, radius: 0.05, lifetime: 2, look: 'tracer' },
  spread: degToRad(1.5),
  breaksCover: false,
  limiters: [
    { kind: 'reload', seconds: 6 / 60 }, // 10 rounds/s
    { kind: 'heat', roundsToOverheat: 40, coolPerSecond: 0.25, rearmAt: 0.3 },
  ],
};

/**
 * Walker spike: the left arm's missile pod (Brendan). Tap: one missile on
 * release, then 0.75 s. Hold 2 s: a salvo of 6, 5 ticks apart, then 4 s.
 * Dumb rockets: launch slow, speed up, fan out; each bursts on impact or at
 * the end of its flight. Direct hits break crates; splash never does.
 * Placeholder numbers.
 */
export const MISSILE_POD: WeaponDef = {
  name: 'Missile pod',
  size: 'large',
  barrel: { length: 0.35, radius: 0.12, look: 'tube-brake', collides: false },
  muzzles: [{ right: -0.1 }, { right: 0.1 }],
  damage: 10,
  projectile: {
    speed: 35,
    launchSpeed: 12,
    acceleration: 60,
    radius: 0.08,
    lifetime: 1.5,
    look: 'missile',
  },
  splash: { radius: 1.5, damage: 8 },
  spread: degToRad(8),
  breaksCover: true,
  limiters: [
    {
      kind: 'charge',
      cooldown: 0.75,
      chargeTime: 2,
      salvoRounds: 6,
      salvoInterval: 5 / 60,
      salvoCooldown: 4,
    },
  ],
};
