import type { ScreenXY } from './edgeArrow';

/** A screen rectangle in CSS px (a `DOMRect`'s edges). */
export interface ScreenRect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** Whether `rect` covers any of the circle of radius `reach` around `point`. Pure, tested. */
export function coversPoint(rect: ScreenRect, point: ScreenXY, reach: number): boolean {
  const nearestX = Math.min(rect.right, Math.max(rect.left, point.x));
  const nearestY = Math.min(rect.bottom, Math.max(rect.top, point.y));
  return Math.hypot(point.x - nearestX, point.y - nearestY) <= reach;
}
