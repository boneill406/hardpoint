import { Color4, ParticleSystem, Vector3 } from '@babylonjs/core';
import type { Scene, Texture } from '@babylonjs/core';
import { Vec2 } from '../../sim/core/Vec2';
import { toBabylonPosition } from '../coords';
import { RENDER_GROUP } from '../renderGroups';
import {
  EFFECTS,
  EXPLOSION_BURSTS,
  EXPLOSION_LIGHT,
  EXPLOSION_SIZES,
  CRATE_CHUNKS,
  CONCRETE_CHUNKS,
  WRECK_CHUNKS,
  WRECK_SHOT_APART,
  type ExplosionSize,
  SHELL_TRAIL,
  MISSILE_TRAIL,
  MISSILE_BLAST_LIGHT,
  MUZZLE_LIGHT,
  SLUG_LIGHT,
  PLASMA_LIGHT,
  FLAME_LIGHT,
  SLUG_TRAIL,
  RAIL_BEAM,
  RAIL_LIGHT,
  SMOKE_COLUMN,
  SCATTERED,
  LASER_CHARGE_LIGHT,
  LASER_LIGHT,
  GROUND_SMOKE_CHANCE,
  SOLDIER_FIRE,
  TANK_FIRE,
  type ScatterEffectDef,
  type ScatterName,
  type BurstEffectDef,
  type CasingKind,
  type EffectName,
  type ParticleTexture,
} from './effects';
import { addFade } from './particleFade';
import { Casings } from './Casings';
import { Debris } from './Debris';
import { MuzzleLights } from './MuzzleLights';
import { TreadMarks, type TrackedTank } from './TreadMarks';
import { Scorches } from './Scorches';
import type { BurningSoldier } from '../views/infantry/FallenSoldiers';
import { soldierFlames, soldierGlow } from './soldierFlames';
import { flameSpots, type BurningTank } from './tankFire';
import { EmpBolts, EMP_BOLT, type BoltLocator } from './EmpBolts';
import { ElectricArcs, type ElectrifiedBody } from './ElectricArcs';
import { SmokeColumns } from './SmokeColumns';
import { ShellTrails, type TrailedShell } from './ShellTrails';
import { SlugTrails, type TrailedSlug } from './SlugTrails';
import { createParticleTextures } from './particleTextures';
import { sprayCone } from './sprayCone';
import { Scatter, type ScatterSpot } from './Scatter';
import { FireGlows, type DrawnPatch } from './FireGlows';
import { LaserBeams } from './LaserBeams';
import { beamIntensity } from '../../sim/combat/beam';
import type { WeaponDef } from '../../sim/combat/WeaponDef';
import { POOL_SIZE, systemCapacity } from './particleBudget';
import type { EntityId } from '../../sim/core/Entity';
import { SmokeScreens, type DrawnSmoke } from './SmokeScreens';
import { SmokeCanisters, SMOKE_CANISTER } from './SmokeCanisters';

/** Particle systems kept per effect: up to this many bursts of one effect can overlap. */
/** Particle lifetimes and speeds in the defs are per second; Babylon steps `updateSpeed` per 60 Hz frame. */
const SECONDS_PER_FRAME = 1 / 60;
/** The dust under a walker's foot, next to a machine gun round's. */
const FOOTFALL_DUST = 1.2;

interface Pool {
  readonly systems: readonly ParticleSystem[];
  next: number;
}

/**
 * The effect system (M6 plan D1): pooled Babylon particle systems built once
 * from the defs in `effects.ts`, then reused for every burst, never new
 * geometry per shot (the prototype's mistake, lessons-learned). Each effect
 * gets a few systems used round-robin, because a system emits from one
 * position at a time and bursts can overlap. Particles live in world space,
 * so a burst stays where it happened. Render-only.
 */
