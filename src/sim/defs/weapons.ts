import { degToRad } from '../core/angles';
import type { WeaponDef } from '../combat/WeaponDef';
import type { VehicleDef } from '../vehicles/VehicleDef';
import { SENTRY_ARMOR } from './armor';
import { SENTRY_AI } from './ai';

// Weapon tuning (GDD §4, §5; M3 plan starting values). Designer terms: rounds
// per second, rounds to overheat. Every timing is a whole number of 60 Hz
// ticks (M3 plan D13; tested).

/**
 * Fast chip damage: 12 rounds/s (raised from 10 in play), overheats after 30
 * (2.5 s), re-arms at 30% heat. 2 a round since M7-2: at 3 it out-damaged the
 * cannon and killed an insurgent through its front armor in one heat bar.
 */
export const MACHINE_GUN: WeaponDef = {
  name: 'Machine gun',
  size: 'small',
  recoil: 'low',
  barrel: { length: 0.47, radius: 0.05, look: 'thin-tube', model: 'machine-gun', collides: true },
  muzzles: [{ right: 0 }],
  damage: 2,
  projectile: { speed: 100, radius: 0.04, lifetime: 2, look: 'tracer' },
  spread: degToRad(1),
  breaksCover: false,
  limiters: [
    { kind: 'reload', seconds: 5 / 60 }, // 12 rounds/s: exactly 5 ticks between rounds
    { kind: 'heat', roundsToOverheat: 30, coolPerSecond: 0.25, rearmAt: 0.3 },
  ],
};

/** The light tank's gun: a light cannon, weaker and less accurate than the player's (GDD §5). */
export const INSURGENT_CANNON: WeaponDef = {
  name: 'Insurgent cannon',
  size: 'medium',
  recoil: 'medium',
  barrel: { length: 0.95, radius: 0.06, look: 'tube-brake', model: 'cannon', collides: true },
  muzzles: [{ right: 0 }],
  damage: 12,
  projectile: { speed: 70, radius: 0.07, lifetime: 2, look: 'shell' },
  spread: degToRad(3),
  breaksCover: true,
  limiters: [
    { kind: 'reload', seconds: 2 }, // M7-2; was 2.4
    // Fire telegraph (GDD §5): 0.5 s hazard sign over the barrel before each shot (M4 plan D11).
    { kind: 'windup', seconds: 0.5 },
  ],
  visualScale: 0.8,
};

/**
 * The heavy tank's main gun (M7-2b): a third of the player's armor on a side
 * hit, so it warns for twice as long as a light tank does. Dodge it or be
 * behind something.
 */
export const HEAVY_TANK_CANNON: WeaponDef = {
  name: 'Heavy tank cannon',
  size: 'large',
  recoil: 'high',
  barrel: { length: 1.35, radius: 0.12, look: 'tube-brake', model: 'cannon', collides: true },
  muzzles: [{ right: 0 }],
  damage: 30,
  projectile: { speed: 70, radius: 0.08, lifetime: 2, look: 'shell' },
  spread: degToRad(2),
  breaksCover: true,
  limiters: [
    { kind: 'reload', seconds: 4 },
    { kind: 'windup', seconds: 1 },
  ],
  visualScale: 1.3,
};

/**
 * The heavy tank's roof gun (M7-2b): 1 s bursts of chip damage between
 * cannon shots, so sitting in front of it costs something. No warning sign of
 * its own: it would sit on top of the cannon's, which is the one that matters.
 */
export const HEAVY_TANK_MG: WeaponDef = {
  name: 'Heavy tank machine gun',
  size: 'small',
  recoil: 'low',
  barrel: { length: 0.55, radius: 0.05, look: 'thin-tube', model: 'machine-gun', collides: true },
  muzzles: [{ right: 0 }],
  damage: 1,
  projectile: { speed: 90, radius: 0.04, lifetime: 2, look: 'tracer' },
  spread: degToRad(2.5),
  breaksCover: false,
  limiters: [{ kind: 'magazine', rounds: 12, interval: 5 / 60, reloadSeconds: 1.5 }],
};

/**
 * The scout's gun (M7-2b3): 1 s bursts of 12 weak rounds, then 1.5 s off, one
 * warning sign per burst. About 4 damage a second if every round hits, like a
 * light tank's cannon; the threat is that it comes from every side.
 */
export const SCOUT_MG: WeaponDef = {
  name: 'Scout machine gun',
  size: 'small',
  recoil: 'low',
  barrel: { length: 0.5, radius: 0.05, look: 'thin-tube', model: 'machine-gun', collides: true },
  muzzles: [{ right: 0 }],
  damage: 1,
  projectile: { speed: 90, radius: 0.04, lifetime: 2, look: 'tracer' },
  spread: degToRad(2.5),
  breaksCover: false,
  limiters: [
    { kind: 'magazine', rounds: 12, interval: 5 / 60, reloadSeconds: 1.5 },
    { kind: 'windup', seconds: 0.5, burstGap: 0.2 },
  ],
};

