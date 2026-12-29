import type { Renderer } from '../render/Renderer';
import {
  blastScale,
  clashStrength,
  CASINGS,
  SOLDIER_CASING_SCALE,
  casingOf,
  casingScaleOf,
  SHAKE_TRAUMA,
  visualScaleOf,
  flameStretch,
  type ImpactLook,
  type ImpactSurface,
  type CasingKind,
} from '../render/vfx/effects';
import { meetingPoint } from '../render/vfx/meetingPoint';
import { Projectile } from '../sim/combat/Projectile';
import { TICK_RATE } from '../sim/core/time';
import { TickQueue } from './TickQueue';
import type { WeaponDef } from '../sim/combat/WeaponDef';
import type { SimEvents } from '../sim/core/SimEvents';
import { Prop } from '../sim/arena/Prop';
import type { EntityId } from '../sim/core/Entity';
import { Hazard } from '../sim/hazards/Hazard';
import { Simulation } from '../sim/core/Simulation';
import { Vec2 } from '../sim/core/Vec2';
import { COOP_ARENA, SLICE_ARENA, WAVE_ARENA } from '../sim/defs/arenas';
import { WAVE_MAP_NAMES, WAVE_MAPS, type WaveMapName } from '../sim/defs/waveMaps';
import type { ArenaDef } from '../sim/arena/ArenaDef';
import { generateArena } from '../sim/arena/generateArena';
import type { FloorDef } from '../sim/arena/FloorDef';
import { generateFloor } from '../sim/arena/generateFloor';
import { Rng } from '../sim/core/Rng';
import { NAV_GRID } from '../sim/defs/ai';
import { ROOM_FLOOR, ROOM_RUN } from '../sim/defs/rooms';
import { RoomClearMode, type RoomStatus } from '../sim/modes/RoomClearMode';
import { BattleMode } from '../sim/modes/BattleMode';
import { MENU_BATTLE } from '../sim/defs/menuBattle';
import { CampaignMode } from '../sim/modes/CampaignMode';
import type { AlliedRun } from '../sim/modes/Team';
import { CAMPAIGN, CAMPAIGN_FLOOR } from '../sim/defs/campaign';
import type { VehicleDef } from '../sim/vehicles/VehicleDef';
import type { RunStatus } from '../ui/waveHud';
import { ENDLESS_WAVES, SLICE_WAVES } from '../sim/defs/waves';
import { ALLIES, CAMPAIGN_ALLIES } from '../sim/defs/allies';
import type { RunOutcome } from '../sim/modes/GameMode';
import { WaveSurvivalMode } from '../sim/modes/WaveSurvivalMode';
import { RapierPhysicsWorld } from '../sim/physics/RapierPhysicsWorld';
import type { Squad } from '../sim/ai/Squad';
import { InfantryController } from '../sim/vehicles/controllers/InfantryController';
import { PlayerController } from '../sim/vehicles/controllers/PlayerController';
import type { WeaponMount } from '../sim/combat/WeaponMount';
import { Vehicle } from '../sim/vehicles/Vehicle';
import type { PlayerId } from '../sim/vehicles/VehicleCommand';
import { PaintMarkers } from '../ui/PaintMarkers';
import { Toast } from '../ui/Toast';
import { AiStateLabels } from '../ui/AiStateLabels';
import { type Blast, blastOf, deathOf } from '../render/views/infantry/deathOf';
import { deathDegree } from '../render/views/wreck/deathDegree';
import type { Death } from '../render/views/infantry/deaths';
import { EdgeIndicators, type EdgeTarget } from '../ui/EdgeIndicators';
import { HealthOverlay } from '../ui/HealthOverlay';
import { BARRICADE_DEPLOYER } from '../sim/defs/weapons';
import { isDeployableName } from './weaponChoice';
import type { Hud } from '../ui/Hud';
import { TelegraphSigns } from '../ui/TelegraphSigns';
import type { DebugParams } from './debugParams';
import { playerVehicle } from './playerVehicle';
import { FogOfWar, type FogScene } from './FogOfWar';
import { DamageTally } from './DamageTally';
import { RunStats } from './RunStats';
import {
  DUMMY_RESPAWN_SECONDS,
  PLAYER_RESPAWN_SECONDS,
  dummySpots,
  populateDebugScene,
} from './debugScene';
import { DummyRange } from '../sim/debug/DummyRange';
import { ModeGroup } from '../sim/debug/ModeGroup';
import { PlayerRespawn } from '../sim/debug/PlayerRespawn';
import { TestBench } from '../sim/debug/TestBench';
import { TEST_SPAWNS } from './testPanelActions';
import type { TeamUnit } from '../ui/teamHud';

/** A hit on the player this hard or harder shakes the camera in full (an insurgent shell on the front: 7.8). */
const FULL_SHAKE_DAMAGE = 7.5;
/** How many recent blasts are kept to match a soldier's death to (`blastOf`): more than go off in one frame. */
const RECENT_BLASTS = 8;
/** Hits on the player below this are summed into one damage number (a heavy tank's machine gun). */
const SMALL_HIT = 2;

/** How far (u) above the barrel tip the fire-telegraph sign sits. */
const MUZZLE_SIGN_LIFT = 0.13;
/** Height (u) measured for edge arrows: about a hull's middle. */
const EDGE_HEIGHT = 0.8;
/**
 * Your outline in smoke: it starts `margin` u outside a screen's edge (the
 * drawn puffs reach a little past it) and is full `ramp` u further in.
 */
const SMOKE_OUTLINE = { margin: 1, ramp: 2.5 };

/** Shown when your sentry has no room to go down behind you (Brendan's wording), or your barricade ahead. */
const DEPLOY_BLOCKED_MESSAGE = {
  sentry: 'Sentry deployment obstructed',
  barricade: 'Barricade deployment obstructed',
} as const;

/** How far (u) ahead of a falling soldier to look for a wall, and how wide. */
const THROW = { furthest: 3.5, width: 0.1 };
/** How thick (u) a dead man's limb is, for keeping it out of cover. */
const LIMB = { width: 0.06 };
/** Doors shut in a run's first second were shut from the start: no dust. */
const DOORS_SETTLED_TICKS = TICK_RATE;

