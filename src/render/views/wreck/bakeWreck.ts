import {
  DynamicTexture,
  Matrix,
  Mesh,
  Quaternion,
  StandardMaterial,
  TransformNode,
  Vector3,
  VertexBuffer,
  VertexData,
} from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import type { WreckOf } from '../../../sim/arena/Prop';
import { wrapAngle } from '../../../sim/core/angles';
import { Vec2 } from '../../../sim/core/Vec2';
import { toBabylonRotationY } from '../../coords';
import { HULL } from '../tank/bodies/hullHeights';
import { PrimitiveTankModel } from '../tank/PrimitiveTankModel';
import { deathDegree, deathScore } from './deathDegree';
import { bendOffset, bumps, burntColor, dentOffset } from './mangle';
import { at, subdivide, without, type Soup } from './subdivide';
import { roadWheels, rollOnAfter, THROWN_TRACK, trackLinks, type TrackRun } from './thrownTrack';
import { append, chunkShape, foldedPlate, linkShapes, wheelShape } from './wreckPieces';
import { launch, partFrame, type LoosePart } from './looseParts';
import { turretLanding, type OpenGround } from './turretLanding';
import { cutChunks, type WreckChunk } from './wreckChunks';
import { WRECK_MOTION } from './wreckMotion';
import {
  offRing,
  wreckDamage,
  type Debris,
  type WreckDamage,
  type WreckFrame,
} from './wreckDamage';
import { WRECK_LOOK, wreckJitter } from './wreckLook';

/** What each vertex of a wreck belongs to, so its parts can be bent and thrown apart. */
export const WRECK_GROUP = {
  hull: 0,
  turret: 1,
  trackLeft: 2,
  trackRight: 3,
  gun: 10,
  wheel: 50,
  debris: 90,
  /** Bare road wheels: not dented, not rolled with a turret. */
  gear: 91,
  /** A thrown track's links, on the floor: they stay put while the hull hops (W3b). */
  links: 92,
};

/**
 * The wreck's skeleton (W3b): what lies on the floor, the hull, the turret
 * while it stays on (on the hull's bone, so it hops with it), then a bone for
 * each part thrown off.
 */
export const WRECK_BONE = { floor: 0, hull: 1, turret: 2, firstPart: 3 } as const;

/** Edges longer than this (u) are split, so a plate has vertices to dent and buckle. */
const MAX_EDGE = 0.2;
/** How finely plates buckle (waves a u). */
const CRUMPLE_FREQUENCY = 4.5;

type Vec3 = [number, number, number];

/** One gun's line in the model's frame: from its tip back along `axis` for `length`. */
interface GunLine {
  readonly group: number;
  readonly onTurret: boolean;
  readonly tip: Vec3;
  readonly axis: Vec3;
  readonly length: number;
  readonly side: number;
}

/**
 * A baked wreck, and how hard it died (its fire depends on it). Its mesh is
 * skinned (W3b): each vertex on one bone of `WRECK_BONE`, so the hull can hop
 * and each of `parts` fly; with every bone at rest it is W3a's wreck as laid
 * out. `away` is the way the blast pushed it (mesh frame: x, z, unit).
 */
export interface BakedWreck {
  readonly mesh: Mesh;
  readonly damage: WreckDamage;
  readonly parts: readonly LoosePart[];
  /** What is still on it, cut to come off bit by bit as it is shot apart (W7), each on its own bone after the parts'. */
  readonly chunks: readonly WreckChunk[];
  readonly bones: number;
  readonly away: readonly [number, number];
  /**
   * The turret bone's first pose, on the hull's: where the live turret was,
   * so it comes round to the wreck's from there and doesn't jump. None when
   * it is thrown off or the wreck rolled over.
   */
  readonly turret?: Matrix;
}

/** A part as baked: its vertices, how it is turned, and where it flies from. */
interface Thrown {
  readonly members: readonly number[];
  readonly rotation: Quaternion;
  /** Its pose before it was thrown, as `partFrame`'s `baked` → this (the turret on its ring), if it had one. */
  readonly from?: Matrix;
  readonly rise: number;
}

/**
 * Builds the vehicle's model, damages it as its death deserves (wrecks plan
 * W3: `deathDegree` → `wreckDamage`) and bakes it into one mesh in its own
 * frame: posed (hull settled and leaning, turret askew, guns drooping, wheels
 * splayed), split finely, dented and buckled, its guns bent, burnt in
 * patches, then its tracks and turret thrown off and a Humvee rolled over.
 * `open` says where a thrown turret may land (none given: it stays on, off its ring).
 */
