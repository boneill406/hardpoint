"""Dress the Russian soldier in tan camo, from the Ukrainian's.

CAMO=pattern|recolor|none blender -b --python tan_camo.py -- <russian.glb> <ukrainian trimmed.glb> <out.glb> [debug dir]

Only the camo cloth of his jacket, trousers and helmet cover changes; his gear (straps, holster,
knife, knee pads, goggles, gloves, face cover) keeps its look, its olive turned `GEAR_COLOR` (dark
gray; 'keep' leaves it olive). His camo is told from his gear by its mixed hues (greens, teal,
brown) against the gear's one olive; the camo's big plain blots, ringed by camo, count as camo.

- `recolor` keeps the Russian's own pattern and gives it the Ukrainian's colors: each pixel's
  brightness, ranked among that piece's camo, becomes the Ukrainian camo color of the same rank.
- `pattern` puts the Ukrainian's own pattern on. The jacket is the same mesh with the same layout,
  so his jacket's pixels come over as they are, carrier and harness included. The trousers and
  helmet are other shapes (projecting his onto them smeared his helmet band and night-vision
  mount across the cover), so their camo is a swatch of his trousers' pattern, repeated mirrored
  and scaled to the same size on the body.
- `none` changes no camo (with GEAR_COLOR=keep, nothing): the player's green soldier goes through
  the same Blender round trip as the insurgents' tan one, so both come out the same mesh and only
  their textures differ.

Writes a new file; the downloads are never touched.
"""
import bpy, os, sys
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
src, donor, dst = args[0], args[1], args[2]
debug = args[3] if len(args) > 3 else None
assert '/art/source/' not in dst and dst not in (src, donor)
MODE = os.environ.get('CAMO', 'pattern')
assert MODE in ('recolor', 'pattern', 'none'), MODE

PARTS = ('Tops', 'Bottoms', 'Hats')  # the pieces with camo cloth: jacket, trousers, helmet cover
GEAR_ONLY = ('Gloves', 'Masks')  # pieces with no camo, only gear to color
# The olive gear's new color (sRGB hex; 'keep' leaves it olive): leg straps, knee pads, holster,
# gloves, face cover, the goggles' strap.
GEAR_COLOR = os.environ.get('GEAR_COLOR', '#2a2b2c')
OLIVE_HUE = (55, 140)  # degrees: olive gear's hues (the coyote carrier, at 34, isn't one)
OLIVE_CHROMA = 0.02    # and at least this much color (black and gray pieces aren't gear to color)
OLIVE_LUMA = 0.33      # the olive's usual brightness, which comes out as GEAR_COLOR itself
SAME = ('Tops',)  # pieces both soldiers share, mesh and texture layout: copied as they are
SWATCH_FROM = 'Bottoms'  # the Ukrainian's piece the pattern swatch comes from
SWATCH = 448      # px: the swatch's side, in his texture
BUSY_R = 6        # px: the box a pixel's busyness is measured in
BUSY = 0.045      # spread of color (RGB, 0..1) in that box above which a pixel is camo (his)
HUE_MIX = 0.03    # mix of hues in that box above which a pixel is camo (the Russian's)
MIN_CHROMA = 0.04  # and the box's mean chroma above this (grays and blacks have no hue)
EDGE_R = 8        # px: how far from plain cloth a camo pixel may still be the cloth's own edge
EDGE_NEAR = 0.05  # how close to that cloth's color such a pixel must be to count as cloth
BLOT = 6000       # px: a plain patch smaller than this, ringed by camo, is one of its blots
BLOT_RING = 0.85  # of a blot's edge that must touch camo (relaxed: camo, gear or the edge)
BLOT_EDGE_CAMO = 0.3  # relaxed, at least this much of it camo (a gear piece stands on its own)
BLOT_HUE = 25     # degrees: a blot's hue is at least this far from the gear's (olive)
BLOT_FAR = 0.1    # or its color (RGB, 0..1) this far from the gear's
BLOT_SAT = 0.06   # saturation below which a pixel has no hue to speak of
MARGIN = 8        # px results are spread past each piece's texture, for filtering and mipmaps


