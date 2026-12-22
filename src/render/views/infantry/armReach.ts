import { Matrix, Quaternion, Vector3 } from '@babylonjs/core';
import type { Angles } from './rig';

type Point = readonly [number, number, number];

/**
 * One of the model soldier's arms as his mesh was baked (soldier models M3c;
 * `fit_soldier.py` measures it): its joints and the middle of its fist in the
 * figure's space (u), which way its palm faces, and the axis its elbow bends
 * about (in the game's axes a positive turn about it opens the elbow; the
 * ragdoll's `elbow` measures that rather than assume it).
 */
export interface ArmRest {
  readonly shoulder: Point;
  readonly elbow: Point;
  readonly wrist: Point;
  readonly fist: Point;
  readonly palm: Point;
  readonly hinge: Point;
}

/**
 * Where one of his hands goes: the middle of its fist, a point its elbow bends
 * out toward, which way its palm faces (as baked if left out), and the long
 * axis of what it closes round (a handguard, a grip), if its knuckles should
 * lie along it: the wrist bends toward it, as far as a wrist bends. Left out,
 * the wrist stays straight.
 */
export interface ArmReach {
  readonly fist: Point;
  readonly elbow: Point;
  readonly palm?: Point;
  readonly wraps?: Point;
}

/** An arm's joints' angles against the baked pose. */
export interface ArmAngles {
  readonly arm: Angles;
  readonly forearm: Angles;
  readonly hand: Angles;
}

/**
 * Rounds of moving the wrist to close the fist where it is asked (Newton's:
 * how the fist moves for a nudge of the wrist each way, then the move that
 * closes the miss). Each squares the miss; a handful leave none to see.
 */
const ROUNDS = 8;
/** The nudge (u) the fist's movement is measured over. */
const NUDGE = 1e-4;
/** The most (u) the wrist moves in one round, so a fist out of reach can't throw it far. */
const MOST = 0.05;
/** Close enough (u): a hundredth of a millimeter. */
const CLOSED = 5e-6;

/** Never quite straight: a locked elbow has no plane to bend in. */
const FULL_REACH = 0.999;

/**
 * The most (rad) a wrist bends off straight: about as far as a real one goes
 * sideways and back. His fingers curl round what they hold only if his
 * knuckles lie along it; with the wrist straight, a hand reaching forward to a
 * handguard closed on the air beside it (Brendan, M3c).
 */
export const WRIST_BEND = 0.6;

/**
 * The angles that close an arm's fist where `reach` says (pure; tested): a
 * two-bone reach, worked out once per soldier, since his gun is fixed in his
 * hands while he lives. The upper arm swings and rolls at the shoulder so the
 * elbow bends in the plane out toward `reach.elbow`; the elbow only hinges,
 * about its own axis, as a real one does; and the hand turns about the forearm
 * until its palm faces the way asked. Out of reach, the arm points straight at
 * the fist's place and stops short. Twisting at the elbow instead squeezes the
 * sleeve into a waist there (Brendan, M3c: like a balloon animal's twist).
 */
export function reachArm(rest: ArmRest, reach: ArmReach): ArmAngles {
  const arm = restOf(rest);
  const fist = vector(reach.fist);
  const closedAt = (wrist: Vector3): Vector3 => {
    const turned = solve(arm, wrist, reach);
    return turned.wrist.add(Vector3.TransformNormal(arm.fistFromWrist, turned.hand));
  };
  // Start on the line to the fist, the hand's length short of it.
  const toFist = fist.subtract(arm.shoulder);
  const short = Math.max(0, 1 - arm.fistFromWrist.length() / toFist.length());
  let wrist = within(arm, arm.shoulder.add(toFist.scale(short)));
  for (let round = 0; round < ROUNDS; round++) {
    const closed = closedAt(wrist);
    const miss = fist.subtract(closed);
    if (miss.length() < CLOSED) {
      break;
    }
    const move = moveFor(miss, closed, wrist, closedAt);
    wrist = within(arm, wrist.add(move.length() > MOST ? move.normalize().scale(MOST) : move));
  }
  const turns = solve(arm, wrist, reach);
  // Each joint turns against its parent: its own turn is its world turn with its parent's undone.
  return {
    arm: anglesOf(turns.upper),
    forearm: anglesOf(turns.fore.multiply(Matrix.Transpose(turns.upper))),
    hand: anglesOf(turns.hand.multiply(Matrix.Transpose(turns.fore))),
  };
}

/**
 * `wrist` kept where the arm can put it, a millimeter inside: past its reach
 * a nudge outward moves nothing, and the moves can't be measured.
 */
