import {
  Color3,
  Constants,
  MeshBuilder,
  StandardMaterial,
  TransformNode,
  VertexBuffer,
} from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import type { Projectile } from '../../sim/combat/Projectile';
import type { WeaponDef } from '../../sim/combat/WeaponDef';
import type { Transform } from '../../sim/core/Transform';
import { Vec2 } from '../../sim/core/Vec2';
import { RENDER_GROUP } from '../renderGroups';
import { toBabylonPosition, toBabylonRotationY } from '../coords';
import type { EntityView } from './EntityView';
import { visualScaleOf } from '../vfx/effects';
import { MUZZLE_EASE, muzzleExit, straightExit, type MuzzlePose } from './muzzlePose';

type Look = WeaponDef['projectile']['look'];

/**
 * Height (u) each kind of shot flies at: its barrel's height on the primitive
 * tank (cannon 0.87, the lower coaxial MG 0.82). Cosmetic; the sim is planar.
 */
export const FLIGHT_HEIGHT: Readonly<Record<Look, number>> = {
  shell: 0.87,
  tracer: 0.82,
  // The walker's arm guns (walker spike, T-128).
  missile: 0.85,
  // Leaves the tube at gun height; `GRENADE` draws the arc down to the floor.
  grenade: 0.85,
  // The gauss gun's barrel, on the main gun's hardpoint.
  slug: 0.87,
  // The railgun: hitscan, drawn as a beam (`BeamFired`), not as a projectile.
  rail: 0.87,
  // The flamethrower's nozzle: its stream is drawn from `ShotFired`, never as a projectile.
  flame: 0.87,
  // The flame projector's droplets fly on their arc (`Projectile.airHeight`), drawn by `Vfx.scatter`.
  fuel: 0.85,
  // The laser's emitter, on the main gun's hardpoint: drawn by `LaserBeams`, never as a projectile.
  laser: 0.87,
  // The plasma caster's emitter, on the main gun's hardpoint.
  plasma: 0.87,
  // A mine lies on the floor: `MineView`, never a projectile.
  mine: 0.05,
  // A smoke launcher fires nothing: the screen is `Vfx.smokeScreens`.
  smoke: 0.05,
  sentry: 0.05,
  barricade: 0.05,
  // Thrown from the rear deck; drawn on its arc like a grenade.
  emp: 0.6,
};

/** Shell proportions after the prototype's (body, pointed nose, driving band), in u. */
const SHELL = { diameter: 0.12, body: 0.24, nose: 0.12, band: 0.04 };
/** The MG tracer: a thin self-lit rod. */
const TRACER = { width: 0.035, length: 0.35 };
/**
 * A gauss slug (walker spike): a white-hot core inside a blue glow, both
 * self-lit so bloom picks them up. Its trail of light is `SlugTrails`.
 */
const SLUG = { core: 0.022, glow: 0.05, length: 0.5 };
/** A missile (walker spike): slim dark body, pointed nose, bright exhaust at the tail. */
const MISSILE = { diameter: 0.09, body: 0.32, nose: 0.1, flame: 0.14 };
/**
 * A grenade (launchers): a small dark ball, drawn on an arc while in the air
 * (the sim is flat) with a shadow on the floor below so you can see where it
 * will come down, then rolling on the floor.
 */
const GRENADE = { diameter: 0.2, shadow: 0.32 };
/**
 * A plasma bolt (walker spike, Brendan: green, a teardrop rather than an
 * orb): a white-green core inside a larger see-through green drop, each a
 * round head with a cone tapering to a point behind it (`tail` × the head's
 * diameter long), self-lit so they bloom; and a soft green glow on the floor
 * below that travels with it (no real light: lights are few and adding them
 * recompiles shaders).
 */
const PLASMA = { core: 0.18, glow: 0.42, tail: 1.6, floorGlow: 0.9 };

