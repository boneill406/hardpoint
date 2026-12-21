"""Copy of a soldier with stray unskinned meshes and the skin hidden under its clothes removed.

The skin is the biggest mesh of the material the eyes share (PackedMaterial0 in the doctortex
soldiers). A skin face goes if a ray out along its normal, from its middle and every corner,
meets clothing within 10 cm. Only clothing counts: the eyes and the lashes share the skin's
material, and counting the lashes, which stand just in front of the eyelids, took the eyelids away.
Never writes the source.

blender -b --python trim_hidden_skin.py -- <in.glb> <out.glb>
"""
import bpy, sys, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
src, dst = sys.argv[sys.argv.index('--')+1:][:2]
assert src != dst and '/art/source/' not in dst
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
for o in list(bpy.data.objects):
    if o.type == 'MESH' and not any(m.type == 'ARMATURE' for m in o.modifiers):
        bpy.data.objects.remove(o, do_unlink=True)
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
skin = max((o for o in meshes if o.material_slots[0].material.name.startswith('PackedMaterial0')), key=lambda o: len(o.data.polygons))
verts, polys = [], []
for o in meshes:
    if o.material_slots[0].material.name.startswith('PackedMaterial0'): continue
    base = len(verts)
    verts += [o.matrix_world @ v.co for v in o.data.vertices]
    polys += [[base + i for i in p.vertices] for p in o.data.polygons]
tree = BVHTree.FromPolygons(verts, polys)
bm = bmesh.new(); bm.from_mesh(skin.data)
mw = skin.matrix_world; nm = mw.to_3x3().inverted().transposed()
kill = []
for f in bm.faces:
    n = (nm @ f.normal).normalized()
    pts = [mw @ f.calc_center_median()] + [mw @ v.co for v in f.verts]
    if all(tree.ray_cast(p + n * 0.002, n, 0.1)[0] is not None for p in pts):
        kill.append(f)
before = len(bm.faces)
bmesh.ops.delete(bm, geom=kill, context='FACES')
bm.to_mesh(skin.data); bm.free()
print(f'CLEAN skin {skin.name}: {before} faces -> {before - len(kill)}')
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_skins=True, export_animations=False)
