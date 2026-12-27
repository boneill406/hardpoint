import { stopAtHulls } from './stopAtHulls';
import { ArmorProfile } from '../combat/ArmorProfile';
import { Health } from '../combat/Health';
import { WeaponMount, type Shot } from '../combat/WeaponMount';
import { wrapAngle } from '../core/angles';
import { Entity, type EntitySnapshot } from '../core/Entity';
import type { Rng } from '../core/Rng';
import type { Transform } from '../core/Transform';
import { Vec2 } from '../core/Vec2';
import type { BodyState, Segment } from '../physics/PhysicsWorld';
import type { Controller } from './controllers/Controller';
import { PlayerController } from './controllers/PlayerController';
import type { Faction } from './Faction';
import type { Locomotion, LocomotionSnapshot } from './locomotion/Locomotion';
import { Turret, type TurretSnapshot } from './Turret';
import { IDLE_COMMAND, triggerHeld, type VehicleCommand } from './VehicleCommand';
import { Burning } from './Burning';
import { Disabled } from './Disabled';
import { Reactor } from './Reactor';
import { DEFAULT_REACTOR } from '../defs/reactor';
import { Infantry } from './Infantry';
import { Knockback } from './Knockback';
import { Lifetime } from './Lifetime';
import type { VehicleDef } from './VehicleDef';
import type { WeaponDef } from '../combat/WeaponDef';
import type { VehicleView } from './VehicleView';

/** Vehicle state worth comparing in determinism checks, on top of the transform. */
export interface VehicleSnapshot extends EntitySnapshot {
  readonly vx: number;
  readonly vz: number;
  readonly angularVelocity: number;
  readonly locomotion: LocomotionSnapshot;
  readonly turret: TurretSnapshot;
  readonly health: number;
  /** Per weapon mount, each limiter's state. */
  readonly weapons: readonly (readonly Readonly<Record<string, number>>[])[];
  readonly knockback: Readonly<Record<string, number>>;
  readonly burning: Readonly<Record<string, number>>;
  readonly disabled: Readonly<Record<string, number>>;
  readonly reactor: Readonly<Record<string, number>>;
  readonly lifetime: Readonly<Record<string, number>>;
  readonly infantry?: Readonly<Record<string, number>>;
}

/**
 * Any tank (or later, walker) in the world: the player's and the enemies' are
 * the same class with a different def, faction and controller
 * (architecture.md §4). Behavior is composed: `Controller` decides,
 * `Locomotion` turns the decision into velocity.
 *
 * Build one with `createVehicle` (VehicleFactory.ts), not directly.
 */
export class Vehicle extends Entity implements VehicleView {
  /** Aims independently of the hull (stabilized). */
  readonly turret: Turret;
  /** Guns fitted, in hardpoint order; replaced only by `refit`. */
  private mountList: WeaponMount[];
  /** Counts refits, so the physics bridge knows to rebuild its barrels. */
  private refits = 0;
  /** Hit points; at 0 the simulation removes the vehicle (M3-4). */
  readonly health: Health;
  /** Which face a hit counts against, and its multiplier. */
  readonly armor: ArmorProfile;
  private linear = Vec2.ZERO;
  private previousLinear = Vec2.ZERO;
  private angular = 0;
  private readonly knockback = new Knockback();
  /** On fire (flamers); ticked by the simulation. */
  readonly burning = new Burning();
  /** Knocked out by an EMP (walker spike): no firing, turret still. */
  readonly disabled = new Disabled();
  /** The energy pool energy weapons draw on (walker spike; `DEFAULT_REACTOR` unless the def says). */
  readonly reactor: Reactor;
  /** Time left before it shuts down (a deployed sentry); unlimited for tanks. */
  readonly lifetime: Lifetime;
  /** Set if this is a soldier on foot (infantry plan). */
  readonly infantry: Infantry | undefined;
  private activeCommand: VehicleCommand = IDLE_COMMAND;

  constructor(
    transform: Transform,
    readonly def: VehicleDef,
    readonly faction: Faction,
    readonly controller: Controller,
    private readonly locomotion: Locomotion,
  ) {
    super(transform);
    this.turret = new Turret(def.turret, transform.heading);
    this.health = new Health(def.health, def.invincible === true ? 1 : 0);
    this.armor = new ArmorProfile(def.armor);
    this.reactor = new Reactor(def.reactor ?? DEFAULT_REACTOR);
    this.lifetime = new Lifetime(def.lifetime);
    this.infantry = def.infantry === undefined ? undefined : new Infantry(def.infantry);
    this.mountList = def.hardpoints.flatMap((hardpoint) => {
      const weapon = def.loadout[hardpoint.id];
      return weapon === undefined ? [] : [new WeaponMount(hardpoint, weapon, this.reactor)];
    });
  }

