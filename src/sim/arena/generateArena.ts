import type { NavGridOptions } from '../ai/NavGrid';
import type { Rng } from '../core/Rng';
import { Vec2 } from '../core/Vec2';
import type { ArenaDef, BoxDef } from './ArenaDef';
import { entriesConnected } from './entriesConnected';
import type { CoverDef } from './FloorDef';
import { coverBoxes, strewCover } from './strewCover';

/** How to lay out a wave arena (rule 8: content is data). */
export interface ArenaPlanDef {
  /** Its size, walls, gates and player start; its own cover is the fallback. */
  readonly base: ArenaDef;
  readonly cover: CoverDef;
  /** Fewest and most of each, so no arena is bare or cramped. */
  readonly pillars: readonly [number, number];
  readonly crates: readonly [number, number];
  /** Nowhere in the arena is further (u) than this from cover, so there is always some to make for. */
  readonly coverWithin: number;
  /** Layouts tried before falling back to `base`. */
  readonly tries: number;
}

/**
 * A wave arena with fresh cover (P65): the same room, gates and start as
 * `plan.base`, so the fights stay fair, but somewhere new to fight in each
 * run. Only layouts where the player and every gate can reach each other by
 * the nav grid enemies drive by are used. The same seed gives the same arena.
 */
export function generateArena(rng: Rng, plan: ArenaPlanDef, nav: NavGridOptions): ArenaDef {
  const { base } = plan;
  const area = { center: Vec2.ZERO, width: base.width, depth: base.depth };
  const entries = [base.playerStart.position, ...base.gates.map((gate) => gate.position)];
  for (let i = 0; i < plan.tries; i++) {
    const cover = strewCover(rng, area, entries, plan.cover);
    const { pillars, crates, concrete } = cover;
    const boxes = coverBoxes(cover);
    if (
      // Concrete stands in for pillars (concrete plan D3): a barrier or a wall counts as one.
      within(pillars.length + cover.concreteSpots, plan.pillars) &&
      within(crates.length, plan.crates) &&
      coverNearby(area, boxes, plan.coverWithin) &&
      entriesConnected(area, entries, boxes, nav)
    ) {
      return { ...base, name: 'Generated arena', pillars, crates, concrete };
    }
  }
  return base;
}

function within(count: number, [least, most]: readonly [number, number]): boolean {
  return count >= least && count <= most;
}

/** How far apart the spots checked for cover are (u). */
const SPOT_SPACING = 2;

function coverNearby(area: BoxDef, cover: readonly BoxDef[], reach: number): boolean {
  for (let x = -area.width / 2; x <= area.width / 2; x += SPOT_SPACING) {
    for (let z = -area.depth / 2; z <= area.depth / 2; z += SPOT_SPACING) {
      const near = cover.some(({ center, width, depth }) => {
        const dx = Math.max(Math.abs(x - center.x) - width / 2, 0);
        const dz = Math.max(Math.abs(z - center.z) - depth / 2, 0);
        return Math.hypot(dx, dz) <= reach;
      });
      if (!near) {
        return false;
      }
    }
  }
  return true;
}
