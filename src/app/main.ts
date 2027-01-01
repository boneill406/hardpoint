import { FireLatch } from '../input/FireLatch';
import { blastRadius } from './blastRadius';
import { weakestFirst } from './weakestFirst';
import { GamepadDevice } from '../input/GamepadDevice';
import {
  AIM_ASSIST,
  LOB_AIM,
  LOOK_AIM,
  PAD_RANGE,
  VIEW_KEY,
  KIT_KEYS,
  PAD_SCHEMES,
  type PadScheme,
  WALKER_PAD_SCHEME,
} from '../input/bindings';
import { aimAssistTurn, assistTarget, type AssistTarget } from '../input/aimAssist';
import { LobAim, type LobAimed } from '../input/LobAim';
import { LookAim, type RangeLimits } from '../input/LookAim';
import { moveFacing } from '../input/moveFacing';
import { PadRange } from '../input/PadRange';
import { padButtonName } from '../input/padButtonName';
import type { DriveIntent, PlayerIntent } from '../input/PlayerIntent';
import { InputGate } from '../input/InputGate';
import { InputManager } from '../input/InputManager';
import { intentToCommand } from '../input/intentToCommand';
import { KeyboardMouseDevice } from '../input/KeyboardMouseDevice';
import { MenuInput } from '../input/MenuInput';
import type { MenuAction } from '../input/menuMapping';
import { TouchDevice } from '../input/TouchDevice';
import { groundRange } from '../render/camera/groundRange';
import { rigFor, type LookRig, type ViewMode } from '../render/camera/lookPose';
import type { LandingSpot } from '../render/vfx/LandingMark';
import { SOLDIER_KITS, SOLDIER_WEAPONS } from '../sim/defs/playerSoldier';
import type { SoldierKit } from '../sim/vehicles/InfantryDef';
import { kitRefit, nextView } from './onFoot';
import { CAMERA_PRESETS } from '../render/camera/SliceCamera';
import { Renderer } from '../render/Renderer';
import { Arena } from '../sim/arena/Arena';
import { lerpAngle } from '../sim/core/angles';
import { FixedClock } from '../sim/core/FixedClock';
import type { Transform } from '../sim/core/Transform';
import { Vec2 } from '../sim/core/Vec2';
import type { EntityId } from '../sim/core/Entity';
import { aimLinePlan, arcPoints, rangedAimPoint, type FloorBounds } from './padAim';
import type { WeaponMount } from '../sim/combat/WeaponMount';
import type { Livery, VehicleDef, WeaponSlot } from '../sim/vehicles/VehicleDef';
import { SLICE_ARENA } from '../sim/defs/arenas';
import { SLICE_WAVES } from '../sim/defs/waves';
import { playerVehicleById, STARTING_VEHICLE } from '../sim/defs/playerVehicles';
import { WEAPONS } from '../sim/defs/weapons';
import type { SimDebugAction } from '../sim/core/SimDebugAction';
import { Vehicle } from '../sim/vehicles/Vehicle';
import { IDLE_COMMAND, type PlayerId } from '../sim/vehicles/VehicleCommand';
import { amountLabel } from '../ui/amountLabel';
import { Banner } from '../ui/Banner';
import { AimLine, type AimLineShape, type AimPath } from '../ui/AimLine';
import type { ScreenXY } from '../ui/edgeArrow';
import { clipToView } from '../ui/clipToView';
import { Crosshair } from '../ui/Crosshair';
import { crosshairGauges } from '../ui/crosshairGauges';
import { CrosshairEditor } from '../ui/CrosshairEditor';
import { CrosshairPanel } from '../ui/CrosshairPanel';
import { parseStyle, serializeStyle, type CrosshairStyle } from '../ui/crosshairStyle';
import { hudState } from '../ui/hudState';
import { FpsCounter } from '../ui/FpsCounter';
import { DevPanel } from '../ui/DevPanel';
import { Hud } from '../ui/Hud';
import { SteerDot } from '../ui/SteerDot';
import { HullCompass } from '../ui/HullCompass';
import { TestPanel } from '../ui/TestPanel';
import { setLook } from '../render/toy/toyLook';
import { placedSpawn, TEST_SPAWNS, testPanelAction } from './testPanelActions';
import { PLAYTEST_LINKS } from './playtestLinks';
import { CoopLink } from './coop/CoopLink';
import { COOP_SEATS } from './coop/CoopLink';
import { checkRoom, createRoom, relayBase, roomLink } from './coop/hostedRooms';
import { CoopPlay } from './coop/CoopPlay';
import { thisBuild } from './coop/buildStamp';
import { appVersion, askLiveBuild, versionLine } from './siteVersion';
import { CoopStatus } from '../ui/CoopStatus';
import { teamRows } from '../ui/teamHud';
import { KillBoard, type KillBoardRow } from '../ui/KillBoard';
import { CardPick } from '../ui/CardPick';
import { CheckpointPrompt } from '../ui/CheckpointPrompt';
import { KILL_BOARD_KEY, TOUCH_ASSIST } from '../input/bindings';
import { Toast } from '../ui/Toast';
import { TouchControls, type TouchWeapon } from '../ui/TouchControls';
import { applyPhoneLayout } from '../ui/phoneLayout';
import { inSafariTab, usesTouch } from './touchScreen';
import { WakeLock } from './WakeLock';
import { WeaponPicker, type WeaponOption } from '../ui/WeaponPicker';
import {
  MenuScreen,
  type MenuContent,
  type MenuPicture,
  type MenuTable,
  type MenuValue,
} from '../ui/MenuScreen';
import { RoomMap } from '../ui/RoomMap';
import { runHudState, type RunStatus } from '../ui/waveHud';
import { DEBUG_PARAM_SPECS, readDebugParams, type DebugParams } from './debugParams';
import { currentDevValues, devQuery } from './devQuery';
import { GameFlow, type FlowState } from './GameFlow';
import { GameSession } from './GameSession';
import {
  carriedBy,
  fittedWith,
  picksByHardpoint,
  refitsFor,
  refitsForChoice,
  keptLoadout,
  shownWeapons,
  slotsOn,
  blockedSlots,
  type WeaponChoice,
} from './weaponChoice';
import { HitStop } from './HitStop';
import { starsLine, summaryItems } from './progressMenus';
import { boostById } from '../sim/defs/boosts';
import { PauseMenus, type LiveSetting, type PauseAction } from './pauseMenus';
import { TitleMenus, type Multiplayer, type TitleAction } from './titleMenus';
import { mapPreview } from '../ui/mapPreview';
import { parseSettings, serializeSettings, SETTINGS_KEY, withSettings } from './settings';
import {
  boostCount,
  buy,
  buyBoost,
  buyLivery,
  buyVehicle,
  ownedLivery,
  ownsVehicle,
  earn,
  hasUnlocked,
  heldBoosts,
  spendBoost,
  parseUnlocks,
  serializeUnlocks,
  starsFor,
  unlockedWeapons,
  UNLOCKS_KEY,
  type Unlocks,
} from './unlocks';
import { loadSoldierModels } from '../render/views/infantry/soldierModel';
import { MenuBattle } from './MenuBattle';
import {
  GARAGE_KEY,
  parseGarage,
  serializeGarage,
  withLivery,
  withLoadout,
  type Garage,
} from './garage';
import { GarageMenus, type GarageAction, type GarageTab } from './GarageMenus';
import { GARAGE_PAGE_KEY, parseTryOut, TRYING_KEY, tryQuery, type TryOut } from './tryOut';
import { decalPicture } from '../ui/decalPicture';
import { wearing } from '../sim/defs/liveries';
import { boostIcon } from '../ui/boostIcons';
import { MenuCamera } from '../render/camera/MenuCamera';
import { Fade } from '../ui/Fade';
import { MatchTally } from './MatchTally';
import {
  addTotals,
  matchTotals,
  parseStats,
  PLAYGROUND_STATS_KEY,
  serializeStats,
  STATS_KEY,
} from './PlayerStats';
import {
  challengeLine,
  challengesContent,
  settleChallenges,
  type ChallengeFacts,
} from './challenges';
import { bestOf, parseRecords, RECORDS_KEY, withRun, type RunForRecords } from './records';
import { WAVE_MAP_NAMES, WAVE_MAPS } from '../sim/defs/waveMaps';
import { playerStatsContent, type StatsLook } from './playerStatsMenu';
import { vehicleLabel, vehicleNamed } from './knownVehicles';
import { playerVehicle } from './playerVehicle';
import { RunPerformance, type PerformanceSummary } from './RunPerformance';
import {
  formatAccuracy,
  formatDeployable,
  formatRunTime,
  YOURSELF,
  type RunStats,
  type RunStatsSummary,
} from './RunStats';

/**
 * Application entry point. Wires input, simulation and rendering together and
 * owns the frame loop: each animation frame runs 0..n fixed ticks (only while
 * the `GameFlow` says the game is running), delivers their events, then
 * renders between the last two ticks. Menus, pause and restart (M5-4) live
 * here; each run's simulation lives in a `GameSession`.
 */

/** Hit-stop on the player's kills (GDD §8: ~60 ms). */
const HIT_STOP_SECONDS = 0.06;

/** How often (s of play) a match is added to the saved player stats: what a crash would lose (L6). */
const STATS_SAVE_SECONDS = 10;

/** With no aim point yet, the barrel dot sits this far out (u), like stick aim. */
const STICK_AIM_REACH = 8;

/** The controller crosshair's aim line (M5-8): its thickness (u, a shell's), and the height it's drawn at (u, where shells fly). */
const CROSSHAIR_RAY_RADIUS = 0.07;
const CROSSHAIR_HEIGHT = 0.87;
/** Where the crosshair's look (P8 editor) is saved in localStorage. */
const CROSSHAIR_KEY = 'hardpoint.crosshair';
/** Whether the crosshair editor's fold-out was left open (P9). */
const CROSSHAIR_EDITOR_OPEN_KEY = 'hardpoint.crosshairEditorOpen';
/** Your own default crosshair ("Set as default", P12), if you have set one. */
const CROSSHAIR_DEFAULT_KEY = 'hardpoint.crosshairDefault';

function savedDefault(): CrosshairStyle | undefined {
  const text = localStorage.getItem(CROSSHAIR_DEFAULT_KEY);
  return text === null ? undefined : parseStyle(text);
}
/** Inset (px) from the screen edge where an off-screen controller crosshair stops. */
const CROSSHAIR_EDGE_MARGIN = 24;
/** Seconds the pad range ("10 u") shows beside the crosshair after the D-pad changes it (P6). */
const RANGE_LABEL_SECONDS = 1.2;
/** The HUD panel fades while the player's tank is within this many px of it (measured at this height, u). */
const HUD_TANK_REACH = 45;
const HUD_TANK_HEIGHT = 0.6;
/** How far short of the crosshair (u) a hit must be to count as an obstacle on the aim line. */
const OBSTACLE_SLACK = 0.6;
/** Weapon def fields that mean it places something rather than shooting: no aim line. */
const PLACES = ['deploy', 'sentry', 'barricade', 'smoke'] as const;
/** Each trigger's key or button with the mouse (`KEYBOARD_BINDINGS`: left click, right click, E), for aim line tags. */
const MOUSE_FIRE_TAG = { primary: 'LMB', secondary: 'RMB', utility: 'E' } as const satisfies Record<
  WeaponSlot,
  string
>;
/** What you aim with. */
type AimDevice = 'pad' | 'mouse' | 'touch';
/** Each trigger's button in a pad scheme. */
const FIRE_BUTTON = {
  primary: 'firePrimary',
  secondary: 'fireSecondary',
  utility: 'fireUtility',
} as const satisfies Record<WeaponSlot, string>;
/** No arena (never in play): nothing clips the pad aim. */
const UNBOUNDED_FLOOR: FloorBounds = { halfWidth: 1e6, halfDepth: 1e6 };

/** Chase and first person: how far out (u) the crosshair sits for guns that fire straight. */
const LOOK_REACH = 26;
/** Lob range with nothing lobbed fitted: unused, but a sane aim distance. */
const NO_LOB: RangeLimits = { min: 12, max: 12 };
const VIEW_LABEL: Readonly<Record<ViewMode, string>> = {
  top: 'Overhead view',
  chase: 'Chase view: trackpad or arrows look, up and down set lob distance',
  first: 'First person: trackpad or arrows look, up and down set lob distance',
};
/** With a pad or on a phone: no keys to name. */
const SHORT_VIEW_LABEL: Readonly<Record<ViewMode, string>> = {
  top: 'Overhead view',
  chase: 'Chase view',
  first: 'First person',
};
/** On foot, the keys too. */
const FOOT_LABEL: Readonly<Record<ViewMode, string>> = {
  top: 'Overhead view · 1–4 change weapon',
  chase: 'Over the shoulder · 1–4 change weapon',
  first: 'First person · 1–4 change weapon',
};

/** The map records and cards know generated cover by (`MapCard.id`). */
const GENERATED_MAP = 'generated';

/** The one local player in the slice. */
const PLAYER_ID: PlayerId = 1;

/** Where pause → Crosshair shows it: this share of the way down the window, clear of the menu's words. */
const CROSSHAIR_PREVIEW_HEIGHT = 0.25;
/** Co-op: a match's summary; the Garage is the lobby's. */
const COOP_SUMMARY_ITEMS = ['Restart', 'Lobby'] as const;
/** Co-op: the vehicle and weapons chosen in the lobby, kept across the reload into the match (per tab). */
const COOP_GARAGE = 'hardpoint.coopGarage';
/**
 * The boost chosen in the garage, kept across the reload into the match. Per tab and not
 * between visits, so one chosen last week isn't spent by surprise.
 */
