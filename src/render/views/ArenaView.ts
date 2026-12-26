import { Color3, MeshBuilder, StandardMaterial, Vector3 } from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import type { Arena } from '../../sim/arena/Arena';
import type { BoxDef } from '../../sim/arena/ArenaDef';
import { castShadow } from '../shadows';
import { toBabylonPosition, toBabylonRotationY } from '../coords';
import { boardsMaterial, bookWall, rugMaterial } from '../toy/bedroom';
import { isToyLook } from '../toy/toyLook';

/** Spacing of the debug grid lines (`?grid=on`), in units. Helps judge scale and speed. */
const GRID_STEP = 2;
/** Ground beyond the walls (u per side): far larger than any view, so the camera never shows void. */
const TERRAIN_SIZE = 300;

/** Gate marker size (u): a colored panel on the wall's inner face. */
const GATE = { width: 4, height: 1.6, depth: 0.1 };
const GATE_COLOR = new Color3(0.75, 0.6, 0.2);
/** Spawn warning (M5-2): the panel blinks hot orange this many times a second. */
const WARNING = { color: new Color3(1, 0.42, 0.1), blinksPerSecond: 4 };

interface GatePanel {
  readonly material: StandardMaterial;
  /** Seconds of warning left; 0 when idle. */
  warning: number;
}

/**
 * The arena's static geometry, built once from the sim's `Arena`: floor,
 * walls, gate markers (M2-4; clears T-20) and the terrain beyond the walls (M2-5). Pillars and crates are entities
 * and get their own `PropView`s through `RenderBridge`.
 */
export class ArenaView {
  private readonly meshes: Mesh[] = [];
  private readonly gates = new Map<string, GatePanel>();

  constructor(scene: Scene, arena: Arena, showGrid: boolean) {
    this.createTerrain(scene);
    this.createFloor(scene, arena);
    this.createWalls(scene, arena);
    this.createGates(scene, arena);
    if (showGrid) {
      this.createGrid(scene, arena);
    }
    // The arena never moves: stop Babylon recomputing these matrices every frame (M7 performance).
    for (const mesh of this.meshes) {
      mesh.freezeWorldMatrix();
    }
  }

  /** A spawn group is coming out of `gate` in `seconds` (`GateWarning`): blink its panel until then. */
  warnGate(gate: string, seconds: number): void {
    const panel = this.gates.get(gate);
    if (panel !== undefined) {
      panel.warning = seconds;
    }
  }

  /** Stops every gate warning (a new run starts). */
  clearWarnings(): void {
    for (const panel of this.gates.values()) {
      panel.warning = 0;
      panel.material.emissiveColor = Color3.Black();
      panel.material.diffuseColor = GATE_COLOR;
    }
  }

  /** Once per frame: animates gate warnings. */
  update(frameSeconds: number): void {
    for (const panel of this.gates.values()) {
      if (panel.warning <= 0) {
        continue;
      }
      panel.warning = Math.max(0, panel.warning - frameSeconds);
      const lit =
        panel.warning > 0 && Math.floor(panel.warning * WARNING.blinksPerSecond * 2) % 2 === 0;
      panel.material.emissiveColor = lit ? WARNING.color : Color3.Black();
      panel.material.diffuseColor = lit ? WARNING.color : GATE_COLOR;
    }
  }

  dispose(): void {
    for (const mesh of this.meshes) {
      mesh.dispose(false, true);
    }
  }

  /** Darker, flat ground outside the arena: what you see past the walls near the side edges. */
  private createTerrain(scene: Scene): void {
    const terrain = MeshBuilder.CreateGround(
      'terrain',
      { width: TERRAIN_SIZE, height: TERRAIN_SIZE },
      scene,
    );
    terrain.position.y = -0.02; // just below the arena floor, so the floor always wins
    terrain.material = isToyLook()
      ? boardsMaterial(scene, TERRAIN_SIZE)
      : flatMaterial(scene, 'terrain-mat', new Color3(0.2, 0.2, 0.18));
    terrain.isPickable = false;
    terrain.receiveShadows = true;
    this.meshes.push(terrain);
  }

  private createFloor(scene: Scene, arena: Arena): void {
    const { width, depth } = arena.def;
    const floor = MeshBuilder.CreateGround('arena-floor', { width, height: depth }, scene);
    floor.receiveShadows = true;
    floor.material = isToyLook()
      ? rugMaterial(scene)
      : flatMaterial(scene, 'arena-floor-mat', new Color3(0.32, 0.31, 0.27));
    this.meshes.push(floor);
  }

  private createWalls(scene: Scene, arena: Arena): void {
    if (isToyLook()) {
      // Spike (toy mode): the walls are books laid flat in rows.
      arena.walls.forEach((wall, i) => {
        const mesh = bookWall(scene, `arena-wall-${i}`, wall, arena.def.wall.height, i * 97 + 5);
        mesh.receiveShadows = true;
        castShadow(mesh);
        this.meshes.push(mesh);
      });
      return;
    }
    const material = flatMaterial(scene, 'arena-wall-mat', new Color3(0.42, 0.41, 0.38));
    arena.walls.forEach((wall, i) => {
      const mesh = boxMesh(scene, `arena-wall-${i}`, wall, arena.def.wall.height);
      mesh.material = material;
      castShadow(mesh);
      this.meshes.push(mesh);
    });
  }

  private createGates(scene: Scene, arena: Arena): void {
    for (const gate of arena.def.gates) {
      // One material per gate, so each can blink on its own.
      const material = flatMaterial(scene, `arena-gate-mat-${gate.name}`, GATE_COLOR);
      this.gates.set(gate.name, { material, warning: 0 });
      const marker = MeshBuilder.CreateBox(`arena-gate-${gate.name}`, GATE, scene);
      // Sit the panel against the wall, facing into the arena (its local −z faces the wall).
      marker.position = toBabylonPosition(gate.position, GATE.height / 2);
      marker.rotation.y = toBabylonRotationY(gate.heading);
      marker.material = material;
      this.meshes.push(marker);
    }
  }

  private createGrid(scene: Scene, arena: Arena): void {
    const halfW = arena.halfWidth;
    const halfD = arena.halfDepth;
    const lift = 0.01; // just above the floor, to avoid z-fighting
    const lines: Vector3[][] = [];
    for (let x = -halfW; x <= halfW; x += GRID_STEP) {
      lines.push([new Vector3(x, lift, -halfD), new Vector3(x, lift, halfD)]);
    }
    for (let z = -halfD; z <= halfD; z += GRID_STEP) {
      lines.push([new Vector3(-halfW, lift, z), new Vector3(halfW, lift, z)]);
    }
    const grid = MeshBuilder.CreateLineSystem('debug-grid', { lines }, scene);
    grid.color = new Color3(0.45, 0.44, 0.39);
    grid.isPickable = false;
    this.meshes.push(grid);
  }
}

function boxMesh(scene: Scene, name: string, box: BoxDef, height: number): Mesh {
  const mesh = MeshBuilder.CreateBox(name, { width: box.width, depth: box.depth, height }, scene);
  mesh.position = toBabylonPosition(box.center, height / 2);
  return mesh;
}

function flatMaterial(scene: Scene, name: string, color: Color3): StandardMaterial {
  const material = new StandardMaterial(name, scene);
  material.diffuseColor = color;
  material.specularColor = Color3.Black();
  return material;
}
