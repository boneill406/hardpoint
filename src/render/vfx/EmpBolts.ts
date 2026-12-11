import { Color3, Constants, StandardMaterial } from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import type { EntityId } from '../../sim/core/Entity';
import type { Vec2 } from '../../sim/core/Vec2';
import { jaggedLine, type Point3 } from './jaggedLine';
import { createRibbon, layRibbon } from './ribbons';

/**
 * How an EMP's discharge looks (walker spike; Brendan: bolts to what it hits,
 * short and sharp, blue-white core with a blue edge). Sizes in u, times in s.
 */
export const EMP_BOLT = {
  seconds: 0.4,
  /** Fully bright for this long, then fading to nothing at `seconds`. */
  holdSeconds: 0.12,
  /** Where a bolt leaves the burst (u up). */
  height: 0.4,
  points: 14,
  /** Kinks stray this fraction of the bolt's length (and at least `minJitter`). */
  jitter: 0.09,
  minJitter: 0.12,
  /** New shapes every this many seconds. */
  flicker: 0.035,
  /** Chance a bolt blinks out for a frame (flicker). */
  blink: 0.15,
  coreWidth: 0.04,
  glowWidth: 0.2,
  coreColour: [0.92, 0.97, 1],
  glowColour: [0.3, 0.6, 1],
  glowAlpha: 0.65,
  /** A side branch off each bolt: points, and its length × the bolt's. */
  forkPoints: 6,
  forkLength: 0.35,
  /** Missing everything, it still lashes at the floor this many times, out to this × its radius. */
  emptyBolts: 4,
  emptyReach: 0.7,
  /** Most bolts drawn at once. */
  pool: 16,
} as const;

/** Where something a bolt reaches is drawn now (world, y up); undefined once it's gone. */
export type BoltLocator = (id: EntityId) => Point3 | undefined;

interface Bolt {
  readonly origin: Point3;
  /** Struck entity, or undefined for a lash at the floor (`end` fixed). */
  readonly target: EntityId | undefined;
  end: Point3;
  age: number;
  sinceFlicker: number;
  line: Point3[];
  fork: Point3[];
}

interface Slot {
  readonly core: Mesh;
  readonly glow: Mesh;
  readonly forkCore: Mesh;
  readonly forkGlow: Mesh;
  readonly coreMaterial: StandardMaterial;
  readonly glowMaterial: StandardMaterial;
}

/**
 * An EMP's discharge (walker spike): jagged lightning from the burst to each
 * tank and mine it knocked out, following them as they move, re-shaped every
 * few frames, with a short fork, a white core in a blue glow, gone in 0.4 s.
 * With nothing in reach it lashes at the floor instead. Pooled ribbons, each
 * with its own materials so it can fade alone. Cosmetic randomness (T-150).
 */
export class EmpBolts {
  private readonly slots: Slot[] = [];
  private bolts: Bolt[] = [];

  constructor(scene: Scene) {
    for (let i = 0; i < EMP_BOLT.pool; i++) {
      const coreMaterial = additive(scene, `emp-bolt-core-${i}`, EMP_BOLT.coreColour, 1);
      const glowMaterial = additive(
        scene,
        `emp-bolt-glow-${i}`,
        EMP_BOLT.glowColour,
        EMP_BOLT.glowAlpha,
      );
      this.slots.push({
        core: createRibbon(scene, `emp-bolt-core-${i}`, EMP_BOLT.points, coreMaterial),
        glow: createRibbon(scene, `emp-bolt-glow-${i}`, EMP_BOLT.points, glowMaterial),
        forkCore: createRibbon(scene, `emp-fork-core-${i}`, EMP_BOLT.forkPoints, coreMaterial),
        forkGlow: createRibbon(scene, `emp-fork-glow-${i}`, EMP_BOLT.forkPoints, glowMaterial),
        coreMaterial,
        glowMaterial,
      });
    }
  }

