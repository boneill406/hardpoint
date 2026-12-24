import type { Vec2 } from '../core/Vec2';
import type { Vehicle } from '../vehicles/Vehicle';
import type { FaceRule, HitZone } from './ArmorDef';
import type { WeaponDef } from './WeaponDef';

/** One hit that dealt damage: what `Simulation` reports as `Hit`. */
export interface DamageResult {
  readonly face: HitZone;
  /** Health actually removed (capped by what was left). */
  readonly damage: number;
  /** What the hit would have removed from a full tank: how hard it struck (wrecks plan W3). */
  readonly force: number;
  readonly healthLeft: number;
  readonly destroyed: boolean;
}

/** A shot meeting a vehicle: its hull or a barrel. */
export interface VehicleHit {
  readonly target: Vehicle;
  readonly weapon: WeaponDef;
  readonly shotHeading: number;
  readonly normal: Vec2;
  readonly part: 'body' | 'barrel';
  /** × the weapon's damage (a slug that has already pierced something); 1 when omitted. */
  readonly scale?: number;
}

/**
 * Turns a hit on a vehicle into damage (architecture.md §5 step 5, GDD §5):
 * `damage = base × armor multiplier(face)`, applied to the target's `Health`.
 * `faceRule` overrides every def's rule (`?armor=`, plan D5); undefined uses each def's own.
 */
export class DamageResolver {
  constructor(private readonly faceRule?: FaceRule) {}

  /** Applies the hit; undefined if the target was already destroyed earlier this tick. */
  resolve(hit: VehicleHit): DamageResult | undefined {
    const { target } = hit;
    if (target.health.depleted) {
      return undefined;
    }
    // A barrel has its own multiplier; a hull hit picks a face by the armor rule.
    const face: HitZone =
      hit.part === 'barrel'
        ? 'barrel'
        : target.armor.faceOf(
            {
              hullHeading: target.transform.heading,
              shotHeading: hit.shotHeading,
              normal: hit.normal,
            },
            this.faceRule,
          );
    const base = hit.weapon.damage * (hit.scale ?? 1);
    const multiplier = hit.weapon.ignoresFaces === true ? 1 : target.armor.multiplier(face);
    const force = base * multiplier;
    const damage = target.health.damage(force);
    return {
      face,
      damage,
      force,
      healthLeft: target.health.current,
      destroyed: target.health.depleted,
    };
  }

  /**
   * Splash from a blast (walker spike): `amount` (already fallen off with
   * distance) as a side hit, ×1.0, since a blast has no single direction.
   * Undefined if the target was already destroyed earlier this tick.
   */
  resolveSplash(target: Vehicle, amount: number): DamageResult | undefined {
    if (target.health.depleted) {
      return undefined;
    }
    const face: HitZone = 'side';
    const force = amount * target.armor.multiplier(face);
    const damage = target.health.damage(force);
    return {
      face,
      damage,
      force,
      healthLeft: target.health.current,
      destroyed: target.health.depleted,
    };
  }
}
