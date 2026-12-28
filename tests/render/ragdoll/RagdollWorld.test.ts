import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import {
  type Mesh,
  NullEngine,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import { RagdollWorld } from '../../../src/render/ragdoll/RagdollWorld';
import type { CoverProbe } from '../../../src/render/views/infantry/clearOfCover';
import type { Death } from '../../../src/render/views/infantry/deaths';
import { parseGunModels } from '../../../src/render/views/infantry/gunModels';
import { SoldierFigure } from '../../../src/render/views/infantry/SoldierFigure';
import {
  parseSoldierModel,
  type SoldierModels,
} from '../../../src/render/views/infantry/soldierModel';
import { standingAt } from '../../../src/render/views/infantry/soldierMotion';
import { Arena } from '../../../src/sim/arena/Arena';
import { Prop } from '../../../src/sim/arena/Prop';
import { EventBus } from '../../../src/sim/core/EventBus';
import type { SimEvents } from '../../../src/sim/core/SimEvents';
import { Vec2 } from '../../../src/sim/core/Vec2';
import { World } from '../../../src/sim/core/World';
import { SLICE_ARENA } from '../../../src/sim/defs/arenas';
import { SOLDIER_KITS } from '../../../src/sim/defs/playerSoldier';
import type { SoldierKit } from '../../../src/sim/vehicles/InfantryDef';

const MODELS = join(__dirname, '../../../public/models');
const read = (file: string): unknown =>
  JSON.parse(readFileSync(join(MODELS, file), 'utf8')) as unknown;
const models: SoldierModels = {
  soldier: parseSoldierModel(read('soldier.json')),
  guns: parseGunModels(read('guns.json')),
};
const arena = new Arena(SLICE_ARENA);
const PUSHES = [0, Math.PI / 2, Math.PI, -Math.PI / 2] as const;

interface Standing {
  readonly kit: SoldierKit;
  readonly at: Vec2;
  readonly inCode: boolean;
}

/** Soldiers shot dead together, in a scene and a corpse physics of their own. */
class Fallen {
  readonly engine = new NullEngine();
  readonly scene = new Scene(this.engine);
  readonly figures: SoldierFigure[] = [];

  constructor(readonly physics: RagdollWorld) {}

  /**
   * One more, standing at `at` facing +z, shot dead as `death` says: the model
   * soldier carrying `kit`, or with `inCode`, the body built in code.
   */
  fall(
    death: Omit<Death, 'cause' | 'ragdoll'> & { readonly cause?: Death['cause'] },
    { kit = 'rifle', at = Vec2.ZERO, inCode = false }: Partial<Standing> = {},
  ): SoldierFigure {
    const name = `man-${String(this.figures.length)}`;
    const figure = new SoldierFigure(
      this.scene,
      name,
      'insurgent',
      kit,
      new StandardMaterial(name, this.scene),
      new TransformNode(name, this.scene),
      inCode ? undefined : models,
    );
    figure.pose(standingAt(at, 0));
    figure.fall({ cause: 'shot', ...death, ragdoll: this.physics });
    this.figures.push(figure);
    return figure;
  }

  /** `seconds` of frames at `fps`: the physics steps, then each corpse is drawn. */
  play(seconds: number, fps = 30): void {
    for (let frame = 0; frame < Math.round(seconds * fps); frame++) {
      this.physics.step(1 / fps);
      for (const figure of this.figures) {
        figure.advance(1 / fps);
      }
    }
  }

  dispose(): void {
    this.physics.clear();
    this.scene.dispose();
  }
}

/** Every point of `figure`'s mesh as drawn now, in the world (u). */
function pointsOf(figure: SoldierFigure): Vector3[] {
  const mesh = figure.root.getChildMeshes()[0] as Mesh;
  mesh.skeleton?.prepare(true);
  const data = mesh.getPositionData(true) ?? [];
  const points: Vector3[] = [];
  for (let i = 0; i < data.length; i += 3) {
    points.push(
      new Vector3(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0).add(figure.root.position),
    );
  }
  return points;
}

const lowestOf = (figure: SoldierFigure): number =>
  Math.min(...pointsOf(figure).map((point) => point.y));

/** A crate beside him: its near face the line x = 0.5, 1.1 u tall (`PROP_HEIGHT`). */
const CRATE = { face: 0.5, width: 1, depth: 3 } as const;
const probe: CoverProbe = (from, to) =>
  to.x <= CRATE.face ? undefined : from.lerp(to, (CRATE.face - from.x) / (to.x - from.x));

/** The crate as the sim has it, for the physics to stand. */
function crateWorld(): World {
  const world = new World(new EventBus<SimEvents>());
  const center = new Vec2(CRATE.face + CRATE.width / 2, 0);
  world.add(
    new Prop(
      { position: center, heading: 0 },
      'crate',
      { width: CRATE.width, depth: CRATE.depth },
      true,
    ),
  );
  return world;
}

/** How a soldier at the origin dies `push`ed toward or away from the crate, as `GameSession.deathAt` sees it. */
function byTheCrate(push: number, seed: number): Omit<Death, 'cause' | 'ragdoll'> {
  const toward = Vec2.fromHeading(push).x;
  const room = toward > 0.5 ? { room: CRATE.face / toward } : {};
  return { push, seed, probe, ...room };
}

const env = import.meta.env as Readonly<Record<string, string | undefined>>;
/** What fifteen bodies' step may cost (ms): 4 here, 8 on CI (GitHub sets `CI`). */
const FRAME_BUDGET_MS = env.CI === 'true' ? 8 : 4;

describe('corpses in the physics (ragdoll plan R1b, Jolt)', () => {
  it.each(SOLDIER_KITS)(
    'a soldier with a %s, shot dead every way, comes to rest on the floor and goes still',
    async (kit) => {
      const fallen = new Fallen(await RagdollWorld.load(arena));
      for (const push of [0, Math.PI]) {
        for (let seed = 0; seed < 6; seed++) {
          fallen.fall({ push, seed }, { kit });
        }
      }
      fallen.play(10);
      expect(fallen.physics.awake).toBe(0);
      fallen.figures.forEach((figure, i) => {
        const lowest = lowestOf(figure);
        expect(lowest, `soldier ${String(i)}`).toBeGreaterThan(0);
        expect(lowest, `soldier ${String(i)}`).toBeLessThan(0.02);
      });
      fallen.dispose();
    },
  );

  it.each(['shell', 'blast', 'run-over'] as const)(
    'thrown by a %s every way (ragdoll plan R2), he lands, comes to rest on the floor and goes still',
    async (cause) => {
      const fallen = new Fallen(await RagdollWorld.load(arena));
      for (const push of PUSHES) {
        for (let seed = 0; seed < 3; seed++) {
          const away = Vec2.fromHeading(push);
          fallen.fall({
            cause,
            push,
            seed,
            blast: { center: away.scale(-0.3), radius: 2.5 },
            runBy: away.scale(5),
          });
        }
      }
      fallen.play(10);
      expect(fallen.physics.awake).toBe(0);
      fallen.figures.forEach((figure, i) => {
        const lowest = lowestOf(figure);
        expect(lowest, `soldier ${String(i)}`).toBeGreaterThan(0);
        expect(lowest, `soldier ${String(i)}`).toBeLessThan(0.02);
      });
      fallen.dispose();
    },
  );

  it('a blast beside him throws him off the ground; one at its edge only knocks him over', async () => {
    const fallen = new Fallen(await RagdollWorld.load(arena));
    const near = fallen.fall({
      cause: 'blast',
      push: 0,
      seed: 1,
      blast: { center: new Vec2(0, -0.3), radius: 2.5 },
    });
    const edge = fallen.fall(
      { cause: 'blast', push: 0, seed: 1, blast: { center: new Vec2(5, -2.45), radius: 2.5 } },
      { at: new Vec2(5, 0) },
    );
    let highest = { near: 0, edge: 0 };
    for (let frame = 0; frame < 45; frame++) {
      fallen.play(1 / 30);
      highest = {
        near: Math.max(highest.near, lowestOf(near)),
        edge: Math.max(highest.edge, lowestOf(edge)),
      };
    }
    expect(highest.near).toBeGreaterThan(0.4);
    expect(highest.edge).toBeLessThan(0.1);
    fallen.play(8);
    // Thrown out along the blast, 3 u or so.
    expect(near.root.position.z).toBeGreaterThan(2);
    fallen.dispose();
  });

  it('thrown at a wall, no part of him goes through it', async () => {
    const fallen = new Fallen(await RagdollWorld.load(arena));
    // The far wall's inner face is z = 23.
    const at = new Vec2(-10, 21.8);
    const figures = [0, 1, 2].map((seed) =>
      fallen.fall(
        { cause: 'blast', push: 0, seed, blast: { center: at.add(new Vec2(0, -0.2)), radius: 3 } },
        { at },
      ),
    );
    let deepest = 0;
    for (let frame = 0; frame < 150; frame++) {
      fallen.play(1 / 30);
      for (const figure of figures) {
        deepest = Math.max(deepest, ...pointsOf(figure).map((point) => point.z - 23));
      }
    }
    // His mesh is a little fuller than his shapes (`ragdollParts`), and a hand thrown at 8 u/s
    // presses a few centimeters in for a frame or two before it is pushed back out (T-255).
    expect(deepest).toBeLessThan(0.09);
    fallen.play(6);
    for (const figure of figures) {
      expect(Math.max(...pointsOf(figure).map((point) => point.z))).toBeLessThan(23.035);
      expect(lowestOf(figure)).toBeLessThan(0.02);
    }
    fallen.dispose();
  });

  it('the soldier built in code (`?body=shapes`) falls as before, without the physics', async () => {
    const fallen = new Fallen(await RagdollWorld.load(arena));
    const figure = fallen.fall({ push: Math.PI, seed: 0 }, { inCode: true });
    fallen.play(0.1);
    expect(fallen.physics.awake).toBe(0);
    fallen.play(3);
    expect(lowestOf(figure)).toBeLessThan(0.02);
    fallen.dispose();
  });

  it.each(PUSHES)(
    'shot beside a crate (pushed %f rad), no part of him ends up in it',
    async (push) => {
      const fallen = new Fallen(await RagdollWorld.load(arena));
      fallen.physics.syncProps(crateWorld().all());
      for (let seed = 0; seed < 6; seed++) {
        fallen.fall(byTheCrate(push, seed));
      }
      fallen.play(10);
      fallen.figures.forEach((figure, seed) => {
        const furthest = Math.max(...pointsOf(figure).map((point) => point.x));
        expect(furthest, `seed ${String(seed)}`).toBeLessThan(CRATE.face + 0.035);
        expect(lowestOf(figure), `seed ${String(seed)}`).toBeLessThan(0.02);
      });
      fallen.dispose();
    },
  );

  it('cover taken away wakes the corpses by it to settle again; one lying elsewhere sleeps on', async () => {
    const fallen = new Fallen(await RagdollWorld.load(arena));
    fallen.physics.syncProps(crateWorld().all());
    const by = [0, 1, 2].map((seed) => fallen.fall(byTheCrate((3 * Math.PI) / 4, seed)));
    const away = fallen.fall({ push: Math.PI, seed: 0 }, { at: new Vec2(-4, 0) });
    fallen.play(10);
    expect(fallen.physics.awake).toBe(0);
    fallen.physics.syncProps([]);
    fallen.play(1 / 30);
    expect(fallen.physics.awake).toBeGreaterThan(0);
    expect(fallen.physics.awake).toBeLessThanOrEqual(by.length);
    fallen.play(10);
    expect(fallen.physics.awake).toBe(0);
    for (const figure of [...by, away]) {
      expect(lowestOf(figure)).toBeGreaterThan(0);
      expect(lowestOf(figure)).toBeLessThan(0.02);
    }
    fallen.dispose();
  });

  it('lies the same however fast frames come (30, 60 and 144 a second)', async () => {
    const lain = await Promise.all(
      [30, 60, 144].map(async (fps) => {
        const fallen = new Fallen(await RagdollWorld.load(arena));
        const figure = fallen.fall({ push: Math.PI, seed: 2 });
        fallen.play(9, fps);
        const points = pointsOf(figure);
        fallen.dispose();
        return points;
      }),
    );
    const [first, ...others] = lain;
    for (const points of others) {
      const apart = Math.max(
        ...points.map((point, i) => Vector3.Distance(point, first?.[i] ?? point)),
      );
      expect(apart).toBeLessThan(0.001);
    }
  });

  it('fifteen falling at once step well within a frame', async () => {
    const fallen = new Fallen(await RagdollWorld.load(arena));
    for (let seed = 0; seed < 15; seed++) {
      fallen.fall({ push: PUSHES[seed % 4] ?? 0, seed }, { kit: SOLDIER_KITS[seed % 5] });
    }
    // Warm the physics up, then time a second of it with every one of them moving.
    fallen.physics.step(1 / 60);
    const start = performance.now();
    for (let frame = 0; frame < 60; frame++) {
      fallen.physics.step(1 / 60);
    }
    const perFrame = (performance.now() - start) / 60;
    expect(fallen.physics.awake).toBe(15);
    // About a millisecond on a laptop. CI's shared machines, running every
    // test file at once, reached 4.8 and 4.96 ms (2026-12-27, 2026-12-28):
    // twice the budget there, still far under a frame's 16.7 ms.
    expect(perFrame).toBeLessThan(FRAME_BUDGET_MS);
    fallen.dispose();
  });

  it('a new run clears every corpse, and the world goes on working', async () => {
    const fallen = new Fallen(await RagdollWorld.load(arena));
    fallen.fall({ push: 0, seed: 1 });
    fallen.play(0.5);
    expect(fallen.physics.awake).toBe(1);
    fallen.physics.clear();
    expect(fallen.physics.awake).toBe(0);
    fallen.physics.step(1 / 30);
    const again = fallen.fall({ push: Math.PI, seed: 3 });
    fallen.play(10);
    expect(lowestOf(again)).toBeLessThan(0.02);
    fallen.dispose();
  });

  it('a burning man runs or flails first, then goes limp into the physics and comes to rest', async () => {
    const fallen = new Fallen(await RagdollWorld.load(arena));
    // Seeds 0, 1 and 2: flailing on the spot, running alight, sinking down alight.
    const burned = [0, 1, 2].map((seed) =>
      fallen.fall({ cause: 'burned', push: Math.PI, seed }, { at: new Vec2(seed * 3 - 3, 0) }),
    );
    fallen.play(0.5);
    expect(fallen.physics.awake).toBe(0);
    fallen.play(0.8);
    expect(fallen.physics.awake).toBe(3);
    fallen.play(10);
    expect(fallen.physics.awake).toBe(0);
    for (const figure of burned) {
      expect(lowestOf(figure)).toBeGreaterThan(0);
      expect(lowestOf(figure)).toBeLessThan(0.02);
    }
    fallen.dispose();
  });

  it('a body faded out leaves nothing of him in the physics', async () => {
    const fallen = new Fallen(await RagdollWorld.load(arena));
    const empty = fallen.physics.system.GetNumBodies();
    for (let seed = 0; seed < 4; seed++) {
      fallen.fall({ push: 0, seed });
    }
    fallen.play(0.2);
    expect(fallen.physics.system.GetNumBodies()).toBe(empty + 4 * 11);
    fallen.physics.clear();
    expect(fallen.physics.system.GetNumBodies()).toBe(empty);
    fallen.dispose();
  });

  it('twenty shot at once: once they have landed, never more than twelve move', async () => {
    const fallen = new Fallen(await RagdollWorld.load(arena));
    for (let seed = 0; seed < 20; seed++) {
      const at = new Vec2((seed % 5) * 3 - 6, Math.floor(seed / 5) * 3 - 6);
      fallen.fall({ push: PUSHES[seed % 4] ?? 0, seed }, { at, kit: SOLDIER_KITS[seed % 5] });
    }
    fallen.play(1.5);
    for (let frame = 0; frame < 10; frame++) {
      fallen.play(0.1);
      expect(fallen.physics.awake).toBeLessThanOrEqual(12);
    }
    fallen.dispose();
  });

  it('crates broken one after another each take their own body away (the spike froze on the second)', async () => {
    const physics = await RagdollWorld.load(arena);
    const world = new World(new EventBus<SimEvents>());
    const crates = [0, 1, 2, 3, 4].map((i) => {
      const crate = new Prop(
        { position: new Vec2(i * 3, 5), heading: 0 },
        'crate',
        { width: 1.5, depth: 1.5 },
        true,
      );
      world.add(crate);
      return crate;
    });
    physics.syncProps(world.all());
    const standing = physics.system.GetNumBodies();
    crates.forEach((crate, i) => {
      world.remove(crate.id);
      world.applyRemovals();
      physics.syncProps(world.all());
      physics.step(1 / 60);
      expect(physics.system.GetNumBodies()).toBe(standing - i - 1);
    });
    physics.clear();
  });
});