export class Vfx {
  private readonly textures: Record<ParticleTexture, Texture>;
  private readonly pools = new Map<EffectName, Pool>();
  private readonly trails: ShellTrails;
  private readonly missileTrails: ShellTrails;
  private readonly lights: MuzzleLights;
  private readonly columns: SmokeColumns;
  private readonly scorches: Scorches;
  private readonly empBolts: EmpBolts;
  private readonly screens: SmokeScreens;
  private readonly canisters: SmokeCanisters;
  private readonly electric: ElectricArcs;
  private readonly casings: Casings;
  private readonly chunks: Debris;
  private readonly wreckChunks: Debris;
  private readonly concreteChunks: Debris;
  private readonly treads: TreadMarks;
  private readonly slugTrails: SlugTrails;
  private readonly beams: SlugTrails;
  private readonly scatters = new Map<ScatterName, Scatter>();
  private readonly fireGlows: FireGlows;
  private readonly lasers: LaserBeams;
  /** Where lasers fly (u): the main gun's height, as for gauss slugs. */
  private readonly laserHeight: number;

  /** `slugTrailHeight`: where slugs and beams fly (u), and their light is laid. */
  constructor(scene: Scene, slugTrailHeight: number) {
    this.textures = createParticleTextures(scene);
    this.trails = new ShellTrails(scene, this.textures.smoke, SHELL_TRAIL);
    this.missileTrails = new ShellTrails(scene, this.textures.smoke, MISSILE_TRAIL);
    this.lights = new MuzzleLights(scene);
    this.columns = new SmokeColumns(scene, this.textures.smoke, SMOKE_COLUMN);
    this.scorches = new Scorches(scene, this.textures.soft);
    this.empBolts = new EmpBolts(scene);
    this.screens = new SmokeScreens();
    this.canisters = new SmokeCanisters(scene, (point) => {
      this.burst('smokeBurst', point, SMOKE_CANISTER.to, Vec2.ZERO);
    });
    this.electric = new ElectricArcs(scene);
    this.casings = new Casings(scene);
    this.chunks = new Debris(scene, CRATE_CHUNKS, 'crate-chunks');
    this.wreckChunks = new Debris(scene, WRECK_CHUNKS, 'wreck-chunks');
    this.concreteChunks = new Debris(scene, CONCRETE_CHUNKS, 'concrete-chunks');
    this.treads = new TreadMarks(scene);
    this.slugTrails = new SlugTrails(scene, 'slug-trails', slugTrailHeight, SLUG_TRAIL);
    this.beams = new SlugTrails(scene, 'rail-beams', slugTrailHeight, RAIL_BEAM);
    for (const [name, def] of Object.entries(EFFECTS) as [EffectName, BurstEffectDef][]) {
      const systems = Array.from({ length: POOL_SIZE }, (_, i) =>
        this.createSystem(scene, `${name}-${i}`, def),
      );
      this.pools.set(name, { systems, next: 0 });
    }
    for (const [name, def] of Object.entries(SCATTERED) as [ScatterName, ScatterEffectDef][]) {
      const system = this.createSystem(scene, name, def, def.capacity);
      // Up and all round, from wherever each particle starts.
      const [a, b] = sprayCone(Vec2.ZERO, def.lift, def.spread);
      system.direction1 = new Vector3(a.x, a.y, a.z);
      system.direction2 = new Vector3(b.x, b.y, b.z);
      this.scatters.set(name, new Scatter(system, def.count));
    }
    this.fireGlows = new FireGlows(scene, this.textures.soft);
    this.laserHeight = slugTrailHeight;
    this.lasers = new LaserBeams(scene, slugTrailHeight);
  }

  /**
   * A laser fired this tick (walker spike): its beam out to where it touched
   * (`reach`), fading with distance as its damage does (`beamIntensity`), and
   * sparks and a red light at the spot, as strong as the beam is there.
   */
  laser(
    key: string,
    from: Vec2,
    heading: number,
    reach: number,
    beam: NonNullable<WeaponDef['beam']>,
  ): void {
    this.lasers.fire(key, from, heading, reach, (distance) => beamIntensity(beam, distance));
    const strength = beamIntensity(beam, reach);
    const forward = Vec2.fromHeading(heading);
    const end = from.add(forward.scale(reach));
    this.burst('laserBurn', end, this.laserHeight, forward.scale(-1), 0.6 + 0.4 * strength);
    this.lights.flash(
      end,
      this.laserHeight,
      LASER_LIGHT.intensity * strength,
      undefined,
      LASER_LIGHT.color,
    );
  }

