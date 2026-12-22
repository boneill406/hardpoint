"""Take the soldiers' guns out of the weapon pack: painted, cleaned up, turned to face the game's way.

blender -b --python extract_guns.py -- <weapon_pack.glb> <guns.json> [preview dir]

Input: r2detta's "Low-Poly Weapon Asset Pack" (art/LICENSES.md), every gun flat gray, its faces in
groups by shade (`AK47_60_0`, …), each face its own piece (the vertices are split for flat shading).
Output: the game's `public/models/guns.json` (soldier models M4): per gun, in the gun's own meters,
facing +z (x right, y up), the bore's line on y = 0 and its muzzle at z = 0: flat-shaded triangles
(a corner per face direction), a color per corner from the gun's palette, and where the right hand
holds it (`grip`) and its butt (`butt`, the z of its rearmost point).

1. Each gun's faces are welded into pieces and painted (`GUNS`): a finish per shade group, and the
   thin pieces in it (barrels, gas tubes, sights, levers) another, so the AK's handguard is wood and
   its barrel, in the same group, steel.
2. Faces that lie flat on each other and share a finish are dissolved into one (Blender's limited
   dissolve), then triangulated: the same shape for fewer triangles (`BUDGET`).
3. Turned into the game's axes (the pack's muzzles point along -Y, up is +Z) and written as JSON.
"""
import bpy, bmesh, json, math, os, sys
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
src, dst = args[0], args[1]
preview = args[2] if len(args) > 2 else None
assert '/art/source/' not in dst

BUDGET = 1500     # triangles a gun, at most: about 1,200 (Brendan, 2026-12-21), a few over, untouched
FLAT = math.radians(5)  # faces this close to one plane are one face
THIN = 0.03       # a piece no thicker than this share of the gun's length is a barrel, a rod or a lever
WELD = 1e-5       # m: corners this close are one
DUST = float(os.environ.get('DUST', 0.012))  # m: pieces smaller than this every way are dropped (screws, pins, tiny ribs)
FINISHES = {
    'steel': '#45484c',      # blued or parkerized metal
    'black': '#2d2f32',      # anodized receivers, polymer furniture
    'polymer': '#37393b',
    'wood': '#74492a',
    'tan': '#a08b66',        # flat dark earth polymer
    'olive': '#555a41',      # an ammo box or pouch
}
# The pack draws each gun's parts in grays from about #7a7a7a to #f5f5f5; those shades become a
# factor on the finish, darkest to lightest, so a black gun's parts still read apart. Near-black
# shows no light on its faces, so no finish is darker than about #2d2f32 (Brendan: "flat").
TONE_DARK, TONE_LIGHT = 0.48, 0.96
TONES = (0.72, 1.3)
# id: the pack's name, a finish per shade group (the group's name with the gun's prefix and Blender's
# suffix taken off; `*` for any other), and the finish of the thin pieces in each group ('thin').
# `ahead`: in these groups, the pieces wholly ahead of this share of the length (from the butt) take
# the thin pieces' finish too. `grip`: where his right hand closes on the pistol grip, in meters from the butt along the bore
# and below it (read off the previews' rulers).
GUNS = {
    'ak47': {'pack': 'AK47', 'finish': {'50': 'steel', '60': 'wood', '70': 'wood', '*': 'steel'},
             # The handguard's group runs on to the front sight; the stock's holds the receiver's lever.
             'ahead': {'60': 0.76, '70': 0.355}, 'thin': 'steel', 'grip': (0.3, 0.085)},
    'm60': {'pack': 'M60', 'finish': {'*': 'steel', 'Magazine_30': 'olive', '80': 'black'},
            'thin': 'steel', 'grip': (0.46, 0.12)},
    'glock17': {'pack': 'Glock17', 'finish': {'30': 'black', '60': 'polymer', '70': 'steel', '*': 'black'},
                'thin': None, 'grip': (0.05, 0.07)},
    'm16a4': {'pack': 'M16A4', 'finish': {'50': 'black', '60': 'black', '70': 'polymer', '*': 'steel'},
              'thin': 'steel', 'grip': (0.36, 0.093)},
    'm249': {'pack': 'M249', 'finish': {'Magazine_70': 'olive', '*': 'black'},
             'thin': 'steel', 'grip': (0.35, 0.13)},
    'fn2000': {'pack': 'FN2000', 'finish': {'50': 'black', '60': 'tan', '80': 'tan', '*': 'black'},
               'thin': 'steel', 'grip': (0.33, 0.07)},
}
CATEGORIES = {'Assault_Rifles', 'Heavy_Machine_Guns', 'Pistols', 'Shotguns', 'Snipers', 'Spec_Ops', 'WW2'}

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)


