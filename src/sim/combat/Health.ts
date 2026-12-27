/**
 * A vehicle's hit points (GDD calls them "armor"). Kept separate from
 * `ArmorProfile` so repairs between waves (M5) and the HUD only touch this.
 */
export class Health {
  private value: number;
  private most: number;

  /**
   * `lowest`: what hits can bring it down to; 1 for an invincible vehicle
   * (`VehicleDef.invincible`, playtesting), which takes every hit but never
   * reaches 0.
   */
  constructor(
    max: number,
    private lowest = 0,
  ) {
    if (!(max > 0)) {
      throw new RangeError(`Health needs a positive max, got ${max}`);
    }
    this.most = max;
    this.value = max;
  }

  get max(): number {
    return this.most;
  }

  /**
   * Raises the max by `amount` and the health with it (the campaign's armor
   * cards): what is missing stays missing.
   */
  grow(amount: number): void {
    if (!(amount > 0) || this.depleted) {
      return;
    }
    this.most += amount;
    this.value += amount;
  }

  get current(): number {
    return this.value;
  }

  /** What hits can bring it down to: 0, or 1 while invincible. */
  get floor(): number {
    return this.lowest;
  }

  /** Invincible from now on (1) or not (0): the playtest panel's toggle (`TestBench`). */
  set floor(lowest: number) {
    this.lowest = lowest;
  }

  /** True at 0: the vehicle is destroyed. */
  get depleted(): boolean {
    return this.value <= 0;
  }

  /**
   * Adds `amount` back (never above max) and returns how much was actually
   * gained: the between-wave repair (GDD §4). A destroyed vehicle can't be
   * repaired; it is already out of the world.
   */
  repair(amount: number): number {
    if (this.depleted) {
      return 0;
    }
    const gained = Math.min(this.max - this.value, Math.max(0, amount));
    this.value += gained;
    return gained;
  }

  /** Removes `amount` (never below 0, or its `lowest`) and returns how much was actually lost. */
  damage(amount: number): number {
    const lost = Math.max(0, Math.min(this.value - this.lowest, amount));
    this.value -= lost;
    return lost;
  }
}