export function bakeWreck(
  scene: Scene,
  name: string,
  wreck: WreckOf,
  placed: { readonly position: Vec2; readonly heading: number },
  open?: OpenGround,
): BakedWreck {
  const { def } = wreck;
  const model = new PrimitiveTankModel(scene, name, def, wreck.faction);
  const frame = frameOf(wreck, model);
  const hit = toLocal(wreck.death.point.sub(placed.position), placed.heading);
  const degree = deathDegree(wreck.death, def.health);
  const score = deathScore(wreck.death, def.health);
  let damage = wreckDamage(degree, wreck.vehicle, frame, [hit.x, hit.z], score);
  const landing = damage.turret.off ? landingOf(wreck, placed, open) : undefined;
  if (damage.turret.off && landing === undefined) {
    damage = { ...damage, turret: offRing(wreck.vehicle, 0) };
  }
  pose(model, wreck, placed.heading, damage);
  const turretStart =
    landing !== undefined || damage.rolled !== 0
      ? undefined
      : liveTurret(model, wreck, placed.heading, damage.turret);
  const guns = gunLines(model, wreck);
  const pivot = model.turret.getAbsolutePosition();
  let soup = subdivide(gather(model, guns), MAX_EDGE);
  model.dispose();
  mangle(soup, damage, guns, wreck.vehicle, [pivot.x, pivot.y, pivot.z], frame);
  sagTracks(soup, damage, wreck.vehicle);
  const clear = local(placed, open);
  // Links don't run under a thrown turret.
  const free = (x: number, z: number): boolean =>
    clear(x, z) &&
    (landing === undefined || Math.hypot(x - landing.x, z - landing.z) > def.hull.width * 0.45);
  soup = throwTracks(soup, damage, wreck.vehicle, free, rollOnAfter(wreck.speed));
  const turret =
    landing === undefined ? undefined : throwTurret(soup, guns, pivot, landing, wreck.vehicle);
  if (damage.rolled !== 0) {
    rollOver(soup, damage.rolled, turret === undefined ? undefined : new Set(turret.members));
  }
  const pieces = scatter(soup, damage, wreck.vehicle, placed, open);
  const thrown = turret === undefined ? pieces : [turret, ...pieces];
  const parts = looseParts(soup, thrown, wreck.vehicle);
  const away = hit.length() < 0.1 ? new Vec2(0, 1) : hit.scale(-1 / hit.length());
  const firstChunk = WRECK_BONE.firstPart + parts.length;
  const cut = cutChunks(
    soup,
    bonesOf(soup, parts, thrown, turretStart && turretGroups(guns)),
    {
      width: def.hull.width,
      length: def.hull.length,
      hullBone: WRECK_BONE.hull,
      turretBone: WRECK_BONE.turret,
      partOf,
    },
    firstChunk,
  );
  return {
    mesh: build(scene, name, cut.soup, cut.bones),
    damage,
    parts,
    chunks: cut.chunks,
    bones: firstChunk + cut.chunks.length,
    away: [away.x, away.z],
    ...(turretStart === undefined ? {} : { turret: turretStart }),
  };
}

/**
 * Each thrown part's body (W3b): its box as it lies, and the throw that brings
 * it there: a turret from its ring, a torn-off piece from somewhere on the deck.
 */
function looseParts(soup: Soup, thrown: readonly Thrown[], id: number): LoosePart[] {
  const deck = topOf(soup, (group) => group === WRECK_GROUP.hull);
  return thrown.map((part, index): LoosePart => {
    const frame = partFrame(soup.positions, part.members, part.rotation);
    const start = part.from ?? deckStart(frame.half, deck, id, index);
    const { velocity, spin } = launch(start, frame.baked, part.rise, WRECK_MOTION.gravity);
    return {
      bone: WRECK_BONE.firstPart + index,
      unplace: frame.unplace,
      half: frame.half,
      start,
      velocity,
      spin,
    };
  });
}

