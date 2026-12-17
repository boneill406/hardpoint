import { Squad, type Team } from '../ai/Squad';
import type { SquadAiDef } from '../ai/SquadAiDef';
import type { Transform } from '../core/Transform';
import { Vec2 } from '../core/Vec2';
import type { Vehicle } from '../vehicles/Vehicle';
import { createEnemyController } from '../vehicles/controllers/createEnemyController';
import { createVehicle } from '../vehicles/VehicleFactory';
import type { EnemyDef } from './WaveDef';

/** A squad arrives in a loose knot: each soldier after the first on a circle this wide round him (u). */
const KNOT_RADIUS = 0.7;

/** Builds one enemy at `transform`: a vehicle, or every soldier of a squad, the first in the middle. */
export function placeEnemy(enemy: Omit<EnemyDef, 'threat'>, transform: Transform): Vehicle[] {
  const { vehicle, ai, followers = [] } = enemy;
  const members = [{ vehicle, ai, team: enemy.team }, ...followers];
  const squad = squadOf(members);
  return members.map((soldier, i) => {
    const round = transform.heading + (2 * Math.PI * (i - 0.5)) / followers.length;
    const offset = i === 0 ? Vec2.ZERO : Vec2.fromHeading(round).scale(KNOT_RADIUS);
    return createVehicle(soldier.vehicle, {
      transform: { position: transform.position.add(offset), heading: transform.heading },
      faction: 'insurgent',
      controller: createEnemyController(soldier.ai, squad, soldier.team),
    });
  });
}

/** The squad they share, each team with the habits of its first soldier; undefined for a vehicle. */
function squadOf(members: readonly Pick<EnemyDef, 'ai' | 'team'>[]): Squad | undefined {
  const habits = (team: Team): SquadAiDef | undefined =>
    members.flatMap((member) =>
      member.ai.kind === 'infantry' && (member.team ?? 'base') === team ? [member.ai.squad] : [],
    )[0];
  const base = habits('base') ?? habits('flank');
  return base === undefined ? undefined : new Squad(base, habits('flank'));
}