const CHOSEN_BOOST = 'hardpoint.chosenBoost';
/** localStorage: the playground's own garage, where every weapon can be fitted. */
const PLAYGROUND_GARAGE_KEY = 'hardpoint.garage.playground';
/** Set just before the main menu's Start reloads the page: the new page starts the match at once. */
const MATCH_STARTING = 'hardpoint.matchStarting';
/** How wide (px) a map's picture is on the map browser's cards. */
const MAP_PICTURE_WIDTH = 168;
/** The mounts a loadout picks weapons for. */
const SLOTS: readonly WeaponSlot[] = ['primary', 'secondary', 'utility'];

function isSlot(tab: GarageTab): tab is WeaponSlot {
  return SLOTS.some((slot) => slot === tab);
}

/** Every weapon as the picker offers it on `vehicle`. */
function pickerOptions(vehicle: VehicleDef): WeaponOption[] {
  return Object.entries(WEAPONS).map(([id, def]) => ({
    id,
    name: def.name,
    slots: slotsOn(vehicle, def),
    blocked: blockedSlots(vehicle, def),
  }));
}

function getCanvas(): HTMLCanvasElement {
  const canvas = document.getElementById('game');
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('Missing <canvas id="game"> in index.html');
  }
  return canvas;
}

/**
 * Lets a frame through at most `fps` times per second on average (`?fps=N`).
 * Without a cap every animation frame runs.
 */
function createFrameGate(fps: number | undefined): (nowMs: number) => boolean {
  if (fps === undefined) {
    return () => true;
  }
  const intervalMs = 1000 / fps;
  let nextDueMs = 0;
  return (nowMs) => {
    if (nowMs < nextDueMs) {
      return false;
    }
    // Schedule from the previous due time to keep the average rate; resync after a long pause.
    if (nowMs - nextDueMs > intervalMs) {
      nextDueMs = nowMs;
    }
    nextDueMs += intervalMs;
    return true;
  };
}

/** Each run gets a fresh seed unless `?seed=` pins one (M5 plan D9). Randomness is fine here: this is the app, not the sim. */
/** How high (u) over the other player's tank its "P2" tag floats. */
const COOP_TAG_HEIGHT = 2.2;

/**
 * Co-op (`?coop=on`, ADR-0010) is a plain wave run in the player's tank: no
 * playground, no hit-stop (it would hold one machine's game), a seed dealt
 * by the relay. Without the dev server there is no relay, so no co-op.
 */
function coopParams(debug: DebugParams): DebugParams {
  if (debug.coop === 'off') {
    return debug;
  }
  if (!CoopLink.available()) {
    console.warn('Co-op needs the dev server (npm run dev -- --host): playing alone');
    return { ...debug, coop: 'off' };
  }
  if (CoopLink.hosted() && debug.room === undefined) {
    // The hosted site plays co-op in a room (hosting plan step 4): Multiplayer → Host or Join on the main menu.
    return { ...debug, coop: 'off' };
  }
  // Co-op plays a wave run or the campaign; rooms mode and the sandbox are one player's.
  const mode = debug.mode === 'campaign' ? 'campaign' : 'waves';
  return { ...debug, mode, hitstop: false, chassis: 'tank' };
}

/**
 * The options that change the simulation, not just the picture: in co-op both
 * pages run one game, so these must match (the pages compare them). Picture
 * options (resolution, shadows, look, view…) are each player's own.
 */
function coopRules(debug: DebugParams): Record<string, string> {
  return {
    mode: debug.mode,
    doors: debug.doors,
    wave: String(debug.wave),
    map: debug.map ?? 'generated',
    allies: String(debug.allies),
    wrecks: String(debug.wrecks),
    armor: debug.armor ?? 'per def',
    invincible: String(debug.invincible),
    playground: String(debug.arsenal),
  };
}

function seedFor(debug: DebugParams): number {
  return debug.seed ?? Math.floor(Math.random() * 2 ** 31);
}

function logDebug(debug: DebugParams): void {
  console.info(
    `Debug: fps cap ${debug.fps ?? 'off'}, interpolation ${debug.interpolate ? 'on' : 'off'}, pad scheme ${debug.pad}, grid ${debug.grid ? 'on' : 'off'}, camera ${debug.cam}, armor ${debug.armor ?? 'per def'}, hp ${debug.hp ? 'on' : 'off'}, ${debug.mode === 'sandbox' ? `enemies ${debug.enemies}${debug.dummies === 'off' ? '' : ` + dummies ${debug.dummies}`}, ` : ''}ai ${debug.ai ? 'on' : 'off'}, nav ${debug.nav ? 'on' : 'off'}, mode ${debug.mode}${debug.mode === 'waves' ? ` from wave ${debug.wave}` : ''}, seed ${debug.seed ?? 'new each run'}`,
  );
  for (const warning of debug.warnings) {
    console.warn(warning);
  }
}

/** How far the run got, in its mode's terms. */
function runRows(stats: RunStatsSummary, run: RunStatus | undefined): [string, MenuValue][] {
  if (run !== undefined && 'kind' in run) {
    return run.kind === 'rooms'
      ? [
          ['Rooms cleared', `${stats.wavesCleared} / ${run.fights}`],
          // The armor the floor should cost, to compare with the damage taken (P63).
          ['Floor difficulty', `${Math.round(run.difficulty)}`],
        ]
      : [
          ['Rooms taken', `${run.conquered} / ${run.fights}`],
          ['Waves cleared', String(stats.wavesCleared)],
        ];
  }
  return [
    [
      'Waves cleared',
      run?.endless === true
        ? String(stats.wavesCleared)
        : `${stats.wavesCleared} / ${SLICE_WAVES.waves.length}`,
    ],
  ];
}

/** The summary's stats as label–value rows (GDD §9). */
function summaryRows(
  stats: RunStatsSummary,
  run: RunStatus | undefined,
  picture: (vehicle: string, note: string) => MenuPicture[],
  defOf: (vehicle: string) => VehicleDef | undefined,
): [string, MenuValue][] {
  const { defeatedBy } = stats;
  return [
    ...(defeatedBy === undefined
      ? []
      : [
          [
            'Defeated by',
            defeatedBy === YOURSELF ? YOURSELF : { pictures: picture(defeatedBy, defeatedBy) },
          ] as [string, MenuValue],
        ]),
    ...runRows(stats, run),
    ['Time', formatRunTime(stats.seconds)],
    [
      'Kills',
      {
        text: String(stats.kills),
        pictures: weakestFirst(stats.killsByVehicle, defOf).flatMap(({ vehicle, count }) =>
          picture(vehicle, `×${count}`),
        ),
        labeled: true,
      },
    ],
    ...stats.weapons.map((weapon): [string, string] => [weapon.weapon, formatAccuracy(weapon)]),
    ...stats.deployables.map((used): [string, string] => [used.weapon, formatDeployable(used)]),
    ['Damage taken', amountLabel(stats.damageTaken)],
  ];
}

/** How badly the run ever ran (P23, for playtests; `?perf=off` hides it). */
function performanceTable(summary: PerformanceSummary | undefined): MenuTable {
  const rows: [string, string][] = [
    ['Lowest fps', summary === undefined ? '—' : String(Math.round(summary.lowestFps))],
    ['Worst frame', summary === undefined ? '—' : `${summary.worstMs.toFixed(1)} ms`],
  ];
  return { heading: 'Performance', rows };
}

/** What the menus show of the stars and unlocks (campaign plan D8). */
interface MenuProgress {
  /** The title's menus as they stand (main menu, Play, a mode's match). */
  readonly title: MenuContent;
  readonly unlocks: Unlocks;
  /** The garage as it stands (asked for only when shown: it draws pictures). */
  readonly garage: () => MenuContent;
  /** A new best, and challenges done, for the summary. */
  readonly news: readonly string[];
  /** Stars this run earned, once it has ended; undefined for a run that earns none. */
  readonly earned: number | undefined;
  readonly summaryItems: readonly string[];
  /** The pause menu's screen as it stands. */
  readonly pause: MenuContent;
  /** The star booster's factor on this run's stars (1 without it). */
  readonly starFactor: number;
}

/** What the menu shows on each screen; undefined = no menu. */
function menuFor(
  state: FlowState,
  session: GameSession,
  flow: GameFlow,
  performanceShown: MenuTable | undefined,
  progress: MenuProgress,
  renderer: Renderer,
): MenuContent | undefined {
  switch (state) {
    case 'title':
      return progress.title;
    case 'garage':
      return progress.garage();
    case 'paused':
      return progress.pause;
    case 'summary': {
      const picture = (vehicle: string, note: string): MenuPicture[] => {
        const def = session.vehicleDefs.get(vehicle);
        return def === undefined
          ? []
          : [{ ...renderer.listedVehicle(def, 'insurgent'), name: vehicle, note }];
      };
      const defOf = (vehicle: string): VehicleDef | undefined => session.vehicleDefs.get(vehicle);
      const partner = session.partnerId;
      const partnerStats = session.partnerStats;
      // Co-op: a table each, yours first (both machines count both players).
      const partnerTable: MenuTable[] =
        partner === undefined || partnerStats === undefined
          ? []
          : [
              {
                heading: `Player ${partner}`,
                rows: summaryRows(partnerStats.summary(), session.status, picture, defOf),
              },
            ];
      return {
        title: flow.outcome === 'victory' ? 'VICTORY' : 'DEFEAT',
        tone: flow.outcome === 'victory' ? 'good' : 'bad',
        tables: [
          {
            ...(partner === undefined ? {} : { heading: `You (player ${session.playerId})` }),
            lead: ['Played as', { pictures: [vehiclePicture(session.playerTank.def, renderer)] }],
            rows: summaryRows(session.stats.summary(), session.status, picture, defOf),
          },
          ...partnerTable,
          ...allyTable(session, picture, defOf),
          ...(performanceShown === undefined ? [] : [performanceShown]),
        ],
        lines: [
          ...(progress.earned === undefined
            ? []
            : [starsLine(progress.earned, progress.unlocks, progress.starFactor)]),
          ...progress.news,
          `Seed ${session.seed}`,
        ],
        items: progress.summaryItems,
      };
    }
    case 'playing':
    case 'ending':
      return undefined;
  }
}

/** The summary's line for the computer allies: what they destroyed. */
function allyTable(
  session: GameSession,
  picture: (vehicle: string, note: string) => MenuPicture[],
  defOf: (vehicle: string) => VehicleDef | undefined,
): MenuTable[] {
  if (session.allyStats === undefined) {
    return [];
  }
  const { kills, killsByVehicle } = session.allyStats.summary();
  const pictures = weakestFirst(killsByVehicle, defOf).flatMap(({ vehicle, count }) =>
    picture(vehicle, `×${count}`),
  );
  return [
    { heading: 'Allies', rows: [['Kills', { text: String(kills), pictures, labeled: true }]] },
  ];
}

/** The kill board's lines: you, then in co-op the other player, then the computer allies. */
function killBoardRows(session: GameSession, renderer: Renderer): KillBoardRow[] {
  const defOf = (vehicle: string): VehicleDef | undefined => session.vehicleDefs.get(vehicle);
  const rowOf = (stats: RunStats, who: string, you: boolean): KillBoardRow => {
    const { kills, killsByVehicle } = stats.summary();
    return {
      who,
      you,
      kills,
      kinds: weakestFirst(killsByVehicle, defOf).flatMap(({ vehicle, count }) => {
        const def = defOf(vehicle);
        return def === undefined
          ? []
          : [{ ...renderer.listedVehicle(def, 'insurgent'), name: vehicle, note: `×${count}` }];
      }),
    };
  };
  const partner = session.partnerId;
  const partnerStats = session.partnerStats;
  return [
    rowOf(session.stats, partner === undefined ? 'You' : `You (P${session.playerId})`, true),
    ...(partner === undefined || partnerStats === undefined
      ? []
      : [rowOf(partnerStats, `P${partner}`, false)]),
    ...(session.allyStats === undefined ? [] : [rowOf(session.allyStats, 'Allies', false)]),
  ];
}

/** What you drove, for the summary (P70). "Player tank" would read oddly to the player. */
function vehiclePicture(def: VehicleDef, renderer: Renderer): MenuPicture {
  const name = vehicleLabel(def);
  return { ...renderer.listedVehicle(def, 'player'), name, note: name };
}

/** A boost's card: the unit that joins you, or a drawing of what it does. */
function boostPicture(id: string, renderer: Renderer): string {
  const effect = boostById(id)?.effect;
  if (effect?.kind !== 'card' || effect.card.effect.kind !== 'squad') {
    return boostIcon(id) ?? '';
  }
  const { vehicle, followers } = effect.card.effect.unit;
  return vehicle.infantry === undefined
    ? renderer.vehiclePicture(vehicle)
    : renderer.squadPicture(
        vehicle,
        (followers ?? []).map((man) => man.vehicle),
      );
}

/** The Player stats page's pictures, names and sizes. */
function statsLook(renderer: Renderer): StatsLook {
  return {
    picture: (vehicle, note, side) => {
      const def = vehicleNamed(vehicle);
      return def === undefined
        ? []
        : [{ ...renderer.listedVehicle(def, side), name: vehicleLabel(def), note }];
    },
    nameOf: (vehicle) => {
      const def = vehicleNamed(vehicle);
      return def === undefined ? vehicle : vehicleLabel(def);
    },
    weakestFirst: (kills) => weakestFirst(kills, vehicleNamed),
    sizeOf: (weapon) => Object.values(WEAPONS).find(({ name }) => name === weapon)?.size,
    maps: [
      { id: GENERATED_MAP, name: 'Generated' },
      ...WAVE_MAP_NAMES.map((id) => ({ id, name: WAVE_MAPS[id].name })),
    ],
  };
}