  /** The weapons fitted, in hardpoint order (the order they update and fire). */
  get mounts(): readonly WeaponMount[] {
    return this.mountList;
  }

  /** How many times a weapon has been refitted: a change means its barrels may differ. */
  get refitCount(): number {
    return this.refits;
  }

  /**
   * Debug weapon swap (walker spike weapon picker): fits `weapon` to
   * `hardpointId`, replacing what was there, ready to fire. Skips the size
   * check `createVehicle` makes, so any weapon can be tried anywhere. Called
   * only inside a tick (CLAUDE.md rule 3): by `Simulation`, a mode's `Team`
   * (a card) and the sandbox's `PlayerRespawn` on a tank it hasn't added yet.
   * The physics bridge rebuilds the barrels on its next sync (`refitCount`).
   */
  refit(hardpointId: string, weapon: WeaponDef): void {
    const hardpoint = this.def.hardpoints.find((candidate) => candidate.id === hardpointId);
    if (hardpoint === undefined) {
      throw new RangeError(`${this.def.name} has no hardpoint "${hardpointId}"`);
    }
    const mount = new WeaponMount(hardpoint, weapon, this.reactor);
    this.refits += 1;
    this.mountList = [
      ...this.mountList.filter((existing) => existing.hardpoint.id !== hardpointId),
      mount,
    ].sort((a, b) => this.hardpointIndex(a) - this.hardpointIndex(b));
  }

  /**
   * Every weapon fresh: the same ones refitted, so reloads, heat and charges
   * start over (an endless run's checkpoint). The barrels are the same, so
   * the physics bodies need no rebuild.
   */
  rearm(): void {
    const refits = this.refits;
    for (const mount of [...this.mountList]) {
      this.refit(mount.hardpoint.id, mount.weapon.def);
    }
    this.refits = refits;
  }

  private hardpointIndex(mount: WeaponMount): number {
    return this.def.hardpoints.indexOf(mount.hardpoint);
  }

  get flameRange(): number {
    return Math.max(0, ...this.mounts.map((mount) => mount.weapon.def.cone?.range ?? 0));
  }

  get piloted(): boolean {
    return this.controller instanceof PlayerController;
  }

  get pinned(): boolean {
    return this.infantry?.pinned ?? false;
  }

  /** See `VehicleView`: 1 for a gun with no reload. */
  get mainGunReload(): number {
    const reload = this.mountList[0]?.weapon.describe().find((status) => status.kind === 'reload');
    return reload?.kind === 'reload' ? reload.progress : 1;
  }

  get utilityReload(): number {
    const mount = this.mountList.find((candidate) => candidate.hardpoint.trigger === 'utility');
    const reload = mount?.weapon.describe().find((status) => status.kind === 'reload');
    return reload?.kind === 'reload' ? reload.progress : 1;
  }

  get gunSpent(): boolean {
    const gun = this.mountList[0]?.weapon.describe() ?? [];
    return gun.some(
      (status) =>
        (status.kind === 'magazine' && status.reloading) ||
        (status.kind === 'heat' && status.overheated),
    );
  }

  /** World-space velocity, u/s. */
  get linearVelocity(): Vec2 {
    return this.linear;
  }

  /**
   * Velocity at the end of the previous tick. With `linearVelocity` it gives
   * this tick's acceleration, which the render layer uses for hull pitch.
   */
  get previousLinearVelocity(): Vec2 {
    return this.previousLinear;
  }

  /** rad/s; positive turns clockwise seen from above. */
  get angularVelocity(): number {
    return this.angular;
  }

  /** The command this tick's movement and firing follow. */
  get command(): VehicleCommand {
    return this.activeCommand;
  }

  /** Tick phase 1: keeps last tick's velocity alongside last tick's transform. */
  override saveTransform(): void {
    super.saveTransform();
    this.previousLinear = this.linear;
    this.turret.saveHeading();
    for (const mount of this.mounts) {
      mount.savePose();
    }
  }

  /** Tick phase 2: store what the controller decided. */
  applyCommand(command: VehicleCommand): void {
    this.activeCommand = command;
  }

  /** Tick phase 3: let locomotion update velocity toward the command. */
  drive(dt: number): void {
    const velocities = this.locomotion.step(
      this.slowedCommand(),
      {
        heading: this.transform.heading,
        linearVelocity: this.knockback.ownMotion(this.linear),
        angularVelocity: this.angular,
      },
      dt,
    );
    this.linear = velocities.linear.add(this.knockback.step(dt));
    this.angular = velocities.angular;
  }

  /** On foot: what is left of his step with `vehicles` in the way. A leap carries him regardless. */
  stopAtHulls(vehicles: readonly Vehicle[], dt: number): void {
    if (this.infantry !== undefined && !this.isLeaping) {
      this.linear = stopAtHulls(this, this.linear, vehicles, dt);
    }
  }

