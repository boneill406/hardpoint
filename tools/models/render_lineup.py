"""Models side by side from the game camera at game size, and close up (textured and clay).

blender -b --python render_lineup.py -- <out dir> <a.glb> [b.glb ...]
"""
import bpy, sys, math, os
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

args = sys.argv[sys.argv.index('--')+1:]
out = args[0]
os.makedirs(out, exist_ok=True)

def load_file(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        if o.name.startswith('Icosphere'):
            bpy.data.objects.remove(o)
    new = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new('copy', None); bpy.context.scene.collection.objects.link(root)
    for o in new:
        if o.parent is None: o.parent = root
    for m in [o for o in new if o.type=='MESH']:
        print('UV', os.path.basename(path), m.name, [u.name for u in m.data.uv_layers], m.data.uv_layers.active.name if m.data.uv_layers.active else None)
    meshes = [o for o in new if o.type == 'MESH']
    arm = [o for o in new if o.type == 'ARMATURE'][0]
    return root, arm, meshes

def tris(o):
    o.data.calc_loop_triangles(); return len(o.data.loop_triangles)

def skin_mesh(meshes):
    # the bare body: the mesh weighted to the most bones and spanning head to legs
    return max(meshes, key=lambda o: (o.dimensions.z, len(o.data.vertices)) if len({g.group for v in o.data.vertices for g in v.groups}) > 20 else (0, 0))

def trim_hidden(meshes, skin):
    deps = bpy.context.evaluated_depsgraph_get()
    others = [o for o in meshes if o is not skin]
    import bmesh
    verts, polys = [], []
    for o in others:
        m = o.data
        base = len(verts)
        verts += [o.matrix_world @ v.co for v in m.vertices]
        polys += [[base + i for i in p.vertices] for p in m.polygons]
    tree = BVHTree.FromPolygons(verts, polys)
    bm = bmesh.new(); bm.from_mesh(skin.data)
    mw = skin.matrix_world; nm = mw.to_3x3().inverted().transposed()
    kill = []
    for f in bm.faces:
        c = mw @ f.calc_center_median(); n = (nm @ f.normal).normalized()
        hidden = True
        # covered if a ray outward (and two tilted ones) hits clothing within 6 cm
        for d in (n, (n + Vector((0, 0, 0.5))).normalized(), (n - Vector((0, 0, 0.5))).normalized()):
            hit = tree.ray_cast(c + d * 0.001, d, 0.06)
            if hit[0] is None: hidden = False; break
        if hidden: kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(skin.data); bm.free()
    return len(kill)

def decimate(meshes, target):
    total = sum(tris(o) for o in meshes)
    ratio = min(1.0, target / total)
    for o in meshes:
        mod = o.modifiers.new('dec', 'DECIMATE'); mod.ratio = ratio
        bpy.context.view_layer.objects.active = o
        with bpy.context.temp_override(object=o):
            bpy.ops.object.modifier_move_to_index(modifier='dec', index=0)
            bpy.ops.object.modifier_apply(modifier='dec')
    return sum(tris(o) for o in meshes)

def lower_arms(arm, deg=68):
    A = arm.matrix_world.to_3x3().normalized()
    for side, sign in (('Left', 1), ('Right', -1)):
        pb = [p for p in arm.pose.bones if p.name.startswith(f'mixamorig:{side}Arm_')][0]
        rest = pb.bone.matrix_local.to_3x3()
        Rw = Matrix.Rotation(math.radians(deg * sign), 3, 'Y')
        Ra = A.inverted() @ Rw @ A
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = (rest.inverted() @ Ra @ rest).to_quaternion()

bpy.ops.wm.read_factory_settings(use_empty=True)
files = args[1:]
copies = []
for i, f in enumerate(files):
    root, arm, meshes = load_file(f)
    lower_arms(arm)
    root.location.x = (i - (len(files) - 1) / 2) * 1.3
    copies.append((root, arm, meshes, ''))
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE'
world = bpy.data.worlds.new('w'); scene.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (0.42, 0.40, 0.36, 1)
world.node_tree.nodes['Background'].inputs[1].default_value = 1.0
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy = 4.5; sun.rotation_euler = (math.radians(40), math.radians(15), math.radians(-30))
scene.collection.objects.link(sun)
floor = bpy.data.meshes.new('floor'); floor.from_pydata([(-20,-20,0),(20,-20,0),(20,20,0),(-20,20,0)], [], [(0,1,2,3)])
fo = bpy.data.objects.new('floor', floor); scene.collection.objects.link(fo)
fm = bpy.data.materials.new('floor'); fm.use_nodes = True
fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.36, 0.33, 0.28, 1)
floor.materials.append(fm)

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam

def render(name, loc, target, res, lens_fov=None, ortho=None, border=None):
    cam.location = loc
    d = Vector(target) - Vector(loc)
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    if ortho:
        cam.data.type = 'ORTHO'; cam.data.ortho_scale = ortho
    else:
        cam.data.type = 'PERSP'; cam.data.sensor_fit = 'VERTICAL'; cam.data.angle = lens_fov
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    if border:
        scene.render.use_border = True; scene.render.use_crop_to_border = True
        scene.render.border_min_x, scene.render.border_max_x, scene.render.border_min_y, scene.render.border_max_y = border
    else:
        scene.render.use_border = False
    scene.render.filepath = os.path.join(out, name)
    bpy.ops.render.render(write_still=True)

# game camera: 58 deg elevation, 34 u away, fov 0.75 rad vertical; scale 1.8 m model / 0.96 u soldier
k = 1.8 / 0.96
dist = 34 * k; el = math.radians(58)
mid = Vector((0, 0, 0.9))
# looking "north" from behind: soldiers face the camera at 3/4 (rotate them 150 deg)
for root, *_ in copies: root.rotation_euler.z = math.radians(160)
render('game_view.png', mid + Vector((0, -dist * math.cos(el), dist * math.sin(el))), mid, (2160, 1350), lens_fov=0.75, border=(0.455, 0.545, 0.46, 0.54))
for root, *_ in copies: root.rotation_euler.z = math.radians(0)
render('front.png', Vector((0, -12, 0.95)), Vector((0, 0, 0.95)), (1800, 1000), ortho=3.6)
render('heads.png', Vector((0, -12, 1.5)), Vector((0, 0, 1.5)), (1800, 500), ortho=3.6)
for root, *_ in copies: root.rotation_euler.z = math.radians(35)
render('three_quarter.png', Vector((0, -12, 6.0)), Vector((0, 0, 0.9)), (1800, 1000), ortho=3.6)
clay = bpy.data.materials.new('clay'); clay.use_nodes = True
clay.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.6, 0.6, 0.58, 1)
for root, arm, meshes, _ in copies:
    for m in meshes:
        for slot in m.material_slots: slot.material = clay
fo.data.materials[0] = fm
render('clay_three_quarter.png', Vector((0, -12, 6.0)), Vector((0, 0, 0.9)), (1800, 1000), ortho=3.6)
for root, *_ in copies: root.rotation_euler.z = 0
render('clay_heads.png', Vector((0, -12, 1.5)), Vector((0, 0, 1.5)), (1800, 500), ortho=3.6)