function within(rest: Rest, wrist: Vector3): Vector3 {
  const out = wrist.subtract(rest.shoulder);
  const most = (rest.upper + rest.lower) * FULL_REACH - 0.001;
  return out.length() > most ? rest.shoulder.add(out.scale(most / out.length())) : wrist;
}

/**
 * The wrist move that closes `miss`, from how the fist moves for a nudge of
 * the wrist along each axis; the miss itself if the fist can't move every way
 * (stretched out of reach).
 */
function moveFor(
  miss: Vector3,
  closed: Vector3,
  wrist: Vector3,
  closedAt: (wrist: Vector3) => Vector3,
): Vector3 {
  const [x, y, z] = [Vector3.Right(), Vector3.Up(), Vector3.Forward()].map((axis) =>
    closedAt(wrist.add(axis.scale(NUDGE)))
      .subtract(closed)
      .scale(1 / NUDGE),
  ) as [Vector3, Vector3, Vector3];
  // Rows: how the fist moves for each axis of the wrist's move (a move times the matrix).
  const moves = Matrix.FromValues(x.x, x.y, x.z, 0, y.x, y.y, y.z, 0, z.x, z.y, z.z, 0, 0, 0, 0, 1);
  if (Math.abs(moves.determinant()) < 1e-6) {
    return miss;
  }
  return Vector3.TransformNormal(miss, Matrix.Invert(moves));
}

/** An arm's rest, in the shape the reach works in. */
interface Rest {
  readonly shoulder: Vector3;
  readonly upper: number;
  readonly lower: number;
  readonly upperDir: Vector3;
  readonly foreDir: Vector3;
  readonly hinge: Vector3;
  readonly palm: Vector3;
  readonly fistFromWrist: Vector3;
}

function restOf({ shoulder, elbow, wrist, fist, palm, hinge }: ArmRest): Rest {
  const s = vector(shoulder);
  const e = vector(elbow);
  const w = vector(wrist);
  const upperDir = e.subtract(s).normalize();
  // Square to the upper arm, against rounding in the file.
  const axis = vector(hinge);
  const squared = axis.subtract(upperDir.scale(Vector3.Dot(axis, upperDir))).normalize();
  return {
    shoulder: s,
    upper: e.subtract(s).length(),
    lower: w.subtract(e).length(),
    upperDir,
    foreDir: w.subtract(e).normalize(),
    hinge: squared,
    palm: vector(palm).normalize(),
    fistFromWrist: vector(fist).subtract(w),
  };
}

/** How each part of the arm is turned (world, rows: a direction times the matrix), and where the wrist ends. */
interface Turns {
  readonly upper: Matrix;
  readonly fore: Matrix;
  readonly hand: Matrix;
  readonly wrist: Vector3;
}

function solve(rest: Rest, target: Vector3, reach: ArmReach): Turns {
  const toTarget = target.subtract(rest.shoulder);
  const along = toTarget.normalizeToNew();
  const far = Math.min(toTarget.length(), (rest.upper + rest.lower) * FULL_REACH);
  const out = outward(rest, along, vector(reach.elbow).subtract(rest.shoulder));
  // The elbow where both bones meet, bent out toward the hint.
  const a = (rest.upper ** 2 - rest.lower ** 2 + far ** 2) / (2 * far);
  const side = Math.sqrt(Math.max(0, rest.upper ** 2 - a * a));
  const elbow = rest.shoulder.add(along.scale(a)).add(out.scale(side));
  const wrist = rest.shoulder.add(along.scale(far));
  const upperTo = elbow.subtract(rest.shoulder).normalize();
  const foreTo = wrist.subtract(elbow).normalize();
  // The plane he bends in, oriented as the file's hinge is (`fit_soldier.py`, in the game's axes).
  const hinge = Vector3.Cross(along, out).normalize();
  const upper = frameTurn(rest.upperDir, rest.hinge, upperTo, hinge);
  const fore = upper.multiply(fromTo(Vector3.TransformNormal(rest.foreDir, upper), foreTo));
  const palm = Vector3.TransformNormal(rest.palm, fore);
  const want = reach.palm === undefined ? rest.palm : vector(reach.palm).normalize();
  const twisted = fore.multiply(turnAbout(across(palm, foreTo), across(want, foreTo), foreTo));
  if (reach.wraps === undefined) {
    return { upper, fore, hand: twisted, wrist };
  }
  // Which way his fingers point is settled by where he reaches, which every round shares.
  const reaching = vector(reach.fist).subtract(rest.shoulder).normalize();
  const bent = bendWrist(
    Vector3.TransformNormal(rest.palm, twisted),
    foreTo,
    want,
    reach.wraps,
    reaching,
  );
  return { upper, fore, hand: twisted.multiply(bent), wrist };
}

