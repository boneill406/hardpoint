import { Color3, TransformNode } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import type { WeaponMount } from '../../../sim/combat/WeaponMount';
import type { Faction } from '../../../sim/vehicles/Faction';
import type { Livery } from '../../../sim/vehicles/VehicleDef';
import { RENDER_GROUP } from '../../renderGroups';
import { castShadow } from '../../shadows';
import { WALKER_GUN_HEIGHT } from '../muzzlePose';
import { addDecals } from '../tank/addDecals';
import { sideDecals, type DecalSpot } from '../tank/DecalSpot';
import { FittedGun } from '../tank/guns/FittedGun';
import { mergeByMaterial } from '../tank/mergeByMaterial';
import { paletteFor, type Palette } from '../tank/palettes';
import { TankParts } from '../tank/TankParts';
import { LEG, LegRig } from './LegRig';
import { TANK_FIRE } from '../../vfx/effects';

/** The torso's floor above the pelvis. */
const WAIST = 0.14;
const CANOPY = Color3.FromHexString('#e0963c');
const EXHAUST = Color3.FromHexString('#ff7a2e');
/** On the outside of each shoulder, on its back plate, and across the engine behind. */
const DECAL_SPOTS: readonly DecalSpot[] = [
  ...sideDecals('turret', { height: 0.4, forward: 0, size: 0.32 }),
  { on: 'turret', from: [0, 2, -0.14], toward: [0, -1, 0], up: [0, 0, 1], size: 0.32 },
  { on: 'turret', from: [0, 0.34, -2], toward: [0, 0, 1], up: [0, 1, 0], size: 0.32 },
];
/** The cannon tube an arm gun gets: the player tank's. */
const TUBE = { diameter: 0.13, brake: 'box', sleeve: false } as const;

/**
 * The walker (plan step 2), after Halo's Mantis: a hunched torso with its
 * glowing canopy pushed forward between big shoulders, a gun hanging from
 * each, on knees-forward legs (`LegRig`). `pelvis` and `torso` are placed by
 * the view; the legs place themselves.
 */
export class WalkerModel {
  readonly root: TransformNode;
  readonly pelvis: TransformNode;
  /** Turns to aim, and tips with the walk. */
  readonly torso: TransformNode;
  readonly guns = new Map<string, FittedGun>();
  readonly legs: LegRig;
  private readonly parts: TankParts;

  constructor(
    scene: Scene,
    name: string,
    mounts: readonly WeaponMount[],
    faction: Faction,
    livery?: Livery,
  ) {
    const palette = paletteFor(faction, livery);
    this.parts = new TankParts(scene, name);
    this.root = new TransformNode(name, scene);
    this.pelvis = new TransformNode(`${name}-pelvis`, scene);
    this.pelvis.parent = this.root;
    this.torso = new TransformNode(`${name}-torso`, scene);
    this.torso.parent = this.pelvis;
    this.torso.position.y = WAIST;

    this.legs = new LegRig(this.parts, this.root, palette);
    this.buildPelvis(palette);
    this.buildTorso(palette);
    addDecals(this.parts, { hull: this.pelvis, turret: this.torso }, DECAL_SPOTS, livery, palette);
    for (const mount of mounts) {
      if (mount.hardpoint.on === 'turret') {
        this.buildArm(mount, palette);
      } else {
        this.fitToHips(mount, palette);
      }
    }

    const guns = [...this.guns.values()];
    for (const node of [
      this.pelvis,
      this.torso,
      ...this.legs.nodes,
      ...guns.flatMap((gun) => [gun.node, ...gun.spinners]),
    ]) {
      mergeByMaterial(node, name);
    }
    for (const mesh of this.root.getChildMeshes()) {
      castShadow(mesh);
      mesh.renderingGroupId = RENDER_GROUP.tanks;
      mesh.isPickable = false;
    }
  }

  /** The hit flash and, on fire, the ember glow (both 0 … 1) over everything, with each gun's heat and the model's own lights. */
  setGlow(flash: number, burning: number): void {
    const [r, g, b] = TANK_FIRE.ember.color;
    for (const material of this.parts.materials.values()) {
      const own = this.parts.glows.get(material);
      material.emissiveColor.set(
        Math.min(1, flash + burning * r + (own?.r ?? 0)),
        Math.min(1, flash * 0.92 + burning * g + (own?.g ?? 0)),
        Math.min(1, flash * 0.8 + burning * b + (own?.b ?? 0)),
      );
    }
    for (const gun of this.guns.values()) {
      gun.glow(flash);
    }
  }

  dispose(): void {
    this.root.dispose(false, false);
    for (const material of this.parts.materials.values()) {
      material.dispose();
    }
  }

  private buildPelvis(palette: Palette): void {
    const { parts, pelvis: parent } = this;
    const dark = parts.material('armor-dark', palette.armorDark);
    const track = parts.material('track', palette.track);
    parts.box('pelvis', [LEG.hipSide * 1.5, 0.24, 0.42], dark, { parent });
    parts.disc('waist', { diameter: 0.46, height: 0.22, sides: 14 }, track, {
      parent,
      at: [0, 0.12, 0],
    });
  }

