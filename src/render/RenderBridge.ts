import type { Scene } from '@babylonjs/core';
import type { Arena } from '../sim/arena/Arena';
import { Prop } from '../sim/arena/Prop';
import { Projectile } from '../sim/combat/Projectile';
import { closestPointOnHull } from '../sim/combat/splash';
import { lerpAngle } from '../sim/core/angles';
import type { Entity, EntityId } from '../sim/core/Entity';
import type { Transform } from '../sim/core/Transform';
import type { Vec2 } from '../sim/core/Vec2';
import { Vehicle } from '../sim/vehicles/Vehicle';
import { Hazard } from '../sim/hazards/Hazard';
import type { EntityView, FrameTiming } from './views/EntityView';
import { InfantryView } from './views/InfantryView';
import { FallenSoldiers } from './views/infantry/FallenSoldiers';
import type { SoldierModels } from './views/infantry/soldierModel';
import { HazardView } from './views/HazardView';
import type { MuzzlePose } from './views/muzzlePose';
import { MineView } from './views/MineView';
import { ProjectileView } from './views/ProjectileView';
import { PropView } from './views/PropView';
import { BarricadeView } from './views/BarricadeView';
import { SentryView } from './views/SentryView';
import { TankView } from './views/TankView';
import { besideLowCover } from './views/infantry/besideLowCover';
import { WalkerView } from './views/WalkerView';
import { WreckView } from './views/WreckView';
import { WRECK_LOOK } from './views/wreck/wreckLook';
import type { RagdollWorld } from './ragdoll/RagdollWorld';
import type { SilhouetteStyle } from './views/tank/TankSilhouette';

export interface RenderBridgeOptions {
  /** false draws the latest tick as is (debug `?interp=off`), to show the stutter interpolation hides. */
  readonly interpolate: boolean;
  /** How tanks show through cover (M6-7b; `?silhouette=`). */
  readonly silhouette: SilhouetteStyle;
  /**
   * The model soldiers and who wears them (`?body=`, soldier models plan M2):
   * every soldier (the default since M3b), or every other one beside the body
   * built in code. Without it, every soldier is built in code.
   */
  readonly soldiers?: { readonly models: SoldierModels; readonly bodies: 'model' | 'both' };
}

/**
 * Keeps one view per simulation entity and places each view every frame.
 *
 * It diffs the world's ids against its views each frame instead of listening to
 * spawn/destroy events, so views can never get out of step with the world (no
 * missed or doubled event); the cost is one pass over all entities per frame.
 *
 * Positions are interpolated between the last two ticks with `alpha` from
 * `FixedClock`, so motion is smooth at any frame rate, one tick behind the sim.
 */
export class RenderBridge {
  /** Soldiers killed, still lying there. */
  readonly fallen = new FallenSoldiers();
  private readonly views = new Map<EntityId, EntityView>();
  /** Where each entity was drawn this frame, so the camera can follow exactly what's on screen. */
  private readonly drawn = new Map<EntityId, Transform>();
  /** This frame's tanks, for views that react to them (a mine's blink). */
  private vehicles: readonly Vehicle[] = [];
  /** Wrecks burnt out, sinking into the floor after their prop has gone (wrecks plan W2). */
  private readonly sinking: WreckView[] = [];
  /** Wrecks shot apart (W7): their pieces lie about after the prop has gone, then sink. */
  private readonly shattered: { view: WreckView; age: number }[] = [];
  /** Their ids, so a prop still in the world until the next tick gets no new view. */
  private readonly burntOut = new Set<EntityId>();
  /** The arena's walls and this frame's props: where a wreck's thrown turret may land (W3). */
  private arena: Arena | undefined;
  private props: readonly Prop[] = [];
  /** Where wrecks throw their parts (W3b), once Jolt has loaded. */
  private physics: RagdollWorld | undefined;

  constructor(
    private readonly scene: Scene,
    private readonly options: RenderBridgeOptions,
  ) {}

  /** Creates views for new entities, disposes views of removed ones, and places the rest. */
  sync(entities: readonly Entity[], alpha: number, frameSeconds: number): void {
    const frame = { seconds: frameSeconds, alpha: this.options.interpolate ? alpha : 1 };
    const live = new Set<EntityId>();
    this.vehicles = entities.filter((entity): entity is Vehicle => entity instanceof Vehicle);
    this.props = entities.filter((entity): entity is Prop => entity instanceof Prop);
    for (const entity of entities) {
      live.add(entity.id);
      if (this.burntOut.has(entity.id)) {
        continue;
      }
      const transform = this.transformToDraw(entity, alpha);
      this.drawn.set(entity.id, transform);
      this.viewFor(entity).update(transform, frame);
    }
    for (const [id, view] of this.views) {
      if (!live.has(id)) {
        view.dispose();
        this.views.delete(id);
        this.drawn.delete(id);
      }
    }
    for (const id of this.burntOut) {
      if (!live.has(id)) {
        this.burntOut.delete(id);
      }
    }
    // After the views: one whose soldier was killed this frame takes his first step down.
    this.fallen.update(frameSeconds);
    this.layPieces(frame);
    this.sinkWrecks(frameSeconds);
  }