/**
 * Motion streak: a fixed-length trail behind each shot, fading from `opacity`
 * at the tip to nothing at the tail, so a fast shot reads as one moving object
 * instead of a row of copies (the eye holds each frame).
 *
 * - Fixed rather than per-frame travel: frame times wobble, and a streak whose
 *   length pulses with them reads as stutter.
 * - Longer than one 60 fps frame of travel (cannon 1.5 u, MG 1.7 u), so each
 *   frame's streak reaches back over the last frame's tip. Shorter, and the
 *   round visibly jumps across a gap every frame (Brendan: the MG "laggy"
 *   once it went to 100 u/s).
 * - The fade keeps the longer streak from reading as a solid bar, so rounds
 *   8 u apart (12/s at 100 u/s) don't look joined.
 */
const STREAK: Readonly<Record<Look, { length: number; opacity: number }>> = {
  shell: { length: 2.0, opacity: 0.5 },
  tracer: { length: 2.4, opacity: 0.75 },
  // Slower than shells: a short streak is enough; the smoke trail does the rest.
  missile: { length: 0.8, opacity: 0.6 },
  // Slow and lobbed: no streak.
  grenade: { length: 0, opacity: 0 },
  // A bright comet tail that moves with the slug, so it reads as a projectile;
  // the faint wake it leaves behind is `SlugTrails`.
  slug: { length: 2.5, opacity: 0.85 },
  // Nothing in flight: the beam is the effect.
  rail: { length: 0, opacity: 0 },
  flame: { length: 0, opacity: 0 },
  fuel: { length: 0, opacity: 0 },
  laser: { length: 0, opacity: 0 },
  // Slow: a short tail, so the ball reads as moving.
  plasma: { length: 1.2, opacity: 0.5 },
  mine: { length: 0, opacity: 0 },
  smoke: { length: 0, opacity: 0 },
  sentry: { length: 0, opacity: 0 },
  barricade: { length: 0, opacity: 0 },
  emp: { length: 0, opacity: 0 },
};

const STREAK_WIDTH: Readonly<Record<Look, number>> = {
  shell: SHELL.diameter * 0.7,
  tracer: TRACER.width,
  missile: MISSILE.diameter * 0.6,
  grenade: GRENADE.diameter * 0.5,
  slug: SLUG.glow,
  rail: 0.01,
  flame: 0.01,
  fuel: 0.01,
  laser: 0.01,
  plasma: PLASMA.core,
  mine: 0.01,
  smoke: 0.01,
  sentry: 0.01,
  barricade: 0.01,
  emp: 0.01,
};

interface Materials {
  readonly shell: StandardMaterial;
  readonly band: StandardMaterial;
  readonly nose: StandardMaterial;
  readonly tracer: StandardMaterial;
  readonly slugCore: StandardMaterial;
  readonly slugGlow: StandardMaterial;
  readonly missile: StandardMaterial;
  readonly grenade: StandardMaterial;
  readonly empShell: StandardMaterial;
  readonly empBand: StandardMaterial;
  readonly shadow: StandardMaterial;
  readonly flame: StandardMaterial;
  readonly plasmaCore: StandardMaterial;
  readonly plasmaGlow: StandardMaterial;
  readonly plasmaFloor: StandardMaterial;
  readonly streak: Readonly<Record<Look, StandardMaterial>>;
}

/** Shared per scene: the MG fires 10 rounds a second, so don't make materials per shot. */
const sharedMaterials = new WeakMap<Scene, Materials>();