/**
 * Machine gun family, heavy (.50 cal; weapons design §10): slower and punchier
 * than the light MG, drawn bigger, with a slight shake on firing. The design's
 * 8/s isn't a whole number of ticks (7.5), so 8 ticks: 7.5/s, 30 damage/s.
 * Medium hardpoint in the design; sizes are small/large until medium exists.
 */
export const HEAVY_MG: WeaponDef = {
  name: 'Heavy machine gun',
  size: 'medium',
  recoil: 'low',
  barrel: { length: 0.7, radius: 0.07, look: 'thin-tube', model: 'heavy-mg', collides: true },
  muzzles: [{ right: 0 }],
  damage: 4, // P27; was 6, when a heat bar killed two insurgents through the front
  projectile: { speed: 95, radius: 0.05, lifetime: 2, look: 'tracer' },
  spread: degToRad(1.5),
  breaksCover: false,
  limiters: [
    { kind: 'reload', seconds: 8 / 60 }, // 7.5 rounds/s
    { kind: 'heat', roundsToOverheat: 36, coolPerSecond: 0.25, rearmAt: 0.3 },
  ],
  visualScale: 1.4,
};

/**
 * Machine gun family, chain gun (Apache style; weapons design §10): hold to
 * spin up; it starts firing after 0.25 s, at 30% spin, and climbs from 6 to 20 rounds/s over 1.5 s, spinning down over 0.8 s after
 * release. Spread widens from 1.5° to 3° and the turret slows to half speed
 * as it spins up. ~70 rounds to overheat (3–4 s at full spin).
 */
export const CHAIN_GUN: WeaponDef = {
  name: 'Chain gun',
  size: 'medium',
  recoil: 'low',
  barrel: { length: 0.85, radius: 0.07, look: 'thin-tube', model: 'rotary', collides: true },
  muzzles: [{ right: 0 }],
  damage: 2, // P27; was 3, see the heavy MG
  projectile: { speed: 100, radius: 0.04, lifetime: 2, look: 'tracer' },
  spread: degToRad(3),
  breaksCover: false,
  limiters: [
    {
      kind: 'spin',
      minRate: 6,
      maxRate: 20,
      startSeconds: 0.25,
      spinUpSeconds: 1.5,
      spinDownSeconds: 0.8,
      minSpreadFraction: 0.5,
      traverseAtFullSpin: 0.5,
    },
    { kind: 'heat', roundsToOverheat: 70, coolPerSecond: 0.25, rearmAt: 0.3 },
  ],
};

/**
 * Walker spike: the left arm's missile pod (Brendan). Six rounds, each
 * reloading on its own in 4 s. Tap: one missile. Hold: a round more is added
 * per 0.5 s (3 s for all six; half the charge = three), fired on release, or
 * by itself at six. Rockets pop out slowly, coast 0.12 s, then the motor kicks
 * them up to 38 u/s; they fan out and burst on impact or at the end of their
 * flight. Direct hits break crates; splash never does. Placeholder numbers.
 */
export const MISSILE_POD: WeaponDef = {
  name: 'Missile pod',
  size: 'medium',
  recoil: 'low',
  barrel: { length: 0.35, radius: 0.12, look: 'tube-brake', model: 'missile-pod', collides: false },
  muzzles: [{ right: -0.1 }, { right: 0.1 }],
  damage: 14, // P45 (Brendan: needs more); was 10, with 8 splash
  projectile: {
    speed: 38,
    launchSpeed: 5,
    ignition: 0.12,
    acceleration: 150,
    radius: 0.08,
    lifetime: 1.5,
    look: 'missile',
  },
  splash: { radius: 1.5, damage: 10 },
  spread: degToRad(6),
  breaksCover: true,
  limiters: [
    {
      kind: 'charge',
      magazine: 6,
      reloadSeconds: 4,
      chargePerRound: 0.5,
      volleyInterval: 5 / 60,
      gap: 0.25,
    },
  ],
};

/**
 * The missile pod's little brother for small hardpoints (P42, Brendan): two
 * tubes, the same tap or hold, weaker rockets. A quick punch beside a machine
 * gun's steady stream, and it breaks crates. Starting numbers.
 */
export const LIGHT_MISSILE_POD: WeaponDef = {
  ...MISSILE_POD,
  name: 'Light missile pod',
  size: 'small',
  barrel: { ...MISSILE_POD.barrel, length: 0.3, radius: 0.08, model: 'light-missile-pod' },
  muzzles: [{ right: -0.06 }, { right: 0.06 }],
  damage: 9,
  splash: { radius: 1.2, damage: 7 },
  spread: degToRad(3),
  limiters: [
    {
      kind: 'charge',
      magazine: 2,
      reloadSeconds: 2.5,
      chargePerRound: 0.5,
      volleyInterval: 5 / 60,
      gap: 0.25,
    },
  ],
  visualScale: 0.8,
};

