"""Pose a Mixamo-rigged soldier for the game and export him as one textured, skinned mesh.

[GRIP=rifle|rocket|pistol] blender -b --python fit_soldier.py -- <trimmed.glb> <posed.glb> [preview dir]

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
# (`GRIP=rifle|rocket|pistol`; one model file each). The rifle's right hand is today's `RIFLE_GRIP`; his
# arms are a real man's length (today's are long), so the left hand holds the magazine well
# instead of the handguard. Every kit but the rocket holds its gun so. The rocket tube rides his
# right shoulder (`HOLDS`): the right hand on its grip, the left under it, as far forward as his
# arm reaches.
GRIPS = {
    # M4: the right hand on the pistol grip (a little lower than M2's, which held the receiver) and
    # the left on the handguard, reached by turning his chest (`TWISTS`).
    'rifle': {
        'Right': {'wrist': (0.105, 0.58, 0.1), 'elbow': (0.21, 0.58, 0.0)},
        'Left': {'wrist': (0.05, 0.588, 0.25), 'elbow': (-0.1, 0.55, 0.12)},
    },
    'rocket': {
        'Right': {'wrist': (0.125, 0.745, 0.13), 'elbow': (0.21, 0.6, 0.05)},
        'Left': {'wrist': (0.055, 0.765, 0.19), 'elbow': (-0.06, 0.6, 0.12)},
    },
    # Held out in both hands just under his shoulders (soldier models M4): the right on its grip
    # (`gunModels.HANDS`, measured on the result), the left wrapped round it from the left, palm in.
    'pistol': {
        'Right': {'wrist': (0.08, 0.68, 0.22), 'elbow': (0.18, 0.64, 0.06), 'palm': (-1, -0.1, 0)},
        'Left': {'wrist': (0.025, 0.67, 0.205), 'elbow': (-0.1, 0.62, 0.05), 'palm': (1, 0.3, 0)},
    },
}
GRIP_NAME = os.environ.get('GRIP', 'rifle')
GRIP = GRIPS[GRIP_NAME]
# How far (degrees) his chest turns to his right for a grip, left shoulder forward, his head turned
# back to the front: a man shouldering a rifle stands bladed, which is how his left hand reaches
# the handguard on arms of a real man's length (M4).
TWISTS = {'rifle': 30}
# And how far (degrees) his left shoulder rolls forward on top of that, as a shooter's support
# shoulder does: the last few centimeters to the handguard.
REACHES = {'rifle': 25}
STRETCH = 1.0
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
# --- fingers: a bone chain for each ---------------------------------------------------------------
# The download's hand is rigged as a mitten: "Index1" runs from the wrist to the knuckles (it is the
# palm), "Index2" and "Index3" carry all four fingers at once, and "Middle" is a stub at the tips with
# hardly any weight. Curling it bent the whole hand at the wrist and left the fingers straight
# (Brendan, M4). So each hand gets a chain of three bones per finger, laid along the glove's own
# fingers, and the glove is weighted to them by how far along each finger a vertex lies.
FINGERS = ('Index', 'Middle', 'Ring', 'Pinky')   # from the thumb's side
SEGMENTS = (0.45, 0.3, 0.25)   # each segment's share of a finger, knuckle to tip
BLEND = 0.006                  # m: weights fade from one segment to the next over this either side of a joint
KNUCKLE = 0.142                # m from the wrist joint: the knuckle line (the right hand's old "Index2"
                               # joint, a little back; the left's is out of step with it)
OLD_FINGER = re.compile(r'^(Left|Right)Hand(Index|Middle)\d$')


def bone_name(name):
    return re.sub(r'^mixamorig:|_\d+$', '', name)


def smooth(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def rig_fingers(side):
    W = arm.matrix_world
    wrist = W @ pose(f'{side}Hand').head
    knuckle = W @ pose(f'{side}HandIndex2').head
    along = (knuckle - wrist).normalized()
    normal = (PALM - along * PALM.dot(along)).normalized()
    across = along.cross(normal)
    print('KNUCKLE', side, 'old joint at', round((knuckle - wrist).length, 4), 'm from the wrist', flush=True)
    knuckle = wrist + along * KNUCKLE
    hand_group = next(b.name for b in arm.data.bones if bone_name(b.name) == f'{side}Hand')

    def side_groups(o):
        return {vg.index: bone_name(vg.name) for vg in o.vertex_groups if bone_name(vg.name).startswith(side + 'Hand')}

    glove = parts['Gloves']
    groups = side_groups(glove)
    olds = {i for i, n in groups.items() if OLD_FINGER.match(n)}
    thumbs = {i for i, n in groups.items() if 'Thumb' in n}
    # The glove's vertices on this hand, in the hand's frame: t along it from the knuckles, u across.
    verts = []
    for v in glove.data.vertices:
        mine = sum(g.weight for g in v.groups if g.group in groups)
        thumb = sum(g.weight for g in v.groups if g.group in thumbs)
        if mine < 0.5 or thumb > 0.5:
            continue
        p = glove.matrix_world @ v.co
        # By index: the mesh's vertex objects go stale once the armature has been in edit mode.
        verts.append((v.index, (p - knuckle).dot(along), (p - knuckle).dot(across), (p - knuckle).dot(normal)))
    fingers = [x for x in verts if x[1] > 0.015]
    # Four lanes across the hand: 1-D k-means from evenly spread starts.
    us = sorted(x[2] for x in fingers)
    centers = [us[int((i + 0.5) * len(us) / 4)] for i in range(4)]
    for _ in range(20):
        lanes = [[] for _ in centers]
        for x in fingers:
            lanes[min(range(4), key=lambda i: abs(x[2] - centers[i]))].append(x)
        centers = [sum(x[2] for x in lane) / len(lane) for lane in lanes]
    order = sorted(range(4), key=lambda i: centers[i])
    # The thumb's side first: its knuckles are nearer the thumb tip.
    thumb_tip = W @ pose(f'{side}HandThumb4').head
    if abs((thumb_tip - knuckle).dot(across) - centers[order[0]]) > abs((thumb_tip - knuckle).dot(across) - centers[order[-1]]):
        order.reverse()
    chains = []
    for finger, i in zip(FINGERS, order):
        lane = lanes[i]
        tip = max(x[1] for x in lane)
        depth = sum(x[3] for x in lane) / len(lane)
        cuts = [0.0]
        for share in SEGMENTS:
            cuts.append(cuts[-1] + share * tip)
        chains.append((finger, centers[i], depth, cuts))
        print('FINGER', side, finger, 'length', round(tip, 4), 'm,', len(lane), 'vertices', flush=True)
    # The bones, in the armature's own space, each segment parented to the one before.
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    inv = W.inverted()
    names = {}
    for finger, u, depth, cuts in chains:
        parent = arm.data.edit_bones[hand_group]
        for seg in range(3):
            name = f'mixamorig:{side}HandGrip{finger}{seg + 1}'
            eb = arm.data.edit_bones.new(name)
            eb.head = inv @ (knuckle + along * cuts[seg] + across * u + normal * depth)
            eb.tail = inv @ (knuckle + along * cuts[seg + 1] + across * u + normal * depth)
            eb.parent = parent
            parent = eb
            names[(finger, seg)] = name
    bpy.ops.object.mode_set(mode='OBJECT')
    # Weights: every mesh's old finger weights go to the hand (they were the palm's, or a cuff's)...
    for o in parts.values():
        og = side_groups(o)
        old = {i for i, n in og.items() if OLD_FINGER.match(n)}
        if not old:
            continue
        hand = o.vertex_groups.get(hand_group) or o.vertex_groups.new(name=hand_group)
        for v in o.data.vertices:
            moved = sum(g.weight for g in v.groups if g.group in old)
            if moved > 0:
                for i in old:
                    o.vertex_groups[i].remove([v.index])
                hand.add([v.index], moved, 'ADD')
    # ...and the glove's fingers go to their own chain, by how far along a vertex is.
    for o in [glove]:
        bones = {key: o.vertex_groups.new(name=name) for key, name in names.items()}
        hand = o.vertex_groups[hand_group]
        for index, t, u, _ in verts:
            if t < -BLEND:
                continue
            v = o.data.vertices[index]
            finger, _, _, cuts = min(chains, key=lambda c: abs(u - c[1]))
            # Weights over [hand, seg1, seg2, seg3]: each joint fades one into the next.
            w = [1.0, 0.0, 0.0, 0.0]
            for j in range(3):
                k = smooth((t - cuts[j] + BLEND) / (2 * BLEND))
                w[j + 1] = w[j] * k
                w[j] *= 1 - k
            total = sum(g.weight for g in v.groups if g.group in groups)
            for g in list(v.groups):
                if g.group in groups:
                    o.vertex_groups[g.group].remove([v.index])
            hand.add([v.index], w[0] * total, 'REPLACE')
            for j in range(3):
                if w[j + 1] > 0:
                    bones[(finger, j)].add([v.index], w[j + 1] * total, 'REPLACE')
    bpy.context.view_layer.update()


# How far each finger's three joints close (rad): wrapped round a grip about 3 cm thick, not a
# fist (a fist left no room for the gun, Brendan); the trigger finger a little less.
CURL = {'Index': (0.85, 0.85, 0.45), 'Middle': (1.0, 1.05, 0.55), 'Ring': (1.05, 1.1, 0.55),
        'Pinky': (1.1, 1.1, 0.55)}
THUMB = (0.35, 0.25, 0.2)

for side in ('Left', 'Right'):
    rig_fingers(side)
    for finger, angles in CURL.items():
        for seg, angle in enumerate(angles, start=1):
            pb = pose(f'{side}HandGrip{finger}{seg}')
            rotate_world(pb, Matrix.Rotation(angle, 3, direction(pb).cross(PALM).normalized()))
    for seg, angle in enumerate(THUMB, start=1):
        pb = pose(f'{side}HandThumb{seg}')
        rotate_world(pb, Matrix.Rotation(angle, 3, direction(pb).cross(Vector((0, -1, 0))).normalized()))


def game_point(w):
    """Blender's world back to game space (u): `to_world`'s inverse."""
    return tuple(round(c, 3) for c in (-w.x * S, w.z * S + DY, -w.y * S))


twist = math.radians(TWISTS.get(GRIP_NAME, 0))
if twist:
    before = [game_point(arm.matrix_world @ pose(f'{side}Arm').head) for side in ('Left', 'Right')]
    # Game +z is Blender's -Y and game x is Blender's -X: turning to his right (clockwise from
    # above) is turning clockwise about Blender's Z too, a negative angle.
    for name in ('Spine1', 'Spine2'):
        rotate_world(pose(name), Matrix.Rotation(-twist / 2, 3, 'Z'))
    rotate_world(pose('Neck'), Matrix.Rotation(twist, 3, 'Z'))
    roll = math.radians(REACHES.get(GRIP_NAME, 0))
    # The left collarbone's tip goes forward (game +z, Blender -Y) from his left (Blender +X).
    rotate_world(pose('LeftShoulder'), Matrix.Rotation(-roll, 3, 'Z'))
    after = [game_point(arm.matrix_world @ pose(f'{side}Arm').head) for side in ('Left', 'Right')]
    print('TWIST', round(math.degrees(twist)), 'shoulders', before, '→', after)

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
    want = grip.get('palm', (-1, 0.3, 0) if side == 'Right' else (0.4, 1, 0))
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
    grip = to_world(GRIP['Right']['wrist'])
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