/** Where a barricade stands, kept from `BarricadeDeployed` for its effects once it's gone. */
interface BarricadePlace {
  readonly point: Vec2;
  readonly heading: number;
  readonly width: number;
}

/** Which gun fired: enough to find its mount. */
interface ShotRef {
  readonly shooter: EntityId;
  readonly hardpoint: string;
}

/** What a run needs from the app that outlives it. */
export interface SessionDeps {
  readonly debug: DebugParams;
  readonly renderer: Renderer;
  readonly hud: Hud;
  readonly playerId: PlayerId;
  /** Co-op (ADR-0010): every player, in seat order, `playerId` among them; the same on both machines. */
  readonly coopSeats?: readonly PlayerId[];
  /**
   * Nobody plays: two computer sides fight behind the main menu (menu battle
   * plan) on a random map. "Your tank" is then just one of them; the overlays
   * stay off.
   */
  readonly battle?: boolean;
  /** What the player drives, as the run is built (the garage); `?chassis=`'s when left out. */
  readonly vehicle?: () => VehicleDef;
  /** The player destroyed a tank: the app's hit-stop (M6-1b). */
  readonly onPlayerKill: () => void;
  /** One of the player's weapons hit an enemy: the crosshair's hitmarker (P13; deployables' hits show nothing, P14). */
  readonly onPlayerHit: (kill: boolean) => void;
  /** Called once when the sim reports `RunEnded`. */
  readonly onRunEnded: (outcome: RunOutcome) => void;
}

/**
 * One run (M5-4, plan D9): its `Simulation`, its game mode, and the overlays
 * that track its entities (fire warnings, health bars, AI labels). Restart
 * disposes this and builds a new one, so nothing from the old run can leak
 * into the next: there is no reset code to forget a field in. The renderer,
 * input, HUD and menus outlive it.
 */
export class GameSession {
  readonly simulation: Simulation;
  private tank: Vehicle;

  /**
   * The player's tank. In the sandbox it can respawn (`PlayerRespawn`) as a
   * new vehicle, so this finds the current one; while it's gone (destroyed,
   * waiting) it stays the last one, as before.
   */
  get playerTank(): Vehicle {
    if (this.simulation.world.get(this.tank.id) === undefined) {
      const next = this.deps.battle
        ? this.simulation.world.ofType(Vehicle)[0]
        : findPlayerTankIn(this.simulation, this.deps.playerId);
      this.tank = next ?? this.tank;
    }
    return this.tank;
  }
  /** The names of the weapons on the player's tank now. */
  private carriedWeapons(): string[] {
    return this.playerTank.mounts.map((mount) => mount.weapon.def.name);
  }
  /** The run's numbers for the summary (M5-5), counted from events. */
  readonly stats: RunStats;
  /**
   * Co-op: the other player's numbers, counted here from the same events
   * (both machines run the same game, so nothing crosses the network for them).
   */
  readonly partnerStats: RunStats | undefined;
  /** The computer allies' numbers together (their kills for the kill board and summary). */
  readonly allyStats: RunStats | undefined;
  private readonly waves: WaveSurvivalMode | undefined;
  private readonly rooms: RoomClearMode | undefined;
  private readonly campaign: CampaignMode | undefined;
  /** The menu battle, if that is what this is. */
  readonly battle: BattleMode | undefined;
  private readonly telegraphs: TelegraphSigns;
  private readonly overlay: HealthOverlay | undefined;
  /** Flame and burn damage summed into a few numbers a second. */
  private readonly tally = new DamageTally();
  private readonly aiLabels: AiStateLabels | undefined;
  private readonly paintMarkers = new PaintMarkers(document.body);
  /** Short messages, such as a deploy with no room. */
  private readonly toast = new Toast(document.body);
  private readonly edges: EdgeIndicators;
  private readonly fog = new FogOfWar();
  /** Casings waiting to be thrown out (the cannon's comes a moment after the shot). */
  private readonly casings = new TickQueue<ShotRef & { readonly kind: CasingKind }>();
  /** Where each crate stands and its size, to break it apart when it's destroyed (M6-4). */
  private readonly crates = new Map<
    EntityId,
    { readonly position: Vec2; readonly width: number; readonly depth: number }
  >();
  /** Sentries on the field (walker spike): they blow up small and shut down with sparks. */
  private readonly sentries = new Set<EntityId>();
  private readonly barricades = new Map<EntityId, BarricadePlace>();
  /** Shut doors (room clearing), for the dust when one opens. */
  private readonly doors = new Map<EntityId, BarricadePlace>();
  /** Each kind of vehicle seen this run, by name, for its picture on the summary (P47). */
  readonly vehicleDefs = new Map<string, VehicleDef>();
  /** What each tank and prop is made of, for impact effects. */
  private readonly surfaces = new Map<EntityId, ImpactSurface>();
  /**
   * Vehicles that will leave a wreck when destroyed, and their full health:
   * they explode on `WreckLeft`, as big as their death was hard (wrecks plan W3).
   */
  private readonly wreckers = new Map<EntityId, number>();
  /** Wrecks standing: one shot apart breaks into pieces (wrecks plan W4), unlike a barricade. */
  private readonly wrecks = new Set<EntityId>();
  /** The last few blasts, oldest first: a soldier one kills is thrown by how near he was (ragdoll plan R2). */
  private readonly blasts: Blast[] = [];

  /** Physics (Rapier's WASM) loads asynchronously, so sessions are built with this. */
  static async create(seed: number, deps: SessionDeps): Promise<GameSession> {
    return new GameSession(seed, await RapierPhysicsWorld.create(), deps);
  }

