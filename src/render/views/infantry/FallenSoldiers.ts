import type { Vector3 } from '@babylonjs/core';
import { BODIES } from './deaths';
import type { SoldierFigure } from './SoldierFigure';

/** A soldier on fire as drawn this frame. */
export interface BurningSoldier {
  /** Places on his body, in world space. */
  readonly points: readonly Vector3[];
  /** 1 burning fully … 0 out. */
  readonly strength: number;
}

/**
 * The dead still on the field. Their views are gone with them, so whoever
 * draws their fire asks here. They stay (P11): only past `BODIES.keep` is the
 * one down longest told to go, so the frame rate holds however many fall.
 */
export class FallenSoldiers {
  private figures: SoldierFigure[] = [];
  /** Every body still falling, lying or fading, those of a run just cleared included. */
  private moving: SoldierFigure[] = [];

  add(figure: SoldierFigure): void {
    this.figures = this.figures.filter(({ root }) => !root.isDisposed());
    this.figures.push(figure);
    this.moving.push(figure);
    const staying = this.figures.filter(({ leaving }) => !leaving);
    for (const old of staying.slice(0, Math.max(0, staying.length - BODIES.keep))) {
      old.leave();
    }
  }

  /** Moves every body on by the frame's `seconds` (0 while paused); the gone are dropped. */
  update(seconds: number): void {
    this.moving = this.moving.filter((figure) => figure.advance(seconds));
  }

  /** A new run: every body goes at once. */
  clear(): void {
    for (const figure of this.figures) {
      figure.leave(true);
    }
    this.figures = [];
  }

  burning(): BurningSoldier[] {
    this.figures = this.figures.filter(({ root }) => !root.isDisposed());
    return this.figures
      .filter(({ alight }) => alight > 0)
      .map((figure) => ({ points: figure.flamePoints(), strength: figure.alight }));
  }
}
