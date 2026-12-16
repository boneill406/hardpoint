import type { GunModel } from '../../../../sim/combat/WeaponDef';
import type { GunContext } from './GunContext';
import { empEmitter, mineRack, plateStack, smokeBanks, stowedSentry } from './deployers';
import { flameProjector, flamethrower, gauss, laser, plasma, railgun } from './energyGuns';
import { autocannon, cannon, heavyCannon, heavyMg, machineGun, rotary } from './kineticGuns';
import { grenadeLauncher, heavyRocket, missilePod, mortar, swarmLauncher } from './launchers';

/** Every gun's shape (P32): a new one is a builder here and a name in `GunModel`. */
export const GUN_MODELS: Readonly<Record<GunModel, (gun: GunContext) => void>> = {
  cannon,
  'heavy-cannon': heavyCannon,
  autocannon,
  'machine-gun': machineGun,
  'heavy-mg': heavyMg,
  rotary,
  'grenade-launcher': grenadeLauncher,
  mortar,
  'missile-pod': missilePod,
  'heavy-rocket': heavyRocket,
  'swarm-launcher': swarmLauncher,
  gauss,
  railgun,
  laser,
  plasma,
  flamethrower,
  'flame-projector': flameProjector,
  'mine-rack': mineRack,
  'emp-emitter': empEmitter,
  'smoke-banks': smokeBanks,
  'stowed-sentry': stowedSentry,
  'plate-stack': plateStack,
};