  /** The command as it reaches the tracks: a pinned soldier stays put; an EMP scales throttle, turn and walking down. */
  private slowedCommand(): VehicleCommand {
    if (this.pinned) {
      return IDLE_COMMAND;
    }
    const factor = this.disabled.speedFactor;
    if (factor === 1) {
      return this.activeCommand;
    }
    const { throttle, turn, move } = this.activeCommand;
    return {
      ...this.activeCommand,
      throttle: throttle * factor,
      turn: turn * factor,
      ...(move === undefined ? {} : { move: move.scale(factor) }),
    };
  }

  /**
   * A heavy hit shoves this vehicle (`WeaponDef.knockback`): `velocity` u/s
   * on top of its own driving, slowing by `deceleration` u/s². Applied from
   * the next tick's drive.
   */
  shove(velocity: Vec2, deceleration: number): void {
    this.knockback.shove(velocity, deceleration);
  }

  /** Still sliding from a shove (a soldier getting out from under a tank). */
  get isLeaping(): boolean {
    return this.knockback.active;
  }

  /**
   * Tick phase 4, after the physics step: take the transform and velocities
   * physics produced. Contacts may have stopped, slid or pushed the vehicle, and
   * locomotion starts the next tick from what really happened.
   */
  syncFromPhysics(state: BodyState): void {
    this.setTransform({
      position: state.transform.position,
      heading: wrapAngle(state.transform.heading),
    });
    this.linear = state.linearVelocity;
    this.angular = state.angularVelocity;
  }

  /**
   * Tick phase 5, after physics: traverse the turret toward the command's aim,
   * measured from the turret's pivot so the gun line passes through the aim point.
   */
  aimTurret(dt: number, canFace?: (heading: number) => boolean): void {
    if (this.disabled.active) {
      return; // an EMP froze it: it holds where it was
    }
    // A spun-up chain gun slows the whole turret: the slowest weapon sets the pace.
    const factor = Math.min(1, ...this.mounts.map((mount) => mount.weapon.traverseFactor()));
    const { aimPoint } = this.activeCommand;
    const pivot = this.turretPivot();
    this.turret.step(aimPoint, pivot, dt, canFace, factor);
    const distance = aimPoint?.distanceTo(pivot);
    // As for the turret, an aim point on top of the vehicle is no aim: the arms hold.
    if (distance !== undefined && distance >= this.def.turret.minAimDistance) {
      for (const mount of this.mounts) {
        mount.swingToward(distance, dt);
      }
    }
  }

  /**
   * The barrel of `mount` as a world-space capsule, from its hardpoint to its
   * muzzle, with the turret at `turretHeading` (default: where it is now).
   * Used to place barrel colliders and to test whether the turret can turn.
   */
  barrelSegment(mount: WeaponMount, turretHeading = this.turret.heading): Segment {
    const frame = mount.hardpoint.on === 'turret' ? turretHeading : this.transform.heading;
    const base = this.mountBase(mount, frame);
    return {
      from: base,
      to: base.add(Vec2.fromHeading(frame + mount.swing).scale(mount.weapon.def.barrel.length)),
      radius: mount.weapon.def.barrel.radius,
    };
  }

  /** Where the turret pivots now: on the hull's centerline, `pivotForward` from its center. */
  turretPivot(): Vec2 {
    const { position, heading } = this.transform;
    return position.add(Vec2.fromHeading(heading).scale(this.def.turret.pivotForward));
  }

  /**
   * Tick phase 6, after the turret has aimed: each weapon's limiters advance,
   * and every weapon whose trigger is held (or whose limiters ask to fire
   * unheld: a charge weapon's release shot and salvo) and whose limiters
   * allow it fires.
   * Spread comes from the simulation's `Rng`, in a fixed order (vehicles in
   * world order, hardpoints in def order), so it replays identically.
   * `mayFire` is asked about a weapon that would fire now; false holds it
   * (walker spike: a sentry deployer with no room), so nothing is spent.
   */
  fireWeapons(dt: number, rng: Rng, mayFire?: (mount: WeaponMount) => boolean): Shot[] {
    const shots: Shot[] = [];
    const silenced = this.disabled.active || this.pinned;
    this.reactor.update(dt);
    for (const mount of this.mounts) {
      // Disabled by an EMP, or pinned: every trigger counts as released.
      const held = !silenced && triggerHeld(this.activeCommand, mount.hardpoint.trigger);
      mount.weapon.update(dt, held);
      mount.updatePlanted(this.linear.length(), dt);
      if (!mount.planted) {
        continue; // a mortar waits until the vehicle has settled
      }
      const unheld = !silenced && mount.weapon.firesUnheld();
      const wants = (held || unheld) && mount.weapon.canFire();
      if (wants && mayFire !== undefined && !mayFire(mount)) {
        continue;
      }
      if (wants && mount.weapon.tryFire()) {
        shots.push({
          mount,
          origin: this.launchPoint(mount),
          heading: this.shotHeading(mount, rng),
        });
        mount.advanceMuzzle();
      }
    }
    return shots;
  }

