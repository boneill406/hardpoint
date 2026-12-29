import { sideDecals } from '../DecalSpot';
import type { BodyContext, TankBody } from './TankBody';

const TRACK_WIDTH = 0.28;
const TURRET = { diameter: 0.8, top: 0.6, height: 0.27 };

/**
 * The light tank, after the British Scorpion (M7-2b2, Brendan's pick): a long
 * nose sloping all the way up to a small round turret set toward the back, and
 * a thin plain gun. Seen from above: a wedge with a circle on its tail.
 */
export const LIGHT_BODY: TankBody = {
  trackWidth: TRACK_WIDTH,
  tube: { diameter: 0.1, brake: 'none', sleeve: false },
  decals: [
    ...sideDecals('turret', { height: 0.17, forward: 0, size: 0.22 }),
    { on: 'turret', from: [-0.08, 2, 0.14], toward: [0, -1, 0], up: [0, 0, 1], size: 0.2 },
  ],
  build: (context) => {
    buildHull(context);
    buildTurret(context);
  },
};

function buildHull({ parts, palette, hull, footprint }: BodyContext): void {
  const { length, width } = footprint;
  const inner = width - 2 * TRACK_WIDTH + 0.04;
  const half = length / 2;
  const armor = parts.material('armor', palette.armor);
  const light = parts.material('armor-light', palette.armorLight);
  const dark = parts.material('armor-dark', palette.armorDark);
  const steel = parts.material('steel', palette.steel);
  /** Where the slope meets the flat roof, and the nose's tip. */
  const ridge = { z: -0.05, y: 0.33 };
  const nose = { z: half - 0.02, y: -0.08 };
  parts.profile(
    'hull-wedge',
    [
      [-half + 0.03, -0.21],
      [half - 0.2, -0.21],
      [nose.z, nose.y],
      [ridge.z, ridge.y],
      [-half + 0.08, ridge.y],
      [-half, 0.1],
    ],
    inner,
    armor,
    { parent: hull },
  );

  // Parts lying on the slope share its angle.
  const pitch = Math.atan2(ridge.y - nose.y, nose.z - ridge.z);
  const onSlope = (x: number, along: number, lift: number): [number, number, number] => [
    x,
    ridge.y + (nose.y - ridge.y) * along + lift,
    ridge.z + (nose.z - ridge.z) * along,
  ];
  parts.box('hull-slope-plate', [inner * 0.86, 0.04, 0.62], light, {
    parent: hull,
    at: onSlope(0, 0.42, 0.015),
    pitch,
  });
  parts.box('hull-splash-rail', [inner * 0.9, 0.07, 0.05], dark, {
    parent: hull,
    at: onSlope(0, 0.78, 0.03),
    pitch,
  });
  parts.box('hull-driver-hatch', [0.2, 0.05, 0.2], dark, {
    parent: hull,
    at: onSlope(-inner * 0.22, 0.24, 0.05),
    pitch,
  });
  // The engine sits beside the driver: its louvers on the slope, its exhaust along the side.
  for (let i = 0; i < 4; i++) {
    parts.box('hull-louver', [0.24, 0.035, 0.04], steel, {
      parent: hull,
      at: onSlope(inner * 0.2, 0.2 + i * 0.1, 0.045),
      pitch,
    });
  }
  // Narrow guards over the inside of the tracks only, so most of the treads show.
  for (const side of [-1, 1]) {
    parts.box('hull-guard', [0.1, 0.03, length * 0.62], armor, {
      parent: hull,
      at: [side * (inner / 2 + 0.03), 0.12, -half * 0.32],
    });
    parts.box(
      'hull-lamp',
      [0.09, 0.07, 0.07],
      parts.glowing('lamp', palette.lamp, palette.lamp.scale(0.6)),
      {
        parent: hull,
        at: onSlope(side * inner * 0.36, 0.86, 0.06),
      },
    );
  }
  // Stowage bins across the tail.
  for (const side of [-1, 1]) {
    parts.box('hull-bin', [inner * 0.42, 0.12, 0.14], dark, {
      parent: hull,
      at: [side * inner * 0.23, ridge.y + 0.03, -half + 0.16],
    });
  }
}

function buildTurret({ parts, palette, turret }: BodyContext): void {
  const { diameter, top, height } = TURRET;
  const dark = parts.material('armor-dark', palette.armorDark);
  const steel = parts.material('steel', palette.steel);
  const roof = 0.04 + height;
  const on = { parent: turret };
  parts.disc('turret-ring', { diameter: diameter * 0.9, height: 0.06, sides: 18 }, dark, {
    ...on,
    at: [0, 0.02, 0],
  });
  parts.disc(
    'turret-body',
    { diameter, top, height, sides: 18 },
    parts.material('armor', palette.armor),
    { ...on, at: [0, 0.04 + height / 2, 0] },
  );
  parts.disc(
    'turret-roof',
    { diameter: top * 0.92, height: 0.03, sides: 18 },
    parts.material('armor-light', palette.armorLight),
    { ...on, at: [0, roof + 0.01, 0] },
  );
  parts.disc('turret-hatch', { diameter: 0.22, height: 0.06, sides: 12 }, dark, {
    ...on,
    at: [-0.1, roof + 0.05, -0.08],
  });
  parts.box('turret-sight', [0.1, 0.08, 0.1], steel, { ...on, at: [0.14, roof + 0.05, 0.1] });
  parts.box('turret-mantlet', [0.24, 0.17, 0.16], dark, {
    ...on,
    at: [0, 0.16, diameter / 2 - 0.06],
  });
}