def gun_of(o):
    p = o
    while p.parent and p.parent.name not in CATEGORIES:
        p = p.parent
    return p.name


def group_of(o, pack):
    name = o.name[:-2] if o.name.endswith('_0') else o.name
    prefix = pack + '_'
    if name.startswith(prefix):
        return name[len(prefix):]
    return name.split('_', 1)[1] if '_' in name else name  # Pistol_Magazine_2_30 → Magazine_2_30


def finish_of(spec, group):
    for key, finish in spec['finish'].items():
        if key != '*' and (group == key or group.startswith(key + '_') or group.endswith('_' + key) and key.startswith('Magazine')):
            return finish
    return spec['finish']['*']


def to_game(p):
    """The pack's world (muzzle toward -Y, Z up) to the gun's game axes (x right, y up, z forward)."""
    return Vector((-p.x, p.z, -p.y))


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
    return out


def build(gid, spec):
    """One mesh in the game's axes, a material slot per (finish, tone), and the slots' list."""
    objs = [o for o in bpy.data.objects if o.type == 'MESH' and gun_of(o) == spec['pack']]
    assert objs, gid
    bm = bmesh.new()
    slots = []
    length = gun_length(objs)
    butt = butt_y(objs)

    def slot(finish, tone):
        key = (finish, round(tone, 2))
        if key not in slots:
            slots.append(key)
        return slots.index(key)

    for o in objs:
        part = bmesh.new()
        part.from_mesh(o.data)
        part.transform(o.matrix_world)
        bmesh.ops.remove_doubles(part, verts=part.verts, dist=WELD)
        group = group_of(o, spec['pack'])
        base = slot(finish_of(spec, group), tone_of(o))
        thin = slot(spec['thin'], tone_of(o)) if spec['thin'] else base
        ahead = spec.get('ahead', {}).get(group)
        for comp in pieces(part):
            pts = [v.co for f in comp for v in f.verts]
            size = sorted(max(p[i] for p in pts) - min(p[i] for p in pts) for i in range(3))
            rod = size[1] < THIN * length and (max(p.y for p in pts) - min(p.y for p in pts)) > size[1] * 2
            for f in comp:
                # The muzzle points along -Y, so how far ahead of the butt a face is: butt − y.
                forward = ahead is not None and (butt - f.calc_center_median().y) / length > ahead
                f.material_index = thin if rod or forward else base
        me = bpy.data.meshes.new('tmp')
        part.to_mesh(me)
        part.free()
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=WELD)
    dust = [f for comp in pieces(bm) if extent(comp) < DUST for f in comp]
    bmesh.ops.delete(bm, geom=dust, context='FACES')
    for v in bm.verts:
        v.co = to_game(v.co)
    # Turning x → -x mirrors the gun; flip every face so its front still faces out.
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    before = sum(len(f.verts) - 2 for f in bm.faces)
    bmesh.ops.dissolve_limit(bm, angle_limit=FLAT, verts=bm.verts, edges=bm.edges, delimit={'MATERIAL'})
    bmesh.ops.triangulate(bm, faces=bm.faces)
    print('GUN', gid, before, '→', len(bm.faces), 'triangles')
    return bm, slots


def tone_of(o):
    """How light the pack drew this group, as a factor on its finish: its parts stay told apart."""
    color = o.material_slots[0].material.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value
    light = (0.3 * color[0] + 0.59 * color[1] + 0.11 * color[2]) ** (1 / 2.2)  # sRGB
    share = min(1.0, max(0.0, (light - TONE_DARK) / (TONE_LIGHT - TONE_DARK)))
    return TONES[0] + share * (TONES[1] - TONES[0])


_lengths = {}


def butt_y(objs):
    return max((o.matrix_world @ v.co).y for o in objs for v in o.data.vertices)


def extent(comp):
    pts = [v.co for f in comp for v in f.verts]
    return max(max(p[i] for p in pts) - min(p[i] for p in pts) for i in range(3))


def gun_length(objs):
    key = id(objs[0])
    if key not in _lengths:
        ys = [(o.matrix_world @ v.co).y for o in objs for v in o.data.vertices]
        _lengths[key] = max(ys) - min(ys)
    return _lengths[key]


def bore(bm):
    """The muzzle's middle: the centre of the corners within 2 mm of the gun's front."""
    front = max(v.co.z for v in bm.verts)
    tip = [v.co for v in bm.verts if v.co.z > front - 0.002]
    mid = sum(tip, Vector()) / len(tip)
    return Vector((mid.x, mid.y, front))


def hex_rgb(h):
    return [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]


