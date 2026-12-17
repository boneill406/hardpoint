import type { ViewMode } from '../render/camera/lookPose';
import type { SimDebugAction } from '../sim/core/SimDebugAction';
import { SOLDIER_WEAPONS } from '../sim/defs/playerSoldier';
import type { SoldierKit } from '../sim/vehicles/InfantryDef';
import type { Vehicle } from '../sim/vehicles/Vehicle';

/** The view V switches to: overhead and chase in a tank; on foot, first person as well. */
export function nextView(view: ViewMode, onFoot: boolean): ViewMode {
  if (!onFoot) {
    return view === 'top' ? 'chase' : 'top';
  }
  return view === 'top' ? 'chase' : view === 'chase' ? 'first' : 'top';
}

/** The soldier takes up `kit`'s gun on the next tick. Swapping reloads it: a new gun comes full. */
export function kitRefit(soldier: Vehicle, kit: SoldierKit): SimDebugAction {
  return { kind: 'refit', vehicle: soldier.id, hardpoint: 'hands', weapon: SOLDIER_WEAPONS[kit] };
}