  private constructor(
    readonly seed: number,
    physics: RapierPhysicsWorld,
    private readonly deps: SessionDeps,
  ) {
    const { debug, playerId } = deps;
    const chosen = deps.vehicle?.() ?? playerVehicle(debug.chassis);
    const player = debug.invincible ? { ...chosen, invincible: true } : chosen;
    this.battle = deps.battle === true ? new BattleMode(MENU_BATTLE) : undefined;
    const mode = deps.battle === true ? 'battle' : debug.mode;
    this.waves =
      mode === 'waves'
        ? new WaveSurvivalMode(
            { ...SLICE_WAVES, player, endless: ENDLESS_WAVES },
            {
              playerId: deps.coopSeats?.[0] ?? playerId,
              partners: deps.coopSeats?.slice(1) ?? [],
              startWave: debug.wave,
              crowd: deps.coopSeats === undefined ? 1 : COOP_CROWD,
              ...(debug.allies ? { allies: ALLIES } : {}),
            },
          )
        : undefined;
    this.rooms = mode === 'rooms' ? roomRun(seed, player, playerId) : undefined;
    this.campaign =
      mode === 'campaign'
        ? new CampaignMode(
            { ...CAMPAIGN, player },
            generateFloor(new Rng(seed), CAMPAIGN_FLOOR, NAV_GRID),
            {
              playerId: deps.coopSeats?.[0] ?? playerId,
              partners: deps.coopSeats?.slice(1) ?? [],
              crowd: deps.coopSeats === undefined ? 1 : COOP_CROWD,
              doors: debug.doors,
              ...(debug.allies ? { allies: CAMPAIGN_ALLIES } : {}),
            },
          )
        : undefined;
    const run = this.battle ?? this.waves ?? this.rooms ?? this.campaign;
    this.simulation = new Simulation({
      seed,
      physics,
      arena:
        this.rooms?.floor.arena ??
        this.campaign?.floor.arena ??
        (this.battle === undefined ? undefined : battleArena(seed)) ??
        (this.waves === undefined
          ? SLICE_ARENA
          : deps.coopSeats !== undefined && debug.map === undefined
            ? COOP_ARENA // co-op's own, unless a map was picked (menus plan step 5)
            : waveArena(seed, debug.map)),
      ...(run === undefined
        ? {
            populate: (sim: Simulation) =>
              populateDebugScene(sim, {
                playerId,
                enemies: debug.enemies,
                infantry: debug.infantry,
                squad: debug.squad,
                player,
              }),
            mode: new ModeGroup([
              ...(debug.dummies === 'off'
                ? []
                : [new DummyRange(dummySpots(debug.dummies), DUMMY_RESPAWN_SECONDS)]),
              ...(debug.respawn
                ? [
                    new PlayerRespawn(
                      playerId,
                      player,
                      SLICE_ARENA.playerStart,
                      PLAYER_RESPAWN_SECONDS,
                    ),
                  ]
                : []),
            ]),
          }
        : { mode: run }),
      ...(debug.armor === undefined ? {} : { armorRule: debug.armor }),
      wrecks: debug.wrecks,
      bench: new TestBench({
        gates: SLICE_WAVES,
        ...(this.waves === undefined && this.campaign === undefined
          ? {}
          : {
              waves: this.waves ?? this.campaign,
              loadouts: this.waves ?? this.campaign,
              boosts: this.waves ?? this.campaign,
            }),
        ...(this.campaign === undefined ? {} : { cards: this.campaign }),
        invincible: debug.invincible,
      }),
    });
    this.tank =
      this.battle === undefined
        ? findPlayerTank(this.simulation, playerId)
        : firstVehicle(this.simulation);
    this.stats = new RunStats(this.playerTank.id, this.carriedWeapons(), isDeployableName);
    const partner = this.partnerTanks()[0];
    this.partnerStats =
      deps.coopSeats === undefined || partner === undefined
        ? undefined
        : new RunStats(
            partner.id,
            partner.mounts.map((mount) => mount.weapon.def.name),
            isDeployableName,
          );
    const ally = this.simulation.world
      .ofType(Vehicle)
      .find((vehicle) => this.allied?.isAlly(vehicle.id) === true);
    this.allyStats = ally === undefined ? undefined : new RunStats(ally.id, [], isDeployableName);
    this.telegraphs = new TelegraphSigns(document.body);
    this.overlay =
      debug.hp && this.battle === undefined ? new HealthOverlay(document.body) : undefined;
    this.aiLabels =
      debug.ai && this.battle === undefined ? new AiStateLabels(document.body) : undefined;
    this.edges = new EdgeIndicators(document.body);
    this.subscribe();
  }

  /**
   * Which tanks may show through cover this frame (M6-7b, GDD §7): the player
   * always; an enemy only while the player's tank has line of sight to it
   * (the AI's own query), so cover still hides enemies from you.
   */
  /** Whose input drives this machine's tank (co-op: its seat, 1 or 2). */
  get playerId(): PlayerId {
    return this.deps.playerId;
  }

  /** Co-op: the other player's seat; undefined outside co-op. */
  get partnerId(): PlayerId | undefined {
    return this.deps.coopSeats?.find((seat) => seat !== this.deps.playerId);
  }

  /**
   * Who fights beside you, for the HUD's team list: the other player (co-op;
   * `down` while their tank is gone) and each allied unit, by its spawn
   * button's name.
   */
  teamUnits(): TeamUnit[] {
    const partner = this.partnerId;
    const units: TeamUnit[] = [];
    if (partner !== undefined) {
      const tank = this.partnerTanks()[0];
      units.push({ label: `P${partner}`, size: 1, alive: tank === undefined ? [] : [tank.health] });
    }
    for (const group of this.allied?.allyGroups ?? []) {
      const alive = group.members.flatMap((id) => {
        const member = this.simulation.world.get(id);
        return member instanceof Vehicle && !member.health.depleted ? [member.health] : [];
      });
      const label =
        TEST_SPAWNS.find(({ enemy }) => enemy === group.def)?.label ?? group.def.vehicle.name;
      units.push({ label, size: group.size, alive });
    }
    return units;
  }

  /** Co-op: the other player's tanks (none outside co-op). */
  partnerTanks(): Vehicle[] {
    return this.simulation.world
      .ofType(Vehicle)
      .filter(
        (vehicle) =>
          vehicle.controller instanceof PlayerController &&
          vehicle.controller.playerId !== this.deps.playerId,
      );
  }

  private isPartner(id: EntityId): boolean {
    return this.deps.coopSeats !== undefined && this.partnerTanks().some((v) => v.id === id);
  }