function materialsFor(scene: Scene): Materials {
  const existing = sharedMaterials.get(scene);
  if (existing !== undefined) {
    return existing;
  }
  const solid = (name: string, hex: string): StandardMaterial => {
    const material = new StandardMaterial(name, scene);
    material.diffuseColor = Color3.FromHexString(hex);
    material.specularColor = new Color3(0.3, 0.3, 0.3);
    return material;
  };
  // Bright, tight highlights so it reads as polished steel (Brendan: the EMP looked flat).
  const metal = (name: string, hex: string): StandardMaterial => {
    const material = new StandardMaterial(name, scene);
    material.diffuseColor = Color3.FromHexString(hex);
    material.specularColor = new Color3(1, 1, 1);
    material.specularPower = 48;
    return material;
  };
  const glowing = (name: string, hex: string, alpha: number): StandardMaterial => {
    const material = new StandardMaterial(name, scene);
    material.emissiveColor = Color3.FromHexString(hex);
    material.disableLighting = true;
    material.alpha = alpha;
    return material;
  };
  const materials: Materials = {
    // Olive drab body, dark steel band, steel nose (Brendan: darker than the first brass).
    shell: solid('shell-mat', '#4b5320'),
    band: solid('shell-band-mat', '#2b2f2e'),
    nose: solid('shell-nose-mat', '#6b7270'),
    tracer: glowing('tracer-mat', '#ffc46b', 1),
    slugCore: glowing('slug-core-mat', '#eaf8ff', 1),
    slugGlow: glowing('slug-glow-mat', '#4fb8ff', 0.55),
    missile: solid('missile-mat', '#3a3f3c'),
    grenade: solid('grenade-mat', '#3d4a2a'),
    empShell: metal('emp-shell-mat', '#7d858c'),
    empBand: glowing('emp-band-mat', '#5cc8ff', 1),
    shadow: shadowMaterial(scene),
    flame: glowing('missile-flame-mat', '#ffb347', 1),
    plasmaCore: glowing('plasma-core-mat', '#e6ffe6', 1),
    plasmaGlow: glowing('plasma-glow-mat', '#3dff6a', 0.45),
    plasmaFloor: floorGlowMaterial(scene),
    streak: {
      shell: glowing('shell-streak-mat', '#c9c9b8', STREAK.shell.opacity),
      tracer: glowing('tracer-streak-mat', '#ffb04a', STREAK.tracer.opacity),
      missile: glowing('missile-streak-mat', '#ff9a3c', STREAK.missile.opacity),
      grenade: glowing('grenade-streak-mat', '#000000', 0),
      slug: glowing('slug-streak-mat', '#8fd8ff', STREAK.slug.opacity),
      rail: glowing('rail-streak-mat', '#000000', 0),
      flame: glowing('flame-streak-mat', '#000000', 0),
      fuel: glowing('fuel-streak-mat', '#000000', 0),
      laser: glowing('laser-streak-mat', '#000000', 0),
      plasma: glowing('plasma-streak-mat', '#5cff7f', STREAK.plasma.opacity),
      mine: glowing('mine-streak-mat', '#000000', 0),
      smoke: glowing('smoke-streak-mat', '#000000', 0),
      sentry: glowing('sentry-streak-mat', '#000000', 0),
      barricade: glowing('barricade-streak-mat', '#000000', 0),
      emp: glowing('emp-streak-mat', '#000000', 0),
    },
  };
  sharedMaterials.set(scene, materials);
  return materials;
}

/** The floor glow under a plasma bolt: additive green, so it brightens the floor. */
function floorGlowMaterial(scene: Scene): StandardMaterial {
  const material = new StandardMaterial('plasma-floor-mat', scene);
  material.emissiveColor = new Color3(0.12, 0.55, 0.2);
  material.diffuseColor = Color3.Black();
  material.specularColor = Color3.Black();
  material.disableLighting = true;
  material.alphaMode = Constants.ALPHA_ADD;
  material.alpha = 0.8;
  return material;
}

/** Gives a disc a per-vertex alpha: full at its center, nothing at its rim, so it reads as a soft glow. */
function fadeToRim(mesh: Mesh): void {
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind) ?? [];
  let rim = 0;
  for (let i = 0; i < positions.length; i += 3) {
    rim = Math.max(rim, Math.hypot(positions[i] ?? 0, positions[i + 1] ?? 0));
  }
  const colors: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const out = rim > 0 ? Math.hypot(positions[i] ?? 0, positions[i + 1] ?? 0) / rim : 0;
    colors.push(1, 1, 1, 1 - out);
  }
  mesh.setVerticesData(VertexBuffer.ColorKind, colors);
  mesh.hasVertexAlpha = true;
}

/** A soft dark disc for a grenade's shadow: unlit, see-through. */
function shadowMaterial(scene: Scene): StandardMaterial {
  const material = new StandardMaterial('grenade-shadow-mat', scene);
  material.diffuseColor = Color3.Black();
  material.specularColor = Color3.Black();
  material.disableLighting = true;
  material.alpha = 0.35;
  return material;
}

