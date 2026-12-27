/** One member of a unit still standing, as the HUD reads it. */
export interface TeamMember {
  readonly current: number;
  readonly max: number;
}

/** A partner's tank or an allied unit: what it's called, how many it had, who's still up. */
export interface TeamUnit {
  readonly label: string;
  /** How many it came with: 1 for a tank, the squad's number of men. */
  readonly size: number;
  readonly alive: readonly TeamMember[];
}

/** One line of the HUD's team list. */
export interface TeamRow {
  readonly label: string;
  /** 0 … 1: its health left, a squad's counting the men it has lost as empty. */
  readonly fraction: number;
  /** Armor for a tank (`42 / 60`), men left for a squad (`3 / 5 men`), or `down`. */
  readonly value: string;
  readonly down: boolean;
}

/**
 * The team list's lines (Brendan, 2026-12-26: "see on the hud p2's health and
 * the health of my allies"): pure, so it is tested without a DOM. A squad's
 * bar is its men's health over what the whole squad had, each man lost
 * counted at the average of those standing.
 */
export function teamRows(units: readonly TeamUnit[]): TeamRow[] {
  return units.map(({ label, size, alive }) => {
    if (alive.length === 0) {
      return { label, fraction: 0, value: 'down', down: true };
    }
    const current = alive.reduce((sum, member) => sum + member.current, 0);
    const max = alive.reduce((sum, member) => sum + member.max, 0);
    const fraction = Math.min(1, Math.max(0, current / ((max / alive.length) * size)));
    const value =
      size === 1 ? `${Math.ceil(current)} / ${Math.round(max)}` : `${alive.length} / ${size} men`;
    return { label, fraction, value, down: false };
  });
}
