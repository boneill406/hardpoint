import { describe, expect, it } from 'vitest';
import { formatAccuracy, formatDeployable, formatRunTime, RunStats } from '../../src/app/RunStats';
import type { SimEvents } from '../../src/sim/core/SimEvents';
import { Vec2 } from '../../src/sim/core/Vec2';

const PLAYER = 1;
const ENEMY = 7;

function shot(shooter: number, weapon: string): SimEvents['ShotFired'] {
  return { shooter, slot: 'primary', hardpoint: 'main', weapon, origin: Vec2.ZERO, heading: 0 };
}

function hit(
  attacker: number,
  target: number,
  weapon: string,
  damage: number,
  destroyed = false,
): SimEvents['Hit'] {
  return {
    attacker,
    target,
    weapon,
    face: 'front',
    damage,
    healthLeft: 0,
    destroyed,
    point: Vec2.ZERO,
  };
}

describe('RunStats', () => {
  it("counts the player's shots and hits per weapon, in the order first fired", () => {
    const stats = new RunStats(PLAYER);
    stats.onShotFired(shot(PLAYER, 'Machine gun'));
    stats.onShotFired(shot(PLAYER, 'Cannon'));
    stats.onShotFired(shot(PLAYER, 'Cannon'));
    stats.onShotFired(shot(ENEMY, 'Insurgent cannon'));
    stats.onHit(hit(PLAYER, ENEMY, 'Cannon', 32.5));
    expect(stats.summary().weapons).toEqual([
      { weapon: 'Machine gun', fired: 1, hit: 0, landed: 0, damage: 0 },
      { weapon: 'Cannon', fired: 2, hit: 1, landed: 1, damage: 32.5 },
    ]);
  });

  it("a weapon's damage is what its own shots did to enemies, not hits on you or other tanks' shots (P43)", () => {
    const stats = new RunStats(PLAYER, ['Cannon', 'Machine gun']);
    stats.onHit(hit(PLAYER, ENEMY, 'Cannon', 32.5));
    stats.onHit(hit(PLAYER, ENEMY, 'Cannon', 27.5, true));
    stats.onHit(hit(PLAYER, ENEMY, 'Machine gun', 3));
    stats.onHit(hit(ENEMY, PLAYER, 'Cannon', 12));
    stats.onHit(hit(ENEMY, ENEMY + 1, 'Cannon', 20));
    const damage = stats.summary().weapons.map((weapon) => [weapon.weapon, weapon.damage]);
    expect(damage).toEqual([
      ['Cannon', 60],
      ['Machine gun', 3],
    ]);
  });

  it("lists the player's loadout even if a weapon was never fired", () => {
    const stats = new RunStats(PLAYER, ['Cannon', 'Machine gun']);
    stats.onShotFired(shot(PLAYER, 'Machine gun'));
    expect(stats.summary().weapons).toEqual([
      { weapon: 'Cannon', fired: 0, hit: 0, landed: 0, damage: 0 },
      { weapon: 'Machine gun', fired: 1, hit: 0, landed: 0, damage: 0 },
    ]);
  });

  it('after a refit lists what is carried now, keeping a swapped-out weapon only if it was used', () => {
    const isDeployable = (weapon: string): boolean => weapon === 'Mines' || weapon === 'Sentry';
    const stats = new RunStats(PLAYER, ['Cannon', 'Machine gun', 'Mines'], isDeployable);
    stats.onShotFired(shot(PLAYER, 'Machine gun'));
    stats.setLoadout(['Laser', 'Swarm', 'Sentry']);
    const { weapons, deployables } = stats.summary();
    expect(weapons.map(({ weapon }) => weapon)).toEqual(['Machine gun', 'Laser', 'Swarm']);
    expect(weapons[0]?.fired).toBe(1);
    expect(deployables.map(({ weapon }) => weapon)).toEqual(['Sentry']);
  });

  it('a kill is a player hit that destroyed the enemy; friendly-fire kills are not yours', () => {
    const stats = new RunStats(PLAYER);
    stats.onHit(hit(PLAYER, ENEMY, 'Cannon', 32.5));
    stats.onHit(hit(PLAYER, ENEMY, 'Cannon', 27.5, true));
    stats.onHit(hit(ENEMY + 1, ENEMY + 2, 'Insurgent cannon', 60, true));
    expect(stats.summary().kills).toBe(1);
  });

  it('damage taken sums every hit on the player, whoever fired', () => {
    const stats = new RunStats(PLAYER);
    stats.onHit(hit(ENEMY, PLAYER, 'Insurgent cannon', 7.8));
    stats.onHit(hit(ENEMY, PLAYER, 'Insurgent cannon', 12));
    expect(stats.summary().damageTaken).toBeCloseTo(19.8, 9);
  });

  it('counts waves cleared and the run length in ticks', () => {
    const stats = new RunStats(PLAYER);
    stats.onWaveCleared();
    stats.onWaveCleared();
    stats.setTicks(60 * 125);
    expect(stats.summary()).toMatchObject({ wavesCleared: 2, seconds: 125 });
  });
});

