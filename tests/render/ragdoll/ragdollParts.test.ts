import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  type Mesh,
  NullEngine,
  Quaternion,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
  VertexBuffer,
} from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import {
  hingeAngle,
  jointAngles,
  type Part,
  type PieceShape,
  ragdollParts,
} from '../../../src/render/ragdoll/ragdollParts';
import { parseGunModels } from '../../../src/render/views/infantry/gunModels';
import { ARM_SIDES } from '../../../src/render/views/infantry/heldArms';
import {
  type Angles,
  type FullPose,
  modelRig,
  placeJoints,
} from '../../../src/render/views/infantry/rig';
import { SoldierFigure } from '../../../src/render/views/infantry/SoldierFigure';
import { type Joint, JOINTS } from '../../../src/render/views/infantry/soldierBody';
import {
  parseSoldierModel,
  type SoldierModels,
} from '../../../src/render/views/infantry/soldierModel';
import { SOLDIER_KITS } from '../../../src/sim/defs/playerSoldier';
import type { SoldierKit } from '../../../src/sim/vehicles/InfantryDef';

const MODELS = join(__dirname, '../../../public/models');
const read = (file: string): unknown =>
  JSON.parse(readFileSync(join(MODELS, file), 'utf8')) as unknown;
const models: SoldierModels = {
  soldier: parseSoldierModel(read('soldier.json')),
  guns: parseGunModels(read('guns.json')),
};
const { arms } = models.soldier;
const rig = modelRig(arms);
const BODIES = SOLDIER_KITS.map((kit): [SoldierKit, readonly Part[]] => [
  kit,
  ragdollParts(rig, arms, kit),
]);
const RIFLEMAN = ragdollParts(rig, arms, 'rifle');
const STANDING = Object.fromEntries(
  JOINTS.map((joint): [Joint, Angles] => [joint, [0, 0, 0]]),
) as FullPose;
const DEGREE = Math.PI / 180;

/** How far (u) `point`, in its bone's own frame, lies outside `shape`: 0 or less inside. */
function outside(point: Vector3, shape: PieceShape): number {
  if (shape.kind === 'ball') {
    return Vector3.Distance(point, new Vector3(...shape.center)) - shape.radius;
  }
  if (shape.kind === 'capsule') {
    const from = new Vector3(...shape.from);
    const along = new Vector3(...shape.to).subtract(from);
    const t = Math.min(
      1,
      Math.max(0, Vector3.Dot(point.subtract(from), along) / along.lengthSquared()),
    );
    return Vector3.Distance(point, from.add(along.scale(t))) - shape.radius;
  }
  const off = point.subtract(new Vector3(...shape.center));
  const [x, y, z] = shape.half.map((half) => half - shape.round);
  const beyond = new Vector3(
    Math.abs(off.x) - (x ?? 0),
    Math.abs(off.y) - (y ?? 0),
    Math.abs(off.z) - (z ?? 0),
  );
  const out = Vector3.Maximize(beyond, Vector3.Zero()).length();
  return out + Math.min(Math.max(beyond.x, beyond.y, beyond.z), 0) - shape.round;
}

/** The model soldier's mesh as the game builds it for `kit` (his gun and pack merged in), as baked. */
function meshOf(kit: SoldierKit): { positions: ArrayLike<number>; joints: ArrayLike<number> } {
  const scene = new Scene(new NullEngine());
  const root = new TransformNode('root', scene);
  const figure = new SoldierFigure(
    scene,
    'man',
    'insurgent',
    kit,
    new StandardMaterial('cloth', scene),
    root,
    models,
  );
  const mesh = figure.root.getChildMeshes()[0] as Mesh;
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind) ?? [];
  const joints = mesh.getVerticesData(VertexBuffer.MatricesIndicesKind) ?? [];
  scene.dispose();
  return { positions, joints };
}

