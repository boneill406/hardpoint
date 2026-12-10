import {
  Color3,
  Constants,
  Matrix,
  MeshBuilder,
  Quaternion,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import type { EntityId } from '../../sim/core/Entity';
import type { Vec2 } from '../../sim/core/Vec2';
import { toBabylonPosition, toBabylonRotationY } from '../coords';
import { RENDER_GROUP } from '../renderGroups';
import type { LightTrailDef } from './effects';
import { slugTrailLook } from './slugTrailMath';

/**
 * One slug as drawn this frame: where it is, where it left the muzzle, its
 * gun's `visualScale`, and where the sim has it (read again once it's gone:
 * the point it stopped at).
 */
export interface TrailedSlug {
  readonly id: EntityId;
  readonly position: Vec2;
  readonly origin: Vec2;
  readonly scale: number;
  readonly simPosition: () => Vec2;
}

interface Followed {
  last: Vec2;
  readonly scale: number;
  readonly simPosition: () => Vec2;
}

interface Piece {
  from: Vec2;
  to: Vec2;
  scale: number;
  age: number;
}

/**
 * Gauss slug trails (walker spike): each frame, a flat straight piece of light is
 * laid from where each slug was drawn last frame to where it is now, starting
 * at the muzzle, so the trail has no gaps at any speed or frame rate. Pieces
 * stay put and fade, thin and cool (`slugTrailLook`); a slug that is gone just
 * stops adding them. The railgun's beam uses a second one (`line`), with its
 * own look (`LightTrailDef`). One flat mesh drawn as GPU thin instances (one
 * draw call), reused oldest-first. Render-only.
 */
export class SlugTrails {
  private readonly mesh: Mesh;
  private readonly matrices: Float32Array;
  private readonly colours: Float32Array;
  private readonly pieces: (Piece | undefined)[];
  private next = 0;
  private readonly followed = new Map<EntityId, Followed>();

  constructor(
    scene: Scene,
    name: string,
    private readonly height: number,
    private readonly def: LightTrailDef,
  ) {
    const { capacity } = def;
    // A flat 1 × 1 ribbon facing up: one face, no ends, so pieces join without
    // bright seams (boxes stacked their end and side faces into stripes).
    this.mesh = MeshBuilder.CreateGround(name, { width: 1, height: 1 }, scene);
    const material = new StandardMaterial(`${name}-mat`, scene);
    // Unlit: the instance colour is the colour. It has to come through emissive: with no
    // lights, Babylon multiplies diffuse by zero (the first version drew black, so nothing showed).
    // Additive, so it glows over anything.
    material.disableLighting = true;
    material.diffuseColor = Color3.Black();
    material.emissiveColor = Color3.White();
    material.alphaMode = Constants.ALPHA_ADD;
    material.alpha = 0.999;
    material.disableDepthWrite = true;
    this.mesh.material = material;
    this.mesh.isPickable = false;
    this.mesh.hasVertexAlpha = true;
    this.mesh.renderingGroupId = RENDER_GROUP.effects;
    // Pieces are spread across the arena: the mesh's own bounds mean nothing.
    this.mesh.alwaysSelectAsActiveMesh = true;
    this.matrices = new Float32Array(capacity * 16);
    this.colours = new Float32Array(capacity * 4);
    this.pieces = Array.from({ length: capacity }, () => undefined);
    this.hideAll();
    this.mesh.thinInstanceSetBuffer('matrix', this.matrices, 16, false);
    this.mesh.thinInstanceSetBuffer('color', this.colours, 4, false);
  }

  /** Once per frame with the slugs as drawn: lay this frame's pieces, then age and redraw every piece. */
  update(slugs: readonly TrailedSlug[], frameSeconds: number): void {
    const live = new Set<EntityId>();
    for (const slug of slugs) {
      live.add(slug.id);
      const followed = this.followed.get(slug.id);
      this.layStretch(followed?.last ?? slug.origin, slug.position, slug.scale, frameSeconds);
      if (followed === undefined) {
        this.followed.set(slug.id, { last: slug.position, ...slug });
      } else {
        followed.last = slug.position;
      }
    }
    for (const [id, followed] of this.followed) {
      if (!live.has(id)) {
        // Gone: the drawn slug lags the sim, so finish the trail where it really stopped.
        this.layStretch(followed.last, followed.simPosition(), followed.scale, frameSeconds);
        this.followed.delete(id);
      }
    }
    this.redraw(frameSeconds);
  }

  /** A whole line at once (the railgun's beam, `BeamFired`): one piece from `from` to `to`, all the same age. */
  line(from: Vec2, to: Vec2, scale: number): void {
    if (from.distanceTo(to) > 0.001) {
      this.lay(from, to, scale, 0);
    }
  }

  clear(): void {
    this.pieces.fill(undefined);
    this.followed.clear();
    this.hideAll();
    this.mesh.thinInstanceBufferUpdated('matrix');
    this.mesh.thinInstanceBufferUpdated('color');
  }

  dispose(): void {
    this.mesh.dispose(false, true);
  }

  /**
   * The stretch a slug covered during the last frame, as short pieces (about
   * `pieceLength` u) aged by when the slug passed each one: the start a whole
   * frame ago, the end just now. So the trail fades and narrows smoothly along
   * its length; one piece per frame faded in steps, a frame's travel (~2.7 u)
   * at a time (Brendan).
   */
  private layStretch(from: Vec2, to: Vec2, scale: number, frameSeconds: number): void {
    const length = from.distanceTo(to);
    if (length <= 0.001) {
      return;
    }
    const count = Math.max(1, Math.ceil(length / this.def.pieceLength));
    for (let i = 0; i < count; i++) {
      const start = from.lerp(to, i / count);
      const end = from.lerp(to, (i + 1) / count);
      const passedAt = (i + 0.5) / count; // 0 a frame ago … 1 now
      // `redraw` adds this frame's time straight after, leaving (1 − passedAt) × frame.
      this.lay(start, end, scale, -passedAt * frameSeconds);
    }
  }

  private lay(from: Vec2, to: Vec2, scale: number, age: number): void {
    this.pieces[this.next] = { from, to, scale, age };
    this.next = (this.next + 1) % this.def.capacity;
  }

  /** Ages each piece and rewrites its matrix (it narrows) and colour (it dims and cools). */
  private redraw(frameSeconds: number): void {
    const hidden = Matrix.Translation(0, -100, 0);
    for (let i = 0; i < this.pieces.length; i++) {
      const piece = this.pieces[i];
      if (piece === undefined) {
        continue;
      }
      piece.age += frameSeconds;
      const look = slugTrailLook(piece.age, this.def);
      if (look.opacity <= 0) {
        this.pieces[i] = undefined;
        hidden.copyToArray(this.matrices, i * 16);
        this.colours.set([0, 0, 0, 0], i * 4);
        continue;
      }
      this.pieceMatrix(piece, look.width).copyToArray(this.matrices, i * 16);
      const [r, g, b] = look.colour;
      // Additive (colour × alpha added): dim by the colour only, so the fade is linear, not squared.
      this.colours.set([r * look.opacity, g * look.opacity, b * look.opacity, 1], i * 4);
    }
    this.mesh.thinInstanceBufferUpdated('matrix');
    this.mesh.thinInstanceBufferUpdated('color');
  }

  /** A flat ribbon from `from` to `to`, `width` × the trail's width across, centred between them. */
  private pieceMatrix(piece: Piece, width: number): Matrix {
    const along = piece.to.sub(piece.from);
    const middle = piece.from.lerp(piece.to, 0.5);
    const across = this.def.width * piece.scale * width;
    const scaling = new Vector3(across, 1, along.length());
    const rotation = Quaternion.RotationYawPitchRoll(toBabylonRotationY(along.heading()), 0, 0);
    return Matrix.Compose(scaling, rotation, toBabylonPosition(middle, this.height));
  }

  private hideAll(): void {
    const hidden = Matrix.Translation(0, -100, 0);
    for (let i = 0; i < this.def.capacity; i++) {
      hidden.copyToArray(this.matrices, i * 16);
    }
    this.colours.fill(0);
  }
}
