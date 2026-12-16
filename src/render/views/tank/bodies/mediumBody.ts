import { HULL } from './hullHeights';
import type { BodyContext, TankBody } from './TankBody';

const TRACK_WIDTH = 0.36;
const TURRET = { radius: 0.48, height: 0.3, stretch: 1.25 };

/**
 * The player's tank, to the prototype's design (mantis_breach v0.1.0): broad
 * low hull with a sloped glacis, and a stretched hexagonal turret.
 */
export const MEDIUM_BODY: TankBody = {
  trackWidth: TRACK_WIDTH,
  tube: { diameter: 0.14, brake: true, sleeve: false },
  build: (context) => {
    buildHull(context);
    buildTurret(context);
  },
};

function buildHull({ parts, palette, hull, footprint }: BodyContext): void {
  const { length, width } = footprint;
  const inner = width - 2 * TRACK_WIDTH + 0.04;
  const armor = parts.material('armor', palette.armor);
  const deckY = HULL.bodyHeight / 2 + HULL.deckThickness / 2;
  parts.box('hull-lower', [inner, HULL.bodyHeight, length * 0.92], armor, { parent: hull });
  parts.box(
    'hull-deck',
    [inner + 0.1, HULL.deckThickness, length * 0.72],
    parts.material('armor-light', palette.armorLight),
    { parent: hull, at: [0, deckY, -0.08] },
  );
  parts.box('hull-glacis', [inner + 0.06, 0.08, 0.42], armor, {
    parent: hull,
    at: [0, deckY - 0.05, length * 0.36],
    pitch: 0.42,
  });
  parts.box(
    'hull-engine-deck',
    [inner * 0.75, 0.06, 0.32],
    parts.material('armor-dark', palette.armorDark),
    { parent: hull, at: [0, deckY + 0.08, -length * 0.38] },
  );
  const steel = parts.material('steel', palette.steel);
  for (let i = -2; i <= 2; i++) {
    parts.box('hull-vent', [0.09, 0.05, 0.24], steel, {
      parent: hull,
      at: [i * 0.13, deckY + 0.1, -length * 0.38],
    });
  }
  const lamp = parts.glowing('lamp', palette.lamp, palette.lamp.scale(0.6));
  for (const side of [-1, 1]) {
    parts.box('hull-lamp', [0.1, 0.06, 0.1], lamp, {
      parent: hull,
      at: [side * inner * 0.38, deckY + 0.04, length * 0.3],
    });
  }
}

function buildTurret({ parts, palette, turret }: BodyContext): void {
  const { radius, height, stretch } = TURRET;
  const dark = parts.material('armor-dark', palette.armorDark);
  const on = { parent: turret };
  parts.disc('turret-ring', { diameter: radius * 1.7, height: 0.1, sides: 16 }, dark, {
    ...on,
    at: [0, 0.05, 0],
  });
  const body = parts.disc(
    'turret-body',
    { diameter: radius * 2, height, sides: 6 },
    parts.material('armor', palette.armor),
    { ...on, at: [0, 0.1 + height / 2, 0] },
  );
  body.scaling.z = stretch;
  const top = parts.disc(
    'turret-top',
    { diameter: radius * 1.45, height: 0.06, sides: 6 },
    parts.material('armor-light', palette.armorLight),
    { ...on, at: [0, 0.1 + height + 0.03, 0] },
  );
  top.scaling.z = stretch;
  parts.disc('turret-hatch', { diameter: 0.26, height: 0.05, sides: 12 }, dark, {
    ...on,
    at: [-0.14, 0.1 + height + 0.08, -0.12],
  });
  parts.box('turret-mantlet', [0.36, 0.22, 0.2], dark, {
    ...on,
    at: [0, 0.26, radius * stretch - 0.02],
  });
}