/** sessionStorage: why the page just left a hosted room it couldn't find, for the main menu to say. */
const ROOM_GONE = 'hardpoint.roomGone';

/** This page's query with co-op set as given (hosted rooms, hosting plan step 4): a room's lobby, or none to leave it. */
function roomQuery(room: string | undefined): string {
  const params = new URLSearchParams(window.location.search);
  if (room === undefined) {
    params.delete('coop');
    params.delete('room');
  } else {
    params.set('coop', 'host'); // over the internet the host's page runs the game (hosting plan D5)
    params.set('room', room);
  }
  const query = params.toString();
  return query === '' ? '' : `?${query}`;
}

/** This page's query with the dev server's lobby open: two Macs on one network (ADR-0010). */
function lanQuery(): string {
  const params = new URLSearchParams(window.location.search);
  params.set('coop', 'on');
  return `?${params.toString()}`;
}

/** How two can play from this page's main menu. */
function multiplayerHere(): Multiplayer {
  if (CoopLink.hosted()) {
    return 'rooms';
  }
  return CoopLink.available() ? 'lan' : 'none';
}

/** Loads the page with this query (or reloads it, if it already has it). */
function loadQuery(query: string): void {
  if (query === window.location.search) {
    window.location.reload();
  } else {
    window.location.search = query;
  }
}

/** Joining a co-op match, the page stays covered at most this long (ms since it opened), so there is a way out. */
const COVER_LIMIT_MS = 15_000;

/**
 * Takes away the dark sheet `index.html` starts with, once there is a real
 * frame to show. Until then the canvas holds what `Renderer.warmUp` drew.
 */
function liftCover(): void {
  document.getElementById('cover')?.remove();
}

