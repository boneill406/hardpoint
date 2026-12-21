"""Pose a Mixamo-rigged soldier for the game and export him as one textured, skinned mesh.

[GRIP=rifle|rocket] blender -b --python fit_soldier.py -- <trimmed.glb> <posed.glb> [preview dir]

Input: a soldier after fixMaterials.mjs and trim_hidden_skin.py (T-pose, Mixamo bones, parts named
Body, Tops, Bottoms, Gloves, Shoes, Hats, Masks, Eyes, default as in doctortex's soldiers).
Next: exportSoldier.mjs reduces him and writes the game's file.

1. Each piece gets a color role (`ROLES`), stored as a vertex attribute: the game can tint by it
   (a kit's helmet) or leave it alone. The goggles stay up on the helmet (GOGGLES=down lowers them
   over his eyes).
2. His three textures go onto one sheet (one material, one draw call): each its own quarter, the
   fourth white, for the parts the game builds in code (the gun) and colors by vertex.
3. Fingers curl, and the arms are posed onto the rifle, or the rocket tube (`GRIP`, T-203); guns fit his arms, never the other
   way round, so STRETCH stays 1. The pose is baked into the mesh.
4. He is scaled so his hip joints are at the game's 0.46 u and his soles on the floor (so his knees
   and ankles land within millimeters of the game's too, T-202); the scale and lift go in the
   file's extras.
"""
import bpy, bmesh, math, os, re, sys
import numpy as np
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index('--') + 1:]
src, dst = args[0], args[1]
preview = args[2] if len(args) > 2 else None
assert '/art/source/' not in dst
os.makedirs(os.path.dirname(os.path.abspath(dst)), exist_ok=True)

HIP = 0.46              # u, the game's hip joints (`soldierBody` HIP.height)
SHEET = 2048            # px, the texture sheet; each of his textures gets a quarter, at half its size
ROLES = ['cloth', 'vest', 'helmet', 'goggles', 'mask', 'gloves', 'boots', 'skin', 'eyes']
# Where his wrists go and his elbows point, in the game's space (u), for each way of holding a gun
# (`GRIP=rifle|rocket`; one model file each). The rifle's right hand is today's `RIFLE_GRIP`; his
# arms are a real man's length (today's are long), so the left hand holds the magazine well
# instead of the handguard. Every kit but the rocket holds its gun so. The rocket tube rides his
# right shoulder (`HOLDS`): the right hand on its grip, the left under it, as far forward as his
# arm reaches.
GRIPS = {
    'rifle': {
        'Right': {'wrist': (0.085, 0.605, 0.1), 'elbow': (0.2, 0.6, 0.0)},
        'Left': {'wrist': (0.01, 0.6, 0.165), 'elbow': (-0.12, 0.58, 0.08)},
    },
    'rocket': {
        'Right': {'wrist': (0.125, 0.745, 0.13), 'elbow': (0.21, 0.6, 0.05)},
        'Left': {'wrist': (0.055, 0.765, 0.19), 'elbow': (-0.06, 0.6, 0.12)},
    },
}
GRIP = GRIPS[os.environ.get('GRIP', 'rifle')]
STRETCH = 1.0
CURL = {'Thumb': (0.35, 0.25, 0.2), 'Index': (0.9, 1.0, 0.6), 'Middle': (1.0, 1.1, 0.7)}
DROP = ('default',)     # eyelashes: cut-out cards that would show as solid squares
GOGGLES_DOWN = os.environ.get('GOGGLES', 'up') == 'down'  # Brendan, 2026-12-21: up, as the model has them
GOGGLES_FORWARD = 0.012  # m (model units): lowered, the goggles sit on the balaclava, not in it
GOGGLES_DROP = float(os.environ.get('GOGGLES_DROP', 0.012))  # m below his eyes' middle: the notch on his nose
GOGGLES_PIECE = 0.02    # m: pieces of the hat centered this close to the goggle frame are its lens

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
for o in list(bpy.data.objects):
    if o.type == 'MESH' and not any(m.type == 'ARMATURE' for m in o.modifiers):
        bpy.data.objects.remove(o, do_unlink=True)
arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
parts = {}
for o in bpy.data.objects:
    if o.type == 'MESH':
        parts[o.data.name.split('_')[0]] = o
for name in DROP:
    if name in parts:
        bpy.data.objects.remove(parts.pop(name), do_unlink=True)
print('PARTS', sorted(parts))


