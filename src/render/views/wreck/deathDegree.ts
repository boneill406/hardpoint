import type { WreckDeath } from '../../../sim/arena/Prop';

/** How hard a tank or Humvee died (wrecks plan W3): how mangled its wreck is. */
export type DeathDegree = 'knockedOut' | 'brewedUp' | 'blownApart';

/**
 * Where the degrees start: the killing hit's force over the vehicle's full
 * health, plus `blast` for a weapon that explodes (wrecks plan W3 table).
 */
export const DEATH_DEGREES = { blast: 0.3, brewedUp: 0.15, blownApart: 0.5 } as const;

/**
 * The killing hit's score, by the plan's table: a machine gun's last round on
 * a light tank is 0.03 (knocked out), the light cannon on it 0.42 (brewed
 * up), the heavy cannon 0.92 (blown apart).
 */
export function deathScore(death: WreckDeath, health: number): number {
  const share = health > 0 ? death.force / health : 0;
  return share + (death.blast ? DEATH_DEGREES.blast : 0);
}

/** The degree the killing hit earns. */
export function deathDegree(death: WreckDeath, health: number): DeathDegree {
  const score = deathScore(death, health);
  if (score >= DEATH_DEGREES.blownApart) {
    return 'blownApart';
  }
  return score >= DEATH_DEGREES.brewedUp ? 'brewedUp' : 'knockedOut';
}