describe('RunStats: kills by vehicle, and who won (P47)', () => {
  const SENTRY = 9;

  it('counts each kind of vehicle you destroyed, by gun or by sentry, and adds up to the kills', () => {
    const stats = new RunStats(PLAYER, ['Cannon', 'Sentry turret'], (name) =>
      name.startsWith('Sentry'),
    );
    for (const [id, name] of [
      [2, 'Scout'],
      [3, 'Light tank'],
      [4, 'Scout'],
      [5, 'Heavy tank'],
    ] as const) {
      stats.onVehicleSeen(id, name);
    }
    stats.onSentryDeployed({
      sentry: SENTRY,
      owner: PLAYER,
      point: Vec2.ZERO,
      weapon: 'Sentry turret',
    });
    stats.onHit(hit(PLAYER, 2, 'Cannon', 30, true));
    stats.onHit(hit(PLAYER, 3, 'Cannon', 60, true));
    stats.onHit(hit(SENTRY, 4, 'Light MG', 3, true));
    stats.onHit(hit(3, 5, 'Insurgent cannon', 20, true)); // friendly fire: not yours
    const { kills, killsByVehicle } = stats.summary();
    expect(kills).toBe(3);
    expect(killsByVehicle).toEqual([
      { vehicle: 'Scout', count: 2 },
      { vehicle: 'Light tank', count: 1 },
    ]);
  });

  it('names the vehicle that destroyed you, even one already gone, and nobody if you lived', () => {
    const stats = new RunStats(PLAYER);
    stats.onVehicleSeen(5, 'Heavy tank');
    stats.onHit(hit(5, PLAYER, 'Cannon', 30));
    expect(stats.summary().defeatedBy).toBeUndefined();
    stats.onHit(hit(PLAYER, 5, 'Cannon', 60, true));
    stats.onHit(hit(5, PLAYER, 'Cannon', 30, true));
    expect(stats.summary().defeatedBy).toBe('Heavy tank');
  });
});

describe('summary formatting', () => {
  it('shows time as m:ss', () => {
    expect(formatRunTime(125.9)).toBe('2:05');
    expect(formatRunTime(9)).toBe('0:09');
  });

  it('shows shots landed out of shots fired with a rounded percentage, then the damage (P43)', () => {
    expect(
      formatAccuracy({ weapon: 'Cannon', fired: 20, hit: 12, landed: 12, damage: 285.4 }),
    ).toBe('12 / 20 (60%) · 285 damage');
    expect(formatAccuracy({ weapon: 'Gauss gun', fired: 3, hit: 4, landed: 1, damage: 88 })).toBe(
      '1 / 3 (33%) · 88 damage',
    );
    expect(formatAccuracy({ weapon: 'Cannon', fired: 0, hit: 0, landed: 0, damage: 0 })).toBe(
      'no shots',
    );
  });
});