def pose(name):
    return next(p for p in arm.pose.bones if re.sub(r'^mixamorig:|_\d+$', '', p.name) == name)


sole = min((o.matrix_world @ v.co).z for o in parts.values() for v in o.data.vertices)
S = HIP / ((arm.matrix_world @ pose('LeftUpLeg').head).z - sole)
DY = -S * sole


def to_world(g):
    """Game space (x right, y up, z forward, u) to Blender's world."""
    return Vector((-g[0] / S, -g[2] / S, (g[1] - DY) / S))


# --- roles --------------------------------------------------------------------------------------
def pieces(bm):
    seen, out = set(), []
    for f in bm.faces:
        if f.index in seen:
            continue
        stack, comp = [f], []
        seen.add(f.index)
        while stack:
            g = stack.pop()
            comp.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen:
                        seen.add(h.index)
                        stack.append(h)
        out.append(comp)
    return sorted(out, key=len, reverse=True)


def base_image(o):
    for n in o.active_material.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED' and n.inputs['Base Color'].links:
            return n.inputs['Base Color'].links[0].from_node.image


def luminance(o, comp, bm):
    img = base_image(o)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    uv = bm.loops.layers.uv['UVMap']
    total, k = 0.0, 0
    for f in comp[::max(1, len(comp) // 80)]:
        for l in f.loops:
            u, v = l[uv].uv
            i = (int((v % 1) * (h - 1)) * w + int((u % 1) * (w - 1))) * 4
            total += 0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2]
            k += 1
    return total / max(k, 1)


def middle(o, comp):
    points = [o.matrix_world @ v.co for f in comp for v in f.verts]
    return sum(points, Vector()) / len(points)


EYES = sum((parts['Eyes'].matrix_world @ v.co for v in parts['Eyes'].data.vertices), Vector()) / len(parts['Eyes'].data.vertices)


def lower_goggles(o, lens, verts):
    """
    From the helmet's brim down over his eyes. On the brim they tip up; on his face they look
    straight ahead, centered on his eyes, the notch over his nose, on the balaclava rather than in it.
    Not done yet: the strap round the helmet that holds them stays up on the helmet (Brendan,
    2026-12-21); lowering them for real needs it to come down at the front and meet them.
    """
    W = o.matrix_world
    facing = sum((W.to_3x3() @ f.normal * f.calc_area() for f in lens), Vector()).normalized()
    if facing.y > 0:  # the lens's faces may point in or out; he looks along -Y
        facing = -facing
    level = Vector((0, -1, 0))
    turn = facing.rotation_difference(level).to_matrix()
    points = [W @ v.co for v in verts]
    mid = sum(points, Vector()) / len(points)
    goal = Vector((EYES.x, mid.y - GOGGLES_FORWARD, EYES.z - GOGGLES_DROP))
    for v, p in zip(verts, points):
        v.co = W.inverted() @ (goal + turn @ (p - mid))
    tilt = math.degrees(facing.angle(level))
    print('GOGGLES', len(verts), 'vertices; leveled by', round(tilt, 1), 'deg; moved',
          tuple(round(x, 3) for x in goal - mid))


FIXED = {'Body': 'skin', 'Eyes': 'eyes', 'Masks': 'mask', 'Gloves': 'gloves', 'Shoes': 'boots'}
for name, o in parts.items():
    bm = bmesh.new()
    bm.from_mesh(o.data)
    comps = pieces(bm)
    if name in FIXED:
        role = {id(c): FIXED[name] for c in comps}
    elif name == 'Hats':
        # The goggles are a frame (the darkest big piece) and a lens inside it, a piece of its own.
        darkest = min((c for c in comps if len(c) >= 100), key=lambda c: luminance(o, c, bm))
        frame = middle(o, darkest)
        goggles = [c for c in comps if (middle(o, c) - frame).length < GOGGLES_PIECE]
        role = {id(c): 'goggles' if any(c is g for g in goggles) else 'helmet' for c in comps}
        if GOGGLES_DOWN:
            lens = min(goggles, key=len)
            lower_goggles(o, lens, list({v for c in goggles for f in c for v in f.verts}))
    else:  # Tops, Bottoms: the big pieces are cloth, the small ones gear
        role = {id(c): 'cloth' if len(c) >= 200 else 'vest' for c in comps}
    layer = bm.verts.layers.int.new('_role')  # glTF exports only attributes named with an underscore
    for c in comps:
        for f in c:
            for v in f.verts:
                v[layer] = ROLES.index(role[id(c)])
    bm.to_mesh(o.data)
    bm.free()
    print('ROLES', name, sorted({role[id(c)] for c in comps}))

# --- one texture sheet --------------------------------------------------------------------------
images = []
for o in parts.values():
    img = base_image(o)
    if img not in images:
        images.append(img)
assert len(images) <= 3, images
half = SHEET // 2
corners = [(0, 0), (half, 0), (0, half)]
sheet = np.ones((SHEET, SHEET, 4), dtype=np.float32)  # the fourth quarter stays white
for img, (ox, oy) in zip(images, corners):
    small = img.copy()
    small.scale(half, half)
    px = np.empty(half * half * 4, dtype=np.float32)
    small.pixels.foreach_get(px)
    sheet[oy:oy + half, ox:ox + half] = px.reshape(half, half, 4)
    bpy.data.images.remove(small)
sheet[..., 3] = 1
atlas = bpy.data.images.new('soldier', SHEET, SHEET, alpha=False)
atlas.pixels.foreach_set(sheet.ravel())
atlas.pack()
mat = bpy.data.materials.new('soldier')
mat.use_nodes = True
bsdf = mat.node_tree.nodes['Principled BSDF']
bsdf.inputs['Roughness'].default_value = 0.85
tex = mat.node_tree.nodes.new('ShaderNodeTexImage')
tex.image = atlas
mat.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
for o in parts.values():
    ox, oy = corners[images.index(base_image(o))]
    for layer in list(o.data.uv_layers):
        if layer.name != 'UVMap':
            o.data.uv_layers.remove(layer)
    for d in o.data.uv_layers['UVMap'].data:
        d.uv = (d.uv[0] * 0.5 + ox / SHEET, d.uv[1] * 0.5 + oy / SHEET)
    o.data.materials.clear()
    o.data.materials.append(mat)

# --- pose: fingers curl (from the rest pose), then arms onto the grip -----------------------------
A = arm.matrix_world.to_3x3().normalized()


def rotate_world(pb, R_world):
    """Turn a pose bone by a world-space rotation about its own head."""
    M = pb.matrix.copy()
    R = A.inverted() @ R_world @ A
    pb.matrix = Matrix.Translation(M.translation) @ (R @ M.to_3x3()).to_4x4()
    bpy.context.view_layer.update()


def direction(pb):
    return ((arm.matrix_world @ pb.tail) - (arm.matrix_world @ pb.head)).normalized()


PALM = Vector((0, 0, -1))  # T-pose palms face the floor
for side in ('Left', 'Right'):
    for finger, angles in CURL.items():
        for seg, angle in enumerate(angles, start=1):
            pb = pose(f'{side}Hand{finger}{seg}')
            bend = PALM if finger != 'Thumb' else Vector((0, -1, 0))
            rotate_world(pb, Matrix.Rotation(angle, 3, direction(pb).cross(bend).normalized()))

for side, grip in GRIP.items():
    upper, fore, hand = pose(f'{side}Arm'), pose(f'{side}ForeArm'), pose(f'{side}Hand')
    shoulder = arm.matrix_world @ upper.head
    L1 = ((arm.matrix_world @ fore.head) - shoulder).length
    L2 = ((arm.matrix_world @ hand.head) - (arm.matrix_world @ fore.head)).length
    wrist, hint = to_world(grip['wrist']), to_world(grip['elbow'])
    reach = (wrist - shoulder).length
    k = min(STRETCH, max(1.0, reach / ((L1 + L2) * 0.985)))
    if k > 1:
        for pb in (upper, fore):
            pb.scale = (1, k, 1)
        hand.bone.inherit_scale = 'NONE'
        bpy.context.view_layer.update()
        L1, L2 = L1 * k, L2 * k
    d = min(reach, (L1 + L2) * 0.999)
    u = (wrist - shoulder).normalized()
    v = (hint - shoulder) - u * (hint - shoulder).dot(u)
    v.normalize()
    a = (L1 * L1 - L2 * L2 + d * d) / (2 * d)
    elbow = shoulder + u * a + v * math.sqrt(max(0.0, L1 * L1 - a * a))
    rotate_world(upper, direction(upper).rotation_difference((elbow - shoulder).normalized()).to_matrix())
    rotate_world(fore, direction(fore).rotation_difference((wrist - (arm.matrix_world @ fore.head)).normalized()).to_matrix())
    # Twist the forearm so the palm faces the gun: the right one inward, the left one up and in.
    want = (-1, 0.3, 0) if side == 'Right' else (0.4, 1, 0)
    want = to_world(want) - to_world((0, 0, 0))
    axis = direction(fore)
    palm_local = (A @ hand.bone.matrix_local.to_3x3()).inverted() @ PALM
    palm = (A @ hand.matrix.to_3x3()) @ palm_local
    p = (palm - axis * palm.dot(axis)).normalized()
    w = (want - axis * want.dot(axis)).normalized()
    rotate_world(fore, Matrix.Rotation(math.atan2(p.cross(w).dot(axis), p.dot(w)), 3, axis))
    print('ARM', side, 'stretch', round(k, 3), 'wrist off by', round(((arm.matrix_world @ hand.head) - wrist).length * S, 4), 'u')

# --- bake the pose, join, export ----------------------------------------------------------------
for o in parts.values():
    mod = [m for m in o.modifiers if m.type == 'ARMATURE'][0]
    with bpy.context.temp_override(object=o, active_object=o):
        bpy.ops.object.modifier_copy(modifier=mod.name)
        bpy.ops.object.modifier_apply(modifier=mod.name)
bpy.ops.object.select_all(action='DESELECT')
objs = list(parts.values())
for o in objs:
    o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
bpy.ops.object.join()
body = bpy.context.view_layer.objects.active
body.name = 'soldier'
# Exported at rest, so the mesh is written exactly as baked; only its weights matter downstream.
arm.data.pose_position = 'REST'
bpy.context.scene['game'] = {'scale': S, 'lift': DY, 'roles': ROLES}
body.data.calc_loop_triangles()
print('TRIANGLES', len(body.data.loop_triangles))
# JPEG: a tenth of the PNG's size, and the sheet has no see-through parts.
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_skins=True, export_animations=False,
                          export_image_format='JPEG', export_jpeg_quality=90,
                          export_extras=True, export_attributes=True)