  private buildTorso(palette: Palette): void {
    const { parts, torso: parent } = this;
    const armor = parts.material('armor', palette.armor);
    const light = parts.material('armor-light', palette.armorLight);
    const dark = parts.material('armor-dark', palette.armorDark);
    const steel = parts.material('steel', palette.steel);

    // Hunched: the back is high and the nose hangs forward and low.
    const body = [
      [-0.42, 0.04],
      [0.3, 0],
      [0.74, 0.14],
      [0.66, 0.34],
      [0.16, 0.66],
      [-0.4, 0.62],
      [-0.52, 0.34],
    ] as const;
    parts.profile('torso', body, 0.62, armor, { parent });
    // Cheeks either side of the nose, stepped back, so the canopy sits between them.
    const cheek = [
      [-0.3, 0.06],
      [0.5, 0.06],
      [0.56, 0.2],
      [0.1, 0.54],
      [-0.3, 0.54],
    ] as const;
    parts.profile('torso-cheeks', cheek, 0.84, dark, { parent });
    // The canopy, on the slope from the brow to the nose.
    const slope = Math.atan2(0.66 - 0.34, 0.66 - 0.16);
    const canopy = parts.glowing('canopy', CANOPY, CANOPY.scale(0.55));
    parts.box('canopy', [0.36, 0.05, 0.44], canopy, {
      parent,
      at: [0, 0.515, 0.415],
      pitch: slope,
    });
    parts.box('canopy-frame', [0.05, 0.07, 0.5], dark, {
      parent,
      at: [0, 0.52, 0.415],
      pitch: slope,
    });
    parts.box('brow', [0.5, 0.08, 0.14], light, { parent, at: [0, 0.66, 0.16] });
    parts.box('back-plate', [0.5, 0.05, 0.38], light, { parent, at: [0, 0.655, -0.14] });

    // The engine, with two exhausts glowing at the back.
    parts.box('engine', [0.54, 0.4, 0.24], dark, { parent, at: [0, 0.36, -0.54] });
    const exhaust = parts.glowing('exhaust', EXHAUST, EXHAUST.scale(0.6));
    for (const side of [-1, 1]) {
      const pipe = parts.disc('exhaust', { diameter: 0.15, height: 0.2, sides: 10 }, steel, {
        parent,
        at: [side * 0.16, 0.56, -0.6],
      });
      pipe.rotation.x = -0.5;
      const fire = parts.disc('exhaust-glow', { diameter: 0.1, height: 0.03, sides: 10 }, exhaust, {
        parent,
        at: [side * 0.16, 0.65, -0.65],
      });
      fire.rotation.x = -0.5;
      this.buildShoulder(side, palette);
    }
  }

  /** A big rounded-off block over each arm, wider than the body: the walker's outline from above. */
  private buildShoulder(side: number, palette: Palette): void {
    const { parts, torso: parent } = this;
    const pad = [
      [-0.3, 0.2],
      [0.28, 0.2],
      [0.36, 0.38],
      [0.22, 0.6],
      [-0.24, 0.6],
      [-0.36, 0.4],
    ] as const;
    parts.profile('shoulder', pad, 0.34, parts.material('armor', palette.armor), {
      parent,
      at: [side * 0.72, 0, 0],
    });
    parts.box(
      'shoulder-plate',
      [0.26, 0.05, 0.36],
      parts.material('armor-light', palette.armorLight),
      {
        parent,
        at: [side * 0.72, 0.61, 0],
      },
    );
    const axle = parts.disc(
      'shoulder-axle',
      { diameter: 0.26, height: 0.4, sides: 12 },
      parts.material('track', palette.track),
      { parent, at: [side * 0.5, 0.36, 0] },
    );
    axle.rotation.z = Math.PI / 2;
  }

  /** The forearm hangs from the shoulder down to its gun, whose muzzle is the sim's. */
  private buildArm(mount: WeaponMount, palette: Palette): void {
    const { hardpoint, weapon } = mount;
    const { parts, torso: parent } = this;
    const { right, forward } = hardpoint.at;
    const height = WALKER_GUN_HEIGHT - LEG.standing - WAIST;
    const dark = parts.material('armor-dark', palette.armorDark);
    const steel = parts.material('steel', palette.steel);
    const top = 0.3;
    parts.box('arm', [0.22, top - height, 0.28], steel, {
      parent,
      at: [right, (top + height) / 2, forward - 0.28],
    });
    parts.box('forearm', [0.28, 0.28, 0.46], dark, { parent, at: [right, height, forward - 0.2] });
    const gun = new FittedGun(
      parts,
      hardpoint.id,
      weapon.def,
      parent,
      [right, height, forward],
      palette,
      TUBE,
    );
    this.guns.set(hardpoint.id, gun);
  }

  /** The utility behind the hips: no arm, and as on the tank nothing to see; it says where throws start (P71). */
  private fitToHips({ hardpoint, weapon }: WeaponMount, palette: Palette): void {
    const at = [hardpoint.at.right, hardpoint.height, hardpoint.at.forward] as const;
    const gun = new FittedGun(this.parts, hardpoint.id, weapon.def, this.pelvis, at, palette, TUBE);
    this.guns.set(hardpoint.id, gun);
  }
}