/**
 * Gives a unit box built along z a per-vertex alpha: opaque at its front
 * (+z, the tip) and transparent at its back, so the streak fades out behind
 * the shot. The material's alpha scales the whole thing.
 */
function fadeTowardTail(mesh: Mesh): void {
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind) ?? [];
  const colors: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const z = positions[i + 2] ?? 0;
    colors.push(1, 1, 1, z > 0 ? 1 : 0);
  }
  mesh.setVerticesData(VertexBuffer.ColorKind, colors);
  mesh.hasVertexAlpha = true;
}

/**
 * A shell or tracer in flight (M3-3). Built pointing along +z with its tip at
 * the origin of `root`, which sits at the front of the sim's collision circle,
 * so a shot that hits ends with its tip on the surface. Smoke trails and
 * impact sparks come with the juice pass (M6).
 */
export class ProjectileView implements EntityView {
  private readonly root: TransformNode;
  /** None for fuel: up to 60 droplets are in the air at once, drawn as particles. */
  private readonly streak: Mesh | undefined;
  private readonly materials: Materials;
  private readonly look: Look;
  /** The tracer's rod (or a slug's core and glow), clipped so it never reaches back past the muzzle. */
  private readonly rods: Mesh[] = [];
  private drawnAt = Vec2.ZERO;
  private drawnHeight = 0;
  /** How far up (rad) it points as drawn: along the barrel just out of it, then level. */
  private drawnPitch = 0;
  /** Full length of those rods (u). */
  private rodLength = TRACER.length;
  /** A missile's motor flame, shown once the motor lights. */
  private flame: Mesh | undefined;
  /** A grenade's shadow on the floor while it's in the air, or a plasma bolt's glow on the floor. */
  private shadow: Mesh | undefined;

  constructor(
    scene: Scene,
    name: string,
    private readonly projectile: Projectile,
    /** Where its gun's muzzle was drawn as it fired; without one it starts at its usual height. */
    private readonly muzzle?: MuzzlePose,
    /** How far (u) from where it was fired its shooter aimed: a straight shot reaches its usual height there. */
    private readonly aimReach?: number,
  ) {
    this.materials = materialsFor(scene);
    this.root = new TransformNode(name, scene);
    const look = projectile.weapon.projectile.look;
    this.look = look;
    if (look === 'grenade' || look === 'emp') {
      this.buildGrenade(scene, name, visualScaleOf(projectile.weapon), look === 'emp');
    } else if (look === 'shell') {
      this.buildShell(scene, name, visualScaleOf(projectile.weapon));
    } else if (look === 'missile') {
      this.buildMissile(scene, name, visualScaleOf(projectile.weapon));
    } else if (look === 'slug') {
      this.buildSlug(scene, name, visualScaleOf(projectile.weapon));
    } else if (look === 'plasma') {
      this.buildPlasma(scene, name, visualScaleOf(projectile.weapon));
    } else if (look === 'rail' || look === 'fuel') {
      // Hitscan: nothing to draw in flight; `BeamFired` draws the beam. Fuel: `Vfx.scatter`.
    } else {
      this.buildTracer(scene, name, visualScaleOf(projectile.weapon));
    }
    // A unit-length box, scaled to the streak's length each frame.
    this.streak = look === 'fuel' ? undefined : this.buildStreak(scene, name, look);
    // Shots draw with the effects, after tanks (RENDER_GROUP), so they show in front of them.
    for (const mesh of this.root.getChildMeshes()) {
      mesh.renderingGroupId = RENDER_GROUP.effects;
    }
  }

