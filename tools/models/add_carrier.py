"""Give the Russian soldier the Ukrainian's plate carrier, front and back.

blender -b --python add_carrier.py -- <russian trimmed.glb> <ukrainian trimmed.glb> <out.glb> [mask.png]

doctortex's two soldiers wear the same jacket (the same mesh, the same texture layout); the
Ukrainian's carrier is only paint on it: two smooth coyote panels, front and back, where the
Russian's olive harness has holes. So the panels are found in the Ukrainian's jacket texture
(their color, smoothed, grown out from a point inside each) and painted into the Russian's in
`CARRIER_COLOR` (their own coyote by default), keeping only their light and shade (stitching,
weave), grown a little to meet the harness, with a soft edge. No geometry changes. Writes a new
file; the downloads are never touched.
"""
import bpy, os, sys
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
src, donor, dst = args[0], args[1], args[2]
mask_png = args[3] if len(args) > 3 else None
assert '/art/source/' not in dst and dst not in (src, donor)

# Points inside each panel, in the jacket texture's pixels (from its top-left), found by eye on the
# 2048 sheet: the front panel, then the back.
SEEDS = [(1244, 1328), (1634, 1328)]
NEAR = 0.11     # how far (RGB, 0..1) a pixel may be from the panels' color and still count as one
SMOOTH = 9      # px: the box a pixel's neighbours are counted in, so lone camo pixels don't count
SHARE = 0.55    # of that box that must be panel-colored
TRIM = 8        # px: tendrils thinner than twice this are cut off the panels
GROW = 4        # px the paint reaches past the panels, so no camo shows between them and the harness
FEATHER = 2     # px of soft edge where the paint meets the Russian's jacket
# The carrier's color: `coyote` (the Ukrainian's own, the default) or an sRGB hex such as
# '#474b36' (dark olive, the M2 color).
CARRIER_COLOR = os.environ.get('CARRIER_COLOR', 'coyote')
SHADE = (0.7, 1.3)  # how far the panels' light and shade may darken or lighten that color


def tops_image():
    for o in bpy.data.objects:
        if o.type == 'MESH' and o.data.name.startswith('Tops'):
            for n in o.active_material.node_tree.nodes:
                if n.type == 'BSDF_PRINCIPLED' and n.inputs['Base Color'].links:
                    return n.inputs['Base Color'].links[0].from_node.image


def pixels(img):
    """The image as rows from the top, RGBA 0..1."""
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    return px.reshape(h, w, 4)[::-1].copy()


def box(a, r):
    """Mean of `a` over a (2r+1)² box, edges clamped."""
    p = np.pad(a, r, mode='edge').cumsum(0).cumsum(1)
    p = np.pad(p, ((1, 0), (1, 0)))
    n = 2 * r + 1
    return (p[n:, n:] - p[:-n, n:] - p[n:, :-n] + p[:-n, :-n]) / (n * n)


def grow(allowed, seeds):
    """Every allowed pixel connected to a seed."""
    out = np.zeros_like(allowed)
    for x, y in seeds:
        out[y, x] = True
    while True:
        wider = out.copy()
        wider[1:] |= out[:-1]
        wider[:-1] |= out[1:]
        wider[:, 1:] |= out[:, :-1]
        wider[:, :-1] |= out[:, 1:]
        wider &= allowed
        if (wider == out).all():
            return out
        out = wider


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=donor)
theirs = pixels(tops_image())
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
img = tops_image()
ours = pixels(img)
assert ours.shape == theirs.shape, (ours.shape, theirs.shape)

color = np.median(np.concatenate([theirs[y - 10:y + 11, x - 10:x + 11, :3].reshape(-1, 3) for x, y in SEEDS]), 0)
near = np.linalg.norm(theirs[..., :3] - color, axis=-1) < NEAR
panels = grow(box(near.astype(np.float32), SMOOTH // 2) > SHARE, SEEDS)
# Camo pixels of nearly the panels' color reach out from their edges in thin tendrils: shrink
# the panels past them, keep what is still joined to a seed, and grow them back.
panels = grow(box(panels.astype(np.float32), TRIM) > 0.999, SEEDS)
panels = box(panels.astype(np.float32), TRIM) > 0.001
print('CARRIER found', tuple(round(float(c), 3) for c in color), 'pixels', int(panels.sum()))
assert 50_000 < panels.sum() < 400_000, 'the panels were not found: check SEEDS'
# Light and shade from the panels' own pixels; camo pixels at their edges, and the paint grown
# past them, are plain color, so none of the camo's blocks show through.
luma = theirs[..., :3] @ np.array([0.3, 0.59, 0.11], dtype=np.float32)
core = panels & near
shade = np.where(core, luma / np.median(luma[core]), 1.0)
shade = np.clip(box(shade.astype(np.float32), 1), *SHADE)
if CARRIER_COLOR == 'coyote':
    paint = color.astype(np.float32)
else:
    paint = np.array([int(CARRIER_COLOR[i:i + 2], 16) / 255 for i in (1, 3, 5)], dtype=np.float32)
carrier = np.concatenate([shade[..., None] * paint, theirs[..., 3:]], axis=-1)
region = box(panels.astype(np.float32), GROW) > 0.001
soft = box(region.astype(np.float32), FEATHER)[..., None]
print('CARRIER painted', CARRIER_COLOR)

out = ours * (1 - soft) + carrier * soft
out[..., 3] = ours[..., 3]
img.pixels.foreach_set(out[::-1].ravel())
img.pack()
if mask_png:
    m = bpy.data.images.new('mask', img.size[0], img.size[1], alpha=False)
    rgba = np.repeat(soft, 4, axis=-1)
    rgba[..., 3] = 1
    m.pixels.foreach_set(rgba[::-1].ravel())
    m.filepath_raw = mask_png
    m.file_format = 'PNG'
    m.save()
os.makedirs(os.path.dirname(os.path.abspath(dst)), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_skins=True, export_animations=False)
print('WROTE', dst)