/**
 * Rockets family, heavy (weapons design §10): one slow, devastating rocket you
 * steer in yourself. While the trigger stays held it turns toward the
 * crosshair at up to 2 rad/s; let go and it flies straight for good (no
 * re-grab, Brendan). Pops out at 3 u/s, coasts 0.25 s, then climbs to 25 u/s:
 * easy to see coming. 48 direct, 30 splash over 3 u, a hard shove. One per
 * pull (holding to steer never fires a second); 5 s reload (Brendan: was
 * 40 / 25 and 3.5 s). Starting numbers.
 */
export const HEAVY_ROCKET: WeaponDef = {
  name: 'Heavy rocket',
  size: 'large',
  recoil: 'low',
  barrel: { length: 0.6, radius: 0.15, look: 'tube-brake', model: 'heavy-rocket', collides: false },
  muzzles: [{ right: 0 }],
  damage: 48,
  projectile: {
    speed: 25,
    launchSpeed: 3,
    ignition: 0.25,
    acceleration: 40,
    radius: 0.12,
    // ~45 u in a straight line; steering spends some of it.
    lifetime: 2.5,
    look: 'missile',
    guidance: { turnRate: 2 },
  },
  splash: { radius: 3, damage: 30 },
  spread: 0,
  breaksCover: true,
  limiters: [{ kind: 'semi' }, { kind: 'reload', seconds: 5 }],
  knockback: { impulse: 80, deceleration: 15 },
  visualScale: 1.8,
};

/**
 * Rockets family, swarm (weapons design §10, Brendan's idea): hold to paint,
 * release to fire. While held, enemies with any of their hull in a 12° cone
 * along the turret's aim (out to 30 u, in sight) for 0.25 s are painted, up
 * to 3. Nothing painted: a tap fires one salvo of 6, unguided. Targets
 * painted: the whole rack of 18, shared between them rocket by rocket as it
 * fires (18 on one, 9 each on two, 6 each on three; Brendan). Bursts of 6 a
 * tick apart, 0.2 s between bursts, fanned 10° (was 20°, then 14°; Brendan:
 * a tapped salvo spread too wide). Each rocket leaves the tube slowly (3 u/s),
 * lights after 0.2 s and speeds up to 30 u/s over 0.45 s; once lit it homes,
 * its turn rate building from 0 to 5 rad/s over 0.4 s, so it flies out
 * straight and curves in rather than snapping onto the target (Brendan). 5 each + 2 splash (0.5 u) (Brendan: a little
 * more than the first 4 + 1.5). Each round reloads on its own in 6 s, like
 * the pod's; a release fires what is loaded. Starting numbers.
 */
export const SWARM_LAUNCHER: WeaponDef = {
  name: 'Swarm launcher',
  size: 'large',
  recoil: 'low',
  barrel: {
    length: 0.35,
    radius: 0.14,
    look: 'tube-brake',
    model: 'swarm-launcher',
    collides: false,
  },
  muzzles: [{ right: -0.12 }, { right: 0 }, { right: 0.12 }],
  damage: 5,
  projectile: {
    speed: 30,
    launchSpeed: 3,
    ignition: 0.2,
    acceleration: 60,
    radius: 0.05,
    lifetime: 1.8,
    look: 'missile',
    homing: { turnRate: 5, rampSeconds: 0.4 },
  },
  splash: { radius: 0.5, damage: 2 },
  spread: degToRad(10),
  breaksCover: false,
  paint: { range: 30, angle: degToRad(12), paintSeconds: 0.25, maxTargets: 3 },
  limiters: [
    {
      kind: 'volley',
      rounds: 18,
      groupSize: 6,
      interval: 1 / 60,
      groupGap: 12 / 60,
      reloadSeconds: 6,
    },
  ],
  visualScale: 0.6,
};

/**
 * Energy family, base (weapons design §10): hold 0.5 s to charge, then a
 * full-power red beam for as long as the trigger stays held (Brendan: no
 * ramp; "once it fires, it FIRES"). It runs until it touches something, but
 * weakens with distance (Brendan): 40/s out to 6 u, falling to 30% (12/s) at
 * 30 u and beyond; at the struck face's multiplier (Brendan), so holding it
 * on a flank pays. Let go, or run the reactor dry, and it charges again.
 * Draws 25/s on the vehicle's reactor: 4 s of fire from full. Starting numbers.
 */