describe('RunStats, one shot hitting several tanks (walker spike)', () => {
  it('a blast across three tanks is three hits from one landed shot', () => {
    const stats = new RunStats(PLAYER);
    stats.onShotFired(shot(PLAYER, 'Mortar'));
    for (const target of [2, 3, 4]) {
      stats.onHit({ ...hit(PLAYER, target, 'Mortar', 20), projectile: 40, splash: true });
    }
    expect(stats.summary().weapons).toEqual([
      { weapon: 'Mortar', fired: 1, hit: 3, landed: 1, damage: 60 },
    ]);
  });

  it("a missile's direct hit and its splash on the same tank are one hit", () => {
    const stats = new RunStats(PLAYER);
    stats.onShotFired(shot(PLAYER, 'Missile pod'));
    stats.onHit({ ...hit(PLAYER, 2, 'Missile pod', 6.5), projectile: 40 });
    stats.onHit({ ...hit(PLAYER, 2, 'Missile pod', 3), projectile: 40, splash: true });
    stats.onHit({ ...hit(PLAYER, 3, 'Missile pod', 3), projectile: 40, splash: true });
    expect(stats.summary().weapons).toEqual([
      { weapon: 'Missile pod', fired: 1, hit: 2, landed: 1, damage: 12.5 },
    ]);
  });

  it('a gauss slug through two tanks is two hits', () => {
    const stats = new RunStats(PLAYER);
    stats.onShotFired(shot(PLAYER, 'Gauss gun'));
    stats.onShotFired(shot(PLAYER, 'Gauss gun'));
    stats.onHit({ ...hit(PLAYER, 2, 'Gauss gun', 22), projectile: 40 });
    stats.onHit({ ...hit(PLAYER, 3, 'Gauss gun', 13.2), projectile: 40 });
    expect(stats.summary().weapons).toEqual([
      { weapon: 'Gauss gun', fired: 2, hit: 2, landed: 1, damage: 35.2 },
    ]);
  });
});

describe('RunStats, flamethrower (walker spike)', () => {
  it('one trigger hold is one shot, and each tank it burns is one hit, however many ticks', () => {
    const stats = new RunStats(PLAYER);
    for (let tick = 0; tick < 60; tick++) {
      stats.onShotFired({ ...shot(PLAYER, 'Flamethrower'), burst: 1 });
      stats.onHit({ ...hit(PLAYER, 2, 'Flamethrower', 0.5), continuous: true, burst: 1 });
      stats.onHit({ ...hit(PLAYER, 3, 'Flamethrower', 0.5), continuous: true, burst: 1 });
    }
    stats.onShotFired({ ...shot(PLAYER, 'Flamethrower'), burst: 2 });
    expect(stats.summary().weapons).toEqual([
      { weapon: 'Flamethrower', fired: 2, hit: 2, landed: 1, damage: 60 },
    ]);
  });

  it('afterburn counts toward kills but is no weapon’s hit', () => {
    const stats = new RunStats(PLAYER);
    stats.onHit({ ...hit(PLAYER, 2, 'Burning', 0.13, true), continuous: true, burning: true });
    expect(stats.summary()).toMatchObject({ kills: 1, weapons: [] });
  });
});

