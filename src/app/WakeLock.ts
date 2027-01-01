/**
 * Keeps the screen on while you play (mobile plan P9): with a controller
 * nobody touches the phone, and it would dim and lock mid-run. The browser
 * lets go of the lock by itself whenever the page is hidden.
 */
export class WakeLock {
  private lock: WakeLockSentinel | undefined;
  private asking = false;
  /** Refused once (low battery, or a browser that won't): not asked again every frame. */
  private refused = false;

  /** Once a frame: whether the screen should stay on. */
  update(wanted: boolean): void {
    if (!wanted) {
      void this.lock?.release();
      this.lock = undefined;
      this.refused = false; // the next run may ask again
      return;
    }
    const held = this.lock !== undefined && !this.lock.released;
    if (held || this.asking || this.refused || document.hidden || !('wakeLock' in navigator)) {
      return;
    }
    this.asking = true;
    navigator.wakeLock
      .request('screen')
      .then((lock) => {
        this.lock = lock;
      })
      .catch(() => {
        this.refused = true;
      })
      .finally(() => {
        this.asking = false;
      });
  }
}
