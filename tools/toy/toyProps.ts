import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, Vector3 } from '@babylonjs/core';
import type { Mesh, Scene, ShadowGenerator } from '@babylonjs/core';
import { matte, plastic } from './plastic';

function shadowed(mesh: Mesh, shadows: ShadowGenerator): Mesh {
  mesh.receiveShadows = true;
  shadows.addShadowCaster(mesh);
  return mesh;
}

/** A wooden letter block: painted faces, a letter on each side. */
export function letterBlock(
  scene: Scene,
  letter: string,
  paint: string,
  size: number,
  place: Vector3,
  turn: number,
  shadows: ShadowGenerator,
): Mesh {
  const texture = new DynamicTexture(`block-${letter}`, { width: 256, height: 256 }, scene);
  const draw = texture.getContext() as CanvasRenderingContext2D;
  draw.fillStyle = '#e8d6b0';
  draw.fillRect(0, 0, 256, 256);
  draw.fillStyle = paint;
  draw.fillRect(18, 18, 220, 220);
  draw.fillStyle = '#f6efe0';
  draw.font = 'bold 170px Georgia, serif';
  draw.textAlign = 'center';
  draw.textBaseline = 'middle';
  draw.fillText(letter, 128, 140);
  texture.update();
  const look = new StandardMaterial(`block-${letter}`, scene);
  look.diffuseTexture = texture;
  look.specularColor = new Color3(0.08, 0.08, 0.08);
  const block = MeshBuilder.CreateBox(`block-${letter}`, { size }, scene);
  block.material = look;
  block.position = place.add(new Vector3(0, size / 2, 0));
  block.rotation.y = turn;
  return shadowed(block, shadows);
}

/** A stack of hardback books, each turned a little off the one under it. */
export function bookStack(
  scene: Scene,
  covers: readonly string[],
  place: Vector3,
  shadows: ShadowGenerator,
): void {
  let y = 0;
  covers.forEach((cover, i) => {
    const thick = 0.32 + (i % 2) * 0.1;
    const book = MeshBuilder.CreateBox(
      `book-${String(i)}`,
      { width: 2.6 - i * 0.15, height: thick, depth: 1.9 - i * 0.1 },
      scene,
    );
    book.material = matte(scene, cover);
    book.position = place.add(new Vector3(0.1 * (i % 2 ? 1 : -1), y + thick / 2, 0));
    book.rotation.y = 0.12 * (i - 1);
    shadowed(book, shadows);
    const pages = MeshBuilder.CreateBox(
      `pages-${String(i)}`,
      { width: 2.5 - i * 0.15, height: thick * 0.8, depth: 1.86 - i * 0.1 },
      scene,
    );
    pages.material = matte(scene, '#efe8d6');
    pages.parent = book;
    pages.position = new Vector3(0.08, 0, 0);
    y += thick;
  });
}

/** A molded plastic sandbag wall: a curve of bags, two rows high, one piece. */
export function sandbagWall(
  scene: Scene,
  color: string,
  place: Vector3,
  turn: number,
  shadows: ShadowGenerator,
): void {
  const look = plastic(scene, color, 0.3);
  for (let row = 0; row < 2; row++) {
    const bags = 6 - row;
    for (let i = 0; i < bags; i++) {
      const t = (i - (bags - 1) / 2) / 3;
      const bag = MeshBuilder.CreateCapsule(
        'bag',
        { radius: 0.2, height: 0.75, tessellation: 12, subdivisions: 2 },
        scene,
      );
      bag.rotation.z = Math.PI / 2;
      bag.scaling = new Vector3(1.25, 1, 0.75);
      const along = t * 2.3;
      const back = t * t * 0.9;
      const local = new Vector3(along, 0.17 + row * 0.3, back);
      const cos = Math.cos(turn);
      const sin = Math.sin(turn);
      bag.position = place.add(
        new Vector3(local.x * cos + local.z * sin, local.y, -local.x * sin + local.z * cos),
      );
      bag.rotation.y = turn - t * 0.8;
      bag.material = look;
      shadowed(bag, shadows);
    }
  }
}

/** A pencil lying on the floor. */
export function pencil(scene: Scene, place: Vector3, turn: number, shadows: ShadowGenerator): void {
  const body = MeshBuilder.CreateCylinder(
    'pencil',
    { diameter: 0.32, height: 7, tessellation: 6 },
    scene,
  );
  body.material = matte(scene, '#e3b32a');
  body.rotation.z = Math.PI / 2;
  body.rotation.y = turn;
  body.position = place.add(new Vector3(0, 0.16, 0));
  shadowed(body, shadows);
  const tip = MeshBuilder.CreateCylinder(
    'pencil-tip',
    { diameterTop: 0, diameterBottom: 0.32, height: 0.8, tessellation: 6 },
    scene,
  );
  tip.material = matte(scene, '#e7c9a0');
  tip.parent = body;
  tip.position = new Vector3(0, 3.9, 0);
  const eraser = MeshBuilder.CreateCylinder(
    'pencil-eraser',
    { diameter: 0.33, height: 0.5, tessellation: 12 },
    scene,
  );
  eraser.material = matte(scene, '#d9867c');
  eraser.parent = body;
  eraser.position = new Vector3(0, -3.75, 0);
}
