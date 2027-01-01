import { WAVE_MAP_NAMES, type WaveMapName } from '../sim/defs/waveMaps';
import { isSquadKind, SQUADS, type SquadKind } from './squads';
import { PAD_SCHEMES, type PadSchemeName } from '../input/bindings';
import { CAMERA_PRESETS, type CameraPresetName } from '../render/camera/SliceCamera';
import type { FaceRule } from '../sim/combat/ArmorDef';
import { CHASSIS, SANDBOX_CHASSIS, type ChassisName } from './playerVehicle';
import type { ViewMode } from '../render/camera/lookPose';
import type { CampaignDoors } from '../sim/modes/CampaignMode';
import { isLook, LOOKS, type Look } from '../render/toy/toyLook';
import type { SilhouetteStyle } from '../render/views/tank/TankSilhouette';
import { SOLDIER_BODIES, type SoldierBodies } from '../render/views/infantry/soldierModel';
import { isCode, readCode } from './coop/roomCode';
import { TOUCH_MODES, type TouchMode } from './touchScreen';

/** Still targets in the sandbox (`?dummies=`): none, the armor dummies, or soldiers. */
export const DUMMY_KINDS = ['off', 'on', 'soldiers'] as const;
export type DummyKind = (typeof DUMMY_KINDS)[number];

function isDummyKind(value: string): value is DummyKind {
  return (DUMMY_KINDS as readonly string[]).includes(value);
}

function isSoldierBodies(value: string): value is SoldierBodies {
  return (SOLDIER_BODIES as readonly string[]).includes(value);
}

/** Debug switches read from the page URL, e.g. `http://localhost:5173/?fps=20&interp=off&pad=direct`. */
/** How co-op is played: alone (`off`), in lockstep (`on`), or with player 1 hosting (`host`). */
export const COOP_MODES = ['off', 'on', 'host'] as const;
export type CoopMode = (typeof COOP_MODES)[number];

function isCoopMode(value: string): value is CoopMode {
  return (COOP_MODES as readonly string[]).includes(value);
}

