import type { ScreenXY } from './edgeArrow';

/**
 * Where the controller crosshair goes on screen (M5-8): at `to` (what the aim
 * line hits) if that's inside the view less `margin`; otherwise where the line
 * from `from` (the tank, on screen) to `to` leaves that inset rectangle, so
 * the reticle stops at the edge of the screen along your aim.
 */
export function clipToView(
  from: ScreenXY,
  to: ScreenXY,
  width: number,
  height: number,
  margin: number,
): ScreenXY {
  const minX = margin;
  const maxX = width - margin;
  const minY = margin;
  const maxY = height - margin;
  if (to.x >= minX && to.x <= maxX && to.y >= minY && to.y <= maxY) {
    return to;
  }
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  // The largest t in [0, 1] keeping from + t·(to − from) inside the rectangle.
  let t = 1;
  if (dx > 0) t = Math.min(t, (maxX - from.x) / dx);
  if (dx < 0) t = Math.min(t, (minX - from.x) / dx);
  if (dy > 0) t = Math.min(t, (maxY - from.y) / dy);
  if (dy < 0) t = Math.min(t, (minY - from.y) / dy);
  t = Math.max(0, t);
  return { x: from.x + dx * t, y: from.y + dy * t };
}
