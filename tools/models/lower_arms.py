"""Copy with the arms lowered 62 deg out of the T-pose, baked in as the rest pose (Mixamo bone names).

blender -b --python lower_arms.py -- <in.glb> <out.glb>
"""
import bpy, sys, math
from mathutils import Matrix
src, dst = sys.argv[sys.argv.index('--')+1:][:2]
assert src != dst and '/art/source/' not in dst
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
for o in list(bpy.data.objects):
    if o.type == 'MESH' and not any(m.type == 'ARMATURE' for m in o.modifiers):
        print('DROP', o.name); bpy.data.objects.remove(o, do_unlink=True)
arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
A = arm.matrix_world.to_3x3().normalized()
for side, sign in (('Left', 1), ('Right', -1)):
    pb = [p for p in arm.pose.bones if p.name.startswith(f'mixamorig:{side}Arm_')][0]
    rest = pb.bone.matrix_local.to_3x3()
    Ra = A.inverted() @ Matrix.Rotation(math.radians(62 * sign), 3, 'Y') @ A
    pb.rotation_mode = 'QUATERNION'
    pb.rotation_quaternion = (rest.inverted() @ Ra @ rest).to_quaternion()
bpy.context.view_layer.update()
for o in meshes:
    mod = [m for m in o.modifiers if m.type == 'ARMATURE'][0]
    bpy.context.view_layer.objects.active = o
    with bpy.context.temp_override(object=o, active_object=o):
        bpy.ops.object.modifier_copy(modifier=mod.name)
        bpy.ops.object.modifier_apply(modifier=mod.name)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='POSE')
bpy.ops.pose.select_all(action='SELECT')
bpy.ops.pose.armature_apply(selected=False)
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_skins=True, export_animations=False)
print('PREP ok', dst)
