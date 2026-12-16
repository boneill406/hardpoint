import { Quaternion, TransformNode, Vector3 } from '@babylonjs/core';
import { toBabylonPosition, toBabylonRotationY } from '../../coords';
import { Vec2 } from '../../../sim/core/Vec2';
import type { Point3 } from '../tank/convexLoft';
import type { Palette } from '../tank/palettes';
import type { TankParts } from '../tank/TankParts';
import { LegGait, type Foot, type Footfall, type HipMotion } from './LegGait';
import { bendLeg } from './legIk';

/** Sizes in u. */
export const LEG = {
  thigh: 0.66,
  shin: 0.68,
  /** The hip joints, either side of the pelvis. */
  hipSide: 0.4,
  ankleHeight: 0.2,
  /** The pelvis over standing feet. */
  standing: 1.12,
  /** It never sinks below this, however wide the stride. */
  lowest: 0.72,
  stepLift: 0.34,
  /** Knees point out a little as well as forward. */
  kneeOut: 0.35,
} as const;

/** How much of a stiff leg's rise and fall the body shows, and how fast it follows (per s). */
const BOB = { share: 0.5, rate: 16 };
const SIDES = [-1, 1] as const;

interface Leg {
  readonly thigh: TransformNode;
  readonly shin: TransformNode;
  readonly foot: TransformNode;
}

/**
 * The walker's legs (architecture.md §6): `LegGait` decides where the feet
 * are, two-bone IK bends each leg from its hip to its foot, and the pelvis
 * rises and falls with them. In world space, because planted feet stay put
 * while the hips move over them. Cosmetic: nothing here reaches the sim.
 */
export class LegRig {
  /** Every node that moves on its own, for merging each one's pieces. */
  readonly nodes: TransformNode[] = [];
  /** Height (u) of the pelvis now. */
  height: number = LEG.standing;
  private readonly legs: readonly Leg[];
  private gait: LegGait | undefined;

  constructor(
    private readonly parts: TankParts,
    private readonly root: TransformNode,
    palette: Palette,
  ) {
    this.legs = SIDES.map((side) => this.buildLeg(side, palette));
  }

  /** Moves the feet and bends the legs to them; returns the feet that came down. */
  update(hips: HipMotion, seconds: number): Footfall[] {
    this.gait ??= new LegGait(hips);
    const footfalls = this.gait.update(hips, seconds);
    const { feet } = this.gait;
    this.height += (this.supported(hips, feet) - this.height) * (1 - Math.exp(-BOB.rate * seconds));
    this.legs.forEach((leg, i) => {
      const foot = feet[i];
      const side = SIDES[i];
      if (foot !== undefined && side !== undefined) {
        this.pose(leg, side, hips, foot);
      }
    });
    return footfalls;
  }

  /** The pelvis rides highest with a foot right under it and dips as the feet spread. */
  private supported(hips: HipMotion, feet: readonly Foot[]): number {
    const planted = feet.filter((foot) => foot.lift === 0);
    const tall = LEG.standing - LEG.ankleHeight;
    const dips = planted.map((foot) => {
      const away = Math.min(tall * 0.95, foot.position.distanceTo(hips.position) - LEG.hipSide);
      return tall - Math.sqrt(tall * tall - Math.max(0, away) ** 2);
    });
    const dip = dips.reduce((sum, value) => sum + value, 0) / Math.max(1, dips.length);
    return Math.max(LEG.lowest, LEG.standing - dip * BOB.share);
  }

  private pose(leg: Leg, side: -1 | 1, hips: HipMotion, foot: Foot): void {
    const right = Vec2.fromHeading(hips.heading + Math.PI / 2);
    const forward = Vec2.fromHeading(hips.heading);
    const joint = hips.position.add(right.scale(side * LEG.hipSide));
    const hip: Point3 = [joint.x, this.height, joint.z];
    const sole = foot.lift * LEG.stepLift;
    const ankle: Point3 = [foot.position.x, sole + LEG.ankleHeight, foot.position.z];
    const out = forward.add(right.scale(side * LEG.kneeOut));
    const bent = bendLeg(hip, ankle, LEG.thigh, LEG.shin, [out.x, 0, out.z]);
    aim(leg.thigh, hip, bent.knee, right);
    aim(leg.shin, bent.knee, bent.ankle, right);
    const at = toBabylonPosition(foot.position);
    leg.foot.position.set(at.x, bent.ankle[1] - LEG.ankleHeight, at.z);
    // Toes hang as the foot lifts.
    leg.foot.rotation.set(foot.lift * 0.35, toBabylonRotationY(foot.heading), 0);
  }

