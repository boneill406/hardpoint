import { sideDecals } from '../DecalSpot';
import type { BodyContext, TankBody } from './TankBody';

const TRACK_WIDTH = 0.36;
/** The deck's height above the hull's middle, where every turret sits (`HULL`). */
const DECK = 0.35;
/** The superstructure reaches over the inner half of the tracks, as on the real one; the rest shows. */
const SUPERSTRUCTURE = { width: 1.2, front: 0.6 };
const ROOF = 0.34;

/**
 * The player's medium tank after the Panzer IV (P55, Brendan's pick): a boxy
 * hull with an upright driver's plate behind a low nose, a long gun with a
 * double-baffle brake, and a small angled turret with the commander's drum
 * cupola at its back and a stowage bin behind that.
 */
export const MEDIUM_BODY: TankBody = {
  trackWidth: TRACK_WIDTH,
  tube: { diameter: 0.12, brake: 'baffles', sleeve: false },
  decals: [
    ...sideDecals('turret', { height: 0.17, forward: -0.1, size: 0.25 }),
    // The roof ahead of the cupola, beside the fan; and the back of the stowage bin.
    { on: 'turret', from: [-0.09, 2, 0.13], toward: [0, -1, 0], up: [0, 0, 1], size: 0.34 },
    { on: 'turret', from: [0, 0.16, -2], toward: [0, 0, 1], up: [0, 1, 0], size: 0.19 },
  ],
  build: (context) => {
    buildHull(context);
    buildNose(context);
    buildEngineDeck(context);
    buildTurret(context);
  },
};

function buildHull({ parts, palette, hull, footprint }: BodyContext): void {
  const { length, width } = footprint;
  const half = length / 2;
  const { front } = SUPERSTRUCTURE;
  const armor = parts.material('armor', palette.armor);
  parts.profile(
    'hull-lower',
    [
      [-half + 0.1, -0.2],
      [half - 0.22, -0.2],
      [half - 0.04, 0],
      [half - 0.12, 0.1],
      [front, 0.19],
      [-half + 0.1, 0.19],
    ],
    width - 2 * TRACK_WIDTH + 0.04,
    armor,
    { parent: hull },
  );
  parts.profile(
    'hull-superstructure',
    [
      [-half + 0.08, 0.09],
      [front + 0.03, 0.09],
      [front, DECK - 0.02],
      [-half + 0.14, DECK - 0.02],
    ],
    SUPERSTRUCTURE.width,
    armor,
    { parent: hull },
  );
  const roof = { from: -0.5, to: front - 0.04 };
  parts.box(
    'hull-roof',
    [SUPERSTRUCTURE.width - 0.1, 0.02, roof.to - roof.from],
    parts.material('armor-light', palette.armorLight),
    { parent: hull, at: [0, DECK - 0.01, (roof.from + roof.to) / 2] },
  );
}

/** Driver's visor, the hull gun's ball, brake hatches, spare track links and lamps. */
function buildNose({ parts, palette, hull, footprint }: BodyContext): void {
  const half = footprint.length / 2;
  const { front, width } = SUPERSTRUCTURE;
  const dark = parts.material('armor-dark', palette.armorDark);
  const steel = parts.material('steel', palette.steel);
  const on = { parent: hull };
  parts.box('hull-visor', [0.26, 0.09, 0.06], dark, { ...on, at: [-0.3, 0.25, front + 0.03] });
  parts.box('hull-ball-mount', [0.18, 0.15, 0.08], dark, { ...on, at: [0.3, 0.23, front + 0.03] });
  parts.box('hull-gun', [0.05, 0.05, 0.16], steel, { ...on, at: [0.3, 0.23, front + 0.13] });
  for (const side of [-1, 1]) {
    parts.box('hull-brake-hatch', [0.28, 0.02, 0.24], dark, {
      ...on,
      at: [side * 0.22, 0.165, half - 0.4],
      pitch: 0.185,
    });
  }
  const links = parts.material('track', palette.track);
  for (let i = -2; i <= 2; i++) {
    parts.box('hull-spare-link', [0.14, 0.06, 0.07], links, {
      ...on,
      at: [i * 0.165, 0.1, half - 0.11],
      pitch: 0.4,
    });
  }
  const lamp = parts.glowing('lamp', palette.lamp, palette.lamp.scale(0.6));
  for (const side of [-1, 1]) {
    parts.box('hull-lamp', [0.09, 0.08, 0.08], lamp, {
      ...on,
      at: [side * (width / 2 - 0.08), 0.2, front + 0.06],
    });
  }
}

