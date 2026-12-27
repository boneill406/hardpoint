import type { Entity } from '../../sim/core/Entity';
import { Vehicle } from '../../sim/vehicles/Vehicle';

/**
 * A fingerprint of the world (co-op's drift check, ADR-0010): every entity's
 * id, place and heading, and every vehicle's health, hashed. Two machines
 * that ran the same ticks on the same inputs get the same one; numbers go in
 * exactly, so the smallest drift shows.
 */
export function worldPrint(entities: readonly Entity[]): string {
  let hash = 0x811c9dc5;
  const mix = (text: string): void => {
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
  };
  for (const entity of entities) {
    const { position, heading } = entity.transform;
    mix(`${entity.id}:${position.x}:${position.z}:${heading}`);
    if (entity instanceof Vehicle) {
      mix(`:${entity.health.current}`);
    }
    mix(';');
  }
  return `${entities.length}-${(hash >>> 0).toString(16)}`;
}
