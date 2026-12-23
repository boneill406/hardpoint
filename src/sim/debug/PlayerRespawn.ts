import type { WeaponDef } from '../combat/WeaponDef';
import { secondsToTicks } from '../core/time';
import type { Transform } from '../core/Transform';
import type { GameMode, ModeContext, RunOutcome } from '../modes/GameMode';
import { PlayerController } from '../vehicles/controllers/PlayerController';
import type { PlayerId } from '../vehicles/VehicleCommand';
import { Vehicle } from '../vehicles/Vehicle';
import type { VehicleDef } from '../vehicles/VehicleDef';
import { createVehicle } from '../vehicles/VehicleFactory';
import { clearWrecksAt, spotIsClear } from './spotIsClear';

/**
 * The sandbox's player respawn (`?respawn=`, Brendan): when the player's tank
 * is destroyed, a new one comes back at the start `respawnSeconds` later,
 * once nothing stands there, with the weapons it last had fitted (so picks
 * from the weapon picker survive). A debug `GameMode`, so it spawns inside the
 * tick like any other spawn (rule 3). Never ends.
 */
export class PlayerRespawn implements GameMode {
  readonly outcome: RunOutcome | undefined = undefined;
  private readonly respawnTicks: number;
  private loadout: Readonly<Record<string, WeaponDef>>;
  private dueTick: number | undefined;

  constructor(
    private readonly playerId: PlayerId,
    private readonly def: VehicleDef,
    private readonly spawnAt: Transform,
    respawnSeconds: number,
  ) {
    this.respawnTicks = secondsToTicks(respawnSeconds);
    this.loadout = def.loadout;
  }

  start(): void {
    // The scene spawns the first tank.
  }

  update(context: ModeContext): void {
    const tank = this.playerTank(context);
    if (tank !== undefined) {
      this.loadout = Object.fromEntries(
        tank.mounts.map((mount) => [mount.hardpoint.id, mount.weapon.def]),
      );
      this.dueTick = undefined;
      return;
    }
    if (this.dueTick === undefined) {
      this.dueTick = context.tick + this.respawnTicks;
      return;
    }
    if (
      context.tick >= this.dueTick &&
      clearWrecksAt(context, this.def.hull, this.spawnAt) &&
      spotIsClear(context.world, this.def.hull, this.spawnAt)
    ) {
      context.world.add(this.rebuiltTank());
      this.dueTick = undefined;
    }
  }

  /**
   * A new tank from the def, then refitted with the weapons last fitted. Not
   * `createVehicle` with that loadout: the picker skips the size check (any
   * weapon on any hardpoint), and the factory's check would throw on such a
   * pick every tick, freezing the game (Brendan, 2026-12-11).
   */
  private rebuiltTank(): Vehicle {
    const tank = createVehicle(this.def, {
      transform: this.spawnAt,
      faction: 'player',
      controller: new PlayerController(this.playerId),
    });
    for (const [hardpoint, weapon] of Object.entries(this.loadout)) {
      if (this.def.loadout[hardpoint] !== weapon) {
        tank.refit(hardpoint, weapon);
      }
    }
    return tank;
  }

  private playerTank(context: ModeContext): Vehicle | undefined {
    return context.world
      .ofType(Vehicle)
      .find(
        (vehicle) =>
          vehicle.controller instanceof PlayerController &&
          vehicle.controller.playerId === this.playerId &&
          !context.world.isRemoving(vehicle.id),
      );
  }
}