export const LASER: WeaponDef = {
  name: 'Laser',
  size: 'large',
  recoil: 'low',
  barrel: { length: 0.75, radius: 0.06, look: 'thin-tube', model: 'laser', collides: true },
  muzzles: [{ right: 0 }],
  // Per second, to the tank the beam touches.
  damage: 40,
  // Unused (a beam fires no projectile) except `look`, for the render layer.
  projectile: { speed: 1200, radius: 0.03, lifetime: 1 / 60, look: 'laser' },
  // `range` only caps the cast: the beam always meets a wall first.
  beam: { range: 100, falloff: { fullTo: 6, farAt: 30, farFraction: 0.3 } },
  spread: 0,
  breaksCover: false,
  limiters: [
    { kind: 'prime', seconds: 30 / 60 },
    { kind: 'reactor', drawPerSecond: 25 },
  ],
};

/**
 * Energy family, plasma caster (weapons design §10): green teardrop bolts at
 * 40 u/s (was 25; Brendan: a little faster, still slower than any gun's
 * round so they can be dodged), 30 each at ×1.0 whatever face they hit, so it
 * answers armor, plus a 2 u splash of up to 18 (Brendan: make it different
 * enough; then 1.5 u / 12 was too weak). One every 0.4 s while held; 20 from the shared reactor per bolt,
 * and only with all 20 there (5 from full, then the reactor locks until 30%,
 * like the laser). Breaks crates until crates have health (Brendan).
 * Starting numbers.
 */
export const PLASMA_CASTER: WeaponDef = {
  name: 'Plasma caster',
  size: 'large',
  recoil: 'low',
  barrel: { length: 0.7, radius: 0.09, look: 'thin-tube', model: 'plasma', collides: true },
  muzzles: [{ right: 0 }],
  damage: 30,
  projectile: { speed: 40, radius: 0.22, lifetime: 1.2, look: 'plasma' },
  splash: { radius: 2, damage: 18 },
  spread: degToRad(1),
  breaksCover: true,
  ignoresFaces: true,
  limiters: [
    { kind: 'reload', seconds: 0.5 },
    { kind: 'reactor', drawPerShot: 30 },
  ],
};

/**
 * Cannon family base (weapons design §10): forgiving, a miss costs little.
 * The tank's main gun. Drawn a little smaller than the heavy cannon. Starting numbers.
 */
export const LIGHT_CANNON: WeaponDef = {
  name: 'Light cannon',
  size: 'medium',
  recoil: 'medium',
  barrel: { length: 0.85, radius: 0.08, look: 'tube-brake', model: 'cannon', collides: true },
  muzzles: [{ right: 0 }],
  damage: 25,
  projectile: { speed: 80, radius: 0.06, lifetime: 2, look: 'shell' },
  spread: 0,
  breaksCover: true,
  limiters: [{ kind: 'reload', seconds: 0.9 }],
  visualScale: 0.8,
};

/**
 * Cannon family, high-velocity heavy variant (weapons design §10): every shot
 * matters. A hit shoves the target; drawn bigger, with a hull kick on firing.
 * 2.5 s reload (Brendan: 1.8 beat the light cannon per second as well as per
 * hit, 3 was too slow). Starting numbers.
 */
export const HEAVY_CANNON: WeaponDef = {
  name: 'Heavy cannon',
  size: 'large',
  recoil: 'high',
  barrel: { length: 1.25, radius: 0.12, look: 'tube-brake', model: 'heavy-cannon', collides: true },
  muzzles: [{ right: 0 }],
  damage: 55,
  projectile: { speed: 110, radius: 0.08, lifetime: 2, look: 'shell' },
  spread: 0,
  breaksCover: true,
  limiters: [{ kind: 'reload', seconds: 2.5 }],
  // Slides (speed² / 2 × 15): insurgent (mass 20) 4.5 u/s → ~0.68 u; player tank (30) ~0.3 u; walker (40) ~0.17 u.
  knockback: { impulse: 90, deceleration: 15 },
  visualScale: 1.3,
};

/**
 * Cannon family, light end (weapons design §10): full auto while held, a
 * magazine of 6 at 6 rounds/s, then a 2 s reload, only once empty. Small
 * explosive shells: a little splash. Commit to a burst, then you're exposed
 * while reloading. Starting numbers.
 */
export const AUTOCANNON: WeaponDef = {
  name: 'Autocannon',
  size: 'medium',
  recoil: 'medium',
  barrel: { length: 0.95, radius: 0.07, look: 'tube-brake', model: 'autocannon', collides: true },
  muzzles: [{ right: 0 }],
  damage: 12,
  projectile: { speed: 85, radius: 0.06, lifetime: 2, look: 'shell' },
  splash: { radius: 0.6, damage: 4 },
  spread: degToRad(2),
  // Chips crates later, with crate health (weapons design §10); for now crates just stop it.
  breaksCover: false,
  limiters: [{ kind: 'magazine', rounds: 6, interval: 10 / 60, reloadSeconds: 2 }],
  visualScale: 0.6,
};

