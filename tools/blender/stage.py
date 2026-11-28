"""What the Boss's bake (build_boss.py) and the set's bake (build_set.py) must agree on: where the light comes from, how a
baked light becomes the bytes the Explorer shows, and the GPU.

Coordinates are the set's, in metres: x across the desk (the Boss's left is +x), y from the player toward the Boss, z up
from the desk's top. In the scene a point (x, y, z) lands at DESK + (x, z, y) with the models turned 180 degrees about
the vertical, as src/office.ts places them. The Boss's own model is a man (1.8 m) scaled 20 times; his point (bx, by, bz)
is the set's (20 bx, BOSS_Y + 20 by, 20 (bz - WAIST)).

Why bake at all: in the Explorer as it runs here (desktop, Low quality preset) no LightSource lights anything and the Sun
component changes nothing; only emissive pictures and the sky's ambient colours show (tested 27 Nov 2026 with point and
spot lights at 16,000 cd, a Sun override and a Skybox override). So every lit surface carries its light in its picture,
shown as emissive on a black base."""
import os
import numpy as np

SIZE = 20.0          # the Boss is a man this many times over
WAIST = 0.97         # where the desk's top cuts him, in his own metres
BOSS_Y = 13.0        # how far behind the desk's middle he stands

# the desk lamp (a banker's lamp, see build_set.py): its bulb and where the shade throws the light
LAMP_BASE = (-13.0, 1.0)             # where it stands on the desk, at the player's left, half way to the Boss
LAMP_YAW = 62.0                      # its shade turned (clockwise seen from above) toward the middle of the desk
LAMP_BULB = (-10.80, 2.17, 7.34)    # the bulb under the shade (build_set.py prints where it really is)
LAMP_AIM = (-2.0, 6.5, 0.0)          # the middle of its pool
LAMP_COLOR = (1.0, 0.66, 0.36)       # a warm tungsten
# his eyes (rest pose), in his own metres; the fire's light comes from there
EYE_P = (0.0376, -0.0815, 1.7208)
EYE_N = (-0.0376, -0.0815, 1.7208)
FIRE_COLOR = (1.0, 0.42, 0.10)
# the cold light from behind him that keeps his outline off the black
RIM_COLOR = (0.42, 0.56, 1.0)


def boss_to_set(p):
    return (p[0] * SIZE, BOSS_Y + p[1] * SIZE, (p[2] - WAIST) * SIZE)


def set_to_boss(p):
    return (p[0] / SIZE, (p[1] - BOSS_Y) / SIZE, p[2] / SIZE + WAIST)


# The Explorer shows an emissive picture brighter than its bytes say, and squeezes the top (measured 27 Nov 2026 with a
# 16-step ramp: byte 17 shows as 23, byte 85 as 158, byte 255 as 247 at the most, and stronger emission does not go
# past 249). These are the bytes that make it show a wanted value.
EXP_B = np.array([0, 17, 34, 51, 68, 85, 102, 119, 136, 153, 170, 187, 204, 221, 238, 255], dtype=np.float32)
EXP_D = np.array([0, 23, 59, 99, 131, 158, 184, 203, 216, 225, 232, 237, 240, 243, 245, 247], dtype=np.float32)


def for_explorer(display):
    """display values 0..1 (what should be seen) -> values 0..1 to write as the picture's bytes"""
    return np.interp(np.clip(display * 255.0, 0, 247), EXP_D, EXP_B) / 255.0


def film(radiance, exposure=1.0):
    """Light to a picture: linear radiance -> display value 0..1, a filmic toe and shoulder, then the display's gamma."""
    x = np.maximum(radiance * exposure, 0)
    # Hable's curve: deep blacks stay black, highlights roll off instead of clipping
    A, B, C, D, E, F = 0.22, 0.30, 0.10, 0.20, 0.01, 0.30
    h = lambda v: ((v * (A * v + C * B) + D * E) / (v * (A * v + B) + D * F)) - E / F
    W = 6.0
    y = h(x * 2.0) / h(W)
    return np.clip(y, 0, 1) ** (1 / 2.2)


def use_gpu(scene):
    import bpy
    scene.render.engine = 'CYCLES'
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'OPTIX'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type == 'OPTIX'
        scene.cycles.device = 'GPU' if any(d.use for d in prefs.devices) else 'CPU'
    except Exception as e:
        print('Cycles on the CPU:', e)
    print('Cycles device', scene.cycles.device)


def image_from(name, px, fmt='JPEG'):
    """A Blender image holding exactly these bytes (px: h x w x 3|4 floats 0..1, top row first), packed for export."""
    import bpy
    h, w = px.shape[:2]
    if px.shape[2] == 3:
        px = np.concatenate([px, np.ones((h, w, 1), dtype=px.dtype)], axis=2)
    img = bpy.data.images.new(name, w, h, alpha=fmt != 'JPEG')
    img.pixels = np.ascontiguousarray(px[::-1]).astype(np.float32).ravel()
    img.file_format = fmt
    img.pack()
    return img