async function start(): Promise<void> {
  // Settings (menus plan D4) apply under the URL: an option in the address wins.
  let settings = parseSettings(localStorage.getItem(SETTINGS_KEY));
  const debug = coopParams(readDebugParams(withSettings(window.location.search, settings)));
  logDebug(debug);
  // A phone (mobile plan): touch controls, and a layout that fits.
  const touch = usesTouch(debug.touch, (query) => window.matchMedia(query));
  applyPhoneLayout(touch);
  // Co-op (ADR-0010): join the relay at once, so the other page can pair while this one loads.
  const coopStatus = debug.coop === 'off' ? undefined : new CoopStatus(document.body);
  const coop =
    coopStatus === undefined
      ? undefined
      : new CoopPlay(
          coopStatus,
          (on) => (on ? flow.pause() : flow.resume()),
          debug.coop === 'host' ? 'host' : 'lockstep',
          coopRules(debug),
          loadQuery, // the lobby's Start: both pages load the match
          debug.room,
        );
  // Hosted co-op: a room gone since its link was made (closed idle, or mistyped) leaves for the
  // main menu, saying so; checked at once, since the page waits for its seat before anything else.
  const relay = relayBase();
  if (coop !== undefined && CoopLink.hosted() && relay !== undefined && debug.room !== undefined) {
    void checkRoom(relay, debug.room, (url, init) => fetch(url, init)).then((answer) => {
      if (!answer.ok && answer.missing === true) {
        sessionStorage.setItem(ROOM_GONE, answer.reason);
        loadQuery(roomQuery(undefined));
      }
    });
  }

  const canvas = getCanvas();
  setLook(debug.look); // the toy looks: before anything is built
  const renderer = new Renderer(canvas, {
    interpolate: debug.interpolate,
    arena: new Arena(SLICE_ARENA),
    grid: debug.grid,
    camera: CAMERA_PRESETS[debug.cam],
    nav: debug.nav,
    ai: debug.ai,
    shake: debug.shake,
    shadows: debug.shadows,
    bloom: debug.bloom,
    silhouette: debug.silhouette,
    renderScale: debug.res,
    ragdolls: debug.ragdoll,
    soldiers:
      debug.body === 'shapes'
        ? undefined
        : { models: await loadSoldierModels(), bodies: debug.body },
  });
  await renderer.warmUp();
  window.addEventListener('resize', () => renderer.resize());

  // Stars and the weapons bought with them, kept on this Mac (campaign plan D8).
  let unlocks: Unlocks = parseUnlocks(localStorage.getItem(UNLOCKS_KEY));
  /** Garage → Try it: the weapon on trial in this sandbox. */
  const trying =
    debug.mode === 'sandbox' && coop === undefined
      ? parseTryOut(sessionStorage.getItem(TRYING_KEY))
      : undefined;
  if (trying === undefined) {
    sessionStorage.removeItem(TRYING_KEY);
  }
  /**
   * Whether you drive what is in your garage (step 5): not where `?chassis=` says, nor in the
   * sandbox, whose own Vehicle row says, unless something from the garage is on trial there.
   */
  const ownVehicles =
    debug.chassis === 'tank' &&
    (coop !== undefined || debug.mode !== 'sandbox' || trying !== undefined);
  const garageKey = debug.arsenal && trying === undefined ? PLAYGROUND_GARAGE_KEY : GARAGE_KEY;
  /** What was in the garage last time; in co-op this tab's own, from the lobby. */
  const savedGarage = (): Garage => {
    const own = coop === undefined ? null : sessionStorage.getItem(COOP_GARAGE);
    return parseGarage(own ?? localStorage.getItem(garageKey));
  };
  const mayDrive = (id: string | undefined): id is string =>
    id !== undefined &&
    playerVehicleById(id) !== undefined &&
    (debug.arsenal || ownsVehicle(unlocks, id));
  const keptVehicle = trying?.vehicle ?? savedGarage().vehicle;
  /** The vehicle you drive: one of `PLAYER_VEHICLES`, or a `?chassis=` name (on foot, the tank stands in the garage). */
  let driving: string = !ownVehicles
    ? debug.chassis === 'soldier'
      ? 'tank'
      : debug.chassis
    : mayDrive(keptVehicle)
      ? keptVehicle
      : STARTING_VEHICLE;
  /** The paint and decal every vehicle of yours wears (step 7): only what you have. */
  let livery: Livery = ownVehicles
    ? ownedLivery(savedGarage().livery ?? {}, unlocks, debug.arsenal)
    : {};
  /** Vehicles as painted: one def each, since pictures and the compass go by the def itself. */
  const paintedDefs = new Map<string, VehicleDef>();
  const drivenDef = (): VehicleDef => {
    const vehicle = ownVehicles ? playerVehicleById(driving)?.vehicle : undefined;
    if (vehicle === undefined) {
      return playerVehicle(debug.chassis);
    }
    const key = JSON.stringify([driving, livery]);
    const painted = paintedDefs.get(key) ?? { ...vehicle, livery };
    paintedDefs.set(key, painted);
    return painted;
  };

  // Walker spike: twin-stick driving and its own pad layout, whatever `?pad=` says.
  const onFoot = debug.chassis === 'soldier';
  const twinStick = (): boolean => onFoot || drivenDef().locomotion.kind === 'legged';
  const padScheme = (): PadScheme => (twinStick() ? WALKER_PAD_SCHEME : PAD_SCHEMES[debug.pad]);
  const gamepad = new GamepadDevice(padScheme);
  const keyboard = new KeyboardMouseDevice(canvas, (x, y) => renderer.screenToGround(x, y));
  const fingers = new TouchDevice();
  const input = new InputManager([keyboard, gamepad, ...(touch ? [fingers] : [])]);
  const controllerInUse = (): boolean => input.active === gamepad.name;
  const wakeLock = new WakeLock();
  const menuInput = new MenuInput();
  const fpsCounter = new FpsCounter(document.body);
  // Every URL option in one place (` or the DEV tab); applying rewrites the URL and reloads.
  new DevPanel(
    document.body,
    DEBUG_PARAM_SPECS,
    currentDevValues(window.location.search, DEBUG_PARAM_SPECS),
    (values) => {
      window.location.search = devQuery(values, DEBUG_PARAM_SPECS);
    },
  );
  const hud = new Hud(document.body);
  const banner = new Banner(document.body);
  const roomMap =
    debug.mode === 'rooms' || debug.mode === 'campaign' ? new RoomMap(document.body) : undefined;
  // The sandbox has no run to start or end: straight into play.
  const hitStop = new HitStop(debug.hitstop);
  // Co-op opens on the lobby (the title's place, menus plan D6); the relay deals each run.
  const flow = new GameFlow(debug.mode === 'sandbox' && coop === undefined ? 'playing' : 'title');
  if (coop !== undefined) {
    await coop.seated; // the session's player is this page's seat
  }

  const deps = {
    debug,
    renderer,
    hud,
    playerId: coop === undefined ? PLAYER_ID : coop.seat,
    ...(coop === undefined ? {} : { coopSeats: COOP_SEATS }),
    // Co-op: both machines build the same run, then each player's own vehicle is brought in (`drive`).
    ...(coop === undefined ? { vehicle: drivenDef } : {}),
    onRunEnded: (outcome: 'victory' | 'defeat') => flow.runEnded(outcome),
    onPlayerKill: () => hitStop.trigger(HIT_STOP_SECONDS),
    onPlayerHit: (kill: boolean) => crosshair.flashHit(kill),
  };
  // Physics loads asynchronously; the first session must exist before the first frame.
  // The main menu and the co-op lobby have a battle behind them (menu battle plan). Every match
  // starts by reloading, so a page that opens on the menu needs no run of its own; one that joins
  // a co-op match waits for the run the relay deals. In co-op each page has its own battle.
  const battles = (): boolean => debug.battle && (coop === undefined || coop.phase === 'lobby');
  const battleDeps = {
    ...deps,
    battle: true,
    onPlayerKill: () => undefined,
    onPlayerHit: () => undefined,
  };
  const opensOnMenu =
    flow.state === 'title' && sessionStorage.getItem(MATCH_STARTING) === null && battles();
  /** What this run was built with: Start builds it anew if you drive another, or in other paint, by then. */
  let builtWith = drivenDef();
  /** A run for the title is a battle; its seed is never the pinned one. */
  const buildSession = (battle: boolean, seed?: number): Promise<GameSession> => {
    builtWith = drivenDef();
    return battle
      ? GameSession.create(Math.floor(Math.random() * 2 ** 31), battleDeps)
      : GameSession.create(seed ?? seedFor(debug), deps);
  };
  let session = await buildSession(opensOnMenu);
  let menuBattle = new MenuBattle(debug.quality === 'low');
  let menuCamera = new MenuCamera(Math.random() * 2 * Math.PI);
  const fade = new Fade(document.body);
  fade.set(opensOnMenu ? 1 : 0);
  renderer.setShake(debug.shake && !opensOnMenu);
  /** A generated floor is the session's own, so each run brings its arena. */
  const showArena = (): void => {
    const { arena } = session.simulation;
    if (arena !== undefined) {
      renderer.setArena(arena);
    }
  };
  showArena();
  let clock = new FixedClock();
  let runPerformance = new RunPerformance();
  // Debug weapon picker (playground): picks become refits, applied on the next tick and kept on restart.
  const weaponChoice: WeaponChoice = {};
  // The title's menus: Play (a mode, its match options), the Garage (menus plan).
  const mapPictures = new Map<string, string>();
  const titleMenus = new TitleMenus(
    currentDevValues(window.location.search, DEBUG_PARAM_SPECS),
    settings,
    DEBUG_PARAM_SPECS,
    // The map browser's cards (menus plan step 5): each drawn once, from above.
    (card) => {
      const drawn = mapPictures.get(card.id) ?? mapPreview(card.arena, MAP_PICTURE_WIDTH);
      mapPictures.set(card.id, drawn);
      return drawn;
    },
    multiplayerHere(),
    padScheme,
    touch,
  );
  if (touch && inSafariTab(navigator)) {
    titleMenus.setTip('Full screen: Share → Add to Home Screen');
  }
  /** The settings that can change mid-run, as they stand (pause → Settings, garage plan step 1). */
  const live: Record<LiveSetting, boolean> = {
    shake: debug.shake,
    hitstop: debug.hitstop,
    assist: debug.assist,
  };
  const pauseMenus = new PauseMenus(
    { scheme: padScheme, coop: coop !== undefined, trying: trying !== undefined, touch },
    live,
  );
  const changeLive = (name: LiveSetting, on: boolean): void => {
    live[name] = on;
    renderer.setShake(live.shake);
    hitStop.setEnabled(live.hitstop);
    const value = on ? 'on' : 'off';
    settings = { ...settings, [name]: value };
    localStorage.setItem(SETTINGS_KEY, serializeSettings(settings));
    titleMenus.keepSetting(name, value);
  };
  /** Carries out a choice on the pause menu, keeping the highlight on row `keep` if the screen stays. */
  const pauseAction = (action: PauseAction, keep?: number): void => {
    if (action.kind === 'resume') {
      flow.resume();
    } else if (action.kind === 'restart') {
      restart();
    } else if (action.kind === 'title' && trying !== undefined) {
      sessionStorage.removeItem(TRYING_KEY);
      sessionStorage.setItem(GARAGE_PAGE_KEY, JSON.stringify(trying));
      loadQuery(trying.from);
    } else if (action.kind === 'title') {
      toTitle();
    } else {
      if (action.kind === 'setting') {
        changeLive(action.name, action.on);
      }
      menu.show(pauseMenus.content(keep));
      crosshairPanel.setOpen(pauseMenus.editingCrosshair);
    }
  };
  // The note of a room just found gone (above), on the main menu.
  const roomGone = sessionStorage.getItem(ROOM_GONE);
  if (roomGone !== null) {
    sessionStorage.removeItem(ROOM_GONE);
    titleMenus.note(roomGone);
  }
  /** Hosted co-op: a line on the screen up now (Host's or Join's answer, the link copied). */
  const noteOnMenu = (text: string | undefined): void => {
    titleMenus.note(text);
    menu.show(titleMenus.content(menu.selectedIndex));
  };
  /** Hosted co-op (hosting plan step 4): Host makes a room, Join checks one, and either opens its lobby. */
  const roomAction = (action: TitleAction): void => {
    if (action.kind === 'leave') {
      loadQuery(roomQuery(undefined));
      return;
    }
    const base = relayBase();
    if (base === undefined) {
      return;
    }
    const post = (url: string, init: { method: 'POST' }): Promise<Response> => fetch(url, init);
    if (action.kind === 'host' || action.kind === 'join') {
      noteOnMenu(action.kind === 'host' ? 'Making a room…' : 'Looking for the room…');
      const asked =
        action.kind === 'host' ? createRoom(base, post) : checkRoom(base, action.code, post);
      void asked.then((answer) =>
        answer.ok ? loadQuery(roomQuery(answer.code)) : noteOnMenu(answer.reason),
      );
    } else if (action.kind === 'copyLink' && debug.room !== undefined) {
      const link = roomLink(window.location.href, debug.room);
      void navigator.clipboard.writeText(link).then(
        () => noteOnMenu(`Link copied: ${link}`),
        () => noteOnMenu(`Send them this link: ${link}`),
      );
    }
  };
  /** What a title menu choice asks for: the garage, a match, settings saved and applied, or the lobby's own. */
  const titleAction = (action: TitleAction): void => {
    if (action.kind === 'garage') {
      openGarage(coop === undefined ? 'Back' : 'Done');
    } else if (action.kind === 'ready') {
      coop?.ready(action.on);
    } else if (action.kind === 'setup') {
      coop?.setup(action.query, action.label);
      menu.show(titleMenus.content());
    } else if (action.kind === 'launch') {
      coop?.launch();
    } else if (action.kind === 'start') {
      startMatch(action.query);
    } else if (action.kind === 'settings') {
      localStorage.setItem(SETTINGS_KEY, serializeSettings(action.settings));
      window.location.reload(); // most of them are read as the page starts
    } else if (action.kind === 'lan') {
      loadQuery(lanQuery());
    } else if (
      action.kind === 'host' ||
      action.kind === 'join' ||
      action.kind === 'copyLink' ||
      action.kind === 'leave'
    ) {
      roomAction(action);
    } else {
      menu.show(titleMenus.content());
    }
  };
  titleMenus.setStars(unlocks.stars);
  const saveUnlocks = (): void => {
    localStorage.setItem(UNLOCKS_KEY, serializeUnlocks(unlocks));
    titleMenus.setStars(unlocks.stars);
  };
  /** The stars the run just ended earned, once counted (undefined until its summary). */
  let earned: number | undefined;
  const runStars = (): number => {
    const run = session.status;
    const stats = session.stats.summary();
    const campaign = run !== undefined && 'kind' in run && run.kind === 'campaign';
    return starsFor({
      rooms: campaign ? run.conquered : 0,
      waves: campaign ? 0 : stats.wavesCleared,
      kills: stats.kills,
      won: flow.outcome === 'victory',
    });
  };
  // Player stats (player stats plan): the match so far, added to what this browser has saved.
  let matchTally = new MatchTally();
  let panelUsed = false;
  let statsWait = 0;
  const statsKey = debug.arsenal ? PLAYGROUND_STATS_KEY : STATS_KEY;
  /** What challenges are worked out from: nothing from the playground. */
  const facts = (): ChallengeFacts => ({
    stats: parseStats(localStorage.getItem(STATS_KEY)),
    records: parseRecords(localStorage.getItem(RECORDS_KEY)),
  });
  /** This run's place in the records, whatever it has reached so far. */
  const runKey = (): Omit<RunForRecords, 'best'> => ({
    mode: debug.mode === 'campaign' ? 'campaign' : 'waves',
    coop: coop !== undefined,
    map: debug.map ?? GENERATED_MAP,
    vehicle: session.playerTank.def.name,
  });
  /** The best before this run, for the summary to compare with. */
  let bestBefore: number | undefined;
  const runBest = (wavesCleared: number): number | undefined => {
    const run = session.status;
    if (run !== undefined && 'kind' in run) {
      return run.kind === 'campaign' ? run.conquered : undefined;
    }
    return run === undefined ? undefined : wavesCleared;
  };
  const keepRecord = (wavesCleared: number): void => {
    const best = runBest(wavesCleared);
    if (best === undefined) {
      return; // rooms mode keeps no records
    }
    const { records } = facts();
    const { mode, coop: together, map } = runKey();
    bestBefore ??= bestOf(records, { mode, coop: together, ...(mode === 'waves' ? { map } : {}) });
    const run = { ...runKey(), best };
    localStorage.setItem(RECORDS_KEY, JSON.stringify(withRun(records, run)));
  };
  /** Pays the challenges done since last time; returns a line for each. */
  const payChallenges = (): string[] => {
    const settled = settleChallenges(unlocks, facts());
    if (settled.done.length > 0) {
      unlocks = settled.unlocks;
      saveUnlocks();
    }
    return settled.done.map(challengeLine);
  };
  /** The summary's lines on a new best and challenges done, worked out once as it opens. */
  let runNews: readonly string[] = [];
  const newsOfRun = (): string[] => {
    const best = runBest(session.stats.summary().wavesCleared) ?? 0;
    const what = debug.mode === 'campaign' ? 'rooms held' : 'waves cleared';
    const beaten = bestBefore !== undefined && best > bestBefore;
    const was = bestBefore === 0 ? '' : ` (was ${bestBefore})`;
    return [...(beaten ? [`New best: ${best} ${what}${was}`] : []), ...payChallenges()];
  };
  const saveStats = (): void => {
    if (switching || session.battle !== undefined) {
      return; // between matches (the last one is already counted), or nobody's
    }
    if (flow.outcome === undefined) {
      session.stats.setTicks(session.simulation.tickCount); // ended, its length is set
    }
    const summary = session.stats.summary();
    if (summary.seconds <= 0) {
      return;
    }
    const match = matchTotals(summary, {
      vehicle: session.playerTank.def.name,
      outcome: flow.outcome,
      timeOnly: debug.mode === 'sandbox' || panelUsed || testPanel.invincible || testPanel.holding,
    });
    const saved = parseStats(localStorage.getItem(statsKey));
    localStorage.setItem(statsKey, serializeStats(matchTally.save(saved, match)));
    if (match.played > 0 && !debug.arsenal) {
      keepRecord(summary.wavesCleared);
    }
    statsWait = 0;
  };
  window.addEventListener('pagehide', saveStats);
  const statsPictures = statsLook(renderer);
  titleMenus.setStats((page, back, selected) => {
    const { stats, records } = facts();
    const playground = parseStats(localStorage.getItem(PLAYGROUND_STATS_KEY));
    const all = addTotals(stats, playground);
    return playerStatsContent(all, records, page, statsPictures, back, selected);
  });
  titleMenus.setProgress(
    (back) => challengesContent(unlocks, facts(), back),
    (map) => {
      const best = bestOf(facts().records, { mode: 'waves', coop: coop !== undefined, map });
      return best === 0 ? undefined : `Best: ${best} ${best === 1 ? 'wave' : 'waves'}`;
    },
  );
  // Done on earlier visits, before there were challenges or in a match that was left.
  if (flow.state === 'title' && sessionStorage.getItem(MATCH_STARTING) === null) {
    const news = payChallenges();
    if (news.length > 0) {
      titleMenus.note(news.join('\n'));
    }
  }
  const pendingDebug: SimDebugAction[] = [];
  // The playtest panel (T or the TEST tab): its presses become debug actions on the next tick.
  /** The spawn button waiting for a click on the ground (`At cursor`), and whether it came. */
  let placing: number | undefined;
  let placeClicked = false;
  const setPlacing = (index: number | undefined): void => {
    placing = index;
    testPanel.setPlacing(index === undefined ? undefined : TEST_SPAWNS[index]?.label);
  };
  const testPanel = new TestPanel(document.body, {
    spawns: TEST_SPAWNS.map(({ label }) => label),
    invincible: debug.invincible,
    fog: debug.fog,
    waves: debug.mode === 'waves' || debug.mode === 'campaign',
    onRequest: (request) => {
      panelUsed = true; // this match adds only its time to the player stats (L2)
      if (request.kind === 'spawn' && request.place === 'cursor') {
        setPlacing(placing === request.index ? undefined : request.index);
        return;
      }
      const action = testPanelAction(request);
      if (action !== undefined) {
        pendingDebug.push(action);
      }
    },
    links: PLAYTEST_LINKS,
    look: debug.look,
    onLook: (look) => {
      const values = currentDevValues(window.location.search, DEBUG_PARAM_SPECS);
      window.location.search = devQuery({ ...values, look }, DEBUG_PARAM_SPECS);
    },
  });
  // An endless run's checkpoint: the choice goes in as a tick action, so in co-op both get it.
  const checkpoint = new CheckpointPrompt(document.body, (keepGoing) =>
    pendingDebug.push({ kind: 'checkpoint', keepGoing }),
  );
  // A campaign room held: this player's card pick goes in as a tick action, so in co-op both get it.
  const cardPick = new CardPick(document.body, (card) =>
    pendingDebug.push({ kind: 'pickCard', player: session.playerId, card }),
  );
  // Tab held: the kill board.
  const killBoard = new KillBoard(document.body);
  let boardHeld = false;
  window.addEventListener('keydown', (event) => {
    if (event.code === KILL_BOARD_KEY) {
      event.preventDefault(); // Tab would move the focus
      boardHeld = true;
    }
  });
  window.addEventListener('keyup', (event) => {
    if (event.code === KILL_BOARD_KEY) {
      boardHeld = false;
    }
  });
  window.addEventListener('blur', () => {
    boardHeld = false;
  });
  // Placing: the click is the panel's, not the gun's (ahead of the keyboard device's own listener).
  window.addEventListener(
    'pointerdown',
    (event) => {
      if (placing !== undefined && event.button === 0 && event.target === canvas) {
        event.stopImmediatePropagation();
        event.preventDefault();
        placeClicked = true;
      }
    },
    { capture: true },
  );
  // The playground's every weapon (`?arsenal=on`, ADR-0007); in a wave run or the campaign, the
  // weapons unlocked on this Mac, once there are any beyond the slice's (campaign plan D8).
  const weaponPicker =
    !onFoot && session.battle === undefined && (debug.arsenal || session.keepsLoadouts)
      ? new WeaponPicker(
          document.body,
          pickerOptions(drivenDef()),
          (slot, weaponId) => {
            weaponChoice[slot] = weaponId;
            keepLoadout();
            pendingDebug.push(...refitsFor(session.playerTank, slot, weaponId));
            if (flow.state === 'garage') {
              menu.show(garageMenus.content(menu.selectedIndex));
            }
          },
          ...(debug.arsenal ? [] : ['Your unlocked weapons: swaps at once, kept on restart.']),
        )
      : undefined;
  /** The weapons you may pick now: every one in the playground, else those unlocked. */
  const pickable = (): ReadonlySet<string> | undefined =>
    debug.arsenal ? undefined : new Set(unlockedWeapons(unlocks));
  const limitPicker = (): void =>
    weaponPicker?.setChoices(pickable(), debug.arsenal || hasUnlocked(unlocks));
  limitPicker();
  /** What was fitted to this vehicle last time, of what you may still pick. */
  const savedLoadout = (): WeaponChoice =>
    keptLoadout(JSON.stringify(savedGarage().loadouts[driving] ?? {}), pickable());
  if (!onFoot) {
    Object.assign(weaponChoice, savedLoadout());
  }
  /** The boost to take into the next run (boosts plan), kept across restarts while one is held. */
  let chosenBoost: string | undefined = sessionStorage.getItem(CHOSEN_BOOST) || undefined;
  /** The boost on this run's first tick, until that tick runs and spends it. */
  let boostQueued: string | undefined;
  /** The boost this run was started with (its star booster counts at the summary). */
  let runBoost: string | undefined;
  /** Whether this run can take a boost: wave runs and the campaign, with one held. */
  const boostsHere = (): boolean => session.keepsLoadouts && heldBoosts(unlocks).length > 0;
  const keepBoost = (): void => sessionStorage.setItem(CHOSEN_BOOST, chosenBoost ?? '');
  /** Vehicles as fitted, for their pictures. */
  const dressed = new Map<string, VehicleDef>();
  const garageMenus = new GarageMenus(
    {
      unlocks: () => unlocks,
      vehicle: drivenDef,
      driving: () => (ownVehicles ? driving : undefined),
      fitted: () => carriedBy(drivenDef(), weaponChoice),
      boost: () =>
        chosenBoost !== undefined && boostCount(unlocks, chosenBoost) > 0 ? chosenBoost : undefined,
      everything: debug.arsenal,
      livery: () => livery,
      decalPicture,
      vehiclePicture: (def, worn) => {
        // One def per loadout and look, since a picture is made once per def.
        const weapons = def.name === drivenDef().name ? weaponChoice : {};
        const key = JSON.stringify([def.name, carriedBy(def, weapons), worn]);
        const fitted = dressed.get(key) ?? { ...fittedWith(def, weapons), livery: worn };
        dressed.set(key, fitted);
        return renderer.vehiclePicture(fitted);
      },
      weaponPicture: (id) => {
        const def = WEAPONS[id];
        return def === undefined ? '' : renderer.weaponPicture(def);
      },
      boostPicture: (id) => boostPicture(id, renderer),
    },
    coop === undefined,
  );
  const showWeapons = (): void =>
    weaponPicker?.show(shownWeapons(session.playerTank, weaponChoice));
  showWeapons();
  if (trying !== undefined) {
    // On trial from the Garage: fitted from the first tick.
    if (isSlot(trying.tab)) {
      weaponChoice[trying.tab] = trying.id;
    }
    showWeapons();
  }
  /** The tank your picks were last fitted to: a new one (back after being destroyed) gets them too. */
  let fittedTank: number | undefined;
  /** On foot: the gun last picked, kept on restart. */
  let soldierKit: SoldierKit = 'rifle';
  const gate = new InputGate();
  /** True while a new session is being built: input is ignored, nothing ticks. */
  let switching = false;

  /** The new tank's first tick fits every pick; replaces what was queued, so only the last pick per slot counts. */
  const queueChoice = (): void => {
    pendingDebug.length = 0;
    if (session.battle !== undefined) {
      boostQueued = undefined;
      return;
    }
    if (coop === undefined) {
      pendingDebug.push(...refitsForChoice(session.playerTank, weaponChoice));
    } else {
      pendingDebug.push({
        kind: 'drive',
        player: session.playerId,
        vehicle: driving,
        weapons: picksByHardpoint(drivenDef(), weaponChoice),
        livery,
      });
    }
    pendingDebug.push({ kind: 'invincible', on: testPanel.invincible });
    if (!debug.arsenal) {
      // The campaign's weapon cards offer this player only what they have unlocked.
      pendingDebug.push({
        kind: 'unlocks',
        player: session.playerId,
        weapons: unlockedWeapons(unlocks),
      });
    }
    if (testPanel.holding) {
      pendingDebug.push({ kind: 'holdWaves', on: true });
    }
    // The boost goes last, after the unlocks a head start's cards are drawn by (boosts plan B3).
    boostQueued = undefined;
    if (chosenBoost !== undefined && boostsHere() && boostCount(unlocks, chosenBoost) > 0) {
      pendingDebug.push({ kind: 'boost', player: session.playerId, boost: chosenBoost });
      boostQueued = chosenBoost;
    }
    if (onFoot) {
      pendingDebug.push(kitRefit(session.playerTank, soldierKit));
    }
  };
  const newRun = async (next: 'title' | 'playing', seed?: number): Promise<void> => {
    saveStats(); // before the flow forgets how it ended: quit half way, it counts as left
    matchTally = new MatchTally();
    panelUsed = false;
    switching = true;
    menu.hide();
    session.dispose();
    renderer.resetWorld();
    session = await buildSession(next === 'title' && battles(), seed);
    menuBattle = new MenuBattle(debug.quality === 'low');
    fade.set(session.battle === undefined ? 0 : 1);
    renderer.setShake(live.shake && session.battle === undefined);
    showArena();
    clock = new FixedClock();
    faceTurret();
    runPerformance = new RunPerformance();
    earned = undefined;
    bestBefore = undefined;
    runNews = [];
    const news = next === 'title' ? payChallenges() : [];
    runBoost = undefined;
    queueChoice();
    hud.resetWeapons();
    showWeapons();
    flow.newRun(next);
    if (news.length > 0) {
      titleMenus.note(news.join('\n')); // done in a match that was left
    }
    gate.block(); // the Enter / A / click that chose Restart may still be held
    switching = false;
  };
  /** The battle behind the menu is over: another, on another map, in the dark. */
  const nextBattle = async (): Promise<void> => {
    switching = true;
    session.dispose();
    renderer.resetWorld();
    session = await buildSession(true);
    menuBattle = new MenuBattle(debug.quality === 'low');
    menuCamera = new MenuCamera(Math.random() * 2 * Math.PI);
    showArena();
    clock = new FixedClock();
    switching = false;
  };
  // Co-op: the relay deals the new run to both machines, and each starts it (`takeRun`).
  const restart = (): void => (coop === undefined ? void newRun('playing') : coop.restart());
  // Co-op: the title is the lobby, for both (menus plan D6).
  const toTitle = (): void => (coop === undefined ? void newRun('title') : coop.toLobby());
  const ownsAnother = (): boolean =>
    (unlocks.vehicles ?? []).length > 0 || (unlocks.liveries ?? []).length > 0;
  /** Whether a match starts with the garage (solo): once there is something to choose. */
  const garageFirst = (): boolean =>
    coop === undefined &&
    !onFoot &&
    (debug.arsenal || hasUnlocked(unlocks) || ownsAnother() || boostsHere());
  /** Opens the garage; `last`: Start before a match or after one, else the way out. */
  let garageLast: 'Start' | 'Back' | 'Done' = 'Back';
  const openGarage = (last: 'Start' | 'Back' | 'Done'): void => {
    garageLast = last;
    garageMenus.enter(last);
    flow.openGarage();
  };
  /** Out of the garage: `onward` by its last item (into the match, when that is Start), else back. */
  const leaveGarage = (onward: boolean): void => {
    const afterRun = flow.outcome !== undefined;
    if (!onward || garageLast !== 'Start') {
      flow.leaveGarage();
      if (garageLast === 'Start' && !afterRun && battles()) {
        toTitle(); // a run waits here: the main menu has its battle again
      }
      return;
    }
    if (afterRun) {
      restart();
      return;
    }
    if (builtWith !== drivenDef()) {
      void newRun('playing'); // the run waiting here has the vehicle you had before
      return;
    }
    flow.start();
    gate.block(); // a click lands between frames, so the frame loop can't see the change
  };
  /** The star booster's factor on this run's stars, if it was started with one (boosts plan B5). */
  const starFactor = (): number => {
    const effect = runBoost === undefined ? undefined : boostById(runBoost)?.effect;
    return effect?.kind === 'stars' ? effect.factor : 1;
  };
  /** Whether this run earns stars: wave runs and the campaign. */
  const earnsStars = (): boolean => session.keepsLoadouts;
  // Co-op: the Garage is the lobby's, so a match's summary goes back there.
  const summaryChoices = (): string[] =>
    coop === undefined ? summaryItems(garageFirst() || earnsStars()) : [...COOP_SUMMARY_ITEMS];
  const begin = (): void => {
    if (garageFirst()) openGarage('Start');
    else flow.start();
  };
  /**
   * Start on a mode's match screen: the page reloads with its options (T-276)
   * and, once loaded, starts the run at once (`MATCH_STARTING`).
   */
  const startMatch = (query: string): void => {
    sessionStorage.setItem(MATCH_STARTING, 'yes');
    loadQuery(query);
  };
  /** Co-op, player 1: tells the relay the match as it is chosen now, if player 2 sees another. */
  const syncSetup = (): void => {
    if (coop?.seat !== 1 || coop.phase !== 'lobby') {
      return;
    }
    const setup = titleMenus.matchSetup();
    if (coop.lobby?.match !== setup.label) {
      coop.setup(setup.query, setup.label);
    }
  };
  /** Co-op: the lobby view as it stands (the relay's last word). */
  const refreshLobby = (): void => {
    if (coop !== undefined) {
      titleMenus.setLobby({
        seat: coop.seat,
        state: coop.lobby,
        room: CoopLink.hosted() ? debug.room : undefined,
        ping: coop.ping,
      });
    }
  };
  refreshLobby();
  /**
   * The relay sent the lobby: shown, and a match being played ends for it (either player chose
   * Lobby). Returns whether a new session is being built.
   */
  const showLobby = (): boolean => {
    refreshLobby();
    syncSetup();
    if (flow.state === 'title') {
      menu.show(titleMenus.content(menu.selectedIndex));
    }
    if (flow.state === 'title' || flow.state === 'garage') {
      return false;
    }
    void newRun('title');
    return true;
  };
  /** What you drive and have fitted, kept between visits; and per tab in co-op, for the match the page reloads into. */
  const keepLoadout = (): void => {
    if (trying !== undefined || onFoot) {
      return;
    }
    const garage = serializeGarage(
      withLivery(withLoadout(savedGarage(), driving, weaponChoice), livery),
    );
    localStorage.setItem(garageKey, garage);
    if (coop !== undefined) {
      sessionStorage.setItem(COOP_GARAGE, garage);
    }
  };
  queueChoice(); // the first run's: picks kept, unlocks for its cards, a weapon on trial
  const triedPage = sessionStorage.getItem(GARAGE_PAGE_KEY);
  if (triedPage !== null && flow.state === 'title') {
    sessionStorage.removeItem(GARAGE_PAGE_KEY);
    openGarage('Back');
    const tried = parseTryOut(triedPage);
    if (tried !== undefined) {
      garageMenus.show(tried.id, tried.tab); // back from trying it
    }
  }
  if (sessionStorage.getItem(MATCH_STARTING) !== null) {
    sessionStorage.removeItem(MATCH_STARTING);
    if (flow.state === 'title' && coop === undefined) {
      begin();
    }
  }
  /** Another vehicle out in front, with the weapons it had last. */
  const changeVehicle = (id: string): void => {
    driving = id;
    for (const slot of SLOTS) {
      delete weaponChoice[slot];
    }
    Object.assign(weaponChoice, savedLoadout());
    weaponPicker?.setOptions(pickerOptions(drivenDef()));
    limitPicker();
  };
  /** Carries out a choice in the garage. Returns whether the garage is still up. */
  const garageAction = (action: GarageAction): boolean => {
    switch (action.kind) {
      case 'none':
        return true;
      case 'leave':
      case 'done':
        leaveGarage(action.kind === 'done');
        return false;
      case 'try': {
        const out: TryOut = {
          id: action.id,
          tab: action.tab,
          vehicle: action.tab === 'vehicle' ? action.id : driving,
          from: window.location.search,
        };
        sessionStorage.setItem(TRYING_KEY, JSON.stringify(out));
        loadQuery(tryQuery(window.location.search));
        return false;
      }
      case 'takeBoost':
        chosenBoost = action.id;
        keepBoost();
        garageMenus.closePage();
        break;
      case 'buyBoost':
        unlocks = buyBoost(unlocks, action.id) ?? unlocks;
        saveUnlocks();
        break;
      case 'buyWeapon': {
        const after = buy(unlocks, action.id);
        if (after === undefined) {
          return true;
        }
        unlocks = after;
        saveUnlocks();
        limitPicker();
        garageMenus.closePage();
        weaponChoice[action.slot] = action.id;
        break;
      }
      case 'fit':
        weaponChoice[action.slot] = action.id;
        break;
      case 'buyVehicle': {
        const after = buyVehicle(unlocks, action.id);
        if (after === undefined) {
          return true;
        }
        unlocks = after;
        saveUnlocks();
        garageMenus.closePage();
        changeVehicle(action.id);
        break;
      }
      case 'drive':
        changeVehicle(action.id);
        break;
      case 'buyLivery': {
        const after = buyLivery(unlocks, action.id);
        if (after === undefined) {
          return true;
        }
        unlocks = after;
        saveUnlocks();
        garageMenus.closePage();
        livery = wearing(livery, action.id);
        break;
      }
      case 'wear':
        livery = wearing(livery, action.id);
        break;
    }
    keepLoadout();
    queueChoice();
    showWeapons();
    return true;
  };
  /**
   * One step in the garage, then its screen again: the highlight on the card
   * come back from when it went up a screen, where it was (`row`) when it stayed.
   */
  const inGarage = (step: () => GarageAction, row?: number): void => {
    const { returnTo, depth } = garageMenus;
    const action = step();
    if (!garageAction(action)) {
      return;
    }
    const moved = garageMenus.depth - depth;
    const stayed = action.kind === 'buyBoost' ? undefined : row;
    menu.show(garageMenus.content(moved < 0 ? returnTo : moved === 0 ? stayed : undefined));
  };
  /** Left / right on a row that steps through values. */
  const stepRow = (row: number, step: 1 | -1): void => {
    if (flow.state === 'paused') {
      pauseAction(pauseMenus.step(row), row);
      return;
    }
    if (flow.state === 'title') {
      titleMenus.step(row, step);
      menu.show(titleMenus.content(row));
      syncSetup();
      return;
    }
  };

  const chooseItem = (index: number): void => {
    if (flow.state === 'paused') {
      pauseAction(pauseMenus.choose(index));
    } else if (flow.state === 'summary') {
      const chosen = summaryChoices()[index];
      if (chosen === 'Restart') restart();
      else if (chosen === 'Garage') openGarage('Start');
      else if (chosen === 'Title' || chosen === 'Lobby') toTitle();
    } else if (flow.state === 'title') {
      const before = titleMenus.screenKind;
      const action = titleMenus.choose(index);
      if (action.kind === 'none' && titleMenus.screenKind === before) {
        menu.show(titleMenus.content(index)); // nothing happened (Start, player 2 not ready): stay on it
      } else {
        titleAction(action);
      }
    } else if (flow.state === 'garage') {
      inGarage(() => garageMenus.choose(index), index);
    }
  };
  const turnTab = (tab: number): void => {
    if (flow.state === 'garage') {
      garageMenus.turnTo(tab);
      menu.show(garageMenus.content());
    }
  };
  const menu = new MenuScreen(
    document.body,
    chooseItem,
    stepRow,
    (text) => titleMenus.type(text),
    turnTab,
  );

  // Leaving the window pauses (plan D8), so the run doesn't carry on unseen.
  const pauseOnLeave = (): void => {
    if (coop === undefined) {
      flow.pause(); // in co-op the other player plays on: no pausing behind their back
    }
  };
  window.addEventListener('blur', pauseOnLeave);
  if (touch) {
    // Held upright, the "turn your phone" cover is over everything.
    window.matchMedia('(orientation: portrait)').addEventListener('change', ({ matches }) => {
      if (matches) {
        pauseOnLeave();
      }
    });
  }
  /**
   * The main menu's version line: this build, and whether the site still serves
   * it, asked at start and each time the tab is looked at again. The dev server
   * serves the code as it is, so there it has no version to compare.
   */
  const checkVersion = async (): Promise<void> => {
    const live = await askLiveBuild((url, init) => fetch(url, init));
    titleMenus.setVersion(versionLine(appVersion(), thisBuild(), live));
    if (menu.visible && flow.state === 'title' && titleMenus.screenKind === 'main') {
      menu.show(titleMenus.content(menu.selectedIndex));
    }
  };
  if (import.meta.env.PROD) {
    titleMenus.setVersion(versionLine(appVersion(), thisBuild(), undefined));
    void checkVersion();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        void checkVersion();
      }
    });
  } else {
    titleMenus.setVersion('Dev build');
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pauseOnLeave();
    }
  });

  // Chase and first-person views: V switches between overhead and chase.
  let view: ViewMode = debug.view;
  const lookAim = new LookAim(LOOK_AIM);
  const compass = new HullCompass(document.body);
  /** The vehicle the compass shows: a new picture when it changes (a chassis, a refit). */
  let compassDef: VehicleDef | undefined;
  const steerDot = new SteerDot(document.body, LOOK_AIM.pointer.still);
  const viewToast = new Toast(document.body);
  if (trying !== undefined) {
    const what = isSlot(trying.tab)
      ? `${WEAPONS[trying.id]?.name ?? ''}${touch ? '' : `: ${MOUSE_FIRE_TAG[trying.tab]} fires`}`
      : vehicleLabel(drivenDef());
    viewToast.show(`${what} · ${touch ? 'Pause' : 'P'}, then Back to the Garage`);
  }
  const faceTurret = (): void => lookAim.face(session.playerTank.turret.heading);
  const setView = (next: ViewMode): void => {
    if (view === 'top') {
      faceTurret();
    }
    view = next;
    setLooking();
  };
  const setLooking = (): void => {
    keyboard.setLooking(view !== 'top');
    fingers.setLooking(view !== 'top');
  };
  setLooking();
  faceTurret();
  /** V, the pad's View button, or the eye on a phone. */
  const switchView = (): void => {
    // First person only through `?view=first` in a tank: Brendan found it too hard to switch
    // into by accident. On foot it is one of three.
    setView(nextView(view, onFoot));
    const keys = !touch && !controllerInUse();
    viewToast.show(keys ? (onFoot ? FOOT_LABEL : VIEW_LABEL)[view] : SHORT_VIEW_LABEL[view]);
  };
  const touchControls = touch
    ? new TouchControls(document.body, fingers, () => flow.pause(), switchView)
    : undefined;
  /** Your fitted weapons, for the fire buttons. */
  const touchWeapons = (): Partial<Record<WeaponSlot, TouchWeapon>> =>
    Object.fromEntries(
      session.playerTank.mounts.map(({ hardpoint, weapon }) => [
        hardpoint.trigger,
        { name: weapon.def.name, picture: renderer.weaponPicture(weapon.def) },
      ]),
    );
  window.addEventListener('keydown', (event) => {
    if (event.code === VIEW_KEY && !event.repeat && flow.state === 'playing') {
      switchView();
    }
    const kit = KIT_KEYS.indexOf(event.code);
    const picked = SOLDIER_KITS[kit];
    if (onFoot && picked !== undefined && !event.repeat && flow.state === 'playing') {
      soldierKit = picked;
      pendingDebug.push(kitRefit(session.playerTank, picked));
      viewToast.show(SOLDIER_WEAPONS[picked].name);
    }
  });
  /** How near and far the fitted lobbed weapons reach; undefined with none. */
  const lobLimits = (): RangeLimits | undefined => {
    const arcs = session.playerTank.mounts.flatMap(
      (mount) => mount.weapon.def.projectile.arc ?? [],
    );
    return arcs.length === 0
      ? undefined
      : {
          min: Math.min(...arcs.map((arc) => arc.minRange)),
          max: Math.max(...arcs.map((arc) => arc.maxRange)),
        };
  };
  /**
   * The look's aim. With a lobbed weapon fitted: `range` u out, inside the
   * walls, where it should land. Otherwise whatever is under the crosshair, so
   * guns held off to one side (a soldier's, the walker's arms) meet on it (P1);
   * never so near that the turret would stop following the look.
   */
  const lookPoint = (): Vec2 => {
    const tank = session.playerTank;
    const direction = Vec2.fromHeading(lookAim.heading);
    if (lobLimits() !== undefined) {
      return rangedAimPoint(
        tank.transform.position,
        direction,
        lookAim.range,
        session.simulation.arena ?? UNBOUNDED_FLOOR,
      );
    }
    const pivot = tank.turretPivot();
    const far = pivot.add(direction.scale(LOOK_REACH));
    const hit = session.simulation.queries.firstHitPoint(pivot, far, CROSSHAIR_RAY_RADIUS, tank.id);
    const nearest = 2 * tank.def.turret.minAimDistance;
    const reach = Math.max(hit?.distanceTo(pivot) ?? LOOK_REACH, nearest);
    return pivot.add(direction.scale(reach));
  };
  /** What looked around last: only the mouse has a steering dot, and each tags its own buttons. */
  let lookingWith: AimDevice = 'mouse';
  const lobAim = new LobAim(LOB_AIM);
  /** This frame's aim with a lobbed weapon fitted; undefined with none, or not playing. */
  let lobbing: LobAimed | undefined;
  /** Aims the lobbed weapons: onto an enemy near the look, or where the cursor points (`LobAim`). */
  const aimLobs = (intent: PlayerIntent, seconds: number): LobAimed | undefined => {
    const tank = session.playerTank;
    const { queries } = session.simulation;
    const enemies = live.assist
      ? queries.vehicles().filter(({ id, faction }) => faction !== tank.faction && session.sees(id))
      : [];
    return lobAim.update(
      {
        heading: lookAim.heading,
        from: tank.turretPivot(),
        turretHeading: tank.turret.heading,
        byHand: lookPoint(),
        weapons: tank.mounts.map(({ hardpoint, weapon }) => ({
          slot: hardpoint.trigger,
          arc: weapon.def.projectile.arc,
        })),
        held: {
          primary: intent.firePrimary,
          secondary: intent.fireSecondary,
          utility: intent.fireUtility,
        },
        targets: enemies.map(({ id, transform, linearVelocity }) => ({
          id,
          position: transform.position,
          velocity: linearVelocity,
        })),
        stopAt: ({ id, position }, to) =>
          queries.firstHitPoint(position, to, CROSSHAIR_RAY_RADIUS, id) ?? to,
      },
      seconds,
    );
  };
  /** The camera's place for the view you are in. */
  const lookRig = (from: 'chase' | 'first'): LookRig => {
    const walker = session.playerTank.def.locomotion.kind === 'legged';
    return rigFor(from, onFoot ? 'foot' : walker ? 'walker' : 'tank');
  };
  /** Enemies for aim assist, and whether the gun has a clear line to each. */
  const assistTargets = (): readonly (AssistTarget & { readonly id: EntityId })[] => {
    const tank = session.playerTank;
    const from = tank.turretPivot();
    const { queries } = session.simulation;
    return queries
      .vehicles()
      .filter((vehicle) => vehicle.faction !== tank.faction)
      .map((vehicle) => ({
        id: vehicle.id,
        position: vehicle.transform.position,
        visible: queries.lineOfSight(from, vehicle.transform.position, {
          viewer: tank.id,
          target: vehicle.id,
        }),
      }));
  };
  /** Chase view: how far (rad) to ease the look toward an enemy it is nearly on, while the right thumb is down. */
  const thumbAssist = (seconds: number): number =>
    live.assist && fingers.aiming
      ? aimAssistTurn(
          lookAim.heading,
          session.playerTank.turretPivot(),
          assistTargets(),
          TOUCH_ASSIST,
          seconds,
        )
      : 0;
  const lookIntent = (intent: PlayerIntent, playing: boolean, seconds: number): PlayerIntent => {
    lobbing = undefined;
    if (view === 'top' || !playing) {
      return intent;
    }
    const rig = lookRig(view);
    if (intent.look !== undefined) {
      lookAim.update(intent.look, lobLimits() ?? NO_LOB, seconds, (y) => groundRange(rig, y));
      const { stick, drag } = intent.look;
      lookingWith = stick !== undefined ? 'pad' : drag !== undefined ? 'touch' : 'mouse';
      if (lookingWith === 'touch') {
        lookAim.turn(thumbAssist(seconds));
      }
    }
    // The pad's `direct` driving points where to go on the screen: from the camera, not from the north.
    const drive: DriveIntent =
      intent.drive.kind === 'direct' && !twinStick()
        ? { ...intent.drive, direction: moveFacing(intent.drive.direction, lookAim.heading) }
        : intent.drive;
    lobbing = aimLobs(intent, seconds);
    const fire = lobbing?.fire;
    return {
      ...intent,
      drive,
      aim: { kind: 'point', point: lobbing?.point ?? lookPoint() },
      firePrimary: fire?.primary ?? intent.firePrimary,
      fireSecondary: fire?.secondary ?? intent.fireSecondary,
      fireUtility: fire?.utility ?? intent.fireUtility,
    };
  };
  /** Points the renderer's camera for this frame. */
  const poseCamera = (): void => {
    const tank = session.playerTank;
    if (session.battle !== undefined) {
      return; // the menu's own camera
    }
    if (view === 'top' || flow.state === 'title' || flow.state === 'garage') {
      renderer.look(undefined);
      return;
    }
    const rig = lookRig(view);
    const { heading } = lookAim;
    const pivot = tank.turretPivot();
    renderer.look({
      rig,
      heading,
      pivot: pivot.sub(tank.transform.position),
    });
  };

  /** The pad's A and D-pad on what asks you something in play: a checkpoint, a campaign room's cards. */
  const answerWithPad = (actions: readonly MenuAction[]): void => {
    if (actions.includes('left')) cardPick.move(-1);
    if (actions.includes('right')) cardPick.move(1);
    if (actions.includes('confirm')) {
      checkpoint.accept();
      cardPick.accept();
    }
  };

  const handleMenu = (actions: readonly MenuAction[]): void => {
    if (switching) {
      return;
    }
    const has = (action: MenuAction): boolean => actions.includes(action);
    switch (flow.state) {
      case 'title':
        // The main menu, Play's modes, a mode's match options (menus plan).
        if (has('back')) {
          const action = titleMenus.back();
          if (action !== undefined) {
            titleAction(action);
          }
          break;
        }
        if (has('up')) menu.move(-1);
        if (has('down')) menu.move(1);
        if (has('left')) menu.step(-1);
        if (has('right')) menu.step(1);
        if (has('confirm')) menu.confirm();
        break;
      case 'garage':
        if (has('back')) {
          inGarage(() => garageMenus.back());
          break;
        }
        if (has('pause')) {
          leaveGarage(true); // the pad's Start button
          break;
        }
        if (has('tabBefore')) menu.turnTab(-1);
        if (has('tabAfter')) menu.turnTab(1);
        if (has('up')) menu.move(-1);
        if (has('down')) menu.move(1);
        if (has('left')) menu.step(-1);
        if (has('right')) menu.step(1);
        if (has('confirm')) menu.confirm();
        break;
      case 'playing':
        if (has('back') || has('pause')) flow.pause();
        if (has('view')) switchView();
        answerWithPad(menuInput.fromPad);
        break;
      case 'paused':
        if (has('pause')) {
          flow.resume(); // the pad's Start button, from any of its screens
          break;
        }
        if (has('back')) {
          pauseAction(pauseMenus.back());
          break;
        }
        if (has('up')) menu.move(-1);
        if (has('down')) menu.move(1);
        if (has('left')) menu.step(-1);
        if (has('right')) menu.step(1);
        if (has('confirm')) menu.confirm();
        break;
      case 'summary':
        if (has('up') || has('left')) menu.move(-1); // on a phone its buttons are in a row
        if (has('down') || has('right')) menu.move(1);
        if (has('confirm')) menu.confirm();
        break;
      case 'ending':
        break;
    }
  };

  // The aim line first, so the crosshair draws over it (Brendan, P6b).
  const aimLine = new AimLine(document.body);
  const savedLook = parseStyle(localStorage.getItem(CROSSHAIR_KEY));
  const crosshair = new Crosshair(document.body, savedLook);
  // The crosshair editor (P8): a section of the weapon picker, and pause → Crosshair (garage plan step 1).
  const crosshairEditor = new CrosshairEditor(
    savedLook,
    (look) => {
      crosshair.setStyle(look);
      localStorage.setItem(CROSSHAIR_KEY, serializeStyle(look));
    },
    {
      open: localStorage.getItem(CROSSHAIR_EDITOR_OPEN_KEY) === 'true',
      onToggle: (open) => localStorage.setItem(CROSSHAIR_EDITOR_OPEN_KEY, String(open)),
    },
    {
      saved: savedDefault(),
      onSet: (look) => localStorage.setItem(CROSSHAIR_DEFAULT_KEY, serializeStyle(look)),
    },
  );
  const crosshairPanel = new CrosshairPanel(
    document.body,
    crosshairEditor.element,
    weaponPicker === undefined ? undefined : (editor) => weaponPicker.addSection(editor),
  );
  /**
   * The crosshair (M5-7): a reticle at the aim point and a dot where the barrel
   * points at the same distance, from the tank as drawn this frame. The system
   * cursor is hidden over the game while playing (the reticle replaces it).
   */
  const showCrosshair = (aimPoint: Vec2 | undefined): void => {
    canvas.style.cursor = flow.state === 'playing' ? 'none' : '';
    const tank = session.playerTank;
    const drawn = renderer.drawnTransformOf(tank.id);
    if (flow.state !== 'playing' || drawn === undefined) {
      // Editing it from pause: shown above the menu's words, so each change is seen.
      const preview = crosshairPanel.open
        ? { x: canvas.clientWidth / 2, y: canvas.clientHeight * CROSSHAIR_PREVIEW_HEIGHT }
        : undefined;
      crosshair.update(preview, preview);
      aimLine.update(undefined);
      compass.update(undefined);
      steerDot.update(undefined);
      renderer.markLanding(undefined);
      return;
    }
    if (view !== 'top') {
      showLookCrosshair(drawn);
      return;
    }
    compass.update(undefined);
    steerDot.update(undefined);
    const lobAt = padAim?.point ?? aimPoint ?? lastAim;
    const shift = drawn.position.sub(tank.transform.position);
    renderer.markLanding(landingSpot(lobbedMount(), lobAt, shift, false));
    if (padAim !== undefined) {
      showStickCrosshair(padAim, drawn.position);
      return;
    }
    const aim = aimPoint ?? lastAim;
    lastAim = aim;
    const reach = aim === undefined ? STICK_AIM_REACH : aim.distanceTo(drawn.position);
    const reticle = aim === undefined ? undefined : renderer.groundToScreen(aim, 0);
    crosshair.update(reticle, renderer.groundToScreen(barrelPoint(drawn.position, reach), 0));
    // Mouse play gets the aim lines too (Brendan, P6b), to the cursor.
    const toDrawn = drawn.position.sub(tank.transform.position);
    const mouseAim = aim === undefined ? undefined : { point: aim, locked: undefined };
    aimLine.update(
      mouseAim === undefined || reticle === undefined
        ? undefined
        : aimLineShape(mouseAim, reticle, toDrawn, 'mouse'),
    );
  };
  /** The lobbed weapon being aimed, or the first one fitted. */
  const lobbedMount = (): WeaponMount | undefined => {
    const lobbed = session.playerTank.mounts.filter(
      (mount) => mount.weapon.def.projectile.arc !== undefined,
    );
    return lobbed.find((mount) => mount.hardpoint.trigger === lobbing?.slot) ?? lobbed[0];
  };
  /** Where a shot from `mount` at `aim` would land, and whether an enemy you can see will be in its blast. */
  const landingSpot = (
    mount: WeaponMount | undefined,
    aim: Vec2 | undefined,
    toDrawn: Vec2,
    tall: boolean,
  ): LandingSpot | undefined => {
    const tank = session.playerTank;
    const { simulation } = session;
    const preview = mount && aim && simulation.lobPreview(tank, mount, aim);
    if (mount === undefined || preview === undefined) {
      return undefined;
    }
    const radius = blastRadius(mount.weapon.def);
    const { landing, flightTime } = preview;
    const hits = simulation.queries
      .vehicles()
      .filter(({ id, faction }) => faction !== tank.faction && session.sees(id))
      .some(({ transform, linearVelocity, def }) => {
        const then = transform.position.add(linearVelocity.scale(flightTime));
        return then.distanceTo(landing) <= radius + def.hull.width / 2;
      });
    const faint = mount.hardpoint.trigger === 'utility';
    return { point: landing.add(toDrawn), radius, hits, tall, faint };
  };
  /**
   * Chase and first person: the crosshair is where straight shots go,
   * mid-screen; a lobbed weapon's landing is marked on the floor instead: on
   * an enemy near the look (`LobAim`), or level with the cursor.
   */
  const showLookCrosshair = (drawn: Transform): void => {
    const tank = session.playerTank;
    const toDrawn = drawn.position.sub(tank.transform.position);
    const pivot = tank.turretPivot();
    const ahead = Vec2.fromHeading(lookAim.heading).scale(LOOK_REACH);
    const far = { point: pivot.add(ahead), locked: undefined };
    const reticle = renderer.groundToScreen(far.point.add(toDrawn), CROSSHAIR_HEIGHT);
    const barrel = barrelPoint(pivot.add(toDrawn), LOOK_REACH);
    crosshair.update(reticle, renderer.groundToScreen(barrel, CROSSHAIR_HEIGHT));
    steerDot.update(lookingWith === 'mouse' ? keyboard.lookPointer : undefined);
    // A soldier's body turns with his look: no hull to show.
    if (!onFoot && tank.def !== compassDef) {
      compassDef = tank.def; // your vehicle from above, made once per kind (C10)
      compass.show(renderer.vehicleTopView(tank.def));
    }
    compass.update(onFoot ? undefined : drawn.heading - lookAim.heading);
    const landing = lobbing?.point ?? lookPoint();
    const lobbed = lobbedMount();
    renderer.markLanding(landingSpot(lobbed, landing, toDrawn, true));
    aimLine.update(
      reticle === undefined
        ? undefined
        : {
            ...aimLineShape(far, reticle, toDrawn, lookingWith, landing),
            // The arc crosses the crosshair on its way up: don't cut it there.
            ...(lobbed === undefined
              ? {}
              : { stopRadius: 0, rangeLabel: `${Math.round(landing.distanceTo(pivot))} u` }),
          },
    );
  };
  /** Where the barrel points, `reach` u out from the drawn tank (interpolated turret heading). */
  const barrelPoint = (from: Vec2, reach: number): Vec2 => {
    const { turret } = session.playerTank;
    const heading = lerpAngle(turret.previousHeading, turret.heading, clock.alpha);
    return from.add(Vec2.fromHeading(heading).scale(reach));
  };
  /**
   * Controller crosshair (P6, Brendan; was M5-8's first-hit reticle): the
   * reticle sits on the locked target, else at the pad range along the stick
   * (stopped at the walls); off-screen it stops at the screen edge along the
   * line. The aim line runs from the gun to it.
   */
  const showStickCrosshair = (pad: PadAim, drawnPosition: Vec2): void => {
    const tank = session.playerTank;
    const toDrawn = drawnPosition.sub(tank.transform.position);
    const tankOnScreen = renderer.groundToScreen(drawnPosition, CROSSHAIR_HEIGHT);
    const pointOnScreen = renderer.groundToScreen(pad.point.add(toDrawn), CROSSHAIR_HEIGHT);
    const reticle =
      tankOnScreen === undefined || pointOnScreen === undefined
        ? undefined
        : clipToView(
            tankOnScreen,
            pointOnScreen,
            canvas.clientWidth,
            canvas.clientHeight,
            CROSSHAIR_EDGE_MARGIN,
          );
    const reach = pad.point.distanceTo(tank.transform.position);
    crosshair.update(
      reticle,
      renderer.groundToScreen(barrelPoint(drawnPosition, reach), CROSSHAIR_HEIGHT),
    );
    aimLine.update(
      reticle === undefined
        ? undefined
        : aimLineShape(pad, reticle, toDrawn, controllerInUse() ? 'pad' : 'touch'),
    );
  };
  /**
   * The aim lines (P6, P6b, P12): `aimLinePlan` picks them. A straight one
   * runs dotted from the first direct-fire gun's muzzle to the first thing a
   * shot would hit (unless that's the locked target), or to the crosshair; a
   * lobbed weapon's arc is the sim's own preview of its flight
   * (`Simulation.lobPreview`), to where it comes down. Nothing is drawn past
   * either (Brendan, P12). `toDrawn` shifts sim points onto the tank as drawn.
   */
  const aimLineShape = (
    pad: PadAim,
    reticle: ScreenXY,
    toDrawn: Vec2,
    device: AimDevice,
    lobAt: Vec2 = pad.point,
  ): AimLineShape => {
    const tank = session.playerTank;
    const plan = aimLinePlan(
      tank.mounts.map((mount) => {
        const { def } = mount.weapon;
        return {
          slot: mount.hardpoint.trigger,
          places: PLACES.some((key) => def[key] !== undefined),
          lobbed: def.projectile.arc !== undefined,
          apart: mount.hardpoint.convergeFrom !== undefined,
        };
      }),
    );
    const paths = plan.flatMap((line): AimPath[] => {
      const mount = tank.mounts.find((candidate) => candidate.hardpoint.trigger === line.slots[0]);
      const path =
        mount === undefined ? undefined : aimPath(mount, line.lobbed, pad, reticle, toDrawn, lobAt);
      if (path === undefined) {
        return [];
      }
      const tag = line.slots.map((slot) => fireTag(slot, device)).join(' ');
      return [{ ...path, tag }];
    });
    const rangeLabel =
      pad.locked === undefined && rangeShownFor > 0 ? `${padRange.value} u` : undefined;
    return { paths, to: reticle, stopRadius: crosshair.innerReach(), rangeLabel };
  };
  /** The button that fires `slot`; on a phone it has the weapon's picture on it, so no tag. */
  const fireTag = (slot: WeaponSlot, device: AimDevice): string =>
    device === 'pad'
      ? padButtonName(padScheme()[FIRE_BUTTON[slot]])
      : device === 'mouse'
        ? MOUSE_FIRE_TAG[slot]
        : '';
  /** One weapon's path on screen (untagged), or undefined if its muzzle is off the view. */
  const aimPath = (
    mount: WeaponMount,
    lobbed: boolean,
    pad: PadAim,
    reticle: ScreenXY,
    toDrawn: Vec2,
    lobAt: Vec2,
  ): Omit<AimPath, 'tag'> | undefined => {
    const tank = session.playerTank;
    const { simulation } = session;
    const onScreen = (point: Vec2, height: number): ScreenXY | undefined =>
      renderer.groundToScreen(point.add(toDrawn), height);
    if (lobbed) {
      const preview = simulation.lobPreview(tank, mount, lobAt);
      if (preview === undefined) {
        return undefined;
      }
      // The arc ends where the shell comes down (Brendan, P12: nothing past an obstruction).
      const points = arcPoints(preview, renderer.muzzlePose(tank.id, mount.hardpoint.id)).flatMap(
        (point) => {
          const at = onScreen(point.point, point.height);
          return at === undefined ? [] : [at];
        },
      );
      return { points };
    }
    const from = renderer.muzzleScreenPosition(tank, mount.hardpoint.id);
    if (from === undefined) {
      return undefined;
    }
    // A gun out on an arm has its own line of fire (P48); the others share the turret's.
    const { convergeFrom } = mount.hardpoint;
    const pivot = tank.turretPivot();
    const start = convergeFrom === undefined ? pivot : tank.clearMuzzlePosition(mount);
    // Aiming nearer than the arms can meet, their shots carry on past the crosshair to there (P50).
    const toAim = pad.point.sub(pivot);
    const beyond = convergeFrom !== undefined && toAim.length() < convergeFrom;
    const target = beyond ? pivot.add(toAim.normalize().scale(convergeFrom)) : pad.point;
    const { queries } = simulation;
    const hit = queries.firstHitPoint(start, target, CROSSHAIR_RAY_RADIUS, tank.id);
    const struck =
      hit === undefined
        ? undefined
        : queries.firstVehicleHit(start, target, CROSSHAIR_RAY_RADIUS, tank.id);
    const stopped =
      hit !== undefined &&
      hit.distanceTo(target) > OBSTACLE_SLACK &&
      (pad.locked === undefined || struck?.id !== pad.locked);
    const obstacle = stopped ? onScreen(hit, CROSSHAIR_HEIGHT) : undefined;
    // Stops at the obstruction (Brendan, P12; was gray on to the crosshair).
    const end = beyond ? onScreen(target, CROSSHAIR_HEIGHT) : reticle;
    return { points: [from, obstacle ?? end ?? reticle] };
  };
  /** This frame's pad aim (P6): the point aimed at and the locked enemy, if any; undefined for the mouse. */
  interface PadAim {
    readonly point: Vec2;
    readonly locked: EntityId | undefined;
  }
  let padAim: PadAim | undefined;
  const padRange = new PadRange(PAD_RANGE);
  /** Seconds the range label has left to show. */
  let rangeShownFor = 0;
  /**
   * Controller aim (M5-8, P6): visible enemies near the stick's aim pull it
   * toward them (`aimAssistTurn`), and the nearest one in the assist cone is
   * locked: the aim becomes a point on it, so lobbed shots land on it. Nothing
   * locked, the aim is the pad range out along the stick, stopped at the walls.
   * The mouse is never assisted. `?assist=off` turns off the pull and the lock.
   */
  const padAimIntent = (intent: PlayerIntent, playing: boolean, seconds: number): PlayerIntent => {
    padAim = undefined;
    rangeShownFor = Math.max(0, rangeShownFor - seconds);
    if (!playing || intent.aim.kind !== 'direction') {
      return intent;
    }
    if (padRange.update(intent.rangeUp ?? false, intent.rangeDown ?? false)) {
      rangeShownFor = RANGE_LABEL_SECONDS;
    }
    const tank = session.playerTank;
    const from = tank.turretPivot();
    let direction = intent.aim.direction;
    let locked: { readonly id: EntityId; readonly position: Vec2 } | undefined;
    if (live.assist) {
      const targets = assistTargets();
      const turn = aimAssistTurn(direction.heading(), from, targets, AIM_ASSIST, seconds);
      const aimer = input.active === fingers.name ? fingers : gamepad;
      direction = (turn === 0 ? undefined : aimer.nudgeAim(turn)) ?? direction;
      locked = assistTarget(direction.heading(), from, targets, AIM_ASSIST);
      const lobRange = Math.max(
        0,
        ...tank.mounts.map((mount) => mount.weapon.def.projectile.arc?.maxRange ?? 0),
      );
      if (locked === undefined && lobRange > 0) {
        // Lobbed weapons fire over cover, so they lock onto enemies behind it too, within their
        // range (P6b), if someone on your side sees them (fog of war).
        const unseen = targets
          .filter(({ id }) => session.sees(id))
          .map((target) => ({ ...target, visible: true }));
        const def = { ...AIM_ASSIST, range: lobRange };
        locked = assistTarget(direction.heading(), from, unseen, def);
      }
    }
    if (locked !== undefined) {
      padAim = { point: locked.position, locked: locked.id };
      return { ...intent, aim: { kind: 'point', point: locked.position } };
    }
    const position = tank.transform.position;
    const bounds = session.simulation.arena ?? UNBOUNDED_FLOOR;
    const point = rangedAimPoint(position, direction, padRange.value, bounds);
    padAim = { point, locked: undefined };
    return {
      ...intent,
      aim: { kind: 'direction', direction, distance: point.distanceTo(position) },
    };
  };
  let lastAim: Vec2 | undefined;
  const fireLatch = new FireLatch();
  const frameGate = createFrameGate(debug.fps);
  let lastFrameMs: number | undefined;
  let shownState: FlowState | undefined;

  /** One frame of the battle behind the menu, if there is one; returns whether it is held still. */
  const runMenuBattle = (seconds: number): boolean => {
    const { battle, simulation } = session;
    if (battle === undefined) {
      return false;
    }
    const step = menuBattle.step(seconds, simulation.tickCount, battle.over);
    fade.set(step.dark);
    if (step.next) {
      void nextBattle();
      return false;
    }
    const ticks = step.run === 'opening' ? step.ticks : clock.advance(seconds);
    for (let i = 0; i < ticks && step.run !== 'still'; i++) {
      simulation.tick(new Map(), []);
    }
    const fighters = simulation.world
      .ofType(Vehicle)
      .map(({ id, transform, faction }) => ({ id, at: transform.position, side: faction }));
    if (step.run === 'opening') {
      menuCamera.cut(); // in the dark: the picture comes up already on a fight
    }
    const view = menuCamera.update(fighters, step.run === 'still' ? 0 : seconds, ({ id, at }, to) =>
      simulation.queries.lineOfSight(at, to, { viewer: id, throughSmoke: true }),
    );
    renderer.look(view);
    return step.run === 'still';
  };

  /** How long the previous frame's own work took (sim, effects, draw submission): for the FPS counter. */
  let lastCpuSeconds = 0;
  /** ...and how much of that was the sim's ticks (physics, AI, pathfinding). */
  let lastSimSeconds = 0;
  const frame = (nowMs: number): void => {
    requestAnimationFrame(frame);
    if (!frameGate(nowMs)) {
      return;
    }
    const elapsedSeconds = lastFrameMs === undefined ? 0 : (nowMs - lastFrameMs) / 1000;
    lastFrameMs = nowMs;
    fpsCounter.update(elapsedSeconds, lastCpuSeconds, lastSimSeconds, renderer.drawCalls);
    const cpuStarted = performance.now();
    let simSeconds = 0;

    // While a new run is being built nothing is drawn: the old run is disposed, and its
    // views must not be matched to the new run's entities (ids restart at 1).
    if (switching) {
      return;
    }
    const coopRun = switching ? undefined : coop?.takeRun();
    if (coopRun !== undefined) {
      void newRun('playing', coopRun.seed); // the other machine starts it too
      return;
    }
    const lobby = coop?.takeLobby();
    if (lobby !== undefined && showLobby()) {
      return; // a match just ended: back to the lobby
    }
    if (coop?.takePing() !== undefined && flow.state === 'title') {
      refreshLobby(); // a ping timed again: the lobby, if it is up, shows it
      if (titleMenus.screenKind === 'main') {
        menu.show(titleMenus.content(menu.selectedIndex));
      }
    }
    const before = flow.state;
    handleMenu(menuInput.read());
    if (switching) {
      return; // a menu choice just started a restart
    }
    if (coop !== undefined && before !== flow.state) {
      if (before === 'playing' && flow.state === 'paused') {
        coop.pause(true);
      } else if (before === 'paused' && flow.state === 'playing') {
        coop.pause(false);
      }
    }
    // Input is sampled once per frame; every tick this frame runs on the same command (T-56).
    // Outside steady play the tank idles, so the key that started or resumed the run doesn't fire.
    if (before !== 'playing' && flow.state === 'playing') {
      gate.block(); // just started or resumed: wait for the starting key to be let go
    }
    const steadyPlay = before === 'playing' && flow.state === 'playing';
    const raw = gate.filter(input.read(nowMs));
    const intent =
      view === 'top'
        ? padAimIntent(raw, steadyPlay, elapsedSeconds)
        : lookIntent(raw, steadyPlay, elapsedSeconds);
    const wanted = intentToCommand(
      intent,
      session.playerTank.transform,
      twinStick(),
      session.playerTank.def.locomotion.kind === 'wheeled',
    );
    if (placeClicked) {
      placeClicked = false;
      const at = wanted.aimPoint;
      const spawn =
        placing === undefined || at === undefined
          ? undefined
          : placedSpawn(placing, at, session.playerTank.transform.position);
      if (spawn !== undefined) {
        pendingDebug.push(spawn);
        setPlacing(undefined);
      }
    }
    const faced =
      view === 'top' || wanted.move === undefined
        ? wanted
        : { ...wanted, move: moveFacing(wanted.move, lookAim.heading) };
    const command = steadyPlay ? fireLatch.apply(faced) : IDLE_COMMAND;
    runPerformance.frame(elapsedSeconds, flow.ticking);
    // Your tank back after being destroyed (the sandbox) comes with its def's guns: fit your picks
    // again. A run's team keeps them itself, with any won from cards (`Team.fitting`).
    const tankNow = session.playerTank.id;
    if (tankNow !== fittedTank) {
      if (fittedTank !== undefined && weaponPicker !== undefined && !session.keepsLoadouts) {
        pendingDebug.push(...refitsForChoice(session.playerTank, weaponChoice));
      }
      fittedTank = tankNow;
    }
    const battleStill = runMenuBattle(elapsedSeconds);
    if (switching) {
      return; // the next battle is being built
    }
    const { simulation } = session;
    hitStop.update(elapsedSeconds);
    // Hit-stop holds the sim like pause does; the frame still renders (M6-1b).
    if (flow.ticking && !hitStop.frozen) {
      const steps = clock.advance(elapsedSeconds);
      const simStarted = performance.now();
      let ran = steps;
      if (coop === undefined) {
        for (let i = 0; i < steps; i++) {
          simulation.tick(new Map([[PLAYER_ID, command]]), i === 0 ? pendingDebug.splice(0) : []);
        }
      } else {
        ran = coop.step(simulation, steps, command, pendingDebug, nowMs);
      }
      simSeconds = (performance.now() - simStarted) / 1000;
      if (ran > 0) {
        fireLatch.consumed();
      }
    } else if (!flow.ticking) {
      coop?.idle(nowMs);
      fireLatch.consumed(); // menus: drop presses; a hit-stop keeps them for the next tick
    }
    simulation.events.flush();
    flow.update(elapsedSeconds);
    // The run's first tick has carried the boost: it is spent (boosts plan B4).
    if (boostQueued !== undefined && !pendingDebug.some((action) => action.kind === 'boost')) {
      runBoost = boostQueued;
      boostQueued = undefined;
      unlocks = spendBoost(unlocks, runBoost);
      saveUnlocks();
      if (boostCount(unlocks, runBoost) === 0) {
        chosenBoost = undefined;
        keepBoost();
      }
    }
    statsWait += flow.ticking ? elapsedSeconds : 0;
    if (statsWait >= STATS_SAVE_SECONDS || (flow.state === 'summary' && shownState !== 'summary')) {
      saveStats();
    }
    if (flow.state === 'summary' && earned === undefined && earnsStars()) {
      earned = runStars() * starFactor();
      unlocks = earn(unlocks, earned);
      saveUnlocks();
      runNews = newsOfRun();
    }

    if (flow.state !== shownState) {
      if (flow.state === 'playing') {
        setLooking(); // the cursor was on a menu: wait for it to move
      }
      shownState = flow.state;
      pauseMenus.reset(); // paused anew, or play resumed (in co-op, by either player)
      crosshairPanel.setOpen(false);
      if (flow.state === 'title') {
        titleMenus.toMain();
        refreshLobby();
      }
      const content = menuFor(
        flow.state,
        session,
        flow,
        debug.perf ? performanceTable(runPerformance.summary()) : undefined,
        {
          title: titleMenus.content(),
          unlocks,
          garage: () => garageMenus.content(),
          news: runNews,
          earned,
          summaryItems: summaryChoices(),
          pause: pauseMenus.content(),
          starFactor: starFactor(),
        },
        renderer,
      );
      if (content === undefined) {
        menu.hide();
      } else {
        menu.show(content);
      }
    }

    renderer.updateDebug({
      navGrid: simulation.navGrid,
      vehicles: simulation.world.ofType(Vehicle),
    });
    poseCamera();
    if (flow.state !== 'paused') {
      // Overhead only: in chase and first person cover already blocks your view (Brendan).
      session.updateFog(testPanel.fog && view === 'top', elapsedSeconds);
    }
    const shown = session.silhouetted();
    if (view === 'first') {
      shown.delete(session.playerTank.id); // you're inside it
    }
    renderer.setSilhouettes(shown, simulation.world.all(), session.outlinedInSmoke());
    // Paused, the world is drawn still: its effects, bodies and overlays wait too (S4).
    const paused = flow.state === 'paused';
    renderer.setPaused(paused || battleStill);
    renderer.render(simulation.world.all(), clock.alpha, session.playerTank.id, elapsedSeconds);
    const run = session.status;
    const overMenus = flow.state === 'title' || flow.state === 'garage';
    hud.setVisible(!overMenus && session.battle === undefined);
    hud.update(session.playerTank, run);
    hud.showTeam(teamRows(session.teamUnits()));
    crosshair.setGauges(crosshairGauges(hudState(session.playerTank).weapons), elapsedSeconds);
    hud.revealTank(
      renderer.screenPositionOf(session.playerTank.id, HUD_TANK_HEIGHT),
      HUD_TANK_REACH,
    );
    const inPlay = flow.state === 'playing' || flow.state === 'ending';
    if (session.roomRun !== undefined) {
      roomMap?.update(session.roomRun.floor, session.roomRun.status);
    }
    roomMap?.setVisible(inPlay || flow.state === 'paused');
    banner.update(run === undefined || !inPlay ? undefined : runHudState(run).banner);
    viewToast.update(elapsedSeconds);
    session.updateOverlays(paused ? 0 : elapsedSeconds);
    wakeLock.update(inPlay);
    touchControls?.update(flow.state === 'playing', controllerInUse());
    if (flow.state === 'playing') {
      touchControls?.setWeapons(touchWeapons());
    }
    const status = session.status;
    checkpoint.update(
      inPlay && status !== undefined && !('kind' in status) && status.phase === 'checkpoint'
        ? status.wave
        : undefined,
    );
    const offers =
      inPlay && status !== undefined && 'kind' in status && status.kind === 'campaign'
        ? status.offers
        : [];
    const mine = offers.find((offer) => offer.player === session.playerId);
    const picking = offers.find(
      (offer) => offer.player !== session.playerId && offer.picked === undefined,
    );
    cardPick.update(mine, picking === undefined ? undefined : `P${picking.player}`);
    killBoard.update(
      'KILLS',
      boardHeld && (inPlay || flow.state === 'paused')
        ? killBoardRows(session, renderer)
        : undefined,
    );
    if (coop !== undefined) {
      const partner = session.partnerTanks()[0];
      coopStatus?.placeTag(
        `P${coop.partner}`,
        partner === undefined ? undefined : renderer.screenPositionOf(partner.id, COOP_TAG_HEIGHT),
      );
    }
    showCrosshair(steadyPlay ? command.aimPoint : undefined);
    if (coop?.phase !== 'match' || flow.state !== 'title' || nowMs > COVER_LIMIT_MS) {
      liftCover(); // but not on the lobby shown while a match is being joined
    }
    lastCpuSeconds = (performance.now() - cpuStarted) / 1000;
    lastSimSeconds = simSeconds;
  };
  requestAnimationFrame(frame);
}

start().catch((error: unknown) => {
  liftCover();
  console.error('Hardpoint failed to start', error);
});