describe("a corpse's parts (ragdoll plan R1)", () => {
  it.each(BODIES)('%s: every part hangs from one listed before it', (_, parts) => {
    const seen = new Set<Joint>();
    for (const part of parts) {
      if (part.on !== undefined) {
        expect(seen.has(part.on), part.joint).toBe(true);
        expect(part.link, part.joint).toBeDefined();
      }
      seen.add(part.joint);
    }
    expect(parts.filter((part) => part.on === undefined).map((part) => part.joint)).toEqual([
      'pelvis',
    ]);
  });

  it.each(BODIES)('%s weighs what a man does, most of it in his trunk', (_, parts) => {
    const weight = (part: Part): number => part.pieces.reduce((sum, piece) => sum + piece.mass, 0);
    const total = parts.reduce((sum, part) => sum + weight(part), 0);
    expect(total).toBeGreaterThan(60);
    expect(total).toBeLessThan(80);
    const heaviest = parts.reduce((a, b) => (weight(b) > weight(a) ? b : a));
    expect(heaviest.joint).toBe('chest');
  });

  it.each(ARM_SIDES)(
    "the model's %s elbow straightens no further than straight and closes to 150°",
    (side) => {
      const { shoulder, elbow, wrist } = arms[side];
      const upper = new Vector3(...elbow).subtract(new Vector3(...shoulder)).normalize();
      const lower = new Vector3(...wrist).subtract(new Vector3(...elbow)).normalize();
      const link = RIFLEMAN.find((part) => part.joint === `forearm-${side}`)?.link;
      if (link?.kind !== 'hinge') {
        throw new Error('the forearm hangs on a hinge');
      }
      const bend = (angle: number): number => {
        const turned = lower.applyRotationQuaternion(
          Quaternion.RotationAxis(new Vector3(...link.axis), angle),
        );
        return Math.acos(Math.min(1, Vector3.Dot(upper, turned))) / DEGREE;
      };
      const ends = link.limits.map(bend).sort((a, b) => a - b);
      expect(ends[0]).toBeCloseTo(0, 1);
      expect(ends[1]).toBeCloseTo(150, 1);
    },
  );

  it.each(SOLDIER_KITS)(
    "the %s's mesh, gear and all, lies within his shapes, so he touches the floor where it does",
    (kit) => {
      const { positions, joints } = meshOf(kit);
      const origins = placeJoints(STANDING, Vector3.Zero(), rig);
      const pieces = ragdollParts(rig, arms, kit).flatMap((part) => part.pieces);
      const out = new Map<Joint, number[]>();
      for (let vertex = 0; vertex < positions.length / 3; vertex++) {
        const joint = JOINTS[joints[vertex * 4] ?? 0];
        const mine = pieces.filter(({ bone }) => bone === joint);
        const origin = joint === undefined ? undefined : origins.get(joint)?.getTranslation();
        // His gun drops from his hands; it has no shape.
        if (joint === undefined || origin === undefined || mine.length === 0) {
          continue;
        }
        const point = new Vector3(
          positions[vertex * 3] ?? 0,
          positions[vertex * 3 + 1] ?? 0,
          positions[vertex * 3 + 2] ?? 0,
        ).subtract(origin);
        const distance = Math.min(...mine.map(({ shape }) => outside(point, shape)));
        out.set(joint, [...(out.get(joint) ?? []), distance]);
      }
      expect(out.size).toBeGreaterThan(10);
      for (const [joint, distances] of out) {
        distances.sort((a, b) => a - b);
        const nearlyAll = distances[Math.floor(0.99 * (distances.length - 1))] ?? 0;
        expect(nearlyAll, joint).toBeLessThan(0.015);
      }
    },
  );

  it('measures a turn about one axis as its angle, as the physics does', () => {
    const angle = 0.7;
    expect(jointAngles(Quaternion.RotationAxis(Vector3.Right(), angle))[0]).toBeCloseTo(angle, 6);
    expect(jointAngles(Quaternion.RotationAxis(Vector3.Up(), -angle))[1]).toBeCloseTo(-angle, 6);
    const axis = new Vector3(1, 2, -2).normalize();
    const turn = Quaternion.RotationAxis(axis, angle);
    expect(hingeAngle(turn, [axis.x, axis.y, axis.z])).toBeCloseTo(angle, 6);
    expect(hingeAngle(turn.scale(-1), [axis.x, axis.y, axis.z])).toBeCloseTo(angle, 6);
  });
});
