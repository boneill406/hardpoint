import { addTotals, NO_STATS, type PlayerStats } from './PlayerStats';

/**
 * What of the match being played is already in the saved stats, so saving it
 * again adds only what is new (L6). Adding to what is saved, never writing
 * over it, lets two open tabs both count. A match that turns out to count for
 * time only (the playtest panel opened half way) takes back what it added.
 */
export class MatchTally {
  private counted: PlayerStats = NO_STATS;

  /** `saved` brought up to date with the match as it stands now. */
  save(saved: PlayerStats, match: PlayerStats): PlayerStats {
    const next = addTotals(addTotals(saved, match), this.counted, -1);
    this.counted = match;
    return next;
  }
}