  /** Every wreck standing and drawn this frame (not those sinking). */
  wrecks(): WreckView[] {
    return [...this.views.values()].filter((view): view is WreckView => view instanceof WreckView);
  }

  /**
   * A wreck burnt out (`WreckBurntOut`): its view leaves the bridge and sinks
   * into the floor, disposed once under it, though its prop is gone at once.
   */
  burnOut(id: EntityId): void {
    const view = this.views.get(id);
    this.burntOut.add(id);
    if (!(view instanceof WreckView)) {
      return;
    }
    this.views.delete(id);
    this.drawn.delete(id);
    this.sinking.push(view);
  }

  /**
   * A wreck shot apart (W7, `WreckView.shatter`): its view leaves the bridge,
   * its pieces lie `WRECK_LOOK.piecesLie` s where they fell, then sink.
   */
  shatter(id: EntityId): void {
    const view = this.views.get(id);
    this.burntOut.add(id);
    if (!(view instanceof WreckView)) {
      return;
    }
    this.views.delete(id);
    this.drawn.delete(id);
    this.shattered.push({ view, age: 0 });
  }

  private layPieces(frame: FrameTiming): void {
    for (let i = this.shattered.length - 1; i >= 0; i--) {
      const lying = this.shattered[i];
      if (lying === undefined) {
        continue;
      }
      lying.age += frame.seconds;
      lying.view.update(lying.view.transform, frame);
      if (lying.age >= WRECK_LOOK.piecesLie) {
        this.shattered.splice(i, 1);
        this.sinking.push(lying.view);
      }
    }
  }

  private sinkWrecks(seconds: number): void {
    for (let i = this.sinking.length - 1; i >= 0; i--) {
      const view = this.sinking[i];
      if (view !== undefined && !view.sink(seconds)) {
        view.dispose();
        this.sinking.splice(i, 1);
      }
    }
  }

  /** The view drawing entity `id`, if it has one (for event-driven animation such as recoil). */
  viewOf(id: EntityId): EntityView | undefined {
    return this.views.get(id);
  }

  /** The (interpolated) transform an entity was drawn at in the last `sync`, if it exists. */
  drawnTransform(id: EntityId): Transform | undefined {
    return this.drawn.get(id);
  }

  /** A view outside the game, for a picture (`ModelPictures`): no silhouette; the caller disposes it. */
  createVehicleView(vehicle: Vehicle, name: string): EntityView {
    return vehicleView(this.scene, name, vehicle, 'off', this.fallen, this.modelFor(vehicle));
  }

  /** Drops one entity's view; the next `sync` builds it again from the entity as it is now (a refit). */
  rebuild(id: EntityId): void {
    this.views.get(id)?.dispose();
    this.views.delete(id);
  }

  /** Drops every view (a new run starts); the bridge keeps working with the next world. */
  clear(): void {
    for (const view of this.views.values()) {
      view.dispose();
    }
    this.views.clear();
    this.drawn.clear();
    this.sinking.forEach((view) => view.dispose());
    this.sinking.length = 0;
    this.shattered.forEach(({ view }) => view.dispose());
    this.shattered.length = 0;
    this.burntOut.clear();
    // After the views: one whose soldier was killed this frame has just fallen.
    this.fallen.clear();
  }

  dispose(): void {
    this.clear();
  }

  /** The arena being drawn: its walls keep thrown turrets in (wrecks plan W3). */
  setArena(arena: Arena): void {
    this.arena = arena;
  }

  /** Jolt has loaded: wrecks left from now on throw their parts in it (W3b). */
  setPhysics(physics: RagdollWorld): void {
    this.physics = physics;
  }

  /** A circle of `radius` at `point` is on the floor, inside no wall or prop. */
  private isOpen(point: Vec2, radius: number): boolean {
    const { arena } = this;
    if (arena !== undefined) {
      if (
        Math.abs(point.x) > arena.halfWidth - radius ||
        Math.abs(point.z) > arena.halfDepth - radius
      ) {
        return false;
      }
      for (const wall of arena.walls) {
        const box = { length: wall.depth, width: wall.width };
        const at = { position: wall.center, heading: 0 };
        if (closestPointOnHull(box, at, point).distanceTo(point) < radius) {
          return false;
        }
      }
    }
    return this.props.every((prop) => {
      const box = { length: prop.size.depth, width: prop.size.width };
      return closestPointOnHull(box, prop.transform, point).distanceTo(point) >= radius;
    });
  }

