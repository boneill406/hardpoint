import { Color3, Constants, StandardMaterial } from '@babylonjs/core';
import type { Mesh } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import type { EntityId } from '../../sim/core/Entity';
import type { Transform } from '../../sim/core/Transform';
import { jaggedLine, type Point3 } from './jaggedLine';
import { createRibbon, layRibbon } from './ribbons';

/** How the arcs on one kind of body look (walker spike). Sizes in u. */
export interface ArcLook {
  /** Arcs jumping across it at once. */
  readonly arcs: number;
  /** Height band the arcs' ends sit in. */
  readonly low: number;
  readonly high: number;
  /** How far an arc's kinks stray. */
  readonly jitter: number;
  /** Ribbon width. */
  readonly width: number;
}

/** A few small arcs over a hull (Brendan: wider ones were too much). */
const TANK_ARCS: ArcLook = { arcs: 3, low: 0.35, high: 0.9, jitter: 0.09, width: 0.035 };
/** Small arcs over a knocked-out mine (Brendan: its lamp stays dark). */
const MINE_ARCS: ArcLook = { arcs: 2, low: 0.1, high: 0.18, jitter: 0.04, width: 0.03 };

/** Electricity on EMP'd things (Brendan: arcs over the tank, not a tint; no aura). */
export const ELECTRIC = {
  tank: TANK_ARCS,
  mine: MINE_ARCS,
  /** Points along an arc. */
  arcPoints: 9,
  /** New shapes every this many seconds. */
  flicker: 0.05,
  colour: [0.6, 0.9, 1],
  /** Most bodies drawn electrified at once, and most arcs on one. */
  maxBodies: 16,
  maxArcs: 4,
} as const;

/** Something an EMP has knocked out this frame, as drawn (a tank or a mine). */
export interface ElectrifiedBody {
  readonly id: EntityId;
  readonly transform: Transform;
  /** Footprint (u): along its heading and across. */
  readonly length: number;
  readonly width: number;
  readonly look: ArcLook;
}

interface Shapes {
  /** Local space: x right, z forward, y up; re-rolled every `flicker`. */
  arcs: Point3[][];
  sinceFlicker: number;
}

/**
 * Electricity on tanks and mines an EMP knocked out (walker spike): a few
 * short jagged arcs jumping between points over the body, additive so they
 * bloom. Pooled ribbons; the shapes are re-rolled every `flicker` s and follow
 * the drawn body every frame. Cosmetic randomness (`Math.random`, T-150).
 */
export class ElectricArcs {
  private readonly arcs: Mesh[] = [];
  private readonly material: StandardMaterial;
  private readonly shapes = new Map<EntityId, Shapes>();

  constructor(scene: Scene) {
    this.material = new StandardMaterial('electric-arc-mat', scene);
    this.material.emissiveColor = new Color3(...ELECTRIC.colour);
    this.material.disableLighting = true;
    this.material.backFaceCulling = false;
    this.material.alphaMode = Constants.ALPHA_ADD;
    for (let i = 0; i < ELECTRIC.maxBodies * ELECTRIC.maxArcs; i++) {
      this.arcs.push(createRibbon(scene, `electric-arc-${i}`, ELECTRIC.arcPoints, this.material));
    }
  }

  update(bodies: readonly ElectrifiedBody[], frameSeconds: number): void {
    const shown = bodies.slice(0, ELECTRIC.maxBodies);
    for (const id of this.shapes.keys()) {
      if (!shown.some((body) => body.id === id)) {
        this.shapes.delete(id);
      }
    }
    for (const mesh of this.arcs) {
      mesh.isVisible = false;
    }
    shown.forEach((body, i) => {
      const shapes = this.shapesFor(body, frameSeconds);
      shapes.arcs.slice(0, ELECTRIC.maxArcs).forEach((arc, j) => {
        const mesh = this.arcs[i * ELECTRIC.maxArcs + j];
        if (mesh !== undefined) {
          layRibbon(mesh, toWorld(arc, body.transform), body.look.width);
          mesh.isVisible = true;
        }
      });
    });
  }

  private shapesFor(body: ElectrifiedBody, frameSeconds: number): Shapes {
    let shapes = this.shapes.get(body.id);
    if (shapes === undefined) {
      shapes = { arcs: [], sinceFlicker: ELECTRIC.flicker };
      this.shapes.set(body.id, shapes);
    }
    shapes.sinceFlicker += frameSeconds;
    if (shapes.sinceFlicker >= ELECTRIC.flicker) {
      shapes.sinceFlicker = 0;
      shapes.arcs = Array.from({ length: body.look.arcs }, () => randomArc(body));
    }
    return shapes;
  }

  clear(): void {
    this.shapes.clear();
    for (const mesh of this.arcs) {
      mesh.isVisible = false;
    }
  }

  dispose(): void {
    for (const mesh of this.arcs) {
      mesh.dispose();
    }
    this.material.dispose();
  }
}

/** An arc between two random points over the body (local space). */
function randomArc(body: ElectrifiedBody): Point3[] {
  const { low, high, jitter } = body.look;
  const spot = (): Point3 => ({
    x: (Math.random() - 0.5) * body.width * 0.9,
    y: low + Math.random() * (high - low),
    z: (Math.random() - 0.5) * body.length * 0.9,
  });
  return jaggedLine(spot(), spot(), ELECTRIC.arcPoints, jitter, Math.random);
}

/** Turns points local to a body (x right, z forward, y up) into world space. */
function toWorld(points: readonly Point3[], at: Transform): Point3[] {
  const { position, heading } = at;
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  // Forward = (sin, cos), right = (cos, −sin).
  return points.map(({ x, y, z }) => ({
    x: position.x + x * cos + z * sin,
    y,
    z: position.z - x * sin + z * cos,
  }));
}