  /** A charging laser lights the floor round it, brightest as it fires, then fading (P57). */
  laserChargeLight(point: Vec2, height: number, progress: number): void {
    const { intensity, linger } = LASER_CHARGE_LIGHT;
    this.lights.flash(point, height, intensity * progress ** 2, linger, LASER_LIGHT.color);
  }

  /** The sparks every charging laser is drawing in this frame (`chargeMotes`, P57). */
  laserMotes(spots: readonly ScatterSpot[]): void {
    this.scatters.get('laserMotes')?.emit(spots);
  }

  /**
   * The flame projector this frame (walker spike): a blob of burning fuel at
   * each droplet in the air, and flames, smoke and a floor glow on each napalm
   * patch and round each burning tank (P49) and soldier.
   */
  napalm(
    droplets: readonly ScatterSpot[],
    patches: readonly DrawnPatch[],
    tanks: readonly BurningTank[],
    soldiers: readonly BurningSoldier[],
  ): void {
    this.scatters.get('fuelStream')?.emit(droplets);
    this.scatters.get('groundFire')?.emit(
      patches.map((patch) => ({
        position: patch.position,
        height: 0.05,
        radius: patch.radius * 0.8,
        chance: 0.35 + 0.65 * patch.strength,
      })),
    );
    this.scatters.get('groundSmoke')?.emit([
      ...patches.map((patch) => ({
        position: patch.position,
        height: 0.6,
        radius: patch.radius * 0.5,
        chance: GROUND_SMOKE_CHANCE * patch.strength,
      })),
      ...tanks.map(({ position }) => ({
        position,
        height: TANK_FIRE.heights[1],
        radius: 0.3,
        chance: TANK_FIRE.smokeChance,
      })),
    ]);
    this.scatters.get('tankFire')?.emit(tanks.flatMap((tank) => flameSpots(tank)));
    this.scatters.get('soldierFire')?.emit(soldiers.flatMap((man) => soldierFlames(man)));
    this.scatters.get('soldierSmoke')?.emit(
      soldiers.flatMap((man) =>
        soldierFlames(man)
          .slice(0, 1)
          .map((spot) => ({ ...spot, chance: SOLDIER_FIRE.smokeChance })),
      ),
    );
    this.fireGlows.update([
      ...soldiers.map(soldierGlow),
      ...patches,
      ...tanks.map(({ position, length, strength }) => ({
        position,
        radius: length * TANK_FIRE.glow,
        strength: TANK_FIRE.glowStrength * strength,
      })),
    ]);
  }

  /**
   * Fires one burst of `effect` at `point`, `height` u up, spraying out of the
   * surface along its ground-plane `normal` (zero: up and all round).
   * `scale` sizes its particles (a weapon's `visualScale`); `speedScale` × their speed, `spreadScale` × the width of the spray.
   * `pitch` (rad) tips the spray up, for a raised barrel.
   */
  burst(
    effect: EffectName,
    point: Vec2,
    height: number,
    normal: Vec2,
    scale = 1,
    speedScale = 1,
    spreadScale = 1,
    pitch = 0,
  ): void {
    const pool = this.pools.get(effect);
    const system = pool?.systems[pool.next];
    if (pool === undefined || system === undefined) {
      return;
    }
    pool.next = (pool.next + 1) % pool.systems.length;
    const def = EFFECTS[effect];
    const [a, b] = sprayCone(normal, def.lift, def.spread * spreadScale, pitch);
    system.emitter = toBabylonPosition(point, height);
    system.direction1 = new Vector3(a.x, a.y, a.z);
    system.direction2 = new Vector3(b.x, b.y, b.z);
    // `speedScale` shortens how far the burst travels (a flame stopped by cover).
    system.minEmitPower = def.speed[0] * speedScale;
    system.maxEmitPower = def.speed[1] * speedScale;
    // Particles take their scale when emitted, so ones already out keep theirs.
    system.minScaleX = system.maxScaleX = scale;
    system.minScaleY = system.maxScaleY = scale;
    system.manualEmitCount = def.count;
  }

  /** A cannon fired: light the area around its muzzle for a moment, brighter for a bigger gun. */
  flashLight(point: Vec2, height: number, scale = 1): void {
    this.lights.flash(point, height, MUZZLE_LIGHT.intensity * scale);
  }