/** Somewhere on the deck, clear of it, at a turn of its own: where a torn-off piece flies from. */
function deckStart(
  half: Vector3,
  deck: { top: number; x: number; z: number },
  id: number,
  index: number,
): Matrix {
  const clear = Math.max(half.x, half.y, half.z) + WRECK_MOTION.clearance;
  const seed = 60 + index * 4;
  const turn = Quaternion.RotationYawPitchRoll(
    Math.PI * wreckJitter(id, seed),
    Math.PI * wreckJitter(id, seed + 1),
    Math.PI * wreckJitter(id, seed + 2),
  );
  const x = deck.x * 0.6 * wreckJitter(id, seed + 3);
  const z = deck.z * 0.6 * wreckJitter(id, seed + 5);
  return Matrix.Compose(Vector3.One(), turn, new Vector3(x, deck.top + clear, z));
}

/** How high the hull's highest point is, and how far it reaches either way (x, z). */
function topOf(
  soup: Soup,
  keep: (group: number) => boolean,
): { top: number; x: number; z: number } {
  let top = 0;
  let x = 0;
  let z = 0;
  soup.groups.forEach((group, v) => {
    if (keep(group)) {
      top = Math.max(top, at(soup.positions, v * 3 + 1));
      x = Math.max(x, Math.abs(at(soup.positions, v * 3)));
      z = Math.max(z, Math.abs(at(soup.positions, v * 3 + 2)));
    }
  });
  return { top, x, z };
}

/** What a vertex still on the wreck is part of, for cutting it into chunks (W7): `x` sides a road wheel. */
function partOf(group: number, x: number): string {
  if (group >= WRECK_GROUP.gun && group < WRECK_GROUP.wheel) {
    return `gun${group}`;
  }
  if (group >= WRECK_GROUP.wheel && group < WRECK_GROUP.debris) {
    return `wheel${group}`;
  }
  if (group === WRECK_GROUP.trackLeft || (group === WRECK_GROUP.gear && x < 0)) {
    return 'trackLeft';
  }
  if (group === WRECK_GROUP.trackRight || group === WRECK_GROUP.gear) {
    return 'trackRight';
  }
  return group === WRECK_GROUP.turret ? 'turret' : 'hull';
}

/** Each vertex's bone: links on the floor, a thrown part's own, the turret's while it stays on, else the hull's. */
function bonesOf(
  soup: Soup,
  parts: readonly LoosePart[],
  thrown: readonly Thrown[],
  turret: ReadonlySet<number> | undefined,
): number[] {
  const bones = soup.groups.map((group): number => {
    if (group === WRECK_GROUP.links) {
      return WRECK_BONE.floor;
    }
    return turret?.has(group) === true ? WRECK_BONE.turret : WRECK_BONE.hull;
  });
  thrown.forEach((part, index) => {
    const bone = parts[index]?.bone ?? WRECK_BONE.hull;
    for (const v of part.members) {
      bones[v] = bone;
    }
  });
  return bones;
}

function frameOf(wreck: WreckOf, model: PrimitiveTankModel): WreckFrame {
  const { hull, turret } = wreck.def;
  const wheels = model.wheelNodes.length;
  return {
    length: hull.length,
    width: hull.width,
    bottom: HULL.bodyBottom,
    top: HULL.bodyBottom + HULL.bodyHeight + HULL.deckThickness,
    pivot: [0, turret.pivotForward],
    wheeled: wheels > 0,
    wheelCount: wheels,
  };
}

/** A world offset turned into the wreck's frame (right, forward). */
function toLocal(offset: Vec2, heading: number): Vec2 {
  return offset.rotate(-heading);
}

/** Where its turret lands, in the wreck's frame (right, forward), if anywhere is free. */
function landingOf(
  wreck: WreckOf,
  placed: { readonly position: Vec2; readonly heading: number },
  open: OpenGround | undefined,
): Vec2 | undefined {
  if (open === undefined) {
    return undefined;
  }
  const { hull } = wreck.def;
  const center = placed.position;
  let away = center.sub(wreck.death.point);
  if (away.length() < 0.1) {
    away = Vec2.fromHeading(Math.PI * wreckJitter(wreck.vehicle, 23));
  }
  const radius = hull.width * 0.36;
  const reach = Math.hypot(hull.length, hull.width) / 2;
  const spot = turretLanding(center, away, radius, reach, open);
  return spot === undefined ? undefined : toLocal(spot.sub(center), placed.heading);
}

