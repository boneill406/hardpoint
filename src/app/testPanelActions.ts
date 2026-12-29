import type { SimDebugAction } from '../sim/core/SimDebugAction';
import type { Vec2 } from '../sim/core/Vec2';
import {
  FLAME_SQUAD,
  GUN_SQUAD,
  HEAVY,
  LIGHT,
  MEDIUM,
  RIFLE_SQUAD,
  ROCKET_TEAM,
  SCOUT_CAR,
} from '../sim/defs/enemies';
import type { EnemyDef } from '../sim/modes/WaveDef';
import type { TestPanelRequest } from '../ui/TestPanel';

/** The playtest panel's spawn buttons, in order: every enemy the waves bring. */
export const TEST_SPAWNS: readonly { readonly label: string; readonly enemy: EnemyDef }[] = [
  { label: 'Light tank', enemy: LIGHT },
  { label: 'Heavy tank', enemy: HEAVY },
  { label: 'Scout car', enemy: SCOUT_CAR },
  { label: 'Rifle squad', enemy: RIFLE_SQUAD },
  { label: 'Rocket team', enemy: ROCKET_TEAM },
  { label: 'MG squad', enemy: GUN_SQUAD },
  { label: 'Flame squad', enemy: FLAME_SQUAD },
  { label: 'Medium tank', enemy: MEDIUM },
];

/**
 * A press in the playtest panel as the sim's debug action. A spawn at the
 * cursor needs the point clicked next, so it isn't one yet: undefined.
 */
export function testPanelAction(request: TestPanelRequest): SimDebugAction | undefined {
  switch (request.kind) {
    case 'spawn': {
      const spawn = TEST_SPAWNS[request.index];
      return spawn === undefined || request.place === 'cursor'
        ? undefined
        : { kind: 'spawnAtGate', enemy: spawn.enemy };
    }
    default:
      return request;
  }
}

/** A spawn placed where the ground was clicked, facing `facing` (your tank). */
export function placedSpawn(index: number, at: Vec2, facing: Vec2): SimDebugAction | undefined {
  const spawn = TEST_SPAWNS[index];
  return spawn === undefined ? undefined : { kind: 'spawn', enemy: spawn.enemy, at, facing };
}
