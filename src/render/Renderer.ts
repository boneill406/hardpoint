import type { WeaponDef } from '../sim/combat/WeaponDef';
import {
  Color3,
  Color4,
  DirectionalLight,
  SceneInstrumentation,
  ShadowGenerator,
  Engine,
  HemisphericLight,
  Matrix,
  Scene,
  Vector3,
} from '@babylonjs/core';
import { Constants, MeshBuilder, StandardMaterial, Texture } from '@babylonjs/core';
import type { AbstractMesh, Mesh } from '@babylonjs/core';
import type { NavGrid } from '../sim/ai/NavGrid';
import type { Arena } from '../sim/arena/Arena';
import type { ArenaDef } from '../sim/arena/ArenaDef';
import type { Entity, EntityId } from '../sim/core/Entity';
import type { Transform } from '../sim/core/Transform';
import { Vec2 } from '../sim/core/Vec2';
import { Vehicle } from '../sim/vehicles/Vehicle';
import type { Faction } from '../sim/vehicles/Faction';
import type { VehicleDef } from '../sim/vehicles/VehicleDef';
import { SliceCamera, type CameraPreset, type GroundBounds } from './camera/SliceCamera';
import { LookCamera, type LookView } from './camera/LookCamera';
import { fromBabylonPosition, toBabylonPosition } from './coords';
import { RenderBridge, type RenderBridgeOptions } from './RenderBridge';
import { AiDebugView } from './debug/AiDebugView';
import { NavGridView } from './debug/NavGridView';
import { ArenaView } from './views/ArenaView';
import {
  CLASH,
  impactEffects,
  FLAME_BURSTS,
  blastScale,
  SHAKE,
  visualScaleOf,
  EXPLOSION_SIZES,
  type CasingKind,
  type ImpactLook,
  type ImpactSurface,
} from './vfx/effects';
import type { DeathDegree } from './views/wreck/deathDegree';
import { CameraShake } from './camera/CameraShake';
import { RENDER_GROUP } from './renderGroups';
import { castsShadow } from './shadows';
import { createBloom } from './bloom';
import { burnStrength, type BurningTank } from './vfx/tankFire';
import type { TrailedShell } from './vfx/ShellTrails';
import type { DrawnPatch } from './vfx/FireGlows';
import { Hazard } from '../sim/hazards/Hazard';
import { MINE_LOOK } from './views/mineBlink';
import { ELECTRIC, type ElectrifiedBody } from './vfx/ElectricArcs';
import type { TrailedSlug } from './vfx/SlugTrails';
import type { TrackedTank } from './vfx/TreadMarks';
import { CRATE_HEIGHT } from './views/PropView';
import { ParticleHold } from './vfx/ParticleHold';
import { Vfx } from './vfx/Vfx';
import type { DrawnSmoke } from './vfx/SmokeScreens';
import type { Point3 } from './vfx/jaggedLine';
import { streamSpots, type DrawnDroplet } from './vfx/fuelStream';
import { chargeMotes } from './vfx/chargeMotes';
import type { ScatterSpot } from './vfx/Scatter';
import type { BurningSoldier } from './views/infantry/FallenSoldiers';
import { FogView } from './fog/FogView';
import type { SightFan } from './fog/SightFan';
import type { EntityView } from './views/EntityView';
import { InfantryView } from './views/InfantryView';
import { soldierSheetUrl, soldierTexture } from './views/infantry/soldierModel';
import { TankView } from './views/TankView';
import { SentryView } from './views/SentryView';
import { BarricadeView } from './views/BarricadeView';
import { Prop } from '../sim/arena/Prop';
import { BARRICADE_WEAR, wearStage } from './views/barricadeMotion';
import { damageEffects, damageVent, steadyPuffs } from './views/tank/damageLook';
import { WalkerView } from './views/WalkerView';
import { WreckView } from './views/WreckView';
import { Projectile } from '../sim/combat/Projectile';
import { readSheet } from './pictures/sheetColors';
import { warmUpShots } from './warmUpShots';
import { warmUpSoldier } from './warmUpSoldier';
import { warmUpWreck } from './warmUpWreck';
import type { Death } from './views/infantry/deaths';
import { RagdollWorld } from './ragdoll/RagdollWorld';
import type { MuzzlePose } from './views/muzzlePose';
import { ModelPictures, type ListedPicture } from './pictures/ModelPictures';
import { VehicleTopViews, type VehicleTopView } from './VehicleTopViews';
import { FLIGHT_HEIGHT, ProjectileView } from './views/ProjectileView';

/** Sentry effects (walker spike): sizes relative to each effect's defaults, and the turret's height (u). */
const SENTRY_EFFECTS = {
  height: 0.7,
  deployDust: 1,
  blast: 0.55,
  sparks: 0.5,
  smoke: 0.7,
} as const;

/** How far (u) below a damaged tank's smoke its embers start, and how high the sparks off its hull do. */
const EMBERS_BELOW_SMOKE = 0.07;
const HULL_SPARK_HEIGHT = 0.82;
/** Embers a second off a wreck burning fully (wrecks plan W2). */
const WRECK_EMBERS = 6;
/** How high a wreck's pieces start from when it is shot apart (u): its hull and turret. */
const WRECK_DEBRIS_HEIGHT = 0.9;

/** Barricade effects: how high its sparks and smoke start (u) and their sizes. */
const BARRICADE_EFFECTS = {
  height: 0.6,
  deployDust: 0.8,
  sparks: 0.6,
  smoke: 0.8,
  wornSparks: 0.3,
} as const;

/** Three points along a barricade (its middle and near each end), where its effects play. */
function barricadePoints(center: Vec2, heading: number, width: number): readonly Vec2[] {
  const across = Vec2.fromHeading(heading + Math.PI / 2).scale(width / 3);
  return [center.sub(across), center, center.add(across)];
}

/** A position on the canvas in CSS pixels from its top-left. */
export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

export interface RendererOptions extends RenderBridgeOptions {
  /** Static arena geometry to build (floor, walls, gates). */
  readonly arena: Arena;
  /** Draw the 2 u debug grid on the floor (`?grid=on`). */
  readonly grid: boolean;
  /** Camera angle, distance and field of view (`?cam=`). */
  readonly camera: CameraPreset;
  /** `?nav=on`: tint blocked navigation cells. */
  readonly nav: boolean;
  /** `?ai=on`: draw enemy paths and firing spots. */
  readonly ai: boolean;
  /** Screen shake on (`?shake=off` turns it off, M6-1b). */
  readonly shake: boolean;
  /** Sun shadows on (`?shadows=off` turns them off, for the M7 performance check). */
  readonly shadows: boolean;
  /** Highest pixel density to render at (`?res=1|1.5|2`; screens below it render at their own). */
  readonly renderScale: number;
  /** Bloom on (`?bloom=off` turns it off, M6-5). */
  readonly bloom: boolean;
  /** Soldiers shot or burned dead fall as ragdolls (ragdolls, on by default, `?ragdoll=off`, ragdoll plan R1b): Jolt loads in `warmUp`. */
  readonly ragdolls: boolean;
}

/**
 * The sun (M6-7a): high, in front of the camera and to the right, so shadows
 * fall up-screen and to the left, short enough not to hide tanks behind cover.
 * 1024² over a ~48 u arena is ~4.7 cm per texel; PCF softens the edges
 * (2048² cost ~10 fps on Brendan's machine, M7 quick wins).
 */
const SUN = {
  direction: new Vector3(-0.4, -1, 0.6).normalize(),
  distance: 60,
  mapSize: 1024,
  bias: 0.004,
  normalBias: 0.02,
  /** Arenas up to this big (u) are shadowed whole; on bigger ones, only what is within `nearView` of the view's middle. */
  wholeArena: 60,
  nearView: 24,
  /** 0 = black shadows, 1 = none: keep them soft so tanks in shade stay readable. */
  darkness: 0.28,
};

/** How far behind the cannon's breech (u) its spent case comes out: the turret's back. */
const CANNON_CASE_BEHIND_BREECH = 0.9;

/** What the debug views need each frame; ignored when they are off. */
export interface DebugState {
  readonly navGrid: NavGrid | undefined;
  readonly vehicles: readonly Vehicle[];
}