  private buildLeg(side: -1 | 1, palette: Palette): Leg {
    const [thigh, shin, foot] = ['thigh', 'shin', 'foot'].map((name) => {
      const node = new TransformNode(`${this.parts.name}-${name}${side}`, this.parts.scene);
      node.parent = this.root;
      this.nodes.push(node);
      return node;
    }) as [TransformNode, TransformNode, TransformNode];
    this.buildThigh(thigh, palette);
    this.buildShin(shin, palette);
    this.buildFoot(foot, palette);
    return { thigh, shin, foot };
  }

  /** Bones run along +z from their upper joint; +y is the side the knee faces. */
  private buildThigh(parent: TransformNode, palette: Palette): void {
    const { parts } = this;
    const armor = parts.material('armor', palette.armor);
    const dark = parts.material('armor-dark', palette.armorDark);
    this.joint(parent, 0.34, 0.3, 0, palette);
    parts.box('thigh', [0.2, 0.22, LEG.thigh], dark, { parent, at: [0, 0, LEG.thigh / 2] });
    parts.box('thigh-plate', [0.28, 0.12, LEG.thigh * 0.72], armor, {
      parent,
      at: [0, 0.12, LEG.thigh * 0.48],
    });
  }

  private buildShin(parent: TransformNode, palette: Palette): void {
    const { parts } = this;
    const armor = parts.material('armor', palette.armor);
    const light = parts.material('armor-light', palette.armorLight);
    const steel = parts.material('steel', palette.steel);
    this.joint(parent, 0.26, 0.3, 0, palette);
    parts.box('knee-cap', [0.24, 0.1, 0.24], light, { parent, at: [0, 0.16, 0.02] });
    parts.box('shin', [0.15, 0.16, LEG.shin], steel, { parent, at: [0, 0, LEG.shin / 2] });
    parts.box('shin-guard', [0.25, 0.12, LEG.shin * 0.66], armor, {
      parent,
      at: [0, 0.09, LEG.shin * 0.52],
    });
    this.joint(parent, 0.18, 0.2, LEG.shin, palette);
  }

  /** Two splayed toes ahead and a heel spur behind, on a thick pad. */
  private buildFoot(parent: TransformNode, palette: Palette): void {
    const { parts } = this;
    const dark = parts.material('armor-dark', palette.armorDark);
    const armor = parts.material('armor', palette.armor);
    parts.box('foot', [0.28, 0.16, 0.34], armor, { parent, at: [0, 0.1, 0] });
    for (const side of SIDES) {
      const toe = parts.box('toe', [0.15, 0.1, 0.36], dark, {
        parent,
        at: [side * 0.12, 0.05, 0.28],
      });
      toe.rotation.y = side * 0.28;
    }
    parts.box('heel', [0.14, 0.09, 0.22], dark, { parent, at: [0, 0.045, -0.24] });
  }

  /** A round joint across the leg. */
  private joint(
    parent: TransformNode,
    diameter: number,
    width: number,
    at: number,
    palette: Palette,
  ): void {
    const joint = this.parts.disc(
      'joint',
      { diameter, height: width, sides: 12 },
      this.parts.material('track', palette.track),
      { parent, at: [0, 0, at] },
    );
    joint.rotation.z = Math.PI / 2;
  }
}

/** Puts a bone's node at `from`, its +z toward `to`, its +x as near `right` as that allows. */
function aim(node: TransformNode, from: Point3, to: Point3, right: Vec2): void {
  const start = new Vector3(...from);
  const along = new Vector3(...to).subtract(start).normalize();
  const across = new Vector3(right.x, 0, right.z);
  across.subtractInPlace(along.scale(Vector3.Dot(across, along))).normalize();
  const up = Vector3.Cross(along, across);
  node.position.copyFrom(start);
  node.rotationQuaternion = Quaternion.RotationQuaternionFromAxis(across, up, along);
}
