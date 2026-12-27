import { Squad, type Team } from '../ai/Squad';
import type { SquadAiDef } from '../ai/SquadAiDef';
import type { Transform } from '../core/Transform';
import { Vec2 } from '../core/Vec2';
import type { Faction } from '../vehicles/Faction';
import type { Vehicle } from '../vehicles/Vehicle';
import { createEnemyController } from '../vehicles/controllers/createEnemyController';
import { createVehicle } from '../vehicles/VehicleFactory';
import type { EnemyDef } from './WaveDef';

/** A squad comes out in ranks this many men wide, this far apart (u) across and deep (P2b). */
const RANK = { width: 3, spacing: 1.6 } as const;
/** Ranks tried before giving up on room for everyone; the rest stand with the first. */
const MOST_RANKS = 8;

/**
 * Builds one enemy at `transform`: a vehicle, or every soldier of a squad,
 * abreast in ranks (P2b): the first in the middle of the rank at
 * `transform`, the others out to either side and in ranks ahead of it, each
 * where `isOpen` says a man can stand. One burst can't drop them all.
 * `faction` 'player' makes them allies (the AI fights whoever is of the other side).
 */
export function placeEnemy(
  enemy: Omit<EnemyDef, 'threat'>,
  transform: Transform,
  isOpen: (point: Vec2) => boolean = () => true,
  faction: Faction = 'insurgent',
): Vehicle[] {
  const { vehicle, ai, followers = [] } = enemy;
  const members = [{ vehicle, ai, team: enemy.team }, ...followers];
  const squad = squadOf(members);
  const places = followers.length === 0 ? [transform.position] : ranks(transform, isOpen);
  return members.map((soldier, i) =>
    createVehicle(soldier.vehicle, {
      transform: { position: places[i] ?? transform.position, heading: transform.heading },
      faction,
      controller: createEnemyController(soldier.ai, squad, soldier.team),
    }),
  );
}

/**
 * Places in ranks from `transform`'s position forward along its heading (a
 * gate's slot is near the wall, so the ranks go into the arena): middle
 * first, then out to either side; every other rank one man narrower, so it
 * sits in the gaps of the last. The first place is always kept; others with
 * no room are skipped.
 */
function ranks({ position, heading }: Transform, isOpen: (point: Vec2) => boolean): Vec2[] {
  const ahead = Vec2.fromHeading(heading).scale(RANK.spacing);
  const across = Vec2.fromHeading(heading + Math.PI / 2).scale(RANK.spacing);
  const places: Vec2[] = [position];
  for (let rank = 0; rank < MOST_RANKS; rank++) {
    const width = rank % 2 === 0 ? RANK.width : RANK.width - 1;
    for (const step of outward(width)) {
      const place = position.add(ahead.scale(rank)).add(across.scale(step));
      if ((rank > 0 || step !== 0) && isOpen(place)) {
        places.push(place);
      }
    }
  }
  return places;
}

/** Steps across a rank `width` places wide, middle first: 0, -1, 1 for three; -0.5, 0.5 for two. */
function outward(width: number): number[] {
  const steps = Array.from({ length: width }, (_, i) => i - (width - 1) / 2);
  return steps.sort((a, b) => Math.abs(a) - Math.abs(b));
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