print('WROTE', dst, 'scale', round(S, 5), 'lift', round(DY, 5))

# --- previews -----------------------------------------------------------------------------------
if preview:
    for mod in list(body.modifiers):
        body.modifiers.remove(mod)
    os.makedirs(preview, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    world = bpy.data.worlds.new('w')
    scene.world = world
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.48, 0.45, 1)
    for nme, rot, e in (('key', (50, 0, -35), 4.0), ('fill', (60, 0, 145), 2.0)):
        l = bpy.data.objects.new(nme, bpy.data.lights.new(nme, 'SUN'))
        l.data.energy = e
        l.rotation_euler = tuple(math.radians(x) for x in rot)
        scene.collection.objects.link(l)
    # A stand-in for the code-built rifle (`soldierBody` gun(), `HOLDS.rifle`): stock to muzzle.
    gun_me = bpy.data.meshes.new('gun')
    a, b = to_world((0.06, 0.625, -0.03)), to_world((0.06, 0.625, 0.48))
    t = 0.012 / S
    corner = ((t, 0, t), (-t, 0, t), (-t, 0, -t), (t, 0, -t))
    gun_me.from_pydata([a + Vector(c) for c in corner] + [b + Vector(c) for c in corner], [],
                       [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)])
    scene.collection.objects.link(bpy.data.objects.new('gun', gun_me))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.type = 'ORTHO'
    scene.render.resolution_x, scene.render.resolution_y = 800, 1000
    mid = Vector((0, 0, 0.92))
    grip = to_world((0.05, 0.6, 0.13))
    for nme, at, scale, aim in (('front', (0, -10, 0.92), 2.05, mid), ('side', (10, 0, 0.92), 2.05, mid), ('back', (0, 10, 0.92), 2.05, mid),
                                ('three_quarter', (6, -8, 5), 2.05, mid),
                                ('hands_top', grip + Vector((0, 0, 4)), 0.6, grip),
                                ('hands_left', grip + Vector((4, -0.5, 0.5)), 0.6, grip),
                                ('head', (0, -10, 1.66), 0.35, Vector((0, 0, 1.66))),
                                ('head_side', (10, -0.05, 1.66), 0.35, Vector((0, -0.05, 1.66)))):
        cam.location = at
        cam.data.ortho_scale = scale
        cam.rotation_euler = (aim - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(preview, nme + '.png')
        bpy.ops.render.render(write_still=True)
