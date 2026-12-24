import { Matrix, Quaternion, Vector3 } from '@babylonjs/core';
import { at } from './subdivide';

/**
 * A part thrown off a wreck (wrecks plan W3b: its turret, a torn-off plate),
 * baked where W3a lays it and given a body to fly there in the corpses'
 * physics. All in the wreck mesh's own frame. Babylon's matrices apply left
 * to right: `v × unplace` takes a baked vertex into the body's frame, `v ×
 * start` puts the body where it flies from.
 */
export interface LoosePart {
  /** Its bone in the wreck's skeleton. */
  readonly bone: number;
  /** Baked vertex → the body's own frame (centered on its box). */
  readonly unplace: Matrix;
  /** The box the body is, its half sizes (u). */
  readonly half: Vector3;
  /** The body's pose as it flies off. */
  readonly start: Matrix;
  /** Its speed as it flies off (u/s). */
  readonly velocity: Vector3;
  /** Its spin as it flies off (rad/s, about each axis). */
  readonly spin: Vector3;
}

/** A body's frame: where its baked vertices sit in it, its box, and its pose as baked. */
export interface PartFrame {
  readonly unplace: Matrix;
  readonly half: Vector3;
  /** Body → mesh as baked (the inverse of `unplace`). */
  readonly baked: Matrix;
}

/**
 * The frame of the part made of `members` (vertex indices into `positions`),
 * turned as `rotation` (its baked orientation), centered on the box that holds
 * it in that frame: so the box is as tight as it can be for a part lying at
 * an angle.
 */
export function partFrame(
  positions: ArrayLike<number>,
  members: readonly number[],
  rotation: Quaternion,
): PartFrame {
  const unturn = Matrix.Identity();
  Quaternion.Inverse(rotation).toRotationMatrix(unturn);
  const low = new Vector3(Infinity, Infinity, Infinity);
  const high = new Vector3(-Infinity, -Infinity, -Infinity);
  const point = new Vector3();
  for (const v of members) {
    Vector3.TransformCoordinatesFromFloatsToRef(
      at(positions, v * 3),
      at(positions, v * 3 + 1),
      at(positions, v * 3 + 2),
      unturn,
      point,
    );
    low.minimizeInPlace(point);
    high.maximizeInPlace(point);
  }
  const center = low.add(high).scale(0.5);
  const unplace = unturn.multiply(Matrix.Translation(-center.x, -center.y, -center.z));
  return { unplace, half: high.subtract(low).scale(0.5), baked: unplace.clone().invert() };
}

/**
 * How fast a body leaves `from` to come down at `to` (poses in the mesh's
 * frame), thrown up at `rise` u/s against `gravity`; and the spin that turns
 * it from the one orientation to the other in that time. Physics bounces it
 * after; it ends near, not on, where W3a lays it.
 */
export function launch(
  from: Matrix,
  to: Matrix,
  rise: number,
  gravity: number,
): { velocity: Vector3; spin: Vector3; seconds: number } {
  const start = from.getTranslation();
  const end = to.getTranslation();
  const drop = start.y - end.y;
  // Up at `rise`, down past where it started to `drop` below it.
  const seconds = (rise + Math.sqrt(rise * rise + 2 * gravity * Math.max(0, drop))) / gravity;
  const velocity = new Vector3((end.x - start.x) / seconds, rise, (end.z - start.z) / seconds);
  const turn = Quaternion.FromRotationMatrix(to.getRotationMatrix()).multiply(
    Quaternion.Inverse(Quaternion.FromRotationMatrix(from.getRotationMatrix())),
  );
  return { velocity, spin: angularVelocity(turn, seconds), seconds };
}

/** The steady spin (rad/s) that turns by `turn` in `seconds`, the short way. */
function angularVelocity(turn: Quaternion, seconds: number): Vector3 {
  const q = turn.w < 0 ? turn.scale(-1) : turn;
  const sine = Math.sqrt(q.x * q.x + q.y * q.y + q.z * q.z);
  if (sine < 1e-6) {
    return Vector3.Zero();
  }
  const angle = 2 * Math.atan2(sine, q.w);
  return new Vector3(q.x / sine, q.y / sine, q.z / sine).scale(angle / seconds);
}