out = {'finishes': FINISHES, 'guns': {}}
meshes = {}
for gid, spec in GUNS.items():
    bm, slots = build(gid, spec)
    muzzle = bore(bm)
    for v in bm.verts:  # the bore's line on y = 0, its muzzle at z = 0
        v.co -= muzzle
    butt = min(v.co.z for v in bm.verts)
    tris = len(bm.faces)
    assert tris <= BUDGET, f'{gid}: {tris} triangles, over {BUDGET}'
    # A corner per (place, face direction, color): the triangles of one flat face share theirs.
    positions, normals, paint, indices, palette, corners = [], [], [], [], [], {}
    for f in bm.faces:
        n = tuple(round(c, 3) for c in f.normal)
        finish, tone = slots[f.material_index]
        rgb = tuple(round(min(1.0, c * tone), 3) for c in hex_rgb(FINISHES[finish]))
        if rgb not in palette:
            palette.append(rgb)
        color = palette.index(rgb)
        # Babylon's front faces wind clockwise, Blender's the other way: corners written in reverse.
        for v in reversed(f.verts):
            p = tuple(round(c, 4) for c in v.co)
            key = (p, n, color)
            if key not in corners:
                corners[key] = len(paint)
                positions += p
                normals += n
                paint.append(color)
            indices.append(corners[key])
    along, below = spec['grip']
    out['guns'][gid] = {
        'positions': positions, 'normals': normals, 'palette': [list(c) for c in palette],
        'paint': paint, 'indices': indices,
        'butt': round(butt, 4), 'grip': [0, -below, round(butt + along, 4)],
    }
    print('  butt', round(butt, 3), 'm; grip', out['guns'][gid]['grip'])
    me = bpy.data.meshes.new(gid)
    bm.to_mesh(me)
    for finish, tone in slots:
        mat = bpy.data.materials.new(f'{finish}-{tone}')
        mat.diffuse_color = (*[min(1.0, c * tone) ** 2.2 for c in hex_rgb(FINISHES[finish])], 1)
        me.materials.append(mat)
    meshes[gid] = me
    bm.free()

os.makedirs(os.path.dirname(os.path.abspath(dst)), exist_ok=True)
with open(dst, 'w') as fh:
    json.dump(out, fh, separators=(',', ':'))
print('WROTE', dst)

if preview:
    # Side views, painted, a tick every 5 cm from the butt and the grip marked.
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'MATERIAL'
    scene.display.shading.background_type = 'VIEWPORT'
    scene.display.shading.background_color = (0.55, 0.57, 0.6)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.type = 'ORTHO'
    red = bpy.data.materials.new('mark')
    red.diffuse_color = (1, 0.1, 0.05, 1)
    os.makedirs(preview, exist_ok=True)
    for gid, me in meshes.items():
        for o in list(bpy.data.objects):
            if o is not cam:
                bpy.data.objects.remove(o, do_unlink=True)
        g = out['guns'][gid]
        # The gun's axes have y up; Blender's world has z up: turn them a quarter about x.
        frame = bpy.data.objects.new('frame', None)
        scene.collection.objects.link(frame)
        frame.rotation_euler = (math.pi / 2, 0, 0)
        obj = bpy.data.objects.new(gid, me)
        scene.collection.objects.link(obj)
        obj.parent = frame
        butt = g['butt']
        ticks = int(-butt / 0.05) + 1
        for i in range(ticks + 1):
            bpy.ops.mesh.primitive_cube_add(size=1)
            t = bpy.context.object
            t.parent = frame
            t.location = (0.2, -0.13, butt + i * 0.05)
            t.scale = (0.001, 0.03 if i % 2 == 0 else 0.015, 0.002)
            t.data.materials.append(red)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.008)
        dot = bpy.context.object
        dot.parent = frame
        dot.location = (0.2, g['grip'][1], g['grip'][2])
        dot.data.materials.append(red)
        length = -butt
        cam.data.ortho_scale = max(length * 1.15, 0.45)
        # From his right: the muzzle (game +z, here -y) to the left of the picture.
        cam.location = (2, length / 2, -0.04)
        cam.rotation_euler = (math.pi / 2, 0, math.pi / 2)
        scene.render.resolution_x = 1200
        scene.render.resolution_y = 520
        scene.render.filepath = os.path.join(preview, gid + '.png')
        bpy.ops.render.render(write_still=True)
        # And from above his right shoulder, ahead of him: how the depth reads.
        for o in frame.children:
            if o is not obj:
                o.hide_render = True
        mid = Vector((0, 0.03, butt / 2))  # gun axes; Blender's are (x, -z, y)
        target = Vector((mid.x, -mid.z, mid.y))
        cam.location = target + Vector((0.9, -0.9, 0.7)) * length
        cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(preview, gid + '_34.png')
        bpy.ops.render.render(write_still=True)