def box(a, r):
    """Mean of `a` over a (2r+1)² box of its first two axes, edges clamped."""
    rest = [(0, 0)] * (a.ndim - 2)
    p = np.pad(a, [(r, r), (r, r)] + rest, mode='edge').cumsum(0).cumsum(1)
    p = np.pad(p, [(1, 0), (1, 0)] + rest)
    n = 2 * r + 1
    return (p[n:, n:] - p[:-n, n:] - p[n:, :-n] + p[:-n, :-n]) / (n * n)


def masked_mean(a, mask, r):
    """Mean of `a` over the masked pixels of each box (0 where the box has none)."""
    w = box(mask.astype(np.float32), r)
    return box(a * mask, r) / np.maximum(w, 1e-6), w


def base_image(o):
    for n in o.active_material.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED' and n.inputs['Base Color'].links:
            return n.inputs['Base Color'].links[0].from_node.image


def pixels(img):
    """The image as rows from the bottom (Blender's order, so v grows with the row), RGBA 0..1."""
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    return px.reshape(h, w, 4)


def triangles(o):
    """The piece as triangles: world corners (n, 3, 3) and UV corners (n, 3, 2)."""
    dg = bpy.context.evaluated_depsgraph_get()
    ev = o.evaluated_get(dg)
    m = ev.to_mesh()
    m.calc_loop_triangles()
    mw = o.matrix_world
    co = np.array([tuple(mw @ v.co) for v in m.vertices], dtype=np.float64)
    uv_data = m.uv_layers.active.data
    tris = m.loop_triangles
    vi = np.array([t.vertices[:] for t in tris])
    uv = np.array([[tuple(uv_data[li].uv) for li in t.loops] for t in tris], dtype=np.float64)
    ev.to_mesh_clear()
    return co[vi], uv


def parts(names=PARTS):
    return {o.data.name.split('_')[0]: o for o in bpy.data.objects
            if o.type == 'MESH' and o.data.name.split('_')[0] in names}


def olive(rgb):
    """Olive gear pixels: green-yellow hue with some color in it."""
    hue, _ = hue_sat(rgb)
    chroma = rgb.max(-1) - rgb.min(-1)
    return (hue >= OLIVE_HUE[0]) & (hue <= OLIVE_HUE[1]) & (chroma > OLIVE_CHROMA)


def gray_gear(rgb, gear):
    """The gear pixels in GEAR_COLOR, each keeping its own light and shade."""
    paint = np.array([int(GEAR_COLOR[i:i + 2], 16) / 255 for i in (1, 3, 5)], dtype=np.float32)
    shade = np.clip(luma(rgb[gear]) / OLIVE_LUMA, 0.4, 1.8)
    rgb[gear] = np.clip(shade[:, None] * paint, 0, 1)


def rasterize(uv, size):
    """Which triangle covers each texel, and where in it: (tri index or -1, barycentric (h, w, 3))."""
    w, h = size
    tri = np.full((h, w), -1, dtype=np.int32)
    bary = np.zeros((h, w, 3), dtype=np.float64)
    pts = uv * (w, h)
    for i, (a, b, c) in enumerate(pts):
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int)
        x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, w - 1), min(y1, h - 1)
        if x1 < x0 or y1 < y0:
            continue
        area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(area) < 1e-9:
            continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        l1 = ((xs - a[0]) * (c[1] - a[1]) - (ys - a[1]) * (c[0] - a[0])) / area
        l2 = ((b[0] - a[0]) * (ys - a[1]) - (b[1] - a[1]) * (xs - a[0])) / area
        l0 = 1 - l1 - l2
        inside = (l0 >= -1e-6) & (l1 >= -1e-6) & (l2 >= -1e-6)
        if not inside.any():
            continue
        yy, xx = (ys[inside] - 0.5).astype(int), (xs[inside] - 0.5).astype(int)
        tri[yy, xx] = i
        bary[yy, xx] = np.stack([l0[inside], l1[inside], l2[inside]], -1)
    return tri, bary


def spread_of(rgb, covered):
    """How much color varies in the box around each pixel (RGB spread, 0..1)."""
    var = 0
    for c in range(3):
        mean, _ = masked_mean(rgb[..., c], covered, BUSY_R)
        sq, _ = masked_mean(rgb[..., c] ** 2, covered, BUSY_R)
        var = var + np.maximum(sq - mean ** 2, 0)
    return np.sqrt(var)