  /** An EMP went off at `point`: a bolt to each of `struck`, or lashes at the floor if none. */
  add(point: Vec2, radius: number, struck: readonly EntityId[], locate: BoltLocator): void {
    const origin = { x: point.x, y: EMP_BOLT.height, z: point.z };
    const fresh = (target: EntityId | undefined, end: Point3): Bolt => ({
      origin,
      target,
      end,
      age: 0,
      sinceFlicker: EMP_BOLT.flicker,
      line: [],
      fork: [],
    });
    for (const id of struck) {
      const end = locate(id);
      if (end !== undefined) {
        this.bolts.push(fresh(id, end));
      }
    }
    if (struck.length === 0) {
      for (let i = 0; i < EMP_BOLT.emptyBolts; i++) {
        const angle = Math.random() * Math.PI * 2;
        const reach = radius * EMP_BOLT.emptyReach * (0.5 + Math.random() * 0.5);
        const end = {
          x: point.x + Math.sin(angle) * reach,
          y: 0.02,
          z: point.z + Math.cos(angle) * reach,
        };
        this.bolts.push(fresh(undefined, end));
      }
    }
    // Oldest first out when the pool is full.
    this.bolts = this.bolts.slice(-EMP_BOLT.pool);
  }

  update(frameSeconds: number, locate: BoltLocator): void {
    this.bolts = this.bolts.filter((bolt) => bolt.age < EMP_BOLT.seconds);
    this.slots.forEach((slot, i) => {
      const bolt = this.bolts[i];
      const shown = bolt !== undefined && Math.random() >= EMP_BOLT.blink;
      for (const mesh of [slot.core, slot.glow, slot.forkCore, slot.forkGlow]) {
        mesh.isVisible = shown;
      }
      if (bolt === undefined) {
        return;
      }
      bolt.age += frameSeconds;
      bolt.sinceFlicker += frameSeconds;
      if (bolt.target !== undefined) {
        bolt.end = locate(bolt.target) ?? bolt.end;
      }
      if (bolt.sinceFlicker >= EMP_BOLT.flicker) {
        bolt.sinceFlicker = 0;
        reshape(bolt);
      }
      const fade = brightness(bolt.age);
      slot.coreMaterial.alpha = fade;
      slot.glowMaterial.alpha = EMP_BOLT.glowAlpha * fade;
      layRibbon(slot.core, bolt.line, EMP_BOLT.coreWidth);
      layRibbon(slot.glow, bolt.line, EMP_BOLT.glowWidth);
      layRibbon(slot.forkCore, bolt.fork, EMP_BOLT.coreWidth * 0.7);
      layRibbon(slot.forkGlow, bolt.fork, EMP_BOLT.glowWidth * 0.6);
    });
  }

  clear(): void {
    this.bolts = [];
    for (const slot of this.slots) {
      for (const mesh of [slot.core, slot.glow, slot.forkCore, slot.forkGlow]) {
        mesh.isVisible = false;
      }
    }
  }

  dispose(): void {
    for (const slot of this.slots) {
      for (const mesh of [slot.core, slot.glow, slot.forkCore, slot.forkGlow]) {
        mesh.dispose();
      }
      slot.coreMaterial.dispose();
      slot.glowMaterial.dispose();
    }
  }
}

/** Full for `holdSeconds`, then down to 0 at `seconds`. */
function brightness(age: number): number {
  const { holdSeconds, seconds } = EMP_BOLT;
  if (age <= holdSeconds) {
    return 1;
  }
  return Math.max(0, 1 - (age - holdSeconds) / (seconds - holdSeconds));
}

/** A new jagged path to the end, and a fork off it somewhere in its middle. */
function reshape(bolt: Bolt): void {
  const { origin, end } = bolt;
  const length = Math.hypot(end.x - origin.x, end.y - origin.y, end.z - origin.z);
  const jitter = Math.max(EMP_BOLT.minJitter, length * EMP_BOLT.jitter);
  bolt.line = jaggedLine(origin, end, EMP_BOLT.points, jitter, Math.random);
  const from = bolt.line[Math.floor(EMP_BOLT.points * (0.35 + Math.random() * 0.3))] ?? origin;
  const reach = length * EMP_BOLT.forkLength;
  const angle = Math.random() * Math.PI * 2;
  const tip = {
    x: from.x + Math.sin(angle) * reach,
    y: Math.max(0.02, from.y + (Math.random() - 0.5) * 0.4),
    z: from.z + Math.cos(angle) * reach,
  };
  bolt.fork = jaggedLine(from, tip, EMP_BOLT.forkPoints, jitter * 0.6, Math.random);
}

function additive(
  scene: Scene,
  name: string,
  colour: readonly [number, number, number],
  alpha: number,
): StandardMaterial {
  const material = new StandardMaterial(name, scene);
  material.emissiveColor = new Color3(...colour);
  material.disableLighting = true;
  material.backFaceCulling = false;
  material.alphaMode = Constants.ALPHA_ADD;
  material.alpha = alpha;
  return material;
}
