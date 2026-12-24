import type { ConcreteKind } from '../arena/Prop';

/** One kind of concrete piece: its footprint (u, along its length and across), height and health. */
export interface ConcretePieceDef {
  readonly length: number;
  readonly thickness: number;
  readonly height: number;
  readonly health: number;
}

/** Destructible concrete (concrete plan, D1–D3; Claude 2026-12-23, for Brendan to confirm). */
export interface ConcreteDef {
  readonly pieces: Readonly<Record<ConcreteKind, ConcretePieceDef>>;
  /** Every hit loses this much damage to the concrete first: machine guns and rifles never scratch it (D2). */
  readonly hardness: number;
  /** A wall is a run of this many blocks, end to end. */
  readonly wallBlocks: readonly [number, number];
}

export const CONCRETE: ConcreteDef = {
  pieces: {
    // A Jersey barrier: hides a hull to the deck; lobs fly over it.
    concreteBarrier: { length: 2.4, thickness: 0.6, height: 0.9, health: 40 },
    // A wall block: as tall as the arena's walls.
    concreteWall: { length: 1.5, thickness: 0.7, height: 2, health: 60 },
  },
  hardness: 5,
  wallBlocks: [3, 5],
};
