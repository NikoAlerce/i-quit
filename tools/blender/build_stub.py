"""The burning stub of the Boss's cigar: what he flicks at the desk in the fight and what you throw back into his face
(src/hazards.ts). At his scale (the desk's cigar is 2.9 m long, 0.22 m round), a stub of 1.25 m: the leaf wrapper wound
in a spiral with its veins, the end he chewed crushed and frayed; the lit end a ring of live coal eating into the leaf
and a short, cracked crust of grey ash with the fire showing through it, the tip itself glowing. Pictures painted here by code (numpy), nothing downloaded.

  blender --background --python tools/blender/build_stub.py
    writes assets/models/fx-stub.glb      nodes 'stub' (the leaf) and 'coal' (the lit end, its own node so the scene
                                           can cool it and turn it cold blue with GltfNodeModifiers)
           assets/textures/fx-coal.png    the lit end's picture (the scene re-dresses the 'coal' node with it)
           assets/textures/fx-coalcold.png  the same burning a cold white-blue (the one you throw back)

Its long axis is the model's X through the origin (the lit end toward +X), so the scene rolls it about X like the
rollers. The Explorer here draws no scene light: leaf and ash wear their own picture as a faint emissive (lit as the
desk lamp would light them), the coal glows."""
import math
import os

import bpy
import bmesh
import numpy as np
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
MODELS = os.path.join(ROOT, 'assets', 'models')
TEX = os.path.join(ROOT, 'assets', 'textures')
rng = np.random.default_rng(1913)

L = 1.25      # length
R = 0.22      # radius
TIP = 0.19    # the lit end: a ring of live coal eating into the leaf, a short crust of ash glowing through its cracks
SEG = 40      # round
RINGS = 48    # along

bpy.ops.wm.read_factory_settings(use_empty=True)


def lattice(gx, gy):
    g = rng.random((gy, gx)).astype(np.float32)

    def f(u, v):
        x0 = np.floor(u).astype(int)
        y0 = np.floor(v).astype(int)
        fx = u - x0
        fy = v - y0
        fx = fx * fx * (3 - 2 * fx)
        fy = fy * fy * (3 - 2 * fy)
        a = g[y0 % gy, x0 % gx]
        b = g[y0 % gy, (x0 + 1) % gx]
        c = g[(y0 + 1) % gy, x0 % gx]
        d = g[(y0 + 1) % gy, (x0 + 1) % gx]
        return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy
    return f


def fbm(u, v, cx, cy, oct=5):
    s, amp, tot = 0.0, 1.0, 0.0
    for o in range(oct):
        k = 2 ** o
        s = s + amp * lattice(cx * k, cy * k)(u * cx * k, v * cy * k)
        tot += amp
        amp *= 0.55
    return s / tot


def image(name, rgba):
    h, w = rgba.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=True)
    img.pixels = np.flipud(np.clip(rgba, 0, 1)).astype(np.float32).ravel()
    img.pack()
    return img