  update(transform: Transform): void {
    this.place(transform);
    if (this.look === 'fuel') {
      return;
    }
    if (this.look === 'grenade' || this.look === 'emp') {
      this.placeGrenade();
      return;
    }
    const tip = this.tipAt(transform.position, transform.heading);
    this.root.position = toBabylonPosition(tip, this.height);
    this.root.rotation.y = toBabylonRotationY(transform.heading);
    // Positive tips the nose down.
    this.root.rotation.x = -this.drawnPitch;
    const sinceMuzzle = tip.distanceTo(this.tipAt(this.projectile.origin, transform.heading));
    this.clipRod(sinceMuzzle);
    this.updateStreak(sinceMuzzle);
    if (this.look === 'plasma' && this.shadow !== undefined) {
      // The ball's center is a radius behind the tip.
      this.shadow.position = toBabylonPosition(transform.position, 0.03);
    }
    if (this.flame !== undefined) {
      const lit = this.projectile.motorLit;
      this.flame.isVisible = lit;
      if (this.streak !== undefined) {
        this.streak.isVisible &&= lit;
      }
    }
  }

  /** Where it is drawn now: above this point of the floor, at this height (u). */
  get position(): Vec2 {
    return this.drawnAt;
  }

  get height(): number {
    return this.drawnHeight;
  }

  /**
   * On the sim's path at its usual height (a lobbed shot on its arc, the
   * sim's own curve, so what you see clears what the sim says it clears),
   * except just out of the gun: it starts at the drawn muzzle. A straight
   * shot runs in a straight line from there to its usual height at the point
   * its shooter aimed at (`straightExit`); a lobbed one eases onto its arc
   * (`MUZZLE_EASE`).
   */
  private place(transform: Transform): void {
    const { projectile, muzzle } = this;
    const { position, heading } = transform;
    const { radius, arc } = projectile.weapon.projectile;
    const usual = arc === undefined ? FLIGHT_HEIGHT[this.look] : (projectile.airHeight ?? radius);
    this.drawnAt = position;
    this.drawnHeight = usual;
    this.drawnPitch = 0;
    if (muzzle === undefined || (arc !== undefined && projectile.airHeight === undefined)) {
      return;
    }
    const traveled = position.distanceTo(projectile.origin);
    if (arc === undefined) {
      // A straight line from the muzzle to its usual height where it was aimed, then level.
      const reach = Math.max(MUZZLE_EASE.straight, this.aimReach ?? 0);
      const exit = straightExit(muzzle.height - usual, traveled, reach);
      this.drawnHeight = usual + exit.rise;
      this.drawnAt = position.sub(Vec2.fromHeading(heading).scale(muzzle.setback * exit.left));
      this.drawnPitch = Math.atan(exit.slope);
      return;
    }
    const lobbed = projectile.arc;
    const meets =
      lobbed === undefined
        ? MUZZLE_EASE.straight
        : lobbed.landing.distanceTo(projectile.origin) * MUZZLE_EASE.lobbed;
    // A lobbing gun is tipped to its arc's own slope: it leaves along its path.
    const exit = muzzleExit(muzzle.height - arc.launchHeight, 0, traveled, meets);
    this.drawnHeight = usual + exit.rise;
    this.drawnAt = position.sub(Vec2.fromHeading(heading).scale(muzzle.setback * exit.left));
    this.drawnPitch = 0;
  }

  private buildStreak(scene: Scene, name: string, look: Look): Mesh {
    const streak = MeshBuilder.CreateBox(
      `${name}-streak`,
      { width: STREAK_WIDTH[look], height: 0.04, depth: 1 },
      scene,
    );
    streak.material = this.materials.streak[look];
    streak.isPickable = false;
    fadeTowardTail(streak);
    streak.parent = this.root;
    return streak;
  }

  /** The front of the sim's collision circle: where the shot's tip is drawn. */
  private tipAt(center: Vec2, heading: number): Vec2 {
    return center.add(Vec2.fromHeading(heading).scale(this.projectile.weapon.projectile.radius));
  }

  /** A tracer just out of the barrel shows only the part that has left it, not a rod over the turret. */
  private clipRod(sinceMuzzle: number): void {
    const length = Math.max(0.001, Math.min(this.rodLength, sinceMuzzle));
    for (const rod of this.rods) {
      rod.scaling.z = length / this.rodLength;
      rod.position.z = -length / 2;
    }
  }

  dispose(): void {
    // Materials are shared; keep them for the next shot.
    this.root.dispose(false, false);
    this.shadow?.dispose(false, false);
  }

