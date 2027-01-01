import { Color3, Constants, MeshBuilder, StandardMaterial, TransformNode } from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import type { Vec2 } from '../../sim/core/Vec2';
import { toBabylonPosition } from '../coords';
import { RENDER_GROUP } from '../renderGroups';

/** Where a lobbed shot would land. */
export interface LandingSpot {
  readonly point: Vec2;
  /** How far its blast reaches (u). */
  readonly radius: number;
  /** An enemy will be in the blast. */
  readonly hits: boolean;
  /** With a post standing on it: from low down, a circle on the floor is a sliver. */
  readonly tall: boolean;
  /** Just the outline: a second weapon that isn't being fired. */
  readonly faint: boolean;
}

const WAITING = new Color3(0.95, 0.9, 0.72);
const HITS = new Color3(1, 0.36, 0.16);
const ALPHA = { rim: 0.9, fill: 0.2, fillHits: 0.34, post: 0.55 };
/** Taller than every wall and pillar (2.5 u). */
const POST = { height: 4.5, width: 0.1 };

/**
 * Marks where a lob lands (Brendan, 2026-12-31: hard to see): a filled circle
 * the size of its blast and a tall post, through cover, turning from cream to
 * orange-red when an enemy will be caught in it.
 */
export class LandingMark {
  private readonly root: TransformNode;
  private readonly rim: Mesh;
  private readonly fill: Mesh;
  private readonly post: Mesh;

  constructor(scene: Scene) {
    this.root = new TransformNode('landing-mark', scene);
    // 1 u in radius, scaled to the blast.
    this.rim = MeshBuilder.CreateTorus(
      'landing-rim',
      { diameter: 2, thickness: 0.07, tessellation: 48 },
      scene,
    );
    this.fill = MeshBuilder.CreateDisc('landing-fill', { radius: 1, tessellation: 48 }, scene);
    this.fill.rotation.x = Math.PI / 2;
    this.post = MeshBuilder.CreateCylinder(
      'landing-post',
      { height: POST.height, diameterBottom: POST.width, diameterTop: POST.width * 2 },
      scene,
    );
    this.post.position.y = POST.height / 2;
    for (const mesh of [this.rim, this.fill, this.post]) {
      const material = new StandardMaterial(`${mesh.name}-mat`, scene);
      material.disableLighting = true;
      material.backFaceCulling = false;
      // Over everything: a lob often lands behind the cover you're looking at.
      material.depthFunction = Constants.ALWAYS;
      mesh.material = material;
      mesh.renderingGroupId = RENDER_GROUP.effects;
      mesh.isPickable = false;
      mesh.parent = this.root;
    }
  }

  show(spot: LandingSpot | undefined): void {
    this.root.setEnabled(spot !== undefined);
    if (spot === undefined) {
      return;
    }
    this.root.position.copyFrom(toBabylonPosition(spot.point, 0.06));
    this.rim.scaling.set(spot.radius, 1, spot.radius);
    this.fill.scaling.set(spot.radius, spot.radius, 1);
    this.fill.setEnabled(!spot.faint);
    this.post.setEnabled(spot.tall && !spot.faint);
    const color = spot.hits ? HITS : WAITING;
    this.tint(this.rim, color, ALPHA.rim);
    this.tint(this.fill, color, spot.hits ? ALPHA.fillHits : ALPHA.fill);
    this.tint(this.post, color, ALPHA.post);
  }

  private tint(mesh: Mesh, color: Color3, alpha: number): void {
    if (mesh.material instanceof StandardMaterial) {
      mesh.material.emissiveColor = color;
      mesh.material.alpha = alpha;
    }
  }
}