def mat(name, img, glow, rough=0.8, alpha=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = img
    nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    nt.links.new(t.outputs['Color'], b.inputs['Emission Color'])
    b.inputs['Emission Strength'].default_value = glow
    b.inputs['Roughness'].default_value = rough
    return m


# ── pictures (u around, v along the stub: v = 0 the chewed end, v = 1 the tip of the ash) ──
H, W = 512, 256
y, x = np.mgrid[0:H, 0:W].astype(np.float32)
u = (x + 0.5) / W
v = 1 - (y + 0.5) / H
# the leaf: a wrapper wound in a spiral, its seam a darker line, veins running across it, mottled brown
spiral = (u + v * 2.2) % 1.0
seam = np.exp(-((spiral - 0.5) / 0.012) ** 2)
veins = np.clip(np.abs(np.sin((u * 9 - v * 3 + fbm(u, v, 4, 8, 3) * 1.5) * np.pi)) ** 30, 0, 1)
mott = fbm(u, v, 6, 12, 5)
tone = 0.55 + 0.5 * mott - 0.25 * seam - 0.12 * veins
leaf = np.dstack([0.21 * tone, 0.095 * tone, 0.04 * tone])
# where the coal has eaten into it the leaf chars dark, with a glowing frayed edge (the scene's coal node does the glow)
burnt = np.clip((v - (1 - TIP) + 0.05 * (fbm(u, v, 10, 2, 3) - 0.5)) / 0.04, 0, 1)
leaf = leaf * (1 - 0.8 * burnt[..., None])
# the chewed end: darker, wet, frayed
chew = np.clip(1 - v / 0.08, 0, 1)
leaf = leaf * (1 - 0.45 * chew[..., None])
body_img = image('stub', np.dstack([leaf, np.ones((H, W))]))
# the lit end (its own picture, also saved for the scene): along it (rows, 0 where it meets the leaf) a seething ring
# of coal, then a crust of grey ash split by glowing cracks, then the tip, glowing through flakes of ash
cv, cu = np.mgrid[0:256, 0:512].astype(np.float32)
along = 1 - (cv + 0.5) / 256        # image rows run down; the tube's v runs up
cu = (cu + 0.5) / 512
glow = fbm(cu, along, 12, 3, 5)
crackle = np.clip(1 - np.abs(fbm(cu + 0.3, along, 20, 5, 4) - 0.5) * 9, 0, 1)
hot = np.clip(0.4 + 0.9 * (glow - 0.5) + 0.7 * crackle, 0, 1)
stops = np.array([[0.08, 0.02, 0.0], [0.6, 0.06, 0.0], [1.0, 0.32, 0.03], [1.0, 0.62, 0.18], [1.0, 0.9, 0.6]], np.float32)


def ramp(x, st):
    xx = np.clip(x, 0, 1) * (len(st) - 1)
    i = np.clip(np.floor(xx).astype(int), 0, len(st) - 2)
    f = (xx - i)[..., None]
    return st[i] * (1 - f) + st[i + 1] * f


fire = ramp(hot, stops)
flake = fbm(cu, along, 16, 6, 5)
ashv = 0.2 + 0.16 * (0.5 + 0.5 * np.sin(along * 90 + flake * 9)) + 0.08 * fbm(cu, along, 30, 10, 3)
ash = np.dstack([ashv, ashv * 0.97, ashv * 0.94])
# how much ash covers it: none on the ring, most of the crust (the cracks glow through), patches on the tip
cover = np.clip((along - 0.3) / 0.08, 0, 1) * np.clip(0.8 + 1.4 * (flake - 0.5) - 1.3 * crackle, 0, 1)
cover = np.where(along > 0.9, cover * 0.6, cover)
coal_rgb = fire * (1 - cover[..., None]) + ash * cover[..., None]
coal_img = image('coal', np.dstack([coal_rgb, np.ones((256, 512))]))
coal_img.filepath_raw = os.path.join(TEX, 'fx-coal.png')
coal_img.file_format = 'PNG'
coal_img.save()
# the cold one: the same, burning white-blue
lum = coal_rgb.max(axis=2)
cold_stops = np.array([[0.02, 0.03, 0.06], [0.06, 0.16, 0.45], [0.25, 0.5, 0.95], [0.55, 0.78, 1.0], [0.85, 0.94, 1.0]], np.float32)
cold_rgb = np.where(cover[..., None] > 0.5, ash * np.array([0.85, 0.95, 1.15]), ramp(lum, cold_stops))
cold_img = image('coalcold', np.dstack([np.clip(cold_rgb, 0, 1), np.ones((256, 512))]))
cold_img.filepath_raw = os.path.join(TEX, 'fx-coalcold.png')
cold_img.file_format = 'PNG'
cold_img.save()

# ── the mesh: a tube round X, its surface lumpy; the chewed end crushed flat and frayed; the ash cap bulging ──
def radius(t, a):
    """t along 0..1 (0 the chewed end), a the angle"""
    r = R * (1 + 0.025 * math.sin(a * 3 + t * 20) + 0.015 * math.sin(a * 7 - t * 9))
    if t < 0.1:   # crushed: flattened one way, frayed at the very end
        k = (0.1 - t) / 0.1
        r *= 1 - 0.25 * k * (0.5 + 0.5 * math.cos(2 * a)) + 0.05 * k * math.sin(a * 11)
    if t > 1 - TIP / L * 0.6:   # the crust of ash: a hair wider, rounded off at its tip, flaky
        k = (t - (1 - TIP / L * 0.6)) / (TIP / L * 0.6)
        r *= (1.03 + 0.03 * math.sin(a * 9 + k * 13)) * math.sqrt(max(0.0, 1 - max(0.0, (k - 0.7) / 0.3) ** 2 * 0.85))
    return r


def tube(name, t0, t1, rings, capfront, capback, uv_v):
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new('UVMap')
    grid = []
    for j in range(rings + 1):
        t = t0 + (t1 - t0) * j / rings
        row = []
        for k in range(SEG):
            a = 2 * math.pi * k / SEG
            r = radius(t, a)
            row.append(bm.verts.new(((t - 0.5) * L, r * math.cos(a), r * math.sin(a))))
        grid.append(row)
    for j in range(rings):
        for k in range(SEG):
            q = [grid[j][k], grid[j][(k + 1) % SEG], grid[j + 1][(k + 1) % SEG], grid[j + 1][k]]
            f = bm.faces.new(q)
            for l, (jj, kk) in zip(f.loops, ((j, k), (j, k + 1), (j + 1, k + 1), (j + 1, k))):
                l[uvl].uv = (kk / SEG, uv_v(t0 + (t1 - t0) * jj / rings))
    for cap, row, sign in ((capback, grid[0], -1), (capfront, grid[-1], 1)):
        if not cap:
            continue
        c = Vector((sum(v.co.x for v in row) / SEG + sign * 0.02, 0, 0))
        cv_ = bm.verts.new(c)
        for k in range(SEG):
            q = [row[k], row[(k + 1) % SEG], cv_] if sign > 0 else [row[(k + 1) % SEG], row[k], cv_]
            f = bm.faces.new(q)
            for l, kk in zip(f.loops, (k, k + 1, None) if sign > 0 else (k + 1, k, None)):
                l[uvl].uv = (0.5, 1.0) if kk is None else (kk / SEG, 0.92 if sign > 0 else 0.0)
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    for p in me.polygons:
        p.use_smooth = True
    return o


coal_t0 = 1 - TIP / L
stub = tube('stub', 0.0, coal_t0 + 0.004, 30, False, True, lambda t: t)
coal = tube('coal', coal_t0 - 0.002, 1.0, 12, True, False, lambda t: (t - coal_t0) / (1 - coal_t0) * 0.92)
stub.data.materials.append(mat('Leaf', body_img, 0.35, 0.75))
coal.data.materials.append(mat('Coal', coal_img, 0.6, 0.9))  # (brighter reads white in the Explorer)
bpy.ops.object.select_all(action='DESELECT')
for o in (stub, coal):
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS, 'fx-stub.glb'), use_selection=True, export_format='GLB',
                          export_yup=True, export_apply=True)
print('wrote fx-stub.glb', len(stub.data.vertices) + len(coal.data.vertices), 'vertices')
