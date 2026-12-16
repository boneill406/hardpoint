import { Color3 } from '@babylonjs/core';
import type { BodyContext, TankBody } from './TankBody';

const TRACK_WIDTH = 0.4;
const ROOF = 0.32;
/** Hot metal under the engine grille: its weak spot, dull enough not to bloom. */
const ENGINE_GLOW = new Color3(0.62, 0.2, 0.05);

/**
 * The heavy tank, after the M1 Abrams (M7-2b2, Brendan's pick): a wide, flat,
 * angular turret that covers most of the hull, armored skirts over the tracks,
 * and a machine gun on the roof. Plated everywhere but the back, where an open
 * grille glows over the engine: shoot it there (×1.5).
 */
export const HEAVY_BODY: TankBody = {
  trackWidth: TRACK_WIDTH,
  tube: { diameter: 0.17, brake: false, sleeve: true },
  build: (context) => {
    buildHull(context);
    buildSkirts(context);
    buildEngine(context);
    buildTurret(context);
    buildRoofGunMount(context);
  },
};

function buildHull({ parts, palette, hull, footprint }: BodyContext): void {
  const { length, width } = footprint;
  const half = length / 2;
  const armor = parts.material('armor', palette.armor);
  parts.box('hull-lower', [width - 2 * TRACK_WIDTH + 0.04, 0.36, length * 0.9], armor, {
    parent: hull,
    at: [0, -0.03, 0],
  });
  // The upper hull spans the tracks, so only their ends show.
  parts.profile(
    'hull-upper',
    [
      [-half + 0.1, 0.08],
      [half - 0.2, 0.08],
      [half - 0.12, 0.14],
      [half - 0.85, 0.33],
      [-half + 0.1, 0.33],
    ],
    width - 0.06,
    armor,
    { parent: hull },
  );
  const pitch = Math.atan2(0.19, 0.73);
  const light = parts.material('armor-light', palette.armorLight);
  parts.box('hull-glacis-plate', [width * 0.62, 0.03, 0.5], light, {
    parent: hull,
    at: [0, 0.25, half - 0.46],
    pitch,
  });
  const lamp = parts.glowing('lamp', palette.lamp, palette.lamp.scale(0.6));
  for (const side of [-1, 1]) {
    parts.box('hull-lamp', [0.14, 0.08, 0.08], lamp, {
      parent: hull,
      at: [side * width * 0.4, 0.19, half - 0.25],
    });
  }
}

/** Separate plates with dark gaps, heavier toward the front. */
function buildSkirts({ parts, palette, hull, footprint }: BodyContext): void {
  const { length, width } = footprint;
  const plates = 5;
  const run = length * 0.84;
  const plate = run / plates;
  for (const side of [-1, 1]) {
    for (let i = 0; i < plates; i++) {
      const front = i >= plates - 2;
      const material = front
        ? parts.material('armor-light', palette.armorLight)
        : parts.material('armor', palette.armor);
      parts.box('hull-skirt', [front ? 0.08 : 0.05, 0.3, plate - 0.04], material, {
        parent: hull,
        at: [side * (width / 2 - 0.025), 0.04, -run / 2 + plate * (i + 0.5)],
      });
    }
  }
}

function buildEngine({ parts, palette, hull, footprint }: BodyContext): void {
  const { length, width } = footprint;
  const half = length / 2;
  const grille = width * 0.66;
  const glow = parts.glowing('engine-glow', ENGINE_GLOW, ENGINE_GLOW);
  const steel = parts.material('steel', palette.steel);
  const deck = { from: -half + 0.12, to: -half + 0.56 };
  const middle = (deck.from + deck.to) / 2;
  parts.box('engine-bed', [grille, 0.02, deck.to - deck.from], glow, {
    parent: hull,
    at: [0, 0.335, middle],
  });
  parts.box('engine-back', [grille, 0.2, 0.02], glow, {
    parent: hull,
    at: [0, 0.2, -half + 0.095],
  });
  const bars = 6;
  for (let i = 0; i < bars; i++) {
    parts.box('engine-bar', [grille + 0.04, 0.05, 0.042], steel, {
      parent: hull,
      at: [0, 0.355, deck.from + ((deck.to - deck.from) * (i + 0.5)) / bars],
    });
  }
  for (let i = 0; i < 9; i++) {
    parts.box('engine-back-bar', [0.06, 0.22, 0.04], steel, {
      parent: hull,
      at: [(i / 8 - 0.5) * grille, 0.2, -half + 0.08],
    });
  }
}

function buildTurret({ parts, palette, turret }: BodyContext): void {
  const armor = parts.material('armor', palette.armor);
  const light = parts.material('armor-light', palette.armorLight);
  const dark = parts.material('armor-dark', palette.armorDark);
  const on = { parent: turret };
  parts.disc('turret-ring', { diameter: 1.2, height: 0.06, sides: 20 }, dark, {
    ...on,
    at: [0, 0.01, 0],
  });
  parts.raised(
    'turret-body',
    [
      [-0.3, 0.74],
      [0.3, 0.74],
      [0.74, 0.3],
      [0.74, -0.62],
      [0.62, -0.8],
      [-0.62, -0.8],
      [-0.74, -0.62],
      [-0.74, 0.3],
    ],
    ROOF - 0.03,
    0.9,
    armor,
    { ...on, at: [0, 0.03, 0] },
  );
  parts.raised(
    'turret-roof',
    [
      [-0.2, 0.5],
      [0.2, 0.5],
      [0.56, 0.16],
      [0.56, -0.5],
      [-0.56, -0.5],
      [-0.56, 0.16],
    ],
    0.03,
    0.96,
    light,
    { ...on, at: [0, ROOF, 0] },
  );
  parts.box('turret-mantlet', [0.42, 0.24, 0.2], dark, { ...on, at: [0, 0.17, 0.72] });
  parts.box('turret-sight', [0.16, 0.1, 0.18], dark, { ...on, at: [-0.34, ROOF + 0.07, 0.2] });
  parts.disc('turret-loader-hatch', { diameter: 0.3, height: 0.04, sides: 14 }, dark, {
    ...on,
    at: [-0.3, ROOF + 0.05, -0.22],
  });
  // Stowage rack across the back.
  const steel = parts.material('steel', palette.steel);
  parts.box('turret-rack', [1.1, 0.05, 0.05], steel, { ...on, at: [0, 0.24, -0.9] });
  for (const x of [-0.4, 0, 0.4]) {
    parts.box('turret-stowage', [0.32, 0.16, 0.14], dark, { ...on, at: [x, 0.17, -0.82] });
  }
}

/** The commander's ring and the machine gun's cradle and ammunition box; its tube is the gun itself. */
function buildRoofGunMount({ parts, palette, turret }: BodyContext): void {
  const dark = parts.material('armor-dark', palette.armorDark);
  const steel = parts.material('steel', palette.steel);
  const on = { parent: turret };
  parts.disc('roof-gun-ring', { diameter: 0.42, height: 0.06, sides: 16 }, steel, {
    ...on,
    at: [0.3, ROOF + 0.05, -0.12],
  });
  parts.disc('roof-gun-hatch', { diameter: 0.3, height: 0.08, sides: 14 }, dark, {
    ...on,
    at: [0.3, ROOF + 0.06, -0.12],
  });
  parts.box('roof-gun-cradle', [0.1, 0.14, 0.34], dark, { ...on, at: [0.3, ROOF + 0.12, 0.18] });
  parts.box('roof-gun-ammo', [0.12, 0.12, 0.16], steel, { ...on, at: [0.42, ROOF + 0.12, 0.14] });
}