/**
 * Launcher family base (weapons design §10): lobs grenades over nearby cover
 * to the aim point (4–14 u, 0.6 s in the air), where they bounce and roll.
 * Tap: a 1 s fuse. Hold: it goes off when you let go (3 s at most). Touching
 * a tank sets it off. Semi-auto, 2/s, 6 rounds, 2.5 s reload. Starting numbers.
 */
export const GRENADE_LAUNCHER: WeaponDef = {
  name: 'Grenade launcher',
  size: 'small',
  recoil: 'low',
  barrel: {
    length: 0.6,
    radius: 0.11,
    look: 'tube-brake',
    model: 'grenade-launcher',
    collides: true,
  },
  muzzles: [{ right: 0 }],
  // Grenades never hit directly; all their damage is splash. Kept equal for the record.
  damage: 18,
  projectile: {
    // Unused: a lobbed shot's speed comes from its range and flight time (here up to ~23 u/s).
    speed: 23,
    radius: 0.1,
    // A safety net only: the fuse always decides first (3 s at most).
    lifetime: 5,
    look: 'grenade',
    arc: { launchHeight: 0.85, minRange: 4, maxRange: 14, flightTime: 0.6, apex: 2 },
  },
  grenade: {
    tapWindow: 0.25,
    tapFuse: 1,
    maxFuse: 3,
    rollFraction: 0.35,
    rollFriction: 6,
    bounce: 0.5,
  },
  splash: { radius: 1.8, damage: 18 },
  spread: 0,
  breaksCover: false,
  limiters: [
    { kind: 'semi' },
    { kind: 'magazine', rounds: 6, interval: 30 / 60, reloadSeconds: 2.5 },
  ],
};

/**
 * Launcher family, mortar (weapons design §10): long-range artillery that
 * shells what's behind cover. 8–35 u (a real dead zone up close), a high arc
 * (8 u) taking 1.5–2.2 s by range, landing within ±1.5 u at full range. 42
 * splash over 2.5 u. One shell per 5 s (was 3; Brendan, P19: akin to the heavy rocket), and only when planted: slower than
 * 0.3 u/s for 0.5 s. Starting numbers.
 */
export const MORTAR: WeaponDef = {
  name: 'Mortar',
  size: 'large',
  recoil: 'high',
  barrel: { length: 0.8, radius: 0.13, look: 'tube-brake', model: 'mortar', collides: true },
  muzzles: [{ right: 0 }],
  // All splash: the shell lands and goes off. Kept equal for the record.
  damage: 42,
  projectile: {
    // Unused: a lobbed shot's speed comes from its range and flight time.
    speed: 16,
    radius: 0.14,
    lifetime: 3,
    // Drawn as the grenade's lobbed round, bigger (`visualScale`).
    look: 'grenade',
    arc: {
      launchHeight: 0.85,
      minRange: 8,
      maxRange: 35,
      flightTime: 1.5,
      flightTimeAtMax: 2.2,
      apex: 8,
      scatterAtMax: 1.5,
    },
  },
  splash: { radius: 2.5, damage: 42 },
  spread: 0,
  // Chips crates once they have health (weapons design §10); splash never breaks them yet.
  breaksCover: false,
  limiters: [{ kind: 'reload', seconds: 5 }],
  stationary: { maxSpeed: 0.3, settleTime: 0.5 },
  visualScale: 1.6,
};

/**
 * Every weapon by id (walker spike weapon picker; later builds and upgrade
 * cards reference weapons by these ids). Labels come from each def's `name`.
 */
/**
 * Penetrator family, base (weapons design §10): fast, precise slugs that punch
 * through one tank or crate and carry on at 60%; pillars and walls stop them.
 * Semi-auto, a magazine of 4 at 0.35 s, 2.5 s to reload. A small shove.
 * Starting numbers.
 */
export const GAUSS_GUN: WeaponDef = {
  name: 'Gauss gun',
  size: 'medium',
  recoil: 'medium',
  barrel: { length: 1.15, radius: 0.07, look: 'thin-tube', model: 'gauss', collides: true },
  muzzles: [{ right: 0 }],
  damage: 22,
  // 0.6 s at 160 u/s: ~96 u, past any wall in the arena.
  projectile: { speed: 160, radius: 0.05, lifetime: 0.6, look: 'slug' },
  pierce: { count: 1, falloff: 0.6 },
  spread: 0,
  // Goes through crates and leaves them standing (Brendan, 2026-12-10); chips them later, with crate health.
  breaksCover: false,
  limiters: [
    { kind: 'semi' },
    { kind: 'magazine', rounds: 4, interval: 21 / 60, reloadSeconds: 2.5 },
  ],
  // Slides (speed² / 2 × 15): insurgent (mass 20) 1.5 u/s → ~0.08 u; player tank (30) ~0.03 u.
  knockback: { impulse: 30, deceleration: 15 },
  visualScale: 1.2,
};

