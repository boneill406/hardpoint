import { describe, expect, it } from 'vitest';
import type { ArenaDef } from '../../../src/sim/arena/ArenaDef';
import { Prop } from '../../../src/sim/arena/Prop';
import { Simulation } from '../../../src/sim/core/Simulation';
import { MENU_BATTLE } from '../../../src/sim/defs/menuBattle';
import { WAVE_MAP_NAMES, WAVE_MAPS } from '../../../src/sim/defs/waveMaps';
import { BattleMode } from '../../../src/sim/modes/BattleMode';
import { openGround } from '../../../src/sim/modes/openGround';
import { RapierPhysicsWorld } from '../../../src/sim/physics/RapierPhysicsWorld';
import { Vehicle } from '../../../src/sim/vehicles/Vehicle';

async function battle(
  seed: number,
  arena: ArenaDef = WAVE_MAPS.courtyard,
): Promise<{ sim: Simulation; mode: BattleMode; units: () => Vehicle[] }> {
  const mode = new BattleMode(MENU_BATTLE);
  const physics = await RapierPhysicsWorld.create();
  const sim = new Simulation({ seed, physics, arena, mode });
  return { sim, mode, units: () => sim.world.ofType(Vehicle) };
}

const print = (units: Vehicle[]): string =>
  units.map((v) => `${v.def.name} ${v.faction} ${v.transform.position.x.toFixed(3)}`).join('|');

describe('BattleMode', () => {
  it.each(WAVE_MAP_NAMES)('on %s, both sides stand on open floor at opposite ends', async (map) => {
    const arena = WAVE_MAPS[map];
    const { sim, units } = await battle(3, arena);
    const all = units();
    const open = openGround(sim.arena!, sim.world.ofType(Prop), []);
    expect(all.filter((unit) => !open(unit.transform.position))).toEqual([]);
    const along = (unit: Vehicle): number =>
      arena.width > arena.depth ? unit.transform.position.x : unit.transform.position.z;
    const mean = (side: string): number => {
      const spots = all.filter((unit) => unit.faction === side).map(along);
      expect(spots.length).toBeGreaterThan(0);
      return spots.reduce((sum, spot) => sum + spot, 0) / spots.length;
    };
    expect(mean('insurgent') - mean('player')).toBeGreaterThan(8);
    sim.dispose();
  });

  it('the same seed is the same battle; another seed is another', async () => {
    const prints = new Set<string>();
    for (const seed of [1, 1, 2, 3]) {
      const { sim, units } = await battle(seed);
      prints.add(print(units()));
      sim.dispose();
    }
    expect(prints.size).toBe(3);
  });

  it('is over once a side is gone, not before', async () => {
    const { sim, mode, units } = await battle(4);
    sim.tick(new Map());
    expect(mode.over).toBe(false);
    for (const unit of units().filter((v) => v.faction === 'insurgent')) {
      sim.world.remove(unit.id);
    }
    sim.tick(new Map());
    expect(mode.over).toBe(true);
    expect(mode.outcome).toBeUndefined();
    sim.dispose();
  });

  it('both sides fight: they take losses, and nobody leaves the floor', async () => {
    let lost = 0;
    for (const [i, map] of WAVE_MAP_NAMES.entries()) {
      const { sim, mode, units } = await battle(20 + i, WAVE_MAPS[map]);
      const before = units().length;
      for (let tick = 0; tick < 60 * 30 && !mode.over; tick++) {
        sim.tick(new Map());
        sim.events.flush();
        const stray = units().filter((unit) => !sim.arena!.contains(unit.transform.position));
        expect(stray.map((unit) => unit.def.name)).toEqual([]);
      }
      lost += before - units().length;
      expect(before - units().length, map).toBeGreaterThan(0);
      sim.dispose();
    }
    expect(lost).toBeGreaterThan(WAVE_MAP_NAMES.length * 2);
  }, 60_000);
});