  /** A gauss gun fired: the same flash of light, magnetic blue (`rail`: the railgun's, brighter). */
  flashSlugLight(point: Vec2, height: number, rail = false): void {
    this.lights.flash(
      point,
      height,
      rail ? RAIL_LIGHT.intensity : SLUG_LIGHT.intensity,
      MUZZLE_LIGHT.duration,
      SLUG_LIGHT.color,
    );
  }

  /** A plasma bolt left the caster: a green flash. */
  flashPlasmaLight(point: Vec2, height: number): void {
    this.lights.flash(
      point,
      height,
      PLASMA_LIGHT.intensity,
      MUZZLE_LIGHT.duration,
      PLASMA_LIGHT.color,
    );
  }

  /** A flamethrower is firing: a dim warm light at the nozzle, kept alive while it fires. */
  flashFlameLight(point: Vec2, height: number): void {
    this.lights.flash(point, height, FLAME_LIGHT.intensity);
  }

  /** A railgun fired (`BeamFired`): its beam from the muzzle to where the shot stopped. */
  beam(from: Vec2, to: Vec2, scale: number): void {
    this.beams.line(from, to, scale);
  }

  /** A walker's foot came down: a puff of dust and a print. */
  footfall(point: Vec2, heading: number): void {
    this.burst('dustSmall', point, 0.05, Vec2.ZERO, FOOTFALL_DUST);
    this.treads.stamp(point, heading);
  }

  /**
   * A crate was destroyed (M6-4): wood dust and splinters, and chunks thrown
   * out of a `width` × `depth` × `height` crate at `point`.
   */
  breakCrate(point: Vec2, width: number, depth: number, height: number): void {
    this.burst('woodDust', point, height / 2, Vec2.ZERO);
    this.burst('splinters', point, height / 2, Vec2.ZERO);
    const at = toBabylonPosition(point);
    this.chunks.burst(at.x, at.z, width, depth, height);
  }

  /**
   * A wreck was shot apart (wrecks plan W4): a small bang and a scorch, and
   * charred plates, chunks and bits thrown from its `length` × `width`
   * footprint, lying along `heading`, from up to `height`.
   */
  breakWreck(point: Vec2, heading: number, length: number, width: number, height: number): void {
    this.explode(point, WRECK_SHOT_APART);
    this.burst('dustSmall', point, 0.05, Vec2.ZERO);
    const at = toBabylonPosition(point);
    this.wreckChunks.burst(at.x, at.z, width, length, height, heading);
  }

  /**
   * Concrete broke (concrete plan D4): dust along it, grit, and its chunks,
   * slabs and grit thrown from its `length` (along `heading`) × `thickness`
   * footprint, from up to `height`.
   */
  breakConcrete(
    point: Vec2,
    heading: number,
    length: number,
    thickness: number,
    height: number,
  ): void {
    const along = Vec2.fromHeading(heading);
    for (const t of [-0.35, 0, 0.35]) {
      const spot = point.add(along.scale(t * length));
      this.burst('dust', spot, height * 0.5, Vec2.ZERO, 1.4);
      this.burst('chips', spot, height * 0.5, Vec2.ZERO);
    }
    const at = toBabylonPosition(point);
    this.concreteChunks.burst(at.x, at.z, thickness, length, height, heading);
  }

  /** A gun fired: throw its spent casing out of the breech (M6-2b). */
  eject(kind: CasingKind, breech: Vec2, height: number, heading: number, scale = 1): void {
    this.casings.eject(kind, breech, height, heading, scale);
  }

  /**
   * A tank was destroyed at `point` (M6-3, plan D12): fireball, sparks and
   * debris at hull height, a bright flash of light, a column of smoke for
   * ~2 s, and a burn mark on the floor.
   */
  explode(point: Vec2, size: ExplosionSize = EXPLOSION_SIZES.brewedUp): void {
    for (const effect of EXPLOSION_BURSTS) {
      this.burst(effect, point, 0.8, Vec2.ZERO, size.scale, size.speed);
    }
    const light = EXPLOSION_LIGHT.intensity * size.light;
    this.lights.flash(point, 1.2, light, EXPLOSION_LIGHT.duration);
    if (size.column) {
      this.columns.start(point);
    }
    this.scorches.add(point);
  }