describe('RunStats: deployables (P4)', () => {
  const isDeployable = (weapon: string): boolean =>
    weapon === 'Mine layer' || weapon === 'Sentry turret';
  const SENTRY = 9;

  it('a mine counts as used, its blast as damage and a kill, with no accuracy', () => {
    const stats = new RunStats(PLAYER, ['Light cannon', 'Mine layer'], isDeployable);
    stats.onShotFired(shot(PLAYER, 'Mine layer'));
    stats.onShotFired(shot(PLAYER, 'Mine layer'));
    stats.onHit({ ...hit(PLAYER, ENEMY, 'Mine layer', 30), splash: true });
    stats.onHit({ ...hit(PLAYER, 8, 'Mine layer', 40, true), splash: true });
    const summary = stats.summary();
    expect(summary.weapons.map((weapon) => weapon.weapon)).toEqual(['Light cannon']);
    expect(summary.deployables).toEqual([{ weapon: 'Mine layer', used: 2, damage: 70, kills: 1 }]);
    expect(summary.kills).toBe(1);
  });

  it("your sentry's hits are yours, under its deployer; hits on your own sentry don't count", () => {
    const stats = new RunStats(PLAYER, ['Sentry turret'], isDeployable);
    stats.onShotFired(shot(PLAYER, 'Sentry turret'));
    stats.onSentryDeployed({
      sentry: SENTRY,
      owner: PLAYER,
      point: Vec2.ZERO,
      weapon: 'Sentry turret',
    });
    stats.onHit(hit(SENTRY, ENEMY, 'Light MG', 3));
    stats.onHit(hit(SENTRY, ENEMY, 'Light MG', 3, true));
    stats.onHit(hit(PLAYER, SENTRY, 'Light cannon', 25));
    stats.onHit(hit(ENEMY, SENTRY, 'Insurgent cannon', 12));
    const summary = stats.summary();
    expect(summary.deployables).toEqual([
      { weapon: 'Sentry turret', used: 1, damage: 6, kills: 1 },
    ]);
    expect(summary.kills).toBe(1);
    expect(summary.damageTaken).toBe(0);
  });

  it('hit feedback (P13): your weapons, your deployables, or not yours', () => {
    const stats = new RunStats(
      PLAYER,
      ['Light cannon', 'Mine layer', 'Sentry turret'],
      isDeployable,
    );
    stats.onSentryDeployed({
      sentry: SENTRY,
      owner: PLAYER,
      point: Vec2.ZERO,
      weapon: 'Sentry turret',
    });
    expect(stats.hitSource(hit(PLAYER, ENEMY, 'Light cannon', 25))).toBe('weapon');
    expect(stats.hitSource(hit(PLAYER, ENEMY, 'Mine layer', 30))).toBe('deployable');
    expect(stats.hitSource(hit(SENTRY, ENEMY, 'Light MG', 3))).toBe('deployable');
    expect(stats.hitSource(hit(ENEMY, PLAYER, 'Insurgent cannon', 12))).toBeUndefined();
    expect(stats.hitSource(hit(PLAYER, SENTRY, 'Light cannon', 25))).toBeUndefined();
    expect(stats.hitSource(hit(ENEMY, ENEMY + 1, 'Insurgent cannon', 12))).toBeUndefined();
  });

  it('a tank you come back in is yours: its hits show a hitmarker and count (G18)', () => {
    const RESPAWNED = 9;
    const stats = new RunStats(PLAYER, ['Light cannon']);
    stats.onPlayerVehicle(RESPAWNED);
    stats.onShotFired(shot(RESPAWNED, 'Light cannon'));
    const second = hit(RESPAWNED, ENEMY, 'Light cannon', 25);
    expect(stats.hitSource(second)).toBe('weapon');
    stats.onHit(second);
    stats.onHit(hit(ENEMY, RESPAWNED, 'Insurgent cannon', 12));
    expect(stats.summary().weapons).toEqual([
      { weapon: 'Light cannon', fired: 1, hit: 1, landed: 1, damage: 25 },
    ]);
    expect(stats.summary().damageTaken).toBe(12);
  });

  it('formats as used, damage once there is some, and always the kills', () => {
    expect(formatDeployable({ weapon: 'Mine layer', used: 0, damage: 0, kills: 0 })).toBe(
      'not used',
    );
    expect(formatDeployable({ weapon: 'Barricade', used: 2, damage: 0, kills: 0 })).toBe(
      '2 used · 0 kills',
    );
    expect(formatDeployable({ weapon: 'Mine layer', used: 3, damage: 64.4, kills: 1 })).toBe(
      '3 used · 64 damage · 1 kill',
    );
    expect(formatDeployable({ weapon: 'Mine layer', used: 3, damage: 120, kills: 2 })).toBe(
      '3 used · 120 damage · 2 kills',
    );
  });
});