/** Dead where it stopped: settled, leaning, its turret askew, guns down, wheels splayed or gone. */
function pose(
  model: PrimitiveTankModel,
  wreck: WreckOf,
  heading: number,
  damage: WreckDamage,
): void {
  const { hull, turret } = model;
  hull.position.y -= damage.settle;
  hull.rotation.z = damage.roll;
  hull.rotation.x = damage.pitch;
  const fate = damage.turret;
  turret.rotation.y = toBabylonRotationY(wrapAngle(wreck.turret - heading + fate.slew));
  turret.rotation.x = fate.pitch;
  turret.rotation.z = fate.roll;
  turret.position.x += fate.slide[0];
  turret.position.y += fate.lift;
  turret.position.z += fate.slide[1];
  for (const hardpoint of Object.keys(model.guns)) {
    model.poseGun(hardpoint, 0, -damage.gunDroop);
  }
  model.wheelNodes.forEach((wheel, index) => {
    const fateOf = damage.wheels[index];
    if (fateOf === undefined) {
      return;
    }
    const mount = wheel.parent;
    const side = mount instanceof TransformNode && mount.position.x < 0 ? -1 : 1;
    wheel.rotation.z = side * fateOf.camber;
    wheel.setEnabled(!fateOf.gone);
  });
  for (const node of [model.root, ...model.root.getDescendants(false)]) {
    if (node instanceof TransformNode) {
      node.computeWorldMatrix(true);
    }
  }
}

function gunLines(model: PrimitiveTankModel, wreck: WreckOf): GunLine[] {
  const { def } = wreck;
  return Object.entries(model.guns).map(([id, node], index) => {
    const weapon = def.loadout[id];
    const hardpoint = def.hardpoints.find((point) => point.id === id);
    const tip = node.getAbsolutePosition();
    const axis = Vector3.TransformNormal(Vector3.Forward(), node.getWorldMatrix()).normalize();
    return {
      group: WRECK_GROUP.gun + index,
      onTurret: hardpoint?.on === 'turret',
      tip: [tip.x, tip.y, tip.z],
      axis: [axis.x, axis.y, axis.z],
      length: weapon?.barrel.length ?? 1,
      side: wreckJitter(wreck.vehicle, 24 + index) < 0 ? -1 : 1,
    };
  });
}

/** Every enabled part's triangles in the model's frame, colored with its own paint, tagged by part. */
function gather(model: PrimitiveTankModel, guns: readonly GunLine[]): Soup {
  const soup: Soup = { positions: [], normals: [], colors: [], groups: [], indices: [] };
  const gunNodes = Object.values(model.guns);
  const wheels = model.wheelNodes;
  const groupOf = (mesh: Mesh): number | undefined => {
    for (let node = mesh.parent; node !== null; node = node.parent) {
      const gun = gunNodes.indexOf(node as TransformNode);
      if (gun >= 0) {
        return guns[gun]?.group ?? WRECK_GROUP.hull;
      }
      const wheel = wheels.indexOf(node as TransformNode);
      if (wheel >= 0) {
        return WRECK_GROUP.wheel + wheel;
      }
      if (node === model.turret) {
        return WRECK_GROUP.turret;
      }
      if (node === model.hull) {
        return WRECK_GROUP.hull;
      }
    }
    return undefined; // on the root: a track, by side
  };
  const point = new Vector3();
  const facing = new Vector3();
  for (const mesh of model.root.getChildMeshes(false)) {
    if (!(mesh instanceof Mesh) || !mesh.isEnabled() || mesh.getTotalVertices() === 0) {
      continue;
    }
    const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
    const normals = mesh.getVerticesData(VertexBuffer.NormalKind);
    const indices = mesh.getIndices();
    if (positions === null || indices === null) {
      continue;
    }
    const world = mesh.getWorldMatrix();
    const color = ownColor(mesh);
    const group = groupOf(mesh);
    const base = soup.groups.length;
    for (let i = 0; i < positions.length / 3; i++) {
      Vector3.TransformCoordinatesFromFloatsToRef(
        at(positions, i * 3),
        at(positions, i * 3 + 1),
        at(positions, i * 3 + 2),
        world,
        point,
      );
      soup.positions.push(point.x, point.y, point.z);
      if (normals === null) {
        soup.normals.push(0, 1, 0);
      } else {
        Vector3.TransformNormalFromFloatsToRef(
          at(normals, i * 3),
          at(normals, i * 3 + 1),
          at(normals, i * 3 + 2),
          world,
          facing,
        );
        facing.normalize();
        soup.normals.push(facing.x, facing.y, facing.z);
      }
      soup.colors.push(...color, 1);
      soup.groups.push(group ?? (point.x < 0 ? WRECK_GROUP.trackLeft : WRECK_GROUP.trackRight));
    }
    for (const index of indices) {
      soup.indices.push(base + index);
    }
  }
  return soup;
}

