import { Prop } from '../sim/arena/Prop';
import { Health } from '../sim/combat/Health';
import { Vec2 } from '../sim/core/Vec2';
import { INSURGENT_TANK } from '../sim/defs/vehicles';

/** Clear of the ids `warmUpShots` and `warmUpSoldier` give out. */
const ID = 101;

/**
 * A wreck in no simulation, for `Renderer.warmUp` to draw (wrecks plan W2):
 * its baked mesh, colored by vertex, has a shader of its own, which would
 * otherwise compile at the first kill.
 */
export function warmUpWreck(): Prop {
  const { hull } = INSURGENT_TANK;
  const wreck = new Prop(
    { position: new Vec2(3, 0), heading: 0 },
    'wreck',
    { width: hull.width, depth: hull.length },
    false,
    {
      health: new Health(1),
      wreck: {
        vehicle: ID,
        def: INSURGENT_TANK,
        faction: 'insurgent',
        turret: 0,
        death: { force: 0, blast: false, point: new Vec2(3, 0) },
        speed: 0,
      },
    },
  );
  wreck.assignId(ID);
  return wreck;
}