  /**
   * Where a shot from `mount` starts: the clear muzzle point, or for a weapon
   * thrown from the turret (`launchFrom: 'turret'`, the EMP launcher; Brendan)
   * the turret pivot, whatever hardpoint carries it.
   */
  launchPoint(mount: WeaponMount): Vec2 {
    return mount.weapon.def.launchFrom === 'turret'
      ? this.turretPivot()
      : this.clearMuzzlePosition(mount);
  }

  /** Which way a shot from `mount` leaves: its facing, or the turret's for one thrown from the turret. */
  launchFacing(mount: WeaponMount): number {
    return mount.weapon.def.launchFrom === 'turret' ? this.turret.heading : this.mountFacing(mount);
  }

  /** Where a hardpoint's frame starts: the turret pivot for turret hardpoints, the hull center for hull ones. */
  mountOrigin(mount: WeaponMount): Vec2 {
    return mount.hardpoint.on === 'turret' ? this.turretPivot() : this.transform.position;
  }

  /** Which way the gun on a hardpoint points: with the turret's aim or along the hull, plus its own swing. */
  mountFacing(mount: WeaponMount): number {
    return this.frameHeading(mount) + mount.swing;
  }

  /** Where a hardpoint is: the back end of its gun, which swings about it. */
  mountBase(mount: WeaponMount, frame = this.frameHeading(mount)): Vec2 {
    const { forward, right } = mount.hardpoint.at;
    return offsetBy(this.mountOrigin(mount), frame, forward, right);
  }

  /** The heading a hardpoint's place is measured along: the turret's or the hull's. */
  private frameHeading(mount: WeaponMount): number {
    return mount.hardpoint.on === 'turret' ? this.turret.heading : this.transform.heading;
  }

  /** Where `mount`'s (next) muzzle is now: along the barrel from its hardpoint. */
  muzzlePosition(mount: WeaponMount): Vec2 {
    const { at } = mount.hardpoint;
    const { forward, right } = mount.muzzleOffset;
    return offsetBy(
      this.mountBase(mount),
      this.mountFacing(mount),
      forward - at.forward,
      right - at.right,
    );
  }

  /**
   * Where a shot from `mount` actually starts: the muzzle, or, if the barrel
   * is pressed against something, the point where the origin→muzzle line
   * meets it, so the shot hits that obstacle at once instead of starting
   * inside or behind it (M3-7).
   */
  clearMuzzlePosition(mount: WeaponMount): Vec2 {
    return this.mountOrigin(mount).lerp(this.muzzlePosition(mount), mount.clearance);
  }

  private shotHeading(mount: WeaponMount, rng: Rng): number {
    const spread = mount.weapon.spread() * this.runningSpread();
    // No draw for accurate weapons, so adding the cannon doesn't shift everyone else's spread.
    const offset = spread > 0 ? rng.range(-spread / 2, spread / 2) : 0;
    return wrapAngle(this.launchFacing(mount) + offset);
  }

  /** A soldier shooting on the run sprays wider (P2c); anyone else, or standing, as his gun does. */
  private runningSpread(): number {
    const moving = this.infantry?.def.movingSpread;
    return moving !== undefined && this.linearVelocity.length() > moving.above ? moving.times : 1;
  }

  override snapshot(): VehicleSnapshot {
    return {
      ...super.snapshot(),
      vx: this.linear.x,
      vz: this.linear.z,
      angularVelocity: this.angular,
      locomotion: this.locomotion.snapshot(),
      turret: this.turret.snapshot(),
      health: this.health.current,
      weapons: this.mounts.map((mount) => mount.snapshot()),
      knockback: this.knockback.snapshot(),
      burning: this.burning.snapshot(),
      disabled: this.disabled.snapshot(),
      reactor: this.reactor.snapshot(),
      lifetime: this.lifetime.snapshot(),
      ...(this.infantry === undefined ? {} : { infantry: this.infantry.snapshot() }),
    };
  }
}

/** The point `forward` u along `heading` from `from` and `right` u to its right. */
function offsetBy(from: Vec2, heading: number, forward: number, right: number): Vec2 {
  return from
    .add(Vec2.fromHeading(heading).scale(forward))
    .add(Vec2.fromHeading(heading + Math.PI / 2).scale(right));
}
