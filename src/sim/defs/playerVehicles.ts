import type { HardpointDef, LocomotionDef, VehicleDef } from '../vehicles/VehicleDef';
import { HEAVY_TANK, PLAYER_TANK, SCOUT, WALKER } from './vehicles';
import { LIGHT_CANNON, MACHINE_GUN, MINE_LAYER } from './weapons';

/** A vehicle the player can own (garage plan step 5). */
export interface PlayerVehicle {
  /** Its id in saves, and between co-op machines. */
  readonly id: string;
  readonly vehicle: VehicleDef;
  /** In stars; 0 for the one you start with. */
  readonly price: number;
  /** The garage's line on it. */
  readonly line: string;
}

/**
 * Yours, not the enemy's: the same bodies with numbers for a player. Each
 * gives something up against the medium tank ("options, not power", G3), and
 * each carries only the weapons everyone starts with until you fit others.
 * The main gun's hardpoint is `main`, the second `coax` and the utility
 * `rear` on all of them, so the campaign's weapon cards find their place.
 */
const PLAYER_SCOUT: VehicleDef = {
  ...SCOUT,
  health: 75,
  locomotion: driving(SCOUT, { topSpeed: 9.5 }),
  hardpoints: [
    // Room for a medium gun, but not for a hard kick (`maxRecoil` low): machine guns, missiles, fire.
    { ...mount(SCOUT, 'primary'), id: 'main', size: 'medium' },
    { ...mount(PLAYER_TANK, 'utility'), at: { forward: -1.35, right: 0 } },
  ],
  loadout: { main: MACHINE_GUN, rear: MINE_LAYER },
};

const PLAYER_HEAVY: VehicleDef = {
  ...HEAVY_TANK,
  health: 130,
  // Quicker than the insurgents' (2.5 u/s, and a turret you can get round), slower than yours.
  locomotion: driving(HEAVY_TANK, { topSpeed: 4, turnRate: 1.2 }),
  turret: { ...HEAVY_TANK.turret, traverseRate: 2 },
  hardpoints: [
    ...HEAVY_TANK.hardpoints,
    { ...mount(PLAYER_TANK, 'utility'), at: { forward: -1.75, right: 0 } },
  ],
  loadout: { main: LIGHT_CANNON, coax: MACHINE_GUN, rear: MINE_LAYER },
};

const PLAYER_WALKER: VehicleDef = {
  ...WALKER,
  // Less than the playground's 140: two medium guns are already more than a tank's one and a half.
  health: 110,
  hardpoints: [
    { ...mount(WALKER, 'primary'), id: 'main' },
    { ...mount(WALKER, 'secondary'), id: 'coax' },
    mount(WALKER, 'utility'),
  ],
  loadout: { main: LIGHT_CANNON, coax: MACHINE_GUN, rear: MINE_LAYER },
};

/** The vehicle everyone starts with. */
export const STARTING_VEHICLE = 'tank';

/** Every vehicle for sale, cheapest first (prices are first guesses, to tune by play). */
export const PLAYER_VEHICLES: readonly PlayerVehicle[] = [
  {
    id: STARTING_VEHICLE,
    vehicle: PLAYER_TANK,
    price: 0,
    line: 'Carries anything, and good at everything',
  },
  {
    id: 'scout',
    vehicle: PLAYER_SCOUT,
    price: 15,
    line: 'The fastest there is, and the thinnest: keep moving. One gun, nothing with a hard kick',
  },
  {
    id: 'heavy',
    vehicle: PLAYER_HEAVY,
    price: 25,
    line: 'Its front shrugs off shells; slow to drive and to turn, so mind your sides',
  },
  {
    id: 'walker',
    vehicle: PLAYER_WALKER,
    price: 35,
    line: 'Two medium guns, one on each arm, and it walks any way while it aims another',
  },
];

export function playerVehicleById(id: string): PlayerVehicle | undefined {
  return PLAYER_VEHICLES.find((candidate) => candidate.id === id);
}

/** `vehicle`'s way of moving, with other numbers. */
function driving(
  vehicle: VehicleDef,
  numbers: { readonly topSpeed: number; readonly turnRate?: number },
): LocomotionDef {
  const { locomotion } = vehicle;
  return locomotion.kind === 'static' ? locomotion : { ...locomotion, ...numbers };
}

function mount(vehicle: VehicleDef, trigger: HardpointDef['trigger']): HardpointDef {
  const found = vehicle.hardpoints.find((hardpoint) => hardpoint.trigger === trigger);
  if (found === undefined) {
    throw new Error(`${vehicle.name} has no ${trigger} hardpoint`);
  }
  return found;
}
