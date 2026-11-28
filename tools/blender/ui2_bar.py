# His life: liquid fire held in a glass tube, an instrument mounted on a blackened-brass plate with an engraved scale,
# lathe-turned ferrules and finials at the ends and two collars that split it into his three phases. Rendered three
# times with identical geometry so the game can crop one over another:
#   bar-full  : the tube full of fire (it lights the brass around it)
#   bar-empty : burnt out, soot and a last red vein
#   bar-ghost : the fire just lost, cooling to a dull red (the "damage ghost")
#   blender --background --python tools/blender/ui2_bar.py -- <out_dir>
import bpy, sys, os, math, json
sys.path.append(os.path.dirname(__file__))
import ui2_common as C

OUT = sys.argv[sys.argv.index('--') + 1]
FONT = C.font_path()
W, H = 2048, 224
UNIT = 100  # px per blender unit (in x)
L = 17.0  # tube interior length
R = 0.19  # tube outer radius
COLLARS = [-L / 2 + L / 3, -L / 2 + 2 * L / 3]
TILT = math.radians(9)  # we look at it a little from above


def plate_mesh(mat):
    """an elongated octagon (deco chamfered corners), bevelled"""
    import bmesh
    hw, hh, ch = L / 2 + 0.55, 0.34, 0.2
    pts = [(-hw + ch, -hh), (hw - ch, -hh), (hw, -hh + ch), (hw, hh - ch), (hw - ch, hh), (-hw + ch, hh), (-hw, hh - ch), (-hw, -hh + ch)]
    me = bpy.data.meshes.new('plate')
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, -0.3)) for x, y in pts]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]:
        v.co.z -= 0.12
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new('plate', me)
    C.link(ob)
    C.bevel_mod(ob, 0.04, 3)
    ob.data.materials.append(mat)
    return ob


def scene(variant):
    sc = C.reset(W, H, samples=64)
    C.env_world(top=(1.0, 0.86, 0.64), bottom=(1.0, 0.3, 0.06), side=(0.3, 0.24, 0.2), k_top=0.9, k_bottom=0.5, k_side=0.2,
                front=(0.95, 0.76, 0.5), k_front=0.5)
    cam = C.ortho_camera(W / UNIT, loc=(0, 20 * math.sin(TILT), 20 * math.cos(TILT)), rot=(-TILT, 0, 0))
    brass = C.brass('brass', black=0.45, rough=0.16)
    dark = C.brass('blackened', black=0.97, rough=0.35, stripes=0.0)
    plate_mesh(dark)
    # rods above and below the tube (polished, round: they carry the highlight lines)
    for y in (0.205, -0.205):
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.026, depth=L + 0.3, location=(0, y, -0.05), rotation=(0, math.pi / 2, 0))
        rod = bpy.context.active_object
        C.smooth(rod)
        rod.data.materials.append(brass)
    # turned ferrules and finials at both ends
    for s in (-1, 1):
        x0 = s * (L / 2 - 0.05)
        prof = [(0.0, 0.0), (0.0, 0.25), (0.05, 0.27), (0.12, 0.27), (0.14, 0.235), (0.2, 0.235), (0.22, 0.27), (0.3, 0.27),
                (0.33, 0.22), (0.42, 0.2), (0.46, 0.16), (0.52, 0.16), (0.56, 0.12), (0.62, 0.11), (0.66, 0.135), (0.7, 0.135),
                (0.74, 0.09), (1.05, 0.045), (1.3, 0.0)]
        C.lathe('fer', [(x0 + s * a, r) for a, r in prof], brass, segs=64)
    # collars where one phase ends and the next begins: a bead between two fillets
    for x in COLLARS:
        prof = [(-0.13, 0.0), (-0.13, R + 0.035), (-0.1, R + 0.05), (-0.07, R + 0.05), (-0.05, R + 0.03), (-0.035, R + 0.03),
                (-0.02, R + 0.075), (0.02, R + 0.075), (0.035, R + 0.03), (0.05, R + 0.03), (0.07, R + 0.05), (0.1, R + 0.05),
                (0.13, R + 0.035), (0.13, 0.0)]
        C.lathe('col', [(x + a, r) for a, r in prof], brass, segs=64)
    # the glass tube, a thin shell
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=R, depth=L, location=(0, 0, 0), rotation=(0, math.pi / 2, 0))
    tube = bpy.context.active_object
    C.smooth(tube)
    so = tube.modifiers.new('sol', 'SOLIDIFY')
    so.thickness = 0.025
    tube.data.materials.append(C.glass('glass', (0.86, 0.97, 0.9), 0.03))
    # contents
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=R - 0.035, depth=L - 0.02, location=(0, 0, 0), rotation=(0, math.pi / 2, 0))
    core = bpy.context.active_object
    C.smooth(core)
    if variant == 'full':
        core.data.materials.append(C.liquid_fire('fire', 3.0, R - 0.035, 1.12))
    elif variant == 'ghost':
        core.data.materials.append(C.liquid_fire('cool', 1.0, R - 0.035, 0.55))
    else:
        core.data.materials.append(C.liquid_fire('soot', 0.22, R - 0.035, 0.28))
    C.strip_lights(y_top=5, y_bot=-5, z=7, length=40, p_top=420, p_bot=160)
    C.area('lamp', (9, 5, 6), (math.radians(-40), math.radians(35), 0), 5, (0.6, 1.0, 0.7), 140)
    C.render(os.path.join(OUT, 'bar-%s.png' % variant))


for v in ('full', 'empty', 'ghost'):
    scene(v)
json.dump({'w': W, 'h': H, 'x0': W / 2 - L / 2 * UNIT, 'x1': W / 2 + L / 2 * UNIT,
           'collars': [W / 2 + c * UNIT for c in COLLARS]}, open(os.path.join(OUT, 'bar.json'), 'w'))
