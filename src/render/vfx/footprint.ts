/** A thing's place and heading on the floor, in Babylon's x and z (heading as `rotation.y`). */
export interface Footprint {
  readonly x: number;
  readonly z: number;
  readonly heading: number;
}

/**
 * The point `across` to its right and `along` ahead of a footprint's center:
 * where a piece of a wreck lying at an angle starts from (wrecks plan W4).
 * Heading 0 faces +z, positive turns toward +x (architecture §9).
 */
export function onFootprint(
  place: Footprint,
  across: number,
  along: number,
): { x: number; z: number } {
  const sin = Math.sin(place.heading);
  const cos = Math.cos(place.heading);
  return {
    x: place.x + sin * along + cos * across,
    z: place.z + cos * along - sin * across,
  };
}