  /**
   * A grenade in the air rises and falls on a parabola (`arc.apex` high) from
   * the tube down to the floor, with its shadow on the floor below; once
   * landed it sits on the floor (`arcProgress` undefined) and the shadow goes.
   */
  private placeGrenade(): void {
    const progress = this.projectile.arcProgress;
    this.root.position = toBabylonPosition(this.position, this.height);
    if (this.streak !== undefined) {
      this.streak.isVisible = false;
    }
    if (this.shadow !== undefined) {
      this.shadow.isVisible = progress !== undefined;
      this.shadow.position = toBabylonPosition(this.position, 0.02);
    }
  }

  /** `emp`: a steel ball with two glowing blue bands, a solid thing rather than a glow. */
  private buildGrenade(scene: Scene, name: string, scale: number, emp = false): void {
    const diameter = GRENADE.diameter * scale;
    if (emp) {
      for (const [index, tilt] of [0, Math.PI / 2].entries()) {
        const band = MeshBuilder.CreateTorus(
          `${name}-band-${index}`,
          { diameter: diameter * 1.02, thickness: diameter * 0.12, tessellation: 20 },
          scene,
        );
        band.rotation.z = tilt;
        band.material = this.materials.empBand;
        band.isPickable = false;
        band.parent = this.root;
      }
    }
    const ball = MeshBuilder.CreateSphere(
      `${name}-ball`,
      { diameter, segments: emp ? 16 : 8 },
      scene,
    );
    ball.material = emp ? this.materials.empShell : this.materials.grenade;
    ball.isPickable = false;
    ball.parent = this.root;
    const shadow = MeshBuilder.CreateDisc(
      `${name}-shadow`,
      { radius: (GRENADE.shadow / 2) * scale, tessellation: 16 },
      scene,
    );
    shadow.rotation.x = Math.PI / 2;
    shadow.material = this.materials.shadow;
    shadow.isPickable = false;
    this.shadow = shadow;
  }

  /** The trail behind the tip: a fixed length, but never reaching back past the muzzle. */
  private updateStreak(sinceMuzzle: number): void {
    const length = Math.min(STREAK[this.look].length, sinceMuzzle);
    if (this.streak === undefined) {
      return;
    }
    this.streak.isVisible = length > 0.01;
    this.streak.scaling.z = Math.max(length, 0.01);
    this.streak.position.z = -length / 2;
  }

  /** Body, pointed nose and a darker driving band, like the prototype's shell. */
  private buildShell(scene: Scene, name: string, scale: number): void {
    const body = MeshBuilder.CreateCylinder(
      `${name}-body`,
      { diameter: SHELL.diameter, height: SHELL.body, tessellation: 10 },
      scene,
    );
    body.material = this.materials.shell;
    this.alongFlight(body, -SHELL.nose - SHELL.body / 2);

    const nose = MeshBuilder.CreateCylinder(
      `${name}-nose`,
      { diameterTop: 0, diameterBottom: SHELL.diameter, height: SHELL.nose, tessellation: 10 },
      scene,
    );
    nose.material = this.materials.nose;
    this.alongFlight(nose, -SHELL.nose / 2);

    const band = MeshBuilder.CreateCylinder(
      `${name}-band`,
      { diameter: SHELL.diameter * 1.1, height: SHELL.band, tessellation: 10 },
      scene,
    );
    band.material = this.materials.band;
    this.alongFlight(band, -SHELL.nose - SHELL.body + SHELL.band * 1.5);
    // A bigger gun's shell: grown about the tip (the root), so the tip stays on the sim's circle.
    for (const part of [body, nose, band]) {
      part.scaling.scaleInPlace(scale);
      part.position.scaleInPlace(scale);
    }
  }