/** A part's own color; the treads' scrolling pattern (a barrel's heat texture is not one) is plain dark track. */
function ownColor(mesh: Mesh): Vec3 {
  const material = mesh.material;
  if (!(material instanceof StandardMaterial)) {
    return [0.5, 0.5, 0.5];
  }
  if (material.diffuseTexture instanceof DynamicTexture) {
    const dark = WRECK_LOOK.treads;
    return [dark, dark, dark];
  }
  const { r, g, b } = material.diffuseColor;
  return [r, g, b];
}

function isTrack(group: number): boolean {
  return group === WRECK_GROUP.trackLeft || group === WRECK_GROUP.trackRight;
}

/**
 * Dents and buckles in the plates (hull, turret, tracks), bent guns, the
 * scorched ring where a turret was torn out, and every color burnt.
 */
function mangle(
  soup: Soup,
  damage: WreckDamage,
  guns: readonly GunLine[],
  id: number,
  pivot: Vec3,
  frame: WreckFrame,
): void {
  const { positions, colors, groups } = soup;
  const ringRadius = frame.width * 0.3;
  const torn = damage.turret.off;
  const look = {
    char: WRECK_LOOK.char.color,
    heat: WRECK_LOOK.heat,
    paint: damage.paint,
    scale: damage.scale,
    seed: id % 97,
  };
  for (let v = 0; v < groups.length; v++) {
    const group = at(groups, v);
    const p: Vec3 = [at(positions, v * 3), at(positions, v * 3 + 1), at(positions, v * 3 + 2)];
    const move: Vec3 = [0, 0, 0];
    const plate = group === WRECK_GROUP.hull || group === WRECK_GROUP.turret || isTrack(group);
    let ring = 0;
    if (plate) {
      const give = isTrack(group) ? 0.5 : 1;
      for (const dent of damage.dents) {
        const depth = dentOffset(p, dent) * give;
        move[0] += dent.inward[0] * depth;
        move[1] += dent.inward[1] * depth;
        move[2] += dent.inward[2] * depth;
      }
      const [bx, by, bz] = bumps(p, CRUMPLE_FREQUENCY, id);
      const buckle = damage.crumple * give;
      move[0] += bx * buckle;
      move[1] += by * buckle;
      move[2] += bz * buckle;
    }
    if (torn && group === WRECK_GROUP.hull && p[1] > pivot[1] - 0.1) {
      const reach = Math.hypot(p[0] - pivot[0], p[2] - pivot[2]) / ringRadius;
      ring = reach < 1 ? 1 - reach * reach : 0;
      move[1] += WRECK_LOOK.ring.bulge * ring;
    }
    const gun =
      group >= WRECK_GROUP.gun && group < WRECK_GROUP.wheel
        ? guns[group - WRECK_GROUP.gun]
        : undefined;
    if (gun !== undefined) {
      bend(p, gun, damage.bend, move);
    }
    const own: Vec3 = [at(colors, v * 4), at(colors, v * 4 + 1), at(colors, v * 4 + 2)];
    const burnt = burntColor(own, p, look);
    const scorched = WRECK_LOOK.ring.color;
    for (let k = 0; k < 3; k++) {
      colors[v * 4 + k] = at(burnt, k) + (at(scorched, k) - at(burnt, k)) * Math.min(1, ring * 1.6);
      positions[v * 3 + k] = at(p, k) + at(move, k);
    }
  }
}

/** A gun's barrel bent down and to its side, more toward the tip. */
function bend(p: Vec3, gun: GunLine, amount: number, move: Vec3): void {
  const [ax, ay, az] = gun.axis;
  const back = (gun.tip[0] - p[0]) * ax + (gun.tip[1] - p[1]) * ay + (gun.tip[2] - p[2]) * az;
  const [side, down] = bendOffset(1 - back / gun.length, amount, gun.side);
  // Its side: square to the barrel, level.
  const level = Math.hypot(ax, az) || 1;
  move[0] += (az / level) * side;
  move[1] += down;
  move[2] += (-ax / level) * side;
}