/**
 * Owns the Babylon engine and scene. Presentation only (ADR-0003): it reads
 * simulation state through `RenderBridge`, never writes it. The app layer owns
 * the frame loop and calls `render()` once per animation frame, after the ticks.
 */
/** Spark bursts a second on a tank an EMP has knocked out (cosmetic). */
const CRACKLE_RATE = 14;
/** The flame projector's globs (walker spike; Brendan): one between each pair of droplets up to 0.8 u apart. */
const FUEL_STREAM = { between: 1, maxGap: 0.8 };
/** Where EMP bolts meet what they struck (u up): a tank's hull, a mine's lid. */
const BOLT_HEIGHT = { tank: 0.65, other: 0.14 };
/** Shots that aren't fired from a muzzle but put down on the floor, whatever carries them. */
const DEPLOYED: readonly ImpactLook[] = ['mine', 'smoke', 'sentry', 'barricade'];

/** Spark bursts a second on a mine an EMP has knocked out. */
const MINE_CRACKLE_RATE = 2;

/** Beyond the arena: near black from above, a dusk haze where the horizon shows. */
const BACKDROP = {
  top: new Color4(0.07, 0.08, 0.09, 1),
  look: new Color4(0.36, 0.4, 0.46, 1),
};
/** Puts something behind the camera this many screens out to its side, for the edge arrows. */
const FAR_ASIDE = 10;

/** Frames drawn before the game appears (`Renderer.warmUp`). */
const WARM_UP_FRAMES = 12;
/** The longest `warmUp` waits (ms) for the soldiers' texture sheets. */
const SHEETS_WAIT_MS = 5000;
/** No entity has this id: the camera follows nothing. */
const NOBODY = -1;

/** The ground the camera may frame: the arena out to its walls' outer edges. */
function groundBounds(arena: Arena): GroundBounds {
  const edgeX = arena.halfWidth + arena.def.wall.thickness;
  const edgeZ = arena.halfDepth + arena.def.wall.thickness;
  const edgeHeight = arena.def.wall.height;
  return { minX: -edgeX, maxX: edgeX, minZ: -edgeZ, maxZ: edgeZ, edgeHeight };
}

/** A bright ring on the floor. */
function landingRing(scene: Scene): Mesh {
  const ring = MeshBuilder.CreateTorus(
    'landing-mark',
    { diameter: 1.4, thickness: 0.09, tessellation: 32 },
    scene,
  );
  const material = new StandardMaterial('landing-mark-mat', scene);
  material.emissiveColor = new Color3(0.95, 0.9, 0.72);
  material.disableLighting = true;
  material.alpha = 0.85;
  // Over everything: a lob often lands behind the cover you're looking at.
  material.depthFunction = Constants.ALWAYS;
  ring.renderingGroupId = RENDER_GROUP.effects;
  ring.material = material;
  ring.isPickable = false;
  return ring;
}

export class Renderer {
  private readonly engine: Engine;
  private readonly scene: Scene;
  private paused = false;
  private readonly particleHold = new ParticleHold();
  private readonly topViews: VehicleTopViews;
  private readonly pictures: ModelPictures;
  private readonly sliceCamera: SliceCamera;
  private readonly lookCamera: LookCamera;
  private lookView: LookView | undefined;
  /** Where a lobbed shot will land, drawn on the floor (chase and first person only). */
  private landingMark: Mesh | undefined;
  private readonly bridge: RenderBridge;
  /** Whether soldiers wear the models (`?body=`), whose texture sheets `warmUp` loads. */
  private readonly wearsModels: boolean;
  /** Tanks drawn last frame, so EMP bolts know a hull from a mine. */
  private drawnTankIds = new Set<EntityId>();
  /** Each barricade's wear stage last frame, to mark each drop (`drawWornCover`). */
  private readonly coverStages = new Map<EntityId, number>();
  /** Each damaged tank's fraction of a smoke puff owed (`steadyPuffs`); dropped when it's gone. */
  private readonly smokeOwed = new Map<EntityId, number>();
  /** The same for each wreck's smoke (wrecks plan W2). */
  private readonly wreckSmokeOwed = new Map<WreckView, number>();
  /** Which of a vehicle's twin vents smokes next: 1 or -1. */
  private readonly smokeSide = new Map<EntityId, 1 | -1>();
  /** Each laser now charging, and the seed its sparks are scattered by (`chargeMotes`). */
  private charges: ReadonlyMap<string, number> = new Map();
  private arenaView: ArenaView;
  /** Fog of war: the haze over ground out of sight, each vehicle not fully shown, and how strongly each view was last drawn. */
  private fogView: FogView;
  private fading: ReadonlyMap<EntityId, number> = new Map();
  private readonly shownAt = new WeakMap<EntityView, number>();
  private arenaDef: ArenaDef;
  private arena: Arena;
  /** Whether the dead fall into physics (ragdolls, on by default, `?ragdoll=off`), and the world they and wrecks' parts fall in once loaded. */
  private readonly wantsRagdolls: boolean;
  private ragdolls: RagdollWorld | undefined;
  private readonly showGrid: boolean;
  private readonly vfx: Vfx;
  private readonly shaker = new CameraShake(SHAKE);
  private readonly instrumentation: SceneInstrumentation;
  private shakeOn: boolean;
  private readonly navView: NavGridView | undefined;
  private readonly aiView: AiDebugView | undefined;

  constructor(canvas: HTMLCanvasElement, options: RendererOptions) {
    // antialias on; adaptToDeviceRatio so it renders crisply on Retina screens.
    this.engine = new Engine(canvas, true, undefined, true);
    // Cap the render resolution (M7 quick wins): on a Retina screen full density is 4× the
    // pixels, and shadows, bloom and silhouettes all pay per pixel. `?res=`.
    this.engine.setHardwareScalingLevel(
      1 / Math.min(window.devicePixelRatio || 1, options.renderScale),
    );
    this.scene = new Scene(this.engine);
    // We never use Babylon's own pointer picking (aim casts its own ray at the floor), and by
    // default it tests every mesh under the mouse on each move: wasted CPU (M7 performance).
    this.scene.skipPointerMovePicking = true;
    this.scene.clearColor = BACKDROP.top;

    this.createLights(options.shadows);
    this.arenaView = new ArenaView(this.scene, options.arena, options.grid);
    this.fogView = new FogView(this.scene, options.arena);
    this.showGrid = options.grid;

    this.arenaDef = options.arena.def;
    this.arena = options.arena;
    this.wantsRagdolls = options.ragdolls;
    this.sliceCamera = new SliceCamera(this.scene, options.camera, groundBounds(options.arena));
    this.lookCamera = new LookCamera(this.sliceCamera.camera);
    this.measureCameraView();
    if (options.bloom) {
      createBloom(this.scene, this.sliceCamera.camera);
    }

    this.bridge = new RenderBridge(this.scene, options);
    this.bridge.setArena(options.arena);
    this.wearsModels = options.soldiers !== undefined;
    this.topViews = new VehicleTopViews(this.scene, this.bridge);
    this.pictures = new ModelPictures(this.scene, this.bridge);
    this.vfx = new Vfx(this.scene, FLIGHT_HEIGHT.slug);
    this.instrumentation = new SceneInstrumentation(this.scene);
    // Groups after the arena keep its depth buffer: silhouettes test against it,
    // tanks and effects depth-sort against everything before them (RENDER_GROUP).
    for (const group of [RENDER_GROUP.silhouettes, RENDER_GROUP.tanks, RENDER_GROUP.effects]) {
      this.scene.setRenderingAutoClearDepthStencil(group, false, false, false);
    }
    this.shakeOn = options.shake;
    this.navView = options.nav ? new NavGridView(this.scene) : undefined;
    this.aiView = options.ai ? new AiDebugView(this.scene) : undefined;
  }

