import { Rng } from '../../src/sim/core/Rng';
import type { AiDef } from '../../src/sim/ai/AiDef';
import type { SimQueries } from '../../src/sim/core/SimQueries';
import { INSURGENT_AI } from '../../src/sim/defs/ai';
import { AiController } from '../../src/sim/vehicles/controllers/AiController';
import { IDLE_COMMAND, type VehicleCommand } from '../../src/sim/vehicles/VehicleCommand';
import type { VehicleView } from '../../src/sim/vehicles/VehicleView';

/**
 * Stand-ins for the human in a soak run (M7-4a). They only produce the
 * player's command, like the input layer does, so the simulation under test
 * is exactly the game's. Deterministic: a seed always drives the same way.
 */
export interface Pilot {
  decide(tick: number, vehicle: VehicleView, world: SimQueries): VehicleCommand;
}

export type PilotKind = 'hunter' | 'wild';

export function createPilot(kind: PilotKind, seed: number): Pilot {
  return kind === 'hunter' ? new HunterPilot() : new WildPilot(seed);
}

/** Ticks between mines: spread out, so they land all over the arena. */
const MINE_INTERVAL = 900;

/** The insurgents' AI without M7-2b1b's hiding and flanking: a fixed yardstick as the enemies get smarter. */
const HUNTER_AI: AiDef = {
  ...INSURGENT_AI,
  engage: {
    ...INSURGENT_AI.engage,
    hide: { ...INSURGENT_AI.engage.hide, chance: 0 },
    flank: { ...INSURGENT_AI.engage.flank, penalty: 0 },
  },
};

/** Fights like an insurgent (firing spots, cover, facing), with the player's guns and mines. */
class HunterPilot implements Pilot {
  private readonly brain = new AiController(HUNTER_AI);

  decide(tick: number, vehicle: VehicleView, world: SimQueries): VehicleCommand {
    const command = this.brain.decide({ tick, commands: new Map(), vehicle, world });
    return {
      ...command,
      fireSecondary: command.firePrimary,
      fireUtility: tick % MINE_INTERVAL === 0,
    };
  }
}

/**
 * Drives at random, flat out, shooting at the nearest enemy whether or not it
 * can hit: rams walls, crates and tanks in ways a sensible driver wouldn't.
 */
class WildPilot implements Pilot {
  private readonly rng: Rng;
  private until = 0;
  private throttle = 0;
  private turn = 0;

  constructor(seed: number) {
    // Its own stream: the simulation's Rng must stay the simulation's.
    this.rng = new Rng(seed + 100_003);
  }

  decide(tick: number, vehicle: VehicleView, world: SimQueries): VehicleCommand {
    if (tick >= this.until) {
      this.until = tick + 20 + Math.floor(this.rng.next() * 80);
      this.throttle = this.rng.next() < 0.7 ? 1 : -1;
      const roll = this.rng.next();
      this.turn = roll < 0.4 ? 0 : roll < 0.7 ? -1 : 1;
    }
    const here = vehicle.transform.position;
    const enemies = world.vehicles().filter((other) => other.faction !== vehicle.faction);
    const nearest = enemies.sort(
      (a, b) => a.transform.position.distanceTo(here) - b.transform.position.distanceTo(here),
    )[0];
    return {
      ...IDLE_COMMAND,
      throttle: this.throttle,
      turn: this.turn,
      aimPoint: nearest?.transform.position,
      firePrimary: nearest !== undefined,
      fireSecondary: nearest !== undefined,
      fireUtility: tick % MINE_INTERVAL === 0,
    };
  }
}
