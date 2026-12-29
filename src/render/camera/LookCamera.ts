import { Vector3 } from '@babylonjs/core';
import type { TargetCamera } from '@babylonjs/core';
import { Vec2 } from '../../sim/core/Vec2';
import { toBabylonPosition } from '../coords';
import type { ShakeOffset } from './CameraShake';
import type { LookRig } from './lookPose';

/** Where the player is looking from this frame. */
export interface LookView {
  readonly rig: LookRig;
  /** World heading the camera faces. */
  readonly heading: number;
  /** The turret's pivot from the tank's center (world axes, u). */
  readonly pivot: Vec2;
  /** Looks round this point instead of the followed tank (the menu battle). */
  readonly at?: Vec2;
}

/** Shake was tuned for a camera 34 u up; this close it needs far less. */
const SHAKE_SCALE = 0.3;

/**
 * Poses the game's one camera for the chase and first-person views.
 * Shares it with `SliceCamera`, so bloom, picking and overlays need no wiring.
 */
export class LookCamera {
  constructor(private readonly camera: TargetCamera) {}

  place(tank: Vec2, view: LookView, shake: ShakeOffset): void {
    const { rig, heading } = view;
    const along = Vec2.fromHeading(heading).scale(rig.ahead);
    const side = Vec2.fromHeading(heading + Math.PI / 2).scale(shake.x * SHAKE_SCALE);
    const at = tank.add(view.pivot).add(along).add(side);
    const eye = toBabylonPosition(at, rig.height + shake.y * SHAKE_SCALE);
    const ahead = toBabylonPosition(Vec2.fromHeading(heading), -Math.tan(rig.pitch));
    this.camera.fov = rig.fov;
    this.camera.minZ = rig.near ?? 0.1;
    this.camera.maxZ = 400;
    this.camera.position = eye;
    this.camera.setTarget(eye.add(new Vector3(ahead.x, ahead.y, ahead.z)));
  }
}
