# Your life: three hearts of pressed, faceted green lamp glass, each set in a thin blackened-brass bezel with the
# lamp's warm light behind it - the only light in the room that is not his. A blow flares it, a crack runs down it,
# the two halves of glass drop out of the bezel and the light goes out; the empty bezel stays.
# Renders a flipbook: frame 0 = whole and lit ... frame 8 = the empty bezel left in its place.
#   blender --background --python tools/blender/ui2_hearts.py -- <out_dir>
import bpy, bmesh, sys, os, math
sys.path.append(os.path.dirname(__file__))
import ui2_common as C

OUT = sys.argv[sys.argv.index('--') + 1]
SIZE = 320  # render px per frame (the sheet is downsampled 2x)
N = 36  # facets around the heart


def outline(n=N):
    """a heart outline resampled evenly along its length, about 1.7 wide, centred"""
    dense = []
    for i in range(720):
        t = 2 * math.pi * i / 720
        x = 16 * math.sin(t) ** 3
        y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        dense.append((x / 19.0, (y + 2.0) / 19.0))
    seg = [math.dist(dense[i], dense[(i + 1) % len(dense)]) for i in range(len(dense))]
    total = sum(seg)
    out, acc, j = [], 0.0, 0
    for k in range(n):
        target = total * k / n
        while acc + seg[j] < target:
            acc += seg[j]
            j += 1
        f = (target - acc) / seg[j]
        a, b = dense[j], dense[(j + 1) % len(dense)]
        out.append((a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f))
    return out


CENTRE = (0.0, 0.05)


def scaled(p, k):
    return (CENTRE[0] + (p[0] - CENTRE[0]) * k, CENTRE[1] + (p[1] - CENTRE[1]) * k)


def offset(pts, d):
    """push a closed outline outward by d along its averaged normals"""
    n = len(pts)
    res = []
    for i in range(n):
        a, b, c = pts[i - 1], pts[i], pts[(i + 1) % n]
        tx, ty = c[0] - a[0], c[1] - a[1]
        l = math.hypot(tx, ty) or 1
        nx, ny = -ty / l, tx / l  # the outline runs clockwise from the notch: this points outward
        res.append((b[0] + nx * d, b[1] + ny * d))
    return res


def glass_mesh(name, pts):
    """pressed glass: a ring of facets rising to a low point in the middle, a flat back"""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    n = len(pts)
    outer = [bm.verts.new((x, y, 0.0)) for x, y in pts]
    mids = [scaled(((pts[i][0] + pts[(i + 1) % n][0]) / 2, (pts[i][1] + pts[(i + 1) % n][1]) / 2), 0.66) for i in range(n)]
    mid = [bm.verts.new((x, y, 0.13)) for x, y in mids]
    inner = [bm.verts.new((*scaled(p, 0.33), 0.2)) for p in pts]
    apex = bm.verts.new((CENTRE[0], CENTRE[1], 0.23))
    back = [bm.verts.new((x, y, -0.07)) for x, y in pts]
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((outer[i], outer[j], mid[i]))
        bm.faces.new((outer[j], mid[j], mid[i]))
        bm.faces.new((mid[i], mid[j], inner[j]))
        bm.faces.new((mid[i], inner[j], inner[i]))
        bm.faces.new((inner[i], inner[j], apex))
        bm.faces.new((outer[j], outer[i], back[i], back[j]))
    edges = [bm.edges.get((back[i], back[(i + 1) % n])) for i in range(n)]
    bmesh.ops.triangle_fill(bm, edges=edges, use_beauty=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    C.link(ob)
    return ob


def flat_shape(name, pts, z, mat):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, z)) for x, y in pts]
    edges = [bm.edges.new((vs[i], vs[(i + 1) % len(vs)])) for i in range(len(vs))]
    bmesh.ops.triangle_fill(bm, edges=edges, use_beauty=True)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    C.link(ob)
    ob.data.materials.append(mat)
    return ob


def bezel(pts, mat):
    """a thin blackened-brass frame round the glass, its lip just over the glass's edge"""
    me = bpy.data.meshes.new('bezel')
    bm = bmesh.new()
    inner = offset(pts, -0.035)
    outer = offset(pts, 0.075)
    n = len(pts)
    top_i = [bm.verts.new((x, y, 0.07)) for x, y in inner]
    top_o = [bm.verts.new((x, y, 0.04)) for x, y in outer]
    bot_i = [bm.verts.new((x, y, -0.1)) for x, y in inner]
    bot_o = [bm.verts.new((x, y, -0.1)) for x, y in outer]
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((top_i[i], top_i[j], top_o[j], top_o[i]))
        bm.faces.new((top_o[i], top_o[j], bot_o[j], bot_o[i]))
        bm.faces.new((bot_i[j], bot_i[i], top_i[i], top_i[j]))
        bm.faces.new((bot_o[i], bot_o[j], bot_i[j], bot_i[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new('bezel', me)
    C.link(ob)
    C.bevel_mod(ob, 0.012, 2)
    ob.data.materials.append(mat)
    return ob


CRACK = [(0.0, 0.62), (0.0, 0.36), (0.07, 0.22), (-0.05, 0.06), (0.08, -0.1), (-0.04, -0.3), (0.04, -0.5), (0.0, -0.7), (0.0, -1.0)]


def cutter(side):
    far = 3.0 * side
    pts = list(CRACK) + [(far, -1.0), (far, 0.62)]
    if side < 0:
        pts = list(reversed(pts))
    me = bpy.data.meshes.new('cut')
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, -2)) for x, y in pts]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]:
        v.co.z += 4
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new('cut', me)
    C.link(ob)
    ob.hide_render = True
    return ob