export interface DebugParams {
  /** Render at most this many frames per second, to see how the game copes with a slow machine. */
  readonly fps: number | undefined;
  /** false (`?interp=off`) draws raw ticks, to compare against interpolated motion. */
  readonly interpolate: boolean;
  /** Gamepad control scheme (`?pad=tank|direct|triggers`); `triggers` unless overridden. */
  readonly pad: PadSchemeName;
  /** `?grid=on` draws a 2 u grid on the floor, to judge distances and speed. */
  readonly grid: boolean;
  /** Camera preset (`?cam=slice|proto`), to compare framings in play. */
  readonly cam: CameraPresetName;
  /** `?look=classic|modern` draws it all as plastic toys on a bedroom floor: one color a side, or painted. */
  readonly look: Look;
  /** `?touch=on` plays as a phone does (touch controls, small-screen layout), `off` as a computer; `auto` asks the browser. */
  readonly touch: TouchMode;
  /** The view a run starts in (`?view=top|chase|first`); V switches during play. */
  readonly view: ViewMode;
  /**
   * Armor face rule for every tank (`?armor=direction|struck`, M3 plan D5), to
   * compare in play; undefined keeps each def's own (`struck` since the M3 pick).
   */
  readonly armor: FaceRule | undefined;
  /**
   * Floating damage numbers, and an enemy's health bar for ~2 s after each hit
   * (M3-5; brief since P5). On by default (Brendan); `?hp=off` hides them.
   */
  readonly hp: boolean;
  /** Fog of war, overhead view only: enemies out of your side's sight hidden, that ground hazy. Off unless `?fog=on`. */
  readonly fog: boolean;
  /**
   * `waves` (default): the real run, wave survival (M5). `sandbox`: the debug
   * scene from M4 (player plus `?enemies=` hunters, `?dummies=`), no waves.
   * `rooms` (post-slice, its first version): clear a generated floor room by room.
   */
  readonly mode: GameModeName;
  /** `?doors=open`: the campaign's held rooms stay open to the fight (default `shut`). */
  readonly doors: CampaignDoors;
  /** `?wave=N` starts the run at wave N (1–5), for testing later waves. */
  readonly wave: number;
  /**
   * The playground (`?arsenal=on`, ADR-0007): post-slice content, the weapon
   * picker (L) and the walker chassis. Off, the game is the slice.
   */
  readonly arsenal: boolean;
  /**
   * The player's vehicle (`?chassis=tank|light|heavy|scout|walker|soldier`): the enemies'
   * vehicles and the soldier need `?mode=sandbox` (P31), the walker `?arsenal=on`.
   */
  readonly chassis: ChassisName;
  /**
   * `?seed=N` pins every run's seed, to replay one (M5 plan D9); without it
   * each run gets a new random seed (shown on the summary).
   */
  readonly seed: number | undefined;
  /**
   * The wave run's arena (`?map=`): a room from the room sketcher
   * (`WAVE_MAPS`), or, left out, cover generated for each run (P65).
   */
  readonly map: WaveMapName | undefined;
  /** Hunting insurgents in the debug scene (`?enemies=0..3`, default 1), from the top, left, right gates. */
  readonly enemies: number;
  /** Squads on foot in the debug scene (`?infantry=0..3`, default 0; infantry plan), from the left, right, top gates. */
  readonly infantry: number;
  /** Which kind (`?squad=rifles|rockets|guns|flamers`). */
  readonly squad: SquadKind;
  /** `?dummies=on` adds the M3 armor dummies; `soldiers`, one of each soldier in three places, for their deaths. */
  readonly dummies: DummyKind;
  /** `?respawn=off` stops the sandbox bringing your tank back 2 s after it's destroyed (walker spike; on by default). */
  readonly respawn: boolean;
  /** `?invincible=on`: hits never bring your vehicle below 1 health, in any mode (playtesting). */
  readonly invincible: boolean;
  /**
   * A wave run for two over a home network, through the dev server: `?coop=on`
   * in lockstep (ADR-0010), `?coop=host` with player 1's page hosting (ADR-0011).
   */
  readonly coop: CoopMode;
  /** Hosted co-op (`?room=`, hosting plan step 4): the room to join, set by Host and Join on the main menu. */
  readonly room: string | undefined;
  /** `?wrecks=off`: destroyed tanks and Humvees vanish, as before wrecks plan W1; on by default. */
  readonly wrecks: boolean;
  /** `?allies=off`: a wave run without computer allies (a light tank and riflemen on your side); on by default. */
  readonly allies: boolean;
  /** `?ai=on` draws each enemy's path, firing spot and state. */
  readonly ai: boolean;
  /** `?nav=on` tints the cells enemies may not drive on. */
  readonly nav: boolean;
  /** Screen shake (M6-1b); `?shake=off` turns it off. */
  readonly shake: boolean;
  /** The summary's "Performance" table while playtesting (P23); `?perf=off` hides it. */
  readonly perf: boolean;
  /** Bloom (M6-5); `?bloom=off` for comparing and the performance check. */
  readonly bloom: boolean;
  /** Highest pixel density to render at (`?res=1|1.5|2`, default 1.5): fewer pixels, more fps. */
  readonly res: number;
  /** How tanks show through cover (M6-7b): `flat` (default, Brendan's pick), `outline`, or `off`. */
  readonly silhouette: SilhouetteStyle;
  /** `?body=`: the downloaded model (the default since soldier models M3b), soldiers built in code (`shapes`), or both side by side (M2). */
  readonly body: SoldierBodies;
  /** Soldiers shot or burned dead fall as ragdolls (Jolt Physics, ragdoll plan R1b; on by default since 2026-12-24); `?ragdoll=off`: every death as keyframed. */
  readonly ragdoll: boolean;
  /** Controller aim assist (M5-8); `?assist=off` to compare. */
  readonly assist: boolean;
  /** Sun shadows (M6-7a); `?shadows=off` for the performance check. */
  readonly shadows: boolean;
  /** `?quality=low` (slower Macs): resolution, shadows, bloom and ragdolls default to their cheapest; each still set on its own wins. */
  readonly quality: Quality;
  /** The battle behind the main menu (menu battle plan); `?battle=off`: a still scene. */
  readonly battle: boolean;
  /** Hit-stop on the player's kills (M6-1b, plan D7); `?hitstop=off` to compare. */
  readonly hitstop: boolean;
  /** Problems with the URL (unknown names or values), for the console. Defaults are used instead. */
  readonly warnings: readonly string[];
}

