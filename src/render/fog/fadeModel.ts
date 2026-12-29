import type { TransformNode } from '@babylonjs/core';

/**
 * Shows a vehicle's model `amount` (0 … 1) strongly (fog of war): blended while
 * it fades, and not drawn at all once hidden, which also saves its draw calls.
 */
export function fadeModel(root: TransformNode, amount: number): void {
  root.setEnabled(amount > 0);
  for (const mesh of root.getChildMeshes(false)) {
    mesh.visibility = amount;
  }
}