/** Slatted air intakes either side of a plain hatch, and the silencer across the back. */
function buildEngineDeck({ parts, palette, hull, footprint }: BodyContext): void {
  const half = footprint.length / 2;
  const dark = parts.material('armor-dark', palette.armorDark);
  const steel = parts.material('steel', palette.steel);
  const middle = -half + 0.4;
  const on = { parent: hull };
  for (const side of [-1, 1]) {
    parts.box('engine-intake', [0.32, 0.03, 0.42], dark, {
      ...on,
      at: [side * 0.38, DECK - 0.01, middle],
    });
    for (let i = 0; i < 5; i++) {
      parts.box('engine-slat', [0.28, 0.03, 0.035], steel, {
        ...on,
        at: [side * 0.38, DECK + 0.01, middle + (i - 2) * 0.082],
      });
    }
  }
  const light = parts.material('armor-light', palette.armorLight);
  parts.box('engine-hatch', [0.34, 0.03, 0.38], light, { ...on, at: [0, DECK - 0.01, middle] });
  const silencer = parts.disc(
    'engine-silencer',
    { diameter: 0.15, height: 0.7, sides: 12 },
    steel,
    {
      ...on,
      at: [0, 0.14, -half + 0.08],
    },
  );
  silencer.rotation.z = Math.PI / 2;
}

function buildTurret({ parts, palette, turret }: BodyContext): void {
  const armor = parts.material('armor', palette.armor);
  const light = parts.material('armor-light', palette.armorLight);
  const dark = parts.material('armor-dark', palette.armorDark);
  const steel = parts.material('steel', palette.steel);
  const on = { parent: turret };
  parts.disc('turret-ring', { diameter: 0.86, height: 0.06, sides: 20 }, dark, {
    ...on,
    at: [0, 0.01, 0],
  });
  const outline = [
    [-0.31, 0.5],
    [0.31, 0.5],
    [0.48, 0.08],
    [0.46, -0.28],
    [0.3, -0.5],
    [-0.3, -0.5],
    [-0.46, -0.28],
    [-0.48, 0.08],
  ] as const;
  parts.raised('turret-body', outline, ROOF - 0.04, 0.84, armor, { ...on, at: [0, 0.03, 0] });
  const roof = outline.map(([x, z]) => [x * 0.74, z * 0.76] as const);
  parts.raised('turret-roof', roof, 0.02, 0.97, light, { ...on, at: [0, ROOF - 0.01, 0] });
  parts.box('turret-mantlet', [0.44, 0.22, 0.16], dark, { ...on, at: [0, 0.17, 0.52] });
  // The commander's drum at the back, with its ring of vision blocks and split lid.
  parts.disc('turret-cupola', { diameter: 0.32, height: 0.13, sides: 16 }, dark, {
    ...on,
    at: [0, ROOF + 0.06, -0.24],
  });
  parts.disc('turret-cupola-lid', { diameter: 0.23, height: 0.03, sides: 16 }, steel, {
    ...on,
    at: [0, ROOF + 0.135, -0.24],
  });
  parts.box('turret-fan', [0.13, 0.04, 0.13], dark, { ...on, at: [0.16, ROOF + 0.02, 0.14] });
  parts.box('turret-bin', [0.56, 0.2, 0.18], armor, { ...on, at: [0, 0.16, -0.56] });
  parts.box('turret-bin-lid', [0.5, 0.02, 0.13], light, { ...on, at: [0, 0.27, -0.56] });
}
