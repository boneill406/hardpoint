import { Matrix, MeshBuilder, Quaternion, Vector3 } from '@babylonjs/core';
import type { Mesh, Scene, ShadowGenerator } from '@babylonjs/core';
import { PLATE, STUD, type Brick, type Round } from './bricks';
import { plastic } from './plastic';

/** A seam between bricks (u), so each shows as its own piece. */
const SEAM = 0.006;
const STUD_RADIUS = 0.3 * STUD;
const STUD_HEIGHT = 0.55 * PLATE;

interface Pieces {
  boxes: Matrix[];
  studs: Matrix[];
  rounds: Matrix[];
  domes: Matrix[];
}

/**
 * Gathers bricks, their studs and round pieces from any number of models,
 * then draws them as one thin-instanced mesh per color and shape: a brick
 * world costs a few draw calls however many bricks it has.
 */
export class BrickBuilder {
  private readonly byColor = new Map<string, Pieces>();

  /**
   * A model's bricks placed by `place` (its frame to the world). A stud is
   * drawn on every top not covered by another brick of the model.
   */
  addModel(bricks: readonly Brick[], place: Matrix, rounds: readonly Round[] = []): void {
    const filled = new Set<string>();
    for (const brick of bricks) {
      for (let y = brick.y; y < brick.y + brick.h; y++) {
        for (let x = brick.x; x < brick.x + brick.w; x++) {
          for (let z = brick.z; z < brick.z + brick.d; z++) {
            filled.add(`${String(x)},${String(y)},${String(z)}`);
          }
        }
      }
    }
    for (const brick of bricks) {
      this.addBrick(
        brick,
        place,
        (x, z) => !filled.has(`${String(x)},${String(brick.y + brick.h)},${String(z)}`),
      );
    }
    for (const round of rounds) {
      this.addRound(round, place);
    }
  }

  /** One brick on its own (knocked loose), every stud showing. */
  addLoose(brick: Brick, place: Matrix): void {
    this.addBrick(brick, place, () => true);
  }

  addRound(round: Round, place: Matrix): void {
    const turn =
      round.axis === 'y'
        ? Quaternion.Identity()
        : Quaternion.RotationAxis(
            round.axis === 'x' ? Vector3.Forward() : Vector3.Right(),
            Math.PI / 2,
          );
    const scale =
      round.dome === true
        ? new Vector3(round.radius * 2, round.radius * 2, round.radius * 2)
        : new Vector3(round.radius * 2, round.length, round.radius * 2);
    const local = Matrix.Compose(scale, turn, new Vector3(...round.at));
    const pieces = this.piecesOf(round.color);
    (round.dome === true ? pieces.domes : pieces.rounds).push(local.multiply(place));
  }

  /** Draws everything gathered; each mesh casts and takes shadows. */
  build(scene: Scene, shadows: ShadowGenerator): Mesh[] {
    const meshes: Mesh[] = [];
    for (const [color, pieces] of this.byColor) {
      const look = plastic(scene, color);
      const shapes: [Matrix[], () => Mesh][] = [
        [pieces.boxes, () => MeshBuilder.CreateBox(`bricks-${color}`, { size: 1 }, scene)],
        [
          pieces.studs,
          () =>
            MeshBuilder.CreateCylinder(
              `studs-${color}`,
              { diameter: 1, height: 1, tessellation: 14 },
              scene,
            ),
        ],
        [
          pieces.rounds,
          () =>
            MeshBuilder.CreateCylinder(
              `rounds-${color}`,
              { diameter: 1, height: 1, tessellation: 20 },
              scene,
            ),
        ],
        [
          pieces.domes,
          () =>
            MeshBuilder.CreateSphere(
              `domes-${color}`,
              { diameter: 1, segments: 10, slice: 0.5 },
              scene,
            ),
        ],
      ];
      for (const [matrices, make] of shapes) {
        if (matrices.length === 0) {
          continue;
        }
        const mesh = make();
        mesh.material = look;
        const buffer = new Float32Array(matrices.length * 16);
        matrices.forEach((matrix, i) => {
          matrix.copyToArray(buffer, i * 16);
        });
        mesh.thinInstanceSetBuffer('matrix', buffer, 16);
        mesh.receiveShadows = true;
        shadows.addShadowCaster(mesh);
        meshes.push(mesh);
      }
    }
    return meshes;
  }

  private addBrick(brick: Brick, place: Matrix, studAt: (x: number, z: number) => boolean): void {
    const pieces = this.piecesOf(brick.color);
    const center = new Vector3(
      (brick.x + brick.w / 2) * STUD,
      (brick.y + brick.h / 2) * PLATE,
      (brick.z + brick.d / 2) * STUD,
    );
    const size = new Vector3(brick.w * STUD - SEAM, brick.h * PLATE - SEAM, brick.d * STUD - SEAM);
    pieces.boxes.push(Matrix.Compose(size, Quaternion.Identity(), center).multiply(place));
    const top = (brick.y + brick.h) * PLATE + STUD_HEIGHT / 2;
    for (let x = brick.x; x < brick.x + brick.w; x++) {
      for (let z = brick.z; z < brick.z + brick.d; z++) {
        if (studAt(x, z)) {
          const at = new Vector3((x + 0.5) * STUD, top, (z + 0.5) * STUD);
          const stud = Matrix.Compose(
            new Vector3(STUD_RADIUS * 2, STUD_HEIGHT, STUD_RADIUS * 2),
            Quaternion.Identity(),
            at,
          );
          pieces.studs.push(stud.multiply(place));
        }
      }
    }
  }

  private piecesOf(color: string): Pieces {
    let pieces = this.byColor.get(color);
    if (pieces === undefined) {
      pieces = { boxes: [], studs: [], rounds: [], domes: [] };
      this.byColor.set(color, pieces);
    }
    return pieces;
  }
}
