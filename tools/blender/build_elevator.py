"""The elevator at the end of the fight: its lit cab and its two doors, to be opened by the scene (src/fightFx.ts,
elevatorLight). At the giant's scale, like the frame and dial that tools/blender/build_set.py leaves standing in the dark
(the doors were part of that set until the scene needed to open them).

  blender --background --python tools/blender/build_elevator.py
    writes assets/models/fx-elevator-cab.glb    the cab, 19.2 m wide, 42 m tall, 14 m deep: walnut panels in tall
                                                 frames, a brass handrail, a glowing ceiling, a marble floor, all lit
                                                 warm from above (painted here, worn as emissive: the Explorer draws no
                                                 scene light); open at the front (glTF -z), its origin the middle of the
                                                 doorway's sill
           assets/models/fx-elevator-door.glb   one door leaf, 9.6 x 42 x 0.5, brushed steel catching the cab's light
                                                 on its edge; its origin the middle of its bottom edge
Pictures painted by code (numpy), nothing downloaded."""
import math
import os

import bpy
import bmesh
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
MODELS = os.path.join(ROOT, 'assets', 'models')
rng = np.random.default_rng(4242)
W, H, D = 19.2, 42.0, 14.0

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


def image(name, rgb):
    h, w = rgb.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=False)
    img.pixels = np.flipud(np.dstack([np.clip(rgb, 0, 1), np.ones((h, w))])).astype(np.float32).ravel()
    img.pack()
    return img


def mat(name, img, glow=1.0, rough=0.5, metal=0.0):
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
    b.inputs['Metallic'].default_value = metal
    m.use_backface_culling = False   # (double-sided: seen from inside whichever way the importer turns it)
    return m


def light_from_top(v, k=1.0):
    """v 0 at the floor .. 1 at the ceiling: the ceiling's light on a wall, strong high, falling off, a little
    bounce from the floor"""
    return np.clip(0.28 + 0.75 * v ** 1.6 * k + 0.12 * np.exp(-v * 9), 0, 1.2)


# ── pictures ──
# the walls: tall walnut panels in frames, a brass handrail across at a man's... a giant's hip
h, w = 1024, 512
y, x = np.mgrid[0:h, 0:w].astype(np.float32)
u = (x + 0.5) / w
v = 1 - (y + 0.5) / h
grain = fbm(u * 0.3, v, 6, 40, 5)
cols = 3
pu = (u * cols) % 1.0
frame = (np.minimum(pu, 1 - pu) < 0.06) | (v < 0.04) | (v > 0.96) | (np.abs(v - 0.5) < 0.012)
wood = np.dstack([0.42 + 0.2 * grain, 0.2 + 0.1 * grain, 0.09 + 0.05 * grain])
wood = np.where(frame[..., None], wood * 0.6, wood)
rail = np.abs(v - 0.36) < 0.012
wood = np.where(rail[..., None], np.dstack([np.full_like(v, 0.95), np.full_like(v, 0.72), np.full_like(v, 0.35)]), wood)
wall = wood * light_from_top(v)[..., None]
wall_img = image('cabwall', wall)
# the ceiling: a glowing panel in a dark coffer
cy_, cx_ = np.mgrid[0:256, 0:512].astype(np.float32)
cu = (cx_ + 0.5) / 512
cv = (cy_ + 0.5) / 256
inner = (np.abs(cu - 0.5) < 0.42) & (np.abs(cv - 0.5) < 0.38)
ceil = np.where(inner[..., None], np.dstack([np.full_like(cu, 1.0), np.full_like(cu, 0.9), np.full_like(cu, 0.72)]) * (0.9 + 0.1 * fbm(cu, cv, 4, 2, 3))[..., None],
                np.dstack([np.full_like(cu, 0.25), np.full_like(cu, 0.17), np.full_like(cu, 0.1)]))
ceil_img = image('cabceil', ceil)
# the floor: dark green-veined marble, the light pooled in its middle
fy_, fx_ = np.mgrid[0:512, 0:512].astype(np.float32)
fu = (fx_ + 0.5) / 512
fv = (fy_ + 0.5) / 512
vein = np.clip(1 - np.abs(fbm(fu, fv, 3, 3, 6) - 0.5) * 18, 0, 1)
marble = np.dstack([0.16 + 0.1 * vein, 0.18 + 0.12 * vein, 0.15 + 0.1 * vein])
pool = np.clip(1 - np.hypot(fu - 0.5, fv - 0.5) * 1.4, 0, 1) ** 0.8
floor = marble * (0.45 + 0.9 * pool)[..., None]
floor_img = image('cabfloor', floor)
# the door: brushed steel, dark, its leading edge catching the cab's light
dy, dx = np.mgrid[0:512, 0:128].astype(np.float32)
du = (dx + 0.5) / 128
dv = 1 - (dy + 0.5) / 512
brush = fbm(du, dv * 0.05, 30, 2, 4)
steel = (0.12 + 0.06 * brush + 0.05 * dv)
door = np.dstack([steel * 1.0, steel * 0.98, steel * 0.95])
door_img = image('door', door)


# ── the cab: an open box, its faces turned inward ──
def quad(bm, uvl, a, b, c, d):
    vs = [bm.verts.new(p) for p in (a, b, c, d)]
    f = bm.faces.new(vs)
    for l, t in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        l[uvl].uv = t
    return f


def part(name, corners, m):
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new('UVMap')
    quad(bm, uvl, *corners)
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    me.materials.append(m)
    return o


hw = W / 2
# (Blender: x across, -y deeper into the cab (glTF +z), z up; the doorway's sill at the origin)
walls = mat('CabWall', wall_img, 1.0, 0.6)
parts = [
    part('back', [(-hw, -D, 0), (hw, -D, 0), (hw, -D, H), (-hw, -D, H)], walls),
    part('left', [(-hw, 0, 0), (-hw, -D, 0), (-hw, -D, H), (-hw, 0, H)], walls),
    part('right', [(hw, -D, 0), (hw, 0, 0), (hw, 0, H), (hw, -D, H)], walls),
    part('ceiling', [(-hw, -D, H), (hw, -D, H), (hw, 0, H), (-hw, 0, H)], mat('CabCeiling', ceil_img, 1.0, 0.4)),
    part('floor', [(-hw, 0, 0), (hw, 0, 0), (hw, -D, 0), (-hw, -D, 0)], mat('CabFloor', floor_img, 1.0, 0.2)),
]
bpy.ops.object.select_all(action='DESELECT')
for o in parts:
    o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
cab = bpy.context.view_layer.objects.active
cab.name = 'cab'
bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS, 'fx-elevator-cab.glb'), use_selection=True, export_format='GLB', export_yup=True)
print('wrote fx-elevator-cab.glb')

# ── a door leaf ──
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.mesh.primitive_cube_add(size=1)
d = bpy.context.active_object
d.name = 'door'
d.scale = (9.6, 0.5, H)
d.location = (0, 0, H / 2)
bpy.ops.object.transform_apply(location=True, scale=True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.cube_project(cube_size=1.0, correct_aspect=False, scale_to_bounds=True)
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.modifier_add(type='BEVEL')
d.modifiers['Bevel'].width = 0.06
d.data.materials.append(mat('Door', door_img, 0.45, 0.35, 0.8))
d.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS, 'fx-elevator-door.glb'), use_selection=True, export_format='GLB', export_yup=True, export_apply=True)
print('wrote fx-elevator-door.glb')
