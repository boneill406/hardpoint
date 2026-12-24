import { describe, expect, it } from 'vitest';
import { deathDegree, deathScore } from '../../src/render/views/wreck/deathDegree';
import { bendOffset, dentOffset } from '../../src/render/views/wreck/mangle';
import { at, subdivide, without, type Soup } from '../../src/render/views/wreck/subdivide';
import {
  roadWheels,
  rollOnAfter,
  THROWN_TRACK,
  trackLinks,
} from '../../src/render/views/wreck/thrownTrack';
import { turretLanding } from '../../src/render/views/wreck/turretLanding';
import { wreckDamage, type WreckFrame } from '../../src/render/views/wreck/wreckDamage';
import { Vec2 } from '../../src/sim/core/Vec2';
import { HEAVY_TANK, INSURGENT_TANK, SCOUT } from '../../src/sim/defs/vehicles';
import { HEAVY_CANNON, HEAVY_ROCKET, LIGHT_CANNON, MACHINE_GUN } from '../../src/sim/defs/weapons';

const TANK: WreckFrame = {
  length: 3.6,
  width: 2.2,
  bottom: 0.15,
  top: 0.71,
  pivot: [0, 0],
  wheeled: false,
  wheelCount: 0,
};
const HUMVEE: WreckFrame = { ...TANK, wheeled: true, wheelCount: 4 };

function blow(force: number, blast = false): { force: number; blast: boolean; point: Vec2 } {
  return { force, blast, point: Vec2.ZERO };
}

describe('deathDegree (wrecks plan W3)', () => {
  it('scores the killing hit as the plan says: 0.03, 0.42, 0.92 on a light tank', () => {
    const light = INSURGENT_TANK.health;
    expect(deathScore(blow(MACHINE_GUN.damage), light)).toBeCloseTo(0.033, 2);
    expect(deathScore(blow(LIGHT_CANNON.damage), light)).toBeCloseTo(0.42, 2);
    expect(deathScore(blow(HEAVY_CANNON.damage), light)).toBeCloseTo(0.92, 2);
  });

  it('machine guns knock out, the light cannon brews up, the heavy cannon and rockets blow apart', () => {
    expect(deathDegree(blow(MACHINE_GUN.damage), INSURGENT_TANK.health)).toBe('knockedOut');
    expect(deathDegree(blow(LIGHT_CANNON.damage), INSURGENT_TANK.health)).toBe('brewedUp');
    expect(deathDegree(blow(LIGHT_CANNON.damage), HEAVY_TANK.health)).toBe('brewedUp');
    expect(deathDegree(blow(HEAVY_CANNON.damage), INSURGENT_TANK.health)).toBe('blownApart');
    expect(deathDegree(blow(HEAVY_ROCKET.damage, true), HEAVY_TANK.health)).toBe('blownApart');
    expect(deathDegree(blow(LIGHT_CANNON.damage), SCOUT.health)).toBe('blownApart');
  });

  it('a blast counts for more than its damage alone', () => {
    expect(deathDegree(blow(2), 60)).toBe('knockedOut');
    expect(deathDegree(blow(2, true), 60)).toBe('brewedUp');
  });
});

