import type { Faction } from '../vehicles/Faction';
import type { EntityId, EntitySnapshot } from '../core/Entity';
import { Entity } from '../core/Entity';
import { Vec2 } from '../core/Vec2';
import { arcHeight } from './landing';
import { angleDelta, wrapAngle } from '../core/angles';
import type { CastHit } from '../physics/PhysicsWorld';
import type { WeaponDef } from './WeaponDef';
import type { WeaponSlot } from '../vehicles/VehicleDef';

/** Sweeps the projectile's circle along a path segment; supplied by the Simulation. */
export type SweepCast = (from: Vec2, to: Vec2, radius: number) => CastHit | undefined;

/** What happened to a projectile this tick. */
export type ProjectileStep =
  | { readonly kind: 'flying' }
  | { readonly kind: 'hit'; readonly hit: CastHit }
  /**
   * A rolling grenade ran into something and stopped at it: the simulation
   * sets it off if that's a vehicle, otherwise calls `bounce`.
   */
  | { readonly kind: 'touched'; readonly hit: CastHit }
  /** A grenade's fuse ran out, or its trigger was let go: it goes off where it is. */
  | { readonly kind: 'detonated' }
  /** The tick after a hit: it has been drawn at the impact point and can go. */
  | { readonly kind: 'spent' }
  | { readonly kind: 'expired' };

export interface ProjectileSnapshot extends EntitySnapshot {
  readonly vx: number;
  readonly vz: number;
  readonly age: number;
  readonly impacted: number;
  readonly damageScale: number;
  readonly piercesLeft: number;
}

const TIME_EPSILON = 1e-9;

/** A lobbed shot's launch (`WeaponDef.projectile.arc`): where it lands, and which trigger fired it (a grenade's fuse follows it). */
export interface ArcLaunch {
  readonly landing: Vec2;
  readonly trigger: WeaponSlot;
  /** Seconds in the air (from range, and cut short if cover stopped it). */
  readonly flightTime: number;
  /** The arc's extra height at mid-flight (u): `arc.apex`, or more at longer range with `apexAtMax`. */
  readonly apex: number;
  /** Set when cover stopped it: the face it came down against; a grenade bounces back off it. */
  readonly rebound?: Vec2;
}

/** What the simulation knows about a shot at firing, beyond where and which way. */
export interface ProjectileLaunch {
  readonly side?: Faction;
  readonly arc?: ArcLaunch;
  readonly burst?: number;
  readonly trigger?: WeaponSlot;
  /** What a homing rocket chases (`projectile.homing`): a tank the launcher painted. */
  readonly target?: EntityId;
}

/** Grenade state (`WeaponDef.grenade`). */
interface GrenadeState {
  /** Ground velocity once landed, u/s. */
  rolling: Vec2 | undefined;
  /** True until the firing trigger is first let go. */
  held: boolean;
  /** Age when the trigger was let go (tap or hold), once it has been. */
  releasedAt: number | undefined;
}

/**
 * A shell or bullet in flight (architecture.md §3). Moved by the sim, not by
 * physics: each tick it sweeps its circle from where it was to where it will
 * be, so it can't tunnel through thin walls and only hits real shapes (M3
 * plan D4). One class for every weapon and faction; the def says how it flies.
 */
export class Projectile extends Entity {
  private age = 0;
  private impacted = false;
  private readonly grenade: GrenadeState | undefined;
  /** Pierce state (`WeaponDef.pierce`): what it has passed through, and what's left. */
  private readonly passed: EntityId[] = [];
  private piercesLeft: number;
  private scale = 1;
  /** A guided rocket (`projectile.guidance`): true until its trigger is first let go. */
  private guiding: boolean;
  /** A lobbed shot's landing point (`projectile.arc`); the simulation works it out at firing. */
  readonly arc: ArcLaunch | undefined;
  /** A continuous weapon's burst it belongs to (the flame projector's droplets), as on `ShotFired`. */
  readonly burst: number | undefined;
  /** The trigger that fired it: a grenade's fuse and a guided rocket's steering follow it. */
  readonly trigger: WeaponSlot | undefined;
  /** A homing rocket's target (`projectile.homing`), if it has one. */
  readonly target: EntityId | undefined;
  /** Whose shot it is: it passes that side's soldiers, even once its shooter is gone. */
  readonly side: Faction | undefined;

