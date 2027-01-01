/**
 * Everything that changes on a small or touch screen, in one sheet (mobile
 * plan): each component keeps its own desktop styles, and this lays them out
 * again. `body.touch` marks a phone or tablet; the height query, any window
 * too short for the desktop sizes. `!important` is only for styles that a
 * component sets on the element itself.
 */
const CSS = `
body.touch { position: fixed; inset: 0; overscroll-behavior: none; touch-action: manipulation;
  user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
body.touch .dev-tab, body.touch .test-tab, body.touch .fps, body.touch .key-hint { display: none; }
body.touch .menu { padding-left: max(16px, env(safe-area-inset-left)); padding-right: max(16px, env(safe-area-inset-right));
  padding-bottom: max(10px, env(safe-area-inset-bottom)); touch-action: pan-y; -webkit-overflow-scrolling: touch; }
body.touch .menu.side { padding-left: max(28px, calc(env(safe-area-inset-left) + 12px)); }
body.touch .menu-tables { touch-action: pan-y; }
/* Anywhere on a choice steps on; the back arrow needs room for a thumb. */
body.touch .menu-choice > :nth-child(2) { padding: 12px 18px; margin: -12px -18px; z-index: 1; }
body.touch .checkpoint button { padding: 12px 18px; }
body.touch .hud { left: max(12px, env(safe-area-inset-left)); top: max(10px, env(safe-area-inset-top)); bottom: auto;
  width: 168px; padding: 7px 10px; }
/* The crosshair has each weapon's gauge; the panel keeps the wave, your armor and your team. */
body.touch .hud-row.hud-weapon { display: none; }
body.touch .hud-row + .hud-row { margin-top: 5px; }
body.touch .hud-run { margin-bottom: 5px; padding-bottom: 5px; }
body.touch .hud-team { margin-top: 6px; padding-top: 5px; }
body.touch .hull-compass { left: calc(max(12px, env(safe-area-inset-left)) + 200px) !important;
  top: max(10px, env(safe-area-inset-top)); bottom: auto !important; }
/* Under a menu there is no room for both. */
body.touch:has(.menu:not([hidden])) :is(.hud, .hull-compass, .room-map) { visibility: hidden; }
body.touch .hull-compass svg { width: 66px; height: 66px; }
body.touch .room-map { left: auto !important; right: calc(124px + env(safe-area-inset-right)); top: max(10px, env(safe-area-inset-top)) !important;
  transform: scale(0.7); transform-origin: top right; }

@media (max-height: 500px) {
  body .menu { gap: 8px; padding-top: 10px; padding-bottom: 10px; font-size: 13px; letter-spacing: 0.05em; }
  body .menu-title { font-size: 26px; margin-bottom: 0; }
  body .menu-items { gap: 6px; margin-top: 2px; }
  body .menu-item { padding: 9px 16px; }
  body .menu-card { padding: 6px; }
  /* The main menu has more rows than a phone is tall: in two columns, as the pad's down still goes down. */
  body .menu.side .menu-items:not(:has(.menu-choice)) { display: grid; grid-template-rows: repeat(4, auto);
    grid-auto-flow: column; grid-auto-columns: minmax(170px, auto); gap: 8px; }
  body .menu.side .menu-choice { padding: 8px 12px; }
  body:has(.crosshair-panel:not([hidden])) .menu-line { max-width: 300px; text-align: center; }
  body .menu-table { padding: 8px 12px; gap: 4px 18px; margin-top: 2px; }
  /* A page of tables keeps its buttons in a row under them. */
  body .menu-tables ~ .menu-items { flex-direction: row; justify-content: center; }
  body .menu-tab { padding: 6px 12px; }
  body .menu-body { gap: 12px; }
  body .menu-body .menu-card { width: 112px; font-size: 11px; }
  body .menu-body .menu-card img { width: 92px; height: 50px; }
  body .menu-details { width: 232px; min-height: 0; margin-top: 2px; padding: 10px 12px; font-size: 12px; position: sticky; top: 0; }
  body .menu-details img { height: 84px; margin-bottom: 6px; }
  body .menu-details h3 { font-size: 15px; }
  body .menu-details p { margin-bottom: 6px; }
  body .menu-stat { margin-top: 4px; }
  body .menu-field { font-size: 22px; padding: 8px 0 8px 0.4em; }
  body .banner { font-size: 30px; top: 20%; }
  body .card-pick { top: 14%; padding: 10px 12px; width: max-content; max-width: 94vw; box-sizing: border-box; }
  body .card-pick button { min-height: 92px; width: 160px; }
  body .checkpoint { top: 32%; }
  body .weapon-picker, body .crosshair-panel { max-height: calc(100dvh - 24px); right: max(12px, env(safe-area-inset-right)); }
}

.turn-phone { display: none; }
@media (orientation: portrait) {
  body.touch .turn-phone { position: fixed; inset: 0; z-index: 80; display: flex; flex-direction: column; align-items: center;
    justify-content: center; gap: 22px; background: #10110e; color: #f2e6b8; text-align: center;
    font: 600 17px/1.4 ui-monospace, Menlo, monospace; letter-spacing: 0.05em; }
}
`;

const PHONE_ICON =
  '<svg viewBox="0 0 64 64" width="84" height="84" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><rect x="6" y="18" width="52" height="28" rx="5"/><path d="M50 28v8"/></svg>';

/** Puts the small-screen styles in the page, and on a phone the cover that asks for it sideways. */
export function applyPhoneLayout(touch: boolean): void {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  document.body.classList.toggle('touch', touch);
  if (!touch) {
    return;
  }
  const turn = document.createElement('div');
  turn.className = 'turn-phone';
  turn.innerHTML = `${PHONE_ICON}<div>Turn your phone sideways</div>`;
  document.body.append(turn);
  // Safari zooms on a pinch whatever the page asks for.
  document.addEventListener('gesturestart', (event) => event.preventDefault());
}