  /**
   * Draws a shot, a casing, an explosion and a breaking crate out of sight
   * before the game appears (P59). The graphics card compiles the shader for
   * each kind of thing the first time it's drawn; left until play, that froze
   * the game for up to 0.4 s at the first shot on a browser new to it.
   */
  async warmUp(): Promise<void> {
    // Wrecks throw their parts in it (W3b): always loaded, but only waited for when the dead fall in it too.
    const physics = this.loadPhysics();
    if (this.wantsRagdolls) {
      await physics;
    }
    if (this.wearsModels) {
      // A mesh is drawn only once its texture has loaded: left until the first soldier of a
      // side appeared, his sheet kept him unseen (but for his shadow) for his first frames.
      // A sheet that fails to load never says so: the wait is capped, so loading goes on.
      const sheets = (['insurgent', 'player'] as const).map((side) =>
        soldierTexture(this.scene, side),
      );
      await Promise.race([
        new Promise<void>((resolve) => Texture.WhenAllReady(sheets, resolve)),
        new Promise((resolve) => setTimeout(resolve, SHEETS_WAIT_MS)),
      ]);
      // For pictures of soldiers (the garage, the summary); nothing waits for it.
      for (const side of ['insurgent', 'player'] as const) {
        void readSheet(soldierTexture(this.scene, side), soldierSheetUrl(side));
      }
    }
    const canvas = this.engine.getRenderingCanvas();
    const extras = [...warmUpShots(), warmUpSoldier(), warmUpWreck()];
    canvas?.style.setProperty('visibility', 'hidden');
    this.vfx.explode(Vec2.ZERO);
    this.vfx.breakCrate(Vec2.ZERO, 1, 1, CRATE_HEIGHT);
    this.vfx.breakWreck(Vec2.ZERO, 0, 3, 1.8, WRECK_DEBRIS_HEIGHT);
    this.vfx.eject('cannon', Vec2.ZERO, 1, 0);
    // Shaders compile in the background, so a mesh may need a few frames before it is first drawn.
    for (let frame = 0; frame < WARM_UP_FRAMES; frame++) {
      this.render(extras, 1, NOBODY, 1 / 60);
      // Not an animation frame: those stop while the tab is hidden, and loading would hang.
      await new Promise((resolve) => setTimeout(resolve, 16));
    }
    this.resetWorld();
    canvas?.style.removeProperty('visibility');
  }

  /** A kind of vehicle in a side's colors, sized to stand in a line with others (P47). */
  listedVehicle(def: VehicleDef, faction: Faction): ListedPicture {
    return this.pictures.listedVehicle(def, faction);
  }

  /** A weapon by itself in color, or what a deployable puts down, for its card (garage plan step 3). */
  weaponPicture(def: WeaponDef): string {
    return this.pictures.weapon(def);
  }

  /** A kind of vehicle in color, from ahead and above, in your colors. */
  vehiclePicture(def: VehicleDef): string {
    return this.pictures.vehicle(def);
  }

  /** A squad in color, in your colors: its leader and two of the others. */
  squadPicture(leader: VehicleDef, others: readonly VehicleDef[]): string {
    return this.pictures.squad(leader, others);
  }

  /** A kind of vehicle from above, in your colors, for the hull compass (C10). */
  vehicleTopView(def: VehicleDef): VehicleTopView {
    return this.topViews.of(def);
  }

  /**
   * Draws one frame: `alpha` (0..1) is how far real time is into the next tick
   * (`FixedClock`). The camera eases after `followId`'s drawn position.
   * `frameSeconds` is real time since the last frame, for view-only animation
   * and the camera ease.
   */
  render(
    entities: readonly Entity[],
    alpha: number,
    followId: EntityId,
    frameSeconds: number,
  ): void {
    if (this.paused) {
      this.drawFrame(); // the world as it was: nothing of the frame's motion is stepped
      return;
    }
    // Before the views: a corpse is drawn where this frame's steps leave him.
    this.ragdolls?.syncProps(entities);
    this.ragdolls?.step(frameSeconds);
    this.bridge.sync(entities, alpha, frameSeconds);
    this.arenaView.update(frameSeconds);
    this.fogView.update(frameSeconds);
    this.fadeUnseen(entities);
    const shown = entities.filter((entity) => this.isShown(entity.id));
    this.vfx.update(
      this.drawnTrailed(entities, 'shell'),
      this.drawnTrailed(entities, 'missile'),
      this.drawnSlugs(entities),
      this.drawnTanks(shown),
      frameSeconds,
    );
    this.drawFootfalls(entities);
    this.drawNapalm(shown);
    this.drawDisabled(shown, frameSeconds);
    this.drawWornCover(entities, frameSeconds);
    this.drawDamagedTanks(shown, frameSeconds);
    this.drawWrecks(frameSeconds);
    this.drawSmoke(entities, frameSeconds);
    this.drawnTankIds = new Set(
      entities.filter((entity) => entity instanceof Vehicle).map((entity) => entity.id),
    );
    this.vfx.drawEmpBolts(frameSeconds, this.boltLocator);
    this.chargeGlows(shown);
    const followed = this.bridge.drawnTransform(followId);
    const self = this.bridge.viewOf(followId);
    if (self instanceof InfantryView) {
      self.seeThrough(this.lookView?.rig.eyes === true);
    }
    const center = this.lookView?.at ?? followed?.position;
    if (center !== undefined) {
      const shake = this.shaker.update(frameSeconds);
      if (this.lookView === undefined) {
        this.sliceCamera.follow(center, frameSeconds, shake);
      } else {
        this.lookCamera.place(center, this.lookView, shake);
      }
    }
    this.drawFrame();
  }

  /**
   * Paused, the world is drawn still (S4): views, effects, bodies, wrecks,
   * treads and the camera aren't stepped, and Babylon's particles are held
   * where they are (`ParticleHold`). It is still drawn, for a resized window.
   */
  setPaused(paused: boolean): void {
    if (paused === this.paused) {
      return;
    }
    this.paused = paused;
    if (paused) {
      this.particleHold.hold(this.scene);
    } else {
      this.particleHold.release();
    }
  }

  private drawFrame(): void {
    // Our own frame loop drives rendering (the sim's fixed ticks come first), so do what
    // Babylon's runRenderLoop would: beginFrame measures the frame time. Without it Babylon
    // assumes 1 ms frames and runs particles and animations at ~6% speed (M6-1c).
    this.engine.beginFrame();
    this.scene.render();
    this.engine.endFrame();
  }

  /** Looks from the player's tank; undefined returns to the overhead camera, which snaps to the tank. */
  look(view: LookView | undefined): void {
    if ((view === undefined) !== (this.lookView === undefined)) {
      this.scene.clearColor = view === undefined ? BACKDROP.top : BACKDROP.look;
      this.sliceCamera.reset();
    }
    this.lookView = view;
  }

  /** Marks where a lobbed shot would land, or hides the mark. */
  markLanding(point: Vec2 | undefined): void {
    if (point !== undefined && this.landingMark === undefined) {
      this.landingMark = landingRing(this.scene);
    }
    this.landingMark?.setEnabled(point !== undefined);
    if (point !== undefined) {
      this.landingMark?.position.copyFrom(toBabylonPosition(point, 0.06));
    }
  }

  /** Dust and a print under every walker foot that came down this frame. */
  private drawFootfalls(entities: readonly Entity[]): void {
    for (const entity of entities) {
      const view = this.bridge.viewOf(entity.id);
      if (view instanceof WalkerView) {
        const steps = view.takeFootfalls();
        for (const { position, heading } of this.isShown(entity.id) ? steps : []) {
          this.vfx.footfall(position, heading);
        }
      }
    }
  }

  /** Tanks as drawn this frame (interpolated), for their tread marks. */
  private drawnTanks(entities: readonly Entity[]): TrackedTank[] {
    const tanks: TrackedTank[] = [];
    for (const entity of entities) {
      const view = this.bridge.viewOf(entity.id);
      const drawn = this.bridge.drawnTransform(entity.id);
      if (view instanceof TankView && drawn !== undefined) {
        tanks.push({
          id: entity.id,
          position: drawn.position,
          heading: drawn.heading,
          trackOffset: view.trackOffset,
        });
      }
    }
    return tanks;
  }