/**
 * Penetrator family, top end (weapons design §10): hold 1.2 s to charge and it
 * fires by itself once charged (Brendan; let go early and nothing fires), then
 * 3.5 s to recharge (was 2; Brendan, P21–P22: it's powerful). Hitscan: an instant line through every tank and crate in
 * it (100% → 70% → 49% …), stopped by pillars and walls. The turret turns at
 * half speed while charging. Starting numbers.
 */
export const RAILGUN: WeaponDef = {
  name: 'Railgun',
  size: 'large',
  recoil: 'high',
  barrel: { length: 1.4, radius: 0.07, look: 'thin-tube', model: 'railgun', collides: true },
  muzzles: [{ right: 0 }],
  damage: 70,
  // Hitscan: its 60 u range (3600 u/s × one tick) in the tick it fires.
  projectile: { speed: 3600, radius: 0.06, lifetime: 1 / 60, look: 'rail', hitscan: true },
  pierce: { count: 8, falloff: 0.7 },
  spread: 0,
  // Pierced, left standing (as the gauss gun); chipped later, with crate health.
  breaksCover: false,
  limiters: [
    {
      kind: 'release',
      chargeSeconds: 1.2,
      maxHold: 0,
      rechargeSeconds: 3.5,
      traverseWhileCharging: 0.5,
    },
  ],
  // A little more shove than the gauss gun's 30 (Brendan), on every tank it passes.
  // Slides (speed² / 2 × 15): insurgent (mass 20) 2 u/s → ~0.13 u; player tank (30) ~0.06 u.
  knockback: { impulse: 40, deceleration: 15 },
  visualScale: 1.6,
};

/**
 * Flamer family, base (weapons design §10): a wide, short gout of fire while
 * held. Every tank in a 25° cone out to 6 u that the nozzle can see takes
 * 30/s (side multiplier) and burns for 1.5 s at 8/s after the flame leaves it.
 * Fuel is heat: 3 s of fire from full, recovered in 2.5 s. Starting numbers.
 */
export const FLAMETHROWER: WeaponDef = {
  name: 'Flamethrower',
  size: 'medium',
  recoil: 'low',
  barrel: { length: 0.7, radius: 0.09, look: 'tube-brake', model: 'flamethrower', collides: true },
  muzzles: [{ right: 0 }],
  // Per second (`cone`): 0.5 a tick.
  damage: 30,
  // Unused (a cone fires no projectile) except `look`, for the render layer.
  projectile: { speed: 26, radius: 0.1, lifetime: 0.25, look: 'flame' },
  // 35° looked unrealistically broad (Brendan).
  cone: { range: 6, angle: degToRad(25) },
  burn: { seconds: 1.5, perSecond: 8 },
  spread: 0,
  breaksCover: false,
  // A heat bar for now (fuel, later perhaps): 180 ticks (3 s) of fire from cold; cool in 2.5 s; fires again at 30%.
  limiters: [{ kind: 'heat', roundsToOverheat: 180, coolPerSecond: 0.4, rearmAt: 0.3 }],
};

/**
 * Flamer family, reach (weapons design §10), after the Vietnam-era armored
 * flamethrowers: a tight stream of burning fuel lobbed 4.5–15 u, up and over
 * cover its arc clears. Each tick it fires one droplet toward the aim point
 * (a little scatter); where a droplet lands it douses tanks within 1 u (22/s,
 * side multiplier, the shooter's too) and lights a fire patch (12/s to any
 * tank on it, 2.5 s after the last fuel landed). 2 s of fire from cold, slow
 * to cool; the turret turns at half speed while it fires. Toned down after
 * Brendan's first play (was 3–18 u, 4 s patches, 4 s of fire).
 */
export const FLAME_PROJECTOR: WeaponDef = {
  name: 'Flame projector',
  size: 'large',
  recoil: 'low',
  barrel: {
    length: 1.0,
    radius: 0.08,
    look: 'thin-tube',
    model: 'flame-projector',
    collides: true,
  },
  muzzles: [{ right: 0 }],
  // Per second, to tanks a droplet lands on (`napalm.douseRadius`).
  damage: 22,
  projectile: {
    // Unused: a lobbed shot's speed comes from its range and flight time.
    speed: 20,
    radius: 0.08,
    lifetime: 2,
    look: 'fuel',
    arc: {
      launchHeight: 0.85,
      minRange: 4.5,
      maxRange: 15,
      flightTime: 0.35,
      flightTimeAtMax: 0.8,
      apex: 1,
      apexAtMax: 3.5,
      scatterAtMax: 0.3,
    },
  },
  napalm: {
    douseRadius: 1,
    mergeRadius: 0.6,
    maxPatches: 80,
    patch: { radius: 0.9, seconds: 2.5, perSecond: 12 },
  },
  burn: { seconds: 1.5, perSecond: 8 },
  spread: 0,
  breaksCover: false,
  // 120 ticks (2 s) of fire from cold; cools fully in 3.5 s; fires again at 30%.
  limiters: [
    {
      kind: 'heat',
      roundsToOverheat: 120,
      coolPerSecond: 1 / 3.5,
      rearmAt: 0.3,
      traverseWhileFiring: 0.5,
    },
  ],
};