def hue_mix(rgb, covered):
    """How mixed the hues are in the box around each pixel: 0 all one hue, toward 1 every hue
    (one minus the length of the mean hue direction, each pixel weighted by its chroma, so grays
    and blacks, whose hue is noise, count for nothing); and the box's mean chroma."""
    hue, _ = hue_sat(rgb)
    chroma = np.minimum(rgb.max(-1) - rgb.min(-1), 0.25)
    t = np.deg2rad(hue)
    direction = np.stack([chroma * np.cos(t), chroma * np.sin(t)], -1)
    mean, _ = masked_mean(direction, covered[..., None].astype(np.float32), BUSY_R)
    weight, _ = masked_mean(chroma, covered, BUSY_R)
    return 1 - np.linalg.norm(mean, axis=-1) / np.maximum(weight, 1e-6), weight


def camo_mask(rgb, covered, by):
    """Camo pixels of a piece, told from plain gear around them `by` 'hue' (the Russian: his camo
    mixes greens, teal and brown, his gear is all one olive, even its stitched webbing) or by
    'spread' of brightness (the Ukrainian: his camo's tans are near one hue, his gear is plain).
    A pixel that matches plain cloth just beside it is that cloth's edge, not camo."""
    if by == 'hue':
        mix, chroma = hue_mix(rgb, covered)
        busy = (mix > HUE_MIX) & (chroma > MIN_CHROMA) & covered
    else:
        busy = (spread_of(rgb, covered) > BUSY) & covered
    plain = covered & ~busy
    cloth, near = masked_mean(rgb, plain[..., None].astype(np.float32), EDGE_R)
    edge = busy & (near[..., 0] > 0.02) & (np.linalg.norm(rgb - cloth, axis=-1) < EDGE_NEAR)
    camo = fill_blots(busy & ~edge, covered, plain, relaxed=False)
    # A blot that touches a strap joins it in one big patch; but the gear is one hue (olive) and
    # the blots another (teal) or much lighter, so blots are also looked for among those alone.
    hue, sat = hue_sat(rgb)
    plain = covered & ~camo
    toned = plain & (sat > BLOT_SAT)
    gear_hue = np.median(hue[toned]) if toned.any() else 0
    gear_color = np.median(rgb[toned], 0) if toned.any() else 0
    off = ((np.abs((hue - gear_hue + 180) % 360 - 180) > BLOT_HUE)
           | (np.linalg.norm(rgb - gear_color, axis=-1) > BLOT_FAR))
    return fill_blots(camo, covered, toned & off, relaxed=True)


def hue_sat(rgb):
    """Hue in degrees and saturation (0..1) of each pixel."""
    hi, lo = rgb.max(-1), rgb.min(-1)
    span = np.maximum(hi - lo, 1e-6)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    hue = np.where(hi == r, (g - b) / span % 6, np.where(hi == g, (b - r) / span + 2, (r - g) / span + 4)) * 60
    return hue, (hi - lo) / np.maximum(hi, 1e-6)


def components(mask):
    """Each masked pixel's component: the smallest flat index in its 4-connected patch."""
    h, w = mask.shape
    big = h * w
    lab = np.where(mask, np.arange(big).reshape(h, w), big)
    while True:
        low = lab.copy()
        low[1:] = np.minimum(low[1:], np.where(mask[:-1], lab[:-1], big))
        low[:-1] = np.minimum(low[:-1], np.where(mask[1:], lab[1:], big))
        low[:, 1:] = np.minimum(low[:, 1:], np.where(mask[:, :-1], lab[:, :-1], big))
        low[:, :-1] = np.minimum(low[:, :-1], np.where(mask[:, 1:], lab[:, 1:], big))
        low = np.where(mask, low, big)
        flat = np.append(low.ravel(), big)
        for _ in range(8):  # jump to the label's own label: merges spread fast
            flat[:-1] = flat[flat[:-1]]
        low = flat[:-1].reshape(h, w)
        if (low == lab).all():
            return lab
        lab = low


