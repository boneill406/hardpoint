/**
 * The toy look (`?look=classic|modern`): the game drawn as plastic toys on a
 * bedroom floor. Classic toys are molded in one flat color a side; modern
 * ones are painted, so they keep the game's colors and textures. Both are
 * plastic. Render only: set once at startup, before anything is drawn, and
 * read by the palettes, the tank parts, the soldiers, the props and the arena.
 */
export type Look = 'game' | 'classic' | 'modern';

export const LOOKS: readonly Look[] = ['game', 'classic', 'modern'];

let look: Look = 'game';

export function isLook(name: string): name is Look {
  return (LOOKS as readonly string[]).includes(name);
}

export function setLook(chosen: Look): void {
  look = chosen;
}

/** Either toy look: plastic, on the bedroom floor. */
export function isToyLook(): boolean {
  return look !== 'game';
}

/** Classic toys: one flat color a side, no paint or textures. */
export function isMoldedLook(): boolean {
  return look === 'classic';
}