  constructor(
    /** Where it left the muzzle; the view's motion streak never reaches back past it. */
    readonly origin: Vec2,
    heading: number,
    readonly weapon: WeaponDef,
    /** Who fired it: its own body is ignored by the sweep. */
    readonly owner: EntityId,
    launch: ProjectileLaunch = {},
  ) {
    super({ position: origin, heading });
    this.arc = launch.arc;
    this.burst = launch.burst;
    this.trigger = launch.trigger ?? launch.arc?.trigger;
    this.target = launch.target;
    this.side = launch.side;
    this.guiding = weapon.projectile.guidance !== undefined;
    this.grenade =
      weapon.grenade === undefined
        ? undefined
        : { rolling: undefined, held: true, releasedAt: undefined };
    this.piercesLeft = weapon.pierce?.count ?? 0;
  }

  /** × the weapon's damage: 1, falling by the pierce falloff with each thing passed through. */
  get damageScale(): number {
    return this.scale;
  }

  /** Whether it would pass through the next tank or crate it meets. */
  get canPierce(): boolean {
    return this.piercesLeft > 0;
  }

  /** Whether it has already passed through `id` (the sweep ignores it from then on). */
  hasPassed(id: EntityId): boolean {
    return this.passed.includes(id);
  }

  /** It went through a soldier (`WeaponDef.throughInfantry`), and loses nothing by it. */
  passThrough(id: EntityId): void {
    this.passed.push(id);
  }

  /** It went through `id`: one pierce used, and it carries on weaker. */
  pierce(id: EntityId): void {
    this.passed.push(id);
    this.piercesLeft--;
    this.scale *= this.weapon.pierce?.falloff ?? 1;
  }

  /** u/s while flying (or a grenade rolling); zero once it has hit something. */
  get velocity(): Vec2 {
    if (this.impacted) {
      return Vec2.ZERO;
    }
    if (this.grenade?.rolling !== undefined) {
      return this.grenade.rolling;
    }
    const arc = this.weapon.projectile.arc;
    if (arc !== undefined && this.arc !== undefined) {
      // Stopped at the muzzle (barrel against cover): no flight, no speed.
      return this.flightTime > 0
        ? this.arc.landing.sub(this.origin).scale(1 / this.flightTime)
        : Vec2.ZERO;
    }
    return Vec2.fromHeading(this.transform.heading).scale(this.speed);
  }

  /**
   * 0 … 1 through a lobbed shot's flight, while it is in the air; undefined
   * once it has landed, or for a shot that isn't lobbed. The view draws the
   * arc's height from it.
   */
  get arcProgress(): number | undefined {
    const arc = this.weapon.projectile.arc;
    if (arc === undefined || this.grenade?.rolling !== undefined || this.impacted) {
      return undefined;
    }
    return Math.min(1, this.age / this.flightTime);
  }

  /**
   * A lobbed shot's height above the floor (u) while in the air (`arcHeight`,
   * the curve the sim clears cover with); undefined once landed or if not lobbed.
   */
  get airHeight(): number | undefined {
    const progress = this.arcProgress;
    const arc = this.weapon.projectile.arc;
    if (progress === undefined || arc === undefined || this.arc === undefined) {
      return undefined;
    }
    return arcHeight(
      {
        launchHeight: arc.launchHeight,
        landHeight: this.weapon.projectile.radius,
        apex: this.arc.apex,
      },
      progress,
    );
  }

  /** Seconds in the air, as worked out at firing. */
  private get flightTime(): number {
    return this.arc?.flightTime ?? 0;
  }

  /**
   * Current speed: constant, or a rocket's: its launch speed while it coasts
   * (`ignition` s), then accelerating up to `speed`.
   */
  private get speed(): number {
    const { speed, launchSpeed, acceleration, ignition } = this.weapon.projectile;
    if (launchSpeed === undefined) {
      return speed;
    }
    const burning = Math.max(0, this.age - (ignition ?? 0));
    return Math.min(speed, launchSpeed + (acceleration ?? 0) * burning);
  }

  /** Whether a rocket's motor has lit (always true for shells and bullets): the view shows its flame. */
  get motorLit(): boolean {
    const { ignition } = this.weapon.projectile;
    return ignition === undefined || this.age + TIME_EPSILON >= ignition;
  }

