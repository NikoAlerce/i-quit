# Shared look-development for the fight's interface pieces (ui2): materials and lights in one place, so every piece is
# lit by the same two lights as the room: his fire (warm, from below) and the desk lamp (green-white, from above).
# Imported by the other tools/blender/ui2_*.py scripts (run headless: blender --background --python <script>).
import bpy, math, os


def font_path():
    """Libre Baskerville Bold by Impallari Type (SIL Open Font License 1.1; free from Google Fonts or
    github.com/impallari/Libre-Baskerville). Set UI2_FONT to your LibreBaskerville-Bold.ttf, or put it in art-src/fonts/."""
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    for p in [os.environ.get('UI2_FONT', ''), os.path.join(root, 'art-src', 'fonts', 'LibreBaskerville-Bold.ttf')]:
        if p and os.path.exists(p):
            return p
    raise SystemExit('Libre Baskerville Bold not found: set UI2_FONT to LibreBaskerville-Bold.ttf')


def reset(res_x, res_y, samples=48, transparent=True):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 8
    sc.cycles.transmission_bounces = 8
    sc.cycles.glossy_bounces = 4
    sc.render.resolution_x = res_x
    sc.render.resolution_y = res_y
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = transparent
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.image_settings.color_depth = '16'
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes['Background']
    # a dark room with a faint warm floor and a green-white top, so metal has something to reflect
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(tc.outputs['Generated'], sep.inputs[0])
    nt.links.new(sep.outputs['Z'], ramp.inputs[0])
    ramp.color_ramp.elements[0].position = 0.35
    ramp.color_ramp.elements[0].color = (0.05, 0.018, 0.006, 1)
    ramp.color_ramp.elements[1].position = 0.75
    ramp.color_ramp.elements[1].color = (0.03, 0.05, 0.035, 1)
    nt.links.new(ramp.outputs[0], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 1.0
    return sc


def ortho_camera(scale, loc=(0, 0, 20), rot=(0, 0, 0)):
    cam = bpy.data.cameras.new('cam')
    cam.type = 'ORTHO'
    cam.ortho_scale = scale
    cam.clip_start = 0.1
    cam.clip_end = 200
    ob = bpy.data.objects.new('cam', cam)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = rot
    bpy.context.scene.camera = ob
    return ob


def area(name, loc, rot, size, color, power, shape='RECTANGLE', size_y=None):
    l = bpy.data.lights.new(name, 'AREA')
    l.shape = shape
    l.size = size
    if size_y is not None:
        l.size_y = size_y
    l.color = color
    l.energy = power
    ob = bpy.data.objects.new(name, l)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = rot
    return ob


def sun(name, rot, color, strength, angle=0.2):
    l = bpy.data.lights.new(name, 'SUN')
    l.color = color
    l.energy = strength
    l.angle = angle
    ob = bpy.data.objects.new(name, l)
    bpy.context.scene.collection.objects.link(ob)
    ob.rotation_euler = rot
    return ob


def room_suns(fire=3.0, lamp=1.6, fill=0.25):
    """the room's two lights as suns (uniform across an orthographic sheet of glyphs or icons)"""
    sun('fire', (math.radians(-62), math.radians(-18), 0), (1.0, 0.42, 0.12), fire, 0.35)
    sun('lamp', (math.radians(48), math.radians(22), 0), (0.62, 1.0, 0.72), lamp, 0.25)
    sun('fill', (0, 0, 0), (1.0, 0.85, 0.7), fill, 1.0)


def _nodes(mat):
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    return nt, out


def brass(name='brass', black=0.55, rough=0.32, stripes=0.0, stripe_axis='X'):
    """blackened brass: polished on edges and faces, black patina in the recesses; optional pinstripe engraving"""
    mat = bpy.data.materials.new(name)
    nt, out = _nodes(mat)
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Metallic'].default_value = 1.0
    ao = nt.nodes.new('ShaderNodeAmbientOcclusion')
    ao.inputs['Distance'].default_value = 0.25
    ao.samples = 8
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 18.0
    noise.inputs['Detail'].default_value = 8.0
    mix = nt.nodes.new('ShaderNodeMath')
    mix.operation = 'MULTIPLY'
    nt.links.new(ao.outputs['AO'], mix.inputs[0])
    nt.links.new(noise.outputs['Fac'], mix.inputs[1])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    e = ramp.color_ramp.elements
    e[0].position = 0.12
    e[0].color = (0.035, 0.025, 0.015, 1)
    e[1].position = 0.12 + (1 - black) * 0.5
    e[1].color = (0.78, 0.55, 0.26, 1)
    nt.links.new(mix.outputs[0], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], bsdf.inputs['Base Color'])
    rr = nt.nodes.new('ShaderNodeMapRange')
    rr.inputs['To Min'].default_value = rough + 0.25
    rr.inputs['To Max'].default_value = rough
    nt.links.new(mix.outputs[0], rr.inputs['Value'])
    nt.links.new(rr.outputs[0], bsdf.inputs['Roughness'])
    if stripes > 0:
        wave = nt.nodes.new('ShaderNodeTexWave')
        wave.wave_type = 'BANDS'
        wave.bands_direction = stripe_axis
        wave.inputs['Scale'].default_value = stripes
        wave.inputs['Distortion'].default_value = 0.0
        wave.wave_profile = 'SAW'
        bump = nt.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = 0.35
        bump.inputs['Distance'].default_value = 0.004
        thr = nt.nodes.new('ShaderNodeMath')
        thr.operation = 'GREATER_THAN'
        thr.inputs[1].default_value = 0.88
        nt.links.new(wave.outputs['Fac'], thr.inputs[0])
        nt.links.new(thr.outputs[0], bump.inputs['Height'])
        nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    nt.links.new(bsdf.outputs[0], out.inputs[0])
    return mat


