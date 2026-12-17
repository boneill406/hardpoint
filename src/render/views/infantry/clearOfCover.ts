import { Vec2 } from '../../../sim/core/Vec2';

/** Where a line from `from` toward `to` first meets cover, if it does before `to`. */
export type CoverProbe = (from: Vec2, to: Vec2) => Vec2 | undefined;

/** A body part stays this far (u) off cover: about half a limb's thickness. */
const MARGIN = 0.1;
const TRIES = 3;

/**
 * How far to slide a fallen man so no part of him (`parts`, where his head,
 * hands and feet will lie) ends up inside cover. Each part is checked along
 * the line from where he stood, which was clear; the part furthest in is
 * pulled back out first, and then the others again.
 */
export function clearOfCover(stood: Vec2, parts: readonly Vec2[], probe: CoverProbe): Vec2 {
  let shift = Vec2.ZERO;
  for (let attempt = 0; attempt < TRIES; attempt++) {
    let worst: Vec2 | undefined;
    let deepest = 0;
    for (const part of parts) {
      const at = part.add(shift);
      const reach = at.sub(stood);
      const length = reach.length();
      if (length < 1e-3) {
        continue;
      }
      const out = reach.scale((length + MARGIN) / length);
      const hit = probe(stood, stood.add(out));
      const depth = hit === undefined ? 0 : length + MARGIN - stood.distanceTo(hit);
      if (depth > deepest) {
        deepest = depth;
        worst = reach.scale(-depth / length);
      }
    }
    if (worst === undefined) {
      return shift;
    }
    shift = shift.add(worst);
  }
  return shift;
}