  /** Body and nose, with a glowing flame behind (the smoke trail comes from `ShellTrails`); `scale` for a bigger rocket. */
  private buildMissile(scene: Scene, name: string, scale: number): void {
    const diameter = MISSILE.diameter * scale;
    const length = MISSILE.body * scale;
    const noseLength = MISSILE.nose * scale;
    const flameLength = MISSILE.flame * scale;
    const body = MeshBuilder.CreateCylinder(
      `${name}-body`,
      { diameter, height: length, tessellation: 8 },
      scene,
    );
    body.material = this.materials.missile;
    this.alongFlight(body, -noseLength - length / 2);

    const nose = MeshBuilder.CreateCylinder(
      `${name}-nose`,
      { diameterTop: 0, diameterBottom: diameter, height: noseLength, tessellation: 8 },
      scene,
    );
    nose.material = this.materials.missile;
    this.alongFlight(nose, -noseLength / 2);

    const flame = MeshBuilder.CreateCylinder(
      `${name}-flame`,
      { diameterTop: diameter * 0.8, diameterBottom: 0, height: flameLength, tessellation: 8 },
      scene,
    );
    flame.material = this.materials.flame;
    this.flame = flame;
    this.alongFlight(flame, -noseLength - length - flameLength / 2);
  }

  private buildTracer(scene: Scene, name: string, scale: number): void {
    const rod = MeshBuilder.CreateBox(
      `${name}-rod`,
      { width: TRACER.width, height: TRACER.width, depth: TRACER.length },
      scene,
    );
    rod.material = this.materials.tracer;
    rod.isPickable = false;
    rod.parent = this.root;
    rod.position.z = -TRACER.length / 2;
    // A heavier gun's tracer is thicker, not longer (the length is clipped each frame).
    rod.scaling.x = scale;
    rod.scaling.y = scale;
    this.rods.push(rod);
  }

  /** A white-hot core rod inside a wider, see-through blue one. */
  private buildSlug(scene: Scene, name: string, scale: number): void {
    this.rodLength = SLUG.length;
    const parts: [string, number, StandardMaterial][] = [
      ['core', SLUG.core, this.materials.slugCore],
      ['glow', SLUG.glow, this.materials.slugGlow],
    ];
    for (const [part, width, material] of parts) {
      const rod = MeshBuilder.CreateBox(
        `${name}-${part}`,
        { width: width * scale, height: width * scale, depth: SLUG.length },
        scene,
      );
      rod.material = material;
      rod.isPickable = false;
      rod.parent = this.root;
      rod.position.z = -SLUG.length / 2;
      this.rods.push(rod);
    }
  }

  /** A glowing teardrop (core inside a see-through glow) and its glow on the floor. */
  private buildPlasma(scene: Scene, name: string, scale: number): void {
    const radius = this.projectile.weapon.projectile.radius;
    const parts: [string, number, StandardMaterial][] = [
      ['core', PLASMA.core, this.materials.plasmaCore],
      ['glow', PLASMA.glow, this.materials.plasmaGlow],
    ];
    for (const [part, size, material] of parts) {
      const diameter = size * scale;
      const head = MeshBuilder.CreateSphere(`${name}-${part}`, { diameter, segments: 10 }, scene);
      head.material = material;
      head.isPickable = false;
      head.parent = this.root;
      // The root is the tip: the head sits on the sim's circle.
      head.position.z = -radius;
      // The tail: from the head's widest ring back to a point.
      const tailLength = diameter * PLASMA.tail;
      const tail = MeshBuilder.CreateCylinder(
        `${name}-${part}-tail`,
        { diameterTop: diameter, diameterBottom: 0, height: tailLength, tessellation: 12 },
        scene,
      );
      tail.material = material;
      this.alongFlight(tail, -radius - tailLength / 2);
    }
    const glow = MeshBuilder.CreateDisc(
      `${name}-floor-glow`,
      { radius: (PLASMA.floorGlow / 2) * scale, tessellation: 20 },
      scene,
    );
    glow.rotation.x = Math.PI / 2;
    fadeToRim(glow);
    glow.material = this.materials.plasmaFloor;
    glow.isPickable = false;
    this.shadow = glow;
  }

  /** Lays a cylinder (built along y) along the flight axis (+z), centered at `z`. */
  private alongFlight(mesh: Mesh, z: number): void {
    mesh.rotation.x = Math.PI / 2;
    mesh.position.z = z;
    mesh.isPickable = false;
    mesh.parent = this.root;
  }
}
