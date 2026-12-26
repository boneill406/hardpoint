/**
 * Spike (toy mode, `?look=toy`): the game drawn as plastic toys on a bedroom
 * floor. Render only: set once at startup, before anything is drawn, and
 * read by the palettes, the tank parts, the soldiers, the props and the arena.
 */
let on = false;

export function setToyLook(toy: boolean): void {
  on = toy;
}

export function isToyLook(): boolean {
  return on;
}