export type GameModeName = 'waves' | 'sandbox' | 'rooms' | 'campaign';

/** Brendan's pick after trying all three in play (M2 close). */
const DEFAULT_PAD_SCHEME: PadSchemeName = 'triggers';

/** One URL option, described for the dev panel (`ui/DevPanel`). Values are URL strings. */
export type DebugParamSpec =
  | {
      readonly name: string;
      readonly label: string;
      readonly group: DebugParamGroup;
      readonly kind: 'toggle';
      /** The value when the option isn't in the URL. */
      readonly default: 'on' | 'off';
      readonly help: string;
    }
  | {
      readonly name: string;
      readonly label: string;
      readonly group: DebugParamGroup;
      readonly kind: 'choice';
      /** Allowed values; `''` means "not set" (the default behavior). */
      readonly options: readonly string[];
      /** What the panel calls an option, where its URL value alone would be unclear. */
      readonly optionLabels?: Readonly<Record<string, string>>;
      readonly default: string;
      readonly help: string;
    }
  | {
      readonly name: string;
      readonly label: string;
      readonly group: DebugParamGroup;
      readonly kind: 'text';
      readonly default: '';
      readonly placeholder: string;
      readonly help: string;
    };

export type DebugParamGroup = 'Game' | 'Feel' | 'Debug views' | 'Camera and controls';

/**
 * Every URL option, in one list: the dev panel is built from it and the parser
 * accepts exactly these names (a test keeps them in step). Add new options here.
 */
const CAMPAIGN_DOORS: readonly CampaignDoors[] = ['shut', 'open'];