  /**
   * Cannon shells, or missiles whose motor has lit, as drawn this frame
   * (interpolated), for their smoke trails.
   */
  private drawnTrailed(entities: readonly Entity[], look: 'shell' | 'missile'): TrailedShell[] {
    const shells: TrailedShell[] = [];
    for (const entity of entities) {
      if (
        !(entity instanceof Projectile) ||
        entity.weapon.projectile.look !== look ||
        !entity.motorLit
      ) {
        continue;
      }
      const view = this.bridge.viewOf(entity.id);
      if (view instanceof ProjectileView) {
        shells.push({
          id: entity.id,
          position: view.position,
          height: view.height,
          scale: visualScaleOf(entity.weapon),
        });
      }
    }
    return shells;
  }

  /** Every soldier on fire, alive or fallen: small flames on his body, where a tank's would swallow him. */
  private burningSoldiers(entities: readonly Entity[]): BurningSoldier[] {
    const alive = entities.flatMap((entity) => {
      const view = this.bridge.viewOf(entity.id);
      return (view instanceof InfantryView ? view.burning() : undefined) ?? [];
    });
    return [...alive, ...this.bridge.fallen.burning()];
  }

  /** Every other vehicle on fire (`Vehicle.burning`), where it is drawn. */
  private burningTanks(entities: readonly Entity[]): BurningTank[] {
    const wrecks = this.bridge.wrecks().flatMap((wreck) => wreck.fire() ?? []);
    return [...wrecks, ...this.burningVehicles(entities)];
  }

  private burningVehicles(entities: readonly Entity[]): BurningTank[] {
    return entities.flatMap((entity): BurningTank[] => {
      const drawn =
        entity instanceof Vehicle && entity.burning.active && entity.infantry === undefined
          ? this.bridge.drawnTransform(entity.id)
          : undefined;
      return entity instanceof Vehicle && drawn !== undefined
        ? [
            {
              ...drawn,
              ...entity.def.hull,
              strength: burnStrength(entity.burning.secondsLeft),
            },
          ]
        : [];
    });
  }

  /**
   * Damaged tanks show it (P5, Brendan): engine smoke below half
   * health, sparks and a smolder of embers below a quarter, building as health
   * falls (`damageEffects`). The player's too since P28; sentries are left
   * out. Cosmetic randomness, so `Math.random`.
   */
  private drawDamagedTanks(entities: readonly Entity[], frameSeconds: number): void {
    const present = new Set(entities.map((entity) => entity.id));
    for (const id of this.smokeOwed.keys()) {
      if (!present.has(id)) {
        this.smokeOwed.delete(id);
        this.smokeSide.delete(id);
      }
    }
    for (const entity of entities) {
      if (!(entity instanceof Vehicle) || entity.def.locomotion.kind === 'static') {
        continue;
      }
      if (entity.infantry !== undefined) {
        continue;
      }
      const { current, max } = entity.health;
      const look = damageEffects(current / max);
      if (look.smokePerSecond === 0) {
        continue;
      }
      const drawn = this.bridge.drawnTransform(entity.id);
      if (drawn === undefined) {
        continue;
      }
      const { length, width } = entity.def.hull;
      const forward = Vec2.fromHeading(drawn.heading);
      const vent = damageVent(entity.def.look);
      const deck = drawn.position.add(forward.scale(length * vent.forward));
      const right = Vec2.fromHeading(drawn.heading + Math.PI / 2);
      const onDeck = (side: number): Vec2 =>
        deck
          .add(forward.scale((Math.random() * 2 - 1) * vent.along))
          .add(right.scale(side * (vent.apart ?? 0) + (Math.random() * 2 - 1) * vent.across));
      const puffs = steadyPuffs(
        this.smokeOwed.get(entity.id) ?? 0,
        look.smokePerSecond,
        frameSeconds,
      );
      this.smokeOwed.set(entity.id, puffs.carry);
      const smoke = look.heavySmoke ? 'damageSmokeHeavy' : 'damageSmoke';
      for (let i = 0; i < puffs.count; i++) {
        // Twin vents take turns, so both plumes stay steady.
        const side = this.smokeSide.get(entity.id) ?? 1;
        this.smokeSide.set(entity.id, side === 1 ? -1 : 1);
        this.vfx.burst(smoke, onDeck(side), vent.height, Vec2.ZERO);
      }
      // Sparks from anywhere on the hull, not just the deck (Brendan, P6c).
      const onHull = (): Vec2 =>
        drawn.position
          .add(forward.scale((Math.random() - 0.5) * length * 0.9))
          .add(right.scale((Math.random() - 0.5) * width * 0.9));
      if (Math.random() < look.sparksPerSecond * frameSeconds) {
        this.vfx.burst('damageSparks', onHull(), HULL_SPARK_HEIGHT, Vec2.ZERO);
      }
      if (Math.random() < look.smolderPerSecond * frameSeconds) {
        this.vfx.burst(
          'damageEmbers',
          onDeck(Math.random() < 0.5 ? -1 : 1),
          vent.height - EMBERS_BELOW_SMOKE,
          Vec2.ZERO,
        );
      }
    }
  }

  /**
   * Wrecks smoke from their engines (wrecks plan W2, `wreckSmoke`): thick and
   * black at first, then thin, a little for as long as they stand; embers
   * drift up while they burn. Cosmetic randomness, so `Math.random`.
   */
  private drawWrecks(frameSeconds: number): void {
    const wrecks = this.bridge.wrecks();
    for (const view of this.wreckSmokeOwed.keys()) {
      if (!wrecks.includes(view)) {
        this.wreckSmokeOwed.delete(view);
      }
    }
    for (const view of wrecks) {
      const smoke = view.smoke();
      const { position, heading } = view.transform;
      const { length, width } = view.hull;
      const vent = damageVent(view.wreck.def.look);
      const forward = Vec2.fromHeading(heading);
      const right = Vec2.fromHeading(heading + Math.PI / 2);
      const deck = position.add(forward.scale(length * vent.forward));
      const onDeck = (): Vec2 =>
        deck
          .add(forward.scale((Math.random() * 2 - 1) * vent.along))
          .add(right.scale((Math.random() * 2 - 1) * Math.max(vent.across, width * 0.25)));
      const puffs = steadyPuffs(this.wreckSmokeOwed.get(view) ?? 0, smoke.perSecond, frameSeconds);
      this.wreckSmokeOwed.set(view, puffs.carry);
      const effect = smoke.heavy ? 'damageSmokeHeavy' : 'damageSmoke';
      for (let i = 0; i < puffs.count; i++) {
        this.vfx.burst(effect, onDeck(), vent.height, Vec2.ZERO);
      }
      const fire = view.fire();
      if (fire !== undefined && Math.random() < WRECK_EMBERS * fire.strength * frameSeconds) {
        this.vfx.burst('damageEmbers', onDeck(), vent.height - EMBERS_BELOW_SMOKE, Vec2.ZERO);
      }
    }
  }

  /**
   * A wreck burnt out (`WreckBurntOut`: too many, in a gate's way, on a
   * respawn spot): a last puff of smoke and dust along it, and it sinks into
   * the floor (W2).
   */
  wreckBurntOut(id: EntityId): void {
    const view = this.bridge.viewOf(id);
    if (view instanceof WreckView) {
      const { position, heading } = view.transform;
      const forward = Vec2.fromHeading(heading);
      for (const along of [-0.35, 0, 0.35]) {
        const spot = position.add(forward.scale(along * view.hull.length));
        this.vfx.burst('muzzleSmoke', spot, 0.5, Vec2.ZERO);
        this.vfx.burst('dustSmall', spot, 0.05, Vec2.ZERO);
      }
    }
    this.bridge.burnOut(id);
  }

  /** A shot struck a wreck, leaving it `healthLeft` (W7): a chunk of it may come off. */
  wreckStruck(id: EntityId, point: Vec2, healthLeft: number): void {
    const view = this.bridge.viewOf(id);
    if (view instanceof WreckView) {
      view.struck(point, healthLeft);
    }
  }

