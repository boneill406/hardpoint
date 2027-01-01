import { angleDelta, degToRad } from '../sim/core/angles';
import { clamp } from '../sim/core/scalar';
import type { Transform } from '../sim/core/Transform';
import { Vec2 } from '../sim/core/Vec2';
import type { VehicleCommand } from '../sim/vehicles/VehicleCommand';
import type { AimIntent, DriveIntent, PlayerIntent } from './PlayerIntent';

/** Stick aim with no range becomes a ground point this far from the tank (u). Far enough that turret aim is stable. */
const STICK_AIM_DISTANCE = 8;
/** `direct` driving: the heading error (and above) at which the tank turns at full rate. */
const DIRECT_FULL_TURN_ANGLE = degToRad(30);
/** `backsUp` driving: pushed farther than this from the hull's front, it reverses. */
const BACK_UP_ANGLE = degToRad(120);
/** Wheels turn only while rolling, so they keep at least this much throttle however far they have to turn. */
const ROLLING_THROTTLE = 0.45;

/**
 * Turns a device-level intent into the sim's `VehicleCommand`. Runs in the app
 * layer, before the tick, reading (never writing) the player tank's transform:
 * stick aim and `direct` driving are relative to where the tank is and faces.
 *
 * With no aim (stick released, cursor off the ground) the command has no aim
 * point, and the stabilized turret holds its heading.
 *
 * `twinStick` (walker spike): the drive becomes `move`, a world direction,
 * instead of throttle and turn. `wheeled`: it can't pivot, so `direct`
 * driving keeps it rolling through a turn.
 */
export function intentToCommand(
  intent: PlayerIntent,
  tank: Transform,
  twinStick = false,
  wheeled = false,
): VehicleCommand {
  const aimPoint = aimToPoint(intent.aim, tank.position);
  const fire = {
    firePrimary: intent.firePrimary,
    fireSecondary: intent.fireSecondary,
    fireUtility: intent.fireUtility,
  };
  if (twinStick) {
    return { throttle: 0, turn: 0, aimPoint, ...fire, move: driveToMove(intent.drive) };
  }
  const { throttle, turn } = driveToThrottleTurn(intent.drive, tank.heading, wheeled);
  return { throttle, turn, aimPoint, ...fire };
}

/**
 * Twin-stick walking (walker spike): a world direction to walk. The stick's
 * `direct` drive already is one; keys (`tank` drive) become screen directions,
 * W up the screen (+z) and D right (+x), with diagonals no faster than straight.
 */
function driveToMove(drive: DriveIntent): Vec2 {
  const move = drive.kind === 'direct' ? drive.direction : new Vec2(drive.turn, drive.throttle);
  const length = move.length();
  return length > 1 ? move.scale(1 / length) : move;
}

function driveToThrottleTurn(
  drive: DriveIntent,
  heading: number,
  wheeled: boolean,
): { throttle: number; turn: number } {
  if (drive.kind === 'tank') {
    return { throttle: drive.throttle, turn: drive.turn };
  }
  const strength = Math.min(1, drive.direction.length());
  if (strength === 0) {
    return { throttle: 0, turn: 0 };
  }
  // Turn toward the stick direction; drive forward only as far as the hull already faces it,
  // so a target behind the tank makes it pivot first instead of driving off the wrong way.
  const toStick = angleDelta(heading, drive.direction.heading());
  // Backing up, it is the tail that swings toward the stick.
  const reverse = drive.backsUp === true && Math.abs(toStick) > BACK_UP_ANGLE;
  const error = reverse ? angleDelta(Math.PI, toStick) : toStick;
  const least = wheeled ? ROLLING_THROTTLE : 0;
  return {
    throttle: (reverse ? -1 : 1) * strength * Math.max(least, Math.cos(error)),
    turn: clamp(error / DIRECT_FULL_TURN_ANGLE, -1, 1),
  };
}

function aimToPoint(aim: AimIntent, tankPosition: Vec2): Vec2 | undefined {
  switch (aim.kind) {
    case 'point':
      return aim.point;
    case 'direction':
      return tankPosition.add(aim.direction.normalize().scale(aim.distance ?? STICK_AIM_DISTANCE));
    case 'none':
      return undefined;
  }
}