def enamel(name='enamel', color=(0.012, 0.011, 0.01)):
    mat = bpy.data.materials.new(name)
    nt, out = _nodes(mat)
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = 0.22
    bsdf.inputs['Coat Weight'].default_value = 0.6
    bsdf.inputs['Coat Roughness'].default_value = 0.08
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 60
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.05
    nt.links.new(noise.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    nt.links.new(bsdf.outputs[0], out.inputs[0])
    return mat


def bone(name='bone', char=0.0):
    mat = bpy.data.materials.new(name)
    nt, out = _nodes(mat)
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 9
    noise.inputs['Detail'].default_value = 10
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    e = ramp.color_ramp.elements
    e[0].color = (0.42 * (1 - char) + 0.03 * char, 0.34 * (1 - char) + 0.025 * char, 0.22 * (1 - char) + 0.02 * char, 1)
    e[1].color = (0.86 * (1 - char) + 0.08 * char, 0.80 * (1 - char) + 0.06 * char, 0.66 * (1 - char) + 0.05 * char, 1)
    e[0].position = 0.3
    e[1].position = 0.7
    nt.links.new(noise.outputs['Fac'], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.5
    bsdf.inputs['Subsurface Weight'].default_value = 0.15
    bsdf.inputs['Subsurface Radius'].default_value = (0.4, 0.25, 0.15)
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.25
    n2 = nt.nodes.new('ShaderNodeTexNoise')
    n2.inputs['Scale'].default_value = 80
    nt.links.new(n2.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    nt.links.new(bsdf.outputs[0], out.inputs[0])
    return mat


def glass(name='glass', color=(0.55, 0.85, 0.62), rough=0.02, ior=1.48):
    mat = bpy.data.materials.new(name)
    nt, out = _nodes(mat)
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Transmission Weight'].default_value = 1.0
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['IOR'].default_value = ior
    nt.links.new(bsdf.outputs[0], out.inputs[0])
    return mat


def ember(name='ember', strength=14.0, scale=(1.0, 1.0, 1.0), noise_scale=6.0, cool=0.0):
    """live coal / liquid fire: emission through a noise ramp, black crust in the cold cracks.
    cool 0 = full heat, 1 = dull red afterglow"""
    mat = bpy.data.materials.new(name)
    nt, out = _nodes(mat)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = scale
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = noise_scale
    noise.inputs['Detail'].default_value = 9
    noise.inputs['Roughness'].default_value = 0.62
    vor = nt.nodes.new('ShaderNodeTexVoronoi')
    vor.feature = 'DISTANCE_TO_EDGE'
    vor.inputs['Scale'].default_value = noise_scale * 0.9
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    nt.links.new(mp.outputs[0], noise.inputs['Vector'])
    nt.links.new(mp.outputs[0], vor.inputs['Vector'])
    mixv = nt.nodes.new('ShaderNodeMath')
    mixv.operation = 'MULTIPLY_ADD'
    mixv.inputs[1].default_value = 0.6
    nt.links.new(vor.outputs['Distance'], mixv.inputs[0])
    nt.links.new(noise.outputs['Fac'], mixv.inputs[2])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    e = ramp.color_ramp.elements
    hot = 1 - cool
    e[0].position = 0.32
    e[0].color = (0.02, 0.004, 0.002, 1)
    e1 = e.new(0.48)
    e1.color = (0.55 * (0.4 + 0.6 * hot), 0.035 * hot + 0.01, 0.004, 1)
    e2 = e.new(0.62)
    e2.color = (1.0 * (0.5 + 0.5 * hot), 0.28 * hot + 0.04, 0.03 * hot, 1)
    e[-1].position = 0.85
    e[-1].color = (1.0, 0.75 * hot + 0.1, 0.35 * hot, 1)
    nt.links.new(mixv.outputs[0], ramp.inputs[0])
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = strength
    nt.links.new(ramp.outputs[0], em.inputs['Color'])
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (0.02, 0.012, 0.01, 1)
    bsdf.inputs['Roughness'].default_value = 0.85
    add = nt.nodes.new('ShaderNodeAddShader')
    nt.links.new(bsdf.outputs[0], add.inputs[0])
    nt.links.new(em.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], out.inputs[0])
    return mat


def emissive(name, color, strength):
    mat = bpy.data.materials.new(name)
    nt, out = _nodes(mat)
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (*color, 1)
    em.inputs['Strength'].default_value = strength
    nt.links.new(em.outputs[0], out.inputs[0])
    return mat


def heat_gradient(name, strength=10.0, axis='Z', lo=-0.5, hi=0.5, palette='fire'):
    """molten lettering: white-hot core at the bottom, orange, deep red at the top (or the lamp's pale green)"""
    mat = bpy.data.materials.new(name)
    nt, out = _nodes(mat)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Object'], sep.inputs[0])
    mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = lo
    mr.inputs['From Max'].default_value = hi
    nt.links.new(sep.outputs[axis], mr.inputs['Value'])
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 14
    noise.inputs['Detail'].default_value = 6
    nt.links.new(tc.outputs['Object'], noise.inputs['Vector'])
    mix = nt.nodes.new('ShaderNodeMath')
    mix.operation = 'MULTIPLY_ADD'
    mix.inputs[1].default_value = 0.25
    nt.links.new(noise.outputs['Fac'], mix.inputs[0])
    nt.links.new(mr.outputs[0], mix.inputs[2])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    e = ramp.color_ramp.elements
    if palette == 'fire':
        cols = [(1.0, 0.92, 0.7), (1.0, 0.55, 0.12), (0.85, 0.16, 0.03), (0.35, 0.03, 0.01)]
    else:
        cols = [(0.92, 1.0, 0.9), (0.62, 0.95, 0.7), (0.28, 0.7, 0.42), (0.08, 0.3, 0.16)]
    e[0].position = 0.15
    e[0].color = (*cols[0], 1)
    a = e.new(0.42)
    a.color = (*cols[1], 1)
    b = e.new(0.68)
    b.color = (*cols[2], 1)
    e[-1].position = 0.98
    e[-1].color = (*cols[3], 1)
    nt.links.new(mix.outputs[0], ramp.inputs[0])
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = strength
    nt.links.new(ramp.outputs[0], em.inputs['Color'])
    nt.links.new(em.outputs[0], out.inputs[0])
    return mat


def env_world(top=(0.9, 0.62, 0.3), bottom=(1.0, 0.25, 0.04), side=(0.25, 0.75, 0.42), base=(0.004, 0.003, 0.003),
              k_top=1.0, k_bottom=1.0, k_side=1.0, front=(0.9, 0.7, 0.45), k_front=0.0):
    """a world made of the room's lights as seen from the interface: a warm-gold glow above (the lamp's pool reflected
    in brass), his fire below, the lamp's green glass to the sides. Facets of cast or chiselled metal pick these up."""
    w = bpy.context.scene.world
    nt = w.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg = nt.nodes.new('ShaderNodeBackground')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Generated'], sep.inputs[0])

    def band(src, lo, hi, col, k):
        mr = nt.nodes.new('ShaderNodeMapRange')
        mr.interpolation_type = 'SMOOTHSTEP'
        mr.inputs['From Min'].default_value = lo
        mr.inputs['From Max'].default_value = hi
        nt.links.new(src, mr.inputs['Value'])
        mul = nt.nodes.new('ShaderNodeVectorMath')
        mul.operation = 'SCALE'
        mul.inputs[0].default_value = (col[0] * k, col[1] * k, col[2] * k)
        nt.links.new(mr.outputs[0], mul.inputs['Scale'])
        return mul.outputs[0]
    absx = nt.nodes.new('ShaderNodeMath')
    absx.operation = 'ABSOLUTE'
    nt.links.new(sep.outputs['X'], absx.inputs[0])
    negy = nt.nodes.new('ShaderNodeMath')
    negy.operation = 'MULTIPLY'
    negy.inputs[1].default_value = -1
    nt.links.new(sep.outputs['Y'], negy.inputs[0])
    a = band(sep.outputs['Y'], 0.15, 0.85, top, k_top)
    b = band(negy.outputs[0], 0.15, 0.85, bottom, k_bottom)
    c = band(absx.outputs[0], 0.35, 0.95, side, k_side)
    s1 = nt.nodes.new('ShaderNodeVectorMath')
    s1.operation = 'ADD'
    nt.links.new(a, s1.inputs[0])
    nt.links.new(b, s1.inputs[1])
    s2 = nt.nodes.new('ShaderNodeVectorMath')
    s2.operation = 'ADD'
    nt.links.new(s1.outputs[0], s2.inputs[0])
    nt.links.new(c, s2.inputs[1])
    f = band(sep.outputs['Z'], 0.2, 1.0, front, k_front)
    s2b = nt.nodes.new('ShaderNodeVectorMath')
    s2b.operation = 'ADD'
    nt.links.new(s2.outputs[0], s2b.inputs[0])
    nt.links.new(f, s2b.inputs[1])
    s3 = nt.nodes.new('ShaderNodeVectorMath')
    s3.operation = 'ADD'
    s3.inputs[1].default_value = base
    nt.links.new(s2b.outputs[0], s3.inputs[0])
    nt.links.new(s3.outputs[0], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 1.0
    nt.links.new(bg.outputs[0], out.inputs[0])


def hot_metal(name, temp=1700, strength=6.0, crust=0.25):
    """metal at forging heat: blackbody glow broken by a dark scale"""
    mat = bpy.data.materials.new(name)
    nt, out = _nodes(mat)
    bb = nt.nodes.new('ShaderNodeBlackbody')
    bb.inputs['Temperature'].default_value = temp
    tc = nt.nodes.new('ShaderNodeTexCoord')
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 22
    noise.inputs['Detail'].default_value = 8
    nt.links.new(tc.outputs['Object'], noise.inputs['Vector'])
    mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = 0.3
    mr.inputs['From Max'].default_value = 0.7
    mr.inputs['To Min'].default_value = 1 - crust
    mr.inputs['To Max'].default_value = 1.15
    nt.links.new(noise.outputs['Fac'], mr.inputs['Value'])
    lw = nt.nodes.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.35
    inv = nt.nodes.new('ShaderNodeMath')
    inv.operation = 'SUBTRACT'
    inv.inputs[0].default_value = 1.0
    nt.links.new(lw.outputs['Facing'], inv.inputs[1])
    m2 = nt.nodes.new('ShaderNodeMath')
    m2.operation = 'MULTIPLY'
    nt.links.new(mr.outputs[0], m2.inputs[0])
    nt.links.new(inv.outputs[0], m2.inputs[1])
    m3 = nt.nodes.new('ShaderNodeMath')
    m3.operation = 'MULTIPLY'
    m3.inputs[1].default_value = strength
    nt.links.new(m2.outputs[0], m3.inputs[0])
    em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(bb.outputs[0], em.inputs['Color'])
    nt.links.new(m3.outputs[0], em.inputs['Strength'])
    nt.links.new(em.outputs[0], out.inputs[0])
    return mat


def link(ob):
    bpy.context.scene.collection.objects.link(ob)
    return ob


def bevel_mod(ob, width=0.02, segments=3):
    m = ob.modifiers.new('bev', 'BEVEL')
    m.width = width
    m.segments = segments
    m.limit_method = 'ANGLE'
    return m


def box(name, size, loc, mat, bevel=0.02):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        bevel_mod(ob, bevel, 3)
    ob.data.materials.append(mat)
    return ob


def smooth(ob):
    for p in ob.data.polygons:
        p.use_smooth = True


def render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def lathe(name, profile, mat, segs=64, axis='X', loc=(0, 0, 0), smooth_all=True):
    """a turned part (ferrule, collar, finial) from a profile [(along, radius), ...], revolved about the axis"""
    import bmesh
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    for (a, r) in profile:
        ring = []
        for k in range(segs):
            t = 2 * math.pi * k / segs
            u, v = r * math.cos(t), r * math.sin(t)
            co = (a, u, v) if axis == 'X' else ((u, a, v) if axis == 'Y' else (u, v, a))
            ring.append(bm.verts.new(co))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for k in range(segs):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % segs], rings[i + 1][(k + 1) % segs], rings[i + 1][k]))
    for ring in (rings[0], rings[-1]):
        if profile[0][1] > 0:
            bm.faces.new(ring)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    link(ob)
    ob.location = loc
    if smooth_all:
        smooth(ob)
    ob.data.materials.append(mat)
    return ob