/** `open` in the wreck's own frame (right, forward), for a link the size of a point. */
function local(
  placed: { readonly position: Vec2; readonly heading: number },
  open: OpenGround | undefined,
): (x: number, z: number) => boolean {
  return (x, z) =>
    open === undefined || open(placed.position.add(new Vec2(x, z).rotate(placed.heading)), 0.12);
}

/** A track slipped: turned out a little about its outer bottom edge, and down. */
function sagTracks(soup: Soup, damage: WreckDamage, id: number): void {
  damage.tracks.forEach((fate, index) => {
    if (fate !== 'sagged') {
      return;
    }
    const side = index === 0 ? -1 : 1;
    const group = index === 0 ? WRECK_GROUP.trackLeft : WRECK_GROUP.trackRight;
    const members = membersOf(soup, (g) => g === group);
    const outer = Math.max(...members.map((v) => side * at(soup.positions, v * 3)));
    const tilt = 0.12 + 0.05 * wreckJitter(id, 25 + index);
    const matrix = Matrix.Translation(-side * outer, 0, 0)
      .multiply(Matrix.RotationZ(-side * tilt))
      .multiply(Matrix.Translation(side * outer, -0.035, 0));
    transform(soup, members, matrix);
  });
}

/**
 * A track thrown (Brendan: the treads coming off): gone from where it ran,
 * leaving its road wheels, sprocket and idler bare, lying on the floor link
 * after link (`trackLinks`): beside its wheels if it died in place, laid out
 * behind it as far as it rolled on (`roll`, u) if it died on the move.
 */
function throwTracks(
  soup: Soup,
  damage: WreckDamage,
  id: number,
  open: (x: number, z: number) => boolean,
  roll: number,
): Soup {
  const runs = damage.tracks.map((fate, index) => {
    const group = index === 0 ? WRECK_GROUP.trackLeft : WRECK_GROUP.trackRight;
    return fate === 'thrown' ? runOf(soup, group) : undefined;
  });
  if (runs.every((run) => run === undefined)) {
    return soup;
  }
  const out = without(soup, (group) =>
    runs.some(
      (run, index) =>
        run !== undefined &&
        group === (index === 0 ? WRECK_GROUP.trackLeft : WRECK_GROUP.trackRight),
    ),
  );
  const look = {
    char: WRECK_LOOK.char.color,
    heat: WRECK_LOOK.heat,
    paint: 0,
    scale: damage.scale * 0.5,
    seed: id % 97,
  };
  const steel = (point: readonly [number, number, number]): Vec3 =>
    burntColor([0.3, 0.29, 0.27], point, look);
  const dark = WRECK_LOOK.treads;
  const tread = (): Vec3 => [dark, dark * 0.95, dark * 0.9];
  runs.forEach((run, index) => {
    if (run === undefined) {
      return;
    }
    const side = index === 0 ? -1 : 1;
    const wheels = roadWheels(run);
    for (const z of wheels.z) {
      const shape = wheelShape(wheels.diameter, run.width * 0.7);
      append(
        out,
        shape,
        Matrix.Translation(run.x, wheels.diameter / 2, z),
        steel,
        WRECK_GROUP.gear,
      );
    }
    for (const end of [-1, 1]) {
      const shape = wheelShape(run.height * 0.85, run.width * 0.8);
      const z = end * (run.length / 2 - run.height / 2);
      append(out, shape, Matrix.Translation(run.x, run.height / 2, z), steel, WRECK_GROUP.gear);
    }
    for (const link of trackLinks(run, side, id, open, roll)) {
      const place = Matrix.RotationX(link.tilt)
        .multiply(Matrix.RotationY(link.heading))
        .multiply(Matrix.Translation(link.x, 0, link.z));
      for (const [shape, offset] of linkShapes(run.width, THROWN_TRACK.pitch)) {
        append(out, shape, offset.multiply(place), tread, WRECK_GROUP.links);
      }
    }
  });
  return out;
}

/** Where a track ran: its centerline, length and width, and its height, from its vertices. */
function runOf(soup: Soup, group: number): TrackRun & { readonly height: number } {
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;
  let top = 0;
  soup.groups.forEach((g, v) => {
    if (g !== group) {
      return;
    }
    const x = at(soup.positions, v * 3);
    const z = at(soup.positions, v * 3 + 2);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
    top = Math.max(top, at(soup.positions, v * 3 + 1));
  });
  return { x: (minX + maxX) / 2, length: maxZ - minZ, width: maxX - minX, height: top };
}