/**
 * Deployables base, mines (weapons design §10; walker spike): press utility
 * (E / pad X) to drop one behind the hull. It arms after 1 s; then any enemy
 * tank whose hull comes within 1.2 u sets it off: 40 splash over 2.6 u (was
 * 2; Brendan: a little wider), which hurts everyone, you included (your own
 * mines never go off under you; Brendan). A blast reaching a mine, or burning
 * napalm touching it (Brendan), sets it off a tick later, so they chain.
 * 4 charges (first 3; Brendan), one back every 6 s; at most 4 of yours on the field, laying a
 * 5th fizzles the oldest (Brendan). Starting numbers.
 */
export const MINE_LAYER: WeaponDef = {
  name: 'Mine layer',
  size: 'small',
  recoil: 'low',
  barrel: { length: 0, radius: 0.1, look: 'none', collides: false },
  muzzles: [{ right: 0 }],
  // The blast is the splash; there is no direct hit.
  damage: 0,
  // Unused (a mine is no projectile) except `look`, for the render layer.
  projectile: { speed: 1, radius: 0.3, lifetime: 1 / 60, look: 'mine' },
  splash: { radius: 2.6, damage: 40 },
  spread: 0,
  breaksCover: false,
  deploy: { mine: { armSeconds: 1, triggerRadius: 1.2 }, maxOnField: 4 },
  // Brendan: 3 charges, 30 s each (was 4 × 6 s, then 4 × 15 s).
  limiters: [{ kind: 'semi' }, { kind: 'stock', charges: 3, rechargeSeconds: 30 }],
};

/**
 * Deployables, EMP (walker spike; Brendan's picks): press utility to lob an
 * EMP grenade from the turret toward the aim point, 4–16 u. Where it lands
 * (or what it hits first), every enemy tank with any of its hull within 5 u
 * is disabled for 4 s (was 2.5; Brendan: too weak): it can't fire (windups
 * and charges cancel), its turret freezes, and it drives at half speed.
 * Cover doesn't shield it. Mines within 5 u are knocked out as long.
 * No damage. 1 charge, back after 60 s. Starting numbers.
 */
export const EMP_LAUNCHER: WeaponDef = {
  name: 'EMP launcher',
  size: 'small',
  recoil: 'low',
  barrel: { length: 0, radius: 0.1, look: 'none', collides: false },
  muzzles: [{ right: 0 }],
  damage: 0,
  projectile: {
    // Unused: a lobbed shot's speed comes from its range and flight time.
    speed: 20,
    radius: 0.12,
    lifetime: 3,
    look: 'emp',
    arc: {
      launchHeight: 0.6,
      minRange: 4,
      maxRange: 16,
      flightTime: 0.6,
      flightTimeAtMax: 0.9,
      apex: 2,
      apexAtMax: 3.5,
    },
  },
  emp: { radius: 5, seconds: 4, speedFactor: 0.5 },
  launchFrom: 'turret',
  // Brendan: at 1 too small to make out the steel and bands; 1.8 too big.
  visualScale: 1.4,
  spread: 0,
  breaksCover: false,
  // Brendan: 60 s, like smoke (was 15), so deployables can't be spammed.
  limiters: [{ kind: 'semi' }, { kind: 'stock', charges: 1, rechargeSeconds: 60 }],
};

/**
 * Deployables, smoke launcher (walker spike; Brendan's picks): press utility
 * to pop a smoke screen round your own tank (an air burst over it), 5.5 u
 * in radius, for 11 s (thinning over the last 3.5 s).
 * It blocks sight only: nobody sees or aims through it, shots pass. Enemies
 * that lose you in it reposition, and half the time fire blind at where they
 * last saw you first. 1 charge, back after 60 s. Starting numbers.
 */
export const SMOKE_LAUNCHER: WeaponDef = {
  name: 'Smoke launcher',
  size: 'small',
  recoil: 'low',
  barrel: { length: 0, radius: 0.1, look: 'none', collides: false },
  muzzles: [{ right: 0 }],
  damage: 0,
  // Unused (a smoke screen is no projectile) except `look`, for the render layer.
  projectile: { speed: 1, radius: 0.3, lifetime: 1 / 60, look: 'smoke' },
  // Centered on the tank (Brendan: an air burst over it); thins over its last 3.5 s (Brendan: it vanished abruptly); 11 s (was 9; Brendan: hold longer).
  smoke: { radius: 5.5, seconds: 11, thinSeconds: 3.5, ahead: 0 },
  spread: 0,
  breaksCover: false,
  // Brendan: 60 s (was 2 charges × 10 s, then 1 × 15 s).
  limiters: [{ kind: 'semi' }, { kind: 'stock', charges: 1, rechargeSeconds: 60 }],
};