  silhouetted(): Set<EntityId> {
    if (this.battle !== undefined) {
      return new Set(); // nobody's own tank to show
    }
    const tank = this.playerTank;
    const shown = new Set<EntityId>([tank.id]);
    const { queries } = this.simulation;
    const from = tank.turretPivot();
    for (const vehicle of queries.vehicles()) {
      if (vehicle.faction === tank.faction) {
        if (this.isPartner(vehicle.id)) {
          shown.add(vehicle.id); // co-op: your partner, like you, always
        }
        continue;
      }
      const sight = { viewer: tank.id, target: vehicle.id };
      if (queries.lineOfSight(from, vehicle.transform.position, sight)) {
        shown.add(vehicle.id);
      }
    }
    return shown;
  }

  /**
   * How much the player's tank is hidden in smoke, 0 … 1 (walker spike;
   * Brendan: show your outline there, as behind cover, without it snapping on
   * and off). It rises over the last `SMOKE_OUTLINE.ramp` u into a screen and
   * thins with it, so the outline fades in and out. Enemies never get one.
   */
  outlinedInSmoke(): Map<EntityId, number> {
    const tank = this.playerTank;
    const at = tank.transform.position;
    let amount = 0;
    for (const hazard of this.simulation.world.ofType(Hazard)) {
      const smoke = hazard.smoke;
      if (smoke === undefined) {
        continue;
      }
      const inside = smoke.radius + SMOKE_OUTLINE.margin - hazard.transform.position.distanceTo(at);
      amount = Math.max(amount, Math.min(1, Math.max(0, inside / SMOKE_OUTLINE.ramp)));
    }
    return new Map<EntityId, number>(amount > 0 ? [[tank.id, amount]] : []);
  }

  /** Whether the mode keeps the players' weapons for the tanks they come back in (wave runs, the campaign). */
  get keepsLoadouts(): boolean {
    return this.waves !== undefined || this.campaign !== undefined;
  }

  /** The run's status for the HUD; undefined in the sandbox. */
  get status(): RunStatus | undefined {
    return this.waves?.status ?? this.rooms?.status ?? this.campaign?.status;
  }

  /** The run with computer allies in it (a wave run or the campaign); undefined in others. */
  private get allied(): AlliedRun | undefined {
    return this.waves ?? this.campaign;
  }

  /** The floor of rooms and where the run is on it, for the map; undefined in other modes. */
  get roomRun(): { readonly floor: FloorDef; readonly status: RoomStatus } | undefined {
    if (this.campaign !== undefined) {
      return { floor: this.campaign.floor, status: this.campaign.mapStatus };
    }
    return this.rooms && { floor: this.rooms.floor, status: this.rooms.status };
  }

  /** Once per frame after rendering: overlays that follow entities on screen. */
  updateOverlays(frameSeconds: number): void {
    this.ejectDueCasings();
    if (this.battle !== undefined) {
      return;
    }
    this.toast.update(frameSeconds);
    const { renderer } = this.deps;
    const vehicles = this.simulation.world.ofType(Vehicle);
    const projector = {
      vehicle: (id: EntityId, height = 1.6) => renderer.screenPositionOf(id, height),
      point: (point: Vec2, height: number) => renderer.groundToScreen(point, height),
    };
    for (const { point, damage } of this.tally.update(frameSeconds)) {
      this.overlay?.recordHit(point, damage);
    }
    // Brief bars over enemies only: your own health is on the HUD (P5).
    // None for soldiers: two hits and they're down.
    const enemies = vehicles.filter(
      (vehicle) =>
        vehicle.faction !== this.playerTank.faction &&
        vehicle.infantry === undefined &&
        this.sees(vehicle.id),
    );
    const allies = vehicles.filter((vehicle) => this.allied?.isAlly(vehicle.id) === true);
    this.overlay?.update(enemies, projector, frameSeconds, allies);
    this.aiLabels?.update(vehicles, projector.vehicle);
    this.paintMarkers.update(
      this.playerTank.mounts.flatMap((mount) => mount.painter?.targets ?? []),
      (id) => renderer.screenPositionOf(id, 0.8),
    );
    this.telegraphs.update(
      (shooter, hardpoint) => {
        const vehicle = vehicles.find((candidate) => candidate.id === shooter);
        return vehicle && renderer.muzzleScreenPosition(vehicle, hardpoint, MUZZLE_SIGN_LIFT);
      },
      frameSeconds,
      (shooter) => this.sees(shooter),
    );
    this.edges.update(
      this.edgeTargets(vehicles),
      window.innerWidth,
      window.innerHeight,
      frameSeconds,
    );
  }

  /** Enemies, and gates in their spawn warning, for the off-screen arrows (M5-6b). */
  private edgeTargets(vehicles: readonly Vehicle[]): EdgeTarget[] {
    const { renderer } = this.deps;
    const { faction, transform } = this.playerTank;
    const distance = (vehicle: Vehicle): number =>
      vehicle.transform.position.distanceTo(transform.position);
    const seen = new Set<Squad>();
    const enemies = vehicles
      .filter((vehicle) => vehicle.faction !== faction && this.fog.sees(vehicle.id))
      .sort((a, b) => distance(a) - distance(b))
      .filter(({ controller }) => {
        // One arrow per squad, at its nearest soldier.
        const squad = controller instanceof InfantryController ? controller.squad : undefined;
        const first = squad === undefined || !seen.has(squad);
        if (squad !== undefined) {
          seen.add(squad);
        }
        return first;
      })
      .map((vehicle): EdgeTarget => ({
        key: `enemy-${vehicle.id}`,
        kind: 'enemy',
        at: renderer.edgePoint(
          (renderer.drawnTransformOf(vehicle.id) ?? vehicle.transform).position,
          EDGE_HEIGHT,
        ),
      }));
    const gates = this.edges.warnedGates.map((name): EdgeTarget => {
      const gate = this.simulation.arena?.def.gates.find((candidate) => candidate.name === name);
      return {
        key: `gate-${name}`,
        kind: 'gate',
        at: gate && renderer.edgePoint(gate.position, EDGE_HEIGHT),
      };
    });
    return [...gates, ...enemies];
  }

