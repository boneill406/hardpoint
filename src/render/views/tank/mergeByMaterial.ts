import { Mesh } from '@babylonjs/core';
import type { Material, TransformNode } from '@babylonjs/core';

/**
 * Merges `node`'s direct child meshes that share a material into one mesh
 * each, still parented to `node` (so it moves with it). Fewer, bigger meshes:
 * draw calls were most of the frame's CPU (M7 performance), and shadows and
 * silhouettes draw every mesh again. Materials survive, so anything animated
 * through them (hit flash, heat glow, tread scrolling) is unaffected.
 */
export function mergeByMaterial(node: TransformNode, name: string): void {
  const groups = new Map<Material, Mesh[]>();
  for (const mesh of node.getChildMeshes(true)) {
    if (!(mesh instanceof Mesh) || mesh.material === null) {
      continue;
    }
    const group = groups.get(mesh.material) ?? [];
    group.push(mesh);
    groups.set(mesh.material, group);
  }
  // Merged vertices come out in world space; bring them back into the node's own space.
  const toNode = node.computeWorldMatrix(true).clone().invert();
  for (const [material, meshes] of groups) {
    if (meshes.length < 2) {
      continue;
    }
    const merged = Mesh.MergeMeshes(meshes, true, true);
    if (merged === null) {
      continue;
    }
    merged.name = `${name}-${node.name}-${material.name}`;
    merged.bakeTransformIntoVertices(toNode);
    merged.parent = node;
    merged.material = material;
  }
}