/**
 * The turret and its guns off the hull: turned over (upside down, or on its
 * side), turned about, and put down at `landing` on the floor. Returns the
 * vertices it moved (so a Humvee rolling over leaves them where they lie),
 * and where it was before, for its throw (W3b).
 */
function throwTurret(
  soup: Soup,
  guns: readonly GunLine[],
  pivot: Vector3,
  landing: Vec2,
  id: number,
): Thrown {
  const carried = turretGroups(guns);
  const members = membersOf(soup, (group) => carried.has(group));
  const over = wreckJitter(id, 31) < -0.2 ? Math.PI : (wreckJitter(id, 32) < 0 ? -1 : 1) * 1.8;
  const matrix = Matrix.Translation(-pivot.x, -pivot.y, -pivot.z)
    .multiply(Matrix.RotationZ(over + 0.2 * wreckJitter(id, 33)))
    .multiply(Matrix.RotationX(0.15 * wreckJitter(id, 34)))
    .multiply(Matrix.RotationY(Math.PI * wreckJitter(id, 35)))
    .multiply(Matrix.Translation(landing.x, 0, landing.z));
  transform(soup, members, matrix);
  const lift = rest(soup, members);
  const thrown = matrix.multiply(Matrix.Translation(0, lift, 0));
  const rotation = Quaternion.FromRotationMatrix(thrown.getRotationMatrix());
  const frame = partFrame(soup.positions, members, rotation);
  // On its ring: the body as baked, carried back by the throw undone.
  const from = frame.baked.multiply(thrown.clone().invert());
  return { members, rotation, from, rise: WRECK_MOTION.turretRise };
}

/** The turret and the guns it carries, by group. */
function turretGroups(guns: readonly GunLine[]): Set<number> {
  return new Set([
    WRECK_GROUP.turret,
    ...guns.filter((gun) => gun.onTurret).map((gun) => gun.group),
  ]);
}

/**
 * Where the live turret was, as a move from the posed one (both on the
 * posed hull): its fate's slew, tilt, slide and lift undone. The model is
 * left as posed.
 */
function liveTurret(
  model: PrimitiveTankModel,
  wreck: WreckOf,
  heading: number,
  fate: WreckDamage['turret'],
): Matrix {
  const { turret } = model;
  const baked = turret.computeWorldMatrix(true).clone();
  const rotation = turret.rotation.clone();
  const position = turret.position.clone();
  turret.rotation.set(0, toBabylonRotationY(wrapAngle(wreck.turret - heading)), 0);
  turret.position.subtractInPlace(new Vector3(fate.slide[0], fate.lift, fate.slide[1]));
  const live = turret.computeWorldMatrix(true).clone();
  turret.rotation.copyFrom(rotation);
  turret.position.copyFrom(position);
  for (const node of [turret, ...turret.getDescendants(false)]) {
    if (node instanceof TransformNode) {
      node.computeWorldMatrix(true);
    }
  }
  return baked.invert().multiply(live);
}

/** Torn-off plates, chunks and wheels on the floor about it, burnt like the rest; none inside a wall or prop. */
function scatter(
  soup: Soup,
  damage: WreckDamage,
  id: number,
  placed: { readonly position: Vec2; readonly heading: number },
  open: OpenGround | undefined,
): Thrown[] {
  const thrown: Thrown[] = [];
  damage.debris.forEach((piece, index) => {
    const [x, z] = piece.at;
    const world = placed.position.add(new Vec2(x, z).rotate(placed.heading));
    const [width, , depth] = piece.size;
    if (open !== undefined && !open(world, Math.max(width, depth) / 2)) {
      return;
    }
    const look = {
      char: WRECK_LOOK.char.color,
      heat: WRECK_LOOK.heat,
      paint: 0,
      scale: damage.scale * 0.35,
      seed: (id + index) % 97,
    };
    const own: Vec3 = piece.kind === 'wheel' ? [0.2, 0.2, 0.19] : [0.32, 0.31, 0.28];
    const color = (point: readonly [number, number, number]): Vec3 =>
      burntColor(own, [point[0], 0.6, point[2]], look);
    const place = Matrix.RotationX(piece.tilt)
      .multiply(Matrix.RotationY(piece.yaw))
      .multiply(Matrix.Translation(x, 0, z));
    const members = shapesOf(piece).flatMap(([shape, offset]) =>
      append(soup, shape, offset.multiply(place), color, WRECK_GROUP.debris),
    );
    rest(soup, members);
    const rotation = Quaternion.FromRotationMatrix(place.getRotationMatrix());
    const rise = WRECK_MOTION.debrisRise * (1 + 0.5 * wreckJitter(id, 80 + index));
    thrown.push({ members, rotation, rise });
  });
  return thrown;
}