  dispose(): void {
    this.simulation.dispose();
    this.telegraphs.dispose();
    this.overlay?.dispose();
    this.aiLabels?.dispose();
    this.paintMarkers.dispose();
    this.toast.dispose();
    this.edges.dispose();
  }

  /**
   * Remembers what each tank and prop is made of when it appears, because a
   * tank destroyed by a shot is already gone from the world when that shot's
   * `ProjectileImpact` is delivered (end of the tick).
   */
  private noteSurface(id: EntityId): void {
    const entity = this.simulation.world.get(id);
    if (entity instanceof Vehicle) {
      // Shots that hit soldiers kick up dust, not sparks.
      this.surfaces.set(id, entity.infantry === undefined ? 'metal' : 'stone');
      this.vehicleDefs.set(entity.def.name, entity.def);
      if (this.deps.debug.wrecks && entity.def.leavesWreck === true) {
        this.wreckers.set(id, entity.def.health);
      }
      const friend = entity.faction === this.playerTank.faction;
      for (const stats of [this.stats, this.partnerStats, this.allyStats]) {
        stats?.onVehicleSeen(id, entity.def.name, friend);
      }
      if (this.allied?.isAlly(id) === true) {
        this.allyStats?.onPlayerVehicle(id);
      }
      const { controller } = entity;
      if (controller instanceof PlayerController && controller.playerId === this.deps.playerId) {
        this.stats.onPlayerVehicle(id);
        this.stats.setLoadout(entity.mounts.map((mount) => mount.weapon.def.name));
        this.deps.hud.resetWeapons(); // perhaps another vehicle, with other weapons
      } else if (controller instanceof PlayerController) {
        this.partnerStats?.onPlayerVehicle(id);
      }
    } else if (entity instanceof Prop && entity.kind === 'barricade') {
      this.surfaces.set(id, 'metal');
    } else if (entity instanceof Prop && entity.kind === 'wreck') {
      this.surfaces.set(id, 'metal');
      this.wrecks.add(id);
    } else if (entity instanceof Prop && entity.kind === 'door') {
      this.surfaces.set(id, 'metal');
      this.noteDoor(id, entity);
    } else if (entity instanceof Prop) {
      this.surfaces.set(id, entity.destructible ? 'wood' : 'stone');
      if (entity.destructible) {
        this.crates.set(id, { position: entity.transform.position, ...entity.size });
      }
    }
  }

  /** A door shut: remembered for when it opens, with dust if it just slammed (not the ones shut from the start). */
  private noteDoor(id: EntityId, { transform, size }: Prop): void {
    const across = size.width >= size.depth;
    const place = {
      point: transform.position,
      heading: across ? 0 : Math.PI / 2,
      width: Math.max(size.width, size.depth),
    };
    this.doors.set(id, place);
    if (this.simulation.tickCount > DOORS_SETTLED_TICKS) {
      this.deps.renderer.barricadeDeployed(place.point, place.heading, place.width);
    }
  }

  /** A door opened: dust where it stood. */
  private doorOpened(id: EntityId): void {
    const place = this.doors.get(id);
    if (place !== undefined) {
      this.deps.renderer.barricadeLowered(place.point, place.heading, place.width);
      this.doors.delete(id);
    }
  }

  /**
   * A barricade or wreck hit: a damage number and a flash, like a tank's; when
   * it goes, a barricade's sparks and smoke, or a wreck's pieces (W4).
   */
  private barricadeHit(hit: SimEvents['BarricadeHit']): void {
    const { renderer } = this.deps;
    if (hit.continuous === true) {
      this.tally.add(hit.barricade, hit.point, hit.damage);
    } else {
      this.overlay?.recordHit(hit.point, hit.damage);
      renderer.hitFlash(hit.barricade);
    }
    if (hit.destroyed && this.wrecks.delete(hit.barricade)) {
      renderer.wreckShotApart(hit.barricade, hit.point);
      return;
    }
    if (this.wrecks.has(hit.barricade)) {
      renderer.wreckStruck(hit.barricade, hit.point, hit.healthLeft);
    }
    const place = this.barricades.get(hit.barricade);
    if (hit.destroyed && place !== undefined) {
      renderer.barricadeDestroyed(place.point, place.heading, place.width);
      this.barricades.delete(hit.barricade);
    }
  }

  /** Vehicles rammed each other: sparks where they met, and a shake if you were one of them (GDD §8). */
  private clash({ a, b, impulse }: SimEvents['VehiclesCollided']): void {
    const strength = clashStrength(impulse);
    const first = this.simulation.world.get(a);
    const second = this.simulation.world.get(b);
    // Either may have been destroyed on the same tick: its explosion shows instead.
    if (strength === 0 || !(first instanceof Vehicle) || !(second instanceof Vehicle)) {
      return;
    }
    this.deps.renderer.clash(meetingPoint(first, second), strength);
    if (this.playerTank.id === a || this.playerTank.id === b) {
      this.deps.renderer.shake(SHAKE_TRAUMA.clash * strength);
    }
  }

  /** How a soldier dies, and how far he can be thrown before something stops him. */
  private deathAt(hit: SimEvents['Hit'], at: Vec2, attacker: Vec2 | undefined): Death {
    const death = deathOf(hit, at, attacker);
    const end = at.add(Vec2.fromHeading(death.push).scale(THROW.furthest));
    const { queries } = this.simulation;
    const stop = queries.firstHitPoint(at, end, THROW.width, hit.target);
    // A friend or a tank may have moved by the time he gets there.
    const moves = queries.firstVehicleHit(at, end, THROW.width, hit.target) !== undefined;
    // Cover only: a friend or a tank may have moved by the time he lands.
    const probe = (from: Vec2, to: Vec2): Vec2 | undefined =>
      queries.firstVehicleHit(from, to, LIMB.width, hit.target) === undefined
        ? queries.firstHitPoint(from, to, LIMB.width, hit.target)
        : undefined;
    const room = stop === undefined || moves ? {} : { room: at.distanceTo(stop) };
    const blast = blastOf(hit, this.blasts);
    const driver = death.cause === 'run-over' ? this.simulation.world.get(hit.attacker) : undefined;
    const runBy = driver instanceof Vehicle ? { runBy: driver.linearVelocity } : {};
    return { ...death, ...room, probe, ...(blast === undefined ? {} : { blast }), ...runBy };
  }

