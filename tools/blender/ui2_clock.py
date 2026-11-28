# The clock: not a clock on the wall, a sliver of a giant dial looming at the edge of the screen. Only the stretch from
# XI to XII exists (11:55 to midnight); black enamel, bone numerals and minute marks, a blackened-brass bezel, deco rays.
#   clock-dial      : the sliver, cold
#   clock-dial-hot  : the same, his fire creeping into the rays and XII (cross-faded in as midnight nears)
#   clock-hand-NN   : the minute hand alone at 11:55 + NN*10 s (31 frames, NN = 0..30)
#   blender --background --python tools/blender/ui2_clock.py -- <out_dir>
import bpy, sys, os, math, json
sys.path.append(os.path.dirname(__file__))
import ui2_common as C

OUT = sys.argv[sys.argv.index('--') + 1]
FONT = C.font_path()
R_OUT, R_IN = 10.0, 7.4
A0, A1 = -37.0, 9.0  # degrees from 12 o'clock (clockwise positive)
UNIT = 100
# camera frame around the sliver
FX0, FX1 = R_OUT * math.sin(math.radians(A0)) - 0.35, R_OUT * math.sin(math.radians(A1)) + 0.45
FY0, FY1 = R_IN * math.cos(math.radians(A0)) - 0.9, R_OUT + 0.45
W, H = int((FX1 - FX0) * UNIT), int((FY1 - FY0) * UNIT)


def polar(r, a_deg):
    a = math.radians(a_deg)
    return (r * math.sin(a), r * math.cos(a))


def sector(name, r0, r1, a0, a1, z0, z1, mat, steps=80, bevel=0.03):
    import bmesh
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    pts = [polar(r1, a0 + (a1 - a0) * i / steps) for i in range(steps + 1)] + \
          [polar(r0, a1 - (a1 - a0) * i / steps) for i in range(steps + 1)]
    vs = [bm.verts.new((x, y, z0)) for x, y in pts]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]:
        v.co.z = z1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    C.link(ob)
    if bevel:
        C.bevel_mod(ob, bevel, 3)
    ob.data.materials.append(mat)
    return ob


def tick(r0, r1, a, wdt, mat, z=0.06):
    x0, y0 = polar(r0, a)
    x1, y1 = polar(r1, a)
    ob = C.box('tick', ((r1 - r0), wdt, 0.05), ((x0 + x1) / 2, (y0 + y1) / 2, z), mat, 0.008)
    ob.rotation_euler.z = math.radians(90 - a)
    return ob


def base(hot):
    sc = C.reset(W, H, samples=64)
    C.env_world(top=(1.0, 0.86, 0.64), bottom=(1.0, 0.3, 0.06), side=(0.35, 0.6, 0.4), k_top=1.1, k_bottom=0.6, k_side=0.4,
                front=(0.9, 0.78, 0.6), k_front=0.12)
    C.ortho_camera(max(W, H) / UNIT, loc=((FX0 + FX1) / 2, (FY0 + FY1) / 2, 30))
    C.strip_lights(y_top=16, y_bot=0, z=8, length=30, p_top=300, p_bot=90)
    C.area('lamp', (-8, 12, 6), (math.radians(-30), math.radians(-40), 0), 6, (0.6, 1.0, 0.7), 260)
    return sc