  /**
   * A missile went off (walker spike `Explosion`): fireball, sparks, a puff
   * of smoke that hangs for a second, and a bright flash. No smoke column or
   * scorch: a volley sets off six. `scale` sizes it and how far it throws.
   */
  blast(point: Vec2, height: number, scale = 1): void {
    this.burst('missileBlast', point, height, Vec2.ZERO, scale, scale);
    this.burst('missileSparks', point, height, Vec2.ZERO, scale, scale);
    this.burst('missileSmoke', point, height, Vec2.ZERO, scale);
    this.lights.flash(
      point,
      height,
      MISSILE_BLAST_LIGHT.intensity * scale,
      MISSILE_BLAST_LIGHT.duration,
    );
  }

  /** A plasma bolt's splash (walker spike): a green-white pop, spatter and a green flash of light; no smoke. */
  plasmaBlast(point: Vec2, height: number, scale = 1): void {
    this.burst('flashPlasma', point, height, Vec2.ZERO, scale * 1.6);
    this.burst('sparksPlasma', point, height, Vec2.ZERO, scale * 1.3);
    this.lights.flash(
      point,
      height,
      PLASMA_LIGHT.intensity * 1.5,
      MISSILE_BLAST_LIGHT.duration,
      PLASMA_LIGHT.color,
    );
  }

  /**
   * An EMP went off (walker spike; Brendan): a sharp blue-white flash and
   * lightning to everything it knocked out (`struck`), sparks where it lands.
   */
  empBurst(point: Vec2, radius: number, struck: readonly EntityId[], locate: BoltLocator): void {
    this.empBolts.add(point, radius, struck, locate);
    this.burst('flashSlug', point, EMP_BOLT.height, Vec2.ZERO, 2.2);
    this.burst('sparksSlug', point, EMP_BOLT.height, Vec2.ZERO, 1.4);
    this.lights.flash(point, 1, SLUG_LIGHT.intensity * 2.5, 0.15, SLUG_LIGHT.color);
    for (const id of struck) {
      const at = locate(id);
      if (at !== undefined) {
        const where = new Vec2(at.x, at.z);
        this.burst('sparksSlug', where, at.y, Vec2.ZERO, 0.8);
        this.burst('flashSlug', where, at.y, Vec2.ZERO, 0.9);
      }
    }
  }

  /** Once per frame: the EMP bolts, following what they struck. */
  drawEmpBolts(frameSeconds: number, locate: BoltLocator): void {
    this.empBolts.update(frameSeconds, locate);
  }

  /**
   * A smoke launcher fired (walker spike; Brendan: an air burst): a soft pop
   * overhead and a thump of launch smoke off the turret; the cloud itself is
   * `smokeScreens`.
   */
  smokePop(point: Vec2): void {
    this.canisters.launch(point);
    this.burst('muzzleSmoke', point, SMOKE_CANISTER.from, Vec2.ZERO, 0.6);
  }

  /** Once per frame: puffs all through every smoke screen (`SmokeScreens`). */
  smokeScreens(screens: readonly DrawnSmoke[], frameSeconds: number): void {
    this.canisters.update(frameSeconds);
    this.scatters.get('smokeScreen')?.emit(this.screens.spots(screens, frameSeconds));
  }

  /** A tank an EMP knocked out crackles: blue sparks somewhere on it, now and then a small arc flash. */
  crackle(point: Vec2, height: number, scale = 0.6): void {
    this.burst('sparksSlug', point, height, Vec2.ZERO, scale);
    if (Math.random() < 0.35) {
      this.burst('flashSlug', point, height, Vec2.ZERO, scale * 0.8);
    }
  }

  /** Once per frame: arcs on every tank and mine an EMP has knocked out. */
  electrify(bodies: readonly ElectrifiedBody[], frameSeconds: number): void {
    this.electric.update(bodies, frameSeconds);
  }

