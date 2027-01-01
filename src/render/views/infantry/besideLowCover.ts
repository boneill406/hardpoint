import type { Prop } from '../../../sim/arena/Prop';
import { closestPointOnHull } from '../../../sim/combat/splash';
import type { Vec2 } from '../../../sim/core/Vec2';
import { PROP_HEIGHT } from '../../../sim/defs/arenas';

/** A soldier sees over anything lower than this (u), standing. */
const STANDING_EYES = 1.5;
/** Cover this near (u) is what he is hiding behind. */
const BESIDE = 0.9;

/** Whether cover he'd show over standing up (a crate, barricade or wreck) is right beside `point`. */
export function besideLowCover(point: Vec2, props: readonly Prop[]): boolean {
  return props.some((prop) => {
    const box = { length: prop.size.depth, width: prop.size.width };
    return (
      PROP_HEIGHT[prop.kind] < STANDING_EYES &&
      closestPointOnHull(box, prop.transform, point).distanceTo(point) < BESIDE
    );
  });
}