  /**
   * A wreck was shot apart (`BarricadeHit` destroying it, W4, W7): a small
   * bang, a scorch and small bits, and what was still on it flung off in
   * pieces of itself, which lie a while and sink (`RenderBridge.shatter`).
   * With no physics yet its view just goes with its prop.
   */
  wreckShotApart(id: EntityId, point: Vec2): void {
    const view = this.bridge.viewOf(id);
    if (view instanceof WreckView) {
      const { position, heading } = view.transform;
      const { length, width } = view.hull;
      this.vfx.breakWreck(position, heading, length, width, WRECK_DEBRIS_HEIGHT);
      if (view.shatter(point)) {
        this.bridge.shatter(id);
      }
    }
  }

  /**
   * Barricades show their wear (walker spike; Brendan: a gradual darkening
   * didn't read): each drop to a worse stage (`wearStage`) bursts sparks and
   * grit along it, and a wrecked one spits sparks (no smoke: steel doesn't, Brendan). The view
   * leans and darkens its panels. Cosmetic randomness, so `Math.random`.
   */
  private drawWornCover(entities: readonly Entity[], frameSeconds: number): void {
    const seen = new Set<EntityId>();
    for (const entity of entities) {
      if (!(entity instanceof Prop) || entity.health === undefined) {
        continue;
      }
      seen.add(entity.id);
      const { position, heading } = entity.transform;
      const width = entity.size.width;
      const stage = wearStage(entity.health.current / entity.health.max);
      const before = this.coverStages.get(entity.id) ?? 0;
      this.coverStages.set(entity.id, stage);
      if (stage > before) {
        for (const along of barricadePoints(position, heading, width)) {
          this.vfx.burst(
            'missileSparks',
            along,
            BARRICADE_EFFECTS.height,
            Vec2.ZERO,
            BARRICADE_EFFECTS.sparks,
          );
          this.vfx.burst(
            'dustSmall',
            along,
            BARRICADE_EFFECTS.height,
            Vec2.ZERO,
            BARRICADE_EFFECTS.deployDust,
          );
        }
      }
      const look = BARRICADE_WEAR[stage];
      if (look === undefined) {
        continue;
      }
      const spot = (): Vec2 =>
        position.add(
          Vec2.fromHeading(heading + Math.PI / 2).scale((Math.random() - 0.5) * width * 0.9),
        );
      if (Math.random() < look.sparksPerSecond * frameSeconds) {
        this.vfx.burst(
          'missileSparks',
          spot(),
          BARRICADE_EFFECTS.height,
          Vec2.ZERO,
          BARRICADE_EFFECTS.wornSparks,
        );
      }
    }
    for (const id of this.coverStages.keys()) {
      if (!seen.has(id)) {
        this.coverStages.delete(id);
      }
    }
  }

  /**
   * Tanks an EMP knocked out crackle (walker spike): about `CRACKLE_RATE`
   * small blue spark bursts a second each, at random spots on the hull.
   * Cosmetic randomness, so `Math.random` (render layer, not the sim).
   */
  private drawDisabled(entities: readonly Entity[], frameSeconds: number): void {
    const electrified: ElectrifiedBody[] = [];
    for (const entity of entities) {
      if (entity instanceof Hazard && entity.mine?.isDisabled === true) {
        // A knocked-out mine: the same electricity, small; its lamp stays dark (Brendan).
        const size = MINE_LOOK.diameter;
        const look = ELECTRIC.mine;
        electrified.push({
          id: entity.id,
          transform: entity.transform,
          length: size,
          width: size,
          look,
        });
        if (Math.random() < MINE_CRACKLE_RATE * frameSeconds) {
          this.vfx.crackle(entity.transform.position, 0.12, 0.35);
        }
        continue;
      }
      if (!(entity instanceof Vehicle) || !entity.disabled.active) {
        continue;
      }
      const drawn = this.bridge.drawnTransform(entity.id) ?? entity.transform;
      const hull = entity.def.hull;
      electrified.push({
        id: entity.id,
        transform: drawn,
        length: hull.length,
        width: hull.width,
        look: ELECTRIC.tank,
      });
      if (Math.random() > CRACKLE_RATE * frameSeconds) {
        continue;
      }
      const { length, width } = entity.def.hull;
      const along = Vec2.fromHeading(drawn.heading).scale((Math.random() - 0.5) * length * 0.8);
      const across = Vec2.fromHeading(drawn.heading + Math.PI / 2).scale(
        (Math.random() - 0.5) * width * 0.8,
      );
      this.vfx.crackle(drawn.position.add(along).add(across), 0.5 + Math.random() * 0.5);
    }
    this.vfx.electrify(electrified, frameSeconds);
  }

  /** An EMP went off (`EmpBurst`): a flash, and lightning to each tank and mine it knocked out. */
  empBurst(point: Vec2, radius: number, struck: readonly EntityId[]): void {
    this.vfx.empBurst(point, radius, struck, this.boltLocator);
  }

  /** A sentry was set down (`SentryDeployed`): a puff of dust where its feet land; the view unfolds. */
  sentryDeployed(point: Vec2): void {
    this.vfx.burst('dustSmall', point, 0.05, Vec2.ZERO, SENTRY_EFFECTS.deployDust);
  }

  /** A sentry was destroyed: a small blast, not a tank's explosion (no smoke column or scorch). */
  sentryDestroyed(id: EntityId, fallback: Vec2): void {
    const point = this.bridge.drawnTransform(id)?.position ?? fallback;
    this.vfx.blast(point, SENTRY_EFFECTS.height, SENTRY_EFFECTS.blast);
  }

  /** A sentry's time ran out (`VehicleExpired`): it shuts down with a spit of sparks and smoke. */
  sentryShutDown(point: Vec2): void {
    this.vfx.burst('missileSparks', point, SENTRY_EFFECTS.height, Vec2.ZERO, SENTRY_EFFECTS.sparks);
    this.vfx.burst('muzzleSmoke', point, SENTRY_EFFECTS.height, Vec2.ZERO, SENTRY_EFFECTS.smoke);
  }

  /** A barricade was stood up (`BarricadeDeployed`): dust along its base as the panels swing up. */
  barricadeDeployed(point: Vec2, heading: number, width: number): void {
    for (const along of barricadePoints(point, heading, width)) {
      this.vfx.burst('dustSmall', along, 0.05, Vec2.ZERO, BARRICADE_EFFECTS.deployDust);
    }
  }

  /** A barricade was shot down (`BarricadeHit`, destroyed): sparks, grit and smoke along it. */
  barricadeDestroyed(point: Vec2, heading: number, width: number): void {
    for (const along of barricadePoints(point, heading, width)) {
      this.vfx.burst(
        'missileSparks',
        along,
        BARRICADE_EFFECTS.height,
        Vec2.ZERO,
        BARRICADE_EFFECTS.sparks,
      );
      this.vfx.burst(
        'muzzleSmoke',
        along,
        BARRICADE_EFFECTS.height,
        Vec2.ZERO,
        BARRICADE_EFFECTS.smoke,
      );
      this.vfx.burst('dustSmall', along, 0.05, Vec2.ZERO, BARRICADE_EFFECTS.deployDust);
    }
  }

  /** A barricade was taken down for a new one (`BarricadeLowered`): a puff of dust where it stood. */
  barricadeLowered(point: Vec2, heading: number, width: number): void {
    this.barricadeDeployed(point, heading, width);
  }

  /** A smoke launcher fired (`SmokePopped`): smoke thrown out round the tank. */
  smokePopped(point: Vec2): void {
    this.vfx.smokePop(point);
  }

  /** Where an EMP bolt meets an entity: a tank's hull top, a mine's lid, as drawn now. */
  private readonly boltLocator = (id: EntityId): Point3 | undefined => {
    const drawn = this.bridge.drawnTransform(id);
    if (drawn === undefined) {
      return undefined;
    }
    const height = this.drawnTankIds.has(id) ? BOLT_HEIGHT.tank : BOLT_HEIGHT.other;
    return { x: drawn.position.x, y: height, z: drawn.position.z };
  };

