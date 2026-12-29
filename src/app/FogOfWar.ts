import type { FloorBounds } from '../sim/ai/NavGrid';
import type { BoxDef } from '../sim/arena/ArenaDef';
import type { EntityId } from '../sim/core/Entity';
import { segmentDistance } from '../sim/core/segments';
import { Vec2 } from '../sim/core/Vec2';
import type { HullDef } from '../sim/vehicles/VehicleDef';
import type { Transform } from '../sim/core/Transform';
import { SightFan } from '../render/fog/SightFan';

/**
 * `fadeSeconds`: an enemy fades out, or in, over this long. `still` (u): an eye
 * that moved less than this keeps its fan. `inset`: how much of a hull must
 * show, as the share of its half size its corners are tested at. `smokeReach`
 * (u): this close, smoke hides nobody. `othersPerFrame`: a fan costs up to
 * 0.6 ms on a campaign floor, so past your own only this many are brought up to
 * date a frame, in turn. `groundSeconds`: the lit ground is redrawn no oftener.
 */
const FOG = {
  fadeSeconds: 0.2,
  still: 0.03,
  inset: 0.85,
  smokeReach: 3,
  othersPerFrame: 2,
  groundSeconds: 0.05,
};

/** Someone on your side: they see from `at`. */
export interface FogEye {
  readonly id: EntityId;
  readonly at: Vec2;
}

/** An enemy the fog may hide. */
export interface FogTarget {
  readonly id: EntityId;
  readonly transform: Transform;
  readonly hull: Pick<HullDef, 'length' | 'width'>;
}

/** The fight as the fog sees it this frame. */
export interface FogScene {
  /** Yours first: it is never behind. */
  readonly eyes: readonly FogEye[];
  readonly targets: readonly FogTarget[];
  /** Inner walls and every prop standing, turned as it stands. */
  readonly cover: readonly BoxDef[];
  readonly bounds: FloorBounds;
  readonly smoke: readonly { readonly center: Vec2; readonly radius: number }[];
}

/**
 * Fog of war: which enemies your side sees, and how far each has faded. For
 * the picture and the HUD only: the simulation has its own sight, which the AI
 * plays by, so nothing here changes the fight. An enemy shows once its middle
 * or any corner of its hull is in ground someone on your side sees, not hidden
 * by smoke. Other vehicles never hide one, unlike in the AI's sight.
 */
export class FogOfWar {
  private fans = new Map<EntityId, SightFan>();
  private coverKey: readonly number[] = [];
  private changed = false;
  private sinceGround = Number.POSITIVE_INFINITY;
  /** Eyes whose fan knows the cover as it stands. */
  private readonly fresh = new Set<EntityId>();
  /** When each eye last got a new fan, as a count of fans made: whose turn it is. */
  private readonly refreshedAt = new Map<EntityId, number>();
  private refreshes = 0;
  private readonly seen = new Set<EntityId>();
  /** How strongly each enemy not fully shown is drawn, 0 … 1. */
  private readonly faded = new Map<EntityId, number>();
  private on = true;

  /** Once per frame, before drawing. */
  update(on: boolean, scene: FogScene, seconds: number): void {
    this.sinceGround += seconds;
    if (on !== this.on) {
      this.changed = true;
      this.sinceGround = Number.POSITIVE_INFINITY;
    }
    this.on = on;
    if (!on) {
      this.faded.clear();
      this.seen.clear();
      return;
    }
    this.look(scene);
    const targets = new Set(scene.targets.map(({ id }) => id));
    for (const id of [...this.faded.keys(), ...this.seen]) {
      if (!targets.has(id)) {
        this.faded.delete(id);
        this.seen.delete(id);
      }
    }
    for (const target of scene.targets) {
      this.judge(target, scene.smoke, seconds);
    }
  }

  /** Whether your side sees this enemy now; everyone, with the fog off. */
  sees(id: EntityId): boolean {
    return !this.on || this.seen.has(id);
  }

  /** How strongly to draw each enemy that isn't fully shown. */
  get fading(): ReadonlyMap<EntityId, number> {
    return this.faded;
  }