def fill_blots(camo, covered, flat, relaxed):
    """Flat patches inside the camo are its big blots, not gear: small, and ringed by camo; or,
    `relaxed`, by camo, gear and the piece's edge with some camo (a gear piece stands on its own)."""
    lab = components(flat)
    big = lab.size
    size = np.bincount(lab[flat], minlength=big)
    ring_camo = np.zeros(big, dtype=np.int64)
    ring_all = np.zeros(big, dtype=np.int64)
    ring_else = np.zeros(big, dtype=np.int64)
    for axis, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
        nb_lab = np.roll(lab, step, axis)
        border = flat & (nb_lab != lab)
        ring_all += np.bincount(lab[border], minlength=big)
        ring_camo += np.bincount(lab[border & np.roll(camo, step, axis)], minlength=big)
        beside = ~np.roll(covered, step, axis) | np.roll(covered & ~camo & ~flat, step, axis)
        ring_else += np.bincount(lab[border & beside], minlength=big)
    ring = np.maximum(ring_all, 1)
    if relaxed:
        ringed = (ring_camo >= BLOT_EDGE_CAMO * ring) & (ring_camo + ring_else >= BLOT_RING * ring)
    else:
        ringed = ring_camo >= BLOT_RING * ring
    blot = (size > 0) & (size < BLOT) & ringed
    return camo | (flat & blot[np.minimum(lab, big - 1)])


def luma(rgb):
    return rgb @ np.array([0.3, 0.59, 0.11], dtype=np.float32)


def palette(rgb, mask, bins=256):
    """The camo's colors by brightness rank: bins × RGB, darkest first."""
    cols = rgb[mask]
    order = np.argsort(luma(cols))
    return np.stack([chunk.mean(0) for chunk in np.array_split(cols[order], bins)])


def recolor(rgb, mask, theirs):
    """Each camo pixel → the donor's color at its brightness rank among this piece's camo."""
    lum = luma(rgb[mask])
    rank = np.argsort(np.argsort(lum)) / max(len(lum) - 1, 1)
    out = rgb.copy()
    out[mask] = theirs[np.minimum((rank * len(theirs)).astype(int), len(theirs) - 1)]
    return out


def spread(img, covered, free, steps):
    """Carry the covered pixels' colors `steps` px out into free (uncovered) pixels."""
    have = covered.copy()
    for _ in range(steps):
        total, n = np.zeros_like(img), np.zeros(have.shape, dtype=np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            total += np.roll(img * have[..., None], (dy, dx), (0, 1))
            n += np.roll(have, (dy, dx), (0, 1))
        grow = free & ~have & (n > 0)
        img[grow] = total[grow] / n[grow][:, None]
        have |= grow


def save_debug(name, a):
    if not debug:
        return
    os.makedirs(debug, exist_ok=True)
    m = bpy.data.images.new(name, a.shape[1], a.shape[0], alpha=False)
    rgba = np.ones(a.shape[:2] + (4,), dtype=np.float32)
    rgba[..., :3] = a[..., :3] if a.ndim == 3 else a[..., None]
    m.pixels.foreach_set(rgba.ravel())
    m.filepath_raw = os.path.join(debug, name + '.png')
    m.file_format = 'PNG'
    m.save()


def density(corners, uv, size):
    """Texels per model unit on a piece: the square root of its UV area over its surface area."""
    flat = uv * size
    e1, e2 = flat[:, 1] - flat[:, 0], flat[:, 2] - flat[:, 0]
    uv_area = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum() / 2
    world = np.linalg.norm(np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0]), axis=1).sum() / 2
    return np.sqrt(uv_area / world)


def best_swatch(rgb, camo, side):
    """The side² window of the image with the most camo in it, as an array."""
    p = np.pad(camo.astype(np.float64).cumsum(0).cumsum(1), ((1, 0), (1, 0)))
    full = p[side:, side:] - p[:-side, side:] - p[side:, :-side] + p[:-side, :-side]
    y, x = np.unravel_index(np.argmax(full), full.shape)
    print('SWATCH at', (int(x), int(y)), 'camo share', round(float(full[y, x]) / side ** 2, 3))
    return rgb[y:y + side, x:x + side].copy()