def dial(hot):
    base(hot)
    enamel = C.enamel('enamel', (0.008, 0.008, 0.009))
    brass = C.brass('brass', black=0.5, rough=0.2)
    bone = C.bone('bone')
    sector('band', R_IN, R_OUT, A0, A1, -0.1, 0.0, enamel, bevel=0.0)
    # bezels: a heavy outer rim, a fine inner one, both stepped
    sector('rimO', R_OUT, R_OUT + 0.28, A0 - 0.6, A1 + 0.6, -0.1, 0.14, brass, bevel=0.05)
    sector('rimO2', R_OUT - 0.05, R_OUT + 0.06, A0, A1, 0.0, 0.05, brass, bevel=0.015)
    sector('rimI', R_IN - 0.16, R_IN, A0 - 0.6, A1 + 0.6, -0.1, 0.09, brass, bevel=0.035)
    # deco rays behind XII (they catch his fire near midnight)
    ray = C.ember('rayhot', 2.5, (1, 1, 1), 5.0, 0.0) if hot else C.brass('ray', black=0.7, rough=0.3)
    for k in range(-6, 7):
        a = k * 2.6
        if A0 < a < A1:
            tick(R_IN + 0.12, R_IN + 0.5 + 0.55 * (1 - abs(k) / 6), a, 0.04, ray, z=0.01)
    # minute marks (bone), and finer marks for every ten seconds
    for m in range(-6, 2):
        a = m * 6
        if A0 < a < A1:
            tick(R_OUT - 0.62, R_OUT - 0.08, a, 0.09, bone)
            for s in range(1, 6):
                aa = a + s
                if A0 < aa < A1:
                    tick(R_OUT - 0.3, R_OUT - 0.08, aa, 0.035, bone)
    # numerals XI and XII, set upright along the band
    font = bpy.data.fonts.load(FONT)
    num_hot = C.hot_metal('numhot', 1500, 4.0, 0.3)
    for txt, a in (('XI', -30), ('XII', 0)):
        cu = bpy.data.curves.new(txt, 'FONT')
        cu.font = font
        cu.body = txt
        cu.size = 1.25
        cu.align_x = 'CENTER'
        cu.align_y = 'CENTER'
        cu.extrude = 0.03
        cu.bevel_depth = 0.012
        ob = bpy.data.objects.new(txt, cu)
        C.link(ob)
        x, y = polar(R_OUT - 1.55, a)
        ob.location = (x, y, 0.02)
        ob.rotation_euler.z = -math.radians(a)
        cu.materials.append(num_hot if (hot and txt == 'XII') else bone)
    C.render(os.path.join(OUT, 'clock-dial%s.png' % ('-hot' if hot else '')))


def hand(n):
    base(False)
    steel = C.brass('steel', black=0.6, rough=0.18)
    edge = C.brass('edge', black=0.3, rough=0.15)
    a = -30 + n  # one degree per ten seconds
    # the blade: a long tapering spear, a brass edge inlaid; drawn along +Y then turned
    import bmesh
    pts = [(0, 9.8), (0.22, 9.05), (0.09, 8.8), (0.15, 6.5), (0.18, 4.0), (-0.18, 4.0), (-0.15, 6.5), (-0.09, 8.8), (-0.22, 9.05)]
    for nm, scale, mat, z in (('blade', 1.0, steel, 0.25), ('inlay', 0.45, edge, 0.3)):
        me = bpy.data.meshes.new(nm)
        bm = bmesh.new()
        vs = [bm.verts.new((x * scale, y if nm == 'blade' else 4.2 + (y - 4.0) * 0.96, z)) for x, y in pts]
        f = bm.faces.new(vs)
        ext = bmesh.ops.extrude_face_region(bm, geom=[f])
        for v in [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]:
            v.co.z += 0.06
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new(nm, me)
        C.link(ob)
        C.bevel_mod(ob, 0.02, 2)
        ob.data.materials.append(mat)
        ob.rotation_euler.z = -math.radians(a)
    C.render(os.path.join(OUT, 'clock-hand-%02d.png' % n))


os.makedirs(OUT, exist_ok=True)
argv = sys.argv[sys.argv.index('--') + 2:]
if 'dial' in argv or not argv:
    dial(False)
    dial(True)
if 'hands' in argv or not argv:
    for n in range(31):
        hand(n)
json.dump({'w': W, 'h': H, 'fx0': FX0, 'fy1': FY1, 'unit': UNIT, 'r_out': R_OUT}, open(os.path.join(OUT, 'clock.json'), 'w'))