  /** Hit flash on the tank hit; shake when the player is hit or a tank dies nearby; hit-stop on the player's kills (M6-1b). */
  private feelHit(hit: SimEvents['Hit']): void {
    const { renderer, onPlayerKill } = this.deps;
    if (hit.continuous === true && !hit.destroyed) {
      return; // flames on the tank show it instead
    }
    renderer.hitFlash(hit.target);
    if (hit.destroyed && this.sentries.delete(hit.target)) {
      renderer.sentryDestroyed(hit.target, hit.point);
    } else if (hit.destroyed && this.surfaces.get(hit.target) === 'metal') {
      // One that leaves a wreck explodes on `WreckLeft`, which says how hard it died.
      if (!this.wreckers.has(hit.target)) {
        renderer.explode(hit.target, hit.point);
      }
    } else if (hit.destroyed) {
      const at = renderer.drawnTransformOf(hit.target)?.position;
      const attacker = renderer.drawnTransformOf(hit.attacker)?.position;
      renderer.soldierDown(hit.target, hit.point, at && this.deathAt(hit, at, attacker));
    }
    const player = this.playerTank.id;
    if (hit.target === player) {
      // A machine gun's dozen hits a second must not shake like a dozen shells (M7-2b).
      renderer.shake(SHAKE_TRAUMA.playerHit * Math.min(1, hit.damage / FULL_SHAKE_DAMAGE));
    }
    if (!hit.destroyed) {
      return;
    }
    const near =
      hit.point.distanceTo(this.playerTank.transform.position) <= SHAKE_TRAUMA.nearbyRadius;
    if (near && hit.target !== player && this.surfaces.get(hit.target) === 'metal') {
      renderer.shake(SHAKE_TRAUMA.nearbyKill);
    }
    // No freeze per soldier: sweeping a squad would stutter.
    if (
      hit.attacker === player &&
      this.stats.hitSource(hit) !== undefined && // not for one of your own side
      this.surfaces.get(hit.target) === 'metal'
    ) {
      onPlayerKill();
    }
  }

  /**
   * A projectile's gun's `visualScale`, for its impact. The shot is still in
   * the world when its impact is delivered (it is parked a tick), but if
   * several ticks ran this frame it may be gone: then 1.
   */
  /** The visual scale of `shooter`'s weapon called `weapon`; 1 if the shooter is gone. */
  private scaleOfWeapon(shooter: EntityId, weapon: string): number {
    const vehicle = this.simulation.world.get(shooter);
    const mount =
      vehicle instanceof Vehicle
        ? vehicle.mounts.find((candidate) => candidate.weapon.def.name === weapon)
        : undefined;
    return mount === undefined ? 1 : visualScaleOf(mount.weapon.def);
  }

  /** How a vehicle's named weapon draws its shots ('missile' if the vehicle is gone). */
  private lookOfWeapon(shooter: EntityId, weapon: string): ImpactLook {
    const vehicle = this.simulation.world.get(shooter);
    const mount =
      vehicle instanceof Vehicle
        ? vehicle.mounts.find((candidate) => candidate.weapon.def.name === weapon)
        : undefined;
    return mount?.weapon.def.projectile.look ?? 'missile';
  }

  private scaleOfShot(id: EntityId): number {
    const shot = this.simulation.world.get(id);
    return shot instanceof Projectile ? visualScaleOf(shot.weapon) : 1;
  }

  /** Whether a shot is a cannon shell or an MG tracer, from the shooter's weapon on that hardpoint. */
  private lookOf(shot: ShotRef): ImpactLook {
    return this.mountOf(shot)?.mount.weapon.def.projectile.look ?? 'tracer';
  }

  /**
   * Every gun shot leaves a casing (M6-2b; missiles don't): MG brass at once, the cannon's case
   * `CASINGS.cannon.delay` later, during the reload (Brendan). Delays count sim
   * ticks, so pause and hit-stop hold them back too.
   */
  private scheduleCasing(shot: ShotRef): void {
    const weapon = this.mountOf(shot)?.mount.weapon.def;
    const kind = weapon && casingOf(weapon);
    if (kind === undefined) {
      return;
    }
    const delayTicks = Math.round(CASINGS[kind].delay * TICK_RATE);
    this.casings.add(this.simulation.tickCount + delayTicks, { ...shot, kind });
    if (delayTicks === 0) {
      this.ejectDueCasings();
    }
  }

  /**
   * Fog of war, once per frame before drawing (`on`: the overhead view,
   * with the playtest panel's switch on): what you, your partner, your allies and your sentries see. Reads
   * the world, never writes it.
   */
  updateFog(on: boolean, seconds: number): void {
    const { world, arena } = this.simulation;
    const vehicles = world.ofType(Vehicle);
    const { faction, id: you } = this.playerTank;
    const [width, depth] = arena ? [arena.halfWidth, arena.halfDepth] : [0, 0];
    const scene: FogScene = {
      eyes: vehicles
        .filter((vehicle) => vehicle.faction === faction)
        .sort((a, b) => Number(b.id === you) - Number(a.id === you))
        .map((vehicle) => ({ id: vehicle.id, at: vehicle.turretPivot() })),
      targets: vehicles
        .filter((vehicle) => vehicle.faction !== faction)
        .map(({ id, transform, def }) => ({ id, transform, hull: def.hull })),
      cover: [
        ...(arena?.def.innerWalls ?? []),
        ...world.ofType(Prop).map(({ transform, size }) => ({
          center: transform.position,
          heading: transform.heading,
          ...size,
        })),
      ],
      bounds: { minX: -width, maxX: width, minZ: -depth, maxZ: depth },
      smoke: world
        .ofType(Hazard)
        .flatMap(({ smoke, transform }) =>
          smoke === undefined ? [] : [{ center: transform.position, radius: smoke.radius }],
        ),
    };
    this.fog.update(on && arena !== undefined, scene, seconds);
    this.deps.renderer.setFog(this.fog.fading, this.fog.takeGround());
  }

