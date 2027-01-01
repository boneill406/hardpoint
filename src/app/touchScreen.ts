/** `?touch=`: whether the page plays as a phone does; `auto` asks the browser. */
export const TOUCH_MODES = ['auto', 'on', 'off'] as const;
export type TouchMode = (typeof TOUCH_MODES)[number];

/** A screen used with fingers and nothing else: a phone or tablet, not a laptop that also has a touch screen. */
const FINGERS_ONLY = '(hover: none) and (pointer: coarse)';

/** Whether to lay the game out for fingers. `matches` is `window.matchMedia`, passed in for tests. */
export function usesTouch(
  mode: TouchMode,
  matches: (query: string) => { readonly matches: boolean },
): boolean {
  return mode === 'auto' ? matches(FINGERS_ONLY).matches : mode === 'on';
}

/**
 * Safari on an iPhone, not opened from the Home Screen: its bars take a good
 * part of a sideways screen, and only Add to Home Screen gets rid of them.
 * `standalone` is Safari's own flag, missing everywhere else.
 */
export function inSafariTab(page: object): boolean {
  return 'standalone' in page && page.standalone === false;
}
