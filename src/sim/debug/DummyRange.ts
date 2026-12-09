import type { EntityId } from '../core/Entity';
import { secondsToTicks } from '../core/time';
import type { Transform } from '../core/Transform';
import type { GameMode, ModeContext, RunOutcome } from '../modes/GameMode';
import { ScriptedController } from './ScriptedController';
import { Vehicle } from '../vehicles/Vehicle';
import { IDLE_COMMAND } from '../vehicles/VehicleCommand';
import type { HullDef, VehicleDef } from '../vehicles/VehicleDef';
import { createVehicle } from '../vehicles/VehicleFactory';

/** One target dummy: what it is and where it stands. */
export interface DummySpot {
  readonly def: VehicleDef;
  readonly transform: Transform;
}

interface SpotState {
  id: EntityId | undefined;
  /** Tick on or after which a destroyed dummy may come back. */
  dueTick: number | undefined;
}

/**
 * The sandbox's target range (`?dummies=on`): idle dummies that come back
 * `respawnSeconds` after being destroyed, once nothing overlaps their spot
 * (the player or any other tank). A debug `GameMode`, so respawning happens
 * inside the tick like any other spawn (rule 3). Never ends.
 */
export class DummyRange implements GameMode {
  readonly outcome: RunOutcome | undefined = undefined;
  private readonly states: SpotState[];
  private readonly respawnTicks: number;

  constructor(
    private readonly spots: readonly DummySpot[],
    respawnSeconds: number,
  ) {
    this.states = spots.map(() => ({ id: undefined, dueTick: undefined }));
    this.respawnTicks = secondsToTicks(respawnSeconds);
  }

  start(context: ModeContext): void {
    this.spots.forEach((spot, i) => this.spawn(context, spot, i));
  }

  update(context: ModeContext): void {
    this.spots.forEach((spot, i) => {
      const state = this.states[i];
      if (state === undefined) {
        return;
      }
      if (state.id !== undefined && context.world.get(state.id) !== undefined) {
        return;
      }
      if (state.dueTick === undefined) {
        state.id = undefined;
        state.dueTick = context.tick + this.respawnTicks;
        return;
      }
      if (context.tick >= state.dueTick && this.isClear(context, spot)) {
        this.spawn(context, spot, i);
      }
    });
  }

  private spawn(context: ModeContext, spot: DummySpot, index: number): void {
    const dummy = createVehicle(spot.def, {
      transform: spot.transform,
      faction: 'insurgent',
      controller: new ScriptedController(() => IDLE_COMMAND),
    });
    context.world.add(dummy);
    this.states[index] = { id: dummy.id, dueTick: undefined };
  }

  /** No vehicle's bounding circle overlaps the dummy's at its spot. */
  private isClear(context: ModeContext, spot: DummySpot): boolean {
    const reach = boundingRadius(spot.def.hull);
    return context.world
      .ofType(Vehicle)
      .every(
        (vehicle) =>
          vehicle.transform.position.distanceTo(spot.transform.position) >=
          reach + boundingRadius(vehicle.def.hull),
      );
  }
}

/** Radius of a circle around the whole hull (a box's half-diagonal). */
function boundingRadius(hull: HullDef): number {
  return hull.shape === 'circle' ? hull.width / 2 : Math.hypot(hull.length, hull.width) / 2;
}
