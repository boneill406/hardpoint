import { Rng } from '../../src/sim/core/Rng';
import type { AiDef } from '../../src/sim/ai/AiDef';
import { Vec2 } from '../../src/sim/core/Vec2';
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

/** `shaky` is the hunter aiming like a person: late, and a little off. */
export type PilotKind = 'hunter' | 'wild' | 'shaky';

/**
 * `arsenal`: works every weapon the playground has (M7-4b). Triggers are let go
 * now and then, since some weapons fire on release or once per press, and the
 * utility is used much more often.
 */
export function createPilot(kind: PilotKind, seed: number, arsenal = false): Pilot {
  const rings = arsenal && seed % 2 === 0 ? CLOSE_RINGS : undefined;
  const pilot = pilotOf(kind, seed, rings);
  return arsenal ? new TriggerWorker(pilot) : pilot;
}

function pilotOf(kind: PilotKind, seed: number, rings: readonly number[] | undefined): Pilot {
  switch (kind) {
    case 'hunter':
      return new HunterPilot(rings);
    case 'shaky':
      return new ShakyPilot(new HunterPilot(rings), seed);
    case 'wild':
      return new WildPilot(seed);
  }
}

/** How close (u) every other arsenal run fights, so flames reach and blasts catch the pilot too. */
const CLOSE_RINGS = [3, 4, 5];

/** Holds the triggers this long (ticks) out of every cycle: enough for the longest charge. */
const TRIGGER = { hold: 170, cycle: 180, utilityEvery: 200, utilityHold: 10 };

class TriggerWorker implements Pilot {
  constructor(private readonly pilot: Pilot) {}

  decide(tick: number, vehicle: VehicleView, world: SimQueries): VehicleCommand {
    const command = this.pilot.decide(tick, vehicle, world);
    const held = tick % TRIGGER.cycle < TRIGGER.hold;
    return {
      ...command,
      firePrimary: command.firePrimary && held,
      fireSecondary: command.fireSecondary && held,
      fireUtility: tick % TRIGGER.utilityEvery < TRIGGER.utilityHold,
    };
  }
}

/** Ticks between mines: spread out, so they land all over the arena. */
const MINE_INTERVAL = 900;

/** The insurgents' AI without M7-2b1b's hiding and flanking: a fixed yardstick as the enemies get smarter. */
const HUNTER_AI: AiDef = {
  ...INSURGENT_AI,
  engage: {
    ...INSURGENT_AI.engage,
    maxRange: 16,
    hide: { ...INSURGENT_AI.engage.hide, chance: 0 },
    flank: { ...INSURGENT_AI.engage.flank, penalty: 0 },
  },
};

/** Fights like an insurgent (firing spots, cover, facing), with the player's guns and mines. */
class HunterPilot implements Pilot {
  private readonly brain: AiController;

  constructor(rings: readonly number[] = HUNTER_AI.engage.rings) {
    this.brain = new AiController({ ...HUNTER_AI, engage: { ...HUNTER_AI.engage, rings } });
  }

  decide(tick: number, vehicle: VehicleView, world: SimQueries): VehicleCommand {
    const command = this.brain.decide({ tick, commands: new Map(), vehicle, world });
    return {
      ...command,
      fireSecondary: command.firePrimary,
      fireUtility: tick % MINE_INTERVAL === 0,
    };
  }
}

/** How late it aims and fires (ticks), and how far its aim wanders (rad). */
const SHAKY = { lag: 18, wander: 0.05 };

/**
 * Drives as the hunter does, but aims where it would have 0.3 s ago, wavering.
 * The hunter hits a running man as easily as a parked tank, so it can't say
 * what soldiers cost a person (T-186).
 */
class ShakyPilot implements Pilot {
  private readonly past: VehicleCommand[] = [];

  constructor(
    private readonly pilot: Pilot,
    private readonly seed: number,
  ) {}

  decide(tick: number, vehicle: VehicleView, world: SimQueries): VehicleCommand {
    const now = this.pilot.decide(tick, vehicle, world);
    this.past.push(now);
    const then = this.past.length > SHAKY.lag ? this.past.shift() : undefined;
    const { aimPoint, firePrimary = false, fireSecondary = false } = then ?? {};
    return { ...now, aimPoint: this.waver(tick, vehicle, aimPoint), firePrimary, fireSecondary };
  }

  private waver(tick: number, vehicle: VehicleView, aimPoint: Vec2 | undefined): Vec2 | undefined {
    const here = vehicle.transform.position;
    const line = aimPoint?.sub(here);
    const sway = Math.sin(tick / 23 + this.seed) + 0.6 * Math.sin(tick / 9.1 + 2 * this.seed);
    return (
      line && here.add(Vec2.fromHeading(line.heading() + SHAKY.wander * sway).scale(line.length()))
    );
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
