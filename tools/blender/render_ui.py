"""The fight's interface is paperwork. You are not killing the Boss: you are QUITTING, and he has to sign. He is trying
to FIRE you first. So the screen is made of the papers of that quarrel, modelled and rendered here (Cycles, clear
background, real shadows from a shadow catcher):

  - letter          YOUR LETTER OF RESIGNATION. Three sign-offs on it (Human Resources, Management, The Boss): the
                    Boss's life is the ink of those signatures. When the third is signed, you have quit.
  - sig-1..3        the three signatures, alone, to be revealed over the letter stroke by stroke
  - warning-1..3    WRITTEN WARNINGS, stapled onto your screen when he hits you. The third is the FINAL NOTICE.
  - timecard        your time card; the punch clock prints the time on it in red (ink-digits) until midnight
  - memo-<name>     what he says, typed "FROM THE DESK OF THE BOSS"
  - ink-digits      0-9 and ':' as punched by the clock, one row (sliced by tools/make_ui_kit.py)

  blender --background --python tools/blender/render_ui.py            -> art-src/ui/*.png
  ONLY=letter,sig-    renders just those;   SAMPLES=64   PX=60 (pixels per centimetre of paper)"""
import bpy, bmesh, math, os, random
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'art-src', 'ui')
os.makedirs(OUT, exist_ok=True)
ONLY = [s for s in os.environ.get('ONLY', '').split(',') if s]
PX = float(os.environ.get('PX', 60))
F = (os.environ.get('FONT_DIR') or os.path.join(os.environ.get('WINDIR', ''), 'Fonts')) + os.sep  # the system's fonts (Georgia, Courier, Segoe Script); FONT_DIR overrides
random.seed(5)

COMPANY = 'BONE & MARROW HOLDINGS'
MEMOS = {'who': 'WHO LET YOU IN?', 'nobody': 'NOBODY LEAVES BEFORE MIDNIGHT.', 'meeting': 'URGENT MEETING. NOW.',
         'leaves': 'NOBODY. LEAVES.', 'denied': 'RESIGNATION DENIED.', 'free': 'FINE. GO. YOU ARE FREE.'}
SIGNERS = ['Mort Tibia', 'G. Rimm', 'The Boss']

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection
serif_b = bpy.data.fonts.load(F + 'georgiab.ttf')
serif = bpy.data.fonts.load(F + 'georgia.ttf')
typed = bpy.data.fonts.load(F + 'courbd.ttf')
script = bpy.data.fonts.load(F + 'segoescb.ttf')