  /** Once per frame: shell trails along this frame's movement, and fading muzzle lights. */
  update(
    shells: readonly TrailedShell[],
    missiles: readonly TrailedShell[],
    slugs: readonly TrailedSlug[],
    tanks: readonly TrackedTank[],
    frameSeconds: number,
  ): void {
    this.trails.update(shells);
    this.missileTrails.update(missiles);
    this.slugTrails.update(slugs, frameSeconds);
    this.beams.update([], frameSeconds);
    this.treads.update(tanks, frameSeconds);
    this.chunks.update(frameSeconds);
    this.wreckChunks.update(frameSeconds);
    this.concreteChunks.update(frameSeconds);
    this.lights.update(frameSeconds);
    this.columns.update(frameSeconds);
    this.scorches.update(frameSeconds);
    this.casings.update(frameSeconds);
    this.lasers.update(frameSeconds);
  }

  /** Removes every particle in flight (a new run starts). */
  clear(): void {
    this.trails.clear();
    this.missileTrails.clear();
    this.slugTrails.clear();
    this.beams.clear();
    this.lights.clear();
    this.columns.clear();
    this.scorches.clear();
    this.empBolts.clear();
    this.screens.clear();
    this.canisters.clear();
    this.electric.clear();
    this.casings.clear();
    this.chunks.clear();
    this.wreckChunks.clear();
    this.concreteChunks.clear();
    this.treads.clear();
    for (const scatter of this.scatters.values()) {
      scatter.clear();
    }
    this.fireGlows.clear();
    this.lasers.clear();
    for (const pool of this.pools.values()) {
      for (const system of pool.systems) {
        system.reset();
      }
    }
  }

  dispose(): void {
    this.trails.dispose();
    this.missileTrails.dispose();
    this.slugTrails.dispose();
    this.beams.dispose();
    this.lights.dispose();
    this.columns.dispose();
    this.scorches.dispose();
    this.empBolts.dispose();
    this.canisters.dispose();
    this.electric.dispose();
    this.casings.dispose();
    this.chunks.dispose();
    this.wreckChunks.dispose();
    this.concreteChunks.dispose();
    this.treads.dispose();
    for (const scatter of this.scatters.values()) {
      scatter.dispose();
    }
    this.scatters.clear();
    this.fireGlows.dispose();
    this.lasers.dispose();
    for (const pool of this.pools.values()) {
      for (const system of pool.systems) {
        system.dispose(false);
      }
    }
    this.pools.clear();
    for (const texture of Object.values(this.textures)) {
      texture.dispose();
    }
  }

  private createSystem(
    scene: Scene,
    name: string,
    def: BurstEffectDef,
    capacity = systemCapacity(def),
  ): ParticleSystem {
    const system = new ParticleSystem(`vfx-${name}`, capacity, scene);
    system.particleTexture = this.textures[def.texture];
    system.emitter = Vector3.Zero();
    system.minEmitBox = Vector3.Zero();
    system.maxEmitBox = Vector3.Zero();
    system.emitRate = 0;
    system.manualEmitCount = 0;
    system.updateSpeed = SECONDS_PER_FRAME;
    system.minLifeTime = def.lifetime[0];
    system.maxLifeTime = def.lifetime[1];
    system.minEmitPower = def.speed[0];
    system.maxEmitPower = def.speed[1];
    system.gravity = new Vector3(0, def.gravity, 0);
    const [small, large] = def.size;
    system.addSizeGradient(0, small, large);
    system.addSizeGradient(1, small * def.growth, large * def.growth);
    if (def.colors === undefined) {
      addFade(system, def.color.start, def.color.end, def.fadeFrom ?? 0);
    } else {
      for (const [at, color] of def.colors) {
        system.addColorGradient(at, new Color4(...color));
      }
    }
    for (const [at, factor] of def.speedCurve ?? []) {
      system.addVelocityGradient(at, factor);
    }
    system.blendMode =
      def.blend === 'add' ? ParticleSystem.BLENDMODE_ADD : ParticleSystem.BLENDMODE_STANDARD;
    if (def.stretched) {
      system.billboardMode = ParticleSystem.BILLBOARDMODE_STRETCHED;
    }
    system.renderingGroupId = RENDER_GROUP.effects;
    system.start();
    return system;
  }
}
