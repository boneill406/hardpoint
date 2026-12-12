import { Color3, MeshBuilder, StandardMaterial, TransformNode } from '@babylonjs/core';
import type { Mesh, Scene } from '@babylonjs/core';
import type { Prop } from '../../sim/arena/Prop';
import type { Transform } from '../../sim/core/Transform';
import { PROP_HEIGHT } from '../../sim/defs/arenas';
import { toBabylonPosition, toBabylonRotationY } from '../coords';
import { castShadow } from '../shadows';
import { HIT_FLASH } from '../vfx/effects';
import { hitFlash } from '../vfx/firingMotion';
import type { EntityView, FrameTiming } from './EntityView';
import { BARRICADE_WEAR, panelRaise, wearStage } from './barricadeMotion';

/** Proportions (u). The panels fill the sim's box: `PROP_HEIGHT.barricade` high, as deep as the footprint. */
const SHAPE = {
  panels: 3,
  /** Gap between neighboring panels (u). */
  seam: 0.04,
  /** Panel plate thickness; braces fill the rest of the depth behind it. */
  plate: 0.14,
  base: { height: 0.07 },
  stripe: { height: 0.12, below: 0.06 },
  brace: { width: 0.08 },
} as const;

const COLORS = {
  steel: Color3.FromHexString('#4a524c'),
  /** Fully worn: dark and scorched. */
  scorched: Color3.FromHexString('#1c1a18'),
  base: Color3.FromHexString('#2c302d'),
  stripe: Color3.FromHexString('#d9a92a'),
} as const;

/**
 * A placed barricade (walker spike): a dark base rail and three steel panels
 * with a yellow stripe, braced behind. They lie flat toward the tank when it
 * appears and swing up one after another (`panelRaise`); the sim's box blocks
 * shots at once (T-156). It wears in steps (`BARRICADE_WEAR`): darker, its
 * panels knocked back and askew; the renderer adds smoke and sparks. It
 * flashes white when hit. Read-only, like every view.
 */
export class BarricadeView implements EntityView {
  private readonly root: TransformNode;
  private readonly hinges: TransformNode[] = [];
  private readonly steel: StandardMaterial;
  private readonly stripe: StandardMaterial;
  private age = 0;
  private flashAge = Number.POSITIVE_INFINITY;

  constructor(
    scene: Scene,
    name: string,
    private readonly prop: Prop,
  ) {
    const { width, depth } = prop.size;
    const height = PROP_HEIGHT.barricade;
    this.root = new TransformNode(name, scene);
    this.steel = material(scene, `${name}-steel`, COLORS.steel);
    this.stripe = material(scene, `${name}-stripe`, COLORS.stripe);
    const baseMaterial = material(scene, `${name}-base`, COLORS.base);

    const base = MeshBuilder.CreateBox(
      `${name}-base`,
      { width, depth, height: SHAPE.base.height },
      scene,
    );
    base.parent = this.root;
    base.position.y = SHAPE.base.height / 2;
    base.material = baseMaterial;
    castShadow(base);

    const panelWidth = (width - SHAPE.seam * (SHAPE.panels - 1)) / SHAPE.panels;
    const front = depth / 2 - SHAPE.plate;
    for (let index = 0; index < SHAPE.panels; index++) {
      const hinge = new TransformNode(`${name}-hinge-${index}`, scene);
      hinge.parent = this.root;
      // Hinged on the plate's back edge, at the base's top: it folds back toward the tank.
      hinge.position.set(
        -width / 2 + panelWidth / 2 + index * (panelWidth + SHAPE.seam),
        SHAPE.base.height,
        front,
      );
      this.buildPanel(scene, `${name}-panel-${index}`, hinge, panelWidth, height, depth);
      this.hinges.push(hinge);
    }
  }

  /** A shot struck it (`BarricadeHit`): it flashes white-hot, like a tank. */
  hitFlash(): void {
    this.flashAge = 0;
  }

  update(transform: Transform, frame: FrameTiming): void {
    this.age += frame.seconds;
    this.flashAge += frame.seconds;
    this.root.position = toBabylonPosition(transform.position, 0);
    this.root.rotation.y = toBabylonRotationY(transform.heading);
    const look = BARRICADE_WEAR[this.stage()] ?? BARRICADE_WEAR[0];
    this.hinges.forEach((hinge, index) => {
      // -π/2: lying flat toward the tank (local -z); 0: upright; worn, knocked back and askew.
      const lean = look?.lean[index] ?? 0;
      hinge.rotation.x = -(Math.PI / 2) * (1 - panelRaise(this.age, index)) - lean;
      hinge.rotation.y = look?.twist[index] ?? 0;
    });
    Color3.LerpToRef(COLORS.steel, COLORS.scorched, look?.tint ?? 0, this.steel.diffuseColor);
    Color3.LerpToRef(
      COLORS.stripe,
      COLORS.scorched,
      look?.stripeTint ?? 0,
      this.stripe.diffuseColor,
    );
    const flash = HIT_FLASH.strength * hitFlash(this.flashAge, HIT_FLASH.duration);
    this.steel.emissiveColor.set(flash, flash, flash);
    this.stripe.emissiveColor.set(flash, flash, flash);
  }

  dispose(): void {
    this.root.dispose(false, true);
  }

  /** Its wear stage now (`wearStage`). */
  private stage(): number {
    const health = this.prop.health;
    return health === undefined ? 0 : wearStage(health.current / health.max);
  }

  /** One panel: the plate (front face flush with the box's front), its stripe, and a brace behind. */
  private buildPanel(
    scene: Scene,
    name: string,
    hinge: TransformNode,
    width: number,
    height: number,
    depth: number,
  ): void {
    const plateHeight = height - SHAPE.base.height;
    const plate = MeshBuilder.CreateBox(
      `${name}-plate`,
      { width, depth: SHAPE.plate, height: plateHeight },
      scene,
    );
    plate.parent = hinge;
    plate.position.set(0, plateHeight / 2, SHAPE.plate / 2);
    plate.material = this.steel;
    castShadow(plate);

    const stripe = MeshBuilder.CreateBox(
      `${name}-stripe`,
      { width: width * 0.98, depth: 0.01, height: SHAPE.stripe.height },
      scene,
    );
    stripe.parent = hinge;
    stripe.position.set(
      0,
      plateHeight - SHAPE.stripe.below - SHAPE.stripe.height / 2,
      SHAPE.plate + 0.006,
    );
    stripe.material = this.stripe;

    // A slanted brace behind the plate, from its top down to the back of the footprint.
    const reach = depth - SHAPE.plate;
    const length = Math.hypot(reach, plateHeight * 0.85);
    const brace: Mesh = MeshBuilder.CreateBox(
      `${name}-brace`,
      { width: SHAPE.brace.width, depth: SHAPE.brace.width, height: length },
      scene,
    );
    brace.parent = hinge;
    brace.position.set(0, (plateHeight * 0.85) / 2, -reach / 2);
    brace.rotation.x = Math.atan2(reach, plateHeight * 0.85);
    brace.material = this.steel;
    castShadow(brace);
  }
}

function material(scene: Scene, name: string, color: Color3): StandardMaterial {
  const result = new StandardMaterial(name, scene);
  result.diffuseColor = color.clone();
  result.specularColor = new Color3(0.12, 0.12, 0.12);
  return result;
}