def mat(name, color, rough=0.6, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    return m


def paper_mat(name, color):
    """Paper: fibres in its colour, a tooth you can see in raking light."""
    m = mat(name, color, rough=0.92)
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    fine = nt.nodes.new('ShaderNodeTexNoise')
    fine.inputs['Scale'].default_value = 55
    fine.inputs['Detail'].default_value = 10
    fine.inputs['Roughness'].default_value = 0.7
    blot = nt.nodes.new('ShaderNodeTexNoise')
    blot.inputs['Scale'].default_value = 1.2
    blot.inputs['Detail'].default_value = 4
    mix = nt.nodes.new('ShaderNodeMixRGB')
    mix.blend_type = 'MULTIPLY'
    mix.inputs[0].default_value = 0.22
    mix.inputs[1].default_value = (*color, 1)
    nt.links.new(fine.outputs['Color'], mix.inputs[2])
    mix2 = nt.nodes.new('ShaderNodeMixRGB')
    mix2.blend_type = 'MULTIPLY'
    mix2.inputs[0].default_value = 0.18
    nt.links.new(mix.outputs['Color'], mix2.inputs[1])
    nt.links.new(blot.outputs['Color'], mix2.inputs[2])
    nt.links.new(mix2.outputs['Color'], b.inputs['Base Color'])
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.12
    bump.inputs['Distance'].default_value = 0.02
    nt.links.new(fine.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m


CREAM = paper_mat('cream', (0.86, 0.82, 0.70))
PINK = paper_mat('pink', (0.90, 0.56, 0.58))
CARD = paper_mat('card', (0.78, 0.69, 0.50))
PAD = paper_mat('pad', (0.90, 0.84, 0.50))
BLACK = mat('black', (0.015, 0.015, 0.02), rough=0.7)
GREY = mat('grey', (0.20, 0.20, 0.22), rough=0.7)
REDINK = mat('redink', (0.55, 0.02, 0.03), rough=0.65)
BLUEINK = mat('blueink', (0.02, 0.03, 0.22), rough=0.5)
STAPLE = mat('staple', (0.75, 0.76, 0.78), rough=0.18, metal=1.0)
HOLE = mat('hole', (0.0, 0.0, 0.0), rough=1.0)


def sheet(w, h, c, material, curl=0.22, wave=0.03, tilt=0.0):
    """A sheet w x h standing in the XZ plane, facing -Y: never perfectly flat, one corner lifting."""
    bm = bmesh.new()
    nx, nz = max(8, int(w * 2)), max(6, int(h * 2))
    bmesh.ops.create_grid(bm, x_segments=nx, y_segments=nz, size=0.5)
    for v in bm.verts:
        x, z = v.co.x * w, v.co.y * h
        u, t = x / (w / 2), z / (h / 2)
        corner = max(0.0, (u - 0.55) / 0.45) * max(0.0, (-t - 0.2) / 0.8)   # the lower right corner
        lift = -curl * corner ** 2 - wave * math.sin(u * 2.3 + 1.0) * math.cos(t * 1.7)
        v.co = Vector((x, lift, z))
    me = bpy.data.meshes.new('sheet')
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new('sheet', me)
    col.objects.link(o)
    o.location = c
    o.rotation_euler = (0, math.radians(tilt), 0)
    me.materials.append(material)
    return o


def box(size, loc, material, tilt=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    me = bpy.data.meshes.new('box')
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new('box', me)
    col.objects.link(o)
    o.location = loc
    o.rotation_euler = (0, math.radians(tilt), 0)
    me.materials.append(material)
    return o


def text(body, font, size, loc, material, align='LEFT', space=1.0, tilt=0.0, shear=0.0):
    cu = bpy.data.curves.new('t', 'FONT')
    cu.body = body
    cu.font = font
    cu.size = size
    cu.align_x = align
    cu.align_y = 'CENTER'
    cu.extrude = 0.0
    cu.space_character = space
    cu.shear = shear
    o = bpy.data.objects.new('t', cu)
    col.objects.link(o)
    o.location = loc
    o.rotation_euler = (math.radians(90), math.radians(tilt), 0)
    cu.materials.append(material)
    return o


def staple(c, tilt=20):
    box((0.95, 0.07, 0.08), c, STAPLE, tilt=tilt)


PIECES = []
slot = [0]
INK_Y = -0.05  # print floats a hair over the paper


def piece(name, w, h):
    c = Vector((slot[0] * 60.0, 0, 0))
    slot[0] += 1
    PIECES.append((name, c, w, h))
    return c


def want(name):
    return not ONLY or any(name == o or name.startswith(o) for o in ONLY)


LW, LH = 30.0, 9.4
SIGN_X = (-9.7, 0.0, 9.7)
if want('letter'):
    c = piece('letter', LW + 1.6, LH + 1.6)
    sheet(LW, LH, c, CREAM)
    L = -LW / 2 + 1.0
    text(COMPANY, serif_b, 0.62, c + Vector((L, INK_Y, 3.95)), BLACK, space=1.18)
    text('FORM 13-B  /  EXIT', typed, 0.5, c + Vector((LW / 2 - 1.0, INK_Y, 3.95)), GREY, align='RIGHT')
    box((LW - 2.0, 0.02, 0.05), c + Vector((0, INK_Y, 3.45)), BLACK)
    box((LW - 2.0, 0.02, 0.02), c + Vector((0, INK_Y, 3.33)), BLACK)
    text('LETTER OF RESIGNATION', serif_b, 1.32, c + Vector((L, INK_Y, 2.3)), BLACK, space=1.04)
    text('I hereby quit. Effective at midnight. No notice. No regrets.', typed, 0.66, c + Vector((L, INK_Y, 1.0)), BLACK)
    for i, (x, label) in enumerate(zip(SIGN_X, ('HUMAN RESOURCES', 'MANAGEMENT', 'THE BOSS'))):
        text(f'{i + 1}', serif_b, 1.1, c + Vector((x - 4.2, INK_Y, -0.55)), REDINK)
        text(label, typed, 0.62, c + Vector((x - 3.3, INK_Y, -0.55)), BLACK, space=1.0)
        box((8.6, 0.02, 0.035), c + Vector((x, INK_Y, -3.35)), BLACK)
        text('x', typed, 0.5, c + Vector((x - 4.3, INK_Y, -3.05)), GREY)
        text('approved by', serif, 0.3, c + Vector((x - 4.3, INK_Y, -3.75)), GREY, shear=0.25)

for i, who in enumerate(SIGNERS):
    if want(f'sig-{i + 1}'):
        c = piece(f'sig-{i + 1}', 8.6, 3.0)
        t = text(who, script, 1.55 if i < 2 else 1.9, c + Vector((0, 0, 0)), BLUEINK, align='CENTER', tilt=-5, shear=0.1)

for n in (1, 2, 3):
    if want(f'warning-{n}'):
        c = piece(f'warning-{n}', 12.6, 8.0)
        sheet(11.0, 6.4, c, PINK, curl=0.3, tilt=(-3, 2.5, -2)[n - 1])
        tl = (-3, 2.5, -2)[n - 1]
        L = -4.7
        text('WRITTEN WARNING' if n < 3 else 'FINAL NOTICE', serif_b, 0.9, c + Vector((L, INK_Y, 2.1)), REDINK, tilt=tl, space=1.04)
        box((9.4, 0.02, 0.04), c + Vector((0, INK_Y, 1.45)), REDINK, tilt=tl)
        text(f'No. {n} of 3', typed, 0.72, c + Vector((L, INK_Y, 0.6)), BLACK, tilt=tl)
        text(('Reason: STANDING ON MY DESK', 'Reason: INSUBORDINATION', 'Reason: STILL ALIVE')[n - 1], typed, 0.5, c + Vector((L, INK_Y, -0.4)), BLACK, tilt=tl)
        text('One more and you are FIRED.' if n == 3 else 'Three and you are fired.', typed, 0.5, c + Vector((L, INK_Y, -1.25)), BLACK, tilt=tl)
        text('The Boss', script, 0.8, c + Vector((1.2, INK_Y, -2.25)), BLUEINK, tilt=tl - 4)
        staple(c + Vector((-4.6, -0.12, 2.85)), tilt=tl + 25)

if want('timecard'):
    c = piece('timecard', 9.6, 12.6)
    sheet(8.2, 11.2, c, CARD, curl=0.15, wave=0.015)
    text('TIME CARD', serif_b, 0.8, c + Vector((0, INK_Y, 4.6)), BLACK, align='CENTER', space=1.2)
    text(COMPANY, typed, 0.27, c + Vector((0, INK_Y, 3.85)), GREY, align='CENTER')
    for r in range(6):
        box((7.0, 0.02, 0.03), c + Vector((0, INK_Y, 3.1 - r * 1.25)), GREY)
    for x in (-3.5, -1.6, 3.5):
        box((0.03, 0.02, 6.25), c + Vector((x, INK_Y, -0.02)), GREY)
    for r, (lab, val) in enumerate((('IN', '09:00 AM'), ('LUNCH', 'DENIED'), ('OUT', ''))):
        text(lab, typed, 0.5, c + Vector((-3.3, INK_Y, 2.45 - r * 1.25)), BLACK)
        if val:
            text(val, typed, 0.62, c + Vector((-1.3, INK_Y, 2.45 - r * 1.25)), REDINK, tilt=-1.5)
    text('CLOCK OUT AT MIDNIGHT', typed, 0.42, c + Vector((0, INK_Y, -4.2)), BLACK, align='CENTER')
    for x in (-2.6, 0, 2.6):  # the punch holes at its foot
        box((0.5, 0.2, 0.22), c + Vector((x, -0.02, -5.0)), HOLE)

for name, body in MEMOS.items():
    if want('memo-' + name):
        w = max(13.0, 0.74 * len(body) + 3.0)
        c = piece('memo-' + name, w + 1.6, 6.2)
        sheet(w, 4.6, c, PAD, curl=0.2, tilt=-1.2)
        text('FROM THE DESK OF THE BOSS', serif_b, 0.46, c + Vector((-w / 2 + 0.9, INK_Y, 1.6)), REDINK, tilt=-1.2, space=1.2)
        box((w - 1.6, 0.02, 0.04), c + Vector((0, INK_Y, 1.15)), REDINK, tilt=-1.2)
        text(body, typed, 1.02, c + Vector((0, INK_Y, -0.35)), BLACK, align='CENTER', tilt=-1.2)

if want('ink-digits'):
    chars = '0123456789:'
    c = piece('ink-digits', 1.0 * len(chars), 1.4)
    for i, ch in enumerate(chars):
        text(ch, typed, 1.3, c + Vector(((i - (len(chars) - 1) / 2) * 1.0, 0, 0)), REDINK, align='CENTER')

# ───────────────────────── light, shadow, camera ─────────────────────────
def area(loc, energy, color, size, aim=(0, 0, 0)):
    L = bpy.data.lights.new('l', 'AREA')
    L.energy = energy
    L.color = color
    L.size = size
    o = bpy.data.objects.new('l', L)
    col.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o


rig = bpy.data.objects.new('rig', None)
col.objects.link(rig)
for o in (area((-14, -22, 12), 9000, (1.0, 0.93, 0.82), 16),      # a desk lamp, high on the left: raking light on the paper
          area((16, -18, -8), 3200, (1.0, 0.5, 0.2), 14),          # the fire, low on the right
          area((0, -30, 0), 1500, (0.8, 0.88, 1.0), 30)):          # so the print reads everywhere
    o.parent = rig
catcher = box((80, 0.02, 60), Vector((0, 0.9, 0)), BLACK)             # what the papers throw their shadow on
catcher.is_shadow_catcher = True
catcher.parent = rig

world = bpy.data.worlds.new('w')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (0.03, 0.03, 0.035, 1)
scene.world = world
cam = bpy.data.cameras.new('cam')
cam.type = 'ORTHO'
co = bpy.data.objects.new('cam', cam)
col.objects.link(co)
scene.camera = co
scene.render.engine = 'CYCLES'
scene.cycles.samples = int(os.environ.get('SAMPLES', 48))
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'Standard'
for name, c, w, h in PIECES:
    rig.location = c
    co.location = c + Vector((0, -40, 0))
    co.rotation_euler = (math.radians(90), 0, 0)
    cam.ortho_scale = max(w, h)
    scene.render.resolution_x = int(round(w * PX))
    scene.render.resolution_y = int(round(h * PX))
    catcher.hide_render = name.startswith('sig-') or name == 'ink-digits'
    scene.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)
    print('PIECE', name, scene.render.resolution_x, scene.render.resolution_y)