def strip_lights(y_top=4, y_bot=-4, z=6, length=40, warm=(1.0, 0.82, 0.6), fire=(1.0, 0.3, 0.05), p_top=500, p_bot=350):
    """two long thin softboxes, one above and one below: polished round metal shows them as crisp highlight lines"""
    area('stripT', (0, y_top, z), (math.atan2(y_top, z) * -1 + 0.0, 0, 0), length, warm, p_top, size_y=0.6)
    area('stripB', (0, y_bot, z), (math.atan2(-y_bot, z), 0, 0), length, fire, p_bot, size_y=0.6)


def liquid_fire(name, strength=2.2, radius=0.15, heat=1.0):
    """fire flowing along a tube (the object's X): distorted bands for the flow, hotter along the axis.
    heat 1 = live fire, ~0.3 = cooling (the damage ghost), 0 = soot"""
    mat = bpy.data.materials.new(name)
    nt, out = _nodes(mat)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Object'], sep.inputs[0])
    wave = nt.nodes.new('ShaderNodeTexWave')
    wave.wave_type = 'BANDS'
    wave.bands_direction = 'Y'
    wave.inputs['Scale'].default_value = 2.2
    wave.inputs['Distortion'].default_value = 9.0
    wave.inputs['Detail'].default_value = 4.0
    wave.inputs['Detail Scale'].default_value = 1.5
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (0.12, 1.0, 1.0)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    nt.links.new(mp.outputs[0], wave.inputs['Vector'])
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 5
    noise.inputs['Detail'].default_value = 8
    mp2 = nt.nodes.new('ShaderNodeMapping')
    mp2.inputs['Scale'].default_value = (0.35, 2.0, 2.0)
    nt.links.new(tc.outputs['Object'], mp2.inputs['Vector'])
    nt.links.new(mp2.outputs[0], noise.inputs['Vector'])
    # distance from the tube's axis -> 1 at the axis, 0 at the wall
    yy = nt.nodes.new('ShaderNodeMath'); yy.operation = 'POWER'; yy.inputs[1].default_value = 2
    zz = nt.nodes.new('ShaderNodeMath'); zz.operation = 'POWER'; zz.inputs[1].default_value = 2
    nt.links.new(sep.outputs['Y'], yy.inputs[0])
    nt.links.new(sep.outputs['Z'], zz.inputs[0])
    s = nt.nodes.new('ShaderNodeMath'); s.operation = 'ADD'
    nt.links.new(yy.outputs[0], s.inputs[0]); nt.links.new(zz.outputs[0], s.inputs[1])
    sq = nt.nodes.new('ShaderNodeMath'); sq.operation = 'SQRT'
    nt.links.new(s.outputs[0], sq.inputs[0])
    core = nt.nodes.new('ShaderNodeMapRange')
    core.inputs['From Min'].default_value = radius
    core.inputs['From Max'].default_value = 0.0
    nt.links.new(sq.outputs[0], core.inputs['Value'])
    m1 = nt.nodes.new('ShaderNodeMath'); m1.operation = 'MULTIPLY'
    nt.links.new(wave.outputs['Fac'], m1.inputs[0]); nt.links.new(noise.outputs['Fac'], m1.inputs[1])
    m2 = nt.nodes.new('ShaderNodeMath'); m2.operation = 'MULTIPLY_ADD'; m2.inputs[1].default_value = 0.55
    nt.links.new(core.outputs[0], m2.inputs[0]); nt.links.new(m1.outputs[0], m2.inputs[2])
    m3 = nt.nodes.new('ShaderNodeMath'); m3.operation = 'MULTIPLY'; m3.inputs[1].default_value = heat
    nt.links.new(m2.outputs[0], m3.inputs[0])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    e = ramp.color_ramp.elements
    e[0].position = 0.08; e[0].color = (0.05, 0.004, 0.001, 1)
    a = e.new(0.3); a.color = (0.55, 0.045, 0.006, 1)
    b = e.new(0.55); b.color = (1.0, 0.2, 0.02, 1)
    c = e.new(0.78); c.color = (1.0, 0.5, 0.08, 1)
    e[-1].position = 0.98; e[-1].color = (1.0, 0.86, 0.5, 1)
    nt.links.new(m3.outputs[0], ramp.inputs[0])
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = strength
    nt.links.new(ramp.outputs[0], em.inputs['Color'])
    nt.links.new(em.outputs[0], out.inputs[0])
    return mat