  /** The smoke screens this frame, for the cloud (walker spike). */
  private drawSmoke(entities: readonly Entity[], frameSeconds: number): void {
    const screens: DrawnSmoke[] = [];
    for (const entity of entities) {
      const smoke = entity instanceof Hazard ? entity.smoke : undefined;
      if (smoke !== undefined) {
        screens.push({
          id: entity.id,
          position: entity.transform.position,
          radius: smoke.def.radius,
          strength: smoke.strength,
        });
      }
    }
    this.vfx.smokeScreens(screens, frameSeconds);
  }

  /**
   * The flame projector (walker spike): each droplet in the air where it is
   * drawn, at its height on the arc, and each napalm patch
   * and burning tank.
   */
  private drawNapalm(entities: readonly Entity[]): void {
    const droplets: DrawnDroplet[] = [];
    const patches: DrawnPatch[] = [];
    for (const entity of entities) {
      if (entity instanceof Hazard) {
        const fire = entity.fire;
        if (fire !== undefined) {
          patches.push({
            position: entity.transform.position,
            radius: fire.def.radius,
            strength: fire.strength,
          });
        }
        continue;
      }
      if (!(entity instanceof Projectile) || entity.weapon.projectile.look !== 'fuel') {
        continue;
      }
      const view = this.bridge.viewOf(entity.id);
      if (view instanceof ProjectileView && entity.airHeight !== undefined) {
        droplets.push({
          id: entity.id,
          owner: entity.owner,
          position: view.position,
          height: view.height,
        });
      }
    }
    this.vfx.napalm(
      streamSpots(droplets, FUEL_STREAM.between, FUEL_STREAM.maxGap),
      patches,
      this.burningTanks(entities),
      this.burningSoldiers(entities),
    );
  }

  /**
   * Each laser that is charging: a red glow at its emitter and light on the
   * floor, both growing with the charge, and sparks drawn in (P57).
   */
  private chargeGlows(entities: readonly Entity[]): void {
    const motes: ScatterSpot[] = [];
    const charging = new Map<string, number>();
    for (const entity of entities) {
      if (!(entity instanceof Vehicle)) {
        continue;
      }
      const view = this.bridge.viewOf(entity.id);
      for (const mount of entity.mounts) {
        const prime = mount.weapon.describe().find((status) => status.kind === 'prime');
        if (prime?.kind === 'prime' && prime.phase === 'charging') {
          const muzzle = entity.muzzlePosition(mount);
          const height = view?.muzzlePose?.(mount.hardpoint.id)?.height ?? FLIGHT_HEIGHT.laser;
          this.vfx.burst('laserCharge', muzzle, height, Vec2.ZERO, 0.4 + 1.2 * prime.progress);
          this.vfx.laserChargeLight(muzzle, height, prime.progress);
          const key = `${entity.id}-${mount.hardpoint.id}`;
          // Cosmetic randomness, so `Math.random`: each charge scatters its sparks anew.
          const seed = this.charges.get(key) ?? Math.floor(Math.random() * 1000);
          charging.set(key, seed);
          motes.push(...chargeMotes(muzzle, height, prime.progress, seed));
        }
      }
    }
    this.charges = charging;
    this.vfx.laserMotes(motes);
  }

  /** Gauss slugs as drawn this frame (interpolated), for their trails of light. */
  private drawnSlugs(entities: readonly Entity[]): TrailedSlug[] {
    const slugs: TrailedSlug[] = [];
    for (const entity of entities) {
      if (!(entity instanceof Projectile) || entity.weapon.projectile.look !== 'slug') {
        continue;
      }
      const drawn = this.bridge.drawnTransform(entity.id);
      if (drawn !== undefined) {
        slugs.push({
          id: entity.id,
          position: drawn.position,
          origin: entity.origin,
          scale: visualScaleOf(entity.weapon),
          simPosition: () => entity.transform.position,
        });
      }
    }
    return slugs;
  }

  /** Draw calls in the last rendered frame (M7 performance, shown by the FPS counter). */
  get drawCalls(): number {
    return this.instrumentation.drawCallsCounter.current;
  }

  /**
   * Forgets the last run (M5-4): every entity view, impact flash and gate
   * warning goes, and the camera snaps to the next followed tank. A new
   * `Simulation` numbers its entities from 1 again, so old views must not
   * be matched to new entities by id.
   */
  resetWorld(): void {
    this.bridge.clear();
    this.ragdolls?.clear();
    this.vfx.clear();
    this.shaker.reset();
    this.arenaView.clearWarnings();
    this.sliceCamera.reset();
  }

  /** Draws another arena from now on (a run on a generated floor); nothing to do for the one already up. */
  setArena(arena: Arena): void {
    if (arena.def === this.arenaDef) {
      return;
    }
    this.arenaDef = arena.def;
    this.arena = arena;
    this.bridge.setArena(arena);
    this.ragdolls?.setArena(arena);
    this.arenaView.dispose();
    this.arenaView = new ArenaView(this.scene, arena, this.showGrid);
    this.fogView.dispose();
    this.fogView = new FogView(this.scene, arena);
    this.sliceCamera.setBounds(groundBounds(arena));
    this.measureCameraView();
  }

  /** Updates the debug views (`?nav=on`, `?ai=on`) before `render()`. Cheap when they are off. */
  updateDebug(state: DebugState): void {
    this.navView?.show(state.navGrid);
    this.aiView?.update(state.vehicles);
  }

  /**
   * The ground-plane point under canvas pixel (x, y), in CSS pixels as given by
   * pointer events; undefined if that pixel shows sky. Casts a ray from the camera
   * and intersects it with the floor (y = 0) directly, so it never depends on
   * which meshes happen to be under the cursor.
   */
  screenToGround(x: number, y: number): Vec2 | undefined {
    return this.screenToPlane(x, y, 0);
  }

  /** Like `screenToGround`, but onto the horizontal plane `height` u above the floor. */
  private screenToPlane(x: number, y: number, height: number): Vec2 | undefined {
    const ray = this.scene.createPickingRay(x, y, null, this.sliceCamera.camera);
    if (ray.direction.y >= 0) {
      return undefined;
    }
    const distance = (height - ray.origin.y) / ray.direction.y;
    return fromBabylonPosition(ray.origin.add(ray.direction.scale(distance)));
  }

  /**
   * Where entity `id` is on screen this frame (CSS pixels from the canvas's
   * top-left), `height` u above its drawn position; undefined if it isn't drawn
   * or is behind the camera. For HTML overlays; call after `render()`.
   */
  screenPositionOf(id: EntityId, height: number): ScreenPoint | undefined {
    const drawn = this.bridge.drawnTransform(id);
    return drawn === undefined ? undefined : this.groundToScreen(drawn.position, height);
  }

  /** Where entity `id` was drawn this frame (interpolated), for overlays that need world positions. */
  drawnTransformOf(id: EntityId): Transform | undefined {
    return this.bridge.drawnTransform(id);
  }

  /** Like `screenPositionOf`, for a fixed ground-plane point (e.g. where a shot hit). */
  groundToScreen(point: Vec2, height: number): ScreenPoint | undefined {
    const canvas = this.engine.getRenderingCanvas();
    if (canvas === null) {
      return undefined;
    }
    const width = this.engine.getRenderWidth();
    const heightPx = this.engine.getRenderHeight();
    const projected = Vector3.Project(
      toBabylonPosition(point, height),
      Matrix.Identity(),
      this.scene.getTransformMatrix(),
      this.sliceCamera.camera.viewport.toGlobal(width, heightPx),
    );
    if (projected.z < 0 || projected.z > 1) {
      return undefined;
    }
    // Render pixels → CSS pixels (the engine renders at the device pixel ratio).
    return {
      x: (projected.x / width) * canvas.clientWidth,
      y: (projected.y / heightPx) * canvas.clientHeight,
    };
  }

  /**
   * Like `groundToScreen`, but never undefined for something behind the
   * camera: that is placed far off to the side it's on, so its edge arrow
   * says which way to turn. Only the chase and first-person views need it.
   */
  edgePoint(point: Vec2, height: number): ScreenPoint | undefined {
    const canvas = this.engine.getRenderingCanvas();
    if (this.lookView === undefined || canvas === null) {
      return this.groundToScreen(point, height);
    }
    const view = this.sliceCamera.camera.getViewMatrix();
    const seen = Vector3.TransformCoordinates(toBabylonPosition(point, height), view);
    if (seen.z > 0.1) {
      return this.groundToScreen(point, height);
    }
    const side = seen.x < 0 ? -FAR_ASIDE : FAR_ASIDE;
    return { x: side * canvas.clientWidth, y: canvas.clientHeight / 2 };
  }