export const DEBUG_PARAM_SPECS: readonly DebugParamSpec[] = [
  {
    name: 'mode',
    label: 'Mode',
    group: 'Game',
    kind: 'choice',
    options: ['waves', 'rooms', 'campaign', 'sandbox'],
    default: 'waves',
    help: 'Wave run, a floor of connected rooms (after Robokill), the campaign (big rooms of five waves each, co-op too), or the test scene (sandbox)',
  },
  {
    name: 'doors',
    label: 'Campaign doors',
    group: 'Game',
    kind: 'choice',
    options: CAMPAIGN_DOORS,
    default: 'shut',
    help: 'Campaign only: shut, room after room; open, the rooms you hold stay open to the fight',
  },
  {
    name: 'wave',
    label: 'Start at wave',
    group: 'Game',
    kind: 'choice',
    options: ['1', '2', '3', '4', '5'],
    default: '1',
    help: 'Waves only',
  },
  {
    name: 'look',
    label: 'Look',
    group: 'Game',
    kind: 'choice',
    options: LOOKS,
    default: 'game',
    help: 'Plastic toys on a bedroom floor: classic in one color a side, modern painted',
  },
  {
    name: 'map',
    label: 'Wave map',
    group: 'Game',
    kind: 'choice',
    options: ['generated', ...WAVE_MAP_NAMES],
    default: 'generated',
    help: 'Waves only: a room from the room sketcher, or cover generated each run',
  },
  {
    name: 'arsenal',
    label: 'Playground',
    group: 'Game',
    kind: 'toggle',
    default: 'off',
    help: 'Post-slice content: weapon picker (L), every weapon and deployable, the walker',
  },
  {
    name: 'chassis',
    label: 'Player vehicle',
    group: 'Game',
    kind: 'choice',
    options: CHASSIS,
    optionLabels: { tank: 'player tank', soldier: 'on foot' },
    default: 'tank',
    help: "Light, heavy, scout: the enemies' own; on foot: 1–4 pick a weapon (sandbox only). Walker: needs Playground",
  },
  {
    name: 'seed',
    label: 'Seed',
    group: 'Game',
    kind: 'text',
    default: '',
    placeholder: 'new each run',
    help: 'Pin a run to replay it',
  },
  {
    name: 'enemies',
    label: 'Sandbox enemies',
    group: 'Game',
    kind: 'choice',
    options: ['0', '1', '2', '3'],
    default: '1',
    help: 'Sandbox only: hunters from the gates',
  },
  {
    name: 'infantry',
    label: 'Sandbox squads',
    group: 'Game',
    kind: 'choice',
    options: ['0', '1', '2', '3'],
    default: '0',
    help: 'Sandbox only, prototype: soldiers on foot, from the side gates',
  },
  {
    name: 'squad',
    label: 'Squad kind',
    group: 'Game',
    kind: 'choice',
    options: Object.keys(SQUADS),
    default: 'rifles',
    help: 'What the sandbox squads carry',
  },
  {
    name: 'dummies',
    label: 'Dummies',
    group: 'Game',
    kind: 'choice',
    options: [...DUMMY_KINDS],
    default: 'off',
    help: 'Sandbox only, each back 2 s after it dies. on: every kind of enemy vehicle, front, side and rear. soldiers: every kind of soldier in the open, beside a pillar and in front of a wall, to watch them die (with Hunting tanks 0, and the arsenal for weapons)',
  },
  {
    name: 'coop',
    label: 'Co-op',
    group: 'Game',
    kind: 'choice',
    options: [...COOP_MODES],
    default: 'off',
    help: 'Two players over wifi: run npm run dev -- --host, both open its address with the same choice. on: lockstep, both games tick together. host: the first page in runs the game and the other follows it (if lockstep stutters). Wave runs only',
  },
  {
    name: 'room',
    label: 'Co-op room',
    group: 'Game',
    kind: 'text',
    default: '',
    placeholder: 'none',
    help: 'Hosted site only: the room code to play co-op in. Set by Multiplayer → Host or Join on the main menu',
  },
  {
    name: 'invincible',
    label: 'Invincible',
    group: 'Game',
    kind: 'toggle',
    default: 'off',
    help: 'Every mode: you take hits but never drop below 1 armor, so you are never destroyed',
  },
  {
    name: 'respawn',
    label: 'Respawn player',
    group: 'Game',
    kind: 'toggle',
    default: 'on',
    help: 'Sandbox only: your tank comes back 2 s after it is destroyed, same weapons',
  },
  {
    name: 'allies',
    label: 'Allies',
    group: 'Game',
    kind: 'toggle',
    default: 'on',
    help: 'Wave runs: a computer light tank and rifle squad fight on your side; destroyed, back at the next checkpoint',
  },
  {
    name: 'wrecks',
    label: 'Wrecks',
    group: 'Game',
    kind: 'toggle',
    default: 'on',
    help: 'Destroyed tanks and Humvees leave wrecks: cover that shots wear down (12 at most); off, they vanish',
  },
  {
    name: 'armor',
    label: 'Armor face rule',
    group: 'Game',
    kind: 'choice',
    options: ['', 'struck', 'direction'],
    default: '',
    help: "Blank = each tank's own (struck)",
  },
  {
    name: 'shake',
    label: 'Screen shake',
    group: 'Feel',
    kind: 'toggle',
    default: 'on',
    help: 'Camera shake on hits and kills',
  },
  {
    name: 'hitstop',
    label: 'Hit-stop',
    group: 'Feel',
    kind: 'toggle',
    default: 'on',
    help: '60 ms freeze on your kills',
  },
  {
    name: 'assist',
    label: 'Aim assist',
    group: 'Feel',
    kind: 'toggle',
    default: 'on',
    help: "Pulls a controller's aim to enemies, and locks lobbed weapons onto them in the chase view",
  },
  {
    name: 'quality',
    label: 'Quality',
    group: 'Feel',
    kind: 'choice',
    options: ['full', 'low'],
    default: 'full',
    help: 'Low, for slower Macs: render resolution 1, no shadows, no bloom, no ragdolls. Any of those four set below wins over it',
  },
  {
    name: 'shadows',
    label: 'Shadows',
    group: 'Feel',
    kind: 'toggle',
    default: 'on',
    help: 'Sun shadows',
  },
  {
    name: 'battle',
    label: 'Menu battle',
    group: 'Feel',
    kind: 'toggle',
    default: 'on',
    help: 'Two computer sides fighting behind the main menu. On low quality it holds still',
  },
  {
    name: 'bloom',
    label: 'Bloom',
    group: 'Feel',
    kind: 'toggle',
    default: 'on',
    help: 'Glow on bright things',
  },
  {
    name: 'res',
    label: 'Render resolution',
    group: 'Feel',
    kind: 'choice',
    options: ['1.5', '1', '2'],
    default: '1.5',
    help: 'Pixel density cap: lower is faster, 2 is full Retina',
  },
  {
    name: 'silhouette',
    label: 'Silhouettes through cover',
    group: 'Feel',
    kind: 'choice',
    options: ['flat', 'outline', 'off'],
    default: 'flat',
    help: 'You always; enemies only while you can see them',
  },
  {
    name: 'body',
    label: 'Soldier body',
    group: 'Feel',
    kind: 'choice',
    options: [...SOLDIER_BODIES],
    default: 'model',
    help: 'Soldiers built in code, the downloaded model (textured, the default), or both: every other soldier',
  },
  {
    name: 'ragdoll',
    label: 'Ragdoll deaths',
    group: 'Feel',
    kind: 'toggle',
    default: 'on',
    help: 'Soldiers shot dead go limp into physics (Jolt); burning ones run alight first; other deaths as before',
  },
  {
    name: 'fog',
    label: 'Fog of war',
    group: 'Feel',
    kind: 'toggle',
    default: 'off',
    help: 'Overhead view: hides enemies nobody on your side can see, under a haze. The playtest panel switches it without a reload',
  },
  {
    name: 'hp',
    label: 'Health bars + damage numbers',
    group: 'Debug views',
    kind: 'toggle',
    default: 'on',
    help: 'Damage numbers; an enemy health bar for 2 s after each hit',
  },
  {
    name: 'ai',
    label: 'AI paths and states',
    group: 'Debug views',
    kind: 'toggle',
    default: 'off',
    help: 'Enemy paths, firing spots, state labels',
  },
  {
    name: 'nav',
    label: 'Nav grid',
    group: 'Debug views',
    kind: 'toggle',
    default: 'off',
    help: "Tints cells enemies can't drive on",
  },
  {
    name: 'grid',
    label: 'Floor grid',
    group: 'Debug views',
    kind: 'toggle',
    default: 'off',
    help: '2 u grid, to judge distance and speed',
  },
  {
    name: 'interp',
    label: 'Interpolation',
    group: 'Debug views',
    kind: 'toggle',
    default: 'on',
    help: 'Off draws raw 60 Hz ticks',
  },
  {
    name: 'perf',
    label: 'Performance on summary',
    group: 'Debug views',
    kind: 'toggle',
    default: 'on',
    help: "The run's lowest fps and worst frame, after it ends",
  },
  {
    name: 'fps',
    label: 'Frame rate cap',
    group: 'Debug views',
    kind: 'choice',
    options: ['', '20', '30', '60'],
    default: '',
    help: 'Mimic a slow machine (blank = no cap)',
  },
  {
    name: 'cam',
    label: 'Camera',
    group: 'Camera and controls',
    kind: 'choice',
    options: ['slice', 'proto'],
    default: 'slice',
    help: "Slice framing or the prototype's",
  },
  {
    name: 'view',
    label: 'View',
    group: 'Camera and controls',
    kind: 'choice',
    options: ['top', 'chase', 'first'],
    optionLabels: { top: 'overhead', chase: 'from behind', first: 'first person' },
    default: 'chase',
    help: 'V switches between overhead and chase, and first person on foot. Trackpad or arrows look, WASD drives',
  },
  {
    name: 'pad',
    label: 'Pad scheme',
    group: 'Camera and controls',
    kind: 'choice',
    options: ['triggers', 'tank', 'direct'],
    default: 'triggers',
    help: 'Xbox driving controls',
  },
  {
    name: 'touch',
    label: 'Touch controls',
    group: 'Camera and controls',
    kind: 'choice',
    options: [...TOUCH_MODES],
    default: 'auto',
    help: 'The phone version: on-screen stick and buttons, and the small layout. auto: on phones and tablets',
  },
];

