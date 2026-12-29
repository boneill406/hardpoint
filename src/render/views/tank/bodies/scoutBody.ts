import { Color3 } from '@babylonjs/core';
import { sideDecals } from '../DecalSpot';
import type { BodyContext, TankBody } from './TankBody';

const WHEEL = { diameter: 0.5, width: 0.2, axle: 0.7 };
const ROOF = 0.4;
/** How far (u) the tires stand out past the body, each side: a Humvee's body is nearly as wide as its track (P62). */
const TIRE_SHOWS = 0.11;
const GLASS = new Color3(0.13, 0.17, 0.2);

/**
 * The scout, after a Humvee (M7-2b3): low and wide, four big wheels at the
 * corners, a long flat hood, a dark windshield, and a square cabin sloping down
 * to the tail, with the machine gun on a ring in the roof. (P62: a narrow body
 * and an open bed made it look like a pickup truck.)
 */
export const SCOUT_BODY: TankBody = {
  trackWidth: WHEEL.width,
  wheels: WHEEL,
  tube: { diameter: 0.08, brake: 'none', sleeve: false },
  decals: [
    // Below the windows on each door, the hood, and the hatch behind, between its ribs.
    ...sideDecals('hull', { height: 0.09, forward: -0.14, size: 0.2 }),
    { on: 'hull', from: [0, 2, 0.6], toward: [0, -1, 0], up: [0, 0, 1], size: 0.4 },
    { on: 'hull', from: [0, 2, -0.74], toward: [0, -1, 0], up: [0, 0, 1], size: 0.32 },
  ],
  build: (context) => {
    buildChassis(context);
    buildCabin(context);
    buildRoofGun(context);
  },
};

function buildChassis({ parts, palette, hull, footprint }: BodyContext): void {
  const { length, width } = footprint;
  const half = length / 2;
  const body = width - 2 * TIRE_SHOWS;
  const armor = parts.material('armor', palette.armor);
  const dark = parts.material('armor-dark', palette.armorDark);
  const steel = parts.material('steel', palette.steel);
  parts.box('hull-frame', [body * 0.8, 0.14, length * 0.94], dark, {
    parent: hull,
    at: [0, -0.1, 0],
  });
  // The hood: falls away toward a blunt nose.
  parts.profile(
    'hull-hood',
    [
      [0.22, -0.06],
      [half - 0.06, -0.06],
      [half - 0.04, 0.1],
      [0.22, 0.22],
    ],
    body,
    armor,
    { parent: hull },
  );
  const pitch = Math.atan2(0.12, half - 0.26);
  parts.box(
    'hull-hood-plate',
    [body * 0.6, 0.03, 0.46],
    parts.material('armor-light', palette.armorLight),
    { parent: hull, at: [0, 0.172, 0.6], pitch },
  );
  for (let i = -3; i <= 3; i++) {
    parts.box('hull-grille', [0.05, 0.13, 0.03], dark, {
      parent: hull,
      at: [i * 0.09, 0.02, half - 0.04],
    });
  }
  parts.box('hull-bumper', [body + 0.1, 0.08, 0.06], steel, {
    parent: hull,
    at: [0, -0.1, half - 0.03],
  });
  const lamp = parts.glowing('lamp', palette.lamp, palette.lamp.scale(0.6));
  for (const side of [-1, 1]) {
    parts.box('hull-lamp', [0.1, 0.08, 0.05], lamp, {
      parent: hull,
      at: [side * body * 0.42, 0.06, half - 0.05],
    });
    // Guards over the wheels, narrower than the tires, so they still show from above.
    for (const axle of [-1, 1]) {
      parts.box('hull-guard', [0.1, 0.03, 0.42], armor, {
        parent: hull,
        at: [side * (body / 2 + 0.02), 0.17, axle * WHEEL.axle],
      });
    }
  }
  parts.box('hull-tail', [body, 0.2, 0.06], dark, { parent: hull, at: [0, 0.02, -half + 0.05] });
}

function buildCabin({ parts, palette, hull, footprint }: BodyContext): void {
  const body = footprint.width - 2 * TIRE_SHOWS;
  const half = footprint.length / 2;
  const glass = parts.material('glass', GLASS);
  parts.profile(
    'cabin',
    [
      [-0.44, -0.04],
      [0.24, -0.04],
      [0.24, 0.2],
      [0.1, ROOF],
      [-0.44, ROOF],
    ],
    body + 0.04,
    parts.material('armor', palette.armor),
    { parent: hull },
  );
  // The slanted back, from the roof down to the tail, with a ribbed hatch.
  const tail = { z: -half + 0.04, height: 0.14 };
  parts.profile(
    'cabin-back',
    [
      [tail.z, -0.06],
      [-0.44, -0.06],
      [-0.44, ROOF],
      [tail.z, tail.height],
    ],
    body,
    parts.material('armor', palette.armor),
    { parent: hull },
  );
  const slope = -Math.atan2(ROOF - tail.height, -0.44 - tail.z);
  const middle = { z: (tail.z - 0.44) / 2, height: (ROOF + tail.height) / 2 };
  parts.box(
    'cabin-hatch',
    [body * 0.7, 0.03, 0.44],
    parts.material('armor-light', palette.armorLight),
    { parent: hull, at: [0, middle.height + 0.012, middle.z], pitch: slope },
  );
  for (const side of [-1, 1]) {
    parts.box('cabin-rib', [0.05, 0.05, 0.48], parts.material('armor-dark', palette.armorDark), {
      parent: hull,
      at: [side * body * 0.2, middle.height + 0.03, middle.z],
      pitch: slope,
    });
  }
  // Lies on the slope between hood and roof, two panes with a post between.
  const pitch = Math.atan2(ROOF - 0.2, 0.14);
  for (const side of [-1, 1]) {
    parts.box('windshield', [body * 0.42, 0.03, 0.2], glass, {
      parent: hull,
      at: [side * body * 0.24, (ROOF + 0.2) / 2 + 0.01, 0.18],
      pitch,
    });
    for (const z of [-0.26, -0.02]) {
      parts.box('window', [0.03, 0.13, 0.18], glass, {
        parent: hull,
        at: [side * (body / 2 + 0.02), 0.28, z],
      });
    }
  }
  parts.box(
    'cabin-roof',
    [body - 0.06, 0.03, 0.46],
    parts.material('armor-light', palette.armorLight),
    { parent: hull, at: [0, ROOF + 0.01, -0.18] },
  );
}

function buildRoofGun({ parts, palette, turret }: BodyContext): void {
  const dark = parts.material('armor-dark', palette.armorDark);
  const steel = parts.material('steel', palette.steel);
  const on = { parent: turret };
  parts.disc('gun-ring', { diameter: 0.44, height: 0.05, sides: 16 }, steel, {
    ...on,
    at: [0, 0.1, 0],
  });
  parts.disc('gun-hatch', { diameter: 0.32, height: 0.06, sides: 14 }, dark, {
    ...on,
    at: [0, 0.11, 0],
  });
  parts.box('gun-cradle', [0.09, 0.13, 0.28], dark, { ...on, at: [0, 0.2, 0.18] });
  parts.box('gun-ammo', [0.1, 0.1, 0.13], steel, { ...on, at: [0.1, 0.2, 0.14] });
  // A shield plate either side of the barrel.
  const armor = parts.material('armor', palette.armor);
  for (const side of [-1, 1]) {
    parts.box('gun-shield', [0.15, 0.2, 0.03], armor, { ...on, at: [side * 0.13, 0.23, 0.3] });
  }
}