  /** True from the tick it hit something until it is removed. */
  get hasImpacted(): boolean {
    return this.impacted;
  }

  /**
   * Advances one tick. On a hit it stops at the impact point and stays there
   * for one more tick before it is `spent`: the renderer draws between the last
   * two ticks, so removing it in the tick it hit would make it vanish short of
   * the surface (up to two ticks of travel, ~2 u for a shell).
   */
  step(
    dt: number,
    cast: SweepCast,
    triggerHeld = false,
    steerToward: Vec2 | undefined = undefined,
  ): ProjectileStep {
    if (this.impacted) {
      return { kind: 'spent' };
    }
    if (this.weapon.projectile.arc !== undefined && this.arc !== undefined) {
      return this.stepLobbed(dt, cast, triggerHeld, this.arc);
    }
    this.steer(dt, triggerHeld, steerToward);
    const { position, heading } = this.transform;
    const target = position.add(this.velocity.scale(dt));
    const hit = cast(position, target, this.weapon.projectile.radius);
    if (hit !== undefined) {
      this.setTransform({ position: position.lerp(target, hit.fraction), heading });
      this.impacted = true;
      return { kind: 'hit', hit };
    }
    this.setTransform({ position: target, heading });
    this.age += dt;
    if (this.age + TIME_EPSILON >= this.weapon.projectile.lifetime) {
      return { kind: 'expired' };
    }
    return { kind: 'flying' };
  }

  /**
   * What it steers toward this tick: the simulation passes its shooter's aim
   * point (a guided rocket still being steered) or its target's position (a
   * homing rocket whose motor has lit). Undefined: it flies straight.
   */
  get steersBy(): 'aim' | 'target' | undefined {
    if (this.weapon.projectile.guidance !== undefined && this.guiding) {
      return 'aim';
    }
    if (this.weapon.projectile.homing !== undefined && this.target !== undefined && this.motorLit) {
      return 'target';
    }
    return undefined;
  }

  /** Whether a guided rocket is still steering (its trigger hasn't been let go yet). */
  get isGuided(): boolean {
    return this.guiding;
  }

  /**
   * Steering, capped at the turn rate. A guided rocket (`projectile.guidance`,
   * the heavy rocket) turns toward its shooter's aim point while the trigger
   * that fired it stays held; let go once and it flies straight for good
   * (Brendan: no re-grab). A homing rocket (`projectile.homing`, the swarm)
   * turns toward its target once its motor lights, harder and harder over
   * `rampSeconds` (`homingTurnRate`). Nothing to steer toward:
   * it holds its heading.
   */
  private steer(dt: number, triggerHeld: boolean, toward: Vec2 | undefined): void {
    const { guidance, homing } = this.weapon.projectile;
    if (guidance !== undefined && this.guiding && !triggerHeld) {
      this.guiding = false;
    }
    const by = this.steersBy;
    const turnRate =
      by === 'aim' ? guidance?.turnRate : by === 'target' ? this.homingTurnRate(homing) : undefined;
    const { position, heading } = this.transform;
    if (turnRate === undefined || toward === undefined || toward.distanceTo(position) < 1e-6) {
      return;
    }
    const wanted = toward.sub(position).heading();
    const maxTurn = turnRate * dt;
    const turn = Math.max(-maxTurn, Math.min(maxTurn, angleDelta(heading, wanted)));
    this.setTransform({ position, heading: wrapAngle(heading + turn) });
  }

  /** A homing rocket's turn rate now: 0 as the motor lights, building to `turnRate` over `rampSeconds`. */
  private homingTurnRate(homing: WeaponDef['projectile']['homing']): number | undefined {
    if (homing === undefined) {
      return undefined;
    }
    const { turnRate, rampSeconds } = homing;
    if (rampSeconds === undefined || rampSeconds <= 0) {
      return turnRate;
    }
    const burning = this.age + TIME_EPSILON - (this.weapon.projectile.ignition ?? 0);
    return turnRate * Math.min(1, Math.max(0, burning) / rampSeconds);
  }