function isCampaignDoors(value: string): value is CampaignDoors {
  return (CAMPAIGN_DOORS as readonly string[]).includes(value);
}

const KNOWN = DEBUG_PARAM_SPECS.map((spec) => spec.name);
const MODES: readonly GameModeName[] = ['waves', 'sandbox', 'rooms', 'campaign'];
/** Must match the number of waves in `defs/waves.ts` (a test checks). */
export const MAX_WAVE = 5;
const DEFAULT_ENEMIES = 1;
const MAX_ENEMIES = 3;
const FACE_RULES: readonly FaceRule[] = ['direction', 'struck'];
const ON_OFF = ['on', 'off'];

/** The quality presets (`?quality=`). */
export type Quality = 'full' | 'low';
const QUALITIES: readonly Quality[] = ['full', 'low'];
/** Low quality's pixel density: one pixel per screen point, under half the default's pixels. */
const LOW_RES = 1;

function isQuality(value: string): value is Quality {
  return (QUALITIES as readonly string[]).includes(value);
}

/**
 * Parses the query string. Invalid values fall back to defaults rather than
 * breaking startup, but are reported in `warnings` so a typo isn't silent.
 */
export function readDebugParams(search: string): DebugParams {
  const params = new URLSearchParams(search);
  const warnings: string[] = [];
  const warn = (name: string, value: string, expected: string): void => {
    const hint = value.includes('?') ? ' (separate parameters with &, not ?)' : '';
    warnings.push(`Ignoring ?${name}=${value}: expected ${expected}${hint}`);
  };

  for (const name of params.keys()) {
    if (!KNOWN.includes(name)) {
      warnings.push(`Unknown debug parameter "${name}" (known: ${KNOWN.join(', ')})`);
    }
  }

  const fpsText = params.get('fps');
  const fps = Number(fpsText);
  const fpsValid = fpsText !== null && Number.isFinite(fps) && fps > 0;
  if (fpsText !== null && !fpsValid) {
    warn('fps', fpsText, 'a positive number');
  }

  const pad = params.get('pad');
  const padValid = pad !== null && isPadSchemeName(pad);
  if (pad !== null && !padValid) {
    warn('pad', pad, Object.keys(PAD_SCHEMES).join(' | '));
  }

  const qualityText = params.get('quality');
  const qualityValid = qualityText !== null && isQuality(qualityText);
  if (qualityText !== null && !qualityValid) {
    warn('quality', qualityText, QUALITIES.join(' | '));
  }
  const low = qualityText === 'low';
  /** A render option that low quality turns off, unless the URL sets it itself. */
  const onUnlessLow = (name: string): boolean => {
    const value = params.get(name);
    return value === null ? !low : value !== 'off';
  };

  const resText = params.get('res');
  const resValid = resText !== null && RESOLUTIONS.includes(resText);
  if (resText !== null && !resValid) {
    warn('res', resText, RESOLUTIONS.join(' | '));
  }

  const silhouette = params.get('silhouette');
  const silhouetteValid = silhouette !== null && isSilhouetteStyle(silhouette);
  if (silhouette !== null && !silhouetteValid) {
    warn('silhouette', silhouette, SILHOUETTE_STYLES.join(' | '));
  }

  const doors = params.get('doors');
  const doorsValid = doors !== null && isCampaignDoors(doors);
  if (doors !== null && !doorsValid) {
    warn('doors', doors, CAMPAIGN_DOORS.join(' | '));
  }

  const cam = params.get('cam');
  const camValid = cam !== null && isCameraPresetName(cam);
  const look = params.get('look');
  const lookValid = look !== null && isLook(look);
  if (look !== null && !lookValid) {
    warn('look', look, LOOKS.join(' | '));
  }
  if (cam !== null && !camValid) {
    warn('cam', cam, Object.keys(CAMERA_PRESETS).join(' | '));
  }

  const view = params.get('view');
  const viewValid = view !== null && isViewMode(view);
  if (view !== null && !viewValid) {
    warn('view', view, VIEW_MODES.join(' | '));
  }

  const touch = params.get('touch');
  const touchValid = touch !== null && isTouchMode(touch);
  if (touch !== null && !touchValid) {
    warn('touch', touch, TOUCH_MODES.join(' | '));
  }

  const armor = params.get('armor');
  const armorValid = armor !== null && isFaceRule(armor);
  if (armor !== null && !armorValid) {
    warn('armor', armor, FACE_RULES.join(' | '));
  }

  const enemiesText = params.get('enemies');
  const enemies = Number(enemiesText);
  const enemiesValid =
    enemiesText !== null && Number.isInteger(enemies) && enemies >= 0 && enemies <= MAX_ENEMIES;
  if (enemiesText !== null && !enemiesValid) {
    warn('enemies', enemiesText, `a whole number 0–${MAX_ENEMIES}`);
  }

  const infantryText = params.get('infantry');
  const infantry = Number(infantryText);
  const infantryValid =
    infantryText !== null && Number.isInteger(infantry) && infantry >= 0 && infantry <= MAX_ENEMIES;
  if (infantryText !== null && !infantryValid) {
    warn('infantry', infantryText, `a whole number 0–${MAX_ENEMIES}`);
  }

  const map = params.get('map');
  const mapName = WAVE_MAP_NAMES.find((name) => name === map);
  if (map !== null && map !== 'generated' && mapName === undefined) {
    warn('map', map, ['generated', ...WAVE_MAP_NAMES].join(' | '));
  }

  const squad = params.get('squad');
  const squadValid = squad !== null && isSquadKind(squad);
  if (squad !== null && !squadValid) {
    warn('squad', squad, Object.keys(SQUADS).join(' | '));
  }

  const coop = params.get('coop');
  const coopValid = coop !== null && isCoopMode(coop);
  if (coop !== null && !coopValid) {
    warn('coop', coop, COOP_MODES.join(' | '));
  }
  const dummies = params.get('dummies');
  const dummiesValid = dummies !== null && isDummyKind(dummies);
  if (dummies !== null && !dummiesValid) {
    warn('dummies', dummies, DUMMY_KINDS.join(' | '));
  }

  const body = params.get('body');
  const bodyValid = body !== null && isSoldierBodies(body);
  if (body !== null && !bodyValid) {
    warn('body', body, SOLDIER_BODIES.join(' | '));
  }

  const mode = params.get('mode');
  const modeValid = mode !== null && isGameModeName(mode);
  if (mode !== null && !modeValid) {
    warn('mode', mode, MODES.join(' | '));
  }

  const chassis = params.get('chassis');
  const chassisValid = chassis !== null && isChassisName(chassis);
  if (chassis !== null && !chassisValid) {
    warn('chassis', chassis, CHASSIS.join(' | '));
  }

  const arsenal = params.get('arsenal') === 'on';
  const needsArsenal = chassis === 'walker' && !arsenal;
  if (needsArsenal) {
    warnings.push('Ignoring ?chassis=walker: the walker needs ?arsenal=on (the playground)');
  }
  const needsSandbox = chassisValid && SANDBOX_CHASSIS.includes(chassis) && mode !== 'sandbox';
  if (needsSandbox) {
    warnings.push(`Ignoring ?chassis=${chassis}: it needs ?mode=sandbox`);
  }

  const waveText = params.get('wave');
  const wave = Number(waveText);
  const waveValid = waveText !== null && Number.isInteger(wave) && wave >= 1 && wave <= MAX_WAVE;
  if (waveText !== null && !waveValid) {
    warn('wave', waveText, `a whole number 1–${MAX_WAVE}`);
  }

  const roomText = params.get('room');
  const room = roomText === null ? undefined : readCode(roomText);
  if (roomText !== null && (room === undefined || !isCode(room))) {
    warn('room', roomText, 'a 6-character room code');
  }

  const seedText = params.get('seed');
  const seed = Number(seedText);
  const seedValid = seedText !== null && Number.isInteger(seed) && seed >= 0;
  if (seedText !== null && !seedValid) {
    warn('seed', seedText, 'a whole number ≥ 0');
  }

  for (const name of [
    'arsenal',
    'interp',
    'grid',
    'hp',
    'fog',
    'respawn',
    'invincible',
    'wrecks',
    'allies',
    'ai',
    'nav',
    'perf',
    'shake',
    'hitstop',
    'shadows',
    'assist',
    'bloom',
    'ragdoll',
    'battle',
  ]) {
    const value = params.get(name);
    if (value !== null && !ON_OFF.includes(value)) {
      warn(name, value, 'on | off');
    }
  }

  return {
    fps: fpsValid ? fps : undefined,
    interpolate: params.get('interp') !== 'off',
    pad: padValid ? pad : DEFAULT_PAD_SCHEME,
    grid: params.get('grid') === 'on',
    cam: camValid ? cam : 'slice',
    look: lookValid ? look : 'game',
    view: viewValid ? view : 'chase',
    touch: touchValid ? touch : 'auto',
    armor: armorValid ? armor : undefined,
    hp: params.get('hp') !== 'off',
    fog: params.get('fog') === 'on',
    mode: modeValid ? mode : 'waves',
    doors: doorsValid ? doors : 'shut',
    wave: waveValid ? wave : 1,
    arsenal,
    chassis: chassisValid && !needsArsenal && !needsSandbox ? chassis : 'tank',
    seed: seedValid ? seed : undefined,
    enemies: enemiesValid ? enemies : DEFAULT_ENEMIES,
    infantry: infantryValid ? infantry : 0,
    squad: squadValid ? squad : 'rifles',
    map: mapName,
    dummies: dummiesValid ? dummies : 'off',
    respawn: params.get('respawn') !== 'off',
    invincible: params.get('invincible') === 'on',
    coop: coopValid ? coop : 'off',
    room: room !== undefined && isCode(room) ? room : undefined,
    wrecks: params.get('wrecks') !== 'off',
    allies: params.get('allies') !== 'off',
    ai: params.get('ai') === 'on',
    nav: params.get('nav') === 'on',
    perf: params.get('perf') !== 'off',
    shake: params.get('shake') !== 'off',
    hitstop: params.get('hitstop') !== 'off',
    shadows: onUnlessLow('shadows'),
    quality: low ? 'low' : 'full',
    battle: params.get('battle') !== 'off',
    assist: params.get('assist') !== 'off',
    bloom: onUnlessLow('bloom'),
    silhouette: silhouetteValid ? silhouette : 'flat',
    body: bodyValid ? body : 'model',
    ragdoll: onUnlessLow('ragdoll'),
    res: resValid ? Number(resText) : low ? LOW_RES : DEFAULT_RES,
    warnings,
  };
}