def glow_disc(strength):
    """the lamp's warm light behind the glass: a hot core fading to the edges, so the facets have something to bend"""
    mat = bpy.data.materials.new('warm')
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    grad = nt.nodes.new('ShaderNodeTexGradient')
    grad.gradient_type = 'SPHERICAL'
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (1.05, 1.05, 1.0)
    mp.inputs['Location'].default_value = (0.0, -0.05, 0.0)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    nt.links.new(mp.outputs[0], grad.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (0.05, 0.03, 0.01, 1)
    ramp.color_ramp.elements[1].position = 0.85
    ramp.color_ramp.elements[1].color = (1.0, 0.82, 0.48, 1)
    nt.links.new(grad.outputs['Color'], ramp.inputs[0])
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = strength
    nt.links.new(ramp.outputs[0], em.inputs['Color'])
    nt.links.new(em.outputs[0], out.inputs[0])
    return mat


def lamp_glass():
    mat = bpy.data.materials.new('lampglass')
    mat.use_nodes = True
    b = mat.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.1, 0.52, 0.22, 1)
    b.inputs['Transmission Weight'].default_value = 1.0
    b.inputs['Roughness'].default_value = 0.04
    b.inputs['IOR'].default_value = 1.52
    return mat


def frame(path, flare, crack, apart, drop, spin, light):
    sc = C.reset(SIZE, SIZE, samples=96)
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'
    C.env_world(top=(0.86, 1.0, 0.9), bottom=(0.55, 0.32, 0.15), side=(0.5, 0.75, 0.56), k_top=1.7, k_bottom=0.5, k_side=1.0,
                front=(0.9, 0.95, 0.85), k_front=0.15)
    C.ortho_camera(2.3, loc=(0, -0.05, 10))
    pts = outline()
    brass = C.brass('bezel', black=0.9, rough=0.4)
    bezel(pts, brass)
    # the lamp's warm light behind the glass (dark when the light is out)
    warm = glow_disc(1.4 * light * (1 + flare)) if light > 0 else C.enamel('dark', (0.01, 0.012, 0.01))
    flat_shape('backlight', offset(pts, -0.02), -0.09, warm)
    glass = lamp_glass()
    if apart <= 0 and crack <= 0:
        g = glass_mesh('glass', pts)
        g.data.materials.append(glass)
    elif apart < 9:
        for side in (-1, 1):
            g = glass_mesh('half%d' % side, pts)
            m = g.modifiers.new('b', 'BOOLEAN')
            m.operation = 'INTERSECT'
            cut = cutter(side)
            m.object = cut
            m.solver = 'EXACT'
            bpy.context.view_layer.objects.active = g
            bpy.ops.object.modifier_apply(modifier='b')
            bpy.data.objects.remove(cut)
            g.data.materials.append(glass)
            g.location = (side * apart, -drop, 0.12 * min(1, apart * 4))
            g.rotation_euler = (0.0, side * spin * 0.6, -side * spin)
    if crack > 0:
        cu = bpy.data.curves.new('crack', 'CURVE')
        cu.dimensions = '3D'
        cu.bevel_depth = 0.008
        sp = cu.splines.new('POLY')
        pts_c = CRACK[1:-1]
        sp.points.add(len(pts_c) - 1)
        for p, (x, y) in zip(sp.points, pts_c):
            p.co = (x, y, 0.235 - 0.1 * abs(y), 1)
        ob = bpy.data.objects.new('crack', cu)
        C.link(ob)
        cu.materials.append(C.emissive('crackl', (1.0, 0.95, 0.8), 14 * crack))
    C.area('key', (-2, 3, 5), (math.radians(-30), math.radians(-20), 0), 2.5, (0.95, 1.0, 0.92), 140)
    C.area('fire', (1.6, -3, 2.5), (math.radians(48), math.radians(15), 0), 3, (1.0, 0.35, 0.08), 45)
    C.render(path)


# (flare, crack glow, apart, drop, spin, light)
FRAMES = [
    (0.0, 0.0, 0.0, 0.0, 0.0, 1.0),    # whole and lit
    (1.2, 0.0, 0.0, 0.0, 0.0, 1.0),    # the blow: it flares
    (0.6, 1.0, 0.0, 0.0, 0.0, 0.9),    # a crack runs down it
    (0.2, 0.7, 0.03, 0.02, 0.04, 0.6),
    (0.0, 0.3, 0.1, 0.12, 0.14, 0.3),  # the halves come out of the bezel
    (0.0, 0.0, 0.2, 0.4, 0.3, 0.1),
    (0.0, 0.0, 0.3, 0.85, 0.45, 0.0),
    (0.0, 0.0, 99, 0.0, 0.0, 0.0),     # gone
    (0.0, 0.0, 99, 0.0, 0.0, 0.0),     # the empty bezel, held while the life is gone
]
os.makedirs(OUT, exist_ok=True)
for i, f in enumerate(FRAMES):
    frame(os.path.join(OUT, 'heart_%02d.png' % i), *f)
