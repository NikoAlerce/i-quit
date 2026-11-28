"""The things the Boss swats across the desk in the fight (src/bossFight.ts, ROLL): his fountain pen and his cigar,
cut out of the set's own baked models so they look exactly like the ones lying on the desk.

  blender --background --python tools/blender/build_rollers.py
    reads  assets/models/set-props.glb (the fountain pen is cut out of it) and assets/models/set-cigar.glb
    writes assets/models/roll-pen.glb, assets/models/roll-cigar.glb, assets/models/roll-mug.glb (the mug, its
           height along X, the scene lays it on its side) and assets/models/set-props-nomug.glb (the props as they are
           once he has swatted the mug off its place), set-props-nopen.glb and set-props-bare.glb (the pen gone, both gone)

Each piece is moved so that its long axis is the model's X axis through the origin (glTF: X), so the scene rolls it by
turning it about X. Its baked picture (light included) comes along unchanged: no new bake, no new texture work.
"""
import math
import os

import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
MODELS = os.path.join(ROOT, 'assets', 'models')

# where build_set.py lays the pen: centre (2.5, -2.4), turned 24 degrees, 2.7 m long plus its nib, on the blotter
PEN_AT = (2.5, -2.4)
PEN_TURN = math.radians(24)
PEN_HALF_LEN = 1.75
PEN_HALF_W = 0.32


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load(name):
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, name))
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in objs:
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return objs[0]


def keep_only(o, inside):
    """delete every face of o whose centre is not inside(point)"""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    gone = [f for f in bm.faces if not inside(f.calc_center_median())]
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context='VERTS')
    bm.to_mesh(o.data)
    bm.free()
    print('kept', len(o.data.polygons), 'faces of', o.name)


def to_axis(o):
    """move the piece so its long axis (the vertices' main direction) is X through the origin"""
    pts = np.array([v.co[:] for v in o.data.vertices])
    c = pts.mean(axis=0)
    u, s, vt = np.linalg.svd(pts - c)
    ax = Vector(vt[0]).normalized()
    # the axis's middle is the middle of its extent along the axis, not the vertices' mean
    along = (pts - c) @ np.array(ax)
    c = c + np.array(ax) * (along.min() + along.max()) / 2
    rot = ax.to_track_quat('X', 'Z').to_matrix().to_4x4()
    o.data.transform(Matrix.Translation(-Vector(c)))
    o.data.transform(rot.inverted())
    pts = np.array([v.co[:] for v in o.data.vertices])
    # the radius about X, the length along it
    r = np.sqrt(pts[:, 1] ** 2 + pts[:, 2] ** 2).max()
    print(o.name, 'length', round(float(pts[:, 0].max() - pts[:, 0].min()), 3), 'radius', round(float(r), 3))


def export(o, name):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS, name), use_selection=True, export_format='GLB',
                              export_yup=True, export_apply=True)
    print('wrote', name)


# ── the fountain pen, out of the props ──
clear()
props = load('set-props.glb')
cz, sz = math.cos(PEN_TURN), math.sin(PEN_TURN)


def in_pen(p):
    dx, dy = p.x - PEN_AT[0], p.y - PEN_AT[1]
    a = dx * cz + dy * sz
    b = -dx * sz + dy * cz
    return abs(a) < PEN_HALF_LEN and abs(b) < PEN_HALF_W and p.z > 0.05 and p.z < 0.9


keep_only(props, in_pen)
props.name = 'pen'
to_axis(props)
export(props, 'roll-pen.glb')

# ── the cigar (already a model of its own) ──
clear()
cig = load('set-cigar.glb')
cig.name = 'cigar'
to_axis(cig)
export(cig, 'roll-cigar.glb')

# ── the mug, out of the props; and the props without it ──
MUG_AT = (12.5, 6.8)


def in_mug(p):
    return math.hypot(p.x - MUG_AT[0], p.y - MUG_AT[1]) < 1.65 and p.z < 2.1


clear()
props = load('set-props.glb')
keep_only(props, lambda p: not in_mug(p))
export(props, 'set-props-nomug.glb')

clear()
mug = load('set-props.glb')
keep_only(mug, in_mug)
mug.name = 'mug'
# its own axis (up, through the middle of the cup, not the handle) along X, through the origin
bpy.context.view_layer.objects.active = mug
mug.data.transform(Matrix.Translation(Vector((-MUG_AT[0], -MUG_AT[1], -0.975))))
mug.data.transform(Matrix.Rotation(math.radians(90), 4, 'Y'))
export(mug, 'roll-mug.glb')

# ── the props without the pen, and without both (he swats them off their places in the fight) ──
for name, test in (('set-props-nopen.glb', lambda p: not in_pen(p)), ('set-props-bare.glb', lambda p: not in_pen(p) and not in_mug(p))):
    clear()
    props = load('set-props.glb')
    keep_only(props, test)
    export(props, name)
