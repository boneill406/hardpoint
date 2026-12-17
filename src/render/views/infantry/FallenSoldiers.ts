import type { Vector3 } from '@babylonjs/core';
import type { SoldierFigure } from './SoldierFigure';

/** A soldier on fire as drawn this frame. */
export interface BurningSoldier {
  /** Places on his body, in world space. */
  readonly points: readonly Vector3[];
  /** 1 burning fully … 0 out. */
  readonly strength: number;
}

/** The dead still on screen. Their views are gone with them, so whoever draws their fire asks here. */
export class FallenSoldiers {
  private figures: SoldierFigure[] = [];

  add(figure: SoldierFigure): void {
    this.figures.push(figure);
  }

  burning(): BurningSoldier[] {
    this.figures = this.figures.filter(({ root }) => !root.isDisposed());
    return this.figures
      .filter(({ alight }) => alight > 0)
      .map((figure) => ({ points: figure.flamePoints(), strength: figure.alight }));
  }
}
