import type { Scene } from '@babylonjs/core';
import { Prop } from '../sim/arena/Prop';
import { Projectile } from '../sim/combat/Projectile';
import { lerpAngle } from '../sim/core/angles';
import type { Entity, EntityId } from '../sim/core/Entity';
import type { Transform } from '../sim/core/Transform';
import { Vehicle } from '../sim/vehicles/Vehicle';
import { Hazard } from '../sim/hazards/Hazard';
import type { EntityView } from './views/EntityView';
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
import { WalkerView } from './views/WalkerView';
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

  constructor(
    private readonly scene: Scene,
    private readonly options: RenderBridgeOptions,
  ) {}

  /** Creates views for new entities, disposes views of removed ones, and places the rest. */
  sync(entities: readonly Entity[], alpha: number, frameSeconds: number): void {
    const frame = { seconds: frameSeconds, alpha: this.options.interpolate ? alpha : 1 };
    const live = new Set<EntityId>();
    this.vehicles = entities.filter((entity): entity is Vehicle => entity instanceof Vehicle);
    for (const entity of entities) {
      live.add(entity.id);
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
  }

  /** The view drawing entity `id`, if it has one (for event-driven animation such as recoil). */
  viewOf(id: EntityId): EntityView | undefined {
    return this.views.get(id);
  }

  /** The (interpolated) transform an entity was drawn at in the last `sync`, if it exists. */
  drawnTransform(id: EntityId): Transform | undefined {
    return this.drawn.get(id);
  }

  /** A view outside the game, for a picture (`VehicleProfiles`): no silhouette; the caller disposes it. */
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
    // After the views: one whose soldier was killed this frame has just fallen.
    this.fallen.clear();
  }

  dispose(): void {
    this.clear();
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
      return new ProjectileView(this.scene, `projectile-${entity.id}`, entity, muzzle);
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
    if (entity instanceof Prop) {
      return new PropView(this.scene, `${entity.kind}-${entity.id}`, entity);
    }
    if (entity instanceof Vehicle) {
      const { silhouette } = this.options;
      const name = `vehicle-${entity.id}`;
      return vehicleView(this.scene, name, entity, silhouette, this.fallen, this.modelFor(entity));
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
): EntityView {
  if (vehicle.infantry !== undefined) {
    return new InfantryView(scene, name, vehicle, vehicle.infantry, silhouette, fallen, models);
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