/**
 * A deployed sentry (walker spike; Brendan's picks): a small round stand on
 * legs with a fast-swiveling turret and the light machine gun. It never moves
 * and can't be pushed; enemies shoot it like any tank (so it draws fire),
 * 60 health. Shuts down after 20 s. Defined here, beside its deployer, since
 * `vehicles.ts` imports this file. Starting numbers.
 */
export const SENTRY: VehicleDef = {
  name: 'Sentry',
  // Unused: an anchored body doesn't move in contacts.
  mass: 10,
  hull: { length: 1, width: 1, shape: 'circle' },
  health: 60,
  armor: SENTRY_ARMOR,
  locomotion: { kind: 'static' },
  turret: {
    traverseRate: 5,
    spinUpTime: 0,
    snapAngle: degToRad(1),
    minAimDistance: 0.8,
    pivotForward: 0,
  },
  maxRecoil: 'low',
  hardpoints: [
    {
      id: 'gun',
      on: 'turret',
      at: { forward: 0.25, right: 0 },
      size: 'small',
      trigger: 'primary',
      height: 0,
    },
  ],
  // Keeps the 3 a round it was tuned with when the tank's MG went to 2 (M7-2).
  loadout: { gun: { ...MACHINE_GUN, damage: 3 } },
  lifetime: 20,
};

/**
 * Deployables, sentry turret (walker spike; Brendan's picks): press utility
 * to drop a `SENTRY` just behind the tank; it unfolds and is ready 1 s
 * later. If something is in the way, nothing happens and nothing is spent
 * ("Sentry deployment obstructed"). One at a time; 1 charge, back after 60 s.
 */
export const SENTRY_DEPLOYER: WeaponDef = {
  name: 'Sentry turret',
  size: 'small',
  recoil: 'low',
  barrel: { length: 0, radius: 0.1, look: 'none', collides: false },
  muzzles: [{ right: 0 }],
  damage: 0,
  // Unused (a sentry is no projectile) except `look`, for the render layer.
  projectile: { speed: 1, radius: 0.3, lifetime: 1 / 60, look: 'sentry' },
  sentry: { vehicle: SENTRY, ai: SENTRY_AI, gap: 0.4 },
  spread: 0,
  breaksCover: false,
  limiters: [{ kind: 'semi' }, { kind: 'stock', charges: 1, rechargeSeconds: 60 }],
};

/**
 * A barricade deployer (walker spike; Brendan's picks): press utility to stand
 * a 3 u steel barricade up ahead of the tank, square to its aim, crate high
 * (you shoot over it; lobbed shots clear it). 150 health, every direct hit
 * wears it down; no time limit, one at a time. No room: aborted, like the sentry.
 */
export const BARRICADE_DEPLOYER: WeaponDef = {
  name: 'Barricade',
  size: 'small',
  recoil: 'low',
  barrel: { length: 0, radius: 0.1, look: 'none', collides: false },
  muzzles: [{ right: 0 }],
  damage: 0,
  // Unused (a barricade is no projectile) except `look`, for the render layer.
  projectile: { speed: 1, radius: 0.3, lifetime: 1 / 60, look: 'barricade' },
  barricade: { width: 3, depth: 0.5, health: 150, gap: 0.5 },
  spread: 0,
  breaksCover: false,
  limiters: [{ kind: 'semi' }, { kind: 'stock', charges: 1, rechargeSeconds: 60 }],
};

export const WEAPONS: Readonly<Record<string, WeaponDef>> = {
  'light-cannon': LIGHT_CANNON,
  'heavy-cannon': HEAVY_CANNON,
  autocannon: AUTOCANNON,
  'grenade-launcher': GRENADE_LAUNCHER,
  mortar: MORTAR,
  'gauss-gun': GAUSS_GUN,
  railgun: RAILGUN,
  flamethrower: FLAMETHROWER,
  'flame-projector': FLAME_PROJECTOR,
  'machine-gun': MACHINE_GUN,
  'heavy-mg': HEAVY_MG,
  'chain-gun': CHAIN_GUN,
  'light-missile-pod': LIGHT_MISSILE_POD,
  'missile-pod': MISSILE_POD,
  'heavy-rocket': HEAVY_ROCKET,
  'swarm-launcher': SWARM_LAUNCHER,
  laser: LASER,
  plasma: PLASMA_CASTER,
  'mine-layer': MINE_LAYER,
  'emp-launcher': EMP_LAUNCHER,
  'smoke-launcher': SMOKE_LAUNCHER,
  'sentry-turret': SENTRY_DEPLOYER,
  barricade: BARRICADE_DEPLOYER,
  'insurgent-cannon': INSURGENT_CANNON,
};
