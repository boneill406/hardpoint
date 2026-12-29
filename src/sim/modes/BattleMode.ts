import type { Arena } from '../arena/Arena';
import { Prop } from '../arena/Prop';
import { Vec2 } from '../core/Vec2';
import type { Faction } from '../vehicles/Faction';
import { Vehicle } from '../vehicles/Vehicle';
import { drawAllies, unitPower } from './drawAllies';
import type { GameMode, ModeContext, RunOutcome } from './GameMode';
import { openGround } from './openGround';
import { placeEnemy } from './placeEnemy';
import { roomFor } from './roomFor';
import type { AllyDef, EnemyDef } from './WaveDef';

/** Two computer sides of about equal strength. */
export interface BattleDef {
  /** What a side may be made of, its power, and the most units in it. */
  readonly side: AllyDef;
  /** The sides' powers differ by at most this. */
  readonly evenWithin: number;
}

/** Draws of a second side before the evenest so far is taken. */
const DRAWS = 30;
/** How far (share of the half floor) from the middle each side lines up, and between its units (u). */
const LINE = { out: 0.62, spacing: 6 } as const;
/** How far (u) from its place in the line a unit may be put, looking for open ground. */
const SEARCH = 14;

/**
 * Two computer sides fight and nobody plays (the menu battle): both arrive at
 * once, facing each other across the longer way of the floor. It never ends by
 * itself: `over` says when a side is gone, and whoever watches starts another.
 */
export class BattleMode implements GameMode {
  readonly outcome: RunOutcome | undefined = undefined;
  private finished = false;

  constructor(private readonly def: BattleDef) {}

  /** Whether one side (or both) is gone. */
  get over(): boolean {
    return this.finished;
  }

  start(context: ModeContext): void {
    const [near, far] = this.drawSides(context);
    this.lineUp(context, near, 'player', -1);
    this.lineUp(context, far, 'insurgent', 1);
  }

  update(context: ModeContext): void {
    const standing = new Set(context.world.ofType(Vehicle).map((vehicle) => vehicle.faction));
    this.finished ||= standing.size < 2;
  }

  /** Two mixes of about the same power: the second is drawn again until it is near enough the first. */
  private drawSides({ rng }: ModeContext): [EnemyDef[], EnemyDef[]] {
    const { side, evenWithin } = this.def;
    const draw = (): EnemyDef[] => drawAllies(rng, side, 1, side.power.first, side.mostUnits);
    const first = draw();
    const gap = (units: EnemyDef[]): number => Math.abs(powerOf(units) - powerOf(first));
    let best = draw();
    for (let i = 1; i < DRAWS && gap(best) > evenWithin; i++) {
      const next = draw();
      best = gap(next) < gap(best) ? next : best;
    }
    return [first, best];
  }

  private lineUp(context: ModeContext, units: EnemyDef[], faction: Faction, end: 1 | -1): void {
    const { arena, world } = context;
    const { along, across } = axesOf(arena);
    const middle = along.scale(end * LINE.out);
    units.forEach((unit, i) => {
      const aside = (i - (units.length - 1) / 2) * LINE.spacing;
      const wanted = middle.add(across.scale(aside));
      const open = openGround(arena, world.ofType(Prop), world.ofType(Vehicle));
      const place = roomFor(unit.vehicle.hull, wanted, Vec2.ZERO, open, SEARCH);
      if (place === undefined) {
        return; // no room for it on this floor: it sits this one out
      }
      placeEnemy(unit, place, open, faction).forEach((vehicle) => world.add(vehicle));
    });
  }
}

function powerOf(units: readonly EnemyDef[]): number {
  return units.reduce((sum, unit) => sum + unitPower(unit), 0);
}

/** From the middle to the end of the floor's longer way, and a unit step across it. */
function axesOf({ halfWidth, halfDepth }: Arena): { along: Vec2; across: Vec2 } {
  return halfWidth > halfDepth
    ? { along: new Vec2(halfWidth, 0), across: new Vec2(0, 1) }
    : { along: new Vec2(0, halfDepth), across: new Vec2(1, 0) };
}
