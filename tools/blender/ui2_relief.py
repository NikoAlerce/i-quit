# Renders flat-designed pieces (lettering, numerals, sigils, key caps) as real relief in Cycles: a height map made by
# tools/ui2_art.py (V-cut chisel from a distance transform) drives the surface normal of a plane, and the plane is
# shaded as blackened brass, bone, enamel or forging-hot metal under the room's two lights (his fire, the desk lamp).
#   blender --background --python tools/blender/ui2_relief.py -- <jobs.json>
# jobs.json: [{"height": "h.png", "out": "o.png", "finish": "fire|lamp|hot|bone|ember", "samples": 32, "bump": 1.0}]
import bpy, sys, os, json, math
sys.path.append(os.path.dirname(__file__))
import ui2_common as C

argv = sys.argv[sys.argv.index('--') + 1:]
jobs = json.load(open(argv[0]))


def relief_material(img, finish, bump_strength, job_scale=1.0):
    mat = bpy.data.materials.new('relief_' + finish)
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = img
    tex.interpolation = 'Cubic'
    tex.extension = 'CLIP'
    img.colorspace_settings.name = 'Non-Color'
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(tex.outputs['Color'], sep.inputs[0])
    height = sep.outputs['Red']   # chisel height 0..1
    accent = sep.outputs['Green']  # a second mask the art may use (inlay, hot core)
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = bump_strength
    bump.inputs['Distance'].default_value = 0.01 * job_scale
    nt.links.new(height, bump.inputs['Height'])
    # micro surface: a cast, hand-finished patina
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 140
    noise.inputs['Detail'].default_value = 10
    bump2 = nt.nodes.new('ShaderNodeBump')
    bump2.inputs['Strength'].default_value = 0.08
    nt.links.new(noise.outputs['Fac'], bump2.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bump2.inputs['Normal'])
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bump2.outputs['Normal'], bsdf.inputs['Normal'])
    pat = nt.nodes.new('ShaderNodeTexNoise')
    pat.inputs['Scale'].default_value = 9
    pat.inputs['Detail'].default_value = 6
    # recesses (low height) go black, raised faces stay polished
    hmix = nt.nodes.new('ShaderNodeMath')
    hmix.operation = 'MULTIPLY_ADD'
    hmix.inputs[1].default_value = 0.55
    nt.links.new(pat.outputs['Fac'], hmix.inputs[0])
    nt.links.new(height, hmix.inputs[2])
    shader = bsdf.outputs[0]
    if finish in ('fire', 'lamp'):
        bsdf.inputs['Metallic'].default_value = 1.0
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        e = ramp.color_ramp.elements
        e[0].position = 0.25
        e[0].color = (0.03, 0.026, 0.02, 1)
        e[1].position = 0.75
        e[1].color = (0.5, 0.43, 0.31, 1)  # aged brass: the lamp's, not new gold
        nt.links.new(hmix.outputs[0], ramp.inputs[0])
        nt.links.new(ramp.outputs[0], bsdf.inputs['Base Color'])
        rr = nt.nodes.new('ShaderNodeMapRange')
        rr.inputs['To Min'].default_value = 0.58
        rr.inputs['To Max'].default_value = 0.32
        nt.links.new(hmix.outputs[0], rr.inputs['Value'])
        nt.links.new(rr.outputs[0], bsdf.inputs['Roughness'])
    elif finish == 'bone':
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        e = ramp.color_ramp.elements
        e[0].position = 0.2
        e[0].color = (0.2, 0.15, 0.09, 1)
        e[1].position = 0.8
        e[1].color = (0.85, 0.79, 0.64, 1)
        nt.links.new(hmix.outputs[0], ramp.inputs[0])
        nt.links.new(ramp.outputs[0], bsdf.inputs['Base Color'])
        bsdf.inputs['Roughness'].default_value = 0.45
        bsdf.inputs['Subsurface Weight'].default_value = 0.1
    else:  # hot: forging heat, white-yellow on the ridges, deep red at the edges, flecks of dark scale
        lw = nt.nodes.new('ShaderNodeMath')
        lw.operation = 'MULTIPLY_ADD'
        lw.inputs[1].default_value = 0.25
        n3 = nt.nodes.new('ShaderNodeTexNoise')
        n3.inputs['Scale'].default_value = 40
        n3.inputs['Detail'].default_value = 8
        nt.links.new(n3.outputs['Fac'], lw.inputs[0])
        nt.links.new(height, lw.inputs[2])
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        e = ramp.color_ramp.elements
        e[0].position = 0.12
        e[0].color = (0.25, 0.012, 0.004, 1)
        a = e.new(0.38)
        a.color = (1.0, 0.13, 0.015, 1)
        b = e.new(0.62)
        b.color = (1.0, 0.45, 0.06, 1)
        e[-1].position = 0.95
        e[-1].color = (1.0, 0.86, 0.55, 1)
        nt.links.new(lw.outputs[0], ramp.inputs[0])
        em = nt.nodes.new('ShaderNodeEmission')
        em.inputs['Strength'].default_value = 1.25 if finish == 'hot' else 0.8
        nt.links.new(ramp.outputs[0], em.inputs['Color'])
        bsdf.inputs['Base Color'].default_value = (0.03, 0.02, 0.015, 1)
        bsdf.inputs['Roughness'].default_value = 0.4
        bsdf.inputs['Metallic'].default_value = 0.8
        add = nt.nodes.new('ShaderNodeAddShader')
        nt.links.new(bsdf.outputs[0], add.inputs[0])
        nt.links.new(em.outputs[0], add.inputs[1])
        shader = add.outputs[0]
    # cut-out: transparent where the art has no height at all (alpha of the height png)
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(tex.outputs['Alpha'], mix.inputs['Fac'])
    nt.links.new(tr.outputs[0], mix.inputs[1])
    nt.links.new(shader, mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs[0])
    return mat


