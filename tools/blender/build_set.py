"""The set of the fight: the giant desk the player stands on and what is on it, lit by one desk lamp, with the dark beyond.

Everything here is modelled by this script (no outside models) and lit in Cycles: the light of the banker's lamp, the
fire of the Boss's eyes and the shadows of every object are baked into the pictures, worn as emissive on a black base
(why: see stage.py). Coordinates are the set's (stage.py): x across the desk, y toward the Boss, z up from the top.

  blender --background --python tools/blender/build_set.py
      -> assets/models/set-desk.glb    the desk: walnut top with a book-matched veneer, cross-banding and a boxwood
                                       line, a moulded edge, the panelled front; the oxblood leather blotter
      -> assets/models/set-lamp.glb    the banker's lamp: brass, emerald glass shade, the lit bulb and its pull chain
      -> assets/models/set-props.glb   telephone, onyx ashtray with a cigar, fountain pen, nameplate, mug, papers
      -> assets/models/set-far.glb     what is faintly seen in the dark: the elevator with its lit floor dial, a window
      -> design/set-bake-*.png         the baked pictures as they should look (DUMP=1)

Env: RES=2048 (largest bake), SAMPLES=192 (for the light, baked at half size), EXPOSURE=1.0, ONLY=desk,lamp,props,far (a subset), PREVIEW=1 renders
design/set-preview.png from the player's place without exporting."""
import bpy, bmesh, math, os, random, sys
import numpy as np
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import stage  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
MODELS = os.path.join(ROOT, 'assets', 'models')
DESIGN = os.path.join(ROOT, 'design')
RES = int(os.environ.get('RES', 2048))
SAMPLES = int(os.environ.get('SAMPLES', 192))
EXPOSURE = float(os.environ.get('EXPOSURE', 1.0))
ONLY = set((os.environ.get('ONLY') or 'desk,lamp,props,cigar,far').split(','))
random.seed(7)
rng = np.random.default_rng(7)

bpy.ops.wm.read_homefile(use_empty=True)
scene = bpy.context.scene
col = scene.collection
DESK_W, DESK_D, TOP_T = 50.0, 20.0, 1.2


# ───────────────────────── modelling helpers ─────────────────────────
def obj(name, me):
    o = bpy.data.objects.new(name, me)
    col.objects.link(o)
    return o


def select(objs, active=None):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active or objs[0]


def smooth(o, angle=40):
    select([o])
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))


def apply_mods(o):
    select([o])
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def lathe(name, profile, segments=48, mat=None, sx=1.0, sy=1.0):
    """A body turned about z from a profile of (radius, height) points, bottom to top."""
    bm = bmesh.new()
    vs = [bm.verts.new((r, 0, z)) for r, z in profile]
    es = [bm.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), angle=2 * math.pi, steps=segments, use_merge=True)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for v in bm.verts:
        v.co.x *= sx
        v.co.y *= sy
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = obj(name, me)
    if mat:
        me.materials.append(mat)
    smooth(o)
    return o


