import { SLUG_TRAIL, type LightTrailDef } from './effects';

/** How one piece of a slug's trail looks at a given age. */
export interface SlugTrailLook {
  /** 0 … 1 brightness (additive); 0 once it has faded out. */
  readonly opacity: number;
  /** × the trail's width. */
  readonly width: number;
  readonly colour: readonly [number, number, number];
}

/**
 * A slug trail piece `age` s after it was laid (walker spike): full brightness
 * and width for `hold`, then dimming, narrowing and cooling from cyan to deep
 * blue over `fade`. Pure, so the timing is unit-tested.
 */
export function slugTrailLook(age: number, def: LightTrailDef = SLUG_TRAIL): SlugTrailLook {
  const t = Math.min(1, Math.max(0, (age - def.hold) / def.fade));
  const { start, end } = def.colour;
  return {
    opacity: def.opacity * (1 - t),
    width: 1 + (def.endWidth - 1) * t,
    colour: [
      start[0] + (end[0] - start[0]) * t,
      start[1] + (end[1] - start[1]) * t,
      start[2] + (end[2] - start[2]) * t,
    ],
  };
}