  /** The seen ground if it changed since this was last given (at most every `groundSeconds`), 'off' with no fog; else undefined. */
  takeGround(): readonly SightFan[] | 'off' | undefined {
    if (!this.changed || this.sinceGround < FOG.groundSeconds) {
      return undefined;
    }
    this.changed = false;
    this.sinceGround = 0;
    return this.on ? [...this.fans.values()] : 'off';
  }

  /**
   * New fans for the eyes that moved, or for all once cover did: yours at once,
   * the others a few a frame. With nobody left, the last sight stays.
   */
  private look({ eyes, cover, bounds }: FogScene): void {
    if (eyes.length === 0) {
      return;
    }
    const key = cover.flatMap(({ center, width, depth, heading = 0 }) => [
      center.x,
      center.z,
      width,
      depth,
      heading,
    ]);
    const sameCover =
      key.length === this.coverKey.length && key.every((value, i) => value === this.coverKey[i]);
    this.coverKey = key;
    if (!sameCover) {
      this.fresh.clear();
    }
    const fans = new Map<EntityId, SightFan>();
    const waiting: FogEye[] = [];
    eyes.forEach((eye, i) => {
      const last = this.fans.get(eye.id);
      if (last !== undefined) {
        fans.set(eye.id, last);
      }
      const still = last !== undefined && last.eye.distanceTo(eye.at) < FOG.still;
      if (still && this.fresh.has(eye.id)) {
        return;
      }
      if (i === 0 || last === undefined) {
        this.refresh(eye, cover, bounds, fans);
      } else {
        waiting.push(eye);
      }
    });
    // Those that have waited longest go first.
    waiting.sort((a, b) => (this.refreshedAt.get(a.id) ?? 0) - (this.refreshedAt.get(b.id) ?? 0));
    for (const eye of waiting.slice(0, FOG.othersPerFrame)) {
      this.refresh(eye, cover, bounds, fans);
    }
    this.changed = this.changed || fans.size !== this.fans.size;
    this.fans = fans;
  }

  private refresh(
    { id, at }: FogEye,
    cover: readonly BoxDef[],
    bounds: FloorBounds,
    fans: Map<EntityId, SightFan>,
  ): void {
    fans.set(id, new SightFan(at, cover, bounds));
    this.fresh.add(id);
    this.refreshedAt.set(id, ++this.refreshes);
    this.changed = true;
  }

  private judge(target: FogTarget, smoke: FogScene['smoke'], seconds: number): void {
    const { id } = target;
    const shows = pointsOf(target).some((point) => this.isLit(point, smoke));
    // One met for the first time starts hidden: it comes out of a gate, or was there unseen.
    const before = this.faded.get(id) ?? (this.seen.has(id) ? 1 : 0);
    const step = seconds / FOG.fadeSeconds;
    const now = shows ? Math.min(1, before + step) : Math.max(0, before - step);
    if (shows) {
      this.seen.add(id);
    } else {
      this.seen.delete(id);
    }
    if (now === 1) {
      this.faded.delete(id);
    } else {
      this.faded.set(id, now);
    }
  }

  private isLit(point: Vec2, smoke: FogScene['smoke']): boolean {
    for (const fan of this.fans.values()) {
      if (!fan.sees(point)) {
        continue;
      }
      const { eye } = fan;
      const hidden =
        eye.distanceTo(point) > FOG.smokeReach &&
        smoke.some(({ center, radius }) => segmentDistance(eye, point, center, center) < radius);
      if (!hidden) {
        return true;
      }
    }
    return false;
  }
}

/** Its middle and the corners of its hull. */
function pointsOf({ transform, hull }: FogTarget): Vec2[] {
  const { position, heading } = transform;
  const along = Vec2.fromHeading(heading).scale((hull.length / 2) * FOG.inset);
  const across = Vec2.fromHeading(heading + Math.PI / 2).scale((hull.width / 2) * FOG.inset);
  return [
    position,
    position.add(along).add(across),
    position.add(along).sub(across),
    position.sub(along).add(across),
    position.sub(along).sub(across),
  ];
}
