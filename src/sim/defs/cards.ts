import type { CardDef } from '../modes/CardDef';
import { GUN_SQUAD, LIGHT, RIFLE_SQUAD, ROCKET_TEAM } from './enemies';
import {
  AUTOCANNON,
  BARRICADE_DEPLOYER,
  EMP_LAUNCHER,
  GRENADE_LAUNCHER,
  HEAVY_CANNON,
  SENTRY_DEPLOYER,
  SMOKE_LAUNCHER,
} from './weapons';

// The campaign's cards (plan D7): after each room held, each player picks
// one of three, drawn for them alone (two players may get the same ones, or
// none in common). The further in, the stronger: shares grow with each room
// held (`perRoom`, up to `most`) and the bigger cards come later (`fromRoom`).
// Starting values for playing with.

export const CARDS: readonly CardDef[] = [
  {
    id: 'armor',
    name: 'Thicker plates',
    text: '+{n}% max armor',
    effect: { kind: 'armor', share: 0.1, perRoom: 0.025, most: 0.3 },
  },
  {
    id: 'reload',
    name: 'Quick loader',
    text: 'Every weapon reloads {n}% faster',
    effect: { kind: 'reload', share: 0.08, perRoom: 0.02, most: 0.24 },
  },
  {
    id: 'cooling',
    name: 'Better cooling',
    text: 'Machine guns cool {n}% faster',
    effect: { kind: 'cooling', share: 0.15, perRoom: 0.03, most: 0.4 },
  },
  {
    id: 'charges',
    name: 'Spare charge',
    text: 'One more mine (or whatever you lay)',
    effect: { kind: 'charges', extra: 1 },
    fromRoom: 2,
  },
  {
    id: 'ally-armor',
    name: 'Field armor',
    text: 'Allies get {n}% more armor, now and later',
    effect: { kind: 'allyArmor', share: 0.15, perRoom: 0.03, most: 0.4 },
  },
  {
    id: 'squad-rifles',
    name: 'Riflemen',
    text: 'A rifle squad joins you',
    effect: { kind: 'squad', unit: RIFLE_SQUAD },
  },
  {
    id: 'squad-rockets',
    name: 'Rocket team',
    text: 'A rocket team joins you',
    effect: { kind: 'squad', unit: ROCKET_TEAM },
    fromRoom: 2,
  },
  {
    id: 'squad-guns',
    name: 'Gun team',
    text: 'A machine-gun squad joins you',
    effect: { kind: 'squad', unit: GUN_SQUAD },
    fromRoom: 3,
  },
  {
    id: 'ally-tank',
    name: 'Light tank',
    text: 'A light tank joins you',
    effect: { kind: 'squad', unit: LIGHT },
    fromRoom: 4,
  },
  // A weapon for the run: main gun.
  {
    id: 'heavy-cannon',
    name: 'Heavy cannon',
    text: 'Your main gun becomes a heavy cannon',
    effect: { kind: 'weapon', hardpoint: 'main', weapon: HEAVY_CANNON },
    fromRoom: 5,
  },
  {
    id: 'autocannon',
    name: 'Autocannon',
    text: 'Your main gun becomes an autocannon',
    effect: { kind: 'weapon', hardpoint: 'main', weapon: AUTOCANNON },
    fromRoom: 3,
  },
  {
    id: 'grenade-launcher',
    name: 'Grenade launcher',
    text: 'Your main gun becomes a grenade launcher',
    effect: { kind: 'weapon', hardpoint: 'main', weapon: GRENADE_LAUNCHER },
  },
  // Utility.
  {
    id: 'smoke',
    name: 'Smoke launcher',
    text: 'Smoke in place of your mines',
    effect: { kind: 'weapon', hardpoint: 'rear', weapon: SMOKE_LAUNCHER },
  },
  {
    id: 'emp',
    name: 'EMP launcher',
    text: 'An EMP in place of your mines',
    effect: { kind: 'weapon', hardpoint: 'rear', weapon: EMP_LAUNCHER },
    fromRoom: 4,
  },
  {
    id: 'sentry',
    name: 'Sentry turret',
    text: 'A sentry in place of your mines',
    effect: { kind: 'weapon', hardpoint: 'rear', weapon: SENTRY_DEPLOYER },
    fromRoom: 3,
  },
  {
    id: 'barricade',
    name: 'Barricade',
    text: 'A barricade in place of your mines',
    effect: { kind: 'weapon', hardpoint: 'rear', weapon: BARRICADE_DEPLOYER },
  },
];

/** Cards offered each time: one to pick. */
export const CARDS_OFFERED = 3;