function shapesOf(piece: Debris): readonly [VertexData, Matrix][] {
  switch (piece.kind) {
    case 'plate':
      return foldedPlate(piece.size, piece.fold);
    case 'chunk':
      return [[chunkShape(piece.shape, piece.size), Matrix.Identity()]];
    case 'wheel':
      // Lying flat, or tipped up against something.
      return [[wheelShape(0.3, 0.12), Matrix.RotationZ(Math.PI / 2 + piece.tilt)]];
  }
}

/** A Humvee blown apart, over on its side or roof about its length, resting on the floor. */
function rollOver(soup: Soup, angle: number, leave: ReadonlySet<number> | undefined): void {
  const members = membersOf(soup, () => true).filter((v) => leave?.has(v) !== true);
  transform(soup, members, Matrix.RotationZ(angle));
  rest(soup, members);
}

function membersOf(soup: Soup, keep: (group: number) => boolean): number[] {
  const out: number[] = [];
  soup.groups.forEach((group, v) => {
    if (keep(group)) {
      out.push(v);
    }
  });
  return out;
}

/** Moves `members` by `matrix`, their normals turned with them. */
function transform(soup: Soup, members: readonly number[], matrix: Matrix): void {
  const moved = new Vector3();
  const facing = new Vector3();
  for (const v of members) {
    const { positions: p, normals: n } = soup;
    Vector3.TransformCoordinatesFromFloatsToRef(
      at(p, v * 3),
      at(p, v * 3 + 1),
      at(p, v * 3 + 2),
      matrix,
      moved,
    );
    Vector3.TransformNormalFromFloatsToRef(
      at(n, v * 3),
      at(n, v * 3 + 1),
      at(n, v * 3 + 2),
      matrix,
      facing,
    );
    p[v * 3] = moved.x;
    p[v * 3 + 1] = moved.y;
    p[v * 3 + 2] = moved.z;
    n[v * 3] = facing.x;
    n[v * 3 + 1] = facing.y;
    n[v * 3 + 2] = facing.z;
  }
}

/** Lowers or lifts `members` so their lowest point is on the floor; returns how far up it moved them. */
function rest(soup: Soup, members: readonly number[]): number {
  let lowest = Number.POSITIVE_INFINITY;
  for (const v of members) {
    lowest = Math.min(lowest, at(soup.positions, v * 3 + 1));
  }
  if (!Number.isFinite(lowest)) {
    return 0;
  }
  for (const v of members) {
    soup.positions[v * 3 + 1] = at(soup.positions, v * 3 + 1) - lowest;
  }
  return -lowest;
}

/**
 * The mesh, its normals worked out again from its bent faces (each turned to
 * face the way the part's own did, should a face's winding say otherwise).
 */
function build(scene: Scene, name: string, soup: Soup, bones: readonly number[]): Mesh {
  const normals: number[] = [];
  VertexData.ComputeNormals(soup.positions, soup.indices, normals);
  for (let v = 0; v < soup.groups.length; v++) {
    let dot = 0;
    for (let k = 0; k < 3; k++) {
      dot += at(normals, v * 3 + k) * at(soup.normals, v * 3 + k);
    }
    if (dot < 0) {
      for (let k = 0; k < 3; k++) {
        normals[v * 3 + k] = -at(normals, v * 3 + k);
      }
    }
  }
  const data = new VertexData();
  data.positions = soup.positions;
  data.indices = soup.indices;
  data.normals = normals;
  data.colors = soup.colors;
  data.matricesIndices = bones.flatMap((bone) => [bone, 0, 0, 0]);
  data.matricesWeights = bones.flatMap(() => [1, 0, 0, 0]);
  const mesh = new Mesh(name, scene);
  data.applyToMesh(mesh, false);
  return mesh;
}