def tube(name, points, radius, mat=None, res=10, closed=False, bezier=True):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = max(2, res // 4)
    cu.use_fill_caps = True
    if bezier:
        sp = cu.splines.new('BEZIER')
        sp.bezier_points.add(len(points) - 1)
        for bp, p in zip(sp.bezier_points, points):
            bp.co = p
            bp.handle_left_type = bp.handle_right_type = 'AUTO'
        sp.resolution_u = res
    else:
        sp = cu.splines.new('POLY')
        sp.points.add(len(points) - 1)
        for bp, p in zip(sp.points, points):
            bp.co = (*p, 1)
    sp.use_cyclic_u = closed
    o = obj(name, cu)
    select([o])
    bpy.ops.object.convert(target='MESH')
    o = bpy.context.view_layer.objects.active
    if mat:
        o.data.materials.clear()
        o.data.materials.append(mat)
    smooth(o, 50)
    return o


def box(name, size, loc=(0, 0, 0), mat=None, bevel=0.0, segs=3):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = obj(name, me)
    o.location = loc
    if mat:
        me.materials.append(mat)
    if bevel > 0:
        m = o.modifiers.new('bevel', 'BEVEL')
        m.width = bevel
        m.segments = segs
        m.limit_method = 'ANGLE'
        apply_mods(o)
    smooth(o, 35)
    return o


def extrude_profile(name, profile, length, mat=None, axis='X', caps=True):
    """A 2D profile of (u, z) points swept straight along an axis (centred)."""
    bm = bmesh.new()
    vs = [bm.verts.new((-length / 2, u, z)) for u, z in profile]
    if caps:
        f = bm.faces.new(vs)
        r = bmesh.ops.extrude_face_region(bm, geom=[f])
    else:
        es = [bm.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
        r = bmesh.ops.extrude_edge_only(bm, edges=es)
    moved = [g for g in r['geom'] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=moved, vec=(length, 0, 0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = obj(name, me)
    if axis == 'Y':
        o.rotation_euler = (0, 0, math.radians(90))
        select([o])
        bpy.ops.object.transform_apply(rotation=True)
    if mat:
        me.materials.append(mat)
    smooth(o, 30)
    return o


def join(objs, name):
    select(objs)
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    return o


def place(o, loc, rz=0.0, s=1.0):
    o.location = loc
    o.rotation_euler = (0, 0, math.radians(rz))
    o.scale = (s, s, s)
    select([o])
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return o


def boolean(o, cutter, op='DIFFERENCE'):
    m = o.modifiers.new('cut', 'BOOLEAN')
    m.operation = op
    m.object = cutter
    m.solver = 'EXACT'
    apply_mods(o)
    bpy.data.objects.remove(cutter)


# ───────────────────────── materials (for the bake) ─────────────────────────
def mat(name, color=(0.5, 0.5, 0.5), rough=0.5, metal=0.0, coat=0.0, emit=None, strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = 0.05
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = strength
    return m


def nodes(m):
    return m.node_tree, m.node_tree.nodes['Principled BSDF']


def N(nt, kind, **inputs):
    n = nt.nodes.new(kind)
    for k, v in inputs.items():
        n.inputs[k].default_value = v
    return n


def M(nt, op, a, b=None, clamp=False):
    n = nt.nodes.new('ShaderNodeMath')
    n.operation = op
    n.use_clamp = clamp
    for i, v in enumerate((a, b)):
        if v is None:
            continue
        if isinstance(v, (int, float)):
            n.inputs[i].default_value = v
        else:
            nt.links.new(v, n.inputs[i])
    return n.outputs[0]


def ramp(nt, fac, stops):
    r = nt.nodes.new('ShaderNodeValToRGB')
    cr = r.color_ramp
    cr.elements[0].position, cr.elements[0].color = stops[0][0], (*stops[0][1], 1)
    cr.elements[1].position, cr.elements[1].color = stops[-1][0], (*stops[-1][1], 1)
    for p, c in stops[1:-1]:
        e = cr.elements.new(p)
        e.color = (*c, 1)
    nt.links.new(fac, r.inputs['Fac'])
    return r.outputs['Color']


def mixc(nt, fac, a, b, blend='MIX'):
    n = nt.nodes.new('ShaderNodeMix')
    n.data_type = 'RGBA'
    n.blend_type = blend
    for sock, v in ((n.inputs[0], fac), (n.inputs[6], a), (n.inputs[7], b)):
        if isinstance(v, (int, float, tuple)):
            sock.default_value = v if not isinstance(v, tuple) else v
        else:
            nt.links.new(v, sock)
    return n.outputs[2]


def walnut(name, along='Y', scale=1.0, figure=1.0, uv=None):
    """Lacquered walnut at 20 times: grain bands a few cm apart in the giant's wood, pores, a deep clear coat.
    along: the axis the grain runs along; uv: take the wood's coordinates (in metres) from this UV map instead of
    the object's space (the veneer leaves use it to be book-matched)."""
    m = mat(name, rough=0.38, coat=0.35)
    m.node_tree.nodes['Principled BSDF'].inputs['Coat Roughness'].default_value = 0.22
    nt, b = nodes(m)
    if uv:
        tc = nt.nodes.new('ShaderNodeUVMap')
        tc.uv_map = uv
        src_out = tc.outputs['UV']
    else:
        tc = nt.nodes.new('ShaderNodeTexCoord')
        src_out = tc.outputs['Object']
    def stretched(across, along_, sc):
        mp_ = nt.nodes.new('ShaderNodeMapping')
        nt.links.new(src_out, mp_.inputs['Vector'])
        mp_.inputs['Scale'].default_value = (across, along_, 1.0) if along == 'Y' else (along_, across, 1.0)
        n_ = N(nt, 'ShaderNodeTexNoise', Scale=sc * scale, Detail=6.0, Roughness=0.62)
        nt.links.new(mp_.outputs['Vector'], n_.inputs['Vector'])
        return n_
    # long streaks of the grain (a few cm across in the giant's wood), then the softer figure of the growth rings
    streak = stretched(1.0, 0.025, 7.0)
    fine = stretched(1.0, 0.012, 40.0)
    wave = nt.nodes.new('ShaderNodeTexWave')
    wave.wave_type = 'BANDS'
    wave.bands_direction = 'X' if along == 'Y' else 'Y'
    wave.inputs['Scale'].default_value = 0.22 * scale
    wave.inputs['Distortion'].default_value = 5.0 * figure
    wave.inputs['Detail'].default_value = 4.0
    wave.inputs['Detail Scale'].default_value = 1.5
    nt.links.new(src_out, wave.inputs['Vector'])
    g1 = ramp(nt, streak.outputs['Fac'], [(0.3, (0.034, 0.016, 0.008)), (0.5, (0.07, 0.034, 0.015)), (0.7, (0.12, 0.062, 0.028))])
    g2 = mixc(nt, M(nt, 'MULTIPLY', wave.outputs['Fac'], 0.35 * figure), g1, (0.13, 0.07, 0.034, 1))
    g3 = mixc(nt, M(nt, 'MULTIPLY', M(nt, 'GREATER_THAN', fine.outputs['Fac'], 0.58), 0.45), g2, (0.025, 0.011, 0.005, 1))
    pores = stretched(1.0, 0.05, 120.0)
    pore_c = mixc(nt, M(nt, 'MULTIPLY', M(nt, 'GREATER_THAN', pores.outputs['Fac'], 0.66), 0.5), g3, (0.018, 0.008, 0.004, 1))
    tone = N(nt, 'ShaderNodeTexNoise', Scale=0.05, Detail=2.0)
    nt.links.new(src_out, tone.inputs['Vector'])
    toned = mixc(nt, M(nt, 'MULTIPLY', tone.outputs['Fac'], 0.35), pore_c, (0.05, 0.022, 0.01, 1), 'MULTIPLY')
    nt.links.new(toned, b.inputs['Base Color'])
    bump = N(nt, 'ShaderNodeBump', Strength=0.15, Distance=0.01)
    nt.links.new(pores.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m


def leather(name, color=(0.16, 0.025, 0.02)):
    m = mat(name, color=color, rough=0.55)
    nt, b = nodes(m)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    vor = N(nt, 'ShaderNodeTexVoronoi', Scale=18.0)
    vor.feature = 'DISTANCE_TO_EDGE'
    nt.links.new(tc.outputs['Object'], vor.inputs['Vector'])
    wear = N(nt, 'ShaderNodeTexNoise', Scale=0.4, Detail=5.0)
    nt.links.new(tc.outputs['Object'], wear.inputs['Vector'])
    crease = M(nt, 'LESS_THAN', vor.outputs['Distance'], 0.05)
    c = mixc(nt, M(nt, 'MULTIPLY', crease, 0.6), (*color, 1), (color[0] * 0.35, color[1] * 0.35, color[2] * 0.35, 1))
    c = mixc(nt, M(nt, 'MULTIPLY', M(nt, 'GREATER_THAN', wear.outputs['Fac'], 0.6), 0.35), c,
             (color[0] * 1.6, color[1] * 1.5, color[2] * 1.4, 1))
    nt.links.new(c, b.inputs['Base Color'])
    bump = N(nt, 'ShaderNodeBump', Strength=0.4, Distance=0.02)
    nt.links.new(vor.outputs['Distance'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    rough = M(nt, 'ADD', 0.45, M(nt, 'MULTIPLY', crease, 0.25))
    nt.links.new(rough, b.inputs['Roughness'])
    return m


def brass(name, dark=0.0):
    m = mat(name, color=(0.78, 0.56, 0.26), rough=0.28, metal=1.0)
    nt, b = nodes(m)
    ao = N(nt, 'ShaderNodeAmbientOcclusion', Distance=0.6)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    nz = N(nt, 'ShaderNodeTexNoise', Scale=3.0, Detail=6.0)
    nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
    pat = M(nt, 'ADD', M(nt, 'MULTIPLY', M(nt, 'SUBTRACT', 1.0, ao.outputs['AO']), 1.4), dark)
    c = mixc(nt, M(nt, 'MINIMUM', pat, 0.85), (0.80, 0.58, 0.28, 1), (0.16, 0.11, 0.05, 1))
    c = mixc(nt, M(nt, 'MULTIPLY', nz.outputs['Fac'], 0.25), c, (0.55, 0.36, 0.14, 1))
    nt.links.new(c, b.inputs['Base Color'])
    nt.links.new(M(nt, 'ADD', 0.18, M(nt, 'MULTIPLY', nz.outputs['Fac'], 0.25)), b.inputs['Roughness'])
    return m


# ───────────────────────── the desk ─────────────────────────
made = {'desk': {}, 'lamp': {}, 'props': {}, 'cigar': {}, 'far': {}}   # group -> {piece name: [objects]} (one baked picture a piece)
boxwood = mat('Boxwood', color=(0.50, 0.36, 0.18), rough=0.3, coat=1.0)
top_field = walnut('TopField', along='Y', uv='grain')
top_band = walnut('TopBand', along='X')
edge_wood = walnut('EdgeWood', along='X', figure=0.6)
panel_wood = walnut('Panel', along='X', figure=0.8)

# the top, in two halves (each gets its own picture): a field of veneer leaves, book-matched (consecutive slices of
# one log, every other one turned over), a cross-banded border and a boxwood line between them
BAND, LINE = 1.6, 0.12
fw, fd = DESK_W - 2 * (BAND + LINE), DESK_D - 2 * (BAND + LINE)
N_LEAF = 14
lw = fw / N_LEAF


def leaf(i):
    x0 = -fw / 2 + i * lw
    bm = bmesh.new()
    vs = [bm.verts.new((x0 + dx, -fd / 2 + dy, 0.0)) for dx, dy in ((0, 0), (lw, 0), (lw, fd), (0, fd))]
    f = bm.faces.new(vs)
    g = bm.loops.layers.uv.new('grain')
    for l in f.loops:
        x, y = l.vert.co.x - x0, l.vert.co.y
        u = x if i % 2 == 0 else lw - x            # turned over: the figure mirrors at the joint
        l[g].uv = (u + 0.37 * (i // 2), y + 0.11 * (i // 2))  # the next pair is the next slices of the log
    me = bpy.data.meshes.new(f'leaf{i}')
    bm.to_mesh(me)
    bm.free()
    o = obj(f'leaf{i}', me)
    me.materials.append(top_field)
    return o


def flat_rect(name, x0, x1, y0, y1, m):
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, 0.0)) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    f = bm.faces.new(vs)
    g = bm.loops.layers.uv.new('grain')
    for l in f.loops:
        l[g].uv = (l.vert.co.x, l.vert.co.y)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = obj(name, me)
    me.materials.append(m)
    return o


for side, sx in (('L', -1), ('R', 1)):
    parts = [leaf(i) for i in range(N_LEAF) if (i < N_LEAF // 2) == (sx < 0)]
    xa, xb = (-DESK_W / 2, 0.0) if sx < 0 else (0.0, DESK_W / 2)
    xi = (-fw / 2 - LINE) if sx < 0 else (fw / 2 + LINE)
    # boxwood line round the field
    for y0, y1 in ((-fd / 2 - LINE, -fd / 2), (fd / 2, fd / 2 + LINE)):
        parts.append(flat_rect('line', min(0, sx * (fw / 2 + LINE)), max(0, sx * (fw / 2 + LINE)), y0, y1, boxwood))
    parts.append(flat_rect('line', min(xi, sx * fw / 2), max(xi, sx * fw / 2), -fd / 2, fd / 2, boxwood))
    # cross-banding: along the long sides and across the end
    for y0, y1 in ((-DESK_D / 2, -fd / 2 - LINE), (fd / 2 + LINE, DESK_D / 2)):
        parts.append(flat_rect('band', xa, xb, y0, y1, top_band))
    xe = sx * DESK_W / 2
    parts.append(flat_rect('band', min(xe, xi), max(xe, xi), -fd / 2 - LINE, fd / 2 + LINE, top_band))
    top = join(parts, 'top' + side)
    select([top])
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=0.001)
    bpy.ops.object.mode_set(mode='OBJECT')
    made['desk']['top' + side] = [top]

# the moulded edge: a thumbnail moulding over a cove, run round the top with mitred corners
EDGE = [(0.0, 0.0), (0.18, -0.02), (0.32, -0.12), (0.38, -0.3), (0.34, -0.55), (0.22, -0.72), (0.2, -0.95), (0.3, -1.1), (0.3, -1.2)]


def frame_moulding(name, w, d, profile, m):
    """A profile (outward, down) swept round a w x d rectangle, mitred at the corners."""
    bm = bmesh.new()
    rings = []
    for cx, cy in [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)]:
        rings.append([bm.verts.new((cx + math.copysign(o_, cx), cy + math.copysign(o_, cy), z)) for o_, z in profile])
    for k in range(4):
        a, c = rings[k], rings[(k + 1) % 4]
        for j in range(len(profile) - 1):
            bm.faces.new((a[j], c[j], c[j + 1], a[j + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = obj(name, me)
    me.materials.append(m)
    smooth(o, 35)
    return o


edge = frame_moulding('edge', DESK_W, DESK_D, EDGE, edge_wood)
# the body below: the front (the player's side) and the ends, panelled, falling away into the dark
BODY_H = 26.0
front = box('front', (DESK_W - 0.4, 0.6, BODY_H), (0, -DESK_D / 2 + 0.6, -1.2 - BODY_H / 2), panel_wood)
ends = [box('end', (0.6, DESK_D - 1.4, BODY_H), (s * (DESK_W / 2 - 0.6), 0, -1.2 - BODY_H / 2), panel_wood) for s in (-1, 1)]
body = [edge, front, *ends]
for cx in (-16.0, 0.0, 16.0):
    pw, ph = 13.0, 18.0
    mo = frame_moulding('bolection', pw, ph, [(-o_, z) for o_, z in ((0.0, 0.0), (0.18, 0.05), (0.36, 0.22), (0.5, 0.3), (0.62, 0.3))], edge_wood)
    mo.rotation_euler = (math.radians(90), 0, 0)
    mo.location = (cx, -DESK_D / 2 + 0.3, -3.2 - ph / 2)
    select([mo])
    bpy.ops.object.transform_apply(location=True, rotation=True)
    body.append(mo)
    body.append(box('raised', (pw - 1.6, 0.3, ph - 1.6), (cx, -DESK_D / 2 + 0.2, -3.2 - ph / 2), panel_wood, bevel=0.35, segs=2))
made['desk']['body'] = body

# the leather blotter with its four corner pockets
BLOT = (17.0, 11.0, 0.10)
BLOT_AT = (0.5, 0.8)
blotter_leather = leather('Blotter', (0.014, 0.034, 0.024))
corner_leather = leather('BlotterCorner', (0.035, 0.012, 0.007))
blot = box('blotter', BLOT, (BLOT_AT[0], BLOT_AT[1], BLOT[2] / 2), blotter_leather, bevel=0.04, segs=2)
pieces = [blot]
for sx in (-1, 1):
    for sy in (-1, 1):
        bm = bmesh.new()
        cx, cy = BLOT_AT[0] + sx * BLOT[0] / 2, BLOT_AT[1] + sy * BLOT[1] / 2
        L_ = 2.6
        pts = [(cx + sx * 0.05, cy + sy * 0.05), (cx - sx * L_, cy + sy * 0.05), (cx + sx * 0.05, cy - sy * L_)]
        vs = [bm.verts.new((x, y, BLOT[2] + 0.004)) for x, y in pts]
        f = bm.faces.new(vs)
        r = bmesh.ops.extrude_face_region(bm, geom=[f])
        bmesh.ops.translate(bm, verts=[g for g in r['geom'] if isinstance(g, bmesh.types.BMVert)], vec=(0, 0, 0.07))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new('corner')
        bm.to_mesh(me)
        bm.free()
        co_ = obj('corner', me)
        me.materials.append(corner_leather)
        m_ = co_.modifiers.new('bv', 'BEVEL')
        m_.width = 0.03
        m_.segments = 2
        apply_mods(co_)
        pieces.append(co_)
made['desk']['blotter'] = pieces

# ───────────────────────── the banker's lamp ─────────────────────────
LB = stage.LAMP_BASE
LAMP_YAW = stage.LAMP_YAW
lamp_brass = brass('LampBrass')
lamp_brass_dark = brass('LampBrassDark', dark=0.25)
# emerald glass: lit from inside by the bulb, so it glows green where it is thin and the light comes through
glass = mat('EmeraldGlass', color=(0.004, 0.04, 0.018), rough=0.05, coat=1.0, emit=(0.02, 0.36, 0.11), strength=0.55)
opal = mat('Opal', color=(0.92, 0.9, 0.84), rough=0.4)
bulb_m = mat('Bulb', color=(1, 1, 1), rough=0.2, emit=stage.LAMP_COLOR, strength=40.0)
base = lathe('lampbase', [(0.0, 0.0), (2.3, 0.0), (2.35, 0.08), (2.3, 0.18), (2.05, 0.26), (1.95, 0.42), (1.7, 0.55),
                          (1.25, 0.62), (1.05, 0.78), (0.8, 0.86), (0.0, 0.86)], 64, lamp_brass_dark, sy=0.72)
stem = lathe('lampstem', [(0.0, 0.8), (0.42, 0.8), (0.46, 0.95), (0.3, 1.1), (0.22, 1.3), (0.2, 3.8), (0.3, 3.95), (0.34, 4.1),
                          (0.26, 4.25), (0.18, 4.4), (0.17, 5.6), (0.26, 5.7), (0.0, 5.75)], 32, lamp_brass)
SHADE_Z, SHADE_Y = 6.9, 2.6
SH_L, SH_R = 5.6, 1.35
arm = tube('lamparm', [(0, 0, 5.6), (0, 0.5, 6.5), (0, 1.4, 7.7), (0, 2.2, 8.15), (0, SHADE_Y, SHADE_Z + SH_R * 0.8)], 0.12, lamp_brass, res=12)
sec_out = [(SH_R * math.cos(a), SH_R * 0.82 * math.sin(a)) for a in np.linspace(math.radians(-8), math.radians(188), 48)]
sec_in = [(x * 0.95, z * 0.95 - 0.02) for x, z in reversed(sec_out)]
# cased glass: emerald outside, a white opal lining inside, the two closed along the bottom edges by a rolled rim
shade_g = extrude_profile('shade', sec_out, SH_L, glass, caps=False)
shade_i = extrude_profile('shadein', sec_in, SH_L, opal, caps=False)
rims = [extrude_profile('shaderim', [a_, b_], SH_L, opal, caps=False) for a_, b_ in ((sec_out[0], sec_in[-1]), (sec_in[0], sec_out[-1]))]


def face_axis(o, inward):
    """turn every face of a shell round the shade's axis (x) to face it (inward) or away from it: the bake lights a
    face from the side its normal points to, and the lining was baked from its back, facing the glass"""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    wrong = [f for f in bm.faces if (f.normal.dot(Vector((0, f.calc_center_median().y, f.calc_center_median().z))) > 0) == inward]
    bmesh.ops.reverse_faces(bm, faces=wrong)
    bm.to_mesh(o.data)
    bm.free()


face_axis(shade_g, inward=False)
face_axis(shade_i, inward=True)
cap_brass = brass('CapBrass', dark=0.2)
caps = []
for s in (-1, 1):
    cap = lathe('cap', [(0.0, -0.07), (SH_R + 0.08, -0.07), (SH_R + 0.12, 0.0), (SH_R + 0.08, 0.07), (0.0, 0.07)], 40, cap_brass)
    bm = bmesh.new()
    bm.from_mesh(cap.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y < -0.12 * SH_R], context='VERTS')
    bm.to_mesh(cap.data)
    bm.free()
    # the cap's disc faces along x, its round edge follows the shade's section
    cap.rotation_euler = (math.radians(90), 0, math.radians(90))
    cap.location = (s * SH_L / 2, 0, 0)
    select([cap])
    bpy.ops.object.transform_apply(location=True, rotation=True)
    cap.scale = (1, 1, 0.82)
    select([cap])
    bpy.ops.object.transform_apply(scale=True)
    caps.append(cap)
bulb = lathe('bulb', [(0.0, -0.9), (0.2, -0.85), (0.3, -0.6), (0.3, 0.6), (0.2, 0.85), (0.0, 0.9)], 20, bulb_m)
bulb.rotation_euler = (0, math.radians(90), 0)
bulb.location = (0, 0, 0.45)
select([bulb])
bpy.ops.object.transform_apply(location=True, rotation=True)
beads = []
for i in range(16):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=6, radius=0.05)
    me = bpy.data.meshes.new('bead')
    bm.to_mesh(me)
    bm.free()
    bo = obj('bead', me)
    bo.location = (1.6, SH_R * 0.25, -0.1 - i * 0.12)
    me.materials.append(lamp_brass)
    beads.append(bo)
acorn = lathe('acorn', [(0.0, 0.0), (0.13, 0.06), (0.17, 0.22), (0.1, 0.38), (0.03, 0.46), (0.0, 0.48)], 16, lamp_brass)
acorn.rotation_euler = (math.radians(180), 0, 0)
acorn.location = (1.6, SH_R * 0.25, -0.1 - 16 * 0.12 + 0.02)
select([acorn])
bpy.ops.object.transform_apply(location=True, rotation=True)
shade = join([shade_g, shade_i, *rims, *caps, bulb, *beads, acorn], 'shade')
# the shade hangs in front of the stem, its open side tipped toward the desk in front of it
shade.rotation_euler = (math.radians(14), 0, 0)
shade.location = (0, SHADE_Y, SHADE_Z)
select([shade])
bpy.ops.object.transform_apply(location=True, rotation=True)
lamp = join([base, stem, arm, shade], 'lamp')
place(lamp, (LB[0], LB[1], 0.0), rz=-LAMP_YAW)
made['lamp']['lamp'] = [lamp]
BULB_AT = (Matrix.Translation((LB[0], LB[1], 0)) @ Matrix.Rotation(math.radians(-LAMP_YAW), 4, 'Z')
           @ Vector((0, SHADE_Y - 0.45 * math.sin(math.radians(14)), SHADE_Z + 0.45 * math.cos(math.radians(14)))))
print('BULB at', tuple(round(v, 2) for v in BULB_AT), '(stage.LAMP_BULB', stage.LAMP_BULB, ')')
# The shade as it shows in its own bake. Baked plainly, the glass is one even green (its glow a constant), the bulb a
# clipped white and the brass caps a mirror of it, flat shapes seen from below in the lobby and the intro. So in their own bake
# they show the bulb's light worked out here: by the distance to the bulb (a tube 1.8 long) and the slant toward it, warm
# and bright next to it, falling off toward the rims and the ends. Every other surface (desk, props) still sees them as
# they were (Light Path: in a bake the surface baked is the "camera ray"), so the other bakes do not change.
BULB_DIR = Vector((math.cos(math.radians(-LAMP_YAW)), math.sin(math.radians(-LAMP_YAW)), 0.0))
BULB_A = BULB_AT - BULB_DIR * 0.9


def V(nt, op, a, b=None, scale=None, out='Vector'):
    n = nt.nodes.new('ShaderNodeVectorMath')
    n.operation = op
    for i, v in enumerate((a, b)):
        if v is None:
            continue
        if isinstance(v, (tuple, Vector)):
            n.inputs[i].default_value = tuple(v)
        else:
            nt.links.new(v, n.inputs[i])
    if scale is not None:
        nt.links.new(scale, n.inputs['Scale'])
    return n.outputs[out]


def bulb_axis(nt):
    """(position, how far along the bulb's tube the nearest point of it is: 0..1.8)"""
    pos = nt.nodes.new('ShaderNodeNewGeometry')
    t = M(nt, 'MINIMUM', M(nt, 'MAXIMUM', V(nt, 'DOT_PRODUCT', V(nt, 'SUBTRACT', pos.outputs['Position'], BULB_A), BULB_DIR, out='Value'), 0.0), 1.8)
    return pos, t


def from_bulb(nt, k, soft, floor, through=False):
    """k * cos / (d^2 + soft): the bulb's light on this surface (through: the light coming out through it)"""
    geo, t = bulb_axis(nt)
    near = V(nt, 'ADD', V(nt, 'SCALE', BULB_DIR, scale=t), BULB_A)
    to = V(nt, 'SUBTRACT', near, geo.outputs['Position'])
    d2 = V(nt, 'DOT_PRODUCT', to, to, out='Value')
    cos = V(nt, 'DOT_PRODUCT', geo.outputs['Normal'], V(nt, 'NORMALIZE', to), out='Value')
    if through:
        cos = M(nt, 'MULTIPLY', cos, -1.0)
    return M(nt, 'DIVIDE', M(nt, 'MULTIPLY', M(nt, 'MAXIMUM', cos, floor), k), M(nt, 'ADD', d2, soft))


def mottle(nt, scale, lo, hi):
    """cased glass is never quite even: a soft unevenness, lo..hi"""
    n = N(nt, 'ShaderNodeTexNoise', Scale=scale, Detail=4.0, Roughness=0.55)
    nt.links.new(nt.nodes.new('ShaderNodeNewGeometry').outputs['Position'], n.inputs['Vector'])
    return M(nt, 'ADD', lo, M(nt, 'MULTIPLY', n.outputs['Fac'], hi - lo))


def own_look(m, surface):
    nt = m.node_tree
    out = nt.nodes['Material Output']
    lp = nt.nodes.new('ShaderNodeLightPath')
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(lp.outputs['Is Camera Ray'], mix.inputs[0])
    nt.links.new(out.inputs['Surface'].links[0].from_socket, mix.inputs[1])
    nt.links.new(surface, mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])


# the lining: warm white where the bulb is close, falling off toward the rims and the ends
nt = opal.node_tree
em = nt.nodes.new('ShaderNodeEmission')
em.inputs['Color'].default_value = (1.0, 0.63, 0.33, 1)   # the bulb's tungsten on a white opal
nt.links.new(M(nt, 'MULTIPLY', from_bulb(nt, 0.42, 0.05, 0.12), mottle(nt, 3.0, 0.9, 1.08)), em.inputs['Strength'])
own_look(opal, em.outputs[0])
# the glass: deep emerald, glowing through where the bulb is under it, darker toward its edges; the clear coat keeps
# its gloss
nt = glass.node_tree
gb = nt.nodes.new('ShaderNodeBsdfPrincipled')
gb.inputs['Base Color'].default_value = (0.004, 0.04, 0.018, 1)
gb.inputs['Roughness'].default_value = 0.05
gb.inputs['Coat Weight'].default_value = 1.0
gb.inputs['Coat Roughness'].default_value = 0.05
gb.inputs['Emission Color'].default_value = (0.06, 0.5, 0.17, 1)
nt.links.new(M(nt, 'MULTIPLY', from_bulb(nt, 0.3, 0.2, 0.2, through=True), mottle(nt, 2.2, 0.8, 1.15)), gb.inputs['Emission Strength'])
own_look(glass, gb.outputs[0])
# the end caps' insides: brass seeing the lit lining, in a blurred, dimmed reflection (a mirror of it bakes to a flat
# white half-disc)
nt = cap_brass.node_tree
cb = nt.nodes.new('ShaderNodeBsdfPrincipled')
cb.inputs['Base Color'].default_value = (0.2, 0.13, 0.055, 1)
cb.inputs['Metallic'].default_value = 1.0
cb.inputs['Roughness'].default_value = 0.5
own_look(cap_brass, cb.outputs[0])
# the bulb: a frosted tube, white-hot in the middle, amber toward its ends
nt = bulb_m.node_tree
_, t = bulb_axis(nt)
along = M(nt, 'ABSOLUTE', M(nt, 'SUBTRACT', M(nt, 'DIVIDE', t, 0.9), 1.0))
em = nt.nodes.new('ShaderNodeEmission')
nt.links.new(ramp(nt, along, [(0.0, (1.0, 0.89, 0.7)), (0.55, (1.0, 0.77, 0.47)), (1.0, (1.0, 0.56, 0.23))]), em.inputs['Color'])
nt.links.new(M(nt, 'SUBTRACT', 1.6, M(nt, 'MULTIPLY', along, 1.0)), em.inputs['Strength'])
own_look(bulb_m, em.outputs[0])

# ───────────────────────── the things on the desk ─────────────────────────
props = []
bakelite = mat('Bakelite', color=(0.012, 0.011, 0.010), rough=0.12, coat=0.6)
chrome = mat('Chrome', color=(0.8, 0.8, 0.82), rough=0.12, metal=1.0)
ivory_plastic = mat('DialCard', color=(0.75, 0.70, 0.58), rough=0.4)

# the telephone: a rounded bakelite body with a sloping face, its dial, the cradle, the handset and a coiled cord
ph = extrude_profile('phone', [(-2.3, 0.0), (2.3, 0.0), (2.3, 1.6), (1.0, 2.0), (-0.6, 2.0), (-2.3, 0.9)], 4.3, bakelite)
mb = ph.modifiers.new('bevel', 'BEVEL')
mb.width = 0.42
mb.segments = 6
mb.limit_method = 'NONE'
apply_mods(ph)
smooth(ph, 60)
dial_n = Vector((0, -1.1, 1.7)).normalized()  # square to the sloping face
dial = lathe('dial', [(0.0, 0.0), (1.2, 0.0), (1.25, 0.05), (1.22, 0.12), (0.0, 0.12)], 48, chrome)
for i in range(10):
    a = math.radians(70 + i * 27)
    hole = lathe('hole', [(0.0, -0.2), (0.17, -0.2), (0.17, 0.4), (0.0, 0.4)], 16)
    hole.location = (0.86 * math.cos(a), 0.86 * math.sin(a), 0)
    select([hole])
    bpy.ops.object.transform_apply(location=True)
    boolean(dial, hole)
card = lathe('card', [(0.0, 0.0), (0.52, 0.0), (0.52, 0.14), (0.0, 0.14)], 32, ivory_plastic)
stop = tube('fingerstop', [(0.95, -0.55, 0.2), (1.12, -0.7, 0.32), (1.3, -0.82, 0.2)], 0.05, chrome, res=6)
under = lathe('dialbed', [(0.0, -0.06), (1.32, -0.06), (1.32, 0.02), (0.0, 0.02)], 48, ivory_plastic)
dial_all = join([dial, card, stop, under], 'dial')
dial_all.rotation_euler = Vector((0, 0, 1)).rotation_difference(dial_n).to_euler()
dial_all.location = Vector((0, -1.45, 1.45)) + dial_n * 0.02
select([dial_all])
bpy.ops.object.transform_apply(location=True, rotation=True)
# the cradle's two prongs and the handset resting on them
prongs = []
for sx in (-1, 1):
    pr = lathe('prong', [(0.0, 0.0), (0.38, 0.0), (0.32, 0.25), (0.22, 0.42), (0.26, 0.5), (0.0, 0.52)], 20, bakelite, sx=1.0, sy=0.7)
    pr.location = (sx * 1.55, 0.4, 1.95)
    select([pr])
    bpy.ops.object.transform_apply(location=True)
    prongs.append(pr)
hs_bar = tube('handset', [(-2.2, 0.55, 2.62), (-1.0, 0.55, 2.82), (1.0, 0.55, 2.82), (2.2, 0.55, 2.62)], 0.34, bakelite, res=16)
cups = []
for sx in (-1, 1):
    cup = lathe('cup', [(0.0, 0.0), (0.72, 0.0), (0.82, 0.12), (0.78, 0.38), (0.45, 0.62), (0.0, 0.7)], 32, bakelite, sy=0.92)
    cup.location = (sx * 2.25, 0.55, 2.0)
    select([cup])
    bpy.ops.object.transform_apply(location=True)
    cups.append(cup)
# the coiled cord: a helix wound along a lazy curve from the handset's end, down the side, onto the desk
path = [Vector(p) for p in ((-2.6, 0.9, 2.2), (-3.4, 1.6, 1.0), (-3.6, 2.4, 0.2), (-2.4, 3.6, 0.15), (-0.8, 3.4, 0.6))]
pts = []
steps = 900
for i in range(steps + 1):
    t = i / steps * (len(path) - 1)
    k = min(int(t), len(path) - 2)
    f = t - k
    p0, p1 = path[max(k - 1, 0)], path[k]
    p2, p3 = path[k + 1], path[min(k + 2, len(path) - 1)]
    c = 0.5 * ((2 * p1) + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f ** 3)
    pts.append(c)
coil = []
for i, c in enumerate(pts):
    d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
    a_ = d.orthogonal().normalized()
    b_ = d.cross(a_)
    ang = i * 0.55
    coil.append(tuple(c + (a_ * math.cos(ang) + b_ * math.sin(ang)) * 0.16))
cord = tube('cord', coil, 0.055, bakelite, res=3, bezier=False)
phone = join([ph, dial_all, *prongs, hs_bar, *cups, cord], 'telephone')
place(phone, (19.0, 1.5, 0.0), rz=-35)
props.append(phone)

# the ashtray: heavy black onyx, four rests cut in its rim, a cigar burning in one
onyx = mat('Onyx', color=(0.02, 0.025, 0.022), rough=0.08, coat=1.0)
nt, b = nodes(onyx)
tcx = nt.nodes.new('ShaderNodeTexCoord')
vein = N(nt, 'ShaderNodeTexNoise', Scale=1.4, Detail=10.0, Roughness=0.65, Distortion=2.5)
nt.links.new(tcx.outputs['Object'], vein.inputs['Vector'])
vc = ramp(nt, vein.outputs['Fac'], [(0.0, (0.006, 0.007, 0.007)), (0.493, (0.012, 0.013, 0.013)), (0.5, (0.16, 0.16, 0.15)),
                                     (0.507, (0.012, 0.013, 0.013)), (1.0, (0.006, 0.007, 0.007))])
nt.links.new(vc, b.inputs['Base Color'])
tray = lathe('ashtray', [(0.0, 0.0), (1.75, 0.0), (1.85, 0.08), (1.8, 0.55), (1.7, 0.66), (1.45, 0.66), (1.3, 0.5),
                         (1.1, 0.32), (0.0, 0.28)], 64, onyx)
for i in range(4):
    a = math.radians(45 + 90 * i)
    cut = lathe('notch', [(0.0, -1.0), (0.17, -1.0), (0.17, 1.0), (0.0, 1.0)], 16)
    cut.rotation_euler = (math.radians(90), 0, a + math.pi / 2)
    cut.location = (1.6 * math.cos(a), 1.6 * math.sin(a), 0.68)
    select([cut])
    bpy.ops.object.transform_apply(location=True, rotation=True)
    boolean(tray, cut)
smooth(tray, 35)
leaf_m = mat('CigarLeaf', color=(0.13, 0.055, 0.02), rough=0.65)
nt, b = nodes(leaf_m)
tcx = nt.nodes.new('ShaderNodeTexCoord')
vn = N(nt, 'ShaderNodeTexWave', Scale=6.0, Distortion=4.0)
nt.links.new(tcx.outputs['Object'], vn.inputs['Vector'])
nt.links.new(ramp(nt, vn.outputs['Fac'], [(0.0, (0.07, 0.03, 0.012)), (1.0, (0.2, 0.09, 0.035))]), b.inputs['Base Color'])
band_m = mat('CigarBand', color=(0.5, 0.04, 0.03), rough=0.35)
gold = mat('Gold', color=(0.95, 0.7, 0.3), rough=0.25, metal=1.0)
ash_m = mat('Ash', color=(0.38, 0.37, 0.35), rough=0.95)
ember_m = mat('Ember', color=(0.1, 0.02, 0.0), rough=0.9, emit=(1.0, 0.28, 0.04), strength=12.0)
cig = lathe('cigar', [(0.0, 0.0), (0.12, 0.02), (0.2, 0.15), (0.22, 0.4), (0.22, 2.4), (0.0, 2.4)], 24, leaf_m)
band = lathe('band', [(0.225, 0.55), (0.235, 0.6), (0.235, 0.95), (0.225, 1.0)], 24, band_m)
rim_ = lathe('bandgold', [(0.236, 0.62), (0.24, 0.64), (0.24, 0.7), (0.236, 0.72)], 24, gold)
ash = lathe('ash', [(0.0, 2.4), (0.215, 2.4), (0.21, 2.75), (0.16, 2.86), (0.0, 2.88)], 20, ash_m)
ember = lathe('ember', [(0.0, 2.36), (0.222, 2.36), (0.222, 2.44), (0.0, 2.44)], 20, ember_m)
cigar = join([cig, band, rim_, ash, ember], 'cigar')
cigar.rotation_euler = (0, math.radians(-90), 0)   # the lit end toward -x
cigar.location = (2.95, 0, 0.74)                     # the mouth end out over the desk, the ember over the bowl
select([cigar])
bpy.ops.object.transform_apply(location=True, rotation=True)
cigar.rotation_euler = (0, 0, math.radians(45))      # through the rest cut at 45 degrees
select([cigar])
bpy.ops.object.transform_apply(rotation=True)
ASHTRAY_AT = (-8.5, 6.0)
ashtray = place(tray, (ASHTRAY_AT[0], ASHTRAY_AT[1], 0.0), rz=-20)
props.append(ashtray)
# the cigar is a model of its own (set-cigar.glb): the scene hides it while the Boss holds his own in the clip 'cigar'
place(cigar, (ASHTRAY_AT[0], ASHTRAY_AT[1], 0.0), rz=-20)

# the fountain pen: black lacquer and gold, lying on the blotter
lacquer = mat('PenLacquer', color=(0.01, 0.01, 0.012), rough=0.08, coat=1.0)
pen_body = lathe('pen', [(0.0, 0.0), (0.06, 0.02), (0.11, 0.15), (0.12, 0.3), (0.115, 1.2), (0.13, 1.25), (0.135, 1.3),
                         (0.14, 2.45), (0.13, 2.6), (0.08, 2.68), (0.0, 2.7)], 32, lacquer)
rings = [lathe('ring', [(0.132, z), (0.142, z + 0.01), (0.142, z + 0.05), (0.132, z + 0.06)], 32, gold) for z in (1.27, 2.3)]
clip = tube('clip', [(0.16, 0, 2.25), (0.19, 0, 1.9), (0.17, 0, 1.6), (0.15, 0, 1.55)], 0.03, gold, res=6)
nib = lathe('nib', [(0.0, -0.32), (0.02, -0.3), (0.08, -0.1), (0.1, 0.0), (0.0, 0.0)], 16, gold, sy=0.45)
pen = join([pen_body, *rings, clip, nib], 'fountainpen')
pen.rotation_euler = (0, math.radians(90), 0)
select([pen])
bpy.ops.object.transform_apply(rotation=True)
place(pen, (2.5, -2.4, BLOT[2] + 0.14), rz=24)
props.append(pen)

# the nameplate: a walnut bar, a brass plate leaning back in its groove, the name engraved
bar = box('platebar', (5.6, 1.1, 0.45), (0, 0, 0.225), edge_wood, bevel=0.12, segs=3)
plate_m = brass('PlateBrass')
plate = box('plate', (5.2, 0.07, 1.25), (0, 0, 0.0), plate_m, bevel=0.02, segs=2)
txt = bpy.data.curves.new('name', 'FONT')
txt.body = 'THE BOSS'
txt.size = 0.62
txt.extrude = 0.012
txt.align_x = 'CENTER'
txt.align_y = 'CENTER'
to = obj('nametext', txt)
to.rotation_euler = (math.radians(90), 0, 0)
to.location = (0, -0.04, 0.0)
select([to])
bpy.ops.object.convert(target='MESH')
to = bpy.context.view_layer.objects.active
to.data.materials.clear()
to.data.materials.append(mat('Engraving', color=(0.02, 0.015, 0.01), rough=0.6))
plate_all = join([plate, to], 'plate')
plate_all.rotation_euler = (math.radians(-18), 0, 0)
plate_all.location = (0, 0.05, 0.45 + 0.55)
select([plate_all])
bpy.ops.object.transform_apply(location=True, rotation=True)
nameplate = join([bar, plate_all], 'nameplate')
place(nameplate, (4.0, 7.8, 0.0), rz=-4)
props.append(nameplate)

# the mug: white glaze, cold coffee in it
glaze = mat('Glaze', color=(0.80, 0.79, 0.76), rough=0.12, coat=0.5)
coffee = mat('Coffee', color=(0.03, 0.012, 0.005), rough=0.05)
mug_body = lathe('mug', [(0.0, 0.0), (0.78, 0.0), (0.84, 0.06), (0.86, 1.9), (0.82, 1.95), (0.78, 1.9), (0.76, 0.2), (0.0, 0.16)], 48, glaze)
cof = lathe('coffee', [(0.0, 1.45), (0.765, 1.45), (0.765, 1.47), (0.0, 1.47)], 48, coffee)
handle = tube('handle', [(0.8, 0, 1.6), (1.35, 0, 1.55), (1.45, 0, 1.0), (1.3, 0, 0.5), (0.8, 0, 0.45)], 0.13, glaze, res=12)
mug = join([mug_body, cof, handle], 'mug')
place(mug, (12.5, 6.8, 0.0), rz=130)
props.append(mug)

# papers: a typed letter on the blotter with the red stamp, a stack of files on the right
paper_m = mat('Paper', color=(0.78, 0.76, 0.70), rough=0.8)
nt, b = nodes(paper_m)
uvp = nt.nodes.new('ShaderNodeUVMap')
uvp.uv_map = 'page'
sep = nt.nodes.new('ShaderNodeSeparateXYZ')
nt.links.new(uvp.outputs['UV'], sep.inputs['Vector'])
row = M(nt, 'FRACT', M(nt, 'MULTIPLY', sep.outputs['Y'], 46.0))
in_row = M(nt, 'MULTIPLY', M(nt, 'GREATER_THAN', row, 0.35), M(nt, 'LESS_THAN', row, 0.75))
words = N(nt, 'ShaderNodeTexNoise', Scale=40.0, Detail=1.0)
wmap = nt.nodes.new('ShaderNodeMapping')
wmap.inputs['Scale'].default_value = (1.0, 46.0, 1.0)
nt.links.new(uvp.outputs['UV'], wmap.inputs['Vector'])
flo = nt.nodes.new('ShaderNodeVectorMath')
flo.operation = 'FLOOR'
nt.links.new(wmap.outputs['Vector'], flo.inputs[0])
wsc = nt.nodes.new('ShaderNodeMapping')
wsc.inputs['Scale'].default_value = (18.0, 1.0, 1.0)
nt.links.new(uvp.outputs['UV'], wsc.inputs['Vector'])
wadd = nt.nodes.new('ShaderNodeVectorMath')
wadd.operation = 'ADD'
nt.links.new(wsc.outputs['Vector'], wadd.inputs[0])
nt.links.new(flo.outputs[0], wadd.inputs[1])
nt.links.new(wadd.outputs[0], words.inputs['Vector'])
is_word = M(nt, 'GREATER_THAN', words.outputs['Fac'], 0.42)
margin = M(nt, 'MULTIPLY', M(nt, 'MULTIPLY', M(nt, 'GREATER_THAN', sep.outputs['X'], 0.12), M(nt, 'LESS_THAN', sep.outputs['X'], 0.88)),
           M(nt, 'MULTIPLY', M(nt, 'GREATER_THAN', sep.outputs['Y'], 0.1), M(nt, 'LESS_THAN', sep.outputs['Y'], 0.74)))
ink = M(nt, 'MULTIPLY', M(nt, 'MULTIPLY', in_row, is_word), margin)
pc = mixc(nt, ink, (0.78, 0.76, 0.70, 1), (0.06, 0.06, 0.08, 1))
nt.links.new(pc, b.inputs['Base Color'])


def sheet(name, w, h, loc, rz, curl=0.0, z0=0.0, segs=8, thick=0.02, m=None):
    """A sheet lying on something: its top (curled up along its width), its edges `thick` deep, no underside (the
    underside of a sheet lying down is never seen, and baked it is black: with the material shown on both sides, a black
    underside a hair under the top wins the depth test from some distances and the sheet goes black)."""
    bm = bmesh.new()
    g = bm.loops.layers.uv.new('page')
    grid = [[bm.verts.new((-w / 2 + w * i / segs, -h / 2 + h * j / segs, z0 + curl * ((i / segs - 0.5) * 2) ** 2))
             for i in range(segs + 1)] for j in range(segs + 1)]
    for j in range(segs):
        for i in range(segs):
            f = bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
            for l, (di, dj) in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
                l[g].uv = ((i + di) / segs, (j + dj) / segs)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = obj(name, me)
    me.materials.append(m or paper_m)
    o.modifiers.new('thick', 'SOLIDIFY').thickness = thick
    apply_mods(o)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.normal_update()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -0.5], context='FACES')
    bm.to_mesh(o.data)
    bm.free()
    o = place(o, loc, rz)
    o['rect'] = (loc[0], loc[1], w, h, rz)
    return o


def cull_under(o, covers, margin):
    """Delete the top of a sheet where other sheets lying on it hide it (each corner of a face at least `margin` inside
    one of them): baked, those parts are black, and nothing is gained by keeping them."""
    def inside(p, rect):
        cx, cy, w, h, rz = rect
        c, s = math.cos(math.radians(-rz)), math.sin(math.radians(-rz))
        dx, dy = p.x - cx, p.y - cy
        return abs(dx * c - dy * s) < w / 2 - margin and abs(dx * s + dy * c) < h / 2 - margin
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.normal_update()
    hid =[f for f in bm.faces if f.normal.z > 0.5 and all(any(inside(v.co, r) for r in covers) for v in f.verts)]
    bmesh.ops.delete(bm, geom=hid, context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(o.data)
    bm.free()
    print('CULL', o.name, len(hid), 'hidden faces')


# Heights: every surface that lies over another is at least GAP above it, so the two never fight for the same pixels
# from where the camera can be (5 to 40 m away, often low and grazing).
GAP = 0.025
A4 = (4.2, 5.94)
under_ = sheet('letter2', *A4, (-2.1, 1.0, BLOT[2] + GAP), rz=4, curl=0.01, segs=24)
LETTER_Z, LETTER_CURL = BLOT[2] + GAP + 0.01 + GAP, 0.05
letter = sheet('letter', *A4, (-2.6, 1.4, LETTER_Z), rz=-9, curl=LETTER_CURL)
cull_under(under_, [letter['rect']], 0.06)
lx_, ly_, lw_, _, lrz = letter['rect']
c_, s_ = math.cos(math.radians(lrz)), math.sin(math.radians(lrz))


def ink(name, body, size, at, rz, m, local=False, align='CENTER'):
    """Text laid on the letter: it follows the letter's curl, GAP over it, with no underside. at: a point of the desk, or
    (local) of the sheet, x across it, y up the page (the far edge is the top, as read from the player's side)."""
    t_ = bpy.data.curves.new(name, 'FONT')
    t_.body = body
    t_.size = size
    t_.extrude = 0.004
    t_.align_x = align
    t_.align_y = 'CENTER'
    o_ = obj(name, t_)
    select([o_])
    bpy.ops.object.convert(target='MESH')
    o_ = bpy.context.view_layer.objects.active
    o_.data.materials.clear()
    o_.data.materials.append(m)
    if local:
        at = (lx_ + at[0] * c_ - at[1] * s_, ly_ + at[0] * s_ + at[1] * c_)
        rz = lrz + rz
    place(o_, (at[0], at[1], 0.0), rz=rz)
    for v in o_.data.vertices:
        u_ = ((v.co.x - lx_) * c_ + (v.co.y - ly_) * s_) / (lw_ / 2)
        v.co.z += LETTER_Z + LETTER_CURL * u_ * u_ + GAP
    bm = bmesh.new()
    bm.from_mesh(o_.data)
    bm.normal_update()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -0.5], context='FACES')
    bm.to_mesh(o_.data)
    bm.free()
    return o_


# a raise request: typed heading and addressee over the typed lines, his red stamp across it
type_ink = mat('TypeInk', color=(0.05, 0.05, 0.06), rough=0.6)
inks = [ink('stamp', 'DENIED', 0.9, (-2.3, 0.0), -9 + 14, mat('StampInk', color=(0.55, 0.02, 0.02), rough=0.7)),
        ink('heading', 'RAISE REQUEST', 0.36, (0.0, 2.25), 0, type_ink, local=True),
        ink('addressee', 'To: The Boss       From: You', 0.17, (-1.6, 1.72), 0, type_ink, local=True, align='LEFT')]
# the stack of files on the right: a manila folder on the desk, twelve sheets on it, each GAP over the one below, its
# edges reaching down to it; what the sheets above hide is not kept
folder_m = mat('Manila', color=(0.55, 0.40, 0.20), rough=0.75)
FOLDER_T = 0.04
folder = sheet('folder', 4.9, 6.6, (17.5, -6.0, FOLDER_T), rz=6, segs=16, thick=FOLDER_T, m=folder_m)
stack = []
for i in range(12):
    stack.append(sheet('file', *A4, (17.5 + rng.uniform(-0.15, 0.15), -6.0 + rng.uniform(-0.15, 0.15), FOLDER_T + GAP * (i + 1)),
                       rz=8 + rng.uniform(-5, 5), segs=16, thick=GAP))
for i, s in enumerate([folder, *stack]):
    cull_under(s, [q['rect'] for q in stack[i:]], 0.06)
papers = join([letter, under_, *inks, *stack, folder], 'papers')
props.append(papers)
made['props']['props'] = props
made['cigar']['cigar'] = [cigar]

# ───────────────────────── the dark beyond ─────────────────────────
# far to the right, at the giant's floor: the elevator, its brass floor dial glowing; nothing else is lit out there
steel = mat('Steel', color=(0.35, 0.35, 0.37), rough=0.35, metal=1.0)
dial_glow = mat('DialGlow', color=(0.1, 0.05, 0.0), rough=0.5, emit=(1.0, 0.42, 0.08), strength=0.35)
FLOOR = -20.0
EX, EY = 78.0, 46.0
# (its doors and its lit cab are tools/blender/build_elevator.py's: the scene opens them at the end)
frame_ = frame_moulding('elevframe', 20.4, 43.0, [(0.0, 0.0), (0.6, 0.3), (1.2, 0.5), (1.6, 0.5)], brass('FrameBrass', dark=0.2))
frame_.rotation_euler = (math.radians(90), 0, 0)
frame_.location = (EX, EY - 0.3, FLOOR + 21.5)
select([frame_])
bpy.ops.object.transform_apply(location=True, rotation=True)
dial_face = lathe('floordial', [(0.0, 0.0), (3.2, 0.0), (3.4, 0.2), (3.2, 0.4), (0.0, 0.4)], 48, dial_glow)
dial_face.rotation_euler = (math.radians(90), 0, 0)
dial_face.location = (EX, EY - 0.8, FLOOR + 48.0)
select([dial_face])
bpy.ops.object.transform_apply(location=True, rotation=True)
made['far']['far'] = [frame_, dial_face]


# ───────────────────────── light ─────────────────────────
def light(kind, name, loc, energy, color, size=0.5, aim=None, spot=None, blend=0.5):
    L = bpy.data.lights.new(name, kind)
    L.energy = energy
    L.color = color
    if kind == 'AREA':
        L.size = size
    else:
        L.shadow_soft_size = size
    if kind == 'SPOT':
        L.spot_size = math.radians(spot)
        L.spot_blend = blend
    o = obj(name, L)
    o.location = loc
    if aim is not None:
        o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o


K = float(os.environ.get('LAMP', 1.0))
# the shade throws a pool: a spot from the bulb onto the desk, soft at its edge; a dimmer bare bulb for the shade's
# inside, the glass and what is close
light('SPOT', 'pool', BULB_AT, 70000 * K, stage.LAMP_COLOR, size=0.6, aim=stage.LAMP_AIM, spot=76, blend=0.75)
light('POINT', 'bulb', BULB_AT, 1500 * K, stage.LAMP_COLOR, size=0.3)
# his fire, from behind the desk's far edge: a warm breath on the back of the desk and on the things there
F = float(os.environ.get('FIRE', 1.0))
for e in (stage.EYE_P, stage.EYE_N):
    light('POINT', 'fire', stage.boss_to_set(e), 9000 * F, stage.FIRE_COLOR, size=1.5)
# the floor dial's own glow on the elevator's doors
light('POINT', 'dial', (EX, EY - 3.0, FLOOR + 48.0), 600, (1.0, 0.55, 0.2), size=1.0)
world = bpy.data.worlds.new('w')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (0.0008, 0.001, 0.0016, 1)
scene.world = world
stage.use_gpu(scene)
scene.cycles.max_bounces = 6

if os.environ.get('PREVIEW'):
    cam = bpy.data.cameras.new('cam')
    cam.lens = float(os.environ.get('LENS', 18))
    co = obj('cam', cam)
    co.location = Vector([float(v) for v in os.environ.get('CAM', '0,-16,5.5').split(',')])
    co.rotation_euler = (Vector([float(v) for v in os.environ.get('LOOK', '0,10,8').split(',')]) - co.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = co
    scene.render.resolution_x, scene.render.resolution_y = 1280, 680
    scene.cycles.samples = int(os.environ.get('PSAMPLES', 64))
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = 'AgX'
    scene.render.filepath = os.path.join(DESIGN, 'set-preview.png')
    bpy.ops.render.render(write_still=True)
    print('PREVIEW', scene.render.filepath)
    raise SystemExit


# ───────────────────────── bake: light into pictures ─────────────────────────
def bake_piece(objs, name, res, how='smart'):
    """Join a piece, give it its own UVs, bake its light (Cycles), keep it as an emissive picture on a black base."""
    o = join(objs, name) if len(objs) > 1 else objs[0]
    o.name = name
    me = o.data
    # faces nobody sees (the undersides resting on the desk) get no room in the picture
    bm = bmesh.new()
    bm.from_mesh(me)
    under = [f for f in bm.faces if f.normal.z < -0.9 and f.calc_center_median().z < 0.2]
    bmesh.ops.delete(bm, geom=under, context='FACES')
    bm.to_mesh(me)
    bm.free()
    uvb = me.uv_layers.new(name='bake')
    me.uv_layers.active = uvb
    for u in me.uv_layers:
        u.active_render = u.name == ('grain' if 'grain' in me.uv_layers else 'bake')
    select([o])
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    if how == 'top':  # a half of the desk's top, flat: straight down onto the square
        bpy.ops.object.mode_set(mode='OBJECT')
        uvb = me.uv_layers['bake']  # (the old reference dies with the mode switch)
        xs = [v.co.x for v in me.vertices]
        ys = [v.co.y for v in me.vertices]
        x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
        for l in me.loops:
            c = me.vertices[l.vertex_index].co
            uvb.data[l.index].uv = ((c.x - x0) / (x1 - x0), (c.y - y0) / (y1 - y0))
    else:
        bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.003, scale_to_bounds=False)
        bpy.ops.uv.select_all(action='SELECT')
        bpy.ops.uv.pack_islands(rotate=True, margin=0.003, shape_method='CONCAVE')
        bpy.ops.object.mode_set(mode='OBJECT')
    a = stage.bake_light(o, res, samples=SAMPLES, light_div=4 if name in ('topL', 'topR', 'body') else 2,
                         cache=os.path.join(ROOT, 'art-src', 'bake-cache', f'set-{name}.npz'),
                         gloss_weight=0.0 if how == 'top' else 1.0)
    if how == 'top':  # the lacquer's sheen, as seen from where the player stands (sheen_from_view, below)
        a = a + sheen_on_top(o, res)
    a = a.astype(np.float32)
    disp = stage.film(a, EXPOSURE)
    if os.environ.get('DUMP'):
        stage.write_image(os.path.join(DESIGN, f'set-bake-{name}.png'), disp)
    out = stage.for_explorer(disp)
    pic = stage.image_from(name + '-lit', out, 'JPEG')
    m = bpy.data.materials.new(name + '-lit')
    m.use_nodes = True
    b_ = m.node_tree.nodes['Principled BSDF']
    b_.inputs['Base Color'].default_value = (0, 0, 0, 1)
    b_.inputs['Roughness'].default_value = 0.3
    t = m.node_tree.nodes.new('ShaderNodeTexImage')
    t.image = pic
    uvn = m.node_tree.nodes.new('ShaderNodeUVMap')
    uvn.uv_map = 'bake'
    m.node_tree.links.new(uvn.outputs['UV'], t.inputs['Vector'])
    m.node_tree.links.new(t.outputs['Color'], b_.inputs['Emission Color'])
    b_.inputs['Emission Strength'].default_value = 1.0
    print('BAKED', name, res, 'mean display', np.round(disp.reshape(-1, 3).mean(0), 3))
    return o, m


SHEEN_CAM = (0.0, -17.0, 6.5)
SHEEN_LOOK = (0.0, 5.0, 0.0)
SHEEN_W, SHEEN_H, SHEEN_LENS = 2000, 1000, 13.0
_sheen = {}


def sheen_from_view():
    """The desk's lacquer catches the lamp: its reflection depends on where it is seen from, which a bake cannot know.
    So the reflections (Cycles' glossy passes) are rendered once from where the player usually stands, and laid onto
    the top's picture through that camera (sheen_on_top). From elsewhere on the desk the streak sits a little off, as a
    soft one does not show."""
    if 'img' in _sheen:
        return _sheen['img']
    cache = os.path.join(ROOT, 'art-src', 'bake-cache', 'set-sheen.npy')
    if os.environ.get('REUSE') and os.path.exists(cache):
        _sheen['img'] = np.load(cache).astype(np.float32)
        return _sheen['img']
    cam = bpy.data.cameras.new('sheencam')
    cam.lens = SHEEN_LENS
    cam.sensor_fit = 'HORIZONTAL'
    co = obj('sheencam', cam)
    co.location = SHEEN_CAM
    co.rotation_euler = (Vector(SHEEN_LOOK) - Vector(SHEEN_CAM)).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = co
    scene.render.resolution_x, scene.render.resolution_y = SHEEN_W, SHEEN_H
    scene.render.resolution_percentage = 100
    scene.cycles.samples = int(os.environ.get('SHEEN_SAMPLES', 128))
    scene.cycles.use_denoising = True
    vl = bpy.context.view_layer
    vl.use_pass_glossy_direct = vl.use_pass_glossy_indirect = vl.use_pass_glossy_color = True
    scene.use_nodes = True
    tree = scene.node_tree
    for n in list(tree.nodes):
        tree.nodes.remove(n)
    rl = tree.nodes.new('CompositorNodeRLayers')
    add = tree.nodes.new('CompositorNodeMixRGB')
    add.blend_type = 'ADD'
    mul = tree.nodes.new('CompositorNodeMixRGB')
    mul.blend_type = 'MULTIPLY'
    comp = tree.nodes.new('CompositorNodeComposite')
    tree.links.new(rl.outputs['GlossDir'], add.inputs[1])
    tree.links.new(rl.outputs['GlossInd'], add.inputs[2])
    tree.links.new(add.outputs[0], mul.inputs[1])
    tree.links.new(rl.outputs['GlossCol'], mul.inputs[2])
    tree.links.new(mul.outputs[0], comp.inputs['Image'])
    scene.view_settings.view_transform = 'Standard'
    scene.render.image_settings.file_format = 'OPEN_EXR'
    scene.render.image_settings.color_depth = '32'
    path = os.path.join(ROOT, 'art-src', 'bake-cache', 'set-sheen.exr')
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(path)
    a = np.array(im.pixels[:], dtype=np.float32).reshape(SHEEN_H, SHEEN_W, 4)[::-1, :, :3]
    bpy.data.images.remove(im)
    scene.use_nodes = False
    np.save(cache, a.astype(np.float16))
    _sheen['img'] = a
    print('SHEEN rendered', np.round(a.reshape(-1, 3).mean(0), 4))
    return a


def sheen_on_top(o, res):
    # softened (a lacquer under a big shade gives a broad glow, not a needle of light) and held back a little
    img = stage._blur(sheen_from_view(), 5.0) * 0.6
    xs = [v.co.x for v in o.data.vertices]
    ys = [v.co.y for v in o.data.vertices]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    rows, cols = np.mgrid[0:res, 0:res].astype(np.float32)
    px = x0 + (cols + 0.5) / res * (x1 - x0)
    py = y1 - (rows + 0.5) / res * (y1 - y0)      # top row first: the far edge
    M = (Vector(SHEEN_LOOK) - Vector(SHEEN_CAM)).to_track_quat('-Z', 'Y').to_matrix()
    R = np.array(M).T                               # world -> camera
    d = np.stack([px - SHEEN_CAM[0], py - SHEEN_CAM[1], np.full_like(px, -SHEEN_CAM[2])], -1)
    c = d @ R.T
    depth = -c[..., 2]
    f = SHEEN_LENS / 36.0
    u = 0.5 + c[..., 0] / np.maximum(depth, 1e-3) * f
    v = 0.5 + c[..., 1] / np.maximum(depth, 1e-3) * f * SHEEN_W / SHEEN_H
    inside = (depth > 0) & (u >= 0) & (u < 1) & (v >= 0) & (v < 1)
    ci = np.clip((u * SHEEN_W).astype(int), 0, SHEEN_W - 1)
    ri = np.clip(((1 - v) * SHEEN_H).astype(int), 0, SHEEN_H - 1)
    out = img[ri, ci] * inside[..., None]
    # fade toward the frame's edges, where the view would have missed it anyway
    edge = np.clip(np.minimum.reduce([u, 1 - u, v, 1 - v]) / 0.06, 0, 1)
    return out * edge[..., None]


baked = {}
sizes = {'topL': RES, 'topR': RES, 'body': RES, 'blotter': RES, 'lamp': RES, 'props': RES, 'cigar': RES // 4, 'far': RES // 2}
for group, pieces in made.items():
    if group not in ONLY:
        continue
    for name, objs in pieces.items():
        baked[name] = bake_piece(objs, name, sizes[name], 'top' if name.startswith('top') else 'smart')
# swap the materials only after every bake, so each bake still sees the others in their true colours
for name, (o, m) in baked.items():
    me = o.data
    me.materials.clear()
    me.materials.append(m)
    for p in me.polygons:
        p.material_index = 0
    for n in [u.name for u in me.uv_layers if u.name != 'bake']:
        me.uv_layers.remove(me.uv_layers[n])
for group, pieces in made.items():
    if group not in ONLY:
        continue
    objs = [baked[n][0] for n in pieces]
    select(objs)
    path = os.path.join(MODELS, f'set-{group}.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True,
                              export_image_format='AUTO', export_jpeg_quality=92, export_materials='EXPORT')
    stage.jpeg(path)
    print('EXPORTED', path, os.path.getsize(path), sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons), 'triangles')