  /** Whether the fog of war lets you see this vehicle: your own side always. */
  sees(id: EntityId): boolean {
    const vehicle = this.simulation.world.get(id);
    const own = vehicle instanceof Vehicle && vehicle.faction === this.playerTank.faction;
    return own || this.fog.sees(id);
  }

  /** Throws out casings now due, from where each gun's breech is *now* (the tank may have moved). */
  private ejectDueCasings(): void {
    for (const due of this.casings.takeDue(this.simulation.tickCount)) {
      const found = this.mountOf(due);
      const breech = this.breechOf(due);
      if (found !== undefined && breech !== undefined && this.sees(due.shooter)) {
        this.deps.renderer.ejectCasing(
          due.shooter,
          due.hardpoint,
          due.kind,
          breech,
          found.vehicle.mountFacing(found.mount),
          casingScaleOf(found.mount.weapon.def) *
            (found.vehicle.infantry === undefined ? 1 : SOLDIER_CASING_SCALE),
        );
      }
    }
  }

  /**
   * Where the gun's barrel meets its hardpoint (the hardpoint's place on the
   * turret or hull): casings are thrown from here (M6-2b).
   */
  private breechOf(shot: ShotRef): Vec2 | undefined {
    const found = this.mountOf(shot);
    return found?.vehicle.mountBase(found.mount);
  }

  private mountOf(shot: ShotRef): { vehicle: Vehicle; mount: WeaponMount } | undefined {
    const vehicle = this.simulation.world.get(shot.shooter);
    if (!(vehicle instanceof Vehicle)) {
      return undefined;
    }
    const mount = vehicle.mounts.find((candidate) => candidate.hardpoint.id === shot.hardpoint);
    return mount === undefined ? undefined : { vehicle, mount };
  }

  /** Walls (no target) are stone. */
  private surfaceOf(target: EntityId | undefined): ImpactSurface {
    return (target === undefined ? undefined : this.surfaces.get(target)) ?? 'stone';
  }

  /** Sim events → effects. Delivered by `flush()` after the frame's ticks, never mid-tick. */
  private subscribe(): void {
    const { events } = this.simulation;
    const { renderer, hud, onRunEnded } = this.deps;
    events.on('EntitySpawned', ({ id }) => this.noteSurface(id));
    events.on('EntityDestroyed', ({ id }) => {
      this.doorOpened(id);
      // A crate is gone from the world by now; break it where we saw it (props don't move).
      const crate = this.crates.get(id);
      if (crate !== undefined) {
        renderer.breakCrate(crate.position, crate.width, crate.depth);
        this.crates.delete(id);
      }
    });
    events.on('ProjectileImpact', ({ projectile, point, look, target, normal }) =>
      renderer.impact(point, look, this.surfaceOf(target), normal, this.scaleOfShot(projectile)),
    );
    events.on('BeamFired', ({ shooter, weapon, from, to }) =>
      renderer.beam(from, to, this.scaleOfWeapon(shooter, weapon)),
    );
    events.on('VehiclesCollided', (impact) => this.clash(impact));
    events.on('Explosion', ({ point, radius, attacker, weapon }) => {
      this.blasts.push({ center: point, radius, weapon });
      if (this.blasts.length > RECENT_BLASTS) {
        this.blasts.shift();
      }
      renderer.blast(point, radius, this.lookOfWeapon(attacker, weapon));
      if (point.distanceTo(this.playerTank.transform.position) <= SHAKE_TRAUMA.nearbyRadius) {
        renderer.shake(SHAKE_TRAUMA.missileBlast * blastScale(radius));
      }
    });
    events.on('EmpBurst', ({ point, radius, struck }) => renderer.empBurst(point, radius, struck));
    events.on('SmokePopped', ({ point }) => renderer.smokePopped(point));
    events.on('DeployBlocked', ({ vehicle, weapon }) => {
      if (vehicle === this.playerTank.id) {
        const barricade = weapon === BARRICADE_DEPLOYER.name;
        this.toast.show(DEPLOY_BLOCKED_MESSAGE[barricade ? 'barricade' : 'sentry']);
      }
    });
    events.on('BarricadeDeployed', ({ barricade, point, heading }) => {
      const prop = this.simulation.world.get(barricade);
      const width = prop instanceof Prop ? prop.size.width : 0;
      this.barricades.set(barricade, { point, heading, width });
      renderer.barricadeDeployed(point, heading, width);
    });
    events.on('BarricadeHit', (hit) => this.barricadeHit(hit));
    events.on('WreckLeft', ({ vehicle, point, death }) => {
      const health = this.wreckers.get(vehicle);
      this.wreckers.delete(vehicle);
      renderer.explode(vehicle, point, deathDegree(death, health ?? 1));
    });
    events.on('WreckBurntOut', ({ wreck }) => {
      this.wrecks.delete(wreck);
      renderer.wreckBurntOut(wreck);
    });
    events.on('BarricadeLowered', ({ barricade }) => {
      const place = this.barricades.get(barricade);
      if (place !== undefined) {
        renderer.barricadeLowered(place.point, place.heading, place.width);
        this.barricades.delete(barricade);
      }
    });
    events.on('SentryDeployed', (deployed) => {
      const { sentry, point } = deployed;
      this.stats.onSentryDeployed(deployed);
      this.partnerStats?.onSentryDeployed(deployed);
      this.allyStats?.onSentryDeployed(deployed);
      this.sentries.add(sentry);
      renderer.sentryDeployed(point);
    });
    events.on('VehicleExpired', ({ vehicle, point }) => {
      if (this.sentries.delete(vehicle)) {
        renderer.sentryShutDown(point);
      }
    });
    events.on('GateWarning', ({ gate, seconds }) => {
      renderer.warnGate(gate, seconds);
      this.edges.warnGate(gate, seconds);
    });
    events.on('ShotTelegraphed', ({ shooter, hardpoint, seconds }) => {
      if (this.battle === undefined) {
        this.telegraphs.start(shooter, hardpoint, seconds);
      }
    });
    events.on('TelegraphCancelled', ({ shooter, hardpoint }) =>
      this.telegraphs.end(shooter, hardpoint),
    );
    events.on('ShotFired', (shot) => {
      const weapon = this.mountOf(shot)?.mount.weapon.def;
      const scale = weapon === undefined ? 1 : visualScaleOf(weapon);
      if (shot.shooter === this.playerTank.id) {
        const look = this.lookOf(shot);
        if (look === 'shell') {
          renderer.shake(SHAKE_TRAUMA.playerCannon * scale);
        } else if (look === 'tracer' && scale > 1) {
          renderer.shake(SHAKE_TRAUMA.playerHeavyMg * scale);
        } else if (look === 'slug') {
          renderer.shake(SHAKE_TRAUMA.playerSlug);
        } else if (look === 'rail') {
          renderer.shake(SHAKE_TRAUMA.playerRail);
        }
      }
      renderer.shotFired(
        shot.shooter,
        shot.hardpoint,
        shot.origin,
        shot.heading,
        this.lookOf(shot),
        scale,
        flameStretchOf(shot.reach, weapon),
        beamOf(shot, weapon),
      );
      this.scheduleCasing(shot);
      this.telegraphs.end(shot.shooter, shot.hardpoint);
      this.stats.onShotFired(shot);
      this.partnerStats?.onShotFired(shot);
      this.allyStats?.onShotFired(shot);
    });
    events.on('Hit', (hit) => {
      // Out of sight (fog of war), a hit shows no number: only the hitmarker tells you.
      const small = hit.target === this.playerTank.id && hit.damage < SMALL_HIT;
      if (this.battle !== undefined) {
        // Watched, not played: no numbers.
      } else if (hit.continuous === true || small) {
        // Flames, burning and machine gun hits on you: one number a few times a second.
        if (this.sees(hit.target)) {
          this.tally.add(hit.target, hit.point, hit.damage);
        }
      } else if (this.sees(hit.target)) {
        this.overlay?.recordHit(hit.point, hit.damage);
      }
      this.overlay?.noteHit(hit.target);
      this.stats.onHit(hit);
      this.partnerStats?.onHit(hit);
      this.allyStats?.onHit(hit);
      this.feelHit(hit);
      // Afterburn is no shot: it only counts when it kills.
      if (this.stats.hitSource(hit) === 'weapon' && (hit.burning !== true || hit.destroyed)) {
        this.deps.onPlayerHit(hit.destroyed);
      }
    });
    events.on('BreatherStarted', ({ repaired, vehicle }) => {
      if (vehicle === undefined || vehicle === this.playerTank.id) {
        hud.flashRepair(repaired);
      }
    });
    events.on('VehicleRefitted', ({ vehicle }) => {
      if (vehicle === this.playerTank.id) {
        this.stats.setLoadout(this.carriedWeapons());
      }
      renderer.rebuildView(vehicle);
      if (vehicle === this.playerTank.id) {
        hud.resetWeapons();
      }
    });
    events.on('WaveCleared', () => {
      this.stats.onWaveCleared();
      this.partnerStats?.onWaveCleared();
    });
    events.on('RunEnded', ({ outcome }) => {
      this.stats.setTicks(this.simulation.tickCount);
      this.partnerStats?.setTicks(this.simulation.tickCount);
      this.allyStats?.setTicks(this.simulation.tickCount);
      onRunEnded(outcome);
    });
  }
}

