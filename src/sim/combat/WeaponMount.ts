import { clamp } from '../core/scalar';
import type { Vec2 } from '../core/Vec2';
import type { HardpointDef } from '../vehicles/VehicleDef';
import { Painter } from './Painter';
import type { Reactor } from '../vehicles/Reactor';
import { Weapon } from './Weapon';
import type { WeaponDef } from './WeaponDef';

/** How fast a gun with `HardpointDef.convergeFrom` turns on its arm (rad/s): quick, but never a jump. */
const SWING_RATE = 3;

/** A shot a vehicle fired this tick: where it leaves the muzzle and which way it goes. */
export interface Shot {
  readonly mount: WeaponMount;
  /** Muzzle position on the ground plane. */
  readonly origin: Vec2;
  /** Travel heading, spread included. */
  readonly heading: number;
}

/**
 * A weapon fitted to a hardpoint (architecture.md §3, M3 plan D14). The
 * hardpoint says where and which trigger; the weapon brings its barrel and
 * muzzles. Together they give the muzzle position: the single source of truth
 * for where shells start, what the barrel collides with, and how long it is
 * drawn.
 */
export class WeaponMount {
  readonly weapon: Weapon;
  /** A swarm launcher's target painting (`WeaponDef.paint`); undefined for other weapons. */
  readonly painter: Painter | undefined;
  private clear = 1;
  private previousClear = 1;
  private swung = 0;
  private previousSwung = 0;
  private muzzleIndex = 0;
  /** Seconds the vehicle has been slower than this weapon's `stationary.maxSpeed`. */
  private stillFor = 0;

  constructor(
    readonly hardpoint: HardpointDef,
    weaponDef: WeaponDef,
    /** The vehicle's energy pool, for energy weapons. */
    reactor?: Reactor,
  ) {
    this.weapon = new Weapon(weaponDef, reactor);

    this.painter = weaponDef.paint === undefined ? undefined : new Painter(weaponDef.paint);
  }

  /**
   * The muzzle the next shot leaves from, in the hardpoint's frame (forward
   * along the turret or hull, right across it). Twin guns alternate muzzles.
   */
  get muzzleOffset(): { readonly forward: number; readonly right: number } {
    const { at } = this.hardpoint;
    const { barrel, muzzles } = this.weapon.def;
    const muzzle = muzzles[this.muzzleIndex % muzzles.length];
    return { forward: at.forward + barrel.length, right: at.right + (muzzle?.right ?? 0) };
  }

  /** After a shot: the next one leaves from the next muzzle (twin guns). */
  advanceMuzzle(): void {
    this.muzzleIndex = (this.muzzleIndex + 1) % this.weapon.def.muzzles.length;
  }

  /**
   * 0..1: how much of the line from the frame's origin to the muzzle is
   * unobstructed this tick (1 = clear). Shots start at the clear point (M3-7).
   */
  get clearance(): number {
    return this.clear;
  }

  /** Clearance at the end of the previous tick, for render interpolation. */
  get previousClearance(): number {
    return this.previousClear;
  }

  setClearance(fraction: number): void {
    this.clear = Math.min(1, Math.max(0, fraction));
  }

  /** Called with the vehicle's `saveTransform` at the start of each tick. */
  savePose(): void {
    this.previousClear = this.clear;
    this.previousSwung = this.swung;
  }

  /** How far (rad, positive = right) the gun is turned from its frame's facing (P48). */
  get swing(): number {
    return this.swung;
  }

  /** `swing` at the end of the previous tick, for render interpolation. */
  get previousSwing(): number {
    return this.previousSwung;
  }

  /**
   * Turns the gun in toward a point `distance` u straight ahead of the turret's
   * pivot, so guns on both sides meet there, or at `convergeFrom` if that's nearer.
   * It is the line of its muzzles that meets there: a soldier's gun is held to
   * one side of his hardpoint (P1); a twin gun's two sit either side of it.
   */
  swingToward(distance: number, dt: number): void {
    const { convergeFrom, at } = this.hardpoint;
    if (convergeFrom === undefined) {
      return;
    }
    const ahead = Math.max(distance, convergeFrom) - at.forward;
    const wanted = Math.atan2(-(at.right + middleOf(this.weapon.def.muzzles)), ahead);
    const step = SWING_RATE * dt;
    this.swung += clamp(wanted - this.swung, -step, step);
  }

  /** Once per tick with the vehicle's speed (u/s): how long it has been still enough for this weapon. */
  updatePlanted(speed: number, dt: number): void {
    const stationary = this.weapon.def.stationary;
    this.stillFor =
      stationary !== undefined && speed < stationary.maxSpeed ? this.stillFor + dt : 0;
  }

  /** Whether this weapon may fire now: always, unless it needs the vehicle planted (`stationary`). */
  get planted(): boolean {
    const stationary = this.weapon.def.stationary;
    return stationary === undefined || this.stillFor + 1e-9 >= stationary.settleTime;
  }

  snapshot(): Readonly<Record<string, number>>[] {
    return [
      ...this.weapon.snapshot(),
      {
        clearance: this.clear,
        muzzle: this.muzzleIndex,
        stillFor: this.stillFor,
        swing: this.swung,
      },
      ...(this.painter === undefined ? [] : [this.painter.snapshot()]),
    ];
  }
}

/** How far right (u) of its hardpoint a weapon's muzzles are, on average. */
function middleOf(muzzles: WeaponDef['muzzles']): number {
  if (muzzles.length === 0) {
    return 0;
  }
  return muzzles.reduce((sum, { right }) => sum + right, 0) / muzzles.length;
}
