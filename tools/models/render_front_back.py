"""Front and back renders of each model given, side by side.

blender -b --python render_front_back.py -- <out dir> <a.glb> [b.glb ...]
"""
import bpy, sys, math, os
from mathutils import Vector
args = sys.argv[sys.argv.index('--')+1:]
out, files = args[0], args[1:]
os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
for i, f in enumerate(files):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f)
    root = bpy.data.objects.new('copy', None); bpy.context.scene.collection.objects.link(root)
    for o in set(bpy.data.objects) - before:
        if o.parent is None and o is not root: o.parent = root
    root.location.x = (i - (len(files) - 1) / 2) * 1.1
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE'
world = bpy.data.worlds.new('w'); scene.world = world
bg = world.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.5, 0.48, 0.45, 1); bg.inputs[1].default_value = 1.0
for name, rot in (('key', (50, 0, -35)), ('fill', (60, 0, 145))):
    l = bpy.data.objects.new(name, bpy.data.lights.new(name, 'SUN'))
    l.data.energy = 4.0 if name == 'key' else 2.0; l.rotation_euler = tuple(math.radians(a) for a in rot)
    scene.collection.objects.link(l)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.05
scene.render.resolution_x, scene.render.resolution_y = 700, 1000
for name, y in (('front', -10), ('back', 10)):
    cam.location = (0, y, 0.92)
    cam.rotation_euler = (Vector((0, 0, 0.92)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = os.path.join(out, f'{name}.png')
    bpy.ops.render.render(write_still=True)