/** The vehicle driven by `playerId`; input needs its transform to resolve stick aim and `direct` driving. */
function findPlayerTank(simulation: Simulation, playerId: PlayerId): Vehicle {
  const tank = findPlayerTankIn(simulation, playerId);
  if (tank === undefined) {
    throw new Error(`No vehicle for player ${playerId}`);
  }
  return tank;
}

function findPlayerTankIn(simulation: Simulation, playerId: PlayerId): Vehicle | undefined {
  return simulation.world
    .ofType(Vehicle)
    .find(
      (vehicle) =>
        vehicle.controller instanceof PlayerController && vehicle.controller.playerId === playerId,
    );
}

function firstVehicle(simulation: Simulation): Vehicle {
  const vehicle = simulation.world.ofType(Vehicle)[0];
  if (vehicle === undefined) {
    throw new Error('A battle with nobody in it');
  }
  return vehicle;
}

/** The menu battle's map: any of the wave maps, or cover generated from the seed as often as two of them. */
function battleArena(seed: number): ArenaDef {
  const pick = new Rng(seed).int(0, WAVE_MAP_NAMES.length + 1);
  return waveArena(seed, WAVE_MAP_NAMES[pick]);
}

/** Each wave run gets its own arena, or the room picked with `?map=`; the sandbox keeps the hand-made one. */
/** Co-op: each wave brings this many times the enemies (two players). */
const COOP_CROWD = 1.5;

function waveArena(seed: number, map: WaveMapName | undefined): ArenaDef {
  return map === undefined ? generateArena(new Rng(seed), WAVE_ARENA, NAV_GRID) : WAVE_MAPS[map];
}

/** A room-clearing run on the floor `seed` makes: the same seed is the same floor and fights. */
function roomRun(seed: number, player: VehicleDef, playerId: PlayerId): RoomClearMode {
  const floor = generateFloor(new Rng(seed), ROOM_FLOOR, NAV_GRID);
  return new RoomClearMode({ ...ROOM_RUN, player }, floor, { playerId });
}

/** A beam's reach and def (for its falloff); undefined for other shots. */
function beamOf(
  shot: SimEvents['ShotFired'],
  weapon: WeaponDef | undefined,
): { reach: number; def: NonNullable<WeaponDef['beam']> } | undefined {
  const def = weapon?.beam;
  if (def === undefined || shot.reach === undefined) {
    return undefined;
  }
  return { reach: shot.reach, def };
}

/** How a flame's burst is stretched for the weapon's reach and cone; unstretched for other shots. */
function flameStretchOf(
  reach: number | undefined,
  weapon: WeaponDef | undefined,
): { speed: number; spread: number } {
  const cone = weapon?.cone;
  return reach === undefined || cone === undefined
    ? { speed: 1, spread: 1 }
    : flameStretch(reach, cone.angle);
}