  /** Screen shake on or off from here on (pause → Settings). */
  setShake(on: boolean): void {
    this.shakeOn = on;
    if (!on) {
      this.shaker.reset();
    }
  }

  /** Adds screen-shake trauma (0..1, M6-1b); ignored with `?shake=off`. */
  shake(trauma: number): void {
    if (this.shakeOn) {
      this.shaker.add(trauma);
    }
  }

  /**
   * A tank was destroyed (M6-3): explode where it was last drawn (events are
   * delivered before this frame's render, so its view still has last frame's
   * position), or at `fallback` (the killing hit) if it was never drawn. As
   * big as its death was hard (`degree`, wrecks plan W3).
   */
  explode(id: EntityId, fallback: Vec2, degree: DeathDegree = 'brewedUp'): void {
    const at = this.bridge.drawnTransform(id)?.position ?? fallback;
    this.vfx.explode(at, EXPLOSION_SIZES[degree]);
  }

  /**
   * Fog of war, before `render`: how strongly to draw each vehicle not fully
   * shown (one at 0 isn't drawn, nor are its smoke, flames and tracks), and
   * the ground in sight if it changed ('off': no fog).
   */
  setFog(
    fading: ReadonlyMap<EntityId, number>,
    ground: readonly SightFan[] | 'off' | undefined,
  ): void {
    this.fading = fading;
    if (ground !== undefined) {
      this.fogView.show(ground === 'off' ? undefined : ground);
    }
  }

  private isShown(id: EntityId): boolean {
    return this.fading.get(id) !== 0;
  }

  /** Views whose strength changed since last frame, or that were just built, fade to it. */
  private fadeUnseen(entities: readonly Entity[]): void {
    for (const { id } of entities) {
      const view = this.bridge.viewOf(id);
      const amount = this.fading.get(id) ?? 1;
      if (view?.setShown !== undefined && (this.shownAt.get(view) ?? 1) !== amount) {
        view.setShown(amount);
        this.shownAt.set(view, amount);
      }
    }
  }

  /**
   * Which tanks show through cover this frame (M6-7b, GDD §7): `visible` holds
   * the player and the enemies the player can see; every other tank's
   * silhouette is hidden, so cover still hides enemies. `inSmoke`: how much
   * to outline each tank over smoke, 0 … 1 (the player's, under a smoke screen).
   */
  setSilhouettes(
    visible: ReadonlySet<EntityId>,
    entities: readonly Entity[],
    inSmoke: ReadonlyMap<EntityId, number> = new Map(),
  ): void {
    for (const entity of entities) {
      const view = this.bridge.viewOf(entity.id);
      if (view instanceof TankView || view instanceof WalkerView || view instanceof InfantryView) {
        view.setSilhouetteVisible(visible.has(entity.id), inSmoke.get(entity.id) ?? 0);
      }
    }
  }

  /** A missile went off (walker spike `Explosion`): fireball and flash at the height it flew. */
  blast(point: Vec2, radius: number, look: ImpactLook = 'missile'): void {
    if (look === 'plasma') {
      this.vfx.plasmaBlast(point, FLIGHT_HEIGHT.plasma, blastScale(radius));
      return;
    }
    this.vfx.blast(point, FLIGHT_HEIGHT.missile, blastScale(radius));
  }

  /** A vehicle's weapons changed (`VehicleRefitted`): rebuild its model with the new guns. */
  rebuildView(id: EntityId): void {
    this.bridge.rebuild(id);
  }

  /** A crate was destroyed (M6-4): it breaks into chunks, dust and splinters. */
  breakCrate(point: Vec2, width: number, depth: number): void {
    this.vfx.breakCrate(point, width, depth, CRATE_HEIGHT);
  }

  /**
   * Loads Jolt in the background (W3b, its own chunk). Until it has, wrecks
   * lie as W3a laid them, and soldiers fall keyframed. Failing to load only
   * leaves things so.
   */
  private async loadPhysics(): Promise<void> {
    const loadingFor = this.arena;
    try {
      const world = await RagdollWorld.load(loadingFor);
      // A run on another floor may have started meanwhile.
      if (this.arena !== loadingFor) {
        world.setArena(this.arena);
      }
      this.ragdolls = world;
      this.bridge.setPhysics(world);
    } catch (error) {
      console.warn('Jolt Physics did not load: wrecks lie still, soldiers fall keyframed', error);
    }
  }

  /** A soldier went down, the way `death` says: a little dust, no explosion. */
  soldierDown(id: EntityId, fallback: Vec2, death: Death | undefined): void {
    const view = this.bridge.viewOf(id);
    if (death !== undefined && view instanceof InfantryView) {
      const { ragdolls } = this;
      const limp = this.wantsRagdolls && ragdolls?.causes.includes(death.cause) === true;
      view.slain(limp ? { ...death, ragdoll: ragdolls } : death);
    }
    const point = this.bridge.drawnTransform(id)?.position ?? fallback;
    this.vfx.burst('dustSmall', point, 0.2, Vec2.ZERO);
  }

  /** Two vehicles rammed each other (`VehiclesCollided`): sparks and grit where they met. `strength`: `clashStrength`. */
  clash(point: Vec2, strength: number): void {
    const [small, large] = CLASH.scale;
    const scale = small + (large - small) * strength;
    this.vfx.burst('sparks', point, CLASH.height, Vec2.ZERO, scale);
    this.vfx.burst('dustSmall', point, CLASH.height, Vec2.ZERO, scale);
  }

  /** A tank took damage (`Hit`): it flashes white-hot. */
  hitFlash(id: EntityId): void {
    const view = this.bridge.viewOf(id);
    if (
      view instanceof TankView ||
      view instanceof WalkerView ||
      view instanceof SentryView ||
      view instanceof InfantryView ||
      view instanceof BarricadeView ||
      view instanceof WreckView
    ) {
      view.hitFlash();
    }
  }

