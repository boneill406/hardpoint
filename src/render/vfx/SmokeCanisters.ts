import { Color3, MeshBuilder, StandardMaterial } from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import type { Vec2 } from '../../sim/core/Vec2';
import { RENDER_GROUP } from '../renderGroups';

/** A smoke canister's flight (walker spike; Brendan: see it go up, smoke from it overhead). */
export const SMOKE_CANISTER = {
  /** Leaves the turret top (u up) and bursts this high, this many seconds later. */
  from: 1,
  to: 3,
  seconds: 0.35,
  diameter: 0.16,
  length: 0.3,
  /** Tumble while rising, rad/s. */
  spin: 14,
  pool: 4,
} as const;

interface Flight {
  readonly mesh: Mesh;
  readonly point: Vec2;
  age: number;
}

/**
 * Smoke canisters (walker spike): a small dark cylinder thrown straight up off
 * the turret, tumbling, slowing as it rises; at the top it's gone and
 * `onBurst` fires (the air burst). Pooled meshes. Render-only.
 */
export class SmokeCanisters {
  private readonly idle: Mesh[] = [];
  private flights: Flight[] = [];

  constructor(
    scene: Scene,
    private readonly onBurst: (point: Vec2) => void,
  ) {
    const material = new StandardMaterial('smoke-canister-mat', scene);
    material.diffuseColor = new Color3(0.24, 0.27, 0.2);
    material.specularColor = new Color3(0.25, 0.25, 0.25);
    for (let i = 0; i < SMOKE_CANISTER.pool; i++) {
      const mesh = MeshBuilder.CreateCylinder(
        `smoke-canister-${i}`,
        { diameter: SMOKE_CANISTER.diameter, height: SMOKE_CANISTER.length, tessellation: 10 },
        scene,
      );
      mesh.material = material;
      mesh.isPickable = false;
      mesh.renderingGroupId = RENDER_GROUP.effects;
      mesh.setEnabled(false);
      this.idle.push(mesh);
    }
  }

  launch(point: Vec2): void {
    const mesh = this.idle.pop();
    if (mesh === undefined) {
      this.onBurst(point);
      return;
    }
    mesh.setEnabled(true);
    this.flights.push({ mesh, point, age: 0 });
  }

  update(frameSeconds: number): void {
    const { from, to, seconds, spin } = SMOKE_CANISTER;
    for (const flight of this.flights) {
      flight.age += frameSeconds;
      const s = Math.min(1, flight.age / seconds);
      // Thrown up, slowing near the top.
      const height = from + (to - from) * (1 - (1 - s) ** 2);
      flight.mesh.position.set(flight.point.x, height, flight.point.z);
      flight.mesh.rotation.set(flight.age * spin, 0, flight.age * spin * 0.6);
    }
    const done = this.flights.filter((flight) => flight.age >= seconds);
    this.flights = this.flights.filter((flight) => flight.age < seconds);
    for (const flight of done) {
      flight.mesh.setEnabled(false);
      this.idle.push(flight.mesh);
      this.onBurst(flight.point);
    }
  }

  clear(): void {
    for (const flight of this.flights) {
      flight.mesh.setEnabled(false);
      this.idle.push(flight.mesh);
    }
    this.flights = [];
  }

  dispose(): void {
    for (const mesh of [...this.idle, ...this.flights.map((flight) => flight.mesh)]) {
      mesh.dispose();
    }
    this.idle.length = 0;
    this.flights = [];
  }
}