/** Own keys only: `in` would also accept inherited names like `toString`. */
function isPadSchemeName(value: string): value is PadSchemeName {
  return Object.hasOwn(PAD_SCHEMES, value);
}

function isCameraPresetName(value: string): value is CameraPresetName {
  return Object.hasOwn(CAMERA_PRESETS, value);
}

const VIEW_MODES: readonly ViewMode[] = ['top', 'chase', 'first'];

function isTouchMode(value: string): value is TouchMode {
  return (TOUCH_MODES as readonly string[]).includes(value);
}

function isViewMode(value: string): value is ViewMode {
  return (VIEW_MODES as readonly string[]).includes(value);
}

function isFaceRule(value: string): value is FaceRule {
  return (FACE_RULES as readonly string[]).includes(value);
}

function isGameModeName(value: string): value is GameModeName {
  return (MODES as readonly string[]).includes(value);
}

function isChassisName(value: string): value is ChassisName {
  return (CHASSIS as readonly string[]).includes(value);
}

const SILHOUETTE_STYLES: readonly SilhouetteStyle[] = ['outline', 'flat', 'off'];

function isSilhouetteStyle(value: string): value is SilhouetteStyle {
  return (SILHOUETTE_STYLES as readonly string[]).includes(value);
}

const RESOLUTIONS: readonly string[] = ['1', '1.5', '2'];
/** Default render density cap (M7 quick wins): sharp, at ~56 % of full Retina's pixels. */
const DEFAULT_RES = 1.5;