  private viewFor(entity: Entity): EntityView {
    let view = this.views.get(entity.id);
    if (view === undefined) {
      view = this.createView(entity);
      this.views.set(entity.id, view);
    }
    return view;
  }

  /** Throws for an entity type with no view: every entity must be visible, so this is a bug. */
  private createView(entity: Entity): EntityView {
    if (entity instanceof Projectile) {
      const muzzle = this.muzzleOf(entity);
      const shooter = this.vehicles.find((vehicle) => vehicle.id === entity.owner);
      const aimed = shooter?.command.aimPoint?.distanceTo(entity.origin);
      return new ProjectileView(this.scene, `projectile-${entity.id}`, entity, muzzle, aimed);
    }
    if (entity instanceof Hazard && entity.mine !== undefined) {
      return new MineView(this.scene, `mine-${entity.id}`, entity, () => this.vehicles);
    }
    if (entity instanceof Hazard) {
      return new HazardView(this.scene, `hazard-${entity.id}`);
    }
    if (entity instanceof Prop && entity.kind === 'barricade') {
      return new BarricadeView(this.scene, `barricade-${entity.id}`, entity);
    }
    if (entity instanceof Prop && entity.wreck !== undefined) {
      const open = (point: Vec2, radius: number): boolean => this.isOpen(point, radius);
      const name = `wreck-${entity.id}`;
      return new WreckView(this.scene, name, entity, entity.wreck, open, this.physics);
    }
    if (entity instanceof Prop) {
      return new PropView(this.scene, `${entity.kind}-${entity.id}`, entity);
    }
    if (entity instanceof Vehicle) {
      const { silhouette } = this.options;
      const name = `vehicle-${entity.id}`;
      const lowCover = (point: Vec2): boolean => besideLowCover(point, this.props);
      const models = this.modelFor(entity);
      return vehicleView(this.scene, name, entity, silhouette, this.fallen, models, lowCover);
    }
    throw new Error(`No view for entity ${entity.id} (${entity.constructor.name})`);
  }

  /** The model soldiers, if this one wears one: with `both`, every other soldier does. */
  private modelFor(vehicle: Vehicle): SoldierModels | undefined {
    const soldiers = this.options.soldiers;
    if (soldiers === undefined || (soldiers.bodies === 'both' && vehicle.id % 2 === 1)) {
      return undefined;
    }
    return soldiers.models;
  }

  /** The drawn muzzle `shot` just left, if its shooter is still here and has a view with guns. */
  private muzzleOf(shot: Projectile): MuzzlePose | undefined {
    const shooter = this.vehicles.find((vehicle) => vehicle.id === shot.owner);
    const mount = shooter?.mounts.find(
      ({ weapon, hardpoint: { trigger } }) =>
        weapon.def === shot.weapon && (shot.trigger === undefined || shot.trigger === trigger),
    );
    const hardpoint = mount?.hardpoint.id;
    return hardpoint === undefined
      ? undefined
      : this.views.get(shot.owner)?.muzzlePose?.(hardpoint);
  }

  private transformToDraw(entity: Entity, alpha: number): Transform {
    if (!this.options.interpolate) {
      return entity.transform;
    }
    return interpolate(entity.previousTransform, entity.transform, alpha);
  }
}

/** Blends two transforms: position in a straight line, heading along the shortest arc. */
function interpolate(previous: Transform, current: Transform, alpha: number): Transform {
  return {
    position: previous.position.lerp(current.position, alpha),
    heading: lerpAngle(previous.heading, current.heading, alpha),
  };
}

/** The view for a squad, or for how a vehicle moves: sentry, walker, or a tank or wheeled body. */
function vehicleView(
  scene: Scene,
  name: string,
  vehicle: Vehicle,
  silhouette: SilhouetteStyle,
  fallen: FallenSoldiers,
  models: SoldierModels | undefined,
  besideLowCover?: (point: Vec2) => boolean,
): EntityView {
  if (vehicle.infantry !== undefined) {
    const { infantry } = vehicle;
    return new InfantryView(
      scene,
      name,
      vehicle,
      infantry,
      silhouette,
      fallen,
      models,
      besideLowCover,
    );
  }
  switch (vehicle.def.locomotion.kind) {
    case 'static':
      return new SentryView(scene, name, vehicle);
    case 'legged':
      return new WalkerView(scene, name, vehicle, silhouette);
    case 'tracked':
    case 'wheeled':
      return new TankView(scene, name, vehicle, silhouette);
  }
}