describe('wreckDamage (W3)', () => {
  it('knocked out, its turret and tracks stay on; blown apart, the turret goes and both tracks are thrown', () => {
    for (let id = 1; id <= 30; id++) {
      const knocked = wreckDamage('knockedOut', id, TANK, [1.1, 0]);
      expect(knocked.turret.off).toBe(false);
      expect(knocked.tracks).not.toContain('thrown');
      expect(knocked.debris).toEqual([]);
      const blown = wreckDamage('blownApart', id, TANK, [1.1, 0]);
      expect(blown.turret.off).toBe(true);
      expect(blown.tracks).toEqual(['thrown', 'thrown']);
    }
  });

  it('the harder it died, the more dents, debris and buckling, and the less paint', () => {
    const [knocked, brewed, blown] = (['knockedOut', 'brewedUp', 'blownApart'] as const).map(
      (degree) => wreckDamage(degree, 7, TANK, [0, 1.8]),
    );
    if (knocked === undefined || brewed === undefined || blown === undefined) throw new Error();
    expect(knocked.dents.length).toBeLessThan(brewed.dents.length);
    expect(brewed.dents.length).toBeLessThan(blown.dents.length);
    expect(brewed.debris.length).toBeLessThan(blown.debris.length);
    expect(knocked.crumple).toBeLessThan(blown.crumple);
    expect(blown.paint).toBeLessThan(knocked.paint);
  });

  it('brewed up, about 1 in 5 turrets are off their ring and about half throw a track', () => {
    const fates = Array.from({ length: 200 }, (_, i) =>
      wreckDamage('brewedUp', i + 1, TANK, [1, 0]),
    );
    const offRing = fates.filter((fate) => fate.turret.slide[1] < -0.3).length;
    const thrown = fates.filter((fate) => fate.tracks.includes('thrown')).length;
    expect(offRing).toBeGreaterThan(20);
    expect(offRing).toBeLessThan(65);
    expect(thrown).toBeGreaterThan(70);
    expect(thrown).toBeLessThan(130);
  });

  it('a Humvee blown apart loses two wheels, and may lie on its side or roof; tanks never roll', () => {
    for (let id = 1; id <= 30; id++) {
      const humvee = wreckDamage('blownApart', id, HUMVEE, [1, 0], 2);
      expect([0, Math.PI, Math.PI / 2, -Math.PI / 2]).toContain(humvee.rolled);
      expect(humvee.wheels.filter((wheel) => wheel.gone)).toHaveLength(2);
      expect(humvee.tracks).toEqual(['on', 'on']);
      expect(wreckDamage('blownApart', id, TANK, [1, 0], 2).rolled).toBe(0);
    }
  });

  it('a Humvee rolls over only sometimes, and more often the harder it was hit', () => {
    const rolled = (score: number): number =>
      Array.from({ length: 200 }, (_, i) => i + 1).filter(
        (id) => wreckDamage('blownApart', id, HUMVEE, [1, 0], score).rolled !== 0,
      ).length;
    // The light cannon's 25 on its 30 health, and the heavy cannon's 55.
    const light = rolled(25 / 30);
    const heavy = rolled(55 / 30);
    expect(light).toBeGreaterThan(20);
    expect(light).toBeLessThan(90);
    expect(heavy).toBeGreaterThan(light + 40);
    expect(heavy).toBeLessThan(170);
  });

  it('its first dent is where it was struck, pushed in square to that face', () => {
    const struck = wreckDamage('brewedUp', 3, TANK, [1.1, 0.4]);
    expect(struck.dents[0]?.center[0]).toBeCloseTo(1.1, 6);
    expect(struck.dents[0]?.inward).toEqual([-1, 0, 0]);
  });

  it('the same id always gives the same wreck', () => {
    expect(wreckDamage('brewedUp', 9, TANK, [0, 1])).toEqual(
      wreckDamage('brewedUp', 9, TANK, [0, 1]),
    );
  });
});

describe('mangle (W3)', () => {
  const dent = { center: [0, 0, 0] as const, inward: [1, 0, 0] as const, radius: 0.4, depth: 0.1 };

  it('a dent is deepest at its center and nothing at its radius and beyond', () => {
    expect(dentOffset([0, 0, 0], dent)).toBeCloseTo(0.1, 9);
    expect(dentOffset([0.2, 0, 0], dent)).toBeGreaterThan(0);
    expect(dentOffset([0.2, 0, 0], dent)).toBeLessThan(0.1);
    expect(dentOffset([0.4, 0, 0], dent)).toBe(0);
    expect(dentOffset([0, 1, 0], dent)).toBe(0);
  });

  it('a barrel bends not at all at its breech and most at its tip, down', () => {
    expect(bendOffset(0, 0.3, 1)).toEqual([0, -0]);
    const [side, down] = bendOffset(1, 0.3, 1);
    expect(down).toBeCloseTo(-0.3, 9);
    expect(side).toBeGreaterThan(0);
    expect(bendOffset(0.5, 0.3, 1)[1]).toBeGreaterThan(down);
  });
});

/** Two triangles making a 1 × 1 square in the x-z plane, sharing their diagonal. */
function square(): Soup {
  return {
    positions: [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1],
    normals: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
    colors: Array.from({ length: 16 }, () => 1),
    groups: [0, 0, 1, 1],
    indices: [0, 1, 2, 0, 2, 3],
  };
}

function edges(soup: Soup): number[] {
  const out: number[] = [];
  for (let t = 0; t < soup.indices.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = at(soup.indices, t + k);
      const b = at(soup.indices, t + ((k + 1) % 3));
      out.push(
        Math.hypot(
          at(soup.positions, a * 3) - at(soup.positions, b * 3),
          at(soup.positions, a * 3 + 1) - at(soup.positions, b * 3 + 1),
          at(soup.positions, a * 3 + 2) - at(soup.positions, b * 3 + 2),
        ),
      );
    }
  }
  return out;
}

function area(soup: Soup): number {
  let total = 0;
  for (let t = 0; t < soup.indices.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => at(soup.indices, t + k)) as [number, number, number];
    const ux = at(soup.positions, b * 3) - at(soup.positions, a * 3);
    const uz = at(soup.positions, b * 3 + 2) - at(soup.positions, a * 3 + 2);
    const vx = at(soup.positions, c * 3) - at(soup.positions, a * 3);
    const vz = at(soup.positions, c * 3 + 2) - at(soup.positions, a * 3 + 2);
    total += Math.abs(ux * vz - uz * vx) / 2;
  }
  return total;
}

