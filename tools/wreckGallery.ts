/**
 * Wreck gallery (wrecks plan W3): every vehicle that leaves a wreck, as it was and at each of the
 * three degrees of death (knocked out, brewed up, blown apart), in rows under the game's light.
 * Drag to turn the camera, scroll to zoom. Dev only: `npm run dev`, then /tools/wreck-gallery.html.
 * Query: id (the first vehicle id: each id gives other dents, fates and patches), hit (front, side,
 * rear: where the killing shot struck), speed (u/s it was going when it died: a thrown track lies
 * by its wheels when still, laid out behind it when moving), cam (three, top, side), r (camera distance), row (0 … 3:
 * that vehicle alone, close up: player's, light, heavy, Humvee), col (0 … 3: the camera on that
 * column, closer: as it was, knocked out, brewed up, blown apart).
 */
import {
  ArcRotateCamera,
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  HemisphericLight,
  MeshBuilder,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';
import type { Mesh } from '@babylonjs/core';
import { toBabylonPosition } from '../src/render/coords';
import { PrimitiveTankModel } from '../src/render/views/tank/PrimitiveTankModel';
import { bakeWreck } from '../src/render/views/wreck/bakeWreck';
import { Vfx } from '../src/render/vfx/Vfx';
import { RagdollWorld } from '../src/render/ragdoll/RagdollWorld';
import { WRECKS } from '../src/sim/defs/wrecks';
import { WreckView } from '../src/render/views/WreckView';
import { Arena } from '../src/sim/arena/Arena';
import { Prop, type WreckOf } from '../src/sim/arena/Prop';
import { Health } from '../src/sim/combat/Health';
import { SLICE_ARENA } from '../src/sim/defs/arenas';
import { DEATH_DEGREES, type DeathDegree } from '../src/render/views/wreck/deathDegree';
import { Vec2 } from '../src/sim/core/Vec2';
import { HEAVY_TANK, INSURGENT_TANK, PLAYER_TANK, SCOUT } from '../src/sim/defs/vehicles';
import type { VehicleDef } from '../src/sim/vehicles/VehicleDef';

const ROWS: readonly VehicleDef[] = [PLAYER_TANK, INSURGENT_TANK, HEAVY_TANK, SCOUT];
const DEGREES: readonly DeathDegree[] = ['knockedOut', 'brewedUp', 'blownApart'];
/** A killing hit that earns each degree: its share of the vehicle's health, and whether it exploded. */
const BLOWS: Readonly<Record<DeathDegree, { readonly share: number; readonly blast: boolean }>> = {
  knockedOut: { share: 0.03, blast: false },
  brewedUp: { share: (DEATH_DEGREES.brewedUp + DEATH_DEGREES.blownApart) / 2, blast: false },
  blownApart: { share: 0.7, blast: true },
};
const HITS = ['front', 'side', 'rear'] as const;
/** u/s along its heading when it died: still, driving, flat out, reversing. */
const SPEEDS = ['0', '3', '6', '-2'] as const;
const CAMS = ['three', 'top', 'side'] as const;
const VIEWS: Readonly<Record<(typeof CAMS)[number], readonly [number, number]>> = {
  three: [-Math.PI / 2 - 0.3, 0.85],
  top: [-Math.PI / 2, 0.05],
  side: [-Math.PI / 2, 1.3],
};
/** Seconds between strikes on each wreck with `apart` and `motion` (W7). */
const STRIKE_GAP = 1.2;

/** A wreck's health in the game. */
function fullHealth(def: VehicleDef): number {
  return Math.max(1, Math.round(def.health * WRECKS.healthShare));
}

/** Columns and rows apart (u). */
const APART = 7;

function param<T extends string>(name: string, options: readonly T[], fallback: T): T {
  const value = new URLSearchParams(location.search).get(name);
  return options.find((option) => option === value) ?? fallback;
}

function links(): string {
  const query = new URLSearchParams(location.search);
  const row = (name: string, options: readonly string[], current: string): string =>
    options
      .map((option) => {
        const next = new URLSearchParams(query);
        next.set(name, option);
        const on = option === current ? ' class="on"' : '';
        return `<a href="?${next.toString()}"${on}>${option}</a>`;
      })
      .join('');
  const id = Number(query.get('id') ?? 1);
  const step = (by: number): string => {
    const next = new URLSearchParams(query);
    next.set('id', String(Math.max(1, id + by)));
    return `?${next.toString()}`;
  };
  return [
    `hit: ${row('hit', HITS, param('hit', HITS, 'side'))}`,
    `camera: ${row('cam', CAMS, param('cam', CAMS, 'three'))}`,
    `speed at death: ${row('speed', SPEEDS, new URLSearchParams(location.search).get('speed') ?? '0')}`,
    `ids from ${id}: <a href="${step(-4)}">◀</a><a href="${step(4)}">▶</a>`,
    'columns: as it was · knocked out · brewed up · blown apart',
  ].join('<br>');
}

/** Where the killing shot struck, in the world, for a vehicle at `at` facing +z. */
function hitPoint(def: VehicleDef, at: Vec2, hit: (typeof HITS)[number]): Vec2 {
  const { length, width } = def.hull;
  const offset =
    hit === 'front'
      ? new Vec2(0.1, length / 2)
      : hit === 'rear'
        ? new Vec2(-0.1, -length / 2)
        : new Vec2(width / 2, 0.3);
  return at.add(offset);
}

function start(): void {
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  const panel = document.getElementById('links');
  if (panel !== null) {
    panel.innerHTML = links();
  }
  const engine = new Engine(canvas, true, undefined, true);
  engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 2));
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.42, 0.42, 0.4, 1);
  const sky = new HemisphericLight('sky', new Vector3(0, 1, 0), scene);
  sky.intensity = 0.55;
  const sun = new DirectionalLight('sun', new Vector3(-0.4, -1, 0.6), scene);
  sun.intensity = 0.8;
  sun.position = new Vector3(10, 20, -14);
  const shadows = new ShadowGenerator(2048, sun);
  shadows.usePercentageCloserFiltering = true;
  const size = APART * 5;
  const floor = MeshBuilder.CreateGround('floor', { width: size, height: size }, scene);
  const floorLook = new StandardMaterial('floor', scene);
  floorLook.diffuseColor = new Color3(0.36, 0.35, 0.31);
  floorLook.specularColor = Color3.Black();
  floor.material = floorLook;
  floor.receiveShadows = true;

  const query = new URLSearchParams(location.search);
  const hit = param('hit', HITS, 'side');
  const speed = Number(query.get('speed') ?? 0);
  const firstId = Math.max(1, Number(query.get('id') ?? 1));
  const wreckLook = new StandardMaterial('wreck', scene);
  wreckLook.specularColor = Color3.Black();
  // Columns along x (as it was, then each degree), rows along z.
  const columnX = (column: number): number => (column - 1.5) * APART;
  const rowZ = (row: number): number =>
    (ROWS.length / 2 - 0.5 - row) * APART * (only === null ? 1 : 0);
  // Turrets land anywhere on the floor, clear of the other columns' hulls.
  const open = (point: Vec2, radius: number): boolean =>
    Math.abs(point.x) < size / 2 - radius && Math.abs(point.z) < size / 2 - radius;
  const only = query.get('row');
  const shown = only === null ? ROWS : ROWS.filter((_, row) => row === Number(only));
  // `apart=s`: s seconds after it is ready, every wreck is shot apart (W4); with `motion`, bit by bit (W7).
  const apart = query.get('apart');
  const baked: { mesh: Mesh; at: Vec2; def: VehicleDef; wreck: WreckOf }[] = [];
  // `paint=navy`, `decal=skull`: every vehicle wears them (ids in `defs/liveries`, without their prefix).
  const livery = { paint: `paint-${query.get('paint')}`, decal: `decal-${query.get('decal')}` };
  shown.forEach((plain, row) => {
    const def: VehicleDef = { ...plain, livery };
    const live = new PrimitiveTankModel(scene, `live-${row}`, def, 'insurgent');
    live.root.position = toBabylonPosition(new Vec2(columnX(0), rowZ(row)));
    live.root.getChildMeshes().forEach((mesh) => shadows.addShadowCaster(mesh));
    DEGREES.forEach((degree, index) => {
      const at = new Vec2(columnX(index + 1), rowZ(row));
      const blow = BLOWS[degree];
      const vehicle = firstId + row * DEGREES.length + index;
      const started = performance.now();
      const wreck: WreckOf = {
        vehicle,
        def,
        faction: 'insurgent',
        turret: 0,
        death: {
          force: blow.share * def.health,
          blast: blow.blast,
          point: hitPoint(def, at, hit),
        },
        speed,
      };
      const { mesh } = bakeWreck(
        scene,
        `wreck-${row}-${degree}`,
        wreck,
        { position: at, heading: 0 },
        open,
      );
      const took = (performance.now() - started).toFixed(1);
      console.log(`${def.name} ${degree}: ${mesh.getTotalVertices()} vertices, ${took} ms`);
      mesh.position = toBabylonPosition(at);
      mesh.material = wreckLook;
      mesh.receiveShadows = true;
      shadows.addShadowCaster(mesh);
      baked.push({ mesh, at, def, wreck });
    });
  });

  const [viewHeading, viewHeight] = VIEWS[param('cam', CAMS, 'three')];
  const column = query.get('col');
  const distance = Number(query.get('r') ?? (column !== null ? 8 : only === null ? 38 : 22));
  const camera = new ArcRotateCamera(
    'camera',
    viewHeading,
    viewHeight,
    distance,
    new Vector3(column === null ? 0 : columnX(Number(column)), 0.5, 0),
    scene,
  );
  camera.minZ = 0.1;
  camera.wheelPrecision = 20;
  camera.attachControl(canvas, true);
  const vfx = new Vfx(scene, 0.3);
  // `motion=s`: s seconds after it is ready, every wreck dies again, its hull hopping and its parts thrown (W3b).
  const motion = query.get('motion');
  let physics: RagdollWorld | undefined;
  let props: Prop[] = [];
  let views: WreckView[] = [];
  engine.runRenderLoop(() => {
    const seconds = engine.getDeltaTime() / 1000;
    vfx.update([], [], [], [], seconds);
    physics?.syncProps(props);
    physics?.step(seconds);
    for (const [i, view] of views.entries()) {
      const prop = props[i];
      if (prop !== undefined) {
        view.update(prop.transform, { seconds, alpha: 1 });
      }
    }
    scene.render();
  });
  const dieAgain = (): void => {
    props = baked.map(({ at, def, wreck }, i) => {
      const prop = new Prop(
        { position: at, heading: 0 },
        'wreck',
        { width: def.hull.width, depth: def.hull.length },
        false,
        {
          health: new Health(fullHealth(def)),
          wreck,
        },
      );
      prop.assignId(1000 + i);
      return prop;
    });
    physics?.syncProps(props);
    views = baked.map(({ mesh, wreck }, i) => {
      mesh.dispose();
      const prop = props[i];
      if (prop === undefined) {
        throw new Error('a prop for each wreck');
      }
      return new WreckView(scene, `moving-${i}`, prop, wreck, open, physics);
    });
    document.body.dataset.ready = 'yes';
  };
  scene.executeWhenReady(() => {
    // With `motion`, ready (for screenshots) once they have died again.
    if (motion === null) {
      document.body.dataset.ready = 'yes';
    }
    if (apart !== null) {
      setTimeout(() => shootApart(), Number(apart) * 1000);
    }
    if (motion !== null) {
      void RagdollWorld.load(new Arena(SLICE_ARENA)).then((world) => {
        physics = world;
        setTimeout(() => dieAgain(), Number(motion) * 1000);
      });
    }
  });
  const shootApart = (): void => {
    if (views.length === 0) {
      for (const { mesh, at, def } of baked) {
        mesh.dispose();
        vfx.breakWreck(at, 0, def.hull.length, def.hull.width, 0.9);
      }
      return;
    }
    // With `motion`: a quarter of each wreck's health a strike, a chunk off each time (W7), then apart.
    let strikes = 0;
    const strike = (): void => {
      strikes += 1;
      baked.forEach(({ at, def, wreck }, i) => {
        const view = views[i];
        const left = fullHealth(def) * (1 - strikes / 4);
        if (view === undefined) {
          return;
        }
        if (strikes < 4) {
          view.struck(wreck.death.point, left);
          return;
        }
        vfx.breakWreck(at, 0, def.hull.length, def.hull.width, 0.9);
        view.shatter(wreck.death.point);
      });
      if (strikes < 4) {
        setTimeout(strike, STRIKE_GAP * 1000);
      }
    };
    strike();
  };
  window.addEventListener('resize', () => engine.resize());
}

start();
