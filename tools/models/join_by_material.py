"""Copy with the parts that share a material joined into one mesh: fewer draw calls.

blender -b --python join_by_material.py -- <in.glb> <out.glb>
"""
import bpy, sys
src, dst = sys.argv[sys.argv.index('--')+1:][:2]
assert src != dst and '/art/source/' not in dst
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
groups = {}
for o in bpy.data.objects:
    if o.type == 'MESH':
        groups.setdefault(o.active_material.name if o.active_material else 'none', []).append(o)
for name, objs in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
print('JOIN', {k: len(v) for k, v in groups.items()})
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_skins=True, export_animations=False)