describe('subdivide (W3)', () => {
  it('splits until no edge is longer than asked, covering the same area', () => {
    const fine = subdivide(square(), 0.2);
    expect(Math.max(...edges(fine))).toBeLessThanOrEqual(0.2 + 1e-9);
    expect(area(fine)).toBeCloseTo(1, 9);
    expect(fine.groups.length).toBe(fine.positions.length / 3);
  });

  it('the two triangles share every split point on their common edge, so nothing cracks', () => {
    const fine = subdivide(square(), 0.3);
    const onDiagonal = new Set<string>();
    for (let v = 0; v < fine.groups.length; v++) {
      const x = at(fine.positions, v * 3);
      const z = at(fine.positions, v * 3 + 2);
      if (Math.abs(x - z) < 1e-9) {
        onDiagonal.add(`${x.toFixed(6)}`);
      }
    }
    // As many points on the diagonal as vertices there: none doubled.
    const vertices = Array.from({ length: fine.groups.length }, (_, v) => v).filter(
      (v) => Math.abs(at(fine.positions, v * 3) - at(fine.positions, v * 3 + 2)) < 1e-9,
    );
    expect(vertices.length).toBe(onDiagonal.size);
    expect(onDiagonal.size).toBeGreaterThan(2);
  });

  it('`without` drops a group and its triangles, keeping the rest whole', () => {
    const kept = without(square(), (group) => group === 1);
    expect(kept.groups).toEqual([0, 0]);
    expect(kept.indices).toEqual([]);
    const all = without(square(), () => false);
    expect(all.indices).toEqual(square().indices);
  });
});

describe('thrownTrack (W3)', () => {
  const run = { x: 0.9, length: 3.4, width: 0.5 };
  const reach = (links: readonly { x: number; z: number }[]): number =>
    Math.max(...links.map((link) => Math.abs(link.z)));

  it('killed in place, the track slumps off right by its wheels, no further than its run and a loose end', () => {
    const links = trackLinks(run, 1, 5, () => true, 0);
    expect(links.every((link) => link.x > run.x && link.x < run.x + run.width)).toBe(true);
    expect(reach(links)).toBeLessThan(run.length / 2 + THROWN_TRACK.loose + 0.01);
    const [first, second] = links;
    const gap = Math.hypot((second?.x ?? 0) - (first?.x ?? 0), (second?.z ?? 0) - (first?.z ?? 0));
    expect(gap).toBeCloseTo(THROWN_TRACK.pitch, 3);
  });

  it('killed on the move, it lies laid out behind the tank as far as the tank rolled on, curling out', () => {
    const roll = rollOnAfter(5);
    expect(roll).toBeCloseTo(5 * THROWN_TRACK.rollOn, 9);
    const links = trackLinks(run, 1, 5, () => true, roll);
    const last = links.at(-1);
    // Forward: it starts at the front and ends behind the hull's rear.
    expect(links[0]?.z ?? 0).toBeGreaterThan(run.length / 2 - 0.2);
    expect(last?.z ?? 0).toBeLessThan(-run.length / 2 - roll * 0.5);
    expect(last?.x ?? 0).toBeGreaterThan(links[0]?.x ?? 0);
    // Reversing, it lies ahead of the hull instead.
    const backward = trackLinks(run, 1, 5, () => true, rollOnAfter(-4));
    expect(backward.at(-1)?.z ?? 0).toBeGreaterThan(run.length / 2);
  });

  it('rolls on no further than its cap, and a crawl counts as standing still', () => {
    expect(rollOnAfter(40)).toBe(THROWN_TRACK.rollMost);
    const crawl = trackLinks(run, 1, 5, () => true, rollOnAfter(0.2));
    expect(reach(crawl)).toBeLessThan(run.length / 2 + THROWN_TRACK.loose + 0.01);
  });

  it('the left track lies to the left, the right to the right', () => {
    const left = trackLinks({ ...run, x: -0.9 }, -1, 5, () => true, 3);
    expect(left.every((link) => link.x < -0.9)).toBe(true);
    const right = trackLinks(run, 1, 5, () => true, 3);
    expect(right.every((link) => link.x > 0.9)).toBe(true);
  });

  it('stops where the floor is taken', () => {
    const links = trackLinks(run, 1, 5, (_, z) => z > -1, 3);
    expect(links.length).toBeGreaterThan(0);
    expect(links.every((link) => link.z > -1)).toBe(true);
  });

  it('leaves its road wheels bare, evenly along the run, inside it', () => {
    const { z } = roadWheels(run);
    expect(z.length).toBeGreaterThanOrEqual(4);
    expect(Math.max(...z.map(Math.abs))).toBeLessThan(run.length / 2);
  });
});

describe('turretLanding (W3)', () => {
  it('lands away from the hit, beside the hull, when the floor is free', () => {
    const spot = turretLanding(Vec2.ZERO, new Vec2(1, 0), 0.8, 2, () => true);
    expect(spot?.x).toBeGreaterThan(2);
    expect(Math.abs(spot?.z ?? 1)).toBeLessThan(1e-9);
  });

  it('turns aside from a wall that way, and gives up when nowhere is free', () => {
    const spot = turretLanding(Vec2.ZERO, new Vec2(1, 0), 0.8, 2, (point) => point.x < 1);
    expect(spot?.x).toBeLessThan(1);
    expect(turretLanding(Vec2.ZERO, new Vec2(1, 0), 0.8, 2, () => false)).toBeUndefined();
  });
});