def tiled(swatch, shape, scale):
    """The swatch repeated mirrored (so its edges meet themselves) over an image, `scale` swatch
    px per image px."""
    side = swatch.shape[0]
    ys, xs = np.meshgrid(np.arange(shape[0]), np.arange(shape[1]), indexing='ij')
    def fold(i):
        i = np.floor(i * scale).astype(int) % (2 * side)
        return np.where(i < side, i, 2 * side - 1 - i)
    return swatch[fold(ys), fold(xs)]


# The Ukrainian: each piece's texture, camo colors and texel size, and the pattern swatch.
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=donor)
donors = {}
for name, o in parts().items():
    img = pixels(base_image(o))[..., :3].copy()
    size = (img.shape[1], img.shape[0])
    corners, uv = triangles(o)
    tri, _ = rasterize(uv, size)
    mask = camo_mask(img, tri >= 0, 'spread')
    donors[name] = dict(img=img, palette=palette(img, mask), density=density(corners, uv, size), camo=mask, covered=tri >= 0)
    save_debug(f'ua_{name}_camo', mask.astype(np.float32))
    print('DONOR', name, 'camo px', int(mask.sum()), 'texels/unit', round(float(donors[name]['density'])))
source = donors[SWATCH_FROM]
# His sheet is camo around the pieces too, so the swatch is looked for over all the area they
# span (only that: the sheet's other pieces have a fine weave that reads as busy).
rows, cols = np.nonzero(source['covered'])
area = np.zeros(source['camo'].shape, dtype=bool)
area[rows.min():rows.max() + 1, cols.min():cols.max() + 1] = True
whole = camo_mask(source['img'], area, 'spread')
swatch = best_swatch(source['img'], whole, SWATCH)
save_debug('ua_swatch', swatch)

# The Russian: each piece's camo pixels, recolored or patterned, written back into its texture.
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
mine = parts(PARTS + GEAR_ONLY)
images = {}
for name, o in mine.items():
    images.setdefault(base_image(o).name, (base_image(o), []))[1].append(name)
for image_name, (image, names) in images.items():
    px = pixels(image)
    rgb = px[..., :3].copy()
    size = (px.shape[1], px.shape[0])
    every = np.zeros(rgb.shape[:2], dtype=bool)
    pieces = {}
    for n in names:
        corners, uv = triangles(mine[n])
        tri, _ = rasterize(uv, size)
        pieces[n] = (tri >= 0, density(corners, uv, size))
        every |= tri >= 0
    out = rgb.copy()
    for n in names:
        covered, texels = pieces[n]
        if n in GEAR_ONLY:
            if GEAR_COLOR != 'keep':
                gear = covered & olive(rgb)
                gray_gear(out, gear)
                print('GEAR', n, 'px', int(gear.sum()))
            continue
        camo = camo_mask(rgb, covered, 'hue')
        if MODE == 'none':
            pass
        elif MODE == 'recolor':
            new = recolor(rgb, camo, donors[n]['palette'])
            out[covered] = new[covered]
        elif n in SAME:
            out[covered] = donors[n]['img'][covered]
        else:
            scale = source['density'] / texels
            out[camo] = tiled(swatch, rgb.shape[:2], scale)[camo]
            print('PATTERN', n, 'texels/unit', round(float(texels)), 'swatch px per px', round(float(scale), 3))
        if GEAR_COLOR != 'keep':
            # A copied piece is the Ukrainian's, so his camo is told his way.
            mine_camo = camo_mask(out, covered, 'spread') if (MODE == 'pattern' and n in SAME) else camo
            gear = covered & ~mine_camo & olive(out)
            gray_gear(out, gear)
            print('GEAR', n, 'px', int(gear.sum()))
        save_debug(f'ru_{n}_camo', camo.astype(np.float32))
        print('PIECE', n, 'px', int(covered.sum()), 'camo', int(camo.sum()))
    spread(out, every, ~every, MARGIN)
    px[..., :3] = out
    image.pixels.foreach_set(px.ravel())
    image.pack()
    save_debug(f'ru_{image_name}_{MODE}', px)
    print('IMAGE', image_name, names)

os.makedirs(os.path.dirname(os.path.abspath(dst)), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_skins=True, export_animations=False)
print('WROTE', dst, MODE)