/**
 * The turn at the wrist (world, after the hand's twist) that lays the knuckles
 * along `wraps` with the palm toward `want`: a swing of the fingers off the
 * forearm's line, no further than `WRIST_BEND`, then a turn about them. The
 * fingers point on along `reaching` (shoulder to fist), never back at him;
 * the forearm's own line, which moves as the wrist is sought, could flip them
 * from one round to the next.
 */
function bendWrist(
  palm: Vector3,
  foreTo: Vector3,
  want: Vector3,
  wraps: Point,
  reaching: Vector3,
): Matrix {
  const knuckles = vector(wraps).normalize();
  const palmTo = across(want, knuckles);
  // The hand's own frame: fingers, palm, and knuckles (fingers × palm, as at rest).
  let fingers = Vector3.Cross(palmTo, knuckles);
  if (Vector3.Dot(fingers, reaching) < 0) {
    fingers = fingers.scale(-1);
  }
  const to = toward(foreTo, fingers, WRIST_BEND);
  const swing = fromTo(foreTo, to);
  const swung = Vector3.TransformNormal(palm, swing);
  return swing.multiply(turnAbout(across(swung, to), across(palmTo, to), to));
}

/** `from` turned toward `to`, no more than `most` (rad); both directions. */
function toward(from: Vector3, to: Vector3, most: number): Vector3 {
  const angle = Math.acos(Math.min(1, Math.max(-1, Vector3.Dot(from, to))));
  if (angle <= most) {
    return to.normalizeToNew();
  }
  const t = most / angle;
  return from
    .scale(Math.sin((1 - t) * angle))
    .add(to.scale(Math.sin(t * angle)))
    .normalize();
}

/** Square to the reach, toward the hint; the plane he was baked bending in if the hint is on the line. */
function outward(rest: Rest, along: Vector3, hint: Vector3): Vector3 {
  const out = hint.subtract(along.scale(Vector3.Dot(hint, along)));
  if (out.length() > 1e-6) {
    return out.normalize();
  }
  return Vector3.Cross(rest.hinge, along).normalize();
}

/** The turn taking `axis` to `toAxis` and `hinge` to `toHinge` (each pair square). */
function frameTurn(axis: Vector3, hinge: Vector3, toAxis: Vector3, toHinge: Vector3): Matrix {
  return Matrix.Transpose(rows(axis, hinge)).multiply(rows(toAxis, toHinge));
}

function rows(a: Vector3, n: Vector3): Matrix {
  const c = Vector3.Cross(a, n);
  return Matrix.FromValues(a.x, a.y, a.z, 0, n.x, n.y, n.z, 0, c.x, c.y, c.z, 0, 0, 0, 0, 1);
}

/** The least turn taking one direction to another. */
function fromTo(from: Vector3, to: Vector3): Matrix {
  const q = new Quaternion();
  Quaternion.FromUnitVectorsToRef(from.normalizeToNew(), to.normalizeToNew(), q);
  const m = new Matrix();
  q.toRotationMatrix(m);
  return m;
}

/**
 * The turn about `axis` taking `from` to `to` (both square to it). Past a
 * third of a turn it goes by way of a quarter turn, so it can't pick another
 * axis for a half turn.
 */
function turnAbout(from: Vector3, to: Vector3, axis: Vector3): Matrix {
  if (Vector3.Dot(from, to) > -0.5) {
    return fromTo(from, to);
  }
  const quarter = Vector3.Cross(axis, from).normalize();
  const way = Vector3.Dot(Vector3.Cross(from, to), axis) >= 0 ? quarter : quarter.scale(-1);
  return fromTo(from, way).multiply(fromTo(way, to));
}

/** `d` square to `axis`, as a direction. */
function across(d: Vector3, axis: Vector3): Vector3 {
  return d.subtract(axis.scale(Vector3.Dot(d, axis))).normalize();
}

/** A turn as the bones take it: pitch, yaw, roll (`placeJoints`, `Bone.rotation`). */
function anglesOf(m: Matrix): Angles {
  const { x, y, z } = Quaternion.FromRotationMatrix(m).toEulerAngles();
  return [x, y, z];
}

function vector([x, y, z]: Point): Vector3 {
  return new Vector3(x, y, z);
}