def write_image(path, px, fmt='PNG', quality=92):
    import bpy
    h, w = px.shape[:2]
    if px.shape[2] == 3:
        px = np.concatenate([px, np.ones((h, w, 1), dtype=px.dtype)], axis=2)
    img = bpy.data.images.new(os.path.basename(path), w, h, alpha=fmt == 'PNG')
    img.pixels = np.ascontiguousarray(px[::-1]).astype(np.float32).ravel()
    img.filepath_raw = path
    img.file_format = fmt
    bpy.context.scene.render.image_settings.quality = quality
    img.save()
    bpy.data.images.remove(img)


def _up(a, f):
    """bilinear upscale by an integer factor"""
    if f == 1:
        return a
    h, w = a.shape[:2]
    ys = np.clip((np.arange(h * f) + 0.5) / f - 0.5, 0, h - 1)
    xs = np.clip((np.arange(w * f) + 0.5) / f - 0.5, 0, w - 1)
    y0, x0 = ys.astype(int), xs.astype(int)
    y1, x1 = np.minimum(y0 + 1, h - 1), np.minimum(x0 + 1, w - 1)
    fy, fx = (ys - y0)[:, None, None], (xs - x0)[None, :, None]
    return (a[y0][:, x0] * (1 - fx) + a[y0][:, x1] * fx) * (1 - fy) + (a[y1][:, x0] * (1 - fx) + a[y1][:, x1] * fx) * fy


def _blur(a, sigma):
    """separable gaussian blur (edges clamped)"""
    if sigma <= 0:
        return a
    r = int(sigma * 3)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    out = a
    for axis in (0, 1):
        pad = [(0, 0)] * a.ndim
        pad[axis] = (r, r)
        p = np.pad(out, pad, mode='edge')
        acc = np.zeros_like(out)
        for i, w in enumerate(k):
            sl = [slice(None)] * a.ndim
            sl[axis] = slice(i, i + out.shape[axis])
            acc += p[tuple(sl)] * w
        out = acc
    return out


def _calm(a, sigma, spark=3.0):
    """Cycles' grain out of a slowly changing light: sparks clipped to a few times their neighbourhood, then softened."""
    m = _blur(a, sigma * 2)
    a = np.minimum(a, m * spark + 1e-4)
    return _blur(a, sigma)


def bake_light(o, res, uv='bake', samples=192, light_div=2, margin=8, cache=None, soft=1.0, gloss_weight=1.0):
    """Bake what o looks like under the scene's lights into a res x res array (linear, top row first).

    Cycles here runs on the CPU (the GPUs it lists are not used), so the light is baked at a fraction of the size and
    the sharp part, the surface's own colour, at full size: colour x light + gloss + glow. The light changes slowly
    across a surface, so little is lost; its grain is calmed before it is scaled up. cache: an .npz path keeping the
    passes (REUSE=1 in the environment reads them back instead of baking)."""
    import bpy
    import os as _os
    scene = bpy.context.scene

    def one(kind, filt, size, spp):
        img = bpy.data.images.new(f'{o.name}-{kind}', size, size, alpha=False, float_buffer=True)
        for m in o.data.materials:
            if m is None:
                continue
            nt = m.node_tree
            n = nt.nodes.get('BAKE') or nt.nodes.new('ShaderNodeTexImage')
            n.name = 'BAKE'
            n.image = img
            nt.nodes.active = n
        scene.cycles.samples = spp
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type=kind, pass_filter=filt, uv_layer=uv, use_clear=True, margin=max(2, margin // (res // size)))
        a = np.array(img.pixels[:], dtype=np.float32).reshape(size, size, 4)[::-1, :, :3]
        bpy.data.images.remove(img)
        return a

    if cache and _os.environ.get('REUSE') and _os.path.exists(cache):
        z = np.load(cache)
        colour, light, gloss, glow = (z[k].astype(np.float32) for k in ('colour', 'light', 'gloss', 'glow'))
    else:
        lo = res // light_div
        colour = one('DIFFUSE', {'COLOR'}, res, 4)
        light = one('DIFFUSE', {'DIRECT', 'INDIRECT'}, lo, samples)
        gloss = one('GLOSSY', {'DIRECT', 'INDIRECT', 'COLOR'}, lo, samples)
        glow = one('EMIT', set(), res, 1)
        if cache:
            _os.makedirs(_os.path.dirname(cache), exist_ok=True)
            np.savez(cache, colour=colour.astype(np.float16), light=light.astype(np.float16),
                     gloss=gloss.astype(np.float16), glow=glow.astype(np.float16))
    light = _up(_calm(light, 0.8 * soft), light_div)
    gloss = _up(_calm(gloss, 0.6 * soft, spark=2.5), light_div)
    return colour * light + gloss * gloss_weight + glow


def jpeg(path):
    """Blender writes the baked pictures as PNG; tools/jpeg-models.mjs turns the opaque ones into JPEG in place."""
    import subprocess
    root = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
    try:
        subprocess.run(['node', os.path.join(root, 'tools', 'jpeg-models.mjs'), path], cwd=root, check=True)
    except Exception as e:
        print('JPEG pass skipped:', e)
