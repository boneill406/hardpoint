import { Color3, Mesh, StandardMaterial, VertexBuffer, VertexData } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import type { ConcreteKind, Prop } from '../../sim/arena/Prop';
import type { Transform } from '../../sim/core/Transform';
import type { Vec2 } from '../../sim/core/Vec2';
import { CONCRETE } from '../../sim/defs/concrete';
import { toBabylonPosition, toBabylonRotationY } from '../coords';
import { RENDER_GROUP } from '../renderGroups';
import { castShadow } from '../shadows';
import { chip, CONCRETE_LOOK, prism, profileOf, weatheredColor } from './concrete/concreteShape';
import type { EntityView } from './EntityView';
import { at, subdivide, type Soup } from './wreck/subdivide';

/**
 * A piece of concrete (concrete plan D4): a Jersey barrier or a wall block,
 * weathered gray, chipped where each hit strikes it (`chip`: pushed in, the
 * broken face lighter, its rim scuffed), until it breaks (`Renderer.breakConcrete`).
 * One mesh, its colors in the vertices; drawn with the arena.
 */
export class ConcreteView implements EntityView {
  private readonly mesh: Mesh;
  private readonly material: StandardMaterial;
  private readonly soup: Soup;
  /** Its length runs along the world's x (else z): the box's longer side. */
  private readonly alongX: boolean;
  private readonly length: number;
  private readonly thickness: number;
  private readonly height: number;
  private placed: Transform;
  private chips = 0;

  constructor(
    scene: Scene,
    name: string,
    prop: Prop,
    readonly kind: ConcreteKind,
  ) {
    this.placed = prop.transform;
    const { width, depth } = prop.size;
    this.alongX = width >= depth;
    this.length = Math.max(width, depth);
    this.thickness = Math.min(width, depth);
    this.height = CONCRETE.pieces[kind].height;
    this.soup = subdivide(
      prism(profileOf(kind, this.thickness, this.height), this.length),
      CONCRETE_LOOK.maxEdge,
    );
    const seed = (prop.id * 7) % 31;
    for (let v = 0; v < this.soup.groups.length; v++) {
      const point = this.point(v);
      const [r, g, b] = weatheredColor(point, this.height, seed);
      this.soup.colors.splice(v * 4, 4, r, g, b, 1);
    }
    this.mesh = new Mesh(name, scene);
    this.vertexData().applyToMesh(this.mesh, true);
    this.material = new StandardMaterial(`${name}-mat`, scene);
    this.material.specularColor = Color3.Black();
    this.mesh.material = this.material;
    this.mesh.renderingGroupId = RENDER_GROUP.arena;
    castShadow(this.mesh);
  }

  /** Its footprint: for breaking it apart. */
  get footprint(): {
    readonly position: Vec2;
    readonly heading: number;
    readonly length: number;
    readonly thickness: number;
    readonly height: number;
  } {
    const heading = this.alongX ? Math.PI / 2 : 0;
    const { length, thickness, height } = this;
    return { position: this.placed.position, heading, length, thickness, height };
  }

  /**
   * A hit at `point` (world, on the ground plane) of `damage`: a chip where it
   * struck, on whichever face it is nearest.
   */
  hit(point: Vec2, damage: number): void {
    const offset = point.sub(this.placed.position);
    // Its own frame: x along its length, z across. Turned a quarter, its x is the world's -z.
    const along = this.alongX ? offset.x : -offset.z;
    const across = this.alongX ? offset.z : offset.x;
    const halfLength = this.length / 2;
    const halfThickness = this.thickness / 2;
    const onEnd = Math.abs(along) / halfLength > Math.abs(across) / halfThickness;
    // Each hit a little higher or lower than the last, so chips don't stack.
    const wobble = ((this.chips * 0.37) % 1) - 0.5;
    this.chips += 1;
    const y = Math.min(this.height * 0.85, CONCRETE_LOOK.strikeHeight * (1 + 0.35 * wobble));
    const surfaceAcross = Math.sign(across || 1) * this.surfaceAt(y);
    const hitPoint: [number, number, number] = onEnd
      ? [Math.sign(along) * halfLength, y, across]
      : [along, y, surfaceAcross];
    const inward: [number, number, number] = onEnd
      ? [-Math.sign(along), 0, 0]
      : [0, 0, -Math.sign(across || 1)];
    const keep = onEnd
      ? { axis: 0 as const, half: halfLength }
      : { axis: 2 as const, half: halfThickness };
    chip(this.soup, hitPoint, inward, damage, keep);
    const data = this.vertexData();
    this.mesh.updateVerticesData(VertexBuffer.PositionKind, data.positions ?? []);
    this.mesh.updateVerticesData(VertexBuffer.NormalKind, data.normals ?? []);
    this.mesh.updateVerticesData(VertexBuffer.ColorKind, data.colors ?? []);
  }

  update(transform: Transform): void {
    this.placed = transform;
    this.mesh.position = toBabylonPosition(transform.position);
    // Its length is built along its own x; lying along z, it is turned a quarter.
    this.mesh.rotation.y = toBabylonRotationY(transform.heading) + (this.alongX ? 0 : Math.PI / 2);
  }

  dispose(): void {
    this.mesh.dispose();
    this.material.dispose();
  }

  /** How far out from its middle its face is at height `y` (the barrier slopes in). */
  private surfaceAt(y: number): number {
    const profile = profileOf(this.kind, this.thickness, this.height).filter(([z]) => z > 0);
    for (let i = 0; i < profile.length - 1; i++) {
      const [z0, y0] = profile[i] ?? [0, 0];
      const [z1, y1] = profile[i + 1] ?? [0, 0];
      if (y >= y0 && y <= y1 && y1 > y0) {
        return z0 + ((y - y0) / (y1 - y0)) * (z1 - z0);
      }
    }
    return this.thickness / 2;
  }

  private point(v: number): [number, number, number] {
    const p = this.soup.positions;
    return [at(p, v * 3), at(p, v * 3 + 1), at(p, v * 3 + 2)];
  }

  /** The soup as a mesh's data, its normals worked out from its faces as they now are. */
  private vertexData(): VertexData {
    const normals: number[] = [];
    VertexData.ComputeNormals(this.soup.positions, this.soup.indices, normals);
    const data = new VertexData();
    data.positions = this.soup.positions;
    data.indices = this.soup.indices;
    data.normals = normals;
    data.colors = this.soup.colors;
    return data;
  }
}