for job in jobs:
    img = bpy.data.images.load(job['height'])
    w, h = img.size
    sc = C.reset(w, h, samples=job.get('samples', 32))
    img = bpy.data.images.load(job['height'])
    fin = job['finish']
    if fin == 'fire':
        C.env_world(top=(0.95, 0.85, 0.7), bottom=(1.0, 0.36, 0.1), side=(0.3, 0.26, 0.22), k_top=1.3, k_bottom=0.7, k_side=0.3, front=(0.86, 0.76, 0.6), k_front=2.0)
    elif fin == 'lamp':
        C.env_world(top=(0.84, 0.95, 0.86), bottom=(0.4, 0.46, 0.4), side=(0.5, 0.72, 0.56), k_top=1.4, k_bottom=0.3, k_side=0.4, front=(0.78, 0.88, 0.78), k_front=1.9)
    elif fin == 'bone':
        C.env_world(top=(1.0, 0.9, 0.75), bottom=(1.0, 0.3, 0.06), side=(0.35, 0.6, 0.4), k_top=1.2, k_bottom=1.4, k_side=0.4, front=(0.9, 0.85, 0.75), k_front=0.5)
    else:
        C.env_world(k_top=0.2, k_bottom=0.3, k_side=0.1)
    if job.get('agx', True) is False:
        sc.view_settings.view_transform = 'Standard'
    aspect = w / h
    C.ortho_camera(max(aspect, 1.0) * (1 if aspect >= 1 else 1), loc=(0, 0, 10))
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0))
    pl = bpy.context.active_object
    pl.scale = (aspect, 1, 1) if aspect >= 1 else (aspect, 1, 1)
    if aspect < 1:
        bpy.context.scene.camera.data.ortho_scale = 1.0
    pl.data.materials.append(relief_material(img, fin, job.get('bump', 1.0), 2016.0 / h))
    # key lights: a soft overhead sheen and his fire grazing from below, both reflected in the facets
    if fin in ('fire', 'bone'):
        C.area('key', (-1.2 * aspect, 2.5, 3), (math.radians(-40), math.radians(-20), 0), 3, (1.0, 0.8, 0.55), 60)
        C.area('fire', (0.5 * aspect, -2.5, 2), (math.radians(50), 0, 0), 4, (1.0, 0.3, 0.05), 45)
    elif fin == 'lamp':
        C.area('key', (-1.0 * aspect, 2.5, 3), (math.radians(-40), math.radians(-20), 0), 3, (0.75, 1.0, 0.8), 70)
    C.render(job['out'])
