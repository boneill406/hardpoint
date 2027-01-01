import { angleDelta } from '../sim/core/angles';
import type { EntityId } from '../sim/core/Entity';
import { Vec2 } from '../sim/core/Vec2';
import type { FlightArc } from '../sim/combat/landing';
import type { WeaponSlot } from '../sim/vehicles/VehicleDef';
import { LobLock, type LobLockDef, type LobTarget } from './LobLock';

/** Tuning for lobbing in the chase and first-person views (`LOB_AIM` in bindings.ts). */
export interface LobAimDef extends LobLockDef {
  /** A shot waits for the turret to point this near (rad) to where it should go... */
  readonly aligned: number;
  /** ...but never longer than this (s). */
  readonly patience: number;
}

/** A fitted weapon, as the aim needs it: `arc` for a lobbed one. */
export interface LobbingWeapon {
  readonly slot: WeaponSlot;
  readonly arc: FlightArc | undefined;
}

/** One frame of looking around with a lobbed weapon fitted. */
export interface LobAimFrame {
  readonly heading: number;
  /** Where the turret turns about, and which way it points now. */
  readonly from: Vec2;
  readonly turretHeading: number;
  /** Where a shot goes with nobody to lock onto: the distance set by hand. */
  readonly byHand: Vec2;
  readonly weapons: readonly LobbingWeapon[];
  readonly held: Readonly<Record<WeaponSlot, boolean>>;
  /** Enemies it may lock onto; none with aim assist off. */
  readonly targets: readonly LobTarget[];
  readonly stopAt?: (target: LobTarget, to: Vec2) => Vec2;
}

export interface LobAimed {
  /** Where the turret should aim. */
  readonly point: Vec2;
  /** The lobbed weapon being aimed. */
  readonly slot: WeaponSlot;
  readonly locked: EntityId | undefined;
  /** The triggers as they go to the tank. */
  readonly fire: Readonly<Record<WeaponSlot, boolean>>;
}

/**
 * Aims the whole turret when one of its weapons is lobbed (chase and
 * first-person views). The guns share one turret, so a lob's lead and a
 * straight gun's crosshair can't both be had: a lobbed main gun leads its
 * locked target unless only a straight gun is firing, and a lobbed second
 * weapon turns the turret to it just while you press its trigger, the shot
 * waiting the moment that takes. Otherwise only the distance is set for you.
 */
export class LobAim {
  private readonly lock: LobLock;
  /** How long each pressed trigger has waited for the turret; absent once its shot is let go. */
  private readonly waiting = new Map<WeaponSlot, number>();
  private readonly before = new Set<WeaponSlot>();

  constructor(private readonly def: LobAimDef) {
    this.lock = new LobLock(def);
  }

  /** Undefined with nothing lobbed fitted. */
  update(frame: LobAimFrame, seconds: number): LobAimed | undefined {
    const { heading, from, weapons, held, targets } = frame;
    const lobbed = weapons.filter((weapon) => weapon.arc !== undefined);
    const wanted = (slot: WeaponSlot): boolean => held[slot] || this.waiting.has(slot);
    const weapon = lobbed.find(({ slot }) => wanted(slot)) ?? lobbed[0];
    if (weapon?.arc === undefined) {
      return undefined;
    }
    const lead = this.lock.update(heading, from, targets, weapon.arc, seconds, frame.stopAt);
    const pressing = wanted(weapon.slot);
    const straightFiring = weapons.some(({ slot, arc }) => arc === undefined && held[slot]);
    const leads = pressing || (weapon.slot === 'primary' && !straightFiring);
    const point =
      lead === undefined
        ? frame.byHand
        : leads
          ? lead.point
          : from.add(Vec2.fromHeading(heading).scale(lead.point.distanceTo(from)));
    const off = Math.abs(angleDelta(frame.turretHeading, point.sub(from).heading()));
    const aligned = lead === undefined || off <= this.def.aligned;
    const fire = { ...held };
    for (const { slot } of lobbed) {
      fire[slot] = this.release(slot, held[slot], aligned, seconds);
    }
    return { point, slot: weapon.slot, locked: lead?.id, fire };
  }

  /** Whether `slot` fires now: a fresh press waits until the turret is on it, even if let go meanwhile. */
  private release(slot: WeaponSlot, held: boolean, aligned: boolean, seconds: number): boolean {
    const fresh = held && !this.before.has(slot);
    if (held) {
      this.before.add(slot);
    } else {
      this.before.delete(slot);
    }
    const waited = this.waiting.get(slot) ?? (fresh ? 0 : undefined);
    if (waited === undefined) {
      return held;
    }
    if (aligned || waited >= this.def.patience) {
      this.waiting.delete(slot);
      return true;
    }
    this.waiting.set(slot, waited + seconds);
    return false;
  }
}