  /**
   * A rolling grenade that ran into cover or a wall (`touched`): it rebounds
   * off the surface, keeping `bounce` of its speed.
   */
  bounce(normal: Vec2): void {
    const grenade = this.grenade;
    const rolling = grenade?.rolling;
    if (grenade === undefined || rolling === undefined || this.weapon.grenade === undefined) {
      return;
    }
    const along = rolling.dot(normal);
    const reflected = along < 0 ? rolling.sub(normal.scale(2 * along)) : rolling;
    grenade.rolling = reflected.scale(this.weapon.grenade.bounce);
  }

  /**
   * A lobbed shot (launchers): flies straight to its landing point in
   * `flightTime`, touching nothing. A grenade then rolls (casting as it goes,
   * so it bounces and finds tanks) until its fuse says it goes off.
   */
  private stepLobbed(
    dt: number,
    cast: SweepCast,
    triggerHeld: boolean,
    launch: ArcLaunch,
  ): ProjectileStep {
    const arc = this.weapon.projectile.arc;
    const grenade = this.grenade;
    if (arc === undefined) {
      return { kind: 'flying' };
    }
    this.age += dt;
    if (grenade !== undefined && this.fuseDone(grenade, triggerHeld)) {
      return { kind: 'detonated' };
    }
    const { heading } = this.transform;
    if (grenade?.rolling === undefined) {
      const t = this.flightTime > 0 ? Math.min(1, this.age / this.flightTime) : 1;
      this.setTransform({ position: this.origin.lerp(launch.landing, t), heading });
      if (t < 1 - TIME_EPSILON) {
        return { kind: 'flying' };
      }
      if (grenade === undefined || this.weapon.grenade === undefined) {
        return { kind: 'expired' }; // a shell that just lands (the mortar's, later) goes off here
      }
      grenade.rolling = this.velocity.scale(this.weapon.grenade.rollFraction);
      if (launch.rebound !== undefined) {
        this.bounce(launch.rebound); // came down against cover: rebound off it
      }
    }
    return this.roll(dt, cast);
  }

  /** One tick of rolling: slows by friction, casting ahead so it stops at whatever it meets. */
  private roll(dt: number, cast: SweepCast): ProjectileStep {
    const grenade = this.grenade;
    const def = this.weapon.grenade;
    if (grenade?.rolling === undefined || def === undefined) {
      return { kind: 'flying' };
    }
    const { position } = this.transform;
    const speed = grenade.rolling.length();
    const slower = Math.max(0, speed - def.rollFriction * dt);
    grenade.rolling = slower === 0 ? Vec2.ZERO : grenade.rolling.scale(slower / speed);
    // Cast even when still, so a tank driving onto a resting grenade sets it off.
    const target = position.add(grenade.rolling.scale(dt));
    const to = target.distanceTo(position) > 1e-6 ? target : position.add(new Vec2(0, 1e-4));
    const hit = cast(position, to, this.weapon.projectile.radius);
    if (hit !== undefined) {
      this.setTransform({
        position: position.lerp(target, hit.fraction),
        heading: this.transform.heading,
      });
      return { kind: 'touched', hit };
    }
    const heading = slower > 0 ? grenade.rolling.heading() : this.transform.heading;
    this.setTransform({ position: target, heading });
    return { kind: 'flying' };
  }

  /**
   * The grenade fuse (Brendan's, after Halo): let go within `tapWindow` and
   * it's a timed grenade (`tapFuse` from firing); hold longer and it goes off
   * when let go, or at `maxFuse`.
   */
  private fuseDone(grenade: GrenadeState, triggerHeld: boolean): boolean {
    const def = this.weapon.grenade;
    if (def === undefined) {
      return false;
    }
    if (grenade.held && !triggerHeld) {
      grenade.held = false;
      grenade.releasedAt = this.age;
    }
    if (grenade.held) {
      return this.age + TIME_EPSILON >= def.maxFuse;
    }
    const tapped = (grenade.releasedAt ?? 0) < def.tapWindow;
    return tapped ? this.age + TIME_EPSILON >= def.tapFuse : true;
  }

  override snapshot(): ProjectileSnapshot {
    const velocity = this.velocity;
    return {
      ...super.snapshot(),
      vx: velocity.x,
      vz: velocity.z,
      age: this.age,
      impacted: this.impacted ? 1 : 0,
      damageScale: this.scale,
      piercesLeft: this.piercesLeft,
    };
  }
}
