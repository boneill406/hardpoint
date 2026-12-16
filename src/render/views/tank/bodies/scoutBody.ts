import { Color3 } from '@babylonjs/core';
import type { BodyContext, TankBody } from './TankBody';

const WHEEL = { diameter: 0.5, width: 0.2, axle: 0.6 };
const ROOF = 0.4;
const GLASS = new Color3(0.13, 0.17, 0.2);

/**
 * The scout, after a Humvee (M7-2b3): four big wheels standing clear of a
 * narrow body, a long sloped hood, a dark windshield, a square cabin and an
 * open bed, with the machine gun on a ring in the roof.
 */
export const SCOUT_BODY: TankBody = {
  trackWidth: WHEEL.width,
  wheels: WHEEL,
  tube: { diameter: 0.08, brake: 'none', sleeve: false },
  build: (context) => {
    buildChassis(context);
    buildCabin(context);
    buildRoofGun(context);
  },
};

function buildChassis({ parts, palette, hull, footprint }: BodyContext): void {
  const { length, width } = footprint;
  const half = length / 2;
  const body = width - 2 * WHEEL.width - 0.04;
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
    [body * 0.6, 0.03, 0.36],
    parts.material('armor-light', palette.armorLight),
    { parent: hull, at: [0, 0.172, 0.52], pitch },
  );
  for (let i = -2; i <= 2; i++) {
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
        at: [side * (body / 2 + 0.04), 0.17, axle * WHEEL.axle],
      });
    }
  }
  // The bed: low sides, a spare wheel and a fuel can.
  parts.box('bed-floor', [body, 0.1, 0.46], dark, { parent: hull, at: [0, 0.0, -half + 0.27] });
  for (const side of [-1, 1]) {
    parts.box('bed-side', [0.05, 0.16, 0.46], armor, {
      parent: hull,
      at: [side * (body / 2 - 0.025), 0.12, -half + 0.27],
    });
  }
  parts.box('bed-tailgate', [body, 0.16, 0.05], armor, {
    parent: hull,
    at: [0, 0.12, -half + 0.06],
  });
  parts.disc(
    'bed-spare',
    { diameter: 0.36, height: 0.12, sides: 14 },
    parts.material('track', palette.track),
    { parent: hull, at: [-0.1, 0.12, -half + 0.28] },
  );
  parts.disc('bed-spare-hub', { diameter: 0.16, height: 0.14, sides: 10 }, steel, {
    parent: hull,
    at: [-0.1, 0.12, -half + 0.28],
  });
  parts.box('bed-can', [0.12, 0.18, 0.2], steel, { parent: hull, at: [0.2, 0.14, -half + 0.28] });
}

function buildCabin({ parts, palette, hull, footprint }: BodyContext): void {
  const body = footprint.width - 2 * WHEEL.width - 0.04;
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
