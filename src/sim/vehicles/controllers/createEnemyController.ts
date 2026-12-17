import type { AiDef } from '../../ai/AiDef';
import type { InfantryAiDef } from '../../ai/InfantryAiDef';
import { Squad, type Team } from '../../ai/Squad';
import type { ScoutAiDef } from '../../ai/ScoutAiDef';
import { AiController } from './AiController';
import type { EnemyController } from './AiDebug';
import { InfantryController } from './InfantryController';
import { ScoutController } from './ScoutController';

/**
 * An enemy's driver from its AI def: the def's `kind` picks the class, as
 * `LocomotionDef` does. A soldier joins a `team` of `squad`, or is one by himself.
 */
export function createEnemyController(
  def: AiDef | ScoutAiDef | InfantryAiDef,
  squad?: Squad,
  team: Team = 'base',
): EnemyController {
  switch (def.kind) {
    case 'tank':
      return new AiController(def);
    case 'scout':
      return new ScoutController(def);
    case 'infantry':
      return new InfantryController(def, squad ?? new Squad(def.squad), team);
  }
}