  /**
   * A gun fired (`ShotFired`, M6-2a): its barrel recoils, fire and (for the
   * cannon) smoke leave the muzzle along the shot, and a cannon lights its
   * surroundings for a moment. `scale` is the gun's `visualScale`; `stretch`, for a flame,
   * how its burst is stretched for its reach and cone (`flameStretch`).
   */
  shotFired(
    shooter: EntityId,
    hardpoint: string,
    simOrigin: Vec2,
    heading: number,
    look: ImpactLook,
    scale = 1,
    stretch: { readonly speed: number; readonly spread: number } = { speed: 1, spread: 1 },
    beam?: { readonly reach: number; readonly def: NonNullable<WeaponDef['beam']> },
  ): void {
    const view = this.bridge.viewOf(shooter);
    // A flamer fires every tick: no recoil.
    const flamer = look === 'flame' || look === 'fuel' || look === 'laser';
    if ((view instanceof TankView || view instanceof WalkerView) && !flamer) {
      view.recoil(hardpoint);
    }
    if (view instanceof SentryView) {
      view.recoil();
    }
    // At the muzzle as drawn (P34): the gun's own height, and where a tilted one's tip is.
    const pose = DEPLOYED.includes(look) ? undefined : view?.muzzlePose?.(hardpoint);
    const height = pose?.height ?? FLIGHT_HEIGHT[look];
    const pitch = pose?.pitch ?? 0;
    const forward = Vec2.fromHeading(heading);
    const origin = simOrigin.sub(forward.scale(pose?.setback ?? 0));
    if (look === 'shell') {
      this.vfx.burst('muzzleCannon', origin, height, forward, scale);
      this.vfx.burst('muzzleSmoke', origin, height, forward, scale);
      this.vfx.flashLight(origin, height, scale);
    } else if (look === 'flame') {
      for (const effect of FLAME_BURSTS) {
        this.vfx.burst(effect, origin, height, forward, scale, stretch.speed, stretch.spread);
      }
      this.vfx.flashFlameLight(origin, height);
    } else if (look === 'laser') {
      if (beam !== undefined) {
        this.vfx.laser(`${shooter}-${hardpoint}`, origin, heading, beam.reach, beam.def);
      }
    } else if (look === 'fuel') {
      // The flame projector: a short lick of fire at the nozzle; the stream is `drawNapalm`.
      this.vfx.burst('flameJet', origin, height, forward, scale, 0.12, 2, pitch);
      this.vfx.flashFlameLight(origin, height);
    } else if (look === 'slug' || look === 'rail') {
      this.vfx.burst('muzzleSlug', origin, height, forward, scale);
      this.vfx.flashSlugLight(origin, height, look === 'rail');
    } else if (look === 'emp') {
      // A soft thump off the rear deck, like a grenade's.
      this.vfx.burst('muzzleSmoke', origin, height, forward, 0.5);
    } else if (look === 'sentry' || look === 'barricade') {
      // Nothing at the hardpoint: the deployable's own puff comes from its placement event.
    } else if (look === 'smoke') {
      // Nothing at the hardpoint: the screen pops from the turret (`SmokePopped`).
    } else if (look === 'mine') {
      // Laid, not fired: a little dust where it drops.
      this.vfx.burst('dustSmall', origin, 0.05, forward, 0.6);
    } else if (look === 'plasma') {
      this.vfx.burst('muzzlePlasma', origin, height, forward, scale);
      this.vfx.flashPlasmaLight(origin, height);
    } else if (look === 'grenade') {
      if (view instanceof InfantryView) {
        // Thrown by hand (P3): nothing comes out of anything.
        return;
      }
      // A soft thump: a puff of smoke out of the tube, no flash.
      this.vfx.burst('muzzleSmoke', origin, height, forward, 0.6 * scale, 1, 1, pitch);
    } else if (look === 'missile') {
      const back = origin.sub(forward.scale(pose?.backblast ?? 0));
      this.vfx.burst('missileExhaust', back, height, forward.scale(-1), scale);
      this.vfx.burst('muzzleSmoke', back, height, forward.scale(-1), scale);
    } else {
      this.vfx.burst('muzzleMg', origin, height, forward, scale);
    }
  }

  /** A railgun shot (`BeamFired`): the beam along its line, at the height it flew. */
  beam(from: Vec2, to: Vec2, scale = 1): void {
    this.vfx.beam(from, to, scale);
  }

  /**
   * A spent casing leaves a gun whose breech is at `breech`, facing `heading`
   * (M6-2b): MG brass from the breech, the cannon's case out of the back of the
   * turret. The session decides when (the cannon's comes during the reload).
   */
  ejectCasing(
    shooter: EntityId,
    hardpoint: string,
    kind: CasingKind,
    breech: Vec2,
    heading: number,
    scale = 1,
  ): void {
    const look = kind === 'cannon' ? 'shell' : 'tracer';
    const from =
      kind === 'cannon'
        ? breech.sub(Vec2.fromHeading(heading).scale(CANNON_CASE_BEHIND_BREECH))
        : breech;
    const pose = this.bridge.viewOf(shooter)?.muzzlePose?.(hardpoint);
    this.vfx.eject(kind, from, pose?.height ?? FLIGHT_HEIGHT[look], heading, scale);
  }

  /**
   * A shot hit something (`ProjectileImpact`, M6-1a): sparks off a tank, dust
   * and grit off stone, dust and splinters off a crate, at the height the shot
   * flew, sprayed out of the surface along its normal.
   */
  impact(point: Vec2, look: ImpactLook, surface: ImpactSurface, normal: Vec2, scale = 1): void {
    for (const effect of impactEffects(surface, look)) {
      this.vfx.burst(effect, point, FLIGHT_HEIGHT[look], normal, scale);
    }
  }

  /**
   * Where `vehicle`'s muzzle on `hardpoint` is on screen this frame, or a spot
   * `above` u over it: the sim's muzzle offset applied to the vehicle's drawn (interpolated)
   * position, so overlays stay glued to the tank between ticks. Undefined if the
   * vehicle isn't drawn, has no such hardpoint, or is off-screen.
   */
  muzzleScreenPosition(vehicle: Vehicle, hardpoint: string, above = 0): ScreenPoint | undefined {
    const drawn = this.bridge.drawnTransform(vehicle.id);
    const mount = vehicle.mounts.find((candidate) => candidate.hardpoint.id === hardpoint);
    if (drawn === undefined || mount === undefined) {
      return undefined;
    }
    const offset = vehicle.muzzlePosition(mount).sub(vehicle.transform.position);
    const height = this.muzzlePose(vehicle.id, hardpoint)?.height ?? FLIGHT_HEIGHT.tracer;
    return this.groundToScreen(drawn.position.add(offset), height + above);
  }

  /** Where `vehicle`'s gun on `hardpoint` has its muzzle drawn (P34); undefined before its first frame. */
  muzzlePose(vehicle: EntityId, hardpoint: string): MuzzlePose | undefined {
    return this.bridge.viewOf(vehicle)?.muzzlePose?.(hardpoint);
  }

  /** A spawn group is due out of `gate` (`GateWarning`, M5-2): blink that gate for `seconds`. */
  warnGate(gate: string, seconds: number): void {
    this.arenaView.warnGate(gate, seconds);
  }

  /** Matches the drawing buffer to the canvas after the window changes size. */
  resize(): void {
    this.engine.resize();
    this.measureCameraView();
  }

  dispose(): void {
    this.bridge.dispose();
    this.vfx.dispose();
    this.navView?.dispose();
    this.aiView?.dispose();
    this.arenaView.dispose();
    this.scene.dispose();
    this.engine.dispose();
  }

  /** The camera's visible ground patch depends on the canvas aspect ratio; re-measure on resize. */
  private measureCameraView(): void {
    const canvas = this.engine.getRenderingCanvas();
    if (canvas === null) {
      return;
    }
    this.sliceCamera.measureView(canvas.clientWidth, canvas.clientHeight, (x, y, height) =>
      this.screenToPlane(x, y, height),
    );
  }

  private createLights(shadows: boolean): void {
    const ambient = new HemisphericLight('ambient', new Vector3(0, 1, 0), this.scene);
    ambient.intensity = 0.55;
    ambient.groundColor = new Color3(0.2, 0.2, 0.25);

    const sun = new DirectionalLight('sun', SUN.direction, this.scene);
    sun.intensity = 0.8;
    if (shadows) {
      this.createShadows(sun);
    }
  }

  /**
   * One shadow map from the sun (M6-7a, GDD §7): tanks, props and walls cast
   * (`castShadow`), the floor and they themselves receive. Soft-edged (PCF).
   * The map's caster list is rebuilt each frame from the registry, so new and
   * removed views need no wiring.
   */
  /**
   * Whether a mesh is close enough to the view to matter to its shadows. The
   * shadow map stretches over everything in it, so a whole floor of rooms
   * would blur every shadow. An arena the size of the slice's is always all in.
   */
  private nearView(mesh: AbstractMesh): boolean {
    const { width, depth } = this.arenaDef;
    if (Math.max(width, depth) <= SUN.wholeArena) {
      return true;
    }
    const { target } = this.sliceCamera.camera;
    const { minimumWorld: low, maximumWorld: high } = mesh.getBoundingInfo().boundingBox;
    const dx = Math.max(low.x - target.x, target.x - high.x, 0);
    const dz = Math.max(low.z - target.z, target.z - high.z, 0);
    return Math.hypot(dx, dz) < SUN.nearView;
  }

  private createShadows(sun: DirectionalLight): void {
    // A directional light's shadow camera sits back along its direction.
    sun.position = SUN.direction.scale(-SUN.distance);
    const generator = new ShadowGenerator(SUN.mapSize, sun);
    generator.usePercentageCloserFiltering = true;
    generator.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
    generator.bias = SUN.bias;
    generator.normalBias = SUN.normalBias;
    generator.darkness = SUN.darkness;
    const map = generator.getShadowMap();
    if (map !== null) {
      map.renderListPredicate = (mesh): boolean => castsShadow(mesh) && this.nearView(mesh);
    }
  }
}
