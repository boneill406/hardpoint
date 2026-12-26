import type { IParticleSystem, Scene } from '@babylonjs/core';

/**
 * Holds every particle system in a scene still, as it is, and lets them go
 * again (S4: pausing). Babylon steps particles by `updateSpeed` times the
 * frame's time and treats a frame of no time as a normal one, so a system is
 * held by its speed: 0 neither ages, moves nor emits its particles, and they
 * are still drawn.
 */
export class ParticleHold {
  private held = new Map<IParticleSystem, number>();

  /** Holds every system the scene has now; holding again changes nothing. */
  hold(scene: Scene): void {
    for (const system of scene.particleSystems) {
      if (!this.held.has(system)) {
        this.held.set(system, system.updateSpeed);
        system.updateSpeed = 0;
      }
    }
  }

  /** Every held system runs on at the speed it had. */
  release(): void {
    for (const [system, speed] of this.held) {
      system.updateSpeed = speed;
    }
    this.held.clear();
  }
}
