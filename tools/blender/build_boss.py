"""The Boss: a real human skeleton wearing a real business suit, rigged, seen from the waist up behind a giant desk.

Sources (art-src/downloads, not in the repo; credits in CREDITS.md):
  skeleton/free_pack_-_human_skeleton.glb   "Free Pack - Human Skeleton" by PolyOne Studio (CC BY 4.0), 20 rigid pieces
  suit/man_black_business_suit.glb          "Man Black Business Suit" by Style3D CG (CC BY 4.0), 663,736 triangles
  ../skull-dlg/skull.glb                    "Skull" by Diego Lujan Garcia (CC BY 4.0), 97,010 triangles: his head

What it does: drops what is never seen (legs, trousers, ribs), thins the suit (most of its weight is buttons), fits the
arm bones into the sleeves, builds an armature (root, spine, chest, neck, head, jaw, two arms), skins the suit to it with
weights written here and hangs every bone piece from its one bone. Then it poses him in the office and renders.

  blender --background --python tools/blender/build_boss.py     -> design/boss-real.png
  python -I tools/ps1_post.py design/boss-real.png design/boss-real-ps1.png 480

Env: FABRIC=0.17 (share of the fabric's triangles kept), SIZE=12 (how many times a man he is), SHOT=1280x960.
Strips of clips (with CLIP set, see clip_strips.sh): ONLY=tantrum,breath picks clips, FRAMES='tantrum:18,150' the frames,
VIEWS='pl=1.5,-7,1.7>0,5,3@18;...' the cameras, BARE=1 hides the props; TRACK (default: every hand-keyed attack clip)
prints frame by frame where the skull, mouth, hands and sleeves are in the fight pivot's metres (art-src/boss-track.json)."""
import bpy, bmesh, math, os, random, sys
import numpy as np
from mathutils import Vector, Matrix, Quaternion, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import stage  # noqa: E402  (what this bake shares with the set's)
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
SRC = os.path.join(ROOT, 'art-src', 'downloads')
TEX = os.path.join(ROOT, 'art-src', 'tex')
LIB = os.path.join(ROOT, 'art-src', 'props')  # plain copies written by tools/unpack-props.mjs
OUT = os.path.join(ROOT, 'design')
FABRIC = float(os.environ.get('FABRIC', 0.17))
SIZE = float(os.environ.get('SIZE', 20))
SHOT = [int(v) for v in os.environ.get('SHOT', '1280x960').split('x')]
random.seed(11)
rng = np.random.default_rng(11)

bpy.ops.wm.read_homefile(use_empty=True)  # (a factory reset would hide the GPUs from Cycles)
scene = bpy.context.scene
col = scene.collection


def smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def import_flat(path):
    """Import a GLB and return its meshes with their transforms applied and no parents."""
    before = set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in scene.objects if o not in before]
    bpy.context.view_layer.update()
    meshes = [o for o in new if o.type == 'MESH']
    for o in meshes:
        mw = o.matrix_world.copy()
        o.parent = None
        o.data.transform(mw)
        o.matrix_world = Matrix.Identity(4)
    for o in new:
        if o.type != 'MESH':
            bpy.data.objects.remove(o)
    return meshes


def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    return o


def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def decimate(o, ratio):
    m = o.modifiers.new('d', 'DECIMATE')
    m.ratio = ratio
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=m.name)


def centroid(points, zlo, zhi):
    sel = [p for p in points if zlo <= p.z <= zhi]
    return sum(sel, Vector()) / len(sel)


# ───────────────────────── the suit ─────────────────────────
suit_parts = import_flat(os.path.join(SRC, 'suit', 'man_black_business_suit.glb'))
SUIT_Y = 0.035  # the suit stood a little ahead of the spine
keep = []
t_before = 0
for o in suit_parts:
    o.data.transform(Matrix.Translation((0, SUIT_Y, 0)) @ Matrix.Scale(0.001, 4))
    t_before += tris(o)
    xs = [v.co.x for v in o.data.vertices]
    zs = [v.co.z for v in o.data.vertices]
    ys = [v.co.y for v in o.data.vertices]
    if min(zs) < 0.80:  # the trousers go (he is only ever seen above the desk); the tie and collar come in the same pieces
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < 0.80], context='VERTS')
        bm.to_mesh(o.data)
        bm.free()
        if len(o.data.polygons) < 4:
            bpy.data.objects.remove(o)
            continue
        xs = [v.co.x for v in o.data.vertices]
        zs = [v.co.z for v in o.data.vertices]
        ys = [v.co.y for v in o.data.vertices]
    size = max(max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs))
    n = tris(o)
    # what belongs to a sleeve (the sleeve itself, its cuff buttons): everything in it is out past the armhole
    if min(abs(x) for x in xs) > 0.15:
        gp = o.vertex_groups.new(name='sleeveP')
        gn = o.vertex_groups.new(name='sleeveN')
        gp.add([v.index for v in o.data.vertices if v.co.x > 0], 1.0, 'REPLACE')
        gn.add([v.index for v in o.data.vertices if v.co.x < 0], 1.0, 'REPLACE')
    if size < 0.08:  # a button: 27,120 triangles each as it came
        decimate(o, max(0.004, 120.0 / n))
    elif n > 3000 and (max(xs) - min(xs)) < 0.06 and min(abs(x) for x in xs) < 0.15:
        decimate(o, 0.06)  # the rows of button thread
    else:
        decimate(o, FABRIC)
    keep.append(o)
suit = join(keep, 'suit')
for p in suit.data.polygons:
    p.use_smooth = True
print(f'SUIT {t_before} -> {tris(suit)} triangles')
# The shirt collar and the jacket's collar drawn in round his neck: made for a man's neck, they stood round the thin
# column of vertebrae as a wide hoop. The cloth nearest the neck is pulled in toward it, less and less farther out.
for v in suit.data.vertices:
    dx_, dy_ = v.co.x, v.co.y - 0.035
    r0_ = math.hypot(dx_, dy_)
    w_ = (1 - smooth(0.06, 0.105, r0_)) * smooth(1.47, 1.53, v.co.z) * smooth(-0.05, -0.005, dy_)   # (sides and back: the
    # front, where the collar's points and the tie's knot are, keeps its shape)
    if w_ > 0 and r0_ > 1e-6:
        k_ = 1 - float(os.environ.get('COLLAR_IN', 0.30)) * w_
        v.co.x, v.co.y = dx_ * k_, 0.035 + dy_ * k_

# ───────────────────────── the skeleton ─────────────────────────
sk = {}
for o in import_flat(os.path.join(SRC, 'skeleton', 'free_pack_-_human_skeleton.glb')):
    if 'OutLine' in o.name or len(o.data.polygons) < 10:
        bpy.data.objects.remove(o)
        continue
    sk[int(o.name.split('_')[2])] = o
PIECES = {'forearmP': 1, 'forearmN': 2, 'humerusN': 10, 'humerusP': 12, 'handP': 14, 'handN': 19, 'skull': 17, 'jaw': 18, 'spine': 20}
for idx in list(sk):
    if idx not in PIECES.values():
        bpy.data.objects.remove(sk.pop(idx))
P = {k: sk[v] for k, v in PIECES.items()}

# the spine: only the neck shows above the collar
bm = bmesh.new()
bm.from_mesh(P['spine'].data)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < float(os.environ.get('NECK_CUT', 1.22))], context='VERTS')   # (down inside the shirt: no pose shows its end)
# and nothing of it above the skull's base: the column ends at the foramen, under and behind the jaw's hinge, so no
# vertebra can show inside the head (through the mouth, the nose or the sockets) when the head turns on the neck
_ztop = float(os.environ.get('SPINE_TOP', 1.648))
print('SPINE piece z', round(min(v.co.z for v in bm.verts), 3), round(max(v.co.z for v in bm.verts), 3), '-> top', _ztop)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > _ztop], context='VERTS')
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)   # (welded, so the subdivision below rounds the bones)
bm.to_mesh(P['spine'].data)
bm.free()
_ss = P['spine'].modifiers.new('ss', 'SUBSURF')   # rounded vertebrae, not flat slabs
_ss.levels = _ss.render_levels = 1
bpy.context.view_layer.objects.active = P['spine']
bpy.ops.object.modifier_apply(modifier='ss')

# a slightly bigger skull, it is his face
NECK = Vector((0, 0.045, 1.60))
for k in ('skull', 'jaw'):
    P[k].data.transform(Matrix.Translation(NECK) @ Matrix.Scale(1.14, 4) @ Matrix.Translation(-NECK))

# The head itself: a sculpted skull (art-src/skull-dlg/skull.glb, "Skull" by Diego Lujan Garcia, CC BY 4.0) in place of
# the pack's 2,600-face one, whose orbits, nose and teeth were too shallow to read up close. It comes as one mesh of
# loose pieces: the cranium, the mandible and every tooth. They are sorted into the two pieces the rig moves (the lower
# teeth go with the jaw), set where the old head was (measured: top, chin, brow and the back of the orbits agree to
# about a centimetre) and thinned; its own colour and relief pictures stay on it for the bake. OLD_SKULL=1 keeps the
# pack's head.
SKULL_SRC = os.path.join(ROOT, 'art-src', 'skull-dlg', 'skull.glb')
NEW_SKULL = os.path.exists(SKULL_SRC) and not os.environ.get('OLD_SKULL')
SKULL_FIT = Matrix.Translation((0, 0.014, 1.7194)) @ Matrix.Scale(0.39, 4)
if NEW_SKULL:
    src = import_flat(SKULL_SRC)[0]
    bm = bmesh.new()
    bm.from_mesh(src.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bm.verts.ensure_lookup_table()
    seen, isl = set(), []
    for v in bm.verts:
        if v.index in seen:
            continue
        stack, mem = [v], []
        seen.add(v.index)
        while stack:
            a_ = stack.pop()
            mem.append(a_)
            for e in a_.link_edges:
                o_ = e.other_vert(a_)
                if o_.index not in seen:
                    seen.add(o_.index)
                    stack.append(o_)
        isl.append(mem)
    isl.sort(key=len, reverse=True)
    jaw_v = set(v.index for v in isl[1])
    for mem in isl[2:]:  # the teeth: the bite is at z = -0.18 in the sculpt's own space
        if sum(v.co.z for v in mem) / len(mem) < -0.18:
            jaw_v.update(v.index for v in mem)
    print('SKULL pieces', len(isl), 'jaw verts', len(jaw_v), 'of', len(bm.verts))
    for k in ('skull', 'jaw'):
        b2 = bm.copy()
        bmesh.ops.delete(b2, geom=[v for v in b2.verts if (v.index in jaw_v) != (k == 'jaw')], context='VERTS')
        me = bpy.data.meshes.new('new-' + k)
        b2.to_mesh(me)
        b2.free()
        for m_ in src.data.materials:
            me.materials.append(m_)
        me.transform(SKULL_FIT)
        bpy.data.objects.remove(P[k])
        P[k] = bpy.data.objects.new('new-' + k, me)
        col.objects.link(P[k])
        decimate(P[k], float(os.environ.get('SKULL_KEEP', 0.26)))
    bm.free()
    bpy.data.objects.remove(src)
    print('SKULL new', tris(P['skull']), '+ jaw', tris(P['jaw']), 'triangles')

# the arms: the skeleton holds them out, the sleeves hang; put each forearm and hand down its sleeve
arms = {}
sv = suit.data.vertices
for side, s in (('P', 1), ('N', -1)):
    gi = suit.vertex_groups['sleeve' + side].index
    pts = [v.co.copy() for v in sv if any(g.group == gi for g in v.groups)]
    zmin = min(p.z for p in pts)
    J = centroid(pts, 1.40, 1.47)
    E = centroid(pts, 1.16, 1.22)
    W = centroid(pts, zmin, zmin + 0.04)
    hp = [v.co.copy() for v in P['humerus' + side].data.vertices]
    fp = [v.co.copy() for v in P['forearm' + side].data.vertices]
    zs = lambda ps: (min(p.z for p in ps), max(p.z for p in ps))
    h_len = zs(hp)[1] - zs(hp)[0]
    f0 = centroid(fp, zs(fp)[1] - 0.025, zs(fp)[1])
    f1 = centroid(fp, zs(fp)[0], zs(fp)[0] + 0.025)
    # Natural proportions: the forearm (elbow to wrist) 0.8 of the upper arm. The suit's sleeves are longer than
    # that, so the sleeve below the elbow is shortened along its own axis to end just short of the wrist, instead of
    # stretching the bones to reach the suit's cuffs (which made the arms long and thin).
    d = (W - E).normalized()
    upper = (E - J).length
    fore = 0.8 * upper
    flen = (f1 - f0).length
    k = fore / flen
    old_reach = (W + d * 0.035 - E).length
    R = (f1 - f0).normalized().rotation_difference(d).to_matrix().to_4x4()
    M = Matrix.Translation(E + d * fore - d * flen * k) @ R @ Matrix.Scale(k, 4) @ Matrix.Translation(-f0)
    P['forearm' + side].data.transform(M)
    P['hand' + side].data.transform(M)
    bpy.data.objects.remove(P.pop('humerus' + side))  # inside the sleeve for ever
    Wn = E + d * fore
    shrink = (fore - 0.022) / max((W - E).length, 1e-6)       # the sleeve ends 2 cm above the wrist
    for v in sv:
        if any(g.group == gi for g in v.groups):
            a_ = (v.co - E).dot(d)
            if a_ > 0:
                v.co = v.co - d * a_ * (1 - shrink)
    # the sleeve's lower half tapered in toward the wrist, as a tailored sleeve is, so its opening hugs the cuff
    # and the wrist instead of standing round them as a wide tube
    SLEEVE_END_R = float(os.environ.get('SLEEVE_END_R', 0.033))
    ends = [(v.co - (E + d * (v.co - E).dot(d))).length for v in sv
            if any(g.group == gi for g in v.groups) and (v.co - E).dot(d) > fore - 0.035]
    r_end = sum(ends) / len(ends) if ends else SLEEVE_END_R
    k_end = min(1.0, SLEEVE_END_R / max(r_end, 1e-6))
    for v in sv:
        if any(g.group == gi for g in v.groups):
            a_ = (v.co - E).dot(d)
            t_ = smooth(fore * 0.35, fore - 0.022, a_)
            if t_ > 0:
                c_ = E + d * a_
                v.co = c_ + (v.co - c_) * (1 - t_ * (1 - k_end))
    print(f'SLEEVE {side}: opening {r_end:.3f} -> {r_end * k_end:.3f}')
    print(f'ARM {side}: upper {upper:.3f}  forearm {fore:.3f} (was reaching {old_reach:.3f}; bone scale {k:.2f}, '
          f'sleeve below the elbow x{shrink:.2f}); the wrist moves {(old_reach - fore) * SIZE:.2f} m at game scale')
    arms[side] = (J, E, Wn, d)

# ───────────────────────── the armature ─────────────────────────
ad = bpy.data.armatures.new('BossRig')
rig = bpy.data.objects.new('Boss', ad)
col.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')


def bone(name, head, tail, parent=None):
    b = ad.edit_bones.new(name)
    b.head, b.tail = head, tail
    if parent:
        b.parent = ad.edit_bones[parent]
    return b


SY = 0.05
TWIST_OF = lambda k: k[:-1] + 'Twist' + k[-1]  # 'upperarmP' -> 'upperarmTwistP'
bone('root', (0, SY, 0.80), (0, SY, 0.95))
bone('spine', (0, SY, 0.95), (0, SY, 1.25), 'root')
bone('chest', (0, SY, 1.25), (0, SY, 1.52), 'spine')
bone('neck', (0, SY, 1.52), (0, SY, 1.63), 'chest')
bone('head', (0, SY, 1.63), (0, SY, 1.86), 'neck')
if NEW_SKULL:   # the sculpt's hinge (the condyle under the cheekbone's root) and its chin
    bone('jaw', (0, 0.020, 1.704), (0, -0.08, 1.60), 'head')
else:
    bone('jaw', (0, 0.035, 1.705), (0, -0.07, 1.625), 'head')
for side in 'PN':
    J, E, W, d = arms[side]
    bone('upperarm' + side, J, E, 'chest')
    bone('upperarmTwist' + side, (J + E) / 2, E, 'upperarm' + side)   # the lower half of the upper sleeve
    bone('forearm' + side, E, W, 'upperarm' + side)
    bone('forearmTwist' + side, (E + W) / 2, W, 'forearm' + side)     # the lower half of the forearm's sleeve
    bone('hand' + side, W, W + d * 0.12, 'forearm' + side)
EYES = {}
for side, s in (('P', 1), ('N', -1)):  # a bone per eye, only to make its fire flicker
    EYES[side] = NECK + (Vector((s * 0.033, -0.066, 1.706)) - NECK) * 1.14
    if NEW_SKULL:  # the sculpt's orbits: 2 cm higher, a touch wider apart
        EYES[side] = Vector((s * 0.039, -0.0815, 1.741))
    bone('fire' + side, EYES[side], EYES[side] + Vector((0, 0, 0.1)), 'head')
    for k_ in range(4):
        bone(f'flm{side}{k_}', EYES[side], EYES[side] + Vector((0, 0, 0.05)), 'fire' + side)
# the cigar he takes from the ashtray in his clip 'cigar' (hidden, scale 0, in every other clip)
_hn = ad.edit_bones['handN']
bone('cigar', _hn.tail.copy(), _hn.tail + (_hn.tail - _hn.head).normalized() * 0.08, 'handN')
bpy.ops.object.mode_set(mode='OBJECT')

# the bone pieces: each follows exactly one bone
for k, o in P.items():
    if k == 'spine':   # the neck's vertebrae: on the chest down in the shirt, blending to the neck, then to the head
        gs = {n_: o.vertex_groups.new(name=n_) for n_ in ('chest', 'neck', 'head')}
        for v in o.data.vertices:
            z = v.co.z
            a_ = smooth(1.47, 1.54, z)      # chest -> neck
            b_ = smooth(1.605, 1.63, z)     # neck -> head (short: a long blend drags vertebrae into the head)
            w_ = {'chest': 1 - a_, 'neck': a_ * (1 - b_), 'head': a_ * b_}
            for n_, x_ in w_.items():
                if x_ > 0.001:
                    gs[n_].add([v.index], x_, 'REPLACE')
    else:
        g = o.vertex_groups.new(name={'skull': 'head'}.get(k, k))
        g.add([v.index for v in o.data.vertices], 1.0, 'REPLACE')
    for p in o.data.polygons:
        p.use_smooth = True
skull = join([P['skull'], P['jaw']], 'skull')   # the head: its own model, its own 2048 picture
bones = join([o for k, o in P.items() if k not in ('skull', 'jaw')], 'bones')

# the suit's weights
gi = {side: suit.vertex_groups['sleeve' + side].index for side in 'PN'}
W8 = {}
for v in suit.data.vertices:
    p = v.co
    side = next((s for s in 'PN' if any(g.group == gi[s] for g in v.groups)), None)
    w = {}
    if side:
        J, E, Wr, _ = arms[side]
        ue = (E - J).normalized()
        uf = (Wr - E).normalized()
        L1, L2 = (E - J).length, (Wr - E).length
        a_ = (p - J).dot(ue)
        sc = 1 - smooth(-0.035, 0.05, a_)                 # the sleeve's head stays with the shoulder briefly
        fo = smooth(-0.06, 0.06, (p - E).dot(ue))         # the elbow
        tu = smooth(0.3 * L1, 0.7 * L1, a_)
        tf = smooth(0.3 * L2, 0.7 * L2, (p - E).dot(uf))
        up_, fw_ = (1 - sc) * (1 - fo), (1 - sc) * fo
        w['chest'] = sc
        w['upperarm' + side] = up_ * (1 - tu)
        w['upperarmTwist' + side] = up_ * tu
        w['forearm' + side] = fw_ * (1 - tf)
        w['forearmTwist' + side] = fw_ * tf
    else:
        r = 1 - smooth(0.92, 1.02, p.z)
        c = smooth(1.12, 1.32, p.z)
        w['root'] = r
        w['chest'] = (1 - r) * c
        w['spine'] = (1 - r) * (1 - c)
        for s in 'PN':
            Js, Es = arms[s][0], arms[s][1]
            # the jacket's body stays on the chest: only a narrow band right round the armhole follows the arm, at
            # most half way (a wider pull dragged the whole side of the jacket out with a slammed arm, a curtain)
            wa = smooth(-0.02, 0.04, (p - Js).dot((Es - Js).normalized())) * (1 - smooth(0.025, 0.07, (p - Js).length)) * 0.5
            wa *= 1 - smooth(Js.z - 0.01, Js.z + 0.05, p.z)   # the shoulder pad keeps its shape on the chest
            if wa > 0:
                for kk in w:
                    w[kk] *= (1 - wa)
                w['upperarm' + s] = wa
    W8[v.index] = w
for g in list(suit.vertex_groups):
    suit.vertex_groups.remove(g)
groups = {}
for vi, w in W8.items():
    for name, val in w.items():
        if val > 0.001:
            if name not in groups:
                groups[name] = suit.vertex_groups.new(name=name)
            groups[name].add([vi], val, 'REPLACE')
# the weights smoothed over the cloth, so a bent elbow or a raised arm folds the sleeve instead of pinching it flat
bpy.ops.object.select_all(action='DESELECT')
suit.select_set(True)
bpy.context.view_layer.objects.active = suit
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.object.vertex_group_smooth(group_select_mode='ALL', factor=0.5, repeat=int(os.environ.get('SMOOTH', 4)))
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)


def make_throat():
    """The inside of his collar: no lid. A short tube of dark cloth lines the collar's inside and runs down into the
    shirt, so a look into the collar sees the vertebrae going down into darkness, not the suit's pale inner faces.
    It follows the chest, as the collar does. Its top is the collar's innermost cloth, sector by sector round the
    neck, a little below the collar's edge."""
    co_ = np.array([v.co[:] for v in suit.data.vertices])
    ctr = np.array([0.0, 0.035])
    d_ = co_[:, :2] - ctr
    r_ = np.hypot(d_[:, 0], d_[:, 1])
    band = (co_[:, 2] > 1.48) & (co_[:, 2] < 1.62) & (r_ > 0.045) & (r_ < 0.14)
    ang = np.arctan2(d_[:, 1], d_[:, 0])
    N_ = 48
    ring = []
    for i in range(N_):
        a0 = -math.pi + 2 * math.pi * i / N_
        m_ = band & (np.abs(((ang - a0 + math.pi) % (2 * math.pi)) - math.pi) < math.pi / N_ * 1.5)
        if not m_.any():
            ring.append(None)
            continue
        j = np.where(m_)[0][np.argmin(r_[m_])]
        ring.append(Vector((ctr[0] + (r_[j] - 0.002) * math.cos(a0), ctr[1] + (r_[j] - 0.002) * math.sin(a0), co_[j, 2] + 0.004)))
    for i in range(N_):
        if ring[i] is None:
            a_, b_ = ring[(i - 1) % N_], ring[(i + 1) % N_]
            ring[i] = (a_ + b_) / 2 if a_ and b_ else Vector((ctr[0], ctr[1], 1.55))
    bm_ = bmesh.new()
    rows = []
    for t_, dz, kr in ((0.0, 0.0, 1.0), (0.5, -0.06, 0.92), (1.0, -0.16, 0.85)):
        rows.append([bm_.verts.new(Vector((ctr[0] + (p_.x - ctr[0]) * kr, ctr[1] + (p_.y - ctr[1]) * kr, p_.z + dz))) for p_ in ring])
    for ra, rb in zip(rows, rows[1:]):
        for i in range(N_):
            bm_.faces.new((ra[i], ra[(i + 1) % N_], rb[(i + 1) % N_], rb[i]))
    me_ = bpy.data.meshes.new('throat')
    bm_.to_mesh(me_)
    bm_.free()
    o_ = bpy.data.objects.new('throat', me_)
    col.objects.link(o_)
    m_ = bpy.data.materials.new('Throat')
    m_.use_nodes = True
    b_ = principled(m_)
    b_.inputs['Base Color'].default_value = (0.01, 0.01, 0.012, 1)
    b_.inputs['Roughness'].default_value = 0.95
    b_.inputs['Emission Color'].default_value = (0.006, 0.006, 0.007, 1)
    b_.inputs['Emission Strength'].default_value = 1.0
    m_.use_backface_culling = False
    me_.materials.append(m_)
    o_.vertex_groups.new(name='chest').add(list(range(len(me_.vertices))), 1.0, 'REPLACE')
    print('THROAT', len(me_.polygons), 'faces')
    return o_


def make_collar_back():
    """The inside of his collar, closed: seen from above or behind with his head hung low, the suit's neck opening
    showed the hollow inside of the jacket. A dark shirt back fills the opening just below the collar's inner edge,
    sagging a little like cloth, with the neck's vertebrae coming up through it. It follows the chest, as the
    collar does. The ring is the collar's innermost cloth, sector by sector round the neck."""
    co_ = np.array([v.co[:] for v in suit.data.vertices])
    ctr = np.array([0.0, 0.035])
    d_ = co_[:, :2] - ctr
    r_ = np.hypot(d_[:, 0], d_[:, 1])
    band = (co_[:, 2] > 1.48) & (co_[:, 2] < 1.62) & (r_ > 0.045) & (r_ < 0.14)
    ang = np.arctan2(d_[:, 1], d_[:, 0])
    N_ = 48
    ring = []
    for i in range(N_):
        a0 = -math.pi + 2 * math.pi * i / N_
        m_ = band & (np.abs(((ang - a0 + math.pi) % (2 * math.pi)) - math.pi) < math.pi / N_ * 1.5)
        if not m_.any():
            ring.append(None)
            continue
        j = np.where(m_)[0][np.argmin(r_[m_])]
        ring.append(Vector((ctr[0] + (r_[j] - 0.004) * math.cos(a0), ctr[1] + (r_[j] - 0.004) * math.sin(a0), co_[j, 2] - 0.012)))
    for i in range(N_):   # gaps (no cloth in a sector) take their neighbours' mean
        if ring[i] is None:
            a_, b_ = ring[(i - 1) % N_], ring[(i + 1) % N_]
            ring[i] = (a_ + b_) / 2 if a_ and b_ else Vector((ctr[0], ctr[1], 1.55))
    bm_ = bmesh.new()
    rnd = random.Random(5)
    rings = []
    for t_ in (1.0, 0.66, 0.33):     # three rings in, each a little lower: the cloth's sag, with a few soft folds
        cz = sum(p_.z for p_ in ring) / N_
        rings.append([bm_.verts.new(Vector((ctr[0] + (p_.x - ctr[0]) * t_, ctr[1] + (p_.y - ctr[1]) * t_,
                                            p_.z * t_ + cz * (1 - t_) - 0.03 * (1 - t_) + rnd.uniform(-0.002, 0.002) * (1 - t_))))
                      for p_ in ring])
    mid = bm_.verts.new(Vector((ctr[0], ctr[1], sum(p_.z for p_ in ring) / N_ - 0.035)))
    for ra, rb in zip(rings, rings[1:]):
        for i in range(N_):
            bm_.faces.new((ra[i], ra[(i + 1) % N_], rb[(i + 1) % N_], rb[i]))
    for i in range(N_):
        bm_.faces.new((rings[-1][i], rings[-1][(i + 1) % N_], mid))
    # and the collar's inside drawn closed round the vertebrae: from its inner edge the dark cloth narrows up to hug
    # the neck (a shirt collar buttoned under the tie's knot), so from below no hollow shows between collar and spine
    cz = sum(p_.z for p_ in ring) / N_
    tube = [rings[0]]
    nk = Vector((0, 0.045, 0))
    for t_ in (0.35, 0.7, 1.0):
        rr = []
        for i, p_ in enumerate(ring):
            c_ = Vector((ctr[0], ctr[1], 0)).lerp(nk, t_)
            d_ = Vector((p_.x - ctr[0], p_.y - ctr[1], 0))
            r0 = d_.length
            rad = r0 + (0.027 - r0) * (t_ ** 0.7)
            # a low dome closing the collar at its rim, rising a little to the vertebrae (no funnel, no hole)
            z_ = p_.z * (1 - t_) + (cz + 0.012) * t_ + 0.004 * math.sin(i * 1.7) * t_ * (1 - t_)
            rr.append(bm_.verts.new(Vector((c_.x + d_.normalized().x * rad, c_.y + d_.normalized().y * rad, z_))))
        tube.append(rr)
    for ra, rb in zip(tube, tube[1:]):
        for i in range(N_):
            bm_.faces.new((ra[i], ra[(i + 1) % N_], rb[(i + 1) % N_], rb[i])).material_index = 1
    bmesh.ops.recalc_face_normals(bm_, faces=bm_.faces)
    bm_.verts.index_update()
    neck_w = {}
    for j, rr in enumerate(tube[1:], 1):
        for v in rr:
            neck_w[v.index] = (0.35, 0.7, 1.0)[j - 1]
    # where each corner lies on the cloth's shading picture: round the neck (u) and from the collar's edge in (v)
    uvt = {}
    for i, v in enumerate(rings[0]):
        uvt[v.index] = (i / N_, 0.0)
    for j, rr in enumerate(tube[1:], 1):
        for i, v in enumerate(rr):
            uvt[v.index] = (i / N_, (0.35, 0.7, 1.0)[j - 1])
    for rr in rings[1:]:
        for i, v in enumerate(rr):
            uvt[v.index] = (i / N_, 1.0)
    uvt[mid.index] = (0.5, 1.0)
    me_ = bpy.data.meshes.new('collar-back')
    bm_.to_mesh(me_)
    bm_.free()
    for p_ in me_.polygons:
        p_.use_smooth = True
    o_ = bpy.data.objects.new('collar-back', me_)
    col.objects.link(o_)
    m_ = bpy.data.materials.new('CollarBack')
    m_.use_nodes = True
    b_ = principled(m_)
    b_.inputs['Base Color'].default_value = (0.02, 0.02, 0.024, 1)
    b_.inputs['Roughness'].default_value = 0.9
    b_.inputs['Emission Color'].default_value = (0.03, 0.03, 0.036, 1)   # (the Explorer shows only emission)
    b_.inputs['Emission Strength'].default_value = 1.0
    me_.materials.append(m_)
    # the shirt's cloth drawn round the neck: pale at the collar's edge, falling into shadow toward the vertebrae, in
    # soft folds (a picture, since the Explorer shows only emission: the shading has to be painted in)
    T_ = 64
    vv, uu = np.mgrid[0:T_, 0:T_] / (T_ - 1.0)
    shade = stage.for_explorer((0.50 - 0.28 * vv ** 0.8) * (0.85 + 0.15 * np.sin(uu * 2 * math.pi * 9 + 1.3 * np.sin(uu * 2 * math.pi * 3))))
    px_ = np.zeros((T_, T_, 4))
    px_[..., 0], px_[..., 1], px_[..., 2], px_[..., 3] = shade, shade * 0.97, shade * 0.92, 1
    m2 = bpy.data.materials.new('CollarShirt')
    m2.use_nodes = True
    b2_ = principled(m2)
    b2_.inputs['Base Color'].default_value = (0, 0, 0, 1)
    b2_.inputs['Roughness'].default_value = 0.85
    t2_ = m2.node_tree.nodes.new('ShaderNodeTexImage')
    t2_.image = stage.image_from('collar-shade', px_[::-1].astype(np.float32), 'PNG')
    m2.node_tree.links.new(t2_.outputs['Color'], b2_.inputs['Emission Color'])
    b2_.inputs['Emission Strength'].default_value = 1.0
    m2.use_backface_culling = False
    me_.materials.clear()
    me_.materials.append(m2)
    uvl = me_.uv_layers.new(name='UVMap')
    for p_ in me_.polygons:
        p_.material_index = 0
        for li in p_.loop_indices:
            uvl.data[li].uv = uvt[me_.loops[li].vertex_index]
    gc_, gn_ = o_.vertex_groups.new(name='chest'), o_.vertex_groups.new(name='neck')
    for v in me_.vertices:
        w_ = neck_w.get(v.index, 0.0)
        gc_.add([v.index], 1.0 - w_, 'REPLACE')
        if w_:
            gn_.add([v.index], w_, 'REPLACE')
    m_.use_backface_culling = False
    print('COLLAR back', len(me_.polygons), 'faces, ring radius', round(sum((p_ - Vector((ctr[0], ctr[1], p_.z))).length for p_ in ring) / N_, 3))
    return o_


for o in (suit, bones, skull):
    o.parent = rig
    m = o.modifiers.new('rig', 'ARMATURE')
    m.object = rig
print(f'BOSS suit {tris(suit)} + bones {tris(bones)} triangles, {len(ad.bones)} bones')


# ───────────────────────── materials ─────────────────────────
# What he is made of, as Cycles sees it when it bakes his light (below). In the game every one of these becomes one
# picture shown as emissive on a black base: the colour, the weave, the hollows and the light all end up in it.
def principled(m):
    return m.node_tree.nodes['Principled BSDF']


def node(nt, kind, **inputs):
    n = nt.nodes.new(kind)
    for k, v in inputs.items():
        n.inputs[k].default_value = v
    return n


def math_node(nt, op, a=None, b=None, clamp=False):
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


def mix_rgb(nt, fac, a, b, blend='MIX'):
    n = nt.nodes.new('ShaderNodeMix')
    n.data_type = 'RGBA'
    n.blend_type = blend
    for sock, v in ((n.inputs[0], fac), (n.inputs[6], a), (n.inputs[7], b)):
        if isinstance(v, (int, float)):
            sock.default_value = v
        elif isinstance(v, tuple):
            sock.default_value = v
        else:
            nt.links.new(v, sock)
    return n.outputs[2]


# the bone: aged ivory, not grey and not brown. Fine pores and a little staining in the hollows; a surface that has a
# soft sheen. Its scale is his own (a man's), the pores read as the grain of old bone at 20 times.
bone_m = bpy.data.materials.new('Bone')
bone_m.use_nodes = True
nt = bone_m.node_tree
b = principled(bone_m)
tc = nt.nodes.new('ShaderNodeTexCoord')
pores = node(nt, 'ShaderNodeTexNoise', Scale=900.0, Detail=4.0, Roughness=0.6)
mott = node(nt, 'ShaderNodeTexNoise', Scale=60.0, Detail=6.0, Roughness=0.55)
cracks = node(nt, 'ShaderNodeTexVoronoi', Scale=140.0)
cracks.feature = 'DISTANCE_TO_EDGE'
for n_ in (pores, mott, cracks):
    nt.links.new(tc.outputs['Object'], n_.inputs['Vector'])
aoN = node(nt, 'ShaderNodeAmbientOcclusion', Distance=0.03)
aoN.samples = 16
ivory = mix_rgb(nt, mott.outputs['Fac'], (0.80, 0.74, 0.60, 1), (0.93, 0.90, 0.81, 1))
# the hollows: a warm grime gathers where the light does not reach
grime = math_node(nt, 'POWER', aoN.outputs['AO'], 1.6)
stain = mix_rgb(nt, grime, (0.42, 0.31, 0.19, 1), ivory)
ramp_c = nt.nodes.new('ShaderNodeMapRange')
ramp_c.inputs['From Min'].default_value = 0.0
ramp_c.inputs['From Max'].default_value = 0.035
nt.links.new(cracks.outputs['Distance'], ramp_c.inputs['Value'])
crack_dark = mix_rgb(nt, ramp_c.outputs['Result'], (0.55, 0.47, 0.36, 1), (1, 1, 1, 1))
base = mix_rgb(nt, 1.0, stain, crack_dark, 'MULTIPLY')
nt.links.new(base, b.inputs['Base Color'])
b.inputs['Roughness'].default_value = 0.34
bump = nt.nodes.new('ShaderNodeBump')
bump.inputs['Strength'].default_value = 0.55
bump.inputs['Distance'].default_value = 0.0006
hmix = math_node(nt, 'ADD', math_node(nt, 'MULTIPLY', pores.outputs['Fac'], 0.6), math_node(nt, 'MULTIPLY', ramp_c.outputs['Result'], 0.4))
nt.links.new(hmix, bump.inputs['Height'])
nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
b.inputs['Subsurface Weight'].default_value = 0.08
b.inputs['Subsurface Radius'].default_value = (0.004, 0.003, 0.002)
bones.data.materials.clear()
bones.data.materials.append(bone_m)
# the skull's sutures: thin wandering seams over the crown (object space: only above the brow)
_sut = node(nt, 'ShaderNodeTexVoronoi', Scale=9.0)
_sut.feature = 'DISTANCE_TO_EDGE'
_sutn = node(nt, 'ShaderNodeTexNoise', Scale=60.0, Detail=4.0)
nt.links.new(tc.outputs['Object'], _sutn.inputs['Vector'])
_sw = nt.nodes.new('ShaderNodeVectorMath')
_sw.operation = 'ADD'
nt.links.new(tc.outputs['Object'], _sw.inputs[0])
_sws = nt.nodes.new('ShaderNodeVectorMath')
_sws.operation = 'SCALE'
_sws.inputs['Scale'].default_value = 0.012
nt.links.new(_sutn.outputs['Color'], _sws.inputs[0])
nt.links.new(_sws.outputs[0], _sw.inputs[1])
nt.links.new(_sw.outputs[0], _sut.inputs['Vector'])
_sep = nt.nodes.new('ShaderNodeSeparateXYZ')
nt.links.new(tc.outputs['Object'], _sep.inputs['Vector'])
_crown = math_node(nt, 'GREATER_THAN', _sep.outputs['Z'], 1.765)
_line = math_node(nt, 'MULTIPLY', math_node(nt, 'LESS_THAN', _sut.outputs['Distance'], 0.0025), _crown)
_bc = b.inputs['Base Color'].links[0].from_socket
nt.links.new(mix_rgb(nt, math_node(nt, 'MULTIPLY', _line, 0.45), _bc, (0.30, 0.22, 0.13, 1)), b.inputs['Base Color'])

skull_m = bone_m.copy()
skull_m.name = 'Skull'
nt = skull_m.node_tree
b = principled(skull_m)
tc = next(n for n in nt.nodes if n.type == 'TEX_COORD')
geo = nt.nodes.new('ShaderNodeNewGeometry')
sk_sep = nt.nodes.new('ShaderNodeSeparateXYZ')
wig = node(nt, 'ShaderNodeTexNoise', Scale=90.0, Detail=6.0, Roughness=0.7)
nt.links.new(tc.outputs['Object'], wig.inputs['Vector'])
wsum = nt.nodes.new('ShaderNodeVectorMath')
wsum.operation = 'MULTIPLY_ADD'
wsum.inputs[1].default_value = (0.006, 0.006, 0.006)
nt.links.new(wig.outputs['Color'], wsum.inputs[0])
nt.links.new(tc.outputs['Object'], wsum.inputs[2])
nt.links.new(wsum.outputs[0], sk_sep.inputs['Vector'])
X, Y, Z = sk_sep.outputs['X'], sk_sep.outputs['Y'], sk_sep.outputs['Z']


def near(val, width):
    return math_node(nt, 'LESS_THAN', math_node(nt, 'ABSOLUTE', val), width)


W_S = 0.0011   # a suture's width: 1.1 mm of his own size
# sagittal: down the middle of the crown, from bregma to lambda
sag = math_node(nt, 'MULTIPLY', near(math_node(nt, 'SUBTRACT', X, 0.003 - 0.003), W_S),
                math_node(nt, 'MULTIPLY', math_node(nt, 'GREATER_THAN', Y, -0.012), math_node(nt, 'LESS_THAN', Y, 0.095)))
sag = math_node(nt, 'MULTIPLY', sag, math_node(nt, 'GREATER_THAN', Z, 1.80))
# coronal: across the crown just behind the brow, bending forward down the sides
cor = near(math_node(nt, 'ADD', math_node(nt, 'SUBTRACT', Y, -0.012), math_node(nt, 'MULTIPLY', math_node(nt, 'MULTIPLY', X, X), 4.0)), W_S)
cor = math_node(nt, 'MULTIPLY', cor, math_node(nt, 'GREATER_THAN', Z, 1.71))
# lambdoid: an upside-down V over the back of the head
lam = near(math_node(nt, 'SUBTRACT', Z, math_node(nt, 'SUBTRACT', 1.835, math_node(nt, 'MULTIPLY', math_node(nt, 'ABSOLUTE', X), 1.7))), W_S * 1.4)
lam = math_node(nt, 'MULTIPLY', lam, math_node(nt, 'GREATER_THAN', Y, 0.04))
sut = math_node(nt, 'MINIMUM', math_node(nt, 'ADD', math_node(nt, 'ADD', sag, cor), lam), 1.0)
# hairline cracks: the edges of a cell pattern, only where a noise lets them run
crk = node(nt, 'ShaderNodeTexVoronoi', Scale=55.0)
crk.feature = 'DISTANCE_TO_EDGE'
nt.links.new(wsum.outputs[0], crk.inputs['Vector'])
crkm = node(nt, 'ShaderNodeTexNoise', Scale=18.0, Detail=3.0)
nt.links.new(tc.outputs['Object'], crkm.inputs['Vector'])
cracks_ = math_node(nt, 'MULTIPLY', math_node(nt, 'LESS_THAN', crk.outputs['Distance'], 0.012),
                    math_node(nt, 'GREATER_THAN', crkm.outputs['Fac'], 0.68))
# pitting: small dark pores scattered over the bone
pit = node(nt, 'ShaderNodeTexVoronoi', Scale=420.0)
nt.links.new(tc.outputs['Object'], pit.inputs['Vector'])
pits = math_node(nt, 'LESS_THAN', pit.outputs['Distance'], 0.07)
# temporal line: a faint arc on each side of the vault
tl = math_node(nt, 'ADD', math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', Y, 0.02), math_node(nt, 'SUBTRACT', Y, 0.02)),
               math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', Z, 1.71), math_node(nt, 'SUBTRACT', Z, 1.71)))
tline = math_node(nt, 'MULTIPLY', near(math_node(nt, 'SUBTRACT', tl, 0.0049), 0.00018),
                  math_node(nt, 'GREATER_THAN', math_node(nt, 'ABSOLUTE', X), 0.055))
# mottled staining: ivory to a yellow-brown, stronger low on the skull and on the teeth
stn = node(nt, 'ShaderNodeTexNoise', Scale=22.0, Detail=8.0, Roughness=0.62)
nt.links.new(tc.outputs['Object'], stn.inputs['Vector'])
stain_amt = math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', stn.outputs['Fac'], 0.42), 1.6, clamp=True)
teeth = math_node(nt, 'MULTIPLY', math_node(nt, 'LESS_THAN', Z, 1.69), math_node(nt, 'LESS_THAN', Y, -0.06))
stain_amt = math_node(nt, 'MAXIMUM', stain_amt, math_node(nt, 'MULTIPLY', teeth, 0.55))
base_c = b.inputs['Base Color'].links[0].from_socket
c1 = mix_rgb(nt, stain_amt, base_c, (0.50, 0.38, 0.22, 1), 'MULTIPLY')
c1 = mix_rgb(nt, math_node(nt, 'MULTIPLY', stain_amt, 0.6), base_c, c1)
# convex rims (orbits, nasal aperture, cheekbones) catch light; hollows gather grime
rim_hi = math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', geo.outputs['Pointiness'], 0.52), 6.0, clamp=True)
rim_lo = math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', 0.48, geo.outputs['Pointiness']), 6.0, clamp=True)
c2 = mix_rgb(nt, math_node(nt, 'MULTIPLY', rim_lo, 0.8), c1, (0.12, 0.08, 0.04, 1))
c2 = mix_rgb(nt, math_node(nt, 'MULTIPLY', rim_hi, 0.35), c2, (0.97, 0.94, 0.86, 1))
lines = math_node(nt, 'MINIMUM', math_node(nt, 'ADD', math_node(nt, 'ADD', sut, math_node(nt, 'MULTIPLY', cracks_, 0.6)),
                                          math_node(nt, 'MULTIPLY', tline, 0.4)), 1.0)
c3 = mix_rgb(nt, math_node(nt, 'MULTIPLY', lines, 0.85), c2, (0.16, 0.10, 0.05, 1))
c3 = mix_rgb(nt, math_node(nt, 'MULTIPLY', pits, 0.5), c3, (0.25, 0.17, 0.09, 1))
nt.links.new(c3, b.inputs['Base Color'])
skb = nt.nodes.new('ShaderNodeBump')
skb.inputs['Strength'].default_value = 0.6
skb.inputs['Distance'].default_value = 0.0008
nt.links.new(math_node(nt, 'SUBTRACT', 1.0, math_node(nt, 'ADD', math_node(nt, 'MULTIPLY', lines, 0.8), math_node(nt, 'MULTIPLY', pits, 0.4))), skb.inputs['Height'])
nt.links.new(skb.outputs['Normal'], b.inputs['Normal'])
b.inputs['Roughness'].default_value = 0.3
if NEW_SKULL:
    # the sculpt keeps its own painted colour and relief; the paint is a tan, brought to the ivory of his hands
    for p_ in skull.data.polygons:
        p_.use_smooth = True
    sm = skull.data.materials[0]
    sm.name = 'Skull'
    nt = sm.node_tree
    b = principled(sm)
    lk = b.inputs['Base Color'].links[0]
    hs = nt.nodes.new('ShaderNodeHueSaturation')
    hs.inputs['Saturation'].default_value = float(os.environ.get('SKULL_SAT', 0.5))
    hs.inputs['Value'].default_value = float(os.environ.get('SKULL_VAL', 1.35))
    src_c = lk.from_socket
    nt.links.new(src_c, hs.inputs['Color'])
    nt.links.new(hs.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.34
    b.inputs['Metallic'].default_value = 0.0
    b.inputs['Subsurface Weight'].default_value = 0.08
    b.inputs['Subsurface Radius'].default_value = (0.004, 0.003, 0.002)
else:
    skull.data.materials.clear()
    skull.data.materials.append(skull_m)
    for p_ in skull.data.polygons:
        p_.use_smooth = True
    # denser geometry so the head's shading and its hollows are not faceted (the source skull has 2,600 faces)
    _bm = bmesh.new()   # (welded first: the imported pieces come as loose triangles, which a subdivision would round
    _bm.from_mesh(skull.data)     # into separate beads)
    bmesh.ops.remove_doubles(_bm, verts=_bm.verts, dist=1e-5)
    _bm.to_mesh(skull.data)
    _bm.free()
    _ss = skull.modifiers.new('ss', 'SUBSURF')
    _ss.levels = 1
    _ss.render_levels = 1
    bpy.ops.object.select_all(action='DESELECT')
    skull.select_set(True)
    bpy.context.view_layer.objects.active = skull
    bpy.ops.object.modifier_move_to_index(modifier='ss', index=0)
    bpy.ops.object.modifier_apply(modifier='ss')

# shirt cuffs at the wrists (off: as modelled they read as plaster casts; CUFFS=1 brings them back)
if os.environ.get('CUFFS'):
    cuff_m = bpy.data.materials.new('Cuff')
    cuff_m.use_nodes = True
    principled(cuff_m).inputs['Base Color'].default_value = (0.80, 0.79, 0.75, 1)
    principled(cuff_m).inputs['Roughness'].default_value = 0.7
    link_m = bpy.data.materials.new('Cufflink')
    link_m.use_nodes = True
    principled(link_m).inputs['Base Color'].default_value = (0.9, 0.66, 0.28, 1)
    principled(link_m).inputs['Metallic'].default_value = 1.0
    principled(link_m).inputs['Roughness'].default_value = 0.25
    bones.data.materials.append(cuff_m)
    bones.data.materials.append(link_m)
    _cuffs = []
    for side in 'PN':
        J, E, Wr, d = arms[side]
        gi_ = None
        near = [v.co for v in suit.data.vertices if (v.co - Wr).length < 0.05 and abs((v.co - Wr).dot(d)) < 0.02]
        rad = (sum(((c - Wr) - d * (c - Wr).dot(d)).length for c in near) / len(near)) if near else 0.045
        r_ = max(0.028, rad * 0.86)
        bm = bmesh.new()
        prof = [(r_ * 0.92, -0.03), (r_, -0.028), (r_ * 1.02, 0.0), (r_ * 1.0, 0.022), (r_ * 0.96, 0.026), (r_ * 0.62, 0.026),
                (r_ * 0.6, 0.0), (r_ * 0.62, -0.03)]
        vs = [bm.verts.new((rr, 0, zz)) for rr, zz in prof]
        es = [bm.edges.new((vs[i], vs[(i + 1) % len(vs)])) for i in range(len(vs))]   # a closed section: a solid band
        bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), angle=2 * math.pi, steps=24, use_merge=True)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me_c = bpy.data.meshes.new('cuff')
        bm.to_mesh(me_c)
        bm.free()
        R_ = Vector((0, 0, 1)).rotation_difference(d).to_matrix().to_4x4()
        me_c.transform(Matrix.Translation(Wr) @ R_)
        co_ = bpy.data.objects.new('cuff', me_c)
        col.objects.link(co_)
        me_c.materials.append(cuff_m)
        co_.vertex_groups.new(name='forearmTwist' + side).add([v.index for v in me_c.vertices], 1.0, 'REPLACE')
        # the cufflink: a small gold disc on the outer side
        bm = bmesh.new()
        bmesh.ops.create_circle(bm, cap_ends=True, segments=12, radius=0.007)
        me_l = bpy.data.meshes.new('link')
        bm.to_mesh(me_l)
        bm.free()
        outside = (d.cross(Vector((0, 0, 1)))).normalized() * (1 if side == 'P' else -1)
        if outside.length < 0.5:
            outside = Vector((1 if side == 'P' else -1, 0, 0))
        me_l.transform(Matrix.Translation(Wr + d * 0.004 + outside * (r_ * 1.04)) @ outside.to_track_quat('Z', 'Y').to_matrix().to_4x4())
        lo_ = bpy.data.objects.new('link', me_l)
        col.objects.link(lo_)
        me_l.materials.append(link_m)
        lo_.vertex_groups.new(name='forearmTwist' + side).add([v.index for v in me_l.vertices], 1.0, 'REPLACE')
        _cuffs += [co_, lo_]
    bpy.ops.object.select_all(action='DESELECT')
    for o_ in _cuffs:
        o_.select_set(True)
    bones.select_set(True)
    bpy.context.view_layer.objects.active = bones
    bpy.ops.object.join()

# the suit: the fabric pieces keep the maker's pattern layout (their UVs run along the cloth's grain), and its picture
# says which piece is shirt (white), tie (striped), lining (blue) or wool (dark). The wool becomes a charcoal worsted
# with a chalk pinstripe and a twill, the shirt a white poplin, the tie a deep red silk; buttons are dark horn.
def pattern_picture():
    """the maker's colour picture of the fabric (the one image that is not a normal map)"""
    for mat in suit.data.materials:
        if not (mat and mat.name.startswith('uniform')):
            continue
        for n_ in mat.node_tree.nodes:
            if n_.type == 'TEX_IMAGE' and n_.image and not any(l.to_node.type == 'NORMAL_MAP' for l in n_.outputs['Color'].links):
                return n_.image
    raise SystemExit('no pattern picture in the suit')


suit_img = pattern_picture()
# metres of cloth per unit of the pattern's UV (to size the stripes): from the wool's own faces
me_ = suit.data
uvl = me_.uv_layers['UVMap']
fab_idx = [i for i, m in enumerate(me_.materials) if m and m.name.startswith('uniform')]
a3 = auv = 0.0
for p in me_.polygons:
    if p.material_index not in fab_idx or len(p.loop_indices) < 3:
        continue
    a3 += p.area
    us = [uvl.data[li].uv for li in p.loop_indices]
    s_ = 0.0
    for k in range(1, len(us) - 1):
        s_ += abs((us[k].x - us[0].x) * (us[k + 1].y - us[0].y) - (us[k + 1].x - us[0].x) * (us[k].y - us[0].y)) / 2
    auv += s_
M_PER_UV = math.sqrt(a3 / max(auv, 1e-9))
print(f'SUIT pattern: {M_PER_UV:.2f} m of cloth per UV unit')

cloth = bpy.data.materials.new('Cloth')
cloth.use_nodes = True
nt = cloth.node_tree
b = principled(cloth)
uvn = nt.nodes.new('ShaderNodeUVMap')
uvn.uv_map = 'UVMap'
src_t = nt.nodes.new('ShaderNodeTexImage')
src_t.image = suit_img
src_t.interpolation = 'Closest'
nt.links.new(uvn.outputs['UV'], src_t.inputs['Vector'])
sep = nt.nodes.new('ShaderNodeSeparateXYZ')
nt.links.new(uvn.outputs['UV'], sep.inputs['Vector'])
lum = nt.nodes.new('ShaderNodeRGBToBW')
nt.links.new(src_t.outputs['Color'], lum.inputs['Color'])
shirt = math_node(nt, 'GREATER_THAN', lum.outputs['Val'], 0.45)
# the tie's pieces sit in one corner of the pattern sheet
in_u = math_node(nt, 'MULTIPLY', math_node(nt, 'GREATER_THAN', sep.outputs['X'], 0.425), math_node(nt, 'LESS_THAN', sep.outputs['X'], 0.50))
in_v = math_node(nt, 'MULTIPLY', math_node(nt, 'GREATER_THAN', sep.outputs['Y'], 0.25), math_node(nt, 'LESS_THAN', sep.outputs['Y'], 0.475))
tie = math_node(nt, 'MULTIPLY', in_u, in_v)
sepc = nt.nodes.new('ShaderNodeSeparateColor')
nt.links.new(src_t.outputs['Color'], sepc.inputs['Color'])
lining = math_node(nt, 'GREATER_THAN', math_node(nt, 'SUBTRACT', sepc.outputs['Blue'], sepc.outputs['Red']), 0.045)
# wool: pinstripes every 1.4 cm of cloth (28 cm on him), a 2 mm twill, a heathered yarn
STRIPE = 0.014
u_m = math_node(nt, 'MULTIPLY', sep.outputs['X'], M_PER_UV / STRIPE)
stripe_w = math_node(nt, 'ABSOLUTE', math_node(nt, 'SUBTRACT', math_node(nt, 'FRACT', u_m), 0.5))
stripe = math_node(nt, 'SUBTRACT', 1.0, math_node(nt, 'MULTIPLY', stripe_w, 22.0), clamp=True)  # 1 on the chalk thread only
tw = math_node(nt, 'MULTIPLY', math_node(nt, 'ADD', sep.outputs['X'], sep.outputs['Y']), M_PER_UV / 0.002)
twill = math_node(nt, 'MULTIPLY', math_node(nt, 'SINE', math_node(nt, 'MULTIPLY', tw, 6.2832)), 0.5)
heather = node(nt, 'ShaderNodeTexNoise', Scale=2600.0, Detail=2.0)
nt.links.new(uvn.outputs['UV'], heather.inputs['Vector'])
wool_base = mix_rgb(nt, heather.outputs['Fac'], (0.030, 0.032, 0.040, 1), (0.060, 0.062, 0.072, 1))
wool = mix_rgb(nt, math_node(nt, 'MULTIPLY', stripe, 0.45), wool_base, (0.36, 0.36, 0.38, 1))
navy = (0.012, 0.012, 0.014, 1)  # the lining: as dark as the wool, never a blue flash
fabric = mix_rgb(nt, lining, wool, navy)
# the tie: red silk with a darker repp stripe across it
# the tie: deep red silk, a fine diagonal rib (4 mm) and a narrow darker repp stripe every 3 cm
diag = math_node(nt, 'ADD', sep.outputs['X'], sep.outputs['Y'])
rib = math_node(nt, 'MULTIPLY', math_node(nt, 'ADD', math_node(nt, 'SINE', math_node(nt, 'MULTIPLY', diag, M_PER_UV / 0.004 * 6.2832)), 1.0), 0.5)
repp = math_node(nt, 'FRACT', math_node(nt, 'MULTIPLY', diag, M_PER_UV / 0.03))
repp = math_node(nt, 'LESS_THAN', repp, 0.14)
tie_c = mix_rgb(nt, repp, (0.30, 0.010, 0.012, 1), (0.10, 0.004, 0.006, 1))
tie_c = mix_rgb(nt, math_node(nt, 'MULTIPLY', rib, 0.22), tie_c, (0.07, 0.002, 0.003, 1))
fabric = mix_rgb(nt, tie, fabric, tie_c)
shirt_c = mix_rgb(nt, heather.outputs['Fac'], (0.78, 0.77, 0.73, 1), (0.86, 0.85, 0.81, 1))
fabric = mix_rgb(nt, shirt, fabric, shirt_c)
nt.links.new(fabric, b.inputs['Base Color'])
# wool has a soft sheen, silk a gloss, cotton is flat
b.inputs['Roughness'].default_value = 0.86
b.inputs['Sheen Weight'].default_value = 0.25
b.inputs['Sheen Roughness'].default_value = 0.4
bumpc = nt.nodes.new('ShaderNodeBump')
bumpc.inputs['Strength'].default_value = 0.25
bumpc.inputs['Distance'].default_value = 0.0004
nt.links.new(math_node(nt, 'ADD', twill, math_node(nt, 'MULTIPLY', stripe, 0.3)), bumpc.inputs['Height'])
nt.links.new(bumpc.outputs['Normal'], b.inputs['Normal'])
horn = bpy.data.materials.new('Horn')
horn.use_nodes = True
hb = principled(horn)
hb.inputs['Base Color'].default_value = (0.035, 0.025, 0.02, 1)
hb.inputs['Roughness'].default_value = 0.25
hb.inputs['Coat Weight'].default_value = 0.5
for i, m in enumerate(suit.data.materials):
    suit.data.materials[i] = cloth if (m and m.name.startswith('uniform')) else horn


def image(name, px):
    h, w = px.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=True)
    img.pixels = px.astype(np.float32).ravel()
    img.pack()
    return img


def value_noise(h, w, octaves=5):
    out = np.zeros((h, w))
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        n = 2 ** (o + 2)
        g = rng.random((n + 2, n + 2))
        ys = np.linspace(0, n, h, endpoint=False)
        xs = np.linspace(0, n, w, endpoint=False)
        y0, x0 = ys.astype(int), xs.astype(int)
        fy, fx = (ys - y0)[:, None], (xs - x0)[None, :]
        a = g[y0][:, x0] * (1 - fx) + g[y0][:, x0 + 1] * fx
        c = g[y0 + 1][:, x0] * (1 - fx) + g[y0 + 1][:, x0 + 1] * fx
        out += (a * (1 - fy) + c * fy) * amp
        tot += amp
        amp *= 0.5
    return out / tot


def emissive(name, img=None, color=(1, 1, 1), strength=1.0, alpha=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = principled(m)
    b.inputs['Base Color'].default_value = (0, 0, 0, 1)
    b.inputs['Emission Strength'].default_value = strength
    b.inputs['Emission Color'].default_value = (*color, 1)
    if img is not None:
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = img
        t.extension = 'CLIP'
        m.node_tree.links.new(t.outputs['Color'], b.inputs['Emission Color'])
        if alpha:
            m.node_tree.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
            m.surface_render_method = 'BLENDED'
    return m


def textured(name, path, rough=0.5, tint=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = principled(m)
    t = m.node_tree.nodes.new('ShaderNodeTexImage')
    t.image = bpy.data.images.load(path)
    mix = m.node_tree.nodes.new('ShaderNodeMixRGB')
    mix.blend_type = 'MULTIPLY'
    mix.inputs[0].default_value = 1.0
    mix.inputs[2].default_value = (tint, tint, tint, 1)
    m.node_tree.links.new(t.outputs['Color'], mix.inputs[1])
    m.node_tree.links.new(mix.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough
    return m


def flat(name, color, rough=0.8, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = principled(m)
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    return m


# ───────────────────────── the fire in his eyes: part of the model ─────────────────────────
# Each eye: a hot ember deep in the socket and two crossed cards that show the flame (the game flips them through the
# flipbook assets/textures/fire-sheet.png, painted by tools/make_fire.py; here they show its first frame). The flame
# cards hang from the eye's own fire bone, whose scale flickers in every clip; the fire's light on the bone is baked.
SHEET = os.path.join(ROOT, 'assets', 'textures', os.environ.get('FIRE_SHEET', 'fire-sheet') + '.png')  # (FIRE_SHEET=fire-sheet-1: a smaller size, to judge)
if os.path.exists(SHEET):
    _s = bpy.data.images.load(SHEET)
    _a = np.array(_s.pixels[:], dtype=np.float32).reshape(_s.size[1], _s.size[0], 4)
    fw_ = _s.size[0] // 8
    first_frame = image('flame0', _a[-fw_:, :fw_].copy())  # the top-left frame (Blender's rows run up)
    bpy.data.images.remove(_s)
else:  # (tools/make_fire.py not run yet)
    first_frame = image('flame0', np.ones((8, 8, 4)))


def card_mat(name, img, frame_uv=True):
    m = emissive(name, img, alpha=True)
    m.use_backface_culling = False
    return m


# Where the fire burns: inside each orbit. Measured on the skull by casting rays at it (the orbit's back wall is at
# y = -0.042 behind the eye's centre, its rims at about -0.07 to -0.08): the root sits a little in front of the back wall.
SOCKET = {side: Vector((EYES[side].x, -0.040 if NEW_SKULL else -0.052, EYES[side].z - 0.004)) for side in 'PN'}  # (the sculpt's back wall: y = -0.029)
_r = np.hypot(*np.mgrid[0:64, 0:64] - 31.5) / 31.5
_gpx = np.zeros((64, 64, 4))
# (on the sculpted skull the orbits are deep enough to read: the glow is an ember at the back of each, small and a
# deep orange, so the hollow stays dark around it; the pack's shallow orbits needed a bright fill instead)
_gpx[..., 0], _gpx[..., 1], _gpx[..., 2] = (1.0, 0.36, 0.07) if NEW_SKULL else (1.0, 0.72, 0.32)
_gpx[..., 3] = np.clip(1 - _r, 0, 1) ** 1.5 * (float(os.environ.get('ORBIT_GLOW', 0.5)) if NEW_SKULL else 1.0)
orbit_m = None
eye_objs = []
glow_m = emissive('EyeGlow', color=(1.0, 0.42, 0.10) if NEW_SKULL else (1.0, 0.82, 0.5), strength=1.0)
flame_objs = {}
orbit_m = card_mat('OrbitGlow', image('orbitglow', _gpx))
_hg = skull.vertex_groups['head'].index
SK_CO = np.array([v.co[:] for v in skull.data.vertices if any(g.group == _hg for g in v.groups)])
FLAME_M = float(os.environ.get('FLAME_MARGIN', 0.016))


def bone_front(x0, hw, z0, z1):
    """the front-most bone (smallest y) across x0 +- hw between heights z0 and z1, or None"""
    m_ = (np.abs(SK_CO[:, 0] - x0) < hw) & (SK_CO[:, 2] >= z0) & (SK_CO[:, 2] < z1)
    return float(SK_CO[m_, 1].min()) if m_.any() else None


def flame_strip(side, x0, yaw, W_, H_):
    """one card as rows (left, right, v) along its path: from inside the orbit out through the opening, in front of
    the brow, then up and back over the forehead, a margin clear of the bone across its width and yaw"""
    e_ = EYES[side]
    ca, sa = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
    w_ = Vector((ca, sa, 0)) * (W_ / 2)
    hw = W_ / 2 * abs(ca) + 0.006
    back = abs(sa) * W_ / 2                   # how far the card's rear edge sits behind its middle
    pts = []
    S = Vector((x0 + (e_.x - x0) * 0.6, SOCKET[side].y - 0.012, e_.z - 0.004))   # (the roots gather in the socket)
    brow = bone_front(x0, hw, e_.z + 0.006, e_.z + 0.045)
    y_out = (brow if brow is not None else e_.y) - FLAME_M - back
    E = Vector((x0, y_out, e_.z + 0.000))
    for t_ in (0.0, 0.33, 0.66, 1.0):          # out through the opening
        pts.append(S.lerp(E, t_))
    z_, y_ = E.z, E.y
    L_ = (E - S).length
    while L_ < H_:
        z_ += 0.012
        f_ = bone_front(x0, hw, z_ - 0.006, z_ + 0.006)
        rise = (z_ - E.z)
        want = (f_ - FLAME_M - back - float(os.environ.get('FLAME_RISE', 0.25)) * rise) if f_ is not None else y_ + 0.004
        y_new = max(y_out - 0.002, min(want, y_ + 0.006))   # bend back toward the forehead, gently, never into it
        if f_ is not None:
            y_new = min(y_new, f_ - FLAME_M - back)
        p_ = Vector((x0, y_new, z_))
        L_ += (p_ - pts[-1]).length
        pts.append(p_)
        y_ = y_new
    total = sum((pts[i + 1] - pts[i]).length for i in range(len(pts) - 1))
    rows, acc = [], 0.0
    for i, p_ in enumerate(pts):
        if i:
            acc += (p_ - pts[i - 1]).length
        k_ = (0.05, 0.2, 0.4, 0.8)[i] if i < 4 else 1.0   # narrow inside the orbit, full width once out of it
        rows.append((p_ - w_ * k_, p_ + w_ * k_, acc / total))
    return rows


for side, s in (('P', 1), ('N', -1)):
    e = EYES[side]
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.008 if NEW_SKULL else 0.018, matrix=Matrix.Translation(SOCKET[side] + Vector((0, 0.006, 0.003))))
    me = bpy.data.meshes.new('eyeglow')
    bm.to_mesh(me)
    bm.free()
    g = bpy.data.objects.new('eyeglow', me)
    col.objects.link(g)
    me.materials.append(glow_m)
    g.vertex_groups.new(name='head').add([v.index for v in me.vertices], 1.0, 'REPLACE')
    eye_objs.append(g)
    # the glow filling the orbit: three small crossed cards inside it (the rim hides their edges)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    gw = 0.034 if NEW_SKULL else 0.062
    for yaw in (0, 60, 120):
        Mx = Matrix.Translation(SOCKET[side] + Vector((0, -0.006, 0.002))) @ Matrix.Rotation(math.radians(yaw), 4, 'Z')
        q = [bm.verts.new(Mx @ Vector(x)) for x in ((-gw / 2, 0, -gw / 2), (gw / 2, 0, -gw / 2), (gw / 2, 0, gw / 2), (-gw / 2, 0, gw / 2))]
        f = bm.faces.new(q)
        for l, t in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
            l[uv].uv = t
    me = bpy.data.meshes.new('orbitglow')
    bm.to_mesh(me)
    bm.free()
    og = bpy.data.objects.new('orbitglow', me)
    col.objects.link(og)
    me.materials.append(orbit_m)
    og.vertex_groups.new(name='head').add([v.index for v in me.vertices], 1.0, 'REPLACE')
    eye_objs.append(og)
    # The flame: two nodes per eye (flameP / flamePB: the game plays each a different frame of the flipbook, the
    # flame standing on the bottom middle of its frame, at one of four sizes). Each node is a fan of narrow cards that
    # start deep in the orbit, come out through its opening in front of the brow ridge and rise, bent back over the
    # forehead, always a margin in front of the bone (measured on the skull here, at every height, across each card's
    # width and its yaw); node B also holds a small bowl of short cards burning inside the socket, hidden by the bone
    # but for the opening. Checked below against the skull at every size the fire bones' flicker gives them.
    for part, cards in (('', ((0.0, -10, 0.044, 0.30), (-0.013, 6, 0.040, 0.27), (0.013, 16, 0.040, 0.27))),
                        ('B', ((0.018, -20, 0.034, 0.22), (-0.018, 20, 0.034, 0.22), (0.0, 0, 0.030, 0.20)))):
        bm = bmesh.new()
        uv = bm.loops.layers.uv.new('UVMap')
        for dx, yaw, W_, H_ in cards:
            x0 = e.x + s * dx
            rows = flame_strip(side, x0, s * yaw, W_, H_)
            prev = None
            n_ = len(rows)
            for i, (pl, pr, vv) in enumerate(rows):
                a_, b_ = bm.verts.new(pl), bm.verts.new(pr)
                if prev:
                    f = bm.faces.new((prev[0], prev[1], b_, a_))
                    for l, t in zip(f.loops, ((0, prev[2]), (1, prev[2]), (1, vv), (0, vv))):
                        l[uv].uv = t
                prev = (a_, b_, vv)
        if part == 'B':   # the bowl in the socket: short crossed cards, the flame's whole frame squeezed into each
            for yaw in (0, 60, 120):
                Mx = Matrix.Translation(SOCKET[side] + Vector((0, -0.014, -0.006))) @ Matrix.Rotation(math.radians(yaw), 4, 'Z')
                q = [bm.verts.new(Mx @ Vector(x)) for x in ((-0.010, 0, 0), (0.010, 0, 0), (0.010, 0, 0.022), (-0.010, 0, 0.022))]
                f = bm.faces.new(q)
                for l, t in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
                    l[uv].uv = t
        me = bpy.data.meshes.new('flame' + side + part)
        bm.to_mesh(me)
        bm.free()
        fl = bpy.data.objects.new('flame' + side + part, me)
        col.objects.link(fl)
        me.materials.append(card_mat('Flame' + side + part, first_frame))
        fl.vertex_groups.new(name='fire' + side).add([v.index for v in me.vertices], 1.0, 'REPLACE')
        fl.parent = rig
        fl.modifiers.new('rig', 'ARMATURE').object = rig
        flame_objs[side + part] = fl
# the flame cards against the bone, at every size the fire bones' flicker gives them (scaled about each eye's fire
# bone: across, up, and in depth): any crossing of a card with the cranium is printed
from mathutils.bvhtree import BVHTree
_sk_polys = [list(p_.vertices) for p_ in skull.data.polygons
             if all(any(g.group == _hg for g in skull.data.vertices[i].groups) for i in p_.vertices)]
_sk_bvh = BVHTree.FromPolygons([v.co.copy() for v in skull.data.vertices], _sk_polys)
for key_, fl_ in flame_objs.items():
    c_ = EYES[key_[0]]
    worst, worst_at = 0, None
    for k_ in (0.8, 1.0, 1.25, 1.5):
        for sx_ in (0.84, 1.16):
            for sy_ in (0.58, 1.0, 1.42):
                vs_ = [Vector((c_.x + (v.co.x - c_.x) * sx_ * k_, c_.y + (v.co.y - c_.y) * k_, c_.z + (v.co.z - c_.z) * sy_ * k_))
                       for v in fl_.data.vertices]
                bt = BVHTree.FromPolygons(vs_, [list(p_.vertices) for p_ in fl_.data.polygons])
                ov = bt.overlap(_sk_bvh)
                # a crossing inside the orbit (behind its rim, hidden by the bone) is not seen; in front of it, it is
                outside = {a_ for a_, b_ in ov if sum((vs_[i] for i in fl_.data.polygons[a_].vertices), Vector()).y / len(fl_.data.polygons[a_].vertices) < c_.y - 0.002}
                if len(outside) > worst:
                    worst = len(outside)
                    worst_at = (k_, sx_, sy_, sorted(round(sum((vs_[i] for i in fl_.data.polygons[a_].vertices), Vector()).z / 4 - c_.z, 3) for a_ in outside)[:6])
    print('FLAME', key_, 'cards', len(fl_.data.polygons), 'crossing the bone in sight at worst', worst, worst_at if worst else '')
    _co = np.array([v.co[:] for v in fl_.data.vertices]) - np.array(c_[:])
    print('   rel eye: x', _co[:, 0].min().round(3), _co[:, 0].max().round(3), 'y', _co[:, 1].min().round(3), _co[:, 1].max().round(3),
          'z', _co[:, 2].min().round(3), _co[:, 2].max().round(3))
    if os.environ.get('FLAME_DEBUG'):
        bt = BVHTree.FromPolygons([v.co.copy() for v in fl_.data.vertices], [list(p_.vertices) for p_ in fl_.data.polygons])
        hit = sorted({a_ for a_, b_ in bt.overlap(_sk_bvh)})
        for a_ in hit[:12]:
            pc = fl_.data.polygons[a_].center
            print('   hit face', a_, 'at', [round(x, 4) for x in pc], 'rel eye', [round(x, 4) for x in (pc - c_)])
eyes = join(eye_objs, 'eyes')
eyes.parent = rig
eyes.modifiers.new('rig', 'ARMATURE').object = rig

# the cigar in his hand: the very cigar that lies in the ashtray (assets/models/set-cigar.glb, built by
# tools/blender/build_set.py: the rolled leaf, the gold-and-red band, the grey ash over the glowing coal, its light baked),
# taken from the set's metres into his own, so that taking it up shows no change. Along the cigar bone: the coal's face
# 0.055 behind the bone's head, the ash's tip 0.079 behind it, the mouth end 0.065 ahead.
_cb = ad.bones['cigar']
_ax = (_cb.tail_local - _cb.head_local).normalized()
_before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'assets', 'models', 'set-cigar.glb'))
_imp = [o for o in bpy.data.objects if o not in _before]
_src = next(o for o in _imp if o.type == 'MESH')
me = _src.data.copy()
me.name = 'cigarHeld'
me.transform(_src.matrix_world)
for o in _imp:
    bpy.data.objects.remove(o, do_unlink=True)
_a25 = math.radians(25)
_set_ax = Vector((math.cos(_a25), math.sin(_a25), 0))          # from its coal toward its mouth end, in the set
_set_lit = Vector((-8.5, 6.0, 0.74)) + _set_ax * 0.55           # the coal's face
me.transform(Matrix.Translation((0, 0, -0.0755)) @ Matrix.Scale(1 / 20.0, 4)
             @ _set_ax.rotation_difference(Vector((0, 0, 1))).to_matrix().to_4x4() @ Matrix.Translation(-_set_lit))
for p_ in me.polygons:
    p_.use_smooth = True
R_ = Vector((0, 0, 1)).rotation_difference(_ax).to_matrix().to_4x4()
me.transform(Matrix.Translation(_cb.head_local + _ax * 0.0205) @ R_)
_zs = [v.co.dot(_ax) - _cb.head_local.dot(_ax) for v in me.vertices]
print('CIGAR held: from', round(min(_zs), 4), 'to', round(max(_zs), 4), 'along its bone,', len(me.vertices), 'vertices')
cigar_held = bpy.data.objects.new('cigarHeld', me)
col.objects.link(cigar_held)
cigar_held.vertex_groups.new(name='cigar').add([v.index for v in me.vertices], 1.0, 'REPLACE')
cigar_held.parent = rig
cigar_held.modifiers.new('rig', 'ARMATURE').object = rig


def bake_lit():
    """Bake his light (rest pose) into one picture for the suit and one for the bone, worn as emissive on a black base.

    The light is the scene's (stage.py): the desk lamp's warm pool on the desk in front of him, which lights him from
    below and from his right-front; the fire in his own sockets; a cold rim from behind. The desk's top is in the bake
    as a lit surface, so its glow comes up under his chin and hands."""
    made = []

    def lamp(kind, loc, energy, color, size, aim=None, spot=None):
        L = bpy.data.lights.new('bakelight', kind)
        L.energy = energy
        L.color = color
        if kind == 'AREA':
            L.size = size
        else:
            L.shadow_soft_size = size
        if kind == 'SPOT':
            L.spot_size = math.radians(spot)
            L.spot_blend = 0.6
        o = bpy.data.objects.new('bakelight', L)
        col.objects.link(o)
        o.location = loc
        if aim is not None:
            o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        made.append(o)
        return o

    k = float(os.environ.get('KEY', 1.0))
    bulb = Vector(stage.set_to_boss(stage.LAMP_BULB))
    pool = Vector(stage.set_to_boss(stage.LAMP_AIM))
    # the lamp itself: a spot down onto its pool (as its shade throws it)
    lamp('SPOT', bulb, 22 * k, stage.LAMP_COLOR, 0.02, aim=pool, spot=120)
    # the pool on the desk, as a lit surface (its light comes up under him)
    pm = bpy.data.materials.new('pool')
    pm.use_nodes = True
    pb_ = principled(pm)
    pb_.inputs['Base Color'].default_value = (0.20, 0.09, 0.04, 1)
    pb_.inputs['Roughness'].default_value = 0.35
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=1.25)
    dme = bpy.data.meshes.new('desk')
    bm.to_mesh(dme)
    bm.free()
    desk = bpy.data.objects.new('desk', dme)
    col.objects.link(desk)
    desk.location = (0, -0.5 - 0.15, WAIST_Z)   # its back edge 0.15 in front of him, he is 0.5 wide
    desk.scale = (1.0, 0.5, 1.0)
    dme.materials.append(pm)
    made.append(desk)
    # Light that only some of him receives (Cycles' light linking), as a cinematographer flags a lamp: the face and
    # hands get the desk's glow from below and a warm key from the lamp's side, the shirt and tie a small spot; the
    # rest of the suit stays in the dark except where the lamp's own pool and the rim reach it.
    def only(light_obj, *objs):
        c = bpy.data.collections.new('recv-' + light_obj.name)
        for o_ in objs:
            c.objects.link(o_)
        light_obj.light_linking.receiver_collection = c
    # the desk's glow from below on the skull (horror light), weaker on the hands
    only(lamp('AREA', (bulb.x * 0.4, -0.40, WAIST_Z + 0.02), 3.2 * k * float(os.environ.get('UNDER', 1.0)), stage.LAMP_COLOR, 0.35,
              aim=(0.0, -0.05, 1.70)), bones, skull)
    # a warm key from the lamp's side only: the far side of the skull falls into shadow
    only(lamp('SPOT', (-0.62, -0.62, 1.50), 1.1 * k * float(os.environ.get('CHEAT', 1.0)), (1.0, 0.72, 0.45), 0.12,
              aim=(0.0, -0.05, 1.70), spot=40), bones, skull)
    # the shirt and tie catch a little of the lamp, from low and in front
    only(lamp('SPOT', (-0.25, -0.75, 1.10), 1.6 * float(os.environ.get('SHIRT', 1.0)), (1.0, 0.78, 0.55), 0.08,
              aim=(0.0, -0.10, 1.45), spot=22), suit)
    # the fire in the sockets lights their walls; the flames above the brow light the forehead and cheekbones
    for side in 'PN':
        lamp('POINT', SOCKET[side] + Vector((0, -0.004, 0.002)), (0.04 if NEW_SKULL else 0.8) * float(os.environ.get('FIRE', 1.0)), (1.0, 0.6, 0.25), 0.01)
    lamp('POINT', (EYES['P'] + EYES['N']) / 2 + Vector((0, -0.07, 0.05)), 0.9 * float(os.environ.get('FIRE', 1.0)),
         (1.0, 0.45, 0.12), 0.05)
    # a broad soft light above on the lamp's side, for the sheen on the brow and crown
    only(lamp('AREA', (-0.45, -0.55, 2.05), 1.6 * k, (1.0, 0.85, 0.7), 0.5, aim=(0.0, -0.05, 1.78)), skull)
    # Bent over (the tantrum's hold, the breath's winded hang) his crown, the back of the skull and the tops of his
    # shoulders face the players: a broad warm light from above and a little in front gives them enough to read, while
    # the face's own light and its dark orbits stay as they were (it comes from above the brow, the orbits stay shut)
    only(lamp('AREA', (0.0, -0.20, 2.32), 1.8 * float(os.environ.get('CROWN', 1.0)), (1.0, 0.82, 0.62), 0.8,
              aim=(0.0, -0.01, 1.80)), skull)
    only(lamp('AREA', (0.0, -0.30, 2.05), 1.4 * float(os.environ.get('SHOULDERS', 1.0)), stage.LAMP_COLOR, 1.0,
              aim=(0.0, 0.08, 1.42)), suit)
    # His black suit's forms given an edge to read by at the fight's distance: a cold rim grazing in from behind at
    # each side (shoulders, sleeves, the lapels' outer edges) and a low warm fill from the lamp's side on the chest,
    # the shirt and the tie; the suit stays a dark mass, now with an outline and a lit shirt-and-tie triangle
    for s_ in (1, -1):   # from behind and a little outside: only the outer contour, as the players see it, catches it
        only(lamp('SPOT', (s_ * 0.30, 0.95, 1.62), 6.0 * float(os.environ.get('SUITRIM', 1.0)), stage.RIM_COLOR, 0.06,
                  aim=(s_ * 0.20, 0.0, 1.40), spot=40), suit)
    only(lamp('AREA', (-0.55, -0.75, 1.10), 1.2 * float(os.environ.get('SUITFILL', 2.5)), stage.LAMP_COLOR, 0.7,
              aim=(0.0, -0.08, 1.36)), suit)
    # the cold rim from behind and above: shoulders and the skull's crown only
    rim = float(os.environ.get('RIM', 1.0))
    # (from high above and only a little behind: the shoulders' tops and the crown catch it, while the back and the
    # sides of the jacket, which the player sees when the fight turns him, stay near black)
    lamp('SPOT', (0.32, 0.22, 2.55), 9 * rim, stage.RIM_COLOR, 0.15, aim=(0.2, 0.02, 1.5), spot=34)
    lamp('SPOT', (-0.32, 0.2, 2.5), 6 * rim, stage.RIM_COLOR, 0.15, aim=(-0.2, 0.02, 1.5), spot=34)
    wd = bpy.data.worlds.new('bakeworld')
    wd.use_nodes = True
    wd.node_tree.nodes['Background'].inputs[0].default_value = (0.004, 0.005, 0.008, 1)
    scene.world = wd
    stage.use_gpu(scene)
    scene.cycles.max_bounces = 6
    eyes.hide_render = True  # their fire is lights here, not cards in front of the face
    cigar_held.hide_render = True
    for fl in flame_objs.values():
        fl.hide_render = True

    def bake_pass(o, img_size, kind, filt, samples):
        img = bpy.data.images.new(f'{o.name}-{kind}', img_size, img_size, alpha=False, float_buffer=True)
        for m in o.data.materials:
            if m is None:
                continue
            nt_ = m.node_tree
            n = nt_.nodes.get('BAKE') or nt_.nodes.new('ShaderNodeTexImage')
            n.name = 'BAKE'
            n.image = img
            nt_.nodes.active = n
        scene.cycles.samples = samples
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type=kind, pass_filter=filt, uv_layer='bake', use_clear=True, margin=6)
        a = np.array(img.pixels[:], dtype=np.float32).reshape(img_size, img_size, 4)[..., :3]
        bpy.data.images.remove(img)
        return a[::-1]  # top row first

    res = int(os.environ.get('BAKE_RES', 2048))
    samples = int(os.environ.get('BAKE_SAMPLES', 192))
    for o, rough, how in ((suit, 0.7, 'pattern'), (bones, 0.45, 'smart'), (skull, 0.38, 'smart')):
        me = o.data
        # the imported meshes come as loose triangles (each its own corners): weld them, or every triangle would be
        # an island of its own in the bake's layout
        bm = bmesh.new()
        bm.from_mesh(me)
        n0 = len(bm.verts)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bm.to_mesh(me)
        bm.free()
        print('WELD', o.name, n0, '->', len(me.vertices))
        if 'UVMap' in me.uv_layers:
            me.uv_layers['UVMap'].active_render = True
        uvb = me.uv_layers.new(name='bake')
        me.uv_layers.active = uvb
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        if how == 'smart':
            bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004, scale_to_bounds=False)
        bpy.ops.object.mode_set(mode='OBJECT')
        if how == 'pattern':
            # the maker's pattern pieces as they lie (upright, so the pinstripes run down the cloth); the buttons each
            # came with a whole square of their own, so they are folded into one dark corner instead
            uvb = me.uv_layers['bake']
            co = np.zeros(len(uvb.data) * 2, dtype=np.float32)
            uvb.data.foreach_get('uv', co)
            co = co.reshape(-1, 2)
            fabric_m = {i for i, m in enumerate(me.materials) if m and m.name == 'Cloth'}
            is_fab = np.zeros(len(uvb.data), dtype=bool)
            for p_ in me.polygons:
                if p_.material_index in fabric_m:
                    is_fab[list(p_.loop_indices)] = True
            orig = co.copy()
            lo, hi = co[is_fab].min(0), co[is_fab].max(0)
            co[is_fab] = (co[is_fab] - lo) / (hi - lo).max() * 0.985 + 0.004
            # the tie's pieces are small on the maker's sheet: turned on their side and enlarged into the room the
            # trousers left at the top, so its silk and weave get more of the picture
            tie_l = is_fab & (orig[:, 0] > 0.425) & (orig[:, 0] < 0.50) & (orig[:, 1] > 0.25) & (orig[:, 1] < 0.475)
            kk = 1.6
            co[tie_l, 0] = 0.335 + (orig[tie_l, 1] - 0.25) * kk
            co[tie_l, 1] = 0.745 + (0.50 - orig[tie_l, 0]) * kk
            co[~is_fab] = (0.996, 0.996)
            uvb.data.foreach_set('uv', co.ravel())
            hi = hi - lo
            print('SUIT pattern fills', np.round((hi - lo), 3))
        lit = stage.bake_light(o, res, samples=samples, cache=os.path.join(ROOT, 'art-src', 'bake-cache', f'boss-{o.name}.npz'))
        if o is suit:
            # A near-black charcoal suit read by its edges: the wool (jacket, waistcoat; found by its dark colour, the
            # pinstripes included by blurring it) is brought down, except where the cold rim catches it; the shirt,
            # collar and tie (bright or red) keep their light, the bright note under the skull.
            colour = np.load(os.path.join(ROOT, 'art-src', 'bake-cache', 'boss-suit.npz'))['colour'].astype(np.float32)
            cb = stage._blur(colour, 3.0)
            red = (cb[..., 0] > 0.12) & (cb[..., 0] > 1.8 * cb[..., 1])
            wool = (cb.max(-1) < 0.30) & ~red
            lining = (cb[..., 2] > cb[..., 0] * 1.15) & (cb.max(-1) < 0.7) & ~red   # the sleeves' blue lining: dark too
            cold = (lit[..., 2] > lit[..., 0] * 1.15) & ~lining
            wool = wool | lining
            kw = np.where(cold, float(os.environ.get('RIMKEEP', 0.5)), float(os.environ.get('WOOL', 0.12)))
            lit = np.where(wool[..., None], lit * kw[..., None], lit)
            d_ = stage.film(lit, float(os.environ.get('BOSS_EXPOSURE', 1.0))).mean(-1)
            shirt = (cb.min(-1) > 0.45)
            print('SUIT light: shirt median', round(float(np.median(d_[shirt])), 3) if shirt.any() else None,
                  'wool p90', round(float(np.percentile(d_[wool], 90)), 3), 'wool p99', round(float(np.percentile(d_[wool], 99)), 3),
                  'wool share', round(float(wool.mean()), 3))
        if o is bones:
            # every hollow of the bone darkened by its own occlusion (sockets, nose, cheeks, temples, between teeth)
            ao = bake_pass(o, res // 2, 'AO', set(), 64)
            ao = stage._up(ao, 2)
            # the bare bones of the arms and hands get a floor of light of their own (in the rest pose they hang in
            # the sleeves' shadow): everything below the collar
            mats = list(o.data.materials)
            pm_ = bpy.data.materials.new('heightmask')
            pm_.use_nodes = True
            ntm = pm_.node_tree
            em = ntm.nodes.new('ShaderNodeEmission')
            tcm = ntm.nodes.new('ShaderNodeTexCoord')
            sz = ntm.nodes.new('ShaderNodeSeparateXYZ')
            mr = ntm.nodes.new('ShaderNodeMapRange')
            mr.inputs['From Min'].default_value = 1.52
            mr.inputs['From Max'].default_value = 1.46
            ntm.links.new(tcm.outputs['Object'], sz.inputs['Vector'])
            ntm.links.new(sz.outputs['Z'], mr.inputs['Value'])
            # (and the neck's vertebrae, wherever they are: they must read as pale bone out of the dark collar)
            at_ = ntm.nodes.new('ShaderNodeAttribute')
            at_.attribute_name = 'spinemask'
            mx_ = ntm.nodes.new('ShaderNodeMath')
            mx_.operation = 'MAXIMUM'
            ntm.links.new(mr.outputs['Result'], mx_.inputs[0])
            ntm.links.new(at_.outputs['Fac'], mx_.inputs[1])
            ntm.links.new(mx_.outputs['Value'], em.inputs['Color'])
            _sg = {g.index for g in o.vertex_groups if g.name in ('chest', 'neck', 'head')}
            _ca = o.data.color_attributes.new('spinemask', 'FLOAT_COLOR', 'POINT')
            for v in o.data.vertices:
                f_ = 1.0 if any(g.group in _sg and g.weight > 0.01 for g in v.groups) else 0.0
                _ca.data[v.index].color = (f_, f_, f_, 1.0)
            ntm.links.new(em.outputs['Emission'], ntm.nodes['Material Output'].inputs['Surface'])
            o.data.materials.clear()
            o.data.materials.append(pm_)
            mask = stage._up(bake_pass(o, res // 4, 'EMIT', set(), 1), 4)[..., :1]
            o.data.materials.clear()
            for m_ in mats:
                o.data.materials.append(m_)
            colour = np.load(os.path.join(ROOT, 'art-src', 'bake-cache', f'boss-{o.name}.npz'))['colour'].astype(np.float32)
            m3 = np.clip(mask, 0, 1)
            lit = lit + colour * np.array(stage.LAMP_COLOR, dtype=np.float32) * 0.75 * m3
            # deep occlusion on the skull; softer on the hands, so the finger bones stay ivory with dark gaps
            lit = lit * (0.12 + 0.88 * np.clip(ao, 0, 1) ** (2.0 - 0.9 * m3))
        if o is skull:
            # the head: every recess near black, the brow, cheekbones and crown keeping their light
            ao = stage._up(bake_pass(o, res // 2, 'AO', set(), 96), 2)
            lit = lit * (0.05 + 0.95 * np.clip(ao, 0, 1) ** 2.6)
            # where on the skull each texel of its picture lies (object space, scaled into 0..1 round the head),
            # so its damage can be drawn in 3D and stay continuous across the layout's islands
            mats = list(o.data.materials)
            pm_ = bpy.data.materials.new('posmap')
            pm_.use_nodes = True
            ntm = pm_.node_tree
            em = ntm.nodes.new('ShaderNodeEmission')
            tcm = ntm.nodes.new('ShaderNodeTexCoord')
            v1 = ntm.nodes.new('ShaderNodeVectorMath')
            v1.operation = 'MULTIPLY_ADD'
            v1.inputs[1].default_value = (2.0, 2.0, 2.0)
            v1.inputs[2].default_value = (0.5, 0.5, 0.5 - 2.0 * 1.70)
            ntm.links.new(tcm.outputs['Object'], v1.inputs[0])
            ntm.links.new(v1.outputs[0], em.inputs['Color'])
            ntm.links.new(em.outputs['Emission'], ntm.nodes['Material Output'].inputs['Surface'])
            o.data.materials.clear()
            o.data.materials.append(pm_)
            pos = bake_pass(o, res, 'EMIT', set(), 1)
            o.data.materials.clear()
            for m_ in mats:
                o.data.materials.append(m_)
            SKULL_DMG['valid'] = np.abs(pos).sum(-1) > 1e-4
            SKULL_DMG['P'] = (pos - np.array((0.5, 0.5, 0.5 - 2.0 * 1.70), dtype=np.float32)) / 2.0
        expo = {bones: float(os.environ.get('BONE_EXPOSURE', 0.55)), skull: float(os.environ.get('SKULL_EXPOSURE', 0.6))}.get(o, float(os.environ.get('BOSS_EXPOSURE', 1.0)))
        disp = stage.film(lit, expo)
        if o is skull:
            SKULL_DMG['disp'] = disp.copy()
        if os.environ.get('DUMP'):
            stage.write_image(os.path.join(os.environ['DUMP'], o.name + '-display.png'), disp)
        out = stage.for_explorer(disp)
        img = stage.image_from(o.name + '-lit', out, 'JPEG')
        print('BAKED', o.name, res, 'mean display', np.round(disp.reshape(-1, 3).mean(0), 3))
        m = bpy.data.materials.new(o.name + '-lit')
        m.use_nodes = True
        b_ = principled(m)
        b_.inputs['Base Color'].default_value = (0, 0, 0, 1)
        b_.inputs['Roughness'].default_value = rough
        uvn = m.node_tree.nodes.new('ShaderNodeUVMap')
        uvn.uv_map = 'bake'
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = img
        m.node_tree.links.new(uvn.outputs['UV'], t.inputs['Vector'])
        m.node_tree.links.new(t.outputs['Color'], b_.inputs['Emission Color'])
        b_.inputs['Emission Strength'].default_value = 1.0
        me.materials.clear()
        me.materials.append(m)
        for p in me.polygons:
            p.material_index = 0
        for n in [u.name for u in me.uv_layers if u.name != 'bake']:
            me.uv_layers.remove(me.uv_layers[n])
    eyes.hide_render = False
    cigar_held.hide_render = False
    for fl in flame_objs.values():
        fl.hide_render = False
    for o in made:
        bpy.data.objects.remove(o)


WAIST_Z = stage.WAIST
weave_shell = None
IDLE_LEN = int(os.environ.get('IDLE_LEN', 300))   # the fight idle: ten seconds
SKULL_DMG = {}   # the skull's baked picture and the place of each of its texels: its damage states are drawn from it


def make_weave_shell():
    """The wool's weave, seen close: a 2048 picture of the whole suit cannot hold a twill, so a second skin of the
    jacket (the wool only: shirt, tie and buttons left out) floats a hair above it and darkens it in a fine tiling
    twill, drawn as a see-through dark layer. Its UVs are the suit's own pattern layout, so the twill runs with the
    cloth's grain everywhere at one scale."""
    me = suit.data.copy()
    o = bpy.data.objects.new('weave', me)
    col.objects.link(o)
    o.parent = rig
    for g in suit.vertex_groups:  # (the weights live in the copied mesh; the names, in the same order, here)
        o.vertex_groups.new(name=g.name)
    # keep only the dark wool (the baked picture tells: bright = shirt, red = tie, the folded corner = buttons)
    px = None
    for n in suit.data.materials[0].node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image:
            px = np.array(n.image.pixels[:], dtype=np.float32).reshape(n.image.size[1], n.image.size[0], 4)
    bm = bmesh.new()
    bm.from_mesh(me)
    uvk = bm.loops.layers.uv['bake']
    drop = []
    H_, W_ = px.shape[:2]
    for f in bm.faces:
        u = sum(l[uvk].uv.x for l in f.loops) / len(f.loops)
        v = sum(l[uvk].uv.y for l in f.loops) / len(f.loops)
        if u > 0.99 and v > 0.99:
            drop.append(f)
            continue
        c = px[min(H_ - 1, int(v * H_)), min(W_ - 1, int(u * W_))][:3]
        if c.max() > 0.42 or (c.max() > 0.2 and c.min() > 0.8 * c.max()) or (c[0] > 0.15 and c[0] > 2.0 * c[1]):
            drop.append(f)
    bmesh.ops.delete(bm, geom=drop, context='FACES')
    # a hair above the cloth: 0.6 mm of his size (1.2 cm on him)
    for v in bm.verts:
        v.co += v.normal * 0.0006
    bm.to_mesh(me)
    bm.free()
    m = bpy.data.materials.new('Weave')
    m.use_nodes = True
    b_ = principled(m)
    b_.inputs['Base Color'].default_value = (0, 0, 0, 1)
    b_.inputs['Roughness'].default_value = 0.9
    # the twill: a 64 x 64 tile, diagonal ribs 8 pixels apart, a little slub
    T = 64
    yy, xx = np.mgrid[0:T, 0:T]
    rib = (np.sin((xx + yy) * 2 * np.pi / 8) + 1) / 2
    slub = np.random.default_rng(4).random((T, T)) * 0.25
    a = np.clip(rib ** 2 * 0.28 + slub * 0.08, 0, 1)
    tile = np.zeros((T, T, 4))
    tile[..., 3] = a
    t = m.node_tree.nodes.new('ShaderNodeTexImage')
    t.image = image('twill', tile)
    t.interpolation = 'Linear'
    uvn = m.node_tree.nodes.new('ShaderNodeUVMap')
    uvn.uv_map = 'bake'
    mp = m.node_tree.nodes.new('ShaderNodeMapping')
    rep_ = float(os.environ.get('WEAVE_REPEAT', 140))
    mp.inputs['Scale'].default_value = (rep_, rep_, 1)
    m.node_tree.links.new(uvn.outputs['UV'], mp.inputs['Vector'])
    m.node_tree.links.new(mp.outputs['Vector'], t.inputs['Vector'])
    m.node_tree.links.new(t.outputs['Alpha'], b_.inputs['Alpha'])
    m.surface_render_method = 'BLENDED'
    me.materials.clear()
    me.materials.append(m)
    for p_ in me.polygons:
        p_.material_index = 0
    o.modifiers.new('rig', 'ARMATURE').object = rig
    print('WEAVE shell', len(me.polygons), 'faces')
    return o


def make_cuffs():
    """A shirt cuff in each sleeve's end: a white band just inside the jacket's sleeve, showing a finger's width past
    it, and the cuff's end closed round the wrist bones (a buttoned cuff), so the sleeve is no longer an open tube with
    the forearm's bones standing in it. On the forearm's lower bone, as the sleeve's end is. Its light is painted (the
    Explorer shows only emission): bright where it shows past the sleeve, falling into shade toward the wrist."""
    sv_ = suit.data.vertices
    objs, T_ = [], 64
    vv, uu = np.mgrid[0:T_, 0:T_] / (T_ - 1.0)
    # v: 0 = deep inside the sleeve, 0.6 = the band's outer end, 0.6..1 = the closing ring toward the wrist
    # what the Explorer should show (display values, turned into the bytes it needs, as the baked pictures are): the
    # narrow band of cuff past the sleeve as light as the collar's shirt, the cuff inside the sleeve and its closed
    # end in deep shade, so the sleeve's end reads dark inside, never a lit disc
    # (v 0.62-0.9: the cuff's end, turned in round the wrist, in soft shade; only the last thin ring at the wrist bones
    # is dark: end-on it reads as a wrist in a cuff, not a hole)
    disp = np.where(vv < 0.30, 0.03, np.where(vv < 0.36, 0.03 + 0.25 * (vv - 0.30) / 0.06, np.where(vv < 0.60, 0.28,
                    np.where(vv < 0.80, 0.28 - 0.20 * (vv - 0.60) / 0.20, 0.08 - 0.05 * np.clip((vv - 0.80) / 0.2, 0, 1)))))
    disp = disp * (0.92 + 0.08 * np.sin(uu * 2 * math.pi * 2))
    band = stage.for_explorer(disp)
    px_ = np.zeros((T_, T_, 4))
    px_[..., 0], px_[..., 1], px_[..., 2], px_[..., 3] = band, band * 0.98, band * 0.94, 1
    m_ = bpy.data.materials.new('Cuff')
    m_.use_nodes = True
    b_ = principled(m_)
    b_.inputs['Base Color'].default_value = (0, 0, 0, 1)
    b_.inputs['Roughness'].default_value = 0.8
    t_ = m_.node_tree.nodes.new('ShaderNodeTexImage')
    t_.image = stage.image_from('cuff-shade', px_[::-1].astype(np.float32), 'PNG')
    m_.node_tree.links.new(t_.outputs['Color'], b_.inputs['Emission Color'])
    b_.inputs['Emission Strength'].default_value = 1.0
    m_.use_backface_culling = False
    for side in 'PN':
        J, E, Wr, d = arms[side]
        gi_ = None
        # the sleeve's end: its ring of cloth nearest the wrist, measured
        gt_ = suit.vertex_groups['forearmTwist' + side].index
        end = [v.co.copy() for v in sv_ if (v.co - Wr).length < 0.06 and -0.045 < (v.co - Wr).dot(d) < 0.0
               and ((v.co - Wr) - d * (v.co - Wr).dot(d)).length < 0.07
               and any(g.group == gt_ and g.weight > 0.5 for g in v.groups)]
        if not end:
            continue
        tip = max((c - Wr).dot(d) for c in end)
        ring = [c for c in end if (c - Wr).dot(d) > tip - 0.01]
        rad = sum(((c - Wr) - d * (c - Wr).dot(d)).length for c in ring) / len(ring)
        r_ = rad * 0.84
        N_ = 32
        R_ = Vector((0, 0, 1)).rotation_difference(d).to_matrix()
        prof = [(r_ * 0.96, tip - 0.030, 0.0), (r_, tip - 0.006, 0.30), (r_, tip - 0.001, 0.35),   # inside the sleeve
                (r_ * 0.93, tip + 0.011, 0.58), (r_ * 0.84, tip + 0.0135, 0.62),                      # the band that shows
                (r_ * 0.60, tip + 0.0145, 0.76), (0.024, tip + 0.0145, 0.90), (0.019, tip + 0.013, 1.0)]  # its end, round the wrist
        bm_ = bmesh.new()
        uvk = bm_.loops.layers.uv.new('UVMap')
        rows = []
        for rr, zz, vq in prof:
            rows.append([bm_.verts.new(Wr + R_ @ Vector((rr * math.cos(2 * math.pi * i / N_), rr * math.sin(2 * math.pi * i / N_), zz)))
                         for i in range(N_)])
        for j in range(len(prof) - 1):
            for i in range(N_):
                f = bm_.faces.new((rows[j][i], rows[j][(i + 1) % N_], rows[j + 1][(i + 1) % N_], rows[j + 1][i]))
                for l, (uq, vq) in zip(f.loops, ((i / N_, prof[j][2]), ((i + 1) / N_, prof[j][2]), ((i + 1) / N_, prof[j + 1][2]), (i / N_, prof[j + 1][2]))):
                    l[uvk].uv = (uq, vq)
        me_ = bpy.data.meshes.new('cuff' + side)
        bm_.to_mesh(me_)
        bm_.free()
        for p_ in me_.polygons:
            p_.use_smooth = True
        o_ = bpy.data.objects.new('cuff' + side, me_)
        col.objects.link(o_)
        me_.materials.append(m_)
        o_.vertex_groups.new(name='forearmTwist' + side).add(list(range(len(me_.vertices))), 1.0, 'REPLACE')
        objs.append(o_)
        print('CUFF', side, 'sleeve end radius', round(rad, 4), 'at', round(tip, 4))
    o_ = join(objs, 'cuffs')
    o_.parent = rig
    o_.modifiers.new('rig', 'ARMATURE').object = rig
    return o_


def make_pharynx():
    """The back of his mouth: a dark lining between the jaw's two branches, well behind the teeth, in front of the
    neck's vertebrae: its top on the head (the palate's back), its bottom on the jaw (the floor of the mouth), so
    it opens with the jaw and stays inside it. With the jaw open the mouth is a dark hollow, and the column of the
    neck behind it never shows through the teeth."""
    bm_ = bmesh.new()
    xs = (-0.034, -0.026, -0.013, 0.0, 0.013, 0.026, 0.034)
    # the three lower rows ride on the jaw, the two upper on the head; the lowest stays above the jaw's lower edge
    # (it hung 2.4 cm below it, a black slab under his chin seen from below)
    zs = (1.572, 1.600, 1.622, 1.645, 1.668) if os.environ.get('PHARYNX_OLD') else (1.607, 1.617, 1.629, 1.645, 1.668)
    # (a U seen from above: its back behind the tongue's root, its sides curving forward along the inside of the
    # jaw's branches, so no view through the open mouth reaches past it)
    yof = lambda x_: -0.010 + 0.008 * (min(abs(x_), 0.026) / 0.026) ** 2 - (0.030 if abs(x_) > 0.03 else 0.0)
    rows = [[bm_.verts.new(Vector((x_ * (0.8 if z_ < 1.59 else 1.0), yof(x_) - 0.010 * (1 - (z_ - 1.6) / 0.068), z_)))
             for x_ in xs] for z_ in zs]
    for j in range(len(zs) - 1):
        for i in range(len(xs) - 1):
            bm_.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
    bm_.verts.index_update()
    jaw_rows = {v.index for r_ in rows[:3] for v in r_}
    me_ = bpy.data.meshes.new('pharynx')
    bm_.to_mesh(me_)
    bm_.free()
    o_ = bpy.data.objects.new('pharynx', me_)
    col.objects.link(o_)
    m_ = bpy.data.materials.new('Pharynx')
    m_.use_nodes = True
    b_ = principled(m_)
    b_.inputs['Base Color'].default_value = (0.0, 0.0, 0.0, 1)    # plain black: no light, no colour, no shine
    b_.inputs['Roughness'].default_value = 1.0
    b_.inputs['Specular IOR Level'].default_value = 0.0
    # seen only from the mouth (its faces look forward, out of the mouth): from below or behind it is not there
    m_.use_backface_culling = not os.environ.get('PHARYNX_OLD')
    me_.materials.append(m_)
    gh_, gj_ = o_.vertex_groups.new(name='head'), o_.vertex_groups.new(name='jaw')
    for v in me_.vertices:
        (gj_ if v.index in jaw_rows else gh_).add([v.index], 1.0, 'REPLACE')
    o_.parent = rig
    o_.modifiers.new('rig', 'ARMATURE').object = rig
    return o_


pharynx = make_pharynx()
cuffs = make_cuffs()
collar_back = make_throat()   # (the cloth lid that closed the collar is gone: the spine is seen going down into it)
collar_back.parent = rig
collar_back.modifiers.new('rig', 'ARMATURE').object = rig

if os.environ.get('EXPORT'):
    bake_lit()
    if not os.environ.get('NO_WEAVE'):
        weave_shell = make_weave_shell()



# ───────────────────────── his fists ─────────────────────────
# The hands are single rigid pieces (open skeleton hands). A closed fist of each is made here from the same bones: the
# hand's pieces are found (each phalanx is its own island), chained finger by finger from the knuckles out, and each
# finger is curled into the palm joint by joint (the thumb folded over them). The fist is a copy of the hand on a bone
# of its own ('fistP' / 'fistN', at the hand); the open hand moves to 'openP' / 'openN'. A clip shows one or the other
# by scale (0 hides), the way the cigar appears in his hand. Made after the bake: the copy keeps the hand's baked light.
FIST = (float(os.environ.get('FIST_MCP', 85)), float(os.environ.get('FIST_PIP', 100)), float(os.environ.get('FIST_DIP', 65)))


FINGER = {}        # side -> {'thumb': [bone names], 'index': [...], ...}
PALM_REST = {}     # side -> the palm's facing in the rest pose (his metres)
HAND_GROUPS = {}   # side -> the vertex groups of the hand's pieces (the hand's own and its fingers')


def make_fingers():
    """The hands' fingers made able to move: the hand's pieces are found (each phalanx is its own island), chained
    finger by finger from the knuckles out, named (the thumb has two phalanges, the fingers three; the index is the
    finger nearest the thumb) and each phalanx hung on a bone of its own, from its knuckle to its tip, its roll turned
    so the bone's Z faces the palm: a turn about the bone's X curls the finger into the palm."""
    me_ = bones.data
    bm_ = bmesh.new()
    bm_.from_mesh(me_)
    bm_.verts.ensure_lookup_table()
    bm_.faces.ensure_lookup_table()
    dl = bm_.verts.layers.deform.active
    gidx = {g.name: g.index for g in bones.vertex_groups}
    plan = {}
    for sd, sx in (('P', 1), ('N', -1)):
        gi_ = gidx['hand' + sd]
        hv = [v for v in bm_.verts if gi_ in v[dl]]
        hset = set(hv)
        hf = [f for f in bm_.faces if all(v in hset for v in f.verts)]
        hb_ = ad.bones['hand' + sd]
        h0, ax_ = hb_.head_local.copy(), (hb_.tail_local - hb_.head_local).normalized()
        palm = Vector((-sx, 0, 0))
        palm = (palm - ax_ * palm.dot(ax_)).normalized()     # the palm faces in, toward his body
        PALM_REST[sd] = palm
        key_ = lambda co: (round(co.x, 5), round(co.y, 5), round(co.z, 5))
        parent_ = {}

        def find(x):
            while parent_[x] != x:
                parent_[x] = parent_[parent_[x]]
                x = parent_[x]
            return x
        for f in hf:
            ks = [key_(v.co) for v in f.verts]
            for k_ in ks:
                parent_.setdefault(k_, k_)
            for k_ in ks[1:]:
                a_, b_ = find(ks[0]), find(k_)
                if a_ != b_:
                    parent_[b_] = a_
        isl = {}
        for f in hf:
            isl.setdefault(find(key_(f.verts[0].co)), []).append(f)
        pieces = []
        for faces_ in isl.values():
            vs = list({v for f in faces_ for v in f.verts})
            ss = [(v.co - h0).dot(ax_) for v in vs]
            lo_, hi_ = min(ss), max(ss)
            pe = sum((v.co for v, s_ in zip(vs, ss) if s_ < lo_ + 0.002), Vector()) / max(1, sum(1 for s_ in ss if s_ < lo_ + 0.002))
            de = sum((v.co for v, s_ in zip(vs, ss) if s_ > hi_ - 0.002), Vector()) / max(1, sum(1 for s_ in ss if s_ > hi_ - 0.002))
            pieces.append({'verts': [v.index for v in vs], 'lo': lo_, 'hi': hi_, 'prox': pe, 'dist': de, 'n': len(vs)})
        phal = [p_ for p_ in pieces if p_['lo'] > 0.040 and p_['n'] > 6]
        phal.sort(key=lambda p_: p_['lo'])
        for p_ in phal:
            cand = [q for q in phal if q is not p_ and q['hi'] < p_['lo'] + 0.004 and (q['dist'] - p_['prox']).length < 0.009]
            p_['up'] = min(cand, key=lambda q: (q['dist'] - p_['prox']).length) if cand else None
        chains = []
        for r_ in [p_ for p_ in phal if p_['up'] is None]:
            ch = [r_]
            while True:
                nxt = [q for q in phal if q.get('up') is ch[-1]]
                if not nxt:
                    break
                ch.append(max(nxt, key=lambda q: q['n']))
            chains.append(ch)
        chains = [c_ for c_ in chains if len(c_) >= 2]
        thumb = min(chains, key=len)
        rest = [c_ for c_ in chains if c_ is not thumb]
        rest.sort(key=lambda c_: (c_[0]['prox'] - thumb[0]['prox']).length)
        names = dict(zip(('index', 'middle', 'ring', 'pinky'), rest))
        names['thumb'] = thumb
        plan[sd] = (names, palm)
        print('FINGERS', sd, {k_: len(v_) for k_, v_ in names.items()})
    bm_.free()
    # the bones
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for sd, (names, palm) in plan.items():
        FINGER[sd] = {}
        for fn, ch in names.items():
            prev = 'hand' + sd
            FINGER[sd][fn] = []
            for j, p_ in enumerate(ch):
                nm_ = f'{fn}{sd}{j + 1}'
                b_ = ad.edit_bones.new(nm_)
                tail_ = p_['dist'] if (p_['dist'] - p_['prox']).length > 0.003 else p_['prox'] + (p_['dist'] - p_['prox']).normalized() * 0.004
                b_.head, b_.tail = p_['prox'], tail_
                b_.parent = ad.edit_bones[prev]
                b_.align_roll(palm)
                prev = nm_
                FINGER[sd][fn].append(nm_)
    bpy.ops.object.mode_set(mode='OBJECT')
    # each phalanx's piece on its own bone
    for sd, (names, palm) in plan.items():
        HAND_GROUPS[sd] = ['hand' + sd]
        gh_ = bones.vertex_groups['hand' + sd]
        for fn, ch in names.items():
            for j, p_ in enumerate(ch):
                nm_ = FINGER[sd][fn][j]
                g_ = bones.vertex_groups.new(name=nm_)
                gh_.remove(p_['verts'])
                g_.add(p_['verts'], 1.0, 'REPLACE')
                HAND_GROUPS[sd].append(nm_)
    print('FINGER bones', sum(len(v_) for d_ in FINGER.values() for v_ in d_.values()))


FINGER_SETS = {    # curl of each joint (degrees: into the palm), for the thumb and the fingers
    'relaxed': {'thumb': (10, 15), 'index': (14, 18, 10), 'middle': (17, 21, 12), 'ring': (21, 24, 14), 'pinky': (25, 27, 16)},
    'open': {'thumb': (0, 2), 'index': (2, 3, 2), 'middle': (2, 3, 2), 'ring': (3, 4, 2), 'pinky': (4, 5, 3)},
    'fist': {'thumb': (50, 60), 'index': (100, 112, 80), 'middle': (102, 112, 80), 'ring': (104, 112, 78), 'pinky': (104, 110, 74)},
    'claw': {'thumb': (25, 30), 'index': (35, 55, 45), 'middle': (35, 55, 45), 'ring': (38, 58, 45), 'pinky': (40, 60, 45)},
    'slack': {'thumb': (15, 20), 'index': (26, 30, 18), 'middle': (28, 32, 20), 'ring': (30, 34, 20), 'pinky': (32, 36, 22)},
    'pick': {'thumb': (60, 45), 'index': (50, 75, 55), 'middle': (52, 78, 55), 'ring': (62, 80, 55), 'pinky': (66, 84, 55)},
    'smoke': {'thumb': (35, 30), 'index': (12, 14, 8), 'middle': (16, 18, 10), 'ring': (60, 70, 45), 'pinky': (70, 78, 50)},
    'point': {'thumb': (35, 20), 'index': (5, 5, 3), 'middle': (80, 95, 60), 'ring': (85, 100, 60), 'pinky': (85, 100, 60)},
}
SPR = float(os.environ.get('SPR', '2.5'))
FINGER_SPREAD = {'open': {'index': -7, 'middle': -2, 'ring': 3, 'pinky': 8},
                 'smoke': {'index': 7 * SPR, 'middle': -5 * SPR, 'ring': -7 * SPR, 'pinky': -9 * SPR}}   # the cigar between index and middle


THUMB_FIT = {}   # (side, preset) -> the thumb's two rotations, fitted to what the hand holds (villain_clips)


def set_fingers(sd, preset, extra=None):
    """curl the fingers of hand sd to a preset (extra: {finger: (added degrees per joint)})"""
    pb_ = rig.pose.bones
    sx = 1 if sd == 'P' else -1
    for fn, names in FINGER[sd].items():
        angs = list(FINGER_SETS[preset][fn])
        if extra and fn in extra:
            angs = [a_ + b_ for a_, b_ in zip(angs, extra[fn])]
        sp = FINGER_SPREAD.get(preset, {}).get(fn, 0)
        for j, nm_ in enumerate(names):
            if fn == 'thumb' and (sd, preset) in THUMB_FIT:
                pb_[nm_].rotation_mode = 'QUATERNION'
                pb_[nm_].rotation_quaternion = THUMB_FIT[(sd, preset)][j]
                continue
            q = Quaternion((1, 0, 0), math.radians(angs[min(j, len(angs) - 1)]))
            if j == 0 and sp:
                q = Quaternion((0, 0, 1), math.radians(sx * sp)) @ q
            pb_[nm_].rotation_mode = 'QUATERNION'
            pb_[nm_].rotation_quaternion = q
    bpy.context.view_layer.update()


make_fingers()


# ───────────────────────── his eyes ─────────────────────────
# "Eyeball - Photorealistic" by TrentPierce (art-src/eye-pierce/eye.glb, CC BY 4.0): a sclera ball with dense red veins
# and an iris disc set in its front (the clear cornea shell is left out: a see-through layer would sort badly against
# the scene's fire sprites; its wet glint is painted into the iris instead). The meshes are read in their own space,
# where the pupil looks along +Y (the file's node transforms tilt the iris on the ball, so they are ignored), turned to
# look out of the socket, sized to the orbit (measured on the skull: as big as fits behind the bony rim, a little
# sunken) and hung on a bone of their own, eyeP / eyeN, at the eyeball's centre, so the clips can make him look.
EYE_SRC = os.path.join(ROOT, 'art-src', 'eye-pierce', 'eye.glb')
EYE_C, EYE_R = {}, {}


def orbit_fit(side):
    """the largest eyeball that sits in this orbit behind its rim (ray casts round the orbit's axis, slice by slice)"""
    from mathutils.bvhtree import BVHTree
    hg_ = skull.vertex_groups['head'].index
    polys = [list(p_.vertices) for p_ in skull.data.polygons
             if all(any(g.group == hg_ for g in skull.data.vertices[i].groups) for i in p_.vertices)]
    bvh = BVHTree.FromPolygons([v.co.copy() for v in skull.data.vertices], polys)
    e_ = EYES[side]
    prof = {}
    for k in range(0, 26):
        y_ = -0.090 + k * 0.002
        rr = []
        for a in range(24):
            d_ = Vector((math.cos(2 * math.pi * a / 24), 0, math.sin(2 * math.pi * a / 24)))
            hit = bvh.ray_cast(Vector((e_.x, y_, e_.z)), d_, 0.06)
            rr.append(hit[3] if hit[0] is not None else 0.06)
        prof[y_] = min(rr)
    rim_y = min((y_ for y_, r_ in prof.items() if r_ < 0.03), default=-0.08)   # where bone first closes round it
    best = (0.008, (rim_y + 0.02))
    for yc in [rim_y + 0.004 + 0.001 * i for i in range(0, 30)]:
        for r in [0.008 + 0.0005 * j for j in range(0, 30)]:
            if yc - r < rim_y + float(os.environ.get('EYE_SINK', 0.004)):   # the front sunk behind the rim, in shadow
                continue
            ok = all((r * r - (y_ - yc) ** 2) <= (rr_ - 0.0012) ** 2 for y_, rr_ in prof.items() if abs(y_ - yc) < r)
            if ok and r > best[0]:
                best = (r, yc)
    print('EYE', side, 'orbit rim at y', round(rim_y, 4), '-> eyeball r', round(best[0], 4), 'centre y', round(best[1], 4))
    return Vector((e_.x, best[1], e_.z)), best[0]


def eye_pictures(img_scl, img_iri):
    """the veined sclera and the iris, pushed: veins and redness kept dense at the game's size, the white brought
    down so it does not glow in the dark room, the iris turned to a smouldering amber with a wet glint"""
    def img(im_):
        w_, h_ = im_.size
        return np.array(im_.pixels[:], dtype=np.float32).reshape(h_, w_, 4)[::-1, :, :3].copy()
    scl = img(img_scl)
    # The sclera: a wet off-white, clearly white from afar but shaded as a ball in a socket (darker toward its rim
    # and under the brow), bloodshot: strong dark-red veins branching in from the corners, reddened at the rim, the
    # cleanest white only in a ring round the iris. (Its picture is laid on the ball straight along the pupil's axis:
    # the picture's middle is round the iris, its edge the sides; the eye's up is toward (-0.6, 0.8) in it.)
    h_, w_ = scl.shape[:2]
    vv, uu = np.mgrid[0:h_, 0:w_] / np.array([h_ - 1, w_ - 1], dtype=np.float32)[:, None, None]
    vv = 1.0 - vv                                                    # (rows top first; uv's v runs up)
    du, dv = (uu - 0.48) / 0.33, (vv - 0.49) / 0.50
    r_uv = np.clip(np.hypot(du, dv), 0, 1)[..., None]
    up_ = np.clip((-0.6 * du + 0.8 * dv), 0, 1)[..., None]
    red = np.clip((scl[..., 0] - scl[..., 1]) * 1.9, 0, 1)[..., None]
    veins = np.clip(red * (0.08 + 1.1 * np.clip((r_uv - 0.30) / 0.45, 0, 1)), 0, 1)
    base = np.array([0.90, 0.86, 0.79], dtype=np.float32)
    vein = np.array([0.42, 0.03, 0.03], dtype=np.float32)
    rimred = np.array([0.75, 0.35, 0.30], dtype=np.float32)
    col_s = base * (1 - veins) + vein * veins
    col_s = col_s * (1 - 0.5 * np.clip((r_uv - 0.7) / 0.3, 0, 1)) + rimred * 0.5 * np.clip((r_uv - 0.7) / 0.3, 0, 1)
    # the brow's shadow: the upper part of the ball falls into darkness under the orbit's roof, soft-edged
    upc = (-0.6 * du + 0.8 * dv)[..., None]                       # how far up the ball (-1 .. 1)
    brow = 1.0 - 0.94 * np.clip((upc + 0.15) / 0.45, 0, 1) ** 1.2
    shade = (1.0 - 0.62 * r_uv ** 1.6) * brow
    disp_s = col_s * shade * float(os.environ.get('SCLERA_LIGHT', 0.70))
    iri = img(img_iri)
    h_, w_ = iri.shape[:2]
    yy, xx = np.mgrid[0:h_, 0:w_] / np.array([h_, w_], dtype=np.float32)[:, None, None]
    rr = np.hypot(xx - 0.5, yy - 0.5)[..., None]
    # the iris: small (a lot of white round it: a mad stare), a pale cold ice-blue to grey with darker spokes taken
    # from the picture's own fibres (its iris squeezed into the smaller circle), a strong dark limbal ring, the pupil
    # a small black pin, one sharp glint; only a faint lift so it holds in the dark
    R_I = 0.19
    src_r = np.clip(rr / R_I * 0.28, 0, 0.5)                       # (sample the picture's iris, 0..0.28, into 0..R_I)
    ang = np.arctan2(yy - 0.5, xx - 0.5)
    sx_ = np.clip(((0.5 + src_r[..., 0] * np.cos(ang)) * w_).astype(int), 0, w_ - 1)
    sy_ = np.clip(((0.5 + src_r[..., 0] * np.sin(ang)) * h_).astype(int), 0, h_ - 1)
    fib = iri[sy_, sx_].mean(-1, keepdims=True)
    ice = np.array([0.66, 0.76, 0.84], dtype=np.float32)
    col_i = np.clip(0.30 + fib * 1.25, 0, 1) * ice * 0.80
    col_i = col_i * np.clip(1 - (rr - (R_I - 0.022)) / 0.022, 0.10, 1)   # the dark limbal ring
    clean = base * 0.62 * float(os.environ.get('SCLERA_LIGHT', 0.70))   # (the ring of white inside the ball's opening: as the
    # sclera round it, a little in shade, so it does not read as a pale disc)
    col_i = np.where(rr > R_I, clean, col_i)                       # (past the iris: the white, as the sclera's middle)
    col_i = np.where(rr < 0.042, 0.01, col_i)                      # the pupil, a small black pin
    # the brow's shadow carried onto the iris: its upper edge clipped by the dark (the eye's up is toward
    # (0.69, -0.72) in this disc's picture, v running up)
    upi = ((xx - 0.5) * 0.69 + ((1 - yy) - 0.5) * -0.72) / 0.236
    col_i = col_i * (1.0 - 0.94 * np.clip((upi + 0.15) / 0.45, 0, 1) ** 1.2)[..., None]
    glint = np.exp(-(((xx - 0.465) ** 2 + (yy - 0.455) ** 2) / (2 * 0.006 ** 2)))[..., None]
    disp_i = np.clip(col_i + glint * 1.3, 0, 1)
    return stage.image_from('eye-sclera', stage.for_explorer(disp_s), 'JPEG'), stage.image_from('eye-iris', stage.for_explorer(disp_i), 'JPEG')


def make_eyeballs():
    before = set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=EYE_SRC)
    new = [o for o in scene.objects if o not in before]
    meshes = {o.data.materials[0].name if o.data.materials else '': o for o in new if o.type == 'MESH'}
    sclera_src = next(o for n_, o in meshes.items() if n_.startswith('Scalera'))
    iris_src = next(o for n_, o in meshes.items() if n_.startswith('Iris'))
    def tex_of(o_):
        for n_ in o_.data.materials[0].node_tree.nodes:
            if n_.type == 'TEX_IMAGE' and n_.image:
                return n_.image
    img_s, img_i = eye_pictures(tex_of(sclera_src), tex_of(iris_src))
    mats = []
    for nm_, im_ in (('EyeSclera', img_s), ('EyeIris', img_i)):
        m_ = bpy.data.materials.new(nm_)
        m_.use_nodes = True
        b_ = principled(m_)
        b_.inputs['Base Color'].default_value = (0, 0, 0, 1)
        b_.inputs['Roughness'].default_value = 0.15
        t_ = m_.node_tree.nodes.new('ShaderNodeTexImage')
        t_.image = im_
        m_.node_tree.links.new(t_.outputs['Color'], b_.inputs['Emission Color'])
        b_.inputs['Emission Strength'].default_value = 1.0
        mats.append(m_)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for side in 'PN':
        c_, r_ = orbit_fit(side)
        EYE_C[side], EYE_R[side] = c_, r_
        b_ = ad.edit_bones.new('eye' + side)
        b_.head, b_.tail = c_, c_ + Vector((0, -0.02, 0))
        b_.parent = ad.edit_bones['head']
    bpy.ops.object.mode_set(mode='OBJECT')
    objs = []
    for side in 'PN':
        # the file's own space (as Blender reads it, Z up): the pupil along +Z, the ball of radius 1 -> turned to look
        # along -Y, out of the socket, sized and placed
        M_ = Matrix.Translation(EYE_C[side]) @ Matrix.Rotation(math.radians(90), 4, 'X') @ Matrix.Scale(EYE_R[side], 4)
        for src, mat in ((sclera_src, mats[0]), (iris_src, mats[1])):
            me_ = src.data.copy()
            me_.transform(M_)
            me_.materials.clear()
            me_.materials.append(mat)
            for p_ in me_.polygons:
                p_.use_smooth = True
            o_ = bpy.data.objects.new('eye' + side, me_)
            col.objects.link(o_)
            o_.vertex_groups.new(name='eye' + side).add(list(range(len(me_.vertices))), 1.0, 'REPLACE')
            objs.append(o_)
    for o in new:
        bpy.data.objects.remove(o)
    eo = join(objs, 'eyeballs')
    decimate(eo, float(os.environ.get('EYE_KEEP', 0.55)))   # (about 5,000 triangles an eye; the veins are in the picture)
    eo.parent = rig
    eo.modifiers.new('rig', 'ARMATURE').object = rig
    print('EYEBALLS', len(eo.data.polygons), 'faces')
    return eo


eyeballs = make_eyeballs()


def _smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def make_eyefire():
    """The fire of his eyes, in the model, so it is on his eyes in every frame of every clip and every blend: four
    nodes the scene shows one at a time (src/office.ts, GltfNodeModifiers): 'eyefire0' a glowing ember with a halo on
    each iris and a soft glow lighting each socket (always on while his fire burns), 'eyefire1' a tongue of flame as
    tall as the socket, 'eyefire2' a flame half a skull high, 'eyefire3' a flame a skull high with two smaller tongues
    beside it. Each flame starts in the socket above the eyeball, leaves through the top of the opening a margin in
    front of the rim, and rises mostly up with a slight lean back over the forehead, never into the bone. It is built
    as a star of three or four crossed cards round its own axis (volume from the front, three-quarter and profile),
    widest just out of the socket and tapering to a point; each card shows its own frame of the painted fire
    (fire-sheet.png) cut into a teardrop that fades to nothing before every edge, white-yellow at the root, orange,
    deep red at the tips. The cards hang on four flame bones per eye that flicker (taller, shorter, side to side,
    6-10 a second, every flame its own way: flame_wobble)."""
    src = bpy.data.images.load(os.path.join(ROOT, 'assets', 'textures', 'fire-sheet.png'))
    S_ = np.array(src.pixels[:], dtype=np.float32).reshape(src.size[1], src.size[0], 4)   # bottom row first
    T = src.size[0] // 8
    A = 256
    atlas = np.zeros((4 * A, 4 * A, 4), dtype=np.float32)
    frames = [(1, 0), (3, 1), (6, 2), (2, 3), (5, 4), (0, 5), (4, 6), (7, 7), (2, 0), (5, 1), (1, 2), (6, 3), (3, 5),
              (7, 6)]
    v_ = np.linspace(0.0, 1.0, A)[:, None]          # up the card (rows, bottom first)
    u_ = np.linspace(0.0, 1.0, A)[None, :]          # across it
    # the teardrop: widest a third of the way up, a point at the top, everything fading out before every edge
    half = 0.42 * _smooth(-0.15, 0.30, v_) * (1.0 - _smooth(0.30, 1.0, v_)) ** 0.85 + 0.02
    shape = _smooth(half + 0.02, half - 0.10, np.abs(u_ - 0.5))
    shape = shape * _smooth(0.0, 0.10, v_) * _smooth(1.0, 0.80, v_) * _smooth(0.0, 0.12, u_) * _smooth(1.0, 0.88, u_)
    for k_, (c_, r_) in enumerate(frames):
        tile = S_[(7 - r_) * T:(8 - r_) * T, c_ * T:(c_ + 1) * T]
        yy = np.clip((np.linspace(0.02, 0.86, A) * T).astype(int), 0, T - 1)
        xx = np.clip((np.linspace(0.18, 0.82, A) * T).astype(int), 0, T - 1)
        crop = tile[yy][:, xx].copy()
        rgb, al = crop[..., :3], crop[..., 3:]
        # white-yellow root, orange body, deep red wisps at the tip; brighter than the sheet (it reads as additive)
        root = _smooth(0.45, 0.05, v_)[..., None]
        tip = _smooth(0.45, 0.95, v_)[..., None]
        rgb = rgb * 1.35
        rgb = rgb * (1 - root * 0.5) + np.array((1.0, 0.95, 0.75)) * root * 0.5 * np.clip(al * 1.4, 0, 1)
        rgb = rgb * (1 - tip) + rgb * np.array((0.95, 0.40, 0.18)) * tip
        al = np.clip(al * 1.5, 0, 1) * shape[..., None]
        ax, ay = k_ % 4, k_ // 4
        atlas[ay * A:(ay + 1) * A, ax * A:(ax + 1) * A] = np.concatenate([np.clip(rgb, 0, 1), al], -1)
    rr = np.hypot(*(np.mgrid[0:A, 0:A] - (A - 1) / 2)) / (A / 2)
    em = np.zeros((A, A, 4), dtype=np.float32)        # the ember: a white-hot core, orange round it
    core = np.clip(1 - rr / 0.35, 0, 1)
    em[..., 0], em[..., 1], em[..., 2] = 1.0, 0.40 + 0.58 * core, 0.08 + 0.75 * core ** 2
    em[..., 3] = np.clip(1 - rr, 0, 1) ** 1.4
    atlas[3 * A:4 * A, 2 * A:3 * A] = em
    gl = np.zeros((A, A, 4), dtype=np.float32)        # the halo / the socket's glow: soft orange, round
    gl[..., 0], gl[..., 1], gl[..., 2] = 1.0, 0.45, 0.10
    gl[..., 3] = np.exp(-(rr / 0.45) ** 2) * (rr < 1)
    atlas[3 * A:4 * A, 3 * A:4 * A] = gl
    bpy.data.images.remove(src)
    img = image('eyefire-atlas', atlas)
    if os.environ.get('EXPORT') and not os.environ.get('NOGLB'):
        stage.write_image(os.path.join(ROOT, 'assets', 'textures', 'eyefire-atlas.png'), atlas[::-1].copy(), 'PNG')
    mat = card_mat('EyeFire', img)

    def tile_uv(k_, u, v):
        ax, ay = k_ % 4, k_ // 4
        return ((ax + 0.01 + 0.98 * u) / 4, (ay + 0.01 + 0.98 * v) / 4)

    def flame_path(side, dx, H_, depth, half_w=0.010):
        """the flame's axis: from the socket above the ball, out through the top of the opening (a margin in front
        of its rim), then up, leaning back a little with the forehead and never nearer it than the margin"""
        e_ = EYE_C[side]
        x0 = e_.x + dx
        S0 = e_ + Vector((dx * 0.5, 0.004, EYE_R[side] * 0.55))
        # (out of the socket only as far as clears the rim, mostly upward: in profile the fire rises along the
        # forehead instead of shooting forward; the margin measured across the card's whole width)
        mg = 0.012 + depth
        zr = e_.z + EYE_R[side] + 0.008
        fr = bone_front(x0, half_w, zr - 0.006, zr + 0.006)
        E0 = Vector((x0, (fr if fr is not None else e_.y - 0.02) - mg, zr + 0.014))
        pts = [S0.lerp(E0, t) for t in (0.0, 0.35, 0.7, 1.0)]
        L_ = (E0 - S0).length
        y_, z_ = E0.y, E0.z
        while L_ < H_:
            z_ += 0.008
            f_ = bone_front(x0, half_w, z_ - 0.005, z_ + 0.005)
            y_new = y_ + 0.008 * 0.35
            if f_ is not None:
                y_new = min(y_new, f_ - mg)
            p_ = Vector((x0, y_new, z_))
            L_ += (p_ - pts[-1]).length
            pts.append(p_)
            y_ = y_new
        return pts

    def star(bm, uv, dl, groups, side, dx, H_, W_, k0, n_cards):
        """a flame: n crossed cards round the axis of flame_path, each its own frame and its own flame bone"""
        angs = ((0, 1.0), (35, 0.6), (-35, 0.6), (90, 0.35))[:n_cards]   # (shallow in depth: close to the bone)
        depth = max(abs(math.sin(math.radians(a))) * w * W_ / 2 for a, w in angs)
        pts = flame_path(side, dx, H_, depth, W_ / 2 + 0.004)
        acc = [0.0]
        for i in range(1, len(pts)):
            acc.append(acc[-1] + (pts[i] - pts[i - 1]).length)
        tot = acc[-1]
        for c_i, (ang, wk) in enumerate(angs):
            gname = f'flm{side}{(k0 + c_i) % 4}'
            if gname not in groups:
                groups.append(gname)
            gi = groups.index(gname)
            tile = (k0 * 3 + c_i * 5 + (side == 'N') * 7) % 14
            prev = None
            for i, p_ in enumerate(pts):
                t_ = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
                lat = Vector((1, 0, 0))
                lat = (lat - t_ * lat.dot(t_)).normalized()
                dep = t_.cross(lat).normalized()
                wv = (lat * math.cos(math.radians(ang)) + dep * math.sin(math.radians(ang))) * (W_ * wk / 2)
                vv = acc[i] / tot
                a_, b_ = bm.verts.new(p_ - wv), bm.verts.new(p_ + wv)
                a_[dl][gi] = 1.0
                b_[dl][gi] = 1.0
                if prev:
                    f = bm.faces.new((prev[0], prev[1], b_, a_))
                    for l, t in zip(f.loops, ((0, prev[2]), (1, prev[2]), (1, vv), (0, vv))):
                        l[uv].uv = tile_uv(tile, *t)
                prev = (a_, b_, vv)

    def quad(bm, uv, dl, groups, gname, centre, size, tile, rot=0):
        if gname not in groups:
            groups.append(gname)
        gi = groups.index(gname)
        Mx = Matrix.Translation(centre) @ Matrix.Rotation(math.radians(rot), 4, 'Y')
        q = [bm.verts.new(Mx @ Vector(x)) for x in ((-size, 0, -size), (size, 0, -size), (size, 0, size), (-size, 0, size))]
        f = bm.faces.new(q)
        for l, t in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
            l[uv].uv = tile_uv(tile, *t)
        for v in q:
            v[dl][gi] = 1.0

    # (lateral offset, length, widest width, cards) of each flame per level; the main one on the eye, tongues beside
    LEVEL_FLAMES = {1: ((0.0, 0.050, 0.026, 3),),
                    2: ((0.0, 0.110, 0.042, 4), (0.012, 0.060, 0.022, 3)),
                    3: ((0.0, 0.215, 0.060, 4), (0.014, 0.120, 0.034, 3), (-0.012, 0.100, 0.030, 3))}
    objs = []
    for lv in range(4):
        bm = bmesh.new()
        uv = bm.loops.layers.uv.new('UVMap')
        dl = bm.verts.layers.deform.verify()
        groups = []
        for side, s_ in (('P', 1), ('N', -1)):
            if lv == 0:
                c0 = EYE_C[side] + Vector((0, -(EYE_R[side] + 0.0015), 0))
                quad(bm, uv, dl, groups, 'eye' + side, c0, 0.0075, 14)                      # the ember on the iris
                quad(bm, uv, dl, groups, 'eye' + side, c0 + Vector((0, -0.001, 0)), 0.018, 15)   # its halo
                quad(bm, uv, dl, groups, 'fire' + side, EYE_C[side] + Vector((0, 0.002, 0.004)), 0.024, 15)  # the socket lit
                continue
            # the socket's opening on fire: a bright core round the ball, and tongues all round the rim (the upper part
            # only at level 1, the upper half at 2, all round at 3), pouring out and curling up, in front of the bone
            quad(bm, uv, dl, groups, 'fire' + side, EYE_C[side] + Vector((0, -(EYE_R[side] + 0.003), 0.002)),
                 EYE_R[side] * (0.9 + 0.35 * lv), 15)
            arc = {1: (55, 125, 3), 2: (10, 170, 7), 3: (-180, 180, 14)}[lv]
            n_t = arc[2]
            for t_i in range(n_t):
                a_d = arc[0] + (arc[1] - arc[0]) * (t_i + 0.5) / n_t
                a_r = math.radians(a_d)
                rad = Vector((math.cos(a_r) * s_, 0, math.sin(a_r)))
                base = EYE_C[side] + rad * (EYE_R[side] * 1.05) + Vector((0, -(EYE_R[side] + 0.006), 0))
                d_ = (rad * 0.55 + Vector((0, 0, 1)) * (0.75 if math.sin(a_r) > -0.3 else 0.35)).normalized()
                d_ = (d_ + Vector((0, -0.25, 0))).normalized()          # (and a little forward, clear of the rim)
                Lt = (0.018 + 0.010 * lv) * (1.25 if math.sin(a_r) > 0.3 else 0.85)
                side_v = d_.cross(Vector((0, -1, 0))).normalized() * (0.007 + 0.003 * lv)
                gname = f'flm{side}{t_i % 4}'
                if gname not in groups:
                    groups.append(gname)
                gi = groups.index(gname)
                q = [bm.verts.new(base - side_v), bm.verts.new(base + side_v), bm.verts.new(base + side_v + d_ * Lt),
                     bm.verts.new(base - side_v + d_ * Lt)]
                f = bm.faces.new(q)
                for l, t in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
                    l[uv].uv = tile_uv((t_i * 3 + lv) % 14, *t)
                for v in q:
                    v[dl][gi] = 1.0
            for j_, (dx, H_, W_, n_) in enumerate(LEVEL_FLAMES[lv]):
                star(bm, uv, dl, groups, side, s_ * dx, H_, W_, j_ * 2 + lv, n_)
        me = bpy.data.meshes.new(f'eyefire{lv}')
        bm.to_mesh(me)
        bm.free()
        o = bpy.data.objects.new(f'eyefire{lv}', me)
        col.objects.link(o)
        for gname in groups:
            o.vertex_groups.new(name=gname)
        me.materials.append(mat)
        o.parent = rig
        o.modifiers.new('rig', 'ARMATURE').object = rig
        objs.append(o)
        # the cards against the bone in sight (in front of the eye's middle), at rest
        if lv:
            vs_ = [v.co.copy() for v in me.vertices]
            bt = BVHTree.FromPolygons(vs_, [list(p_.vertices) for p_ in me.polygons])
            ov = bt.overlap(_sk_bvh)
            seen = {a_ for a_, b_ in ov if sum((vs_[i] for i in me.polygons[a_].vertices), Vector()).y / 4 < EYE_C['P'].y - 0.004}
            print('EYEFIRE', lv, len(me.polygons), 'cards;', len(seen), 'crossing the bone in sight')
        else:
            print('EYEFIRE', lv, len(me.polygons), 'cards')
    return objs


eyefire = make_eyefire()

# ───────────────────────── motion: Mixamo clips onto his bones ─────────────────────────
# A Mixamo FBX (its own skeleton, in a T pose) is read frame by frame and each of his bones is given the same turn in
# the world that its Mixamo bone made from its rest. Their rests differ (Mixamo's arms are out, his hang in the sleeves),
# so each bone carries the fixed turn between the two rests. He faces -Y: his left is +X (P), his right -X (N).
MIXAMO = {'root': 'Hips', 'spine': 'Spine', 'chest': 'Spine2', 'neck': 'Neck', 'head': 'Head',
          'upperarmP': 'LeftArm', 'forearmP': 'LeftForeArm', 'handP': 'LeftHand',
          'upperarmN': 'RightArm', 'forearmN': 'RightForeArm', 'handN': 'RightHand'}
ORDER = ['root', 'spine', 'chest', 'neck', 'head', 'upperarmP', 'forearmP', 'handP', 'upperarmN', 'forearmN', 'handN']


JAW_SIGN = float(os.environ.get('JAW', 1))


def retarget(path, name, step=1):
    before = set(scene.objects)
    bpy.ops.import_scene.fbx(filepath=path)
    new = [o for o in scene.objects if o not in before]
    src = next(o for o in new if o.type == 'ARMATURE')
    act = src.animation_data.action
    f0, f1 = [int(round(v)) for v in act.frame_range]
    find = lambda n: next(b for b in src.pose.bones if b.name.split(':')[-1] == n)
    sb = {k: find(v) for k, v in MIXAMO.items()}
    Y = Vector((0, 1, 0))
    rest_t, rest_s, fix = {}, {}, {}
    for k in ORDER:
        rest_t[k] = ad.bones[k].matrix_local.to_3x3().normalized()
        rest_s[k] = (src.matrix_world.to_3x3() @ sb[k].bone.matrix_local.to_3x3()).normalized()
        fix[k] = (rest_t[k] @ Y).rotation_difference(rest_s[k] @ Y).to_matrix()
    if k:
        fix['root'] = Matrix.Identity(3)  # the hips only lend their turning, he does not lie down with them
    new_act = bpy.data.actions.new(name)
    rig.animation_data_create()
    rig.animation_data.action = new_act
    n = 0
    total = max(1, (f1 - f0) // step)
    keep_turn = 1.0 if 'death' in name else 0.45  # he stands behind a desk: most of the hips' turning is taken out
    loud = any(w in name for w in ('attack', 'slash', 'react', 'death', 'yell', 'impact'))
    for f in range(f0, f1 + 1, step):
        scene.frame_set(f)
        world = {}
        hips = (src.matrix_world.to_3x3() @ sb['root'].matrix.to_3x3()).normalized() @ rest_s['root'].inverted()
        damp = Quaternion().slerp(hips.to_quaternion(), keep_turn).to_matrix() @ hips.inverted()
        for k in ORDER:
            Rs = (src.matrix_world.to_3x3() @ sb[k].matrix.to_3x3()).normalized()
            Rt = damp @ (Rs @ rest_s[k].inverted()) @ fix[k] @ rest_t[k]
            world[k] = Rt
            par = ad.bones[k].parent
            if par is None:
                base = rest_t[k]
            else:
                base = world[par.name] @ rest_t[par.name].inverted() @ rest_t[k]
            q = (base.inverted() @ Rt).to_quaternion()
            if k.startswith(('forearm', 'upperarm')):
                # the turn about the arm's own length is shared: half on the bone, half on its twist bone below
                # (which carries the lower half of the sleeve), so the sleeve turns gradually instead of wringing
                tw = Quaternion((q.w, 0.0, q.y, 0.0))
                half = Quaternion()
                if tw.magnitude > 1e-6:
                    tw.normalize()
                    ang = 2 * math.acos(max(-1.0, min(1.0, tw.w)))
                    if ang > math.pi:
                        ang -= 2 * math.pi
                    lim = math.radians(80 if k.startswith('forearm') else 100)
                    if abs(ang) > lim:   # beyond this a sleeve cannot follow: the rest of the turn is dropped
                        tw = Quaternion((0, 1, 0), math.copysign(lim, ang) * (1 if tw.y >= 0 else -1))
                    half = Quaternion().slerp(tw, 0.5)
                    q = (q @ tw.inverted()) @ half
                    world[k] = base @ q.to_matrix()
                tb = rig.pose.bones[TWIST_OF(k)]
                tb.rotation_mode = 'QUATERNION'
                tb.rotation_quaternion = half
                tb.keyframe_insert('rotation_quaternion', frame=n + 1)
            b_ = rig.pose.bones[k]
            b_.rotation_mode = 'QUATERNION'
            b_.rotation_quaternion = q
            b_.keyframe_insert('rotation_quaternion', frame=n + 1)
        bpy.context.view_layer.update()
        if name == 'typing' and (n % 70) > 14:
            hp_ = (rig.pose.bones['handP'].tail + rig.pose.bones['handN'].tail) / 2
            eye_aim(hp_ + _saccade(name, n, 11, 0.04, 0.0))
        else:
            eye_aim(_EYE_PLAYERS + _saccade(name, n, 15))
        for sd in 'PN':
            rig.pose.bones['eye' + sd].keyframe_insert('rotation_quaternion', frame=n + 1)
        if n % 3 == 0 or n == total:          # the fingers: relaxed, a slow clench, a finger tapping now and then
            for i_, sd in enumerate('PN'):
                cl = 8 * (0.5 + 0.5 * math.sin(n * 0.05 + i_ * 2))
                tap = 14 if (name == 'typing' or (n // 20) % 4 == i_) and (n // 3) % 2 else 0
                set_fingers(sd, 'relaxed', {'index': (tap + cl, cl, 0), 'middle': (cl, cl, 0), 'ring': (cl, cl, 0), 'pinky': (cl, cl, 0)})
                for nm_ in [b for v_ in FINGER[sd].values() for b in v_]:
                    rig.pose.bones[nm_].keyframe_insert('rotation_quaternion', frame=n + 1)
        t = n / total
        jaw = rig.pose.bones['jaw']
        jaw.rotation_mode = 'QUATERNION'
        open_deg = (3 + 17 * math.sin(math.pi * t) ** 2) if loud else (2 + 2 * math.sin(n * 0.21))
        jaw.rotation_quaternion = Quaternion((1, 0, 0), math.radians(JAW_SIGN * open_deg))
        jaw.keyframe_insert('rotation_quaternion', frame=n + 1)
        if n % 2 == 0:
            for i, side in enumerate('PN'):
                fb = rig.pose.bones['fire' + side]
                fb.scale = (1 + 0.16 * math.sin(n * 0.9 + i * 2), 1 + 0.28 * math.sin(n * 1.3 + i) + 0.14 * math.sin(n * 2.9 + i * 3), 1)
                fb.keyframe_insert('scale', frame=n + 1)
        n += 1
    rig.pose.bones['root'].location = (0, 0, 0)  # (the hand-keyed clips move his waist a little: here it stays put)
    rig.pose.bones['root'].keyframe_insert('location', frame=1)
    cg = rig.pose.bones['cigar']
    cg.scale = (0, 0, 0)
    cg.keyframe_insert('scale', frame=1)
    cg.keyframe_insert('scale', frame=max(1, n))
    cg.scale = (1, 1, 1)
    tr = rig.animation_data.nla_tracks.new()
    tr.name = name
    tr.strips.new(name, 1, new_act)
    tr.mute = True
    for o in new:
        bpy.data.objects.remove(o)
    print(f'CLIP {name}: {n} frames')
    return n


# ───────────────────────── his villain clips, keyed by hand ─────────────────────────
# Three more moves made here, not from Mixamo: each starts and ends on the first frame of his idle so it blends in and
# out of it. Poses are built on that idle pose: turns of the spine about his side axis, a two-bone reach of each arm to
# a point (the elbow bent outward and back), the jaw opened, the fire bones flickering every second frame.
_EYE_PLAYERS = Vector((0.0, -0.70, 1.0))      # the players on the desk, about 14 m in front of his pivot


def _saccade(key, f, seg=13, sx=0.08, sz=0.03):
    """a small quick change of where he looks, every so many frames (held between: saccades, not drift)"""
    r_ = random.Random(hash((key, f // seg)) & 0xffffffff)
    return Vector((r_.uniform(-sx, sx), 0.0, r_.uniform(-sz, sz)))


def eye_aim(target=None, head_dir=None, per_eye=None, limit=35.0):
    """turn both eyes to look at target (his metres), or along head_dir (in the head's own frame: -y ahead, +z up);
    per_eye gives each eye its own head-frame direction; the turn is held within limit degrees of straight ahead"""
    pb_ = rig.pose.bones
    bpy.context.view_layer.update()
    h = pb_['head']
    Rh = h.matrix.to_3x3() @ h.bone.matrix_local.to_3x3().inverted()
    ahead = (Rh @ Vector((0, -1, 0))).normalized()
    for sd in 'PN':
        e_ = pb_['eye' + sd]
        e_.rotation_quaternion = Quaternion()
        bpy.context.view_layer.update()
        if per_eye:
            d_ = Rh @ Vector(per_eye[sd])
        elif head_dir is not None:
            d_ = Rh @ Vector(head_dir)
        else:
            d_ = Vector(target) - e_.head
        d_ = d_.normalized()
        ang = ahead.angle(d_)
        if ang > math.radians(limit):
            d_ = ahead.slerp(d_, math.radians(limit) / ang).normalized()
        cur = (e_.matrix.to_3x3() @ Vector((0, 1, 0))).normalized()
        q = cur.rotation_difference(d_).to_matrix().to_4x4()
        T = Matrix.Translation(e_.matrix.translation)
        e_.matrix = T @ q @ T.inverted() @ e_.matrix
        if os.environ.get('EYE_DEBUG') and sd == 'P':
            bpy.context.view_layer.update()
            print('EYEDBG want', [round(x, 2) for x in d_], 'bone y', [round(x, 2) for x in (e_.matrix.to_3x3() @ Vector((0, 1, 0)))],
                  'ahead', [round(x, 2) for x in ahead], 'at', [round(x, 3) for x in e_.head])
    bpy.context.view_layer.update()


def eye_gaze(clip, f):
    """where he looks, clip by clip and frame by frame"""
    P0 = _EYE_PLAYERS + _saccade(clip, f)
    ash_ = Vector(stage.set_to_boss((-8.5, 6.0, 0.9)))
    mug_ = Vector(stage.set_to_boss((12.5, 6.8, 1.0)))
    pen_ = Vector(stage.set_to_boss((2.5, -2.4, 0.24)))
    if clip in ('poundP', 'poundN'):
        sx = 1 if clip == 'poundP' else -1
        return eye_aim(Vector((sx * 0.06, -0.48, 0.97)) + _saccade(clip, f, 9, 0.01, 0.005) if f < 49 else P0)
    if clip == 'smokeIdle':
        if 30 <= f <= 60 or 218 <= f <= 250 or 290 <= f <= 312:
            return eye_aim(P0)
        if 70 <= f <= 214 or 320 <= f <= 380:
            return eye_aim(head_dir=Vector((0.0, -1.0, 0.25)) + _saccade(clip, f, 17, 0.08, 0.04), limit=30)
        return eye_aim(Vector((0.0, -1.4, 1.75)) + _saccade(clip, f, 19, 0.10, 0.04))
    if clip in ('flick', 'cigar'):
        lo, hi = (12, 40) if clip == 'flick' else (12, 42)
        return eye_aim(ash_ + _saccade(clip, f, 9, 0.01, 0.005) if lo <= f < hi else P0)
    if clip == 'swatMug':
        return eye_aim(mug_ if f < 37 else P0)
    if clip == 'swatPen':
        return eye_aim(pen_ if f < 33 else P0)
    if clip == 'tantrum':
        if 52 <= f <= 86:                      # rolled up and back in the roar
            r_ = random.Random(f // 6)
            return eye_aim(head_dir=(r_.uniform(-0.15, 0.15), -0.35, 1.0), limit=40)
        if 94 <= f <= 252:                     # spent: wandering low over the desk, slow, unfocused
            return eye_aim(_EYE_PLAYERS + _saccade(clip, f, 25, 0.30, 0.0) + Vector((0, 0.25, -0.03)))
        return eye_aim(P0)
    if clip == 'breath' and 108 <= f <= 162:   # winded: wandering low
        return eye_aim(_EYE_PLAYERS + _saccade(clip, f, 22, 0.25, 0.0) + Vector((0, 0.3, -0.03)))
    if clip == 'deathSlump':
        if f >= 84:                            # dead: fixed, each eye a little its own way
            return eye_aim(per_eye={'P': (0.20, -1.0, 0.05), 'N': (-0.06, -1.0, 0.18)})
        if f >= 22:
            t_ = (f - 22) / 62.0
            return eye_aim(per_eye={'P': (0.20 * t_, -1.0, 0.05 * t_), 'N': (-0.06 * t_, -1.0, 0.18 * t_)})
        return eye_aim(P0)
    return eye_aim(P0)


def _vnoise(P, scale, seed=0):
    """smooth value noise in 3D, 0..1 (numpy, any shape (..., 3))"""
    q = P * scale
    i0 = np.floor(q).astype(np.int64)
    f = q - i0
    f = f * f * (3 - 2 * f)

    def h(ix, iy, iz):
        n = (ix * 73856093) ^ (iy * 19349663) ^ (iz * 83492791) ^ (seed * 2654435761)
        n = (n ^ (n >> 13)) * 1274126177
        n = n ^ (n >> 16)
        return (n & 0xFFFFFF).astype(np.float32) / float(0xFFFFFF)
    out = 0.0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                wgt = (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) * (f[..., 2] if dz else 1 - f[..., 2])
                out = out + wgt * h(i0[..., 0] + dx, i0[..., 1] + dy, i0[..., 2] + dz)
    return out


def _fbm(P, scale, seed=0, octaves=4):
    a, t, w = 0.0, 0.0, 1.0
    for k in range(octaves):
        a = a + w * _vnoise(P, scale * (2 ** k), seed + k * 17)
        t += w
        w *= 0.5
    return a / t


def _clip_action(name):
    for tr in rig.animation_data.nla_tracks:
        if tr.name == name and tr.strips:
            return tr.strips[0].action
    return None


def flame_wobble():
    """every clip: each flame bone sways (a few degrees, about the card's width and depth) and flickers (its height,
    and a little its width), every flame apart, keyed every second frame; periodic over the clip's length"""
    for nm, ln in CLIPS:
        act = _clip_action(nm)
        if act is None:
            continue
        L = max(ln, 2)
        # the fire bones' old flicker scaled them unevenly (x, y, z apart): under that, the flame bones' turns become a
        # shear the Explorer cannot show (cards thrown off the eyes). Their scale is made even and mild: the same on all
        # three axes, 0.8 to 1.25, never near zero; the flicker is the flame bones' own
        for side in 'PN':
            fcs = {fc.array_index: fc for fc in act.fcurves if fc.data_path == f'pose.bones["fire{side}"].scale'}
            if len(fcs) == 3:
                for kp_y in list(fcs[1].keyframe_points):
                    f_ = kp_y.co.x
                    u_ = min(1.25, max(0.8, kp_y.co.y))
                    for i in (0, 1, 2):
                        fcs[i].keyframe_points.insert(f_, u_, options={'REPLACE', 'FAST'})
                for i in (0, 1, 2):
                    for kp in fcs[i].keyframe_points:
                        kp.co.y = min(1.25, max(0.8, kp.co.y))
                    fcs[i].update()
        for side in 'PN':
            for k_ in range(4):
                bn = f'flm{side}{k_}'
                seed = (k_ + 1) * (3 if side == 'P' else 5)

                def wave(f, comp):
                    tot = 0.0
                    for j, P in enumerate((3.3, 4.6, 7.9)):     # (9, 6.5 and 3.8 a second)
                        n = max(1, round((L - 1) / P))
                        tot += (0.5, 0.33, 0.22)[j] * math.sin(2 * math.pi * n * (f - 1) / (L - 1) + seed * (1.3 + comp) + j * 2.1)
                    return tot
                fr = list(range(1, L + 1))
                rot = [act.fcurves.new(f'pose.bones["{bn}"].rotation_quaternion', index=i, action_group=bn) for i in range(4)]
                sca = [act.fcurves.new(f'pose.bones["{bn}"].scale', index=i, action_group=bn) for i in range(3)]
                for fc in rot + sca:
                    fc.keyframe_points.add(len(fr))
                for j, f in enumerate(fr):
                    q = Euler((math.radians(6 * wave(f, 0.0)), math.radians(5 * wave(f, 1.0)), math.radians(10 * wave(f, 2.0)))).to_quaternion()
                    u_ = 1 + 0.20 * wave(f, 4.0)
                    sc = (u_, u_, u_)
                    for i in range(4):
                        rot[i].keyframe_points[j].co = (f, q[i])
                    for i in range(3):
                        sca[i].keyframe_points[j].co = (f, sc[i])
                for fc in rot + sca:
                    for kp in fc.keyframe_points:
                        kp.interpolation = 'BEZIER'
                        kp.handle_left_type = kp.handle_right_type = 'AUTO_CLAMPED'
                    fc.update()
    print('FLAMES wobble keyed in', len(CLIPS), 'clips')


def rest_match():
    """One rest pose for every clip: the idle's first frame. The Mixamo clips (which begin and end on the dancer's
    own standing pose) are eased into it over their first 10 frames and out of it over their last 10 (not the end of
    'death', which ends dead); the hand-keyed clips are built from it. Then a table: how far each clip's first and
    last frames are from it (the largest turn of any bone, the hands' and skull's moves, in the pivot's metres)."""
    pb = rig.pose.bones
    rig.animation_data.action = _clip_action('idle')
    scene.frame_set(1)
    bpy.context.view_layer.update()
    REST = {b.name: b.rotation_quaternion.copy() for b in pb}
    rest_w = {k: (pb[k].head.copy() if k != 'head' else pb[k].tail.copy()) for k in ('handP', 'handN', 'head')}
    hand_keyed = {'idle', 'lean', 'breath', 'cigar', 'tantrum', 'poundP', 'poundN', 'scytheL', 'scytheR', 'deathSlump',
                  'flick', 'swatMug', 'swatPen', 'smokeIdle'}
    B = 10
    for nm, ln in CLIPS:
        if nm in hand_keyed:
            continue
        act = _clip_action(nm)
        if act is None:
            continue
        rig.animation_data.action = act
        groups = {}
        for fc in act.fcurves:
            if fc.data_path.endswith('rotation_quaternion') and fc.data_path.startswith('pose.bones["'):
                bn = fc.data_path.split('"')[1]
                groups.setdefault(bn, [None] * 4)[fc.array_index] = fc
        spans = [(1, B, True)] + ([] if nm == 'death' else [(ln - B + 1, ln, False)])
        for bn, fcs in groups.items():
            if None in fcs or bn not in REST:
                continue
            for a_, b_, start in spans:
                for f in range(max(1, a_), min(ln, b_) + 1):
                    w = (f - 1) / (B - 1) if start else (ln - f) / (B - 1)
                    w = w * w * (3 - 2 * w)
                    q = Quaternion([fc.evaluate(f) for fc in fcs])
                    r = REST[bn].copy()
                    if r.dot(q) < 0:
                        r.negate()
                    q2 = r.slerp(q, w)
                    for i, fc in enumerate(fcs):
                        fc.keyframe_points.insert(f, q2[i], options={'REPLACE'})
        print('REST eased', nm)
    print('POSE TABLE: clip, length, start: max bone turn deg / hands, skull move (pivot m); end: same')
    for nm, ln in CLIPS:
        act = _clip_action(nm)
        if act is None:
            continue
        rig.animation_data.action = act
        row = []
        for f in (1, ln):
            scene.frame_set(f)
            bpy.context.view_layer.update()
            worst = 0.0
            for bn in ORDER + ['jaw']:
                q, r = pb[bn].rotation_quaternion, REST[bn]
                worst = max(worst, math.degrees(2 * math.acos(min(1.0, abs(q.normalized().dot(r.normalized()))))))
            mv = max((((pb[k].head if k != 'head' else pb[k].tail) - rest_w[k]).length * SIZE) for k in rest_w)
            row.append(f'{worst:5.1f} deg {mv:5.2f} m')
        print(f'POSE {nm:11s} {ln:4d}  start {row[0]}  end {row[1]}')
    # the documented hand-offs: deathSlump starts from the tantrum's hold
    for (na, fa), (nb, fb_) in ((('tantrum', 200), ('deathSlump', 1)),):
        aa, ab = _clip_action(na), _clip_action(nb)
        if aa is None or ab is None:
            continue
        poses = []
        for act_, f_ in ((aa, fa), (ab, fb_)):
            rig.animation_data.action = act_
            scene.frame_set(f_)
            bpy.context.view_layer.update()
            poses.append(({bn: pb[bn].rotation_quaternion.copy() for bn in ORDER + ['jaw']},
                          {k: (pb[k].head if k != 'head' else pb[k].tail).copy() for k in rest_w}))
        worst = max(math.degrees(2 * math.acos(min(1.0, abs(poses[0][0][bn].normalized().dot(poses[1][0][bn].normalized())))))
                    for bn in poses[0][0])
        mv = max((poses[0][1][k] - poses[1][1][k]).length * SIZE for k in rest_w)
        print(f'POSE hand-off {na}@{fa} -> {nb}@{fb_}: {worst:5.1f} deg {mv:5.2f} m')
    rig.animation_data.action = None


def skull_damage():
    """His skull broken by the players' stomps, in three states drawn into its own baked picture (the 'bake' layout,
    unchanged): d1 after three stomps, d2 after six, d3 after nine. The fractures are drawn on the skull in 3D, from
    the point of the temple that is uppermost while he lies on the desk in the tantrum's hold (where they stomp):
    radial cracks running out from it with branches, ring cracks round it, each a dark fissure with a light chipped
    lip on one side and a thin shadow on the other, an ember deep in the widest; by d2 a piece of the temple gone, by
    d3 a hole and a wedge of the vault missing (dark inside, an ember at the bottom), two front teeth broken; soot and
    scorch round the orbits from his own fire."""
    if 'disp' not in SKULL_DMG or 'P' not in SKULL_DMG:
        return
    from mathutils.bvhtree import BVHTree
    from mathutils import kdtree
    disp0, P, valid = SKULL_DMG['disp'], SKULL_DMG['P'], SKULL_DMG['valid']
    me = skull.data
    verts = np.array([v.co[:] for v in me.vertices], dtype=np.float64)
    bvh = BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [list(p_.vertices) for p_ in me.polygons])
    # the blow's point: the skull's highest point while he lies in the tantrum's hold
    hb = rig.pose.bones['head']
    act0 = rig.animation_data.action
    rig.animation_data.action = bpy.data.actions['tantrum']
    scene.frame_set(150)
    bpy.context.view_layer.update()
    R_ = (hb.matrix @ hb.bone.matrix_local.inverted()).to_3x3()
    up = np.array((R_.inverted() @ Vector((0, 0, 1))).normalized()[:])
    # where the players stomp: the fight's point on top of his skull in the hold, (1.72, 3.65, -10.99) in the
    # pivot's metres (src: the fight's stomp; x = his left); the skull's vertex nearest it in the hold, at rest
    stomp = Vector((1.72 / 20.0, -10.99 / 20.0, 3.65 / 20.0 + 0.97))
    dg_ = bpy.context.evaluated_depsgraph_get()
    ev_ = skull.evaluated_get(dg_)
    posed = np.array([v.co[:] for v in ev_.data.vertices])
    vi_ = int(np.argmin(np.linalg.norm(posed - np.array(stomp[:]), axis=1)))
    print('SKULL DAMAGE stomp point to the nearest vertex', round(float(np.linalg.norm(posed[vi_] - np.array(stomp[:]))), 4))
    rig.animation_data.action = act0
    scene.frame_set(1)
    cranium = verts[verts[:, 2] > 1.70]
    C = cranium.mean(0)
    I = verts[vi_]
    loc, nI, _, _ = bvh.find_nearest(Vector(I))
    I, nI = np.array(loc[:]), np.array(nI[:])
    print('SKULL DAMAGE blow at', I.round(4), '(his', 'left' if I[0] > 0 else 'right', 'side), up in the hold', up.round(2))
    rng = np.random.default_rng(int(os.environ.get('CRACK_SEED', 11)))

    def proj(p_):
        l_, n_, _, _ = bvh.find_nearest(Vector(p_))
        return np.array(l_[:]), np.array(n_[:])

    def rot(d, n, a):
        return d * math.cos(a) + np.cross(n, d) * math.sin(a) + n * np.dot(n, d) * (1 - math.cos(a))

    t1 = np.cross(nI, (0, 0, 1.0))
    if np.linalg.norm(t1) < 1e-3:
        t1 = np.cross(nI, (1.0, 0, 0))
    t1 /= np.linalg.norm(t1)
    t2 = np.cross(nI, t1)
    samples = []   # (point, s: the path's length from the blow, width, tangent, normal)

    def add_path(pts, s0, w_at):
        pts = np.array(pts)
        seg = np.linalg.norm(np.diff(pts, axis=0), axis=1)
        sc = np.concatenate([[0], np.cumsum(seg)])
        L = sc[-1] if sc[-1] > 0 else 1e-6
        for k_ in range(len(pts) - 1):
            a, b = pts[k_], pts[k_ + 1]
            n_ = max(1, int(seg[k_] / 0.00012))
            tg = (b - a) / max(seg[k_], 1e-9)
            for j in range(n_):
                q = a + (b - a) * (j / n_)
                u = (sc[k_] + seg[k_] * j / n_)
                samples.append((q, s0 + u, w_at(u / L), tg))

    mains = []

    def grow(p0, d0, length, w0, depth, s0, wiggle=0.30):
        pts = [p0]
        p_, d = p0.copy(), d0.copy()
        step = 0.0025
        for i in range(int(length / step)):
            _, n_ = proj(p_)
            d = d - n_ * np.dot(d, n_)
            d /= max(np.linalg.norm(d), 1e-9)
            d = rot(d, n_, rng.normal(0, wiggle))
            q, _ = proj(p_ + d * step * (0.7 + 0.6 * rng.random()))
            pts.append(q)
            p_ = q
            if depth < 2 and i > 2 and rng.random() < 0.10:
                dd = rot(d, n_, (1 if rng.random() < 0.5 else -1) * rng.uniform(0.5, 1.0))
                rest = length - i * step
                grow(q.copy(), dd, rest * rng.uniform(0.25, 0.55), w0 * 0.55, depth + 1, s0 + i * step + 0.004)
        add_path(pts, s0, lambda t, w0=w0: max(0.00022, w0 * (1 - t) ** 0.8))
        return pts

    NR = 7
    for k_ in range(NR):
        a = 2 * math.pi * (k_ + rng.uniform(-0.25, 0.25)) / NR
        d0 = t1 * math.cos(a) + t2 * math.sin(a)
        mains.append((a, grow(I.copy(), d0, rng.uniform(0.075, 0.125), 0.0015, 0, 0.0)))
    # ring cracks: between neighbouring radial cracks, at three distances from the blow
    mains.sort(key=lambda m_: m_[0])
    for rho, w0 in ((0.011, 0.0011), (0.021, 0.0009), (0.034, 0.0007)):
        for k_ in range(NR):
            if rng.random() < 0.25:
                continue
            pa, pb = np.array(mains[k_][1]), np.array(mains[(k_ + 1) % NR][1])
            ia = int(np.argmin(np.abs(np.linalg.norm(pa - I, axis=1) - rho)))
            ib = int(np.argmin(np.abs(np.linalg.norm(pb - I, axis=1) - rho)))
            A, B = pa[ia], pb[ib]
            pts = []
            for j in range(13):
                t = j / 12
                mid = A + (B - A) * t
                dirr = mid - I
                dirr /= max(np.linalg.norm(dirr), 1e-9)
                q = I + dirr * rho * (1 + 0.10 * rng.normal()) if 0 < j < 12 else mid
                q, _ = proj(q)
                pts.append(q)
            add_path(pts, rho + 0.004, lambda t, w0=w0: w0 * (0.6 + 0.4 * math.sin(math.pi * t)))
    SP = np.array([q for q, _, _, _ in samples])
    SS = np.array([s_ for _, s_, _, _ in samples])
    SW = np.array([w_ for _, _, w_, _ in samples])
    ST = np.array([t_ for _, _, _, t_ in samples])
    kd = kdtree.KDTree(len(SP))
    for i, q in enumerate(SP):
        kd.insert(Vector(q), i)
    kd.balance()
    print('SKULL DAMAGE', len(samples), 'crack samples')
    H, W = valid.shape
    near = valid & (np.linalg.norm(P - I, axis=-1) < 0.14)
    idx_t = np.flatnonzero(near.ravel())
    Pf = P.reshape(-1, 3)[idx_t].astype(np.float64)
    nn_i = np.empty(len(idx_t), dtype=np.int64)
    nn_d = np.empty(len(idx_t), dtype=np.float64)
    for j, q in enumerate(Pf):
        co_, i_, d_ = kd.find(q)
        nn_i[j] = i_
        nn_d[j] = d_
    # each texel: which side of its nearest crack it lies on (the lit lip on one side, a shadow on the other)
    Q = SP[nn_i]
    nrm = Pf - C
    nrm /= np.linalg.norm(nrm, axis=1, keepdims=True)
    side = np.sign(np.einsum('ij,ij->i', Pf - Q, np.cross(ST[nn_i], nrm)))
    Pall = P.reshape(-1, 3).astype(np.float64)
    noise_chip = _fbm(Pf, 900.0, 3, 3)
    rI = np.linalg.norm(Pall - I, axis=1)
    # the angle round the blow, in the skull's tangent plane there (for the hole's and the wedge's ragged edges)
    vI = Pall - I
    th = np.arctan2(vI @ t2, vI @ t1)
    ang_n = _fbm(np.stack([np.cos(th) * 3, np.sin(th) * 3, np.zeros_like(th)], -1), 1.7, 5, 4)
    wedge_a0 = (mains[2][0] + mains[3][0]) / 2
    main_ang = np.sort(np.mod(np.array([m_[0] for m_ in mains]), 2 * math.pi))
    plate_rand = rng.uniform(0.82, 1.06, size=(NR, 5))
    plate_rand[:, 0] = rng.uniform(0.65, 0.85, size=NR)            # the middle, driven in deepest
    STATES = {1: dict(S=0.035, widen=1.0, hole=0.0, wedge=0.0, soot=0.30, teeth=0, ember=0.0),
              2: dict(S=0.075, widen=1.25, hole=0.011, wedge=0.0, soot=0.50, teeth=1, ember=0.35),
              3: dict(S=0.14, widen=1.55, hole=0.018, wedge=0.042, soot=0.80, teeth=2, ember=0.75)}
    out_dir = os.path.join(ROOT, 'assets', 'textures') if ((os.environ.get('EXPORT') and not os.environ.get('NOGLB')) or os.environ.get('SKULLDMG_WRITE')) \
        else os.path.join(ROOT, 'art-src', 'skull-dmg')
    os.makedirs(out_dir, exist_ok=True)
    SKULL_DMG['imgs'] = {}
    bone_hi = np.array((0.86, 0.81, 0.70))
    dark = np.array((0.030, 0.022, 0.018))
    ember_c = np.array((1.0, 0.40, 0.09))
    soot_c = np.array((0.035, 0.026, 0.020))
    for k_, st in STATES.items():
        img = disp0.reshape(-1, 3).astype(np.float64).copy()
        # soot and scorch round the orbits (it climbs: stretched upward), under everything else
        for sd_ in 'PN':
            E = np.array(EYES[sd_][:]) + np.array((0, -0.004, 0.004))
            dv = Pall - E
            dz = np.where(dv[:, 2] > 0, dv[:, 2] * 0.55, dv[:, 2] * 1.4)
            dd = np.sqrt(dv[:, 0] ** 2 + dv[:, 1] ** 2 * 0.8 + dz ** 2)
            a = np.exp(-(dd / 0.027) ** 2) * st['soot'] * 1.5 * (0.55 + 0.9 * _fbm(Pall, 160.0, 9 + k_, 3))
            a = np.clip(a, 0, 0.92) * valid.ravel()
            img = img * (1 - a[:, None]) + soot_c * a[:, None]
            if k_ == 3:
                sc_ = np.exp(-(dd / 0.013) ** 2) * 0.35 * valid.ravel()
                img = img + np.array((0.20, 0.07, 0.015)) * sc_[:, None]
        # a bruise of crushed bone round the blow
        bru = np.exp(-(rI / (0.010 + 0.006 * k_)) ** 2) * (0.25 + 0.08 * k_) * valid.ravel()
        img = img * (1 - bru[:, None] * 0.6)
        # the plates of the broken vault between the cracks, each knocked a little out of line: lit or shaded
        # differently (the eye reads the mosaic as smashed bone, not lines on it)
        sec = np.searchsorted(main_ang, np.mod(th, 2 * math.pi)) % NR
        ring = np.searchsorted(np.array((0.011, 0.021, 0.034, 0.05)), rI * (0.85 + 0.3 * ang_n))
        plate_k = plate_rand[sec, np.minimum(ring, 4)]
        inside_k = valid.ravel() & (rI < min(st['S'] * 0.75, 0.05))
        img = np.where(inside_k[:, None], img * plate_k[:, None], img)
        # the cracks
        sub = img[idx_t]
        vis = SS[nn_i] < st['S']
        w = SW[nn_i] * st['widen'] * np.clip((st['S'] - SS[nn_i]) / 0.012, 0.35, 1.0)
        h = w / 2
        d = nn_d
        core = vis & (d < h)
        lipw = 0.00030 + w * 0.45
        lip = vis & (d >= h) & (d < h + lipw) & (side > 0) & (noise_chip > 0.38)
        shad = vis & (d >= h) & (d < h + 0.00035) & (side <= 0)
        halo = vis & (d < h + 0.0012)
        sub = np.where(halo[:, None], sub * (0.78 + 0.22 * np.clip((d - h) / 0.0012, 0, 1))[:, None], sub)
        sub = np.where(shad[:, None], sub * 0.35, sub)
        sub = np.where(lip[:, None], np.clip(sub * 1.12 + bone_hi * 0.10, 0, 1), sub)   # the chipped lip catches light
        glow = np.where(core & (w > 0.0011), (1 - d / np.maximum(h, 1e-9)) * st['ember'], 0.0)
        sub = np.where(core[:, None], dark + ember_c * glow[:, None], sub)
        img[idx_t] = sub
        # pieces gone: the temple's piece (d2), a hole and a wedge of the vault (d3): dark inside, the broken edge
        # of the bone's thickness bright round it, a hairline of shadow outside
        if st['hole'] > 0:
            Rh = st['hole'] * (0.75 + 0.55 * ang_n)
            gone = rI < Rh
            if st['wedge'] > 0:
                dth = np.angle(np.exp(1j * (th - wedge_a0)))
                Rw = st['wedge'] * (0.8 + 0.4 * ang_n)
                gone = gone | ((np.abs(dth) < 0.42 * (0.8 + 0.4 * _fbm(Pall, 300.0, 21, 3))) & (rI < Rw))
            gone = gone & valid.ravel()
            # the edge: within 1.6 mm inside the border of the gone region (measured on the picture, near enough)
            g2 = gone.reshape(H, W).astype(np.float32)
            gb = stage._blur(g2[..., None], 2.2)[..., 0].ravel()
            edge = gone & (gb < 0.85)
            outer = (~gone) & (gb > 0.08) & valid.ravel()
            inside = gone & ~edge
            depth_n = _fbm(Pall, 220.0, 31, 4)
            img = np.where(inside[:, None], dark * (0.6 + 0.8 * depth_n[:, None]) +
                           ember_c * (st['ember'] * 0.55 * np.clip(depth_n - 0.45, 0, 1) * 2)[:, None], img)
            lit_side = np.clip(0.55 + 0.45 * (Pall - C) @ up / 0.09, 0.3, 1.0)
            img = np.where(edge[:, None], bone_hi * (0.55 + 0.45 * lit_side[:, None]), img)
            img = np.where(outer[:, None], img * 0.45, img)
        # broken front teeth: the lower part of an upper incisor gone (the mouth's dark behind it), then a second
        if st['teeth']:
            for tx0, tx1, ztop in ((0.0012, 0.0088, 1.6565), (-0.0165, -0.0095, 1.6545))[:st['teeth']]:
                zt = ztop + 0.0025 * (_fbm(Pall, 700.0, 41, 2) - 0.5)
                tooth = valid.ravel() & (Pall[:, 1] < -0.084) & (Pall[:, 2] > 1.643) & (Pall[:, 2] < zt) & \
                    (Pall[:, 0] > tx0) & (Pall[:, 0] < tx1)
                brk = valid.ravel() & (Pall[:, 1] < -0.084) & (np.abs(Pall[:, 2] - zt) < 0.0006) & \
                    (Pall[:, 0] > tx0) & (Pall[:, 0] < tx1)
                img = np.where(tooth[:, None], dark * 0.6, img)
                img = np.where(brk[:, None], bone_hi * 0.85, img)
        img = np.clip(img, 0, 1).reshape(H, W, 3).astype(np.float32)
        out = stage.for_explorer(img)
        path = os.path.join(out_dir, f'skull-d{k_}.jpg')
        stage.write_image(path, out, 'JPEG', 88)
        SKULL_DMG['imgs'][k_] = path
        print('SKULL DAMAGE d%d' % k_, path, os.path.getsize(path), 'bytes')


def villain_clips():
    pbx = rig.pose.bones
    CUR = {'clip': 'idle', 'fset': set()}

    def finger_plan(clip, f, sd):
        """the hands' fingers where a pose did not set them: per clip, per frame"""
        if clip in ('poundP', 'poundN'):
            strike = 'P' if clip == 'poundP' else 'N'
            return ('relaxed',) if f < 10 else (('fist',) if sd == strike else ('open',))
        if clip == 'tantrum':
            return ('slack',) if 86 <= f <= 256 else (('open',) if f > 256 else ('relaxed',))
        if clip == 'lean':
            return ('open',) if 18 <= f <= 112 else ('relaxed',)
        if clip == 'breath':
            return ('claw',) if 38 <= f <= 170 else ('relaxed',)
        if clip in ('scytheL', 'scytheR'):
            return ('open',) if 10 <= f <= 80 else ('relaxed',)
        if clip == 'deathSlump':
            return ('slack',)
        if clip == 'swatMug':
            return ('open',) if 20 <= f <= 50 else ('relaxed',)
        if clip == 'swatPen':
            return ('point',) if (sd == 'P' and 14 <= f <= 46) else (('open',) if 14 <= f <= 46 else ('relaxed',))
        tap = 16 if (f // 5) % 2 else 0                      # a finger tapping on the desk, now and then
        if clip in ('idle', 'smokeIdle') and sd == 'P' and (f // 40) % 2:
            return ('relaxed', {'index': (tap, 0, 0)})
        return ('relaxed',)
    rig.animation_data.action = bpy.data.actions['idle']
    scene.frame_set(1)
    bpy.context.view_layer.update()
    base = {b.name: b.rotation_quaternion.copy() for b in pbx}
    upper_len = {sd: ad.bones['upperarm' + sd].length for sd in 'PN'}
    fore_len = {sd: ad.bones['forearm' + sd].length for sd in 'PN'}
    out = []

    def reset():
        for b in pbx:
            b.rotation_mode = 'QUATERNION'
            b.rotation_quaternion = Quaternion() if 'Twist' in b.name else base[b.name]
            b.scale = (1, 1, 1)
            b.location = (0, 0, 0)
        CUR['fset'] = set()
        bpy.context.view_layer.update()

    def fist(sd, on=True):
        """clench the hand of arm sd into a fist (its fingers curled joint by joint), or relax it"""
        fingers(sd, 'fist' if on else 'relaxed')

    def fingers(sd, preset, extra=None):
        set_fingers(sd, preset, extra)
        CUR['fset'].add(sd)

    # ── his cigar in his fingers ──
    # The cigar in the ashtray (tools/blender/build_set.py): it lies through a rest of the ashtray, its lit end over
    # the bowl. The held cigar's coal end is 0.055 behind its bone's head, its mouth end 0.096 ahead, its middle at
    # +0.0205.
    _lit = Vector(stage.set_to_boss((-8.5 + 0.55 * math.cos(math.radians(25)), 6.0 + 0.55 * math.sin(math.radians(25)), 0.74)))
    _mth = Vector(stage.set_to_boss((-8.5 + 2.95 * math.cos(math.radians(25)), 6.0 + 2.95 * math.sin(math.radians(25)), 0.74)))
    ASH_AX = (_mth - _lit).normalized()                # from its coal toward its mouth end
    ASH_C = _lit + ASH_AX * (0.055 + 0.0205)            # where the held cigar's middle must be to lie as that one lies

    def fpt(sd, fn, j, t=0.5):
        b = pbx[FINGER[sd][fn][j]]
        return b.head.lerp(b.tail, t)

    def palm_w(sd):
        h = pbx['hand' + sd]
        return ((h.matrix.to_3x3() @ h.bone.matrix_local.to_3x3().inverted()) @ PALM_REST[sd]).normalized()

    def grip(sd, mode):
        """where the cigar's middle sits in the hand and which way its mouth end points: 'pick', taken up off the
        ashtray (under the index and middle fingers' middle joints, the thumb under it, lying across the hand); 'smoke',
        held between the index and middle fingers by their roots, through the fingers, its mouth end out of the palm"""
        bpy.context.view_layer.update()
        pw = palm_w(sd)
        if mode == 'pick':
            # in the hook of the index and middle fingers: inside their middle pieces (each piece's Z is its palm
            # side), a finger's half-thickness and the cigar's own radius off their axes
            g = Vector()
            for fn in ('index', 'middle'):
                b = pbx[FINGER[sd][fn][PICK_J]]
                g += fpt(sd, fn, PICK_J, PICK_T) + (b.matrix.to_3x3() @ Vector((0, 0, 1))).normalized() * PICK_OFF
            g = g / 2
            across = (fpt(sd, 'index', 0, 0.0) - fpt(sd, 'pinky', 0, 0.0)).normalized()
            return g, across
        g = (fpt(sd, 'index', 0, 0.55) + fpt(sd, 'middle', 0, 0.55)) / 2
        td = fpt(sd, 'thumb', 0, 0.0) - g                   # leaning toward the thumb, which rests against it
        td = (td - pw * td.dot(pw)).normalized()
        tl = math.radians(SMOKE_TILT)
        return g, (pw * math.cos(tl) + td * math.sin(tl)).normalized()

    TAKE_LEAN = float(os.environ.get('TAKE_LEAN', '3.0'))   # leaning to the ashtray: it is at his arm's full reach
    PICK_J = int(os.environ.get('PICK_J', '1'))
    PICK_ALONG = float(os.environ.get('PICK_ALONG', '0.095'))   # from the coal's face, of its 0.12
    SMOKE_TILT = float(os.environ.get('SMOKE_TILT', '35'))   # (the thumb then rests on it)
    PICK_T = float(os.environ.get('PICK_T', '0.5'))
    PICK_OFF = float(os.environ.get('PICK_OFF', '0.016'))

    def cigar_gaps(sd):
        """how far each piece of hand sd is from the held cigar's surface (negative: through it), the nearest point
        of each finger: the grip check"""
        bpy.context.view_layer.update()
        cb = pbx['cigar']
        h0 = Vector(cb.matrix.translation)
        ax = (cb.matrix.to_3x3() @ Vector((0, 1, 0))).normalized()
        a_ = np.array(h0[:] + (0.0,))[:3]
        u_ = np.array(ax[:])
        out = {}
        for gn, pts in HAND_BONE_PTS[sd].items():
            if not len(pts):
                continue
            b = pbx[gn]
            w = (pts @ np.array(b.matrix @ b.bone.matrix_local.inverted()).T)[:, :3] - a_
            t = np.clip(w @ u_, -0.078, 0.064)
            d = np.linalg.norm(w - np.outer(t, u_), axis=1) - 0.011
            fn = next((k_ for k_ in ('thumb', 'index', 'middle', 'ring', 'pinky') if gn.startswith(k_)), 'palm')
            out[fn] = min(out.get(fn, 9.0), float(d.min()))
        return {k_: round(v_ * 100, 2) for k_, v_ in out.items()}   # in centimetres of his

    def fit_thumb(sd, preset):
        """the thumb's two joints turned so it holds: in 'pick' it touches the cigar from under it, in 'smoke' it
        rests against it, in 'fist' its tip lies across the index and middle fingers' middle pieces. A search over
        the thumb's swing and curl, done in the hand's own frame (so it holds in every pose of the arm)."""
        set_fingers(sd, preset)
        bpy.context.view_layer.update()
        hb = pbx['hand' + sd]
        t1, t2 = (pbx[n_] for n_ in FINGER[sd]['thumb'][:2])
        Mh = hb.matrix.copy()
        L1 = hb.bone.matrix_local.inverted() @ t1.bone.matrix_local
        L2 = t1.bone.matrix_local.inverted() @ t2.bone.matrix_local
        P1 = HAND_BONE_PTS[sd][t1.name]
        P2 = HAND_BONE_PTS[sd][t2.name]
        R1i = np.array(t1.bone.matrix_local.inverted())
        R2i = np.array(t2.bone.matrix_local.inverted())
        pw = np.array(palm_w(sd)[:])
        c0 = FINGER_SETS[preset]['thumb']
        if preset in ('pick', 'smoke'):
            place_cigar(sd, preset)
            cb = pbx['cigar']
            a_ = np.array(cb.matrix.translation[:])
            u_ = np.array((cb.matrix.to_3x3() @ Vector((0, 1, 0))).normalized()[:])
        else:
            tgt = np.array((((fpt(sd, 'index', 1) + fpt(sd, 'middle', 1)) / 2) + palm_w(sd) * 0.012)[:])
            others = np.vstack([(HAND_BONE_PTS[sd][n_] @ np.array(pbx[n_].matrix @ pbx[n_].bone.matrix_local.inverted()).T)[:, :3]
                                for fn in ('index', 'middle', 'ring') for n_ in FINGER[sd][fn]])
        best = None
        cig = preset in ('pick', 'smoke')
        if not cig:
            others = others[::3]
        st = 6 if cig else 10
        for sw in range(-90, 91, st):
            for c1 in range(-60, 121, st):
                Q1 = (Quaternion((0, 0, 1), math.radians(sw)) @ Quaternion((1, 0, 0), math.radians(c1))).to_matrix().to_4x4()
                M1 = Mh @ L1 @ Q1
                w1 = (P1 @ (np.array(M1) @ R1i).T)[:, :3]
                for c2 in range(-30, 101, 10):
                    M2 = M1 @ L2 @ Quaternion((1, 0, 0), math.radians(c2)).to_matrix().to_4x4()
                    w2 = (P2 @ (np.array(M2) @ R2i).T)[:, :3]
                    nat = 0.00002 * (abs(sw) + abs(c1 - c0[0]) + abs(c2 - c0[1]))
                    if preset in ('pick', 'smoke'):
                        w = np.vstack([w1, w2]) - a_
                        t = np.clip(w @ u_, -0.078, 0.064)
                        r = w - np.outer(t, u_)
                        d = np.linalg.norm(r, axis=1) - 0.011
                        i = int(d.argmin())
                        g = float(d[i])
                        cost = 10 * max(0.0, 0.0008 - g) + 10 * max(0.0, g - 0.003) + nat
                        if preset == 'pick':           # from under the cigar: on its far side from the palm
                            cost -= 0.004 * float((r[i] / max(np.linalg.norm(r[i]), 1e-9)) @ pw)
                    else:
                        tip = np.array((M2 @ Vector((0, t2.bone.length, 0)))[:3])
                        dd = np.sqrt(((w2[:, None, :] - others[None, :, :]) ** 2).sum(-1)).min()
                        cost = float(np.linalg.norm(tip - tgt)) + 10 * max(0.0, 0.004 - float(dd)) + nat
                    if best is None or cost < best[0]:
                        best = (cost, sw, c1, c2)
        _, sw, c1, c2 = best
        THUMB_FIT[(sd, preset)] = (Quaternion((0, 0, 1), math.radians(sw)) @ Quaternion((1, 0, 0), math.radians(c1)),
                                   Quaternion((1, 0, 0), math.radians(c2)))
        print('THUMB', sd, preset, 'swing', sw, 'curl', c1, c2, 'cost', round(best[0], 5))

    def place_cigar(sd, mode, sign=1.0):
        g, a = grip(sd, mode)
        a = (a * sign).normalized()
        head = g - a * (0.0205 if mode == 'pick' else -0.010)   # smoking: held 0.075 back from its mouth end
        cb = pbx['cigar']
        cb.matrix = Matrix.Translation(head) @ Vector((0, 1, 0)).rotation_difference(a).to_matrix().to_4x4()
        bpy.context.view_layer.update()
        return head, a

    def hand_rot(sd, y_w, n_w):
        """turn the hand so it points along y_w (its length) with its palm facing n_w, keeping the wrist where it is"""
        h = pbx['hand' + sd]
        bpy.context.view_layer.update()
        R0 = h.bone.matrix_local.to_3x3()
        yl, nl = (R0 @ Vector((0, 1, 0))).normalized(), PALM_REST[sd]
        nl = (nl - yl * nl.dot(yl)).normalized()
        yw = Vector(y_w).normalized()
        nw = (Vector(n_w) - yw * Vector(n_w).dot(yw)).normalized()
        L_ = Matrix((yl, nl, yl.cross(nl))).transposed()
        W_ = Matrix((yw, nw, yw.cross(nw))).transposed()
        Rw = W_ @ L_.transposed() @ R0
        h.matrix = Matrix.Translation(h.matrix.translation) @ Rw.to_4x4()
        bpy.context.view_layer.update()

    def hand_to(sd, point_fn, target, y_w, n_w, preset, pole):
        """arm sd brought so that point_fn() (a point of its hand) lands on target, the hand turned to y_w / n_w and
        its fingers set to preset"""
        w = Vector(target) - Vector(y_w).normalized() * 0.07
        for _ in range(5):
            reach(sd, w, pole, y_w)
            hand_rot(sd, y_w, n_w)
            fingers(sd, preset)
            w = w + (Vector(target) - point_fn())
        reach(sd, w, pole, y_w)
        hand_rot(sd, y_w, n_w)
        fingers(sd, preset)

    PICK_Y = Vector((ASH_AX.y, -ASH_AX.x, 0)).normalized()   # the fingers across the lying cigar, pointing away from him
    if PICK_Y.y > 0:
        PICK_Y = -PICK_Y

    TAKE_REL = {}   # side -> the held cigar in the hand's own frame, as it was taken up from where it lies

    def take_pose(sd, preset, lift=0.0, held=False):
        """the hand over the ashtray's cigar, palm down, its knuckles along the cigar so the fingers come down across
        it: 'open' above it, 'pick' closed round it. At lift 0 the held cigar lies exactly where the ashtray's lies
        (the hand-off shows no jump); lifted, it goes with the hand as it was taken."""
        tgt = _lit + ASH_AX * PICK_ALONG + Vector((0, 0, lift))   # the fingers round it toward its mouth end
        y_, n_ = PICK_Y.copy(), Vector((0, 0, -1))
        for _ in range(4):
            hand_to(sd, lambda: grip(sd, 'pick')[0], tgt, y_, n_, preset, (-1.0, 0.5, 0.2))
            acr = grip(sd, 'pick')[1]
            ax_ = ASH_AX if acr.dot(ASH_AX) > 0 else -ASH_AX
            ah = Vector((acr.x, acr.y, 0)).normalized()
            yaw = math.atan2(ah.cross(ax_).z, ah.dot(ax_))          # the knuckles turned along the cigar
            y_ = Matrix.Rotation(yaw, 3, 'Z') @ y_
            tilt = math.asin(max(-1.0, min(1.0, acr.z)))            # and level with it (whichever way does it)
            best_ = None
            for sg in (1, -1):
                nc = Matrix.Rotation(sg * tilt, 3, y_.normalized()) @ n_
                hand_rot(sd, y_, nc)
                z_ = abs(grip(sd, 'pick')[1].z)
                if best_ is None or z_ < best_[0]:
                    best_ = (z_, nc)
            n_ = best_[1]
        hand_to(sd, lambda: grip(sd, 'pick')[0], tgt, y_, n_, preset, (-1.0, 0.5, 0.2))
        if os.environ.get('GRIP_DEBUG'):
            g_, acr = grip(sd, 'pick')
            print('GRIPDBG', CUR['clip'], preset, lift, 'miss', round((g_ - tgt).length, 4), 'knuckles to cigar deg',
                  round(math.degrees(acr.angle(ASH_AX if acr.dot(ASH_AX) > 0 else -ASH_AX)), 1),
                  'palm', [round(x, 2) for x in palm_w(sd)])
        if held:
            cb = pbx['cigar']
            hm = pbx['hand' + sd].matrix
            if lift == 0.0:
                cb.matrix = Matrix.Translation(ASH_C - ASH_AX * 0.0205) @                     Vector((0, 1, 0)).rotation_difference(ASH_AX).to_matrix().to_4x4()
                bpy.context.view_layer.update()
                TAKE_REL[sd] = hm.inverted() @ cb.matrix
            elif sd in TAKE_REL:
                cb.matrix = hm @ TAKE_REL[sd]
                bpy.context.view_layer.update()
            else:
                g, a = grip(sd, 'pick')
                place_cigar(sd, 'pick', 1.0 if a.dot(ASH_AX) > 0 else -1.0)
            show_cigar()
        else:
            hide_cigar()

    def smoke_hand(sd, wrist, hdir, palm_dir=None):
        """the hand holding the cigar between its fingers, its wrist at wrist, pointing hdir"""
        reach(sd, wrist, (-1.0, 0.3, -0.6), hdir)
        if palm_dir is not None:
            hand_rot(sd, hdir, palm_dir)
        fingers(sd, 'smoke')
        place_cigar(sd, 'smoke')
        show_cigar()

    DRAW_Y = Vector((-0.15, -0.25, 1.0)).normalized()      # the hand up by his mouth, fingers up

    def draw_pose(sd):
        """the cigar's mouth end between his front teeth, held between his fingers, the palm toward his face"""
        M_ = mouth() + Vector((0, 0.004, 0))
        h = pbx['head']
        face = ((h.matrix.to_3x3() @ h.bone.matrix_local.to_3x3().inverted()) @ Vector((0, -1, 0))).normalized()
        n_w = (-face + Vector((0.35, 0, 0))).normalized()  # the palm toward his face, a little from his right
        hand_to(sd, lambda: (lambda ga: ga[0] + ga[1] * 0.075)(grip(sd, 'smoke')), M_, DRAW_Y, n_w, 'smoke',
                (-1.0, 0.2, -0.6))
        place_cigar(sd, 'smoke')
        show_cigar()

    def hinge_(name, deg, point, axis='X'):
        """turn a bone (and all it carries) about a point of his, not about its own head: the waist bent over the
        desk's back edge turns about his belly where it meets the edge, so the jacket's front never sinks into the
        desk (the root moves up and back a little to do it; the jacket's cut hem stays under the desk's top)"""
        bpy.context.view_layer.update()
        b = pbx[name]
        T = Matrix.Translation(Vector(point))
        b.matrix = T @ Matrix.Rotation(math.radians(deg), 4, axis) @ T.inverted() @ b.matrix
        bpy.context.view_layer.update()

    def turn_(name, axis, deg):
        bpy.context.view_layer.update()
        b = pbx[name]
        M = b.matrix.copy()
        T = Matrix.Translation(M.translation)
        b.matrix = T @ Matrix.Rotation(math.radians(deg), 4, axis) @ T.inverted() @ M
        bpy.context.view_layer.update()

    def aim_(name, direction):
        bpy.context.view_layer.update()
        b = pbx[name]
        M = b.matrix.copy()
        cur = (M.to_3x3() @ Vector((0, 1, 0))).normalized()
        q = cur.rotation_difference(Vector(direction).normalized()).to_matrix().to_4x4()
        T = Matrix.Translation(M.translation)
        b.matrix = T @ q @ T.inverted() @ M
        bpy.context.view_layer.update()

    def reach(sd, target, pole, hand_dir):
        """put the wrist of arm sd on target (his own metres), the elbow bent toward pole"""
        bpy.context.view_layer.update()
        S = pbx['upperarm' + sd].head.copy()
        T = Vector(target)
        L1, L2 = upper_len[sd], fore_len[sd]
        d = T - S
        dist = min(d.length, (L1 + L2) * 0.999)
        dn = d.normalized()
        a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist)
        h = math.sqrt(max(L1 * L1 - a * a, 0))
        pv = Vector(pole) - dn * Vector(pole).dot(dn)
        pv = pv.normalized() if pv.length > 1e-6 else dn.orthogonal().normalized()
        E = S + dn * a + pv * h
        aim_('upperarm' + sd, E - S)
        aim_('forearm' + sd, S + dn * dist - pbx['forearm' + sd].head)
        aim_('hand' + sd, hand_dir)

    def jaw(deg):
        pbx['jaw'].rotation_quaternion = Quaternion((1, 0, 0), math.radians(JAW_SIGN * deg))

    def untwist(sd):
        """the turn of each arm bone about its own length taken out (the sleeve would wring into a ribbon), the hand
        kept where and how it was"""
        bpy.context.view_layer.update()
        for bn, child in (('upperarm' + sd, 'forearm' + sd), ('forearm' + sd, 'hand' + sd)):
            b, c = pbx[bn], pbx[child]
            keepM = c.matrix.copy()
            q = b.rotation_quaternion.copy()
            tw = Quaternion((q.w, 0.0, q.y, 0.0))
            if tw.magnitude < 1e-6:
                continue
            tw.normalize()
            b.rotation_quaternion = q @ tw.inverted()
            bpy.context.view_layer.update()
            c.matrix = Matrix.Translation(c.matrix.translation) @ keepM.to_3x3().to_4x4()
            bpy.context.view_layer.update()

    def key_all(f):
        if not os.environ.get('NO_UNTWIST'):
            for sd in 'PN':
                untwist(sd)
        eye_gaze(CUR['clip'], f)
        for sd in 'PN':
            pbx['eye' + sd].keyframe_insert('rotation_quaternion', frame=f)
        for nm_ in ORDER + ['jaw', 'fireP', 'fireN'] + [TWIST_OF(k) for k in ORDER if k.startswith(('upperarm', 'forearm'))]:
            pbx[nm_].keyframe_insert('rotation_quaternion', frame=f)
        pbx['root'].keyframe_insert('location', frame=f)
        pbx['cigar'].keyframe_insert('scale', frame=f)
        pbx['cigar'].keyframe_insert('rotation_quaternion', frame=f)
        pbx['cigar'].keyframe_insert('location', frame=f)
        for sd in 'PN':
            if sd not in CUR['fset']:
                set_fingers(sd, *finger_plan(CUR['clip'], f, sd))
            for nm_ in [b for v_ in FINGER[sd].values() for b in v_]:
                pbx[nm_].keyframe_insert('rotation_quaternion', frame=f)
        if os.environ.get('GRIP_DEBUG') and pbx['cigar'].scale[0] > 0.5:
            print('GAPS', CUR['clip'], f, cigar_gaps('N'))

    def flicker(length, boost=None):
        for n in range(0, length, 2):
            k = boost(n + 1) if boost else 1.0
            for i, side in enumerate('PN'):
                fb = pbx['fire' + side]
                fb.scale = (k * (1 + 0.16 * math.sin(n * 0.9 + i * 2)),
                            k * (1 + 0.28 * math.sin(n * 1.3 + i) + 0.14 * math.sin(n * 2.9 + i * 3)), k)
                fb.keyframe_insert('scale', frame=n + 1)
        for side in 'PN':
            pbx['fire' + side].scale = (1, 1, 1)

    def new_clip(name):
        act = bpy.data.actions.new(name)
        rig.animation_data.action = act
        CUR['clip'] = name
        return act

    # where the skull must stay exactly where it was keyed (the players stomp on it, the cigar is at its teeth, the
    # fire comes out of its mouth, it lies dead): the torso still breathes there, the neck and head make up for it
    HEAD_PIN = {'lean': [(28, 42)], 'breath': [(40, 110)], 'tantrum': [(90, 258)], 'deathSlump': [(80, 9999)],
                'cigar': [(70, 106)], 'flick': [(54, 72)], 'smokeIdle': [(28, 62), (288, 314)]}
    LIFE_FADE = {'deathSlump': (84, 112)}    # he dies: the life fades out after he lands

    def _pinned(name, f):
        return any(a <= f <= b for a, b in HEAD_PIN.get(name, []))

    def _wave(f, per, ph=0.0):
        return math.sin(2 * math.pi * f / per + ph)

    def _noise(f, seed):
        # a smooth wandering signal, -1..1 (incommensurate sines)
        return (0.55 * math.sin(f / 23.0 + seed * 1.7) + 0.30 * math.sin(f / 9.7 + seed * 3.1)
                + 0.15 * math.sin(f / 4.3 + seed * 5.3))

    def life_pass(name, act, length):
        """breath in the spine and chest, a wandering head and neck with a lag behind the chest, the jaw, the
        fingers: added on top of the clip, keyed every third frame and on every key it had. Both hands are put back
        exactly where they were keyed (the arm takes up the breath), so every contact (desk, ashtray, mug, pen) is as
        it was; where the skull matters it is put back too. The first and last 10 frames fade the life out, so the
        clip starts and ends on its own keyed pose."""
        rig.animation_data.action = act
        keyf = set()
        for fc in act.fcurves:
            for kp in fc.keyframe_points:
                keyf.add(int(round(kp.co.x)))
        frames = sorted({f for f in keyf if 1 <= f <= length} | set(range(1, length + 1, 3)) | {length})
        samp = {}
        for f in frames:
            scene.frame_set(f)
            bpy.context.view_layer.update()
            samp[f] = ({b.name: (b.rotation_quaternion.copy(), b.location.copy(), b.scale.copy()) for b in pbx},
                       {sd: (pbx['hand' + sd].matrix.copy(), pbx['hand' + sd].head.copy(), pbx['forearm' + sd].head.copy(),
                             pbx['upperarm' + sd].head.copy()) for sd in 'PN'},
                       (pbx['neck'].tail.copy(), pbx['head'].matrix.copy()))
        seed = sum(map(ord, name)) % 17
        fade = LIFE_FADE.get(name)
        dev = {'hand': 0.0, 'skull': 0.0}
        def apply_life(f, w):
            bones_, hands_, (neck_tail, head_m) = samp[f]
            for bn, (q, l, sc) in bones_.items():
                b = pbx[bn]
                b.rotation_quaternion = q
                b.location = l
                b.scale = sc
            bpy.context.view_layer.update()
            if w <= 0:
                return
            br = _wave(f, 105)
            pin = _pinned(name, f)
            if not pin:
                turn_('spine', 'X', 0.5 * w * _wave(f - 6, 105))
                turn_('chest', 'X', 1.3 * w * br)                   # the breath, in the ribs and shoulders
                turn_('chest', 'Z', 0.6 * w * _noise(f, seed + 1))
            else:
                # the breath with the top of the chest held where it was (so the neck and the skull stay put): the
                # ribcage swells forward between the spine's base and the neck's
                S_, E0, T_ = pbx['spine'].head.copy(), pbx['chest'].head.copy(), pbx['chest'].tail.copy()
                d_ = Vector((0.0, -0.006, 0.002)) * (w * br)
                E1 = S_ + (E0 + d_ - S_).normalized() * (E0 - S_).length
                aim_('spine', E1 - S_)
                aim_('chest', T_ - pbx['chest'].head)
            if not pin:                                             # the head wanders, a beat behind the chest
                turn_('neck', 'X', 0.8 * w * _noise(f, seed + 2) - 0.5 * w * _wave(f - 10, 105))
                turn_('head', 'X', 1.2 * w * _noise(f, seed + 3))
                turn_('head', 'Z', 1.6 * w * _noise(f, seed + 4))
                turn_('head', 'Y', 0.8 * w * _noise(f, seed + 5))
            else:                                                   # the skull put back where it was keyed
                aim_('neck', neck_tail - pbx['neck'].head)
                pbx['head'].matrix = Matrix.Translation(pbx['head'].head) @ head_m.to_3x3().to_4x4()
                bpy.context.view_layer.update()
            # the jaw: a little working, never closing past its keyed bite
            jq = pbx['jaw'].rotation_quaternion.copy()
            pbx['jaw'].rotation_quaternion = jq @ Quaternion((1, 0, 0), math.radians(JAW_SIGN * 0.9 * w * (1 + _noise(f, seed + 6))))
            # the hands back exactly where they were keyed (the arm takes up the breath)
            for sd in 'PN':
                hm, wrist, elbow, shoulder = hands_[sd]
                pole = elbow - (shoulder + wrist) / 2
                reach(sd, wrist, pole, (hm.to_3x3() @ Vector((0, 1, 0))))
                pbx['hand' + sd].matrix = Matrix.Translation(pbx['hand' + sd].head) @ hm.to_3x3().to_4x4()
                bpy.context.view_layer.update()
            # the fingers: a slow working of the fingers (not those holding the cigar, nor those flicking the pen)
            for sd in 'PN':
                if sd == 'N' and bones_['cigar'][2][0] > 0.5:
                    continue
                if name == 'swatPen' and sd == 'P' and 12 <= f <= 48:
                    continue
                for k_, fn in enumerate(FINGER[sd]):
                    nm0 = FINGER[sd][fn][0]
                    q0 = pbx[nm0].rotation_quaternion.copy()
                    pbx[nm0].rotation_quaternion = q0 @ Quaternion((1, 0, 0), math.radians(4.0 * w * _noise(f, seed + 7 + k_ * 3 + (sd == 'N'))))
            bpy.context.view_layer.update()

        tol = 0.0004   # 0.8 cm of the pivot: the hands and the pinned skull may not move more than that
        cut = 0
        for f in frames:
            bones_, hands_, (neck_tail, head_m) = samp[f]
            w0 = _ease((f - 1) / 10.0) * _ease((length - f) / 10.0)
            if fade:
                w0 *= 1.0 - 0.85 * _ease((f - fade[0]) / (fade[1] - fade[0]))
            for k_s in (1.0, 0.5, 0.25, 0.0):   # less life where an arm cannot take it up (stretched out)
                apply_life(f, w0 * k_s)
                dh = max((pbx['hand' + sd].head - hands_[sd][1]).length for sd in 'PN')
                ds = (pbx['head'].matrix.translation - head_m.translation).length if _pinned(name, f) else 0.0
                if (dh <= tol and ds <= tol) or k_s == 0.0:
                    break
            cut += k_s < 1.0
            dev['hand'] = max(dev['hand'], dh)
            dev['skull'] = max(dev['skull'], ds)
            CUR['fset'] = {'P', 'N'}
            key_all(f)
        print('LIFE', name, len(frames), 'frames keyed (%d with less life); hands off their keyed place by at most %.3f, '
              'the pinned skull by %.3f (pivot metres)' % (cut, dev['hand'] * SIZE, dev['skull'] * SIZE))

    # the hold read as a neck bent down to the skull on the desk, not a head come off the body: the chest and spine
    # bend forward over it (the collar's opening turned down behind the skull), the skull, the hands and every timing
    # as they were. (name: (ramp in from, full at, full to, out at), the chest's extra bend in degrees)
    BEND_K = float(os.environ.get('BEND_K', 1.0))
    BEND = {} if os.environ.get('NO_BEND') else {'tantrum': ((88, 100, 250, 258), 0.0), 'deathSlump': ((-20, 0, 30, 42), 0.0)}

    def bend_to_head(name, act, length):
        (ra, rb, rc, rd), deg = BEND[name]
        rig.animation_data.action = act
        keyf = set()
        for fc in act.fcurves:
            for kp in fc.keyframe_points:
                keyf.add(int(round(kp.co.x)))
        frames = sorted({f for f in keyf if max(1, ra) <= f <= min(length, rd)} | set(range(max(1, ra), min(length, rd) + 1, 2)))
        samp = {}
        for f in frames:
            scene.frame_set(f)
            bpy.context.view_layer.update()
            samp[f] = ({b.name: (b.rotation_quaternion.copy(), b.location.copy(), b.scale.copy()) for b in pbx},
                       {sd: (pbx['hand' + sd].matrix.copy(), pbx['hand' + sd].head.copy(), pbx['forearm' + sd].head.copy(),
                             pbx['upperarm' + sd].head.copy()) for sd in 'PN'},
                       (pbx['head'].head.copy(), pbx['head'].matrix.copy()))
        Ln = pbx['neck'].length
        worst = 0.0
        for f in frames:
            bones_, hands_, (H, head_m) = samp[f]
            w = _env(f, ra, rb, rc, rd) if ra > 0 else (1.0 if f <= rc else 1.0 - _ease((f - rc) / (rd - rc)))

            def pose(beta, alpha):
                for bn, (q, l, sc) in bones_.items():
                    b = pbx[bn]
                    b.rotation_quaternion = q
                    b.location = l
                    b.scale = sc
                bpy.context.view_layer.update()
                turn_('spine', 'X', beta)
                turn_('chest', 'X', alpha)
                return (pbx['chest'].tail - H).length - Ln

            pose(0.0, 0.0)
            if w < 1.0:          # (the ramps in and out are left to the curves between the keyed frames)
                CUR['fset'] = {'P', 'N'}
                if f in (frames[0], frames[-1]) or f <= max(1, ra) or f >= rd:
                    key_all(f)
                continue
            # the chest turned to run on into the neck, straight toward the skull's base: the spine takes the bend
            S_, H_ = pbx['spine'].head.copy(), H
            Ls, Lc = pbx['spine'].length, pbx['chest'].length
            R_ = Lc + Ln
            T0 = pbx['chest'].tail.copy()
            d0 = (H_ - T0).normalized()
            P0 = H_ - d0 * R_
            dd = (H_ - S_).length
            if abs(Ls - R_) < dd < Ls + R_:
                u_ = (H_ - S_) / dd
                a_ = (Ls * Ls - R_ * R_ + dd * dd) / (2 * dd)
                C_ = S_ + u_ * a_
                r_ = math.sqrt(max(Ls * Ls - a_ * a_, 0.0))
                v_ = P0 - C_
                v_ = v_ - u_ * v_.dot(u_)
                v_ = v_.normalized() if v_.length > 1e-9 else u_.orthogonal().normalized()
                P_ = C_ + v_ * r_
                # part of the way there (all the way, the shoulders crowd the skull and the arms cannot keep their
                # hands where they lie): the chest's base on the spine's sphere, its top a neck's length off the skull
                E0 = pbx['chest'].head.copy()
                e0, e1 = (E0 - S_).normalized(), (P_ - S_).normalized()
                P_ = S_ + e0.slerp(e1, BEND_K) * Ls
                dq = (H_ - P_).length
                if BEND_K >= 0.999:                  # all the way: the chest runs straight on into the neck
                    aim_('spine', P_ - S_)
                    aim_('chest', H_ - pbx['chest'].head)
                elif abs(Lc - Ln) < dq < Lc + Ln:
                    uq = (H_ - P_) / dq
                    aq = (Lc * Lc - Ln * Ln + dq * dq) / (2 * dq)
                    Cq = P_ + uq * aq
                    rq = math.sqrt(max(Lc * Lc - aq * aq, 0.0))
                    vq = T0 - Cq
                    vq = vq - uq * vq.dot(uq)
                    vq = vq.normalized() if vq.length > 1e-9 else uq.orthogonal().normalized()
                    Tq = Cq + vq * rq
                    aim_('spine', P_ - S_)
                    aim_('chest', Tq - pbx['chest'].head)
            aim_('neck', H - pbx['neck'].head)
            pbx['head'].matrix = Matrix.Translation(pbx['head'].head) @ head_m.to_3x3().to_4x4()
            bpy.context.view_layer.update()
            for sd in 'PN':
                hm, wrist, elbow, shoulder = hands_[sd]
                reach(sd, wrist, elbow - (shoulder + wrist) / 2, (hm.to_3x3() @ Vector((0, 1, 0))))
                pbx['hand' + sd].matrix = Matrix.Translation(pbx['hand' + sd].head) @ hm.to_3x3().to_4x4()
                bpy.context.view_layer.update()
            dfr = max((pbx['hand' + sd].head - hands_[sd][1]).length for sd in 'PN')
            if dfr > 0.002 and os.environ.get('BEND_DEBUG'):
                print('BENDDBG', name, f, round(dfr * SIZE, 3))
            worst = max(worst, (pbx['head'].matrix.translation - head_m.translation).length, dfr)
            for sd in 'PN':                 # (the fire rises toward the world's up, not along the desk)
                aim_('fire' + sd, (0, 0, 1))
            CUR['fset'] = {'P', 'N'}
            key_all(f)
        print('BEND', name, len(frames), 'frames; skull and hands off their keyed places by at most %.3f (pivot metres)' % (worst * SIZE))

    def finish(name, act, length):
        if name in BEND:
            bend_to_head(name, act, length)
        if not os.environ.get('NO_LIFE'):
            life_pass(name, act, length)
        for fc in act.fcurves:   # the hand swaps (open / fist) are instant
            if fc.data_path.startswith(('pose.bones["fist', 'pose.bones["open')) and fc.data_path.endswith('scale'):
                for kp in fc.keyframe_points:
                    kp.interpolation = 'CONSTANT'
        rig.animation_data.action = None
        tr = rig.animation_data.nla_tracks.new()
        tr.name = name
        tr.strips.new(name, 1, act)
        tr.mute = True
        out.append((name, length))
        print(f'CLIP {name}: {length} frames (hand-keyed)')

    def mouth():
        """where his open mouth is, in his own metres (between the teeth, a little in front)"""
        bpy.context.view_layer.update()
        h = pbx['head']
        return (h.matrix @ h.bone.matrix_local.inverted() @ (NECK + (Vector((0, -0.075, 1.645)) - NECK) * 1.14)).copy()

    # The desk's top is a hard floor for his arms: the hand's bone pieces and the forearm's sleeve, in the rest pose,
    # to find their lowest point in a pose (each moves rigidly with its bone, near enough for the sleeve)
    _bn = {g.index: g.name for g in bones.vertex_groups}
    _sn = {g.index: g.name for g in suit.vertex_groups}
    HAND_BONE_PTS = {sd: {gn: np.array([v.co[:] + (1.0,) for v in bones.data.vertices
                                         if any(_bn.get(g.group) == gn and g.weight > 0.5 for g in v.groups)])
                          for gn in HAND_GROUPS[sd]} for sd in 'PN'}
    SLEEVE_PTS = {sd: np.array([v.co[:] + (1.0,) for v in suit.data.vertices
                                if sum(g.weight for g in v.groups if _sn.get(g.group) in ('forearm' + sd, 'forearmTwist' + sd)) > 0.6])
                  for sd in 'PN'}

    for _sd in 'PN':
        for _pr in ('pick', 'smoke', 'fist'):
            fit_thumb(_sd, _pr)
    reset()

    def hand_low(sd):
        """the lowest point of the hand over the desk: its own pieces and every finger's, each on its bone"""
        return min(low_of(gn, pts) for gn, pts in HAND_BONE_PTS[sd].items() if len(pts))

    def low_of(bn, pts):
        """the lowest point of the piece over the desk's top (behind its back edge it may go lower: unseen)"""
        bpy.context.view_layer.update()
        b = pbx[bn]
        M = np.array(b.matrix @ b.bone.matrix_local.inverted())
        w = pts @ M.T
        w = w[(w[:, 1] < -0.15) & (np.abs(w[:, 0]) < 1.25)]
        return float(w[:, 2].min()) if len(w) else 9.0

    def floor_pass(name, length, rounds=4):
        """the desk's top is a floor: on any frame where a hand or a forearm's sleeve would pass into it (between
        keys too), the hand, then the forearm, then the upper arm is turned up just enough, and keyed there; again
        until no frame needs it (a key set on a frame reshapes the curve on the frames before it)"""
        total = 0
        for _ in range(rounds):
            n_ = floor_round(length)
            total += n_
            if not n_:
                break
        print('FLOOR', name, total, 'arm-frames lifted off the desk')

    def floor_round(length):
        fixed = 0
        for f in range(1, length + 1):
            scene.frame_set(f)
            for sd in 'PN':
                low = lambda: min(hand_low(sd), low_of('forearm' + sd, SLEEVE_PTS[sd]))
                if low() >= DESK_TOP + 0.001:
                    continue
                for bn in ('hand' + sd, 'forearm' + sd, 'upperarm' + sd):
                    for _ in range(30):
                        if low() >= DESK_TOP + 0.003:
                            break
                        b = pbx[bn]
                        d = (b.tail - b.head).normalized()
                        ax = d.cross(Vector((0, 0, 1)))
                        if ax.length < 1e-4:
                            break
                        T = Matrix.Translation(b.matrix.translation)
                        b.matrix = T @ Matrix.Rotation(math.radians(1.5), 4, ax.normalized()) @ T.inverted() @ b.matrix
                        bpy.context.view_layer.update()
                    if low() >= DESK_TOP + 0.003:
                        break
                for bn in ('hand' + sd, 'forearm' + sd, 'upperarm' + sd):
                    pbx[bn].keyframe_insert('rotation_quaternion', frame=f)
                if os.environ.get('FLOOR_DEBUG'):
                    print('FLOORDBG', CUR['clip'], f, sd, round(hand_low(sd) - DESK_TOP, 4),
                          round(low_of('forearm' + sd, SLEEVE_PTS[sd]) - DESK_TOP, 4))
                fixed += 1
        return fixed

    def fist_to(sd, spot, pole, hand_dir, lift=0.0):
        """the wrist placed so the fist's underside rests exactly on the desk's top at spot (x, y), or lift above it"""
        z = DESK_TOP + 0.04 + lift
        for _ in range(3):
            reach(sd, (spot[0], spot[1], z), pole, hand_dir)
            z += DESK_TOP + 0.003 + lift - hand_low(sd)
        reach(sd, (spot[0], spot[1], z), pole, hand_dir)

    def forearm_flat(sd, elbow_dir, fore_dir, hand_down=0.25):
        """the forearm laid flat on the desk: the elbow put down on it (as far from the shoulder as the upper arm
        allows, toward elbow_dir) and the forearm along fore_dir, its sleeve's underside on the desk's top"""
        S = pbx['upperarm' + sd].head.copy()
        L1 = upper_len[sd]
        ez = DESK_TOP + 0.045
        for _ in range(3):
            dz = S.z - ez
            h = math.sqrt(max(L1 * L1 - dz * dz, 0.0))
            d2 = Vector((elbow_dir[0], elbow_dir[1], 0)).normalized()
            E = S + d2 * h - Vector((0, 0, min(dz, L1)))
            aim_('upperarm' + sd, E - S)
            aim_('forearm' + sd, Vector((fore_dir[0], fore_dir[1], 0)))
            aim_('hand' + sd, Vector((fore_dir[0], fore_dir[1], -hand_down)))
            low = low_of('forearm' + sd, SLEEVE_PTS[sd])
            ez += DESK_TOP + 0.008 - low
        # the hand laid down onto the desk too: as far down as it goes without passing into it
        best = -0.6
        for i in range(36):
            hd = -0.6 + i * 0.05
            aim_('hand' + sd, Vector((fore_dir[0], fore_dir[1], -hd)))
            if hand_low(sd) >= DESK_TOP + 0.003:
                best = hd
        aim_('hand' + sd, Vector((fore_dir[0], fore_dir[1], -best)))

    def straighten(k):
        """his torso and head brought from the idle's slight twist toward straight (k = 1): a face-on pose"""
        for nm_ in ('root', 'spine', 'chest', 'neck', 'head'):
            pbx[nm_].rotation_quaternion = base[nm_].slerp(Quaternion(), min(1.0, max(0.0, k)))
        bpy.context.view_layer.update()

    def look_at(target, share=0.6):
        """turn the head (and the neck, the rest) so his face, the eye sockets, points at target"""
        for nm_, part in (('neck', 1 - share), ('head', 1.0)):
            bpy.context.view_layer.update()
            h = pbx['head']
            eyes = h.matrix @ h.bone.matrix_local.inverted() @ Vector((0, -0.08, 1.74))
            face = (h.matrix.to_3x3() @ h.bone.matrix_local.to_3x3().inverted() @ Vector((0, -1, 0.15))).normalized()
            want = (Vector(target) - eyes).normalized()
            q = Quaternion().slerp(face.rotation_difference(want), part)
            b = pbx[nm_]
            T = Matrix.Translation(b.matrix.translation)
            b.matrix = T @ q.to_matrix().to_4x4() @ T.inverted() @ b.matrix
        bpy.context.view_layer.update()

    def hide_cigar():
        pbx['cigar'].scale = (0, 0, 0)

    def show_cigar():
        pbx['cigar'].scale = (1, 1, 1)

    DESK_TOP = 0.97

    # ── idle (replaces the Mixamo idle under the same name): menace at rest, ten seconds so it does not read as a
    #    loop. He breathes (three breaths), his weight shifts, his head turns slowly over the desk while his eyes
    #    dart; now and then he drums the fingers of his left hand on the desk (40-110), cracks his neck to one side
    #    and the other (140-190), and straightens his tie with his right hand (215-272). Frame 300 = frame 1. ──
    idle_len = IDLE_LEN

    def _ease(x):
        x = min(1.0, max(0.0, x))
        return x * x * (3 - 2 * x)

    def _env(f, a, b, c, d):
        """0 before a, up to 1 at b, 1 to c, down to 0 at d (eased)"""
        if f <= a or f >= d:
            return 0.0
        if f < b:
            return _ease((f - a) / (b - a))
        if f <= c:
            return 1.0
        return 1.0 - _ease((f - c) / (d - c))

    def _keys(f, pts):
        """eased piecewise curve through (frame, value) points"""
        if f <= pts[0][0]:
            return pts[0][1]
        for (fa, va), (fb, vb) in zip(pts, pts[1:]):
            if f <= fb:
                return va + (vb - va) * _ease((f - fa) / (fb - fa))
        return pts[-1][1]

    def idle_pose(t):
        reset()
        hide_cigar()
        f = 1 + t * (idle_len - 1)
        ph = 2 * math.pi * t
        b = math.sin(3 * ph)                                      # three breaths in the loop
        turn_('spine', 'X', -3 + 0.8 * b)
        turn_('spine', 'Z', 1.6 * math.sin(ph))                   # his weight shifting, side to side
        turn_('chest', 'X', -5 + 1.6 * math.sin(3 * ph + 0.0))    # chest up; the breath
        turn_('chest', 'Z', -1.0 * math.sin(ph) + 0.6 * math.sin(2 * ph))
        turn_('neck', 'X', 6 + 0.8 * math.sin(3 * ph))
        roll = _keys(f, [(140, 0), (158, 13), (161, 17), (168, 3), (174, -11), (176, -15), (190, 0)])   # neck crack
        tie = _env(f, 215, 233, 256, 272)
        turn_('head', 'X', 12 + 2.5 * math.sin(2 * ph) + 1.2 * math.sin(5 * ph) - 7 * tie)   # head down, glaring
        turn_('head', 'Z', 6 * math.sin(ph) + 2.0 * math.sin(4 * ph) + 5 * tie)            # a slow look over the desk
        turn_('head', 'Y', roll + 1.0 * math.sin(3 * ph))
        lift = 0.004 + 0.003 * (1 + math.sin(3 * ph))
        drum = _env(f, 40, 48, 102, 110)
        if drum:
            ex = {}
            for k_, fn in enumerate(('pinky', 'ring', 'middle', 'index')):   # pinky to index, over and over
                phs = (f - 40 - 3 * k_) % 14
                up_ = -22 * math.sin(math.pi * phs / 6) if phs < 6 else 6 * math.sin(math.pi * (phs - 6) / 8)
                ex[fn] = (up_ * drum, 0.3 * up_ * drum, 0)
            fingers('P', 'relaxed', ex)
        else:
            fingers('P', 'relaxed', {'index': (3 * math.sin(4 * ph), 0, 0), 'middle': (2 * math.sin(4 * ph + 1), 0, 0)})
        fingers('N', 'pick' if tie > 0.6 else 'relaxed', None if tie > 0.6 else
                {'ring': (3 * math.sin(3 * ph + 2), 0, 0), 'pinky': (3 * math.sin(3 * ph + 2.5), 0, 0)})
        for sd, sx in (('P', 1), ('N', -1)):
            fist_to(sd, (sx * (0.27 + 0.01 * math.sin(ph + sx) - 0.01 * math.sin(sx) + 0.01 * math.sin(sx)), -0.235),
                    (sx * 0.9, 0.55, -0.35), (sx * 0.08, -0.9, -0.45), lift)   # elbows out: broad
        if tie > 0:
            # the right hand up to the knot of his tie, a tug or two, and back down to the desk
            desk_w = pbx['handN'].head.copy()
            knot = pbx['neck'].head + Vector((0.0, -0.085, -0.035))
            tug = 0.012 * math.sin(2 * math.pi * (f - 236) / 7) * _env(f, 234, 238, 248, 252)
            to_w = knot + Vector((-0.035 + tug, -0.045, -0.075 - 0.01 * _env(f, 240, 244, 246, 250)))
            k_ = _ease(tie)
            w_ = desk_w.lerp(to_w, k_) + Vector((0, -0.04, 0.05)) * math.sin(math.pi * k_)
            reach('N', w_, (-1.0, 0.3, -0.5), Vector((0.05, -0.35, -0.25)).lerp(Vector((0.35, 0.2, 1.0)), k_))
        jaw(1.2 * (1 - math.cos(4 * ph)) + 3 * _env(f, 158, 160, 161, 164) + 3 * _env(f, 174, 175, 176, 179))
    act_idle = bpy.data.actions.new('idle-keyed')
    rig.animation_data.action = act_idle
    CUR['clip'] = 'idle'
    for f in range(1, idle_len + 1, 2):
        idle_pose((f - 1) / (idle_len - 1))
        key_all(f)
    idle_pose(1.0)
    key_all(idle_len)
    floor_pass('idle', idle_len)
    flicker(idle_len)
    for tr in rig.animation_data.nla_tracks:
        if tr.name == 'idle':
            for st_ in list(tr.strips):
                tr.strips.remove(st_)
            tr.strips.new('idle', 1, act_idle)
    old = bpy.data.actions.get('idle')
    if old:
        bpy.data.actions.remove(old)
    act_idle.name = 'idle'
    rig.animation_data.action = None
    idle_pose(0)
    base.update({b.name: b.rotation_quaternion.copy() for b in pbx})
    for i_, (nm_, ln_) in enumerate(CLIPS):
        if nm_ == 'idle':
            CLIPS[i_] = ('idle', idle_len)
    print(f'CLIP idle: {idle_len} frames (hand-keyed, replaces the Mixamo idle)')

    # ── lean: anger, both hands slam flat on the desk, the skull thrust far out at you, a laugh, back upright ──
    act = new_clip('lean')
    L = 120

    EDGE_Q = (0, -0.13, DESK_TOP)             # his belly where it meets the desk's back edge
    LP = [float(v) for v in os.environ.get('LEANP', '50,18,14,36,0.40,-0.56').split(',')]

    def lean_pose(amount, head_up, laugh_jaw=0.0, shake=0.0):
        reset()
        hide_cigar()
        straighten(amount)
        hinge_('root', LP[0] * amount, EDGE_Q)
        turn_('spine', 'X', LP[1] * amount)
        turn_('chest', 'X', LP[2] * amount + shake)
        turn_('neck', 'X', LP[3] * amount)
        turn_('head', 'X', -head_up)          # the face lifted toward the player
        for sd, sx in (('P', 1), ('N', -1)):
            a_ = amount
            fist_to(sd, (sx * (0.27 + 0.01 * math.sin(sx) + (LP[4] - 0.27) * a_), -0.235 + (LP[5] + 0.235) * a_),
                    Vector((sx * 0.9, 0.55, -0.35)).lerp(Vector((sx * 1.0, 0.6, 0.6)), a_),
                    Vector((sx * 0.08, -0.9, -0.45)).lerp(Vector((sx * 0.15, -0.9, -0.3)), a_), 0.007 * (1 - a_))
        jaw(laugh_jaw)
    lean_pose(0, 0)
    key_all(1)
    reset()
    hide_cigar()
    turn_('chest', 'X', -6)                   # draws himself up, furious
    turn_('head', 'X', 8)
    aim_('upperarmP', (0.5, -0.2, 0.7))
    aim_('forearmP', (0.2, -0.6, 0.75))
    aim_('upperarmN', (-0.5, -0.2, 0.7))
    aim_('forearmN', (-0.2, -0.6, 0.75))
    jaw(6)
    key_all(14)
    lean_pose(0.35, 10, 4)                    # SLAM: both hands planted
    key_all(22)
    HU = float(os.environ.get('LEANHU', 74))
    lean_pose(1.0, HU, 2)                     # the skull thrust out at the player
    key_all(34)
    for i, f in enumerate(range(38, 92, 3)):  # the laugh: jaw chattering, head thrown back a little, shoulders shaking
        lean_pose(1.0, HU + 8 * math.sin(i * 0.5) + (6 if i % 2 else 0), 24 if i % 2 == 0 else 6, 1.6 * (1 if i % 2 else -1))
        key_all(f)
    lean_pose(1.0, HU - 4, 4)
    key_all(96)
    lean_pose(0.3, 8, 2)
    key_all(110)
    lean_pose(0, 0)
    key_all(L)
    floor_pass('lean', L)
    flicker(L, lambda f: 1.25 if 30 < f < 95 else 1.0)
    lean_pose(1.0, HU, 2)
    skull_lean = (pbx['head'].matrix @ pbx['head'].bone.matrix_local.inverted() @ Vector((0, -0.02, 1.72))).copy()
    finish('lean', act, L)

    # ── tantrum: rears up, pounds the desk three times, roars, then collapses forward and down and hangs there
    #    panting, forearms flat on the desk and the skull low between them (the players climb fist -> skull), rises ──
    act = new_clip('tantrum')
    TL = 295
    T_POUNDS = (18, 32, 46)                   # the fists stop on the desk
    T_ROAR = (56, 84)
    T_FALL, T_LAND, T_HOLD = (86, 94, (100, 250))
    TS = (0.25, -0.36)                        # where each fist lands, every pound (his metres, x = +- this)
    TP = [float(v) for v in os.environ.get('TANTP', '46,18,38,34,28').split(',')]

    FIST_DIR = lambda sx: (sx * 0.05, -0.75, -0.65)   # the fist's knuckles brought down onto the desk

    def rage_up(k=1.0, jaw_deg=10):
        """both fists hauled up over his head, chest reared back, the skull tipped back screaming at the ceiling"""
        reset()
        hide_cigar()
        straighten(0.6)
        turn_('spine', 'X', -3 * k)
        turn_('chest', 'X', -13 * k)
        turn_('neck', 'X', 4 - 6 * k)
        turn_('head', 'X', 8 - 14 * k)
        for sd, sx in (('P', 1), ('N', -1)):
            fist(sd)
            aim_('upperarm' + sd, Vector((sx * 0.5, -0.25, 0.25)).lerp(Vector((sx * 0.32, 0.18, 0.93)), k))
            aim_('forearm' + sd, Vector((sx * 0.1, -0.55, 0.3)).lerp(Vector((-sx * 0.12, 0.35, 0.93)), k))
            aim_('hand' + sd, Vector((sx * 0.05, -0.6, 0.6)).lerp(Vector((-sx * 0.1, 0.3, 0.95)), k))
        jaw(jaw_deg)

    def pound_both(rebound=0.0, jaw_deg=14, drive=1.0):
        """both hands slammed down on the same two spots; drive > 1 the body still coming down past them (the
        squash at the impact), < 1 on its way"""
        reset()
        hide_cigar()
        straighten(1.0)
        hinge_('root', 16 * drive, EDGE_Q)
        turn_('spine', 'X', 8 * drive)
        turn_('chest', 'X', 12 * drive)
        turn_('neck', 'X', 8 * drive)
        turn_('head', 'X', 18 * drive)      # the head snaps down with the blow
        for sd, sx in (('P', 1), ('N', -1)):
            fist(sd)
            fist_to(sd, (sx * TS[0], TS[1]), (sx * 1.0, 0.5, 0.3), FIST_DIR(sx), rebound)
        jaw(jaw_deg)

    def roar(shake=0.0, jaw_deg=42):
        reset()
        hide_cigar()
        straighten(0.7)
        turn_('chest', 'X', -14 + shake)
        turn_('neck', 'X', -12)
        turn_('head', 'X', -30 - shake)       # the skull thrown back
        for sd, sx in (('P', 1), ('N', -1)):
            fist(sd)
            aim_('upperarm' + sd, (sx * 0.8, -0.15, -0.35))
            aim_('forearm' + sd, (sx * 0.45, -0.65, 0.35))
            aim_('hand' + sd, (sx * 0.2, -0.7, 0.5))
        jaw(jaw_deg)

    def collapse(k=1.0, b=0.0, deep=0.0, lift=None):
        """k: how far down (1 = the hold); b: the panting breath, -1..1; deep: a little past it on landing"""
        reset()
        hide_cigar()
        straighten(1.0)
        hinge_('root', TP[0] * k - 0.8 * b, EDGE_Q)
        r_ = pbx['root']                      # slumped a little to his right: the head on its side lies mid-desk
        r_.matrix = Matrix.Translation((-HEADP[4] * k, 0, 0)) @ r_.matrix
        bpy.context.view_layer.update()
        turn_('spine', 'X', TP[1] * k)
        turn_('chest', 'X', TP[2] * k + 1.5 * b)
        turn_('neck', 'X', TP[3] * k + 3 * deep)
        turn_('head', 'X', TP[4] * k - 2 * b + 4 * deep)   # tipped forward: the crown toward the players
        for sd, sx in (('P', 1), ('N', -1)):
            if lift is None:
                forearm_flat(sd, (sx * 0.5, -0.7), (-sx * 0.12, -1.0))
            else:                             # falling onto / pushing up from his hands, where they lie in the hold
                fist_to(sd, HOLD_WRIST[sd], (sx * 1.0, 0.3, 0.6), (-sx * 0.12, -1.0, -0.3), lift)
        jaw(8 + 5 * b)
        if lift is None:
            jaw(16 + 8 * b)                   # hanging open, panting
            head_on_side(b, deep)

    # The skull laid on its side on the desk: its top toward his left (+x), the right cheek and jaw on the wood, the face
    # toward the players (one burning socket above the other, the teeth at their level), the left temple up: the
    # cranium's side is what they stomp. The neck reaches down to it from behind, so the collar is hidden behind it.
    SKULL_PTS = np.array([v.co[:] + (1.0,) for v in skull.data.vertices
                          if any(g.group == skull.vertex_groups['head'].index for g in v.groups)])
    JAW_PTS = np.array([v.co[:] + (1.0,) for v in skull.data.vertices
                        if any(g.group == skull.vertex_groups['jaw'].index for g in v.groups)])
    HEADP = [float(v) for v in os.environ.get('HEADP', '0.35,-0.9,8,4,0.06').split(',')]   # neck's way (x, y), face down, roll, slide

    def head_on_side(b=0.0, deep=0.0):
        hb = pbx['head']
        # the wanted turn of the head bone, in his space: its length (up the skull) along +x, its z (the face) toward
        # the players, a little down at the desk; a breath rocks it a hair
        fd = math.radians(HEADP[2] + 1.5 * b)
        rl = math.radians(HEADP[3])
        face = Vector((0, -math.cos(fd), -math.sin(fd)))
        up_ = Vector((math.cos(rl), 0, math.sin(rl)))
        up_ = (up_ - face * up_.dot(face)).normalized()
        R = Matrix((face.cross(up_) * -1, up_, face)).transposed()   # columns: x = up x face, y = up, z = face
        R = Matrix((up_.cross(face), up_, face)).transposed()
        rest_inv = np.array(hb.bone.matrix_local.inverted())
        loc_s = (SKULL_PTS @ rest_inv.T)[:, :3]
        loc_j = (JAW_PTS @ np.array(pbx['jaw'].bone.matrix_local.inverted()).T)[:, :3]
        hinge_l = np.array((hb.bone.matrix_local.inverted() @ pbx['jaw'].bone.head_local)[:])
        Rn = np.array(R)
        low_off = min(float((loc_s @ Rn.T)[:, 2].min()), float(((loc_j - 0 * hinge_l) @ Rn.T)[:, 2].min()))
        want_z = DESK_TOP + 0.004 - low_off - 0.004 * deep
        N_ = pbx['neck'].head.copy()
        Ln = pbx['neck'].length
        if abs(want_z - N_.z) > Ln:
            print('HEAD short of the desk by', round(abs(want_z - N_.z) - Ln, 4))
        dz = max(-Ln * 0.999, min(Ln * 0.999, want_z - N_.z))
        h_ = math.sqrt(Ln * Ln - dz * dz)
        d2 = Vector((HEADP[0], HEADP[1], 0)).normalized()
        aim_('neck', d2 * h_ + Vector((0, 0, dz)))
        hb.matrix = Matrix.Translation(hb.matrix.translation) @ R.to_4x4()
        bpy.context.view_layer.update()
        for sd in 'PN':                       # his eye fire still burns upward
            aim_('fire' + sd, (0, 0, 1))
        return want_z - N_.z

    HOLD_WRIST = {}
    collapse(1.0)
    for sd in 'PN':
        HOLD_WRIST[sd] = (pbx['hand' + sd].head.x, pbx['hand' + sd].head.y)

    lean_pose(0, 0)
    key_all(1)
    rage_up(1.0, 16)
    key_all(10)
    for n_, fp in enumerate(T_POUNDS):
        pound_both(0.14, 26, 0.55)            # coming down fast
        key_all(fp - 2)
        pound_both(0.0, 30, 1.15)             # the blow: the body drives on past the stopped hands
        key_all(fp)
        pound_both(0.014, 22, 0.95)           # the rebound
        key_all(fp + 2)
        pound_both(0.0, 18, 1.0)
        key_all(fp + 3)
        if n_ < 2:
            rage_up(0.6, 16)                  # hauled straight back up
            key_all(fp + 6)
            rage_up(1.0, 20)                  # a beat at the top
            key_all(fp + 9)
    roar(0, 30)
    key_all(T_ROAR[0] - 4)
    for i, f in enumerate(range(T_ROAR[0], T_ROAR[1] + 1, 4)):
        roar(1.2 * (1 if i % 2 else -1), 40 + 4 * (i % 2))
        key_all(f)
    collapse(0.45, 0, 0, 0.10)                # drops forward onto his hands
    key_all(T_FALL)
    collapse(0.8, 0, 0, 0.03)
    key_all(T_FALL + 4)
    collapse(1.0, 0, 1.0)                     # lands, a little past where he stays
    key_all(T_LAND)
    PER = 50                                  # the panting's period: the hold is three whole breaths
    for f in range(T_HOLD[0], T_HOLD[1] + 1, 5):
        collapse(1.0, math.sin(2 * math.pi * (f - T_HOLD[0]) / PER))
        key_all(f)
    for f, k_, lf in ((T_HOLD[1] + 6, 0.9, 0.0), (T_HOLD[1] + 12, 0.75, 0.0), (T_HOLD[1] + 18, 0.58, 0.0),
                      (T_HOLD[1] + 24, 0.42, 0.005), (T_HOLD[1] + 31, 0.25, 0.02)):   # heaves himself up on his hands
        collapse(k_, 0, 0, lf)
        key_all(f)
    lean_pose(0, 0)
    key_all(TL)
    floor_pass('tantrum', TL)
    flicker(TL, lambda f: 1.5 if f < T_ROAR[1] + 2 else 0.8 if T_LAND <= f <= T_HOLD[1] else 1.0)
    finish('tantrum', act, TL)

    # ── deathSlump: the last stomp lands while he lies in the tantrum's hold; from that pose (his head on its cheek on
    #    the desk) a last gasp lifts the skull a little, the jaw drops, the fire dies down, and he slides away for good:
    #    the head rolls face up, the arms go limp and slide off, the body sags back and down behind the desk until only
    #    the skull, on the desk's back edge, and one hand are left on the desk; then still ──
    act = new_clip('deathSlump')
    DL = 120
    D_GASP, D_JAW, D_SLIDE, D_STILL = 12, 22, (40, 84), 84
    DP = [float(v) for v in os.environ.get('DEATHP', '0.24,0.24,-0.30,0.03').split(',')]  # sag down, back, head x, lift

    def place_head(face, up_, d2, want_low=DESK_TOP + 0.004):
        """the head turned to face / up_ and its neck reaching so that the skull's lowest point is at want_low"""
        hb = pbx['head']
        face = Vector(face).normalized()
        up_ = (Vector(up_) - face * Vector(up_).dot(face)).normalized()
        R = Matrix((up_.cross(face), up_, face)).transposed()
        loc_s = (SKULL_PTS @ np.array(hb.bone.matrix_local.inverted()).T)[:, :3]
        low_off = float((loc_s @ np.array(R).T)[:, 2].min())
        want_z = want_low - low_off
        N_ = pbx['neck'].head.copy()
        Ln = pbx['neck'].length
        if abs(want_z - N_.z) > Ln:
            print('DEATH head short by', round(abs(want_z - N_.z) - Ln, 4))
        dz = max(-Ln * 0.999, min(Ln * 0.999, want_z - N_.z))
        h_ = math.sqrt(Ln * Ln - dz * dz)
        aim_('neck', Vector((d2[0], d2[1], 0)).normalized() * h_ + Vector((0, 0, dz)))
        hb.matrix = Matrix.Translation(hb.matrix.translation) @ R.to_4x4()
        bpy.context.view_layer.update()

    def dead(t_):
        """t_ 0 = still in the hold's pose ... 1 = gone: sagged behind the desk, the skull face up on its back edge"""
        e_ = t_ * t_ * (3 - 2 * t_)
        reset()
        hide_cigar()
        straighten(1.0)
        hinge_('root', TP[0] * (1 - 0.55 * e_), EDGE_Q)
        r_ = pbx['root']
        r_.matrix = Matrix.Translation((-HEADP[4] * (1 - e_), DP[1] * e_, -DP[0] * e_)) @ r_.matrix
        bpy.context.view_layer.update()
        turn_('spine', 'X', TP[1] * (1 - 0.3 * e_))
        turn_('chest', 'X', TP[2] * (1 - 0.6 * e_))
        turn_('chest', 'Y', -8 * e_)
        # the right arm slides back off the desk and hangs behind it; the left lies on, its hand at the edge
        if e_ < 0.5:
            forearm_flat('N', (-0.5, -0.7 + 1.2 * e_), (0.12, -1.0 + 0.8 * e_))
        else:
            aim_('upperarmN', (-0.25, 0.25, -1.0))
            aim_('forearmN', (-0.1, 0.1, -1.0))
            aim_('handN', (0.0, 0.0, -1.0))
        if e_ < 0.35:
            forearm_flat('P', (0.5, -0.7), (-0.12, -1.0))
        else:
            fist_to('P', (0.30 - 0.05 * e_, -0.40 + 0.20 * e_), (1.0, 0.3, 0.4), (-0.1, -0.9, -0.4), 0.003)
        jaw(30 + 12 * min(1.0, t_ * 3))
        # the head: from on its cheek (face to the players) rolling over onto the back of the skull, face up, at the
        # desk's back edge
        fd = math.radians(HEADP[2])
        face0 = Vector((0, -math.cos(fd), -math.sin(fd)))
        up0 = Vector((math.cos(math.radians(HEADP[3])), 0, math.sin(math.radians(HEADP[3]))))
        face1, up1 = Vector((0, -0.92, -0.38)).normalized(), Vector((0.95, 0, -0.3)).normalized()   # rolled a little further, dead
        face = face0.lerp(face1, e_).normalized()
        upv = up0.lerp(up1, e_).normalized()
        place_head(face, upv, Vector((HEADP[0], HEADP[1], 0)).lerp(Vector((0.6, -0.8, 0)), e_))
        for sd in 'PN':
            aim_('fire' + sd, (0, 0, 1))
    collapse(1.0)                             # the hold, as the tantrum holds it
    jaw(16)
    head_on_side(0, 0)
    key_all(1)
    collapse(1.0, 1.0)                        # a last gasp: the chest heaves, the skull lifts a hair
    jaw(10)
    head_on_side(1.0, -6)
    key_all(D_GASP)
    collapse(1.0, -0.4)
    jaw(42)                                   # the jaw drops
    head_on_side(-0.4, 0)
    key_all(D_JAW)
    collapse(1.0, -0.6)
    jaw(42)
    head_on_side(-0.6, 1)
    key_all(D_SLIDE[0])
    for f in range(D_SLIDE[0] + 6, D_SLIDE[1] + 1, 6):
        dead((f - D_SLIDE[0]) / (D_SLIDE[1] - D_SLIDE[0]))
        key_all(f)
    dead(1.0)
    key_all(DL)
    floor_pass('deathSlump', DL)
    flicker(DL, lambda f: 1.0 if f < D_JAW else max(0.12, 1.0 - 0.9 * (f - D_JAW) / (D_STILL - D_JAW)))
    finish('deathSlump', act, DL)

    # ── scytheL / scytheR: he lays one forearm flat on the desk out at one side and drags it right across the desk's
    #    top to the other side, low, the forearm and hand skimming the surface (jump it), then lifts it back.
    #    scytheL starts on the players' left (his right arm, x < 0) and sweeps to their right; scytheR is its mirror ──
    SL = 95
    S_DOWN, S_GO, S_END, S_UP = 22, 30, 60, 78
    SA = [float(v) for v in os.environ.get('SCYP', '80,86,44,14,12,0.14').split(',')]   # start / end angle, bend, slide
    for nm_s, sd, sx in (('scytheL', 'N', -1), ('scytheR', 'P', 1)):
        od = 'P' if sd == 'N' else 'N'
        act = new_clip(nm_s)

        def sbody(k, ang):
            """k: how far down over the desk; ang: where the arm points, degrees from straight ahead, + toward the
            players' right (his left, x > 0)"""
            reset()
            hide_cigar()
            straighten(k)
            hinge_('root', SA[2] * k, EDGE_Q)
            r_ = pbx['root']                         # his waist slides along the desk's back edge with the arm
            r_.matrix = Matrix.Translation((SA[5] * ang / 90.0 * k, 0, 0)) @ r_.matrix
            bpy.context.view_layer.update()
            turn_('spine', 'X', SA[3] * k)
            turn_('chest', 'X', SA[4] * k)
            turn_('chest', 'Y', sx * 7 * k)          # the sweeping shoulder dropped toward the desk
            turn_('chest', 'Z', 0.5 * ang * k)
            turn_('head', 'Z', 0.3 * ang * k)
            fist_to(od, (-sx * 0.48, -0.19), (-sx * 1.0, 0.5, 0.3), (-sx * 0.1, -0.9, -0.3), 0.004)

        def radial(ang):
            a_ = math.radians(ang)
            return (math.sin(a_), -math.cos(a_))

        def on_desk(ang):
            d_ = radial(ang)
            forearm_flat(sd, d_, d_, 0.2)

        lean_pose(0, 0)
        key_all(1)
        A0, A1 = sx * SA[0], -sx * SA[1]       # from the arm's own side across to the other
        sbody(0.5, A0)                          # the arm swung out to its side, up: the warning
        aim_('upperarm' + sd, (sx * 0.85, -0.2, 0.2))
        aim_('forearm' + sd, (sx * 0.8, -0.5, 0.35))
        aim_('hand' + sd, (sx * 0.6, -0.7, 0.2))
        jaw(10)
        key_all(12)
        sbody(1.0, A0)
        on_desk(A0)                             # the forearm slams flat on the desk out at the side
        jaw(16)
        key_all(S_DOWN)
        sbody(1.0, A0 - sx * 2)
        on_desk(A0 - sx * 2)
        jaw(12)
        key_all(S_GO)
        n_ = 10
        for i in range(1, n_ + 1):              # the drag across, eased in and out
            t_ = i / n_
            e_ = t_ * t_ * (3 - 2 * t_)
            ang = (A0 - sx * 2) * (1 - e_) + A1 * e_
            sbody(1.0, ang)
            on_desk(ang)
            jaw(20)
            key_all(S_GO + round((S_END - S_GO) * t_))
        sbody(1.0, A1)
        on_desk(A1)
        jaw(8)
        key_all(S_END + 6)
        sbody(0.55, A1 * 0.5)                   # the arm drawn back in off the desk as he straightens
        fist_to(sd, (-sx * 0.12, -0.33), (sx * 1.0, 0.5, 0.2), (-sx * 0.3, -0.9, -0.2), 0.05)
        jaw(4)
        key_all(S_UP)
        lean_pose(0, 0)
        key_all(SL)
        floor_pass(nm_s, SL)
        flicker(SL, lambda f: 1.3 if S_DOWN - 4 < f < S_END + 4 else 1.0)
        finish(nm_s, act, SL)

    # ── poundP / poundN: one overhead blow with one hand (P his left, N his right) on a spot in front of him that he
    #    stares at from the wind-up on; the hand stops ON the desk, rebounds a little, trembles planted, lifts ──
    PL = 160
    P_HIT, P_HOLD = 44, (49, 124)
    PSPOT = (0.06, -0.48)                     # x = +- this (the side of the striking arm), his metres
    for sd, sx in (('P', 1), ('N', -1)):
        od = 'N' if sd == 'P' else 'P'
        spot = (sx * PSPOT[0], PSPOT[1])
        spot3 = Vector((spot[0], spot[1], DESK_TOP))
        act = new_clip('pound' + sd)

        def body(k, look=1.0, shake=0.0):
            reset()
            hide_cigar()
            fist(sd)                          # the striking hand curls shut in the wind-up (frames 1-10) and stays
            straighten(min(1.0, k))           # (fully square by the blow: the two arms' clips mirror each other)
            hinge_('root', 22 * k, EDGE_Q)
            turn_('spine', 'X', 8 * k)
            turn_('chest', 'X', 8 * k + shake)
            turn_('chest', 'Z', -sx * 6 * k)  # the striking shoulder brought forward
            if look:
                look_at(spot3)
            # the other hand braced on the desk at his side
            fist_to(od, (-sx * 0.33, -0.34), (-sx * 1.0, 0.5, 0.3), (-sx * 0.1, -0.9, -0.25))

        def raised(k, back=0.0):
            """the striking arm up: k = 1 high over his head, back = 1 cocked far behind it (the fist behind the skull)"""
            up_ = Vector((sx * 0.28, 0.12 + 0.30 * back, 0.95))
            aim_('upperarm' + sd, Vector((sx * 0.45, -0.1, 0.35)).lerp(up_, k))
            aim_('forearm' + sd, Vector((sx * 0.2, -0.5, 0.2)).lerp(Vector((-sx * 0.05, 0.35 + 0.55 * back, 0.75 - 0.6 * back)), k))
            aim_('hand' + sd, Vector((sx * 0.1, -0.5, 0.3)).lerp(Vector((0, 0.6 + 0.3 * back, 0.3 - 0.5 * back)), k))

        def coil(c):
            """the chest and shoulders turning into the blow: the striking shoulder drawn back and up, the chest
            reared, the body leaning away from the arm"""
            turn_('spine', 'Z', sx * 6 * c)
            turn_('chest', 'Z', sx * 18 * c)
            turn_('chest', 'X', -12 * c)
            turn_('chest', 'Y', -sx * 5 * c)
            fist_to(od, (-sx * 0.33, -0.34), (-sx * 1.0, 0.5, 0.3), (-sx * 0.1, -0.9, -0.25))   # still braced

        lean_pose(0, 0)
        key_all(1)
        body(0.2, 0.5)
        coil(0.3)
        look_at(spot3)
        raised(0.45)
        jaw(6)
        key_all(10)
        body(0.0, 0.0)
        coil(0.85)
        look_at(spot3, 0.5)                   # the head leads: eyes on the spot
        raised(1.0, 0.6)
        jaw(12)
        key_all(22)
        body(0.0, 0.0)
        coil(1.0)
        look_at(spot3, 0.5)
        raised(1.0, 0.95)                     # the top: a beat of stillness, the fist behind his skull
        jaw(16)
        key_all(26)
        body(0.0, 0.0)
        coil(1.04)
        look_at(spot3, 0.5)
        raised(1.0, 1.0)
        jaw(18)
        key_all(34)
        body(0.45, 1.0)                       # it comes: the shoulder whips round first
        coil(0.4)
        look_at(spot3)
        raised(0.85, 0.2)
        jaw(22)
        key_all(39)
        body(1.0, 1.0)
        fist_to(sd, (spot[0], spot[1] + 0.06), (sx * 1.0, 0.4, 0.4), (0, -0.85, -0.5), 0.06)
        jaw(24)
        key_all(42)
        GLARE = Vector((0, -0.85, DESK_TOP + 0.09))   # the players' eyes, out on the desk
        HOLD_K = 1.08                         # leaning into the planted fist: the arm reaches the spot all the hold
        for f, lift, jd, kk in ((P_HIT, 0.0, 26, 1.12), (P_HIT + 2, 0.015, 18, 1.04), (P_HOLD[0], 0.0, 12, HOLD_K)):
            body(kk)                          # the body drives on past the stopped hand, then settles
            if f >= P_HOLD[0]:
                look_at(GLARE, 0.45)          # and with the fist planted he lifts his face and glares at them
            elif f > P_HIT:
                look_at(GLARE * 0.5 + spot3 * 0.5, 0.45)
            fist_to(sd, spot, (sx * 1.0, 0.4, 0.3), (0, -0.75, -0.65), lift)
            jaw(jd)
            key_all(f)
        TRE = (P_HOLD[1] - P_HOLD[0]) / 5.0
        for f in range(P_HOLD[0] + 5, P_HOLD[1] + 1, 5):
            body(HOLD_K, shake=0.6 * math.sin(2 * math.pi * (f - P_HOLD[0]) / TRE))
            look_at(GLARE, 0.45)
            fist_to(sd, spot, (sx * 1.0, 0.4, 0.3), (0, -0.75, -0.65))
            jaw(12 + 3 * math.sin(2 * math.pi * (f - P_HOLD[0]) / 25))
            key_all(f)
        body(0.6, 0.6)
        fist_to(sd, spot, (sx * 1.0, 0.4, 0.4), (0, -0.85, -0.4), 0.12)
        jaw(6)
        key_all(P_HOLD[1] + 12)
        lean_pose(0, 0)
        key_all(PL)
        floor_pass('pound' + sd, PL)
        flicker(PL, lambda f: 1.3 if 20 < f < P_HOLD[1] else 1.0)
        finish('pound' + sd, act, PL)

    # ── breath: rears back and fills his chest (jaw shut), lunges forward and down so the skull hangs low over the
    #    back of the desk with the jaw wide open along the desk's top, sweeps the blast slowly from his right to his
    #    left, shuts the jaw, and hangs there winded on his hands before he straightens ──
    act = new_clip('breath')
    L = 175
    B0, B1 = 46, 104                          # the breath, from the first flame to the last
    WIND = (114, 160)                         # winded: head hanging, hands planted (his opening)
    BRP = [float(v) for v in os.environ.get('BREATHP', '50,18,14,34,15,30,40').split(',')]
    MU0, LO0, _c, HI0 = mouth_points()

    def mouth_axis():
        bpy.context.view_layer.update()
        h, j = pbx['head'], pbx['jaw']
        Uw = h.matrix @ h.bone.matrix_local.inverted() @ MU0
        Lw = j.matrix @ j.bone.matrix_local.inverted() @ LO0
        Hw = j.matrix @ j.bone.matrix_local.inverted() @ HI0
        return ((Uw - Hw).normalized() + (Lw - Hw).normalized()).normalized(), (Uw + Lw) / 2

    def aim_mouth(want):
        for _ in range(3):
            ax_, _m = mouth_axis()
            q = ax_.rotation_difference(Vector(want).normalized())
            b_ = pbx['head']
            T = Matrix.Translation(b_.matrix.translation)
            b_.matrix = T @ q.to_matrix().to_4x4() @ T.inverted() @ b_.matrix
        bpy.context.view_layer.update()

    def hands_down(k):
        for sd, sx in (('P', 1), ('N', -1)):
            fist_to(sd, (sx * (0.27 + 0.01 * math.sin(sx) + 0.05 * k), -0.235 - 0.09 * k),
                    (sx * 0.9, 0.55, -0.35 + 0.7 * k), (sx * 0.1, -0.9, -0.35), 0.007 * (1 - k))

    def rear(k, jaw_deg=1.0):
        """drawing the breath in: chest up and back, shoulders up, head back, the jaw shut"""
        reset()
        hide_cigar()
        straighten(0.5 * k)
        turn_('spine', 'X', -4 * k)
        turn_('chest', 'X', -12 * k)
        turn_('neck', 'X', -6 * k)
        turn_('head', 'X', -16 * k)
        for sd, sx in (('P', 1), ('N', -1)):
            aim_('upperarm' + sd, Vector((sx * 0.45, 0.1, -0.85)).lerp(Vector((sx * 0.75, 0.25, -0.45)), k))
            aim_('forearm' + sd, Vector((sx * 0.1, -0.9, -0.3)).lerp(Vector((sx * 0.35, -0.7, 0.3)), k))
        jaw(jaw_deg)

    def blast(k, yaw=0.0, jaw_deg=None, hang=0.0, heave=0.0):
        """k: how far down; yaw: where the blast points (degrees, + toward his left); hang: winded, the head hanging"""
        reset()
        hide_cigar()
        straighten(k)
        hinge_('root', BRP[0] * k, EDGE_Q)
        turn_('spine', 'X', BRP[1] * k)
        turn_('chest', 'X', BRP[2] * k + heave)
        turn_('chest', 'Z', 0.35 * yaw)
        turn_('neck', 'X', BRP[3] * k)
        turn_('neck', 'Z', 0.25 * yaw)
        hands_down(k)
        jaw(BRP[6] if jaw_deg is None else jaw_deg)
        if hang:
            turn_('head', 'X', hang)
        else:   # the open mouth pointed along the desk's top toward the players, a little downward
            a_ = math.radians(yaw)
            d_ = math.radians(BRP[5])
            aim_mouth((math.sin(a_) * math.cos(d_), -math.cos(a_) * math.cos(d_), -math.sin(d_)))
    lean_pose(0, 0)
    key_all(1)
    rear(0.6, 1)
    key_all(14)
    rear(1.0, 0)                              # rears back, fills up
    key_all(28)
    rear(1.08, 0)
    key_all(38)
    blast(0.7, -BRP[4], 26)                   # the lunge
    key_all(43)
    SW = BRP[4]
    for f in range(B0, B1 + 1, 6):            # the blast, swept slowly from his right (-) to his left (+)
        t_ = (f - B0) / (B1 - B0)
        blast(1.0, -SW + 2 * SW * t_, BRP[6] + 3 * math.sin(f * 0.9))
        key_all(f)
    blast(1.0, SW, BRP[6])
    key_all(B1)
    blast(0.95, SW * 0.8, 4)                  # the jaw shuts
    key_all(B1 + 5)
    for f in range(WIND[0], WIND[1] + 1, 6):  # winded: head hanging, his back heaving
        blast(0.85, 0, 6 + 4 * math.sin(2 * math.pi * (f - WIND[0]) / 23), -20, 2.0 * math.sin(2 * math.pi * (f - WIND[0]) / 23))
        key_all(f)
    blast(0.5, 0, 4, 20)
    key_all(WIND[1] + 8)
    lean_pose(0, 0)
    key_all(L)
    floor_pass('breath', L)
    flicker(L, lambda f: 1.4 if B0 - 4 < f < B1 + 4 else 0.7 if WIND[0] <= f <= WIND[1] else 1.0)
    blast(1.0, 0)
    head_dir, mouth_breath = mouth_axis()
    finish('breath', act, L)

    # ── cigar: takes the cigar from the ashtray, draws on it, blows a long stream of smoke across the desk ──
    act = new_clip('cigar')
    L = 190
    ash = Vector(stage.set_to_boss((-8.5, 6.0, 0.9)))
    S0, S1 = 122, 166                         # the blow
    reset()
    mouth_rest = mouth()

    def rest_left():
        """his left hand laid on the desk's top by his chest, fingers relaxed (it stays put while he leans)"""
        fingers('P', 'relaxed')
        fist_to('P', (0.30, -0.25), (0.9, 0.55, -0.35), (0.08, -0.9, -0.45), 0.006)

    def cigar_body(head_turn=0.0, head_tilt=0.0, jaw_deg=2.0, lean=0.0):
        reset()
        turn_('spine', 'X', 6 * lean)
        turn_('chest', 'Z', -6 * lean)
        turn_('head', 'Z', head_turn)
        turn_('head', 'X', head_tilt)
        rest_left()                         # his left hand at rest on the desk, however he leans
        jaw(jaw_deg)

    AWAY = (Vector((-0.30, -0.22, 1.25)), Vector((0.25, -0.55, 0.80)))
    lean_pose(0, 0)                           # from the shared rest pose (the idle's first frame)
    key_all(1)
    cigar_body(-6, 6, lean=TAKE_LEAN)
    take_pose('N', 'open', 0.05)                                          # reaches to the ashtray, the hand opening
    key_all(30)
    cigar_body(-6, 6, lean=TAKE_LEAN)
    take_pose('N', 'open', 0.012)                                         # over it
    key_all(35)
    cigar_body(-6, 6, lean=TAKE_LEAN)
    take_pose('N', 'pick', 0.0)                                           # the fingers close round it
    key_all(38)
    cigar_body(-6, 6, lean=TAKE_LEAN)
    take_pose('N', 'pick', 0.0, held=True)                                # takes it: it leaves the ashtray now
    key_all(39)
    cigar_body(-4, 2, lean=0.6)
    take_pose('N', 'pick', 0.10, held=True)
    key_all(50)
    cigar_body(-6, -2, 2)
    smoke_hand('N', AWAY[0] + Vector((0.04, 0.0, 0.08)), AWAY[1])        # shifted to between the fingers
    key_all(62)
    for f, j in ((72, 1), (80, 4), (88, 1), (96, 5), (104, 1)):
        cigar_body(-8, -6, j)
        draw_pose('N')                                                    # to his teeth: draws
        key_all(f)
    cigar_body(4, 4, 2)
    smoke_hand('N', *AWAY)                                                # hand away, turns to you
    key_all(118)
    for f, ht, hb, j in ((S0, 6, 10, 14), (144, 2, 12, 16), (S1, -4, 10, 13), (170, 0, 2, 3)):
        cigar_body(ht, hb, j)
        smoke_hand('N', AWAY[0] + Vector((-0.01 if f in (144, S1) else 0, 0, -0.01 if f in (144, S1) else 0)), AWAY[1])
        key_all(f)
    cigar_body(-6, 6, lean=TAKE_LEAN)
    take_pose('N', 'pick', 0.0, held=True)                                # back in the ashtray
    key_all(182)
    cigar_body(-6, 6, lean=TAKE_LEAN)
    take_pose('N', 'pick', 0.0)                                           # let go of: it stays there
    key_all(183)
    cigar_body(-6, 6, lean=TAKE_LEAN)
    take_pose('N', 'open', 0.03)
    key_all(186)
    lean_pose(0, 0)                           # back to the shared rest pose
    key_all(L)
    flicker(L, lambda f: 1.45 if 74 < f < 106 else 1.0)                   # the eyes flare as he draws
    cigar_body(2, 12, 16)
    mouth_blow = mouth()
    finish('cigar', act, L)

    # The things on his desk, where the set puts them (tools/blender/build_set.py), in his own metres
    MUG = Vector(stage.set_to_boss((12.5, 6.8, 0.0)))       # its foot's middle; 0.043 round, 0.0975 tall
    MUG_R, MUG_H = 0.043, 0.0975
    PEN = Vector(stage.set_to_boss((2.5, -2.4, 0.24)))      # its middle, lying on the blotter (0.135 long, turned 24 deg)
    PLAYERS = Vector((0.0, -0.85, DESK_TOP + 0.09))         # the players' eyes, out on the desk

    def wrist_for(sd, tip, hdir):
        """the wrist's place that puts the hand's end (fingertips) at tip, the hand along hdir"""
        return Vector(tip) - Vector(hdir).normalized() * pbx['hand' + sd].length

    def hand_at(sd, tip, hdir, pole):
        reach(sd, wrist_for(sd, tip, hdir), pole, hdir)

    def tip_to(sd, fn, preset, target, hdir, pole):
        """the tip of finger fn (its last piece's end) put on target, the hand along hdir, its fingers set to preset"""
        fingers(sd, preset)
        w = wrist_for(sd, target, hdir) - Vector(hdir).normalized() * 0.08
        for _ in range(6):
            reach(sd, w, pole, hdir)
            bpy.context.view_layer.update()
            w = w + (Vector(target) - pbx[FINGER[sd][fn][-1]].tail)
        reach(sd, w, pole, hdir)

    # -- flick: takes his cigar from the ashtray, draws on it, then flicks it at the players three times with a snap of
    #    the wrist (the game throws a burning stub at each snap), contempt in his look; puts it back --
    act = new_clip('flick')
    FL = 150
    F_TAKE, F_DRAW, F_SNAPS, F_BACK = 29, (56, 70), (84, 94, 104), 131
    COCK = (Vector((-0.24, -0.30, 1.42)), (0.05, 0.35, 0.95))     # wrist, hand: cocked back by the shoulder
    SNAP = (Vector((-0.20, -0.44, 1.37)), (0.10, -0.95, -0.15))   # flung out at the players, the wrist snapped

    DRAW_DIR = Vector((0.80, -0.10, 0.45)).normalized()          # the hand coming up to his mouth from his right

    def flick_pose(wrist, hdir, held, lean=0.0, jaw_deg=4.0, look=True, head_turn=0.0, at_mouth=False, take=None):
        reset()
        hide_cigar()
        straighten(0.5)
        turn_('spine', 'X', 6 * lean)
        turn_('chest', 'Z', -6 * lean)
        rest_left()                         # his left hand at rest on the desk, however he leans
        if look:
            look_at(PLAYERS, 0.4)
        if head_turn:
            turn_('head', 'Z', head_turn)
            turn_('head', 'X', 10)
        if take:
            take_pose('N', take[0], take[1], held)
        elif at_mouth:
            draw_pose('N')                 # the cigar's mouth end between his front teeth
        elif held:
            smoke_hand('N', wrist, hdir)
        else:
            reach('N', wrist, (-1.0, 0.5, -0.3), hdir)
        jaw(jaw_deg)
    lean_pose(0, 0)
    key_all(1)
    flick_pose(None, None, False, TAKE_LEAN, 3, False, -6, take=('open', 0.05))
    key_all(20)
    flick_pose(None, None, False, TAKE_LEAN, 3, False, -6, take=('open', 0.012))
    key_all(25)
    flick_pose(None, None, False, TAKE_LEAN, 3, False, -6, take=('pick', 0.0))   # the fingers close round it
    key_all(F_TAKE - 1)
    flick_pose(None, None, True, TAKE_LEAN, 3, False, -6, take=('pick', 0.0))
    key_all(F_TAKE)                           # the cigar leaves the ashtray now, in his fingers
    flick_pose(None, None, True, 0.5, 3, take=('pick', 0.12))
    key_all(42)
    flick_pose(Vector((-0.22, -0.24, 1.36)), (0.25, -0.55, 0.8), True, 0.0, 3)   # shifted to between his fingers
    key_all(50)
    for f, j in ((F_DRAW[0], 3), (60, 4), (64, 3), (F_DRAW[1], 4)):   # between his teeth; draws, the coal glowing
        flick_pose(None, None, True, 0.0, j, at_mouth=True)
        key_all(f)
    flick_pose(COCK[0], COCK[1], True, 0.0, 10)
    key_all(78)
    for n_, fs in enumerate(F_SNAPS):         # three flicks, each from the cocked wrist, snapped out at them
        flick_pose(COCK[0], COCK[1], True, 0.0, 8)
        key_all(fs - 4)
        flick_pose(SNAP[0], SNAP[1], True, 0.0, 16)
        key_all(fs)
        flick_pose(SNAP[0].lerp(COCK[0], 0.3), (0.1, -0.7, 0.3), True, 0.0, 12)
        key_all(fs + 2)
    flick_pose(COCK[0], COCK[1], True, 0.0, 6)
    key_all(112)
    flick_pose(None, None, True, 0.6, 3, take=('pick', 0.10))
    key_all(122)
    flick_pose(None, None, True, TAKE_LEAN, 3, False, -6, take=('pick', 0.0))
    key_all(F_BACK - 1)
    flick_pose(None, None, False, TAKE_LEAN, 3, False, -6, take=('pick', 0.0))
    key_all(F_BACK)                           # back in the ashtray: let go of
    flick_pose(None, None, False, TAKE_LEAN, 3, False, -6, take=('open', 0.03))
    key_all(F_BACK + 4)
    lean_pose(0, 0)
    key_all(FL)
    floor_pass('flick', FL)
    flicker(FL, lambda f: 1.4 if F_DRAW[0] < f < F_SNAPS[2] + 4 else 1.0)
    finish('flick', act, FL)

    # -- swatMug: he eyes the coffee mug, raises his left hand behind it and bats it with the back of the hand toward
    #    the players (the game swaps in the rolling mug at the contact) --
    act = new_clip('swatMug')
    ML = 80
    M_HIT = 35
    m_back = MUG + Vector((0.055 + 0.0087, MUG_R + 0.014 - 0.015, 0.050))   # fingertips just past the mug, the hand
    #    on its near side: touching it at the contact frame (measured against the scene's own mug, set-props.glb)
    MDIR = Vector((1.0, 0.0, 0.0))                           # the hand lying across the mug's back, fingers out

    def mug_body(k, look_pt):
        reset()
        hide_cigar()
        straighten(0.6 * k)
        hinge_('root', 30 * k, EDGE_Q)
        r_ = pbx['root']                     # his waist slides along the desk's edge toward it
        r_.matrix = Matrix.Translation((0.09 * k, 0, 0)) @ r_.matrix
        bpy.context.view_layer.update()
        turn_('spine', 'X', 10 * k)
        turn_('chest', 'Y', 18 * k)          # leaning over toward it
        turn_('chest', 'Z', -16 * k)         # the left shoulder brought forward
        look_at(look_pt, 0.5)
        fist_to('N', (-0.30, -0.27), (-1.0, 0.5, 0.3), (-0.1, -0.9, -0.3), 0.004)   # the other hand braced

    lean_pose(0, 0)
    key_all(1)
    mug_body(0.5, MUG + Vector((0, 0, MUG_H)))
    hand_at('P', MUG + Vector((0.10, 0.12, 0.22)), (0.3, -0.2, -0.9), (1.0, 0.4, 0.5))
    jaw(4)
    key_all(14)
    mug_body(1.0, MUG + Vector((0, 0, MUG_H)))
    hand_at('P', MUG + Vector((0.10, 0.10, 0.20)), (0.5, 0.2, -0.8), (1.0, 0.4, 0.5))   # raised behind it
    jaw(8)
    key_all(26)
    mug_body(1.0, MUG + Vector((0, 0, MUG_H)))
    hand_at('P', m_back + Vector((0.0, 0.07, 0.03)), MDIR, (1.0, 0.4, 0.5))
    jaw(12)
    key_all(M_HIT - 3)
    mug_body(1.05, MUG + Vector((0, 0, MUG_H)))
    hand_at('P', m_back, MDIR, (1.0, 0.4, 0.5))
    jaw(16)
    key_all(M_HIT)                            # contact: the back of the hand on the mug's side
    mug_body(1.08, PLAYERS)
    hand_at('P', m_back + Vector((-0.02, -0.16, 0.01)), (0.9, -0.4, 0.0), (1.0, 0.4, 0.5))
    jaw(14)
    key_all(M_HIT + 3)
    mug_body(1.0, PLAYERS)
    hand_at('P', m_back + Vector((-0.06, -0.28, 0.05)), (0.6, -0.7, 0.2), (1.0, 0.4, 0.6))   # the follow-through
    jaw(8)
    key_all(M_HIT + 9)
    mug_body(0.6, PLAYERS)
    hand_at('P', MUG + Vector((-0.06, -0.10, 0.16)), (-0.3, -0.6, 0.2), (1.0, 0.4, 0.6))
    key_all(60)
    lean_pose(0, 0)
    key_all(ML)
    floor_pass('swatMug', ML)
    flicker(ML)
    finish('swatMug', act, ML)

    # -- swatPen: he leans far over the desk and flicks the fountain pen on the blotter with his fingertips, toward
    #    the players --
    act = new_clip('swatPen')
    PNL = 85
    P_HIT2 = 31
    p_back = PEN + Vector((0.0047, 0.011 - 0.0106, 0.010 - 0.0097))   # the fingertip on the pen's near side (measured
    #    against the scene's own pen, set-props.glb: touching it at the contact frame)
    PDIR = Vector((0.0, -0.96, -0.28))                       # the fingers nearly flat along the desk

    def pen_body(k, look_pt):
        reset()
        hide_cigar()
        straighten(k)
        hinge_('root', 54 * k, EDGE_Q)
        r_ = pbx['root']
        r_.matrix = Matrix.Translation((0.03 * k, 0, 0)) @ r_.matrix
        bpy.context.view_layer.update()
        turn_('spine', 'X', 20 * k)
        turn_('chest', 'X', 22 * k)
        turn_('chest', 'Z', -12 * k)
        look_at(look_pt, 0.5)
        fist_to('N', (-0.36, -0.52 * k - 0.24 * (1 - k)), (-1.0, 0.5, 0.4), (-0.1, -0.9, -0.3), 0.004)

    lean_pose(0, 0)
    key_all(1)
    pen_body(0.6, PEN)
    hand_at('P', p_back + Vector((0.03, 0.12, 0.10)), (0.0, -0.6, -0.8), (1.0, 0.3, 0.6))
    key_all(16)
    PU = Vector((math.cos(math.radians(24)), math.sin(math.radians(24)), 0.0))
    PEN_T = PEN + PU * -0.03 + Vector((0.0, 0.0055, 0.0035))   # the index's tip against the pen's near, upper side
    pen_body(1.0, PEN)
    tip_to('P', 'index', 'point', PEN_T + Vector((0.0, 0.03, 0.025)), PDIR, (1.0, 0.3, 0.6))   # poised behind it
    jaw(6)
    key_all(P_HIT2 - 4)
    pen_body(1.0, PEN)
    tip_to('P', 'index', 'point', PEN_T, PDIR, (1.0, 0.3, 0.6))
    jaw(10)
    key_all(P_HIT2)                           # contact
    pen_body(1.02, PLAYERS)
    hand_at('P', p_back + Vector((0.0, -0.06, 0.03)), (0.0, -0.7, 0.4), (1.0, 0.3, 0.6))   # the flick, the wrist up
    jaw(12)
    key_all(P_HIT2 + 3)
    pen_body(1.0, PLAYERS)
    hand_at('P', p_back + Vector((0.0, -0.08, 0.07)), (0.0, -0.5, 0.6), (1.0, 0.3, 0.6))
    key_all(P_HIT2 + 12)
    pen_body(0.5, PLAYERS)
    hand_at('P', PEN + Vector((0.05, 0.25, 0.25)), (0.0, -0.6, -0.4), (1.0, 0.3, 0.6))
    key_all(62)
    lean_pose(0, 0)
    key_all(PNL)
    floor_pass('swatPen', PNL)
    flicker(PNL)
    finish('swatPen', act, PNL)

    # -- smokeIdle: the waiting room's loop. He sits back at ease with his lit cigar in his right hand the whole
    #    time, the left resting on the desk, drumming; draws on the cigar and blows (a big exhale and a small one; the
    #    game pours the smoke from his mouth, sockets, nose and collar), laughs to himself (one long laugh, one short
    #    chuckle), glances down at the players with contempt, taps his ash toward the ashtray. First frame = last. --
    act = new_clip('smokeIdle')
    SL_ = 420
    SM = {'draw1': (30, 60), 'blow1': (70, 130), 'laugh': (140, 214), 'glance': (220, 248), 'tap': (254, 270),
          'draw2': (290, 312), 'blow2': (320, 350), 'chuckle': (356, 380)}
    REST_W = Vector((-0.20, -0.21, 1.30))                    # the cigar hand at ease, by his chest
    REST_D = Vector((0.25, -0.55, 0.80))

    def smoke_pose(hand='rest', chest=0.0, head_back=0.0, jaw_deg=3.0, wag=0.0, shake=0.0, drum=0.0, at=None,
                   neck_back=0.0):
        reset()
        show_cigar()
        straighten(0.6)
        turn_('spine', 'X', -3)
        turn_('chest', 'X', -6 + chest + shake)             # sitting back, at ease
        turn_('neck', 'X', 2 - neck_back)
        turn_('head', 'X', 6 - head_back)
        if hand == 'ash':                    # leaning to the ashtray (it is at his arm's full reach)
            turn_('spine', 'X', 8 * TAKE_LEAN)
            turn_('chest', 'Z', -7 * TAKE_LEAN)
            turn_('chest', 'X', 12 - chest)
        # the left hand at rest on the desk, drumming: its fingers lifted and let fall, the hand itself still
        dr_ = 1.0 if drum > 0 else 0.0
        fingers('P', 'relaxed', {'index': (-16 * dr_, 0, 0), 'middle': (-7 * dr_, 0, 0), 'ring': (4 * dr_, 0, 0)})
        fist_to('P', (0.30, -0.25), (0.9, 0.55, -0.35), (0.08, -0.9, -0.45), 0.006)
        if hand == 'mouth':                  # the cigar's mouth end between his teeth
            draw_pose('N')
        elif hand == 'ash':                  # the cigar's ash tip brought over the ashtray's bowl, palm up: a tap
            hd_, pd_ = Vector((0.2, -0.6, -0.65)), Vector((0.2, 0.6, 0.8))
            w_ = at + Vector((0.02, 0.07, 0.04))
            for _ in range(5):
                smoke_hand('N', w_, hd_, pd_)
                cb_ = pbx['cigar']
                tip_ = cb_.matrix.translation - (cb_.matrix.to_3x3() @ Vector((0, 1, 0))).normalized() * 0.079
                w_ = w_ + (at - tip_)
            smoke_hand('N', w_, hd_, pd_)
            if os.environ.get('GRIP_DEBUG'):
                cb_ = pbx['cigar']
                tip_ = cb_.matrix.translation - (cb_.matrix.to_3x3() @ Vector((0, 1, 0))).normalized() * 0.079
                print('ASHTAP tip miss', round((tip_ - at).length, 4), 'tip', [round(x, 3) for x in stage.boss_to_set(tip_)])
        else:
            d_ = (REST_D + Vector((wag, 0, 0))).normalized()
            smoke_hand('N', REST_W + (at if at is not None else Vector()), d_)
        jaw(jaw_deg)

    def k(f):
        key_all(f)

    smoke_pose()
    k(1)
    smoke_pose(at=Vector((0.0, 0.0, 0.02)))
    k(14)
    smoke_pose('mouth', chest=-1, jaw_deg=2)                 # to his teeth
    k(SM['draw1'][0])
    for f, c_ in ((40, -3), (50, -5)):                       # a long slow draw: the chest rising
        smoke_pose('mouth', chest=c_, jaw_deg=1)
        k(f)
    smoke_pose('mouth', chest=-6, jaw_deg=2)
    k(SM['draw1'][1])
    smoke_pose(chest=-6, head_back=8, jaw_deg=4, at=Vector((-0.04, 0.0, -0.03)))
    k(66)
    for f, hb, nb, jd, c_ in ((SM['blow1'][0], 32, 16, 22, -9), (90, 40, 20, 26, -7), (110, 36, 18, 24, -4),
                              (SM['blow1'][1], 20, 9, 12, 0)):
        smoke_pose(chest=c_, head_back=hb, neck_back=nb, jaw_deg=jd, at=Vector((-0.04, 0.0, -0.03)))   # the big exhale,
        k(f)                                                                                         # up over them
    for i, f in enumerate(range(SM['laugh'][0], SM['laugh'][1] + 1, 4)):   # the long laugh to himself
        sgn = 1 if i % 2 else -1
        smoke_pose(chest=1.5 * sgn, head_back=12 + 6 * math.sin(i * 0.5), jaw_deg=20 if i % 2 == 0 else 6,
                   wag=0.25 * sgn, shake=1.2 * sgn, drum=0.006 * (i % 2))
        k(f)
    for f, dz in ((SM['glance'][0], 0.0), (234, 0.003), (SM['glance'][1], 0.0)):   # a look down at them
        smoke_pose(head_back=-8, jaw_deg=3, drum=dz)
        k(f)
    a_ = Vector(stage.set_to_boss((-8.95, 5.75, 1.10)))          # the ash's tip over the ashtray's bowl (clear of
    #    the cigar lying in its rest, in case the scene shows it)
    a_dn = Vector(stage.set_to_boss((-8.95, 5.75, 0.84)))         # tapped down to just over its rim
    smoke_pose('ash', jaw_deg=3, at=a_)
    k(SM['tap'][0])
    smoke_pose('ash', jaw_deg=3, at=a_dn)   # tap
    k(258)
    smoke_pose('ash', jaw_deg=3, at=a_)
    k(262)
    smoke_pose('ash', jaw_deg=3, at=a_dn)   # tap
    k(265)
    smoke_pose('ash', jaw_deg=3, at=a_)
    k(SM['tap'][1])
    smoke_pose(jaw_deg=3)
    k(280)
    smoke_pose('mouth', chest=-1, jaw_deg=2)
    k(SM['draw2'][0])
    smoke_pose('mouth', chest=-4, jaw_deg=1)
    k(SM['draw2'][1])
    for f, hb, nb, jd in ((SM['blow2'][0], 28, 13, 14), (335, 33, 16, 15), (SM['blow2'][1], 18, 8, 6)):   # the small one
        smoke_pose(chest=-4, head_back=hb, neck_back=nb, jaw_deg=jd, at=Vector((-0.03, 0.0, -0.02)))
        k(f)
    for i, f in enumerate(range(SM['chuckle'][0], SM['chuckle'][1] + 1, 4)):   # a short chuckle
        sgn = 1 if i % 2 else -1
        smoke_pose(chest=0.8 * sgn, head_back=8, jaw_deg=12 if i % 2 == 0 else 4, wag=0.15 * sgn, shake=0.8 * sgn)
        k(f)
    smoke_pose(at=Vector((0.0, 0.0, 0.02)))
    k(400)
    smoke_pose()
    k(SL_)                                                    # = frame 1: the loop closes
    floor_pass('smokeIdle', SL_)
    flicker(SL_, lambda f: 1.3 if SM['draw1'][0] < f < SM['draw1'][1] or SM['draw2'][0] < f < SM['draw2'][1] else 1.0)
    finish('smokeIdle', act, SL_)

    reset()
    hide_cigar()
    info = {'fps': 30,
            'lean': {'frames': 120, 'hands_planted': 22, 'skull_out': 34, 'laugh': [38, 92], 'upright': 120,
                     'skull_at_peak': [round(v, 4) for v in skull_lean]},
            'breath': {'frames': 175, 'breath': [B0, B1], 'winded': list(WIND), 'mouth': [round(v, 4) for v in mouth_breath],
                       'aim': [round(v, 4) for v in head_dir]},
            'cigar': {'frames': 190, 'takes_cigar': 39, 'draw': [72, 104], 'blow': [S0, S1], 'puts_back': 183,
                      'mouth': [round(v, 4) for v in mouth_blow]},
            'tantrum': {'frames': TL, 'pounds': list(T_POUNDS), 'roar': list(T_ROAR), 'collapse': T_FALL, 'lands': T_LAND,
                        'hold': list(T_HOLD), 'upright': TL},
            'scytheL': {'frames': SL, 'down': S_DOWN, 'sweep': [S_GO, S_END], 'lifts': S_UP, 'arm': 'N', 'from_x': '-'},
            'scytheR': {'frames': SL, 'down': S_DOWN, 'sweep': [S_GO, S_END], 'lifts': S_UP, 'arm': 'P', 'from_x': '+'},
            'deathSlump': {'frames': DL, 'gasp': D_GASP, 'jaw_drop': D_JAW, 'slide': list(D_SLIDE), 'still': D_STILL},
            'flick': {'frames': FL, 'take': F_TAKE, 'draw': list(F_DRAW), 'snaps': list(F_SNAPS), 'back': F_BACK},
            'swatMug': {'frames': ML, 'contact': M_HIT}, 'swatPen': {'frames': PNL, 'contact': P_HIT2},
            'smokeIdle': {'frames': SL_, **{k_: list(v_) for k_, v_ in SM.items()}},
            'poundP': {'frames': PL, 'impact': P_HIT, 'hold': list(P_HOLD)},
            'poundN': {'frames': PL, 'impact': P_HIT, 'hold': list(P_HOLD)}}
    import json
    with open(os.path.join(ROOT, 'art-src', 'villain-clips.json'), 'w') as fh:
        json.dump(info, fh, indent=1)
    print('VILLAIN', json.dumps(info))
    return out


def mouth_points():
    """the skull's own landmarks in the rest pose (his metres): the edge of the upper front teeth, of the lower ones, the
    chin, and the jaw's hinge, read from the head's mesh"""
    gj = skull.vertex_groups['jaw'].index
    up_, lo_ = [], []
    for v in skull.data.vertices:
        if abs(v.co.x) > 0.012:
            continue
        (lo_ if any(g.group == gj and g.weight > 0.5 for g in v.groups) else up_).append(v.co.copy())
    hinge = ad.bones['jaw'].head_local.copy()
    bite = min(p.z for p in up_ if p.y < hinge.y - 0.06 and p.z < hinge.z - 0.02)  # the upper teeth's lowest edge
    U = min((p for p in up_ if p.z < bite + 0.012), key=lambda p: p.y)                 # front of the upper teeth
    L = min((p for p in lo_ if p.z > bite - 0.012), key=lambda p: p.y)                 # front of the lower teeth
    chin = min(lo_, key=lambda p: p.z - 0.3 * p.y)
    return U, L, chin, hinge


def piv(p):
    """his metres -> the fight pivot's metres (src/bossFight.ts): x across (+ his left), y up from the desk's top, z
    toward him"""
    return (round(SIZE * p.x, 2), round(SIZE * (p.z - 0.97), 2), round(SIZE * p.y, 2))


def track_clips(lengths):
    """Frame by frame, for the hand-keyed attack clips: the skull, the mouth (its middle and its axis), each elbow,
    wrist and fist, the lowest suit point over the desk's top and the forearms' underside, in the pivot's metres.
    TRACK=lean,breath picks the clips (default: every hand-keyed one)."""
    names = [s for s in os.environ.get('TRACK', 'lean,breath,tantrum,poundP,poundN,scytheL,scytheR,deathSlump,flick,swatMug,swatPen,smokeIdle').split(',') if s in lengths]
    if not names:
        return
    import json as _j
    U0, L0, C0, H0 = mouth_points()
    print('MOUTH rest: upper teeth', [round(v, 4) for v in U0], 'lower', [round(v, 4) for v in L0],
          'chin', [round(v, 4) for v in C0], 'hinge', [round(v, 4) for v in H0])
    pbx = rig.pose.bones
    at = lambda bn, p: pbx[bn].matrix @ pbx[bn].bone.matrix_local.inverted() @ p
    gnames = {g.index: g.name for g in suit.vertex_groups}
    bnames = {g.index: g.name for g in bones.vertex_groups}
    fore_v = {sd: [v.index for v in suit.data.vertices
                   if sum(g.weight for g in v.groups if gnames.get(g.group, '') in ('forearm' + sd, 'forearmTwist' + sd)) > 0.6]
              for sd in 'PN'}
    hand_v = {sd: [v.index for v in bones.data.vertices if any(bnames.get(g.group) in HAND_GROUPS[sd] for g in v.groups)]
              for sd in 'PN'}
    gh = skull.vertex_groups['head'].index
    head_pts = np.array([v.co[:] + (1.0,) for v in skull.data.vertices if any(g.group == gh and g.weight > 0.5 for g in v.groups)])

    def top_of(pts, M, band=0.015):
        """the highest point of a rigid piece and the footprint of its top (points within band of it), pivot metres"""
        w = pts @ np.array(M).T
        i = int(w[:, 2].argmax())
        top = w[w[:, 2] > w[i, 2] - band]
        return {'top': piv(Vector(w[i, :3])), 'x': [round(SIZE * top[:, 0].min(), 2), round(SIZE * top[:, 0].max(), 2)],
                'z': [round(SIZE * top[:, 1].min(), 2), round(SIZE * top[:, 1].max(), 2)]}
    dg_ = bpy.context.evaluated_depsgraph_get()
    report = {}
    for nm in names:
        length = lengths[nm]
        rig.animation_data.action = bpy.data.actions[nm]
        rows = []
        worst = (9.0, 0, 0)
        for f in range(1, length + 1, int(os.environ.get('TRACK_STEP', 2))):
            scene.frame_set(f)
            dg_.update()
            Uw, Lw, Hw = at('head', U0), at('jaw', L0), at('jaw', H0)
            mouth_c = (Uw + Lw) / 2
            axis = ((Uw - Hw).normalized() + (Lw - Hw).normalized()).normalized()
            jq = pbx['jaw'].rotation_quaternion
            row = {'f': f, 'skull': piv(at('head', Vector((0, -0.01, 1.73)))), 'mouth': piv(mouth_c),
                   'axis': [round(axis.x, 3), round(axis.z, 3), round(axis.y, 3)],
                   'jaw_deg': round(math.degrees(2 * math.acos(min(1, abs(jq.w)))), 1)}
            ev_s = suit.evaluated_get(dg_).to_mesh()
            low_body, n_in = 9.0, 0
            sleeve = set(fore_v['P']) | set(fore_v['N'])
            co_ = np.empty(len(ev_s.vertices) * 3)
            ev_s.vertices.foreach_get('co', co_)
            co_ = co_.reshape(-1, 3)
            over = (np.abs(co_[:, 0]) < 1.25) & (co_[:, 1] < -0.16) & (co_[:, 1] > -1.15)
            body = over.copy()
            body[list(sleeve)] = False
            if body.any():
                low_body = float(co_[body, 2].min())
            # the cloth crossing the desk's top where a player sees it: an edge with one end above the top and one
            # below, crossing it in front of the desk's back edge (inside the desk, below the top, nothing shows)
            ed = np.empty(len(ev_s.edges) * 2, dtype=np.int64)
            ev_s.edges.foreach_get('vertices', ed)
            ed = ed.reshape(-1, 2)
            za, zb = co_[ed[:, 0], 2] - 0.97, co_[ed[:, 1], 2] - 0.97
            cr = (za * zb) < 0
            t_ = np.where(cr, za / np.where(cr, za - zb, 1), 0)
            yx = co_[ed[:, 0], 1] + t_ * (co_[ed[:, 1], 1] - co_[ed[:, 0], 1])
            cr &= (yx < -0.155) & (np.abs(co_[ed[:, 0], 0]) < 1.25)
            sl_mask = np.zeros(len(co_), bool)
            sl_mask[list(sleeve)] = True
            n_in = int((cr & ~sl_mask[ed[:, 0]]).sum())
            if n_in:
                cp = co_[ed[cr & ~sl_mask[ed[:, 0]], 0]]
                row['cross_at'] = [piv(Vector(cp.min(0))), piv(Vector(cp.max(0)))]
            row['suit_low'] = round(SIZE * (low_body - 0.97), 2)
            row['suit_in_desk'] = n_in
            if n_in > worst[2]:
                worst = (low_body, f, n_in)
            for sd in 'PN':
                fz = co_[fore_v[sd], 2]
                row['sleeve' + sd] = [round(SIZE * (float(fz.min()) - 0.97), 2), round(SIZE * (float(fz.max()) - 0.97), 2)]
                row['sleeve_in_desk' + sd] = int((cr & np.isin(ed[:, 0], fore_v[sd])).sum())
            suit.evaluated_get(dg_).to_mesh_clear()
            ev_b = bones.evaluated_get(dg_).to_mesh()
            for sd in 'PN':
                hz = [ev_b.vertices[i].co.z for i in hand_v[sd]]
                row['fist' + sd] = piv(pbx['hand' + sd].tail)
                row['wrist' + sd] = piv(pbx['hand' + sd].head)
                row['elbow' + sd] = piv(pbx['forearm' + sd].head)
                row['handlow' + sd] = round(SIZE * (min(hz) - 0.97), 2)
            bones.evaluated_get(dg_).to_mesh_clear()
            hb_ = pbx['head']
            row['skulltop'] = top_of(head_pts, hb_.matrix @ hb_.bone.matrix_local.inverted())
            for sd in 'PN':
                fz_ = co_[fore_v[sd]]
                i_ = int(fz_[:, 2].argmax())
                tp_ = fz_[fz_[:, 2] > fz_[i_, 2] - 0.01]
                row['sleevetop' + sd] = {'top': piv(Vector(fz_[i_])), 'x': [round(SIZE * tp_[:, 0].min(), 2), round(SIZE * tp_[:, 0].max(), 2)],
                                         'z': [round(SIZE * tp_[:, 1].min(), 2), round(SIZE * tp_[:, 1].max(), 2)]}
            cb_ = pbx['cigar']
            _cax = (cb_.bone.tail_local - cb_.bone.head_local).normalized()
            row['cigar_ember'] = piv(cb_.matrix @ cb_.bone.matrix_local.inverted() @ (cb_.bone.head_local + _cax * -0.055))
            row['cigar_end'] = piv(cb_.matrix @ cb_.bone.matrix_local.inverted() @ (cb_.bone.head_local + _cax * 0.065))
            row['cigar_shown'] = round(cb_.scale[0], 2)
            for sd in 'PN':
                row['tip' + sd] = piv(pbx['hand' + sd].tail)
            rows.append(row)
            print('TRACK', nm, _j.dumps(row))
        report[nm] = rows
        print('DESK', nm, 'the jacket through the desk top:', 'none' if worst[1] == 0 else
              f'at most {worst[2]} edges, at frame {worst[1]}')
    with open(os.path.join(ROOT, 'art-src', 'boss-track.json'), 'w') as fh:
        _j.dump(report, fh)


CLIP = os.environ.get('CLIP')  # one FBX or several separated by ';'
CLIPS = []
if CLIP:
    scene.render.fps = 30
    for path in CLIP.split(';'):
        nm = os.path.splitext(os.path.basename(path))[0].lower().replace(' ', '-').replace('(', '').replace(')', '')
        if '=' in path:  # name=path gives the clip the name the game calls it by
            nm, path = path.split('=', 1)
        CLIPS.append((nm, retarget(path, nm)))
    # In his idle the hands drift down through the desk's top: there the forearm is turned up at the elbow, frame by
    # frame, just enough for the hand to clear it (the desk's top is his waist, 0.97; the hand stays 3 cm above).
    def lift_hands(nm, length, floor=1.0):
        rig.animation_data.action = bpy.data.actions[nm]
        fixed = 0
        for f in range(1, length + 1):
            scene.frame_set(f)
            for side in 'PN':
                fb = rig.pose.bones['forearm' + side]
                hb = rig.pose.bones['hand' + side]
                low = lambda: min(hb.head.z, hb.tail.z)
                if low() >= floor:
                    continue
                M0 = fb.matrix.copy()
                best = None
                for sign in (-1, 1):
                    for deg in range(3, 90, 3):
                        R = Matrix.Rotation(math.radians(sign * deg), 4, 'X')
                        T = Matrix.Translation(M0.translation)
                        fb.matrix = T @ R @ T.inverted() @ M0
                        bpy.context.view_layer.update()
                        if low() >= floor:
                            if best is None or deg < best[0]:
                                best = (deg, sign)
                            break
                    fb.matrix = M0
                    bpy.context.view_layer.update()
                if best:
                    R = Matrix.Rotation(math.radians(best[1] * best[0]), 4, 'X')
                    T = Matrix.Translation(M0.translation)
                    fb.matrix = T @ R @ T.inverted() @ M0
                    bpy.context.view_layer.update()
                    fb.keyframe_insert('rotation_quaternion', frame=f)
                    fixed += 1
        print('LIFTED', nm, fixed, 'hand-frames')

    if not os.environ.get('NO_VILLAIN'):
        CLIPS.extend(villain_clips())
    skull_damage()
    rest_match()
    flame_wobble()
    def sleeve_rings():
        """for each sleeve, the cloth's vertices in a band round the middle of the upper arm and of the forearm (only
        vertices that follow that arm almost entirely)"""
        rings = {}
        names = {g.index: g.name for g in suit.vertex_groups}
        for sd in 'PN':
            J, E, Wr, _ = arms[sd]
            for part, A, B, grp in (('upper', J, E, ('upperarm', 'upperarmTwist')), ('fore', E, Wr, ('forearm', 'forearmTwist'))):
                ax = (B - A).normalized()
                mid = (A + B) / 2
                idx = []
                for v in suit.data.vertices:
                    if abs((v.co - mid).dot(ax)) > 0.02:
                        continue
                    wsum = sum(g.weight for g in v.groups if names.get(g.group) in (grp[0] + sd, grp[1] + sd))
                    if wsum > 0.9:
                        idx.append(v.index)
                rings[(sd, part)] = idx
        return rings
    RINGS = sleeve_rings()

    def ring_size(me_, idx):
        """the ring's thinnest width: the smaller spread of its points across their own main plane"""
        pts = np.array([me_.vertices[i].co[:] for i in idx])
        c = pts - pts.mean(0)
        ev = np.sort(np.linalg.eigvalsh(c.T @ c / len(pts)))
        return math.sqrt(max(ev[1], 1e-12))      # the middle one: the ring's narrow side (the smallest is along the arm)
    dg = bpy.context.evaluated_depsgraph_get()
    rig.animation_data.action = None
    for b in rig.pose.bones:
        b.rotation_quaternion = Quaternion()
    bpy.context.view_layer.update()
    ev = suit.evaluated_get(dg)
    m0 = ev.to_mesh()
    rest_size = {k: ring_size(m0, v) for k, v in RINGS.items() if v}
    ev.to_mesh_clear()
    sleeve_report = {}
    for nm, length in CLIPS:
        rig.animation_data.action = bpy.data.actions[nm]
        worst = {}
        for f in range(1, length + 1, max(1, length // 12)):
            scene.frame_set(f)
            dg.update()
            ev = suit.evaluated_get(dg)
            m1 = ev.to_mesh()
            for k, idx in RINGS.items():
                if not idx:
                    continue
                r_ = ring_size(m1, idx) / rest_size[k]
                if r_ < worst.get(k, (9, 0))[0]:
                    worst[k] = (r_, f)
            ev.to_mesh_clear()
        sleeve_report[nm] = {f'{a}-{b}': (round(v[0], 2), v[1]) for (a, b), v in worst.items()}
        print('SLEEVE', nm, sleeve_report[nm])
    # the arm's length: shoulder to wrist along the bones, and the sleeve's own length (shoulder ring to cuff ring)
    length_report = {}
    def sleeve_len(me_, sd):
        J, E, Wr, d = arms[sd]
        top = [v.index for v in suit.data.vertices if (v.co - J).length < 0.06 and sd_of(v) == sd]
        end = [v.index for v in suit.data.vertices if (v.co - Wr).length < 0.05 and sd_of(v) == sd]
        if not top or not end:
            return None
        ct = sum((me_.vertices[i].co for i in top), Vector()) / len(top)
        ce = sum((me_.vertices[i].co for i in end), Vector()) / len(end)
        return (ce - ct).length
    gnames = {g.index: g.name for g in suit.vertex_groups}

    def sd_of(v):
        for g in v.groups:
            nm_ = gnames.get(g.group, '')
            if nm_.endswith(('P', 'N')) and nm_.startswith(('upperarm', 'forearm')) and g.weight > 0.5:
                return nm_[-1]
        return None
    rig.animation_data.action = None
    for b in rig.pose.bones:
        b.rotation_quaternion = Quaternion()
    bpy.context.view_layer.update()
    ev = suit.evaluated_get(dg)
    m0 = ev.to_mesh()
    rest_len = {sd: sleeve_len(m0, sd) for sd in 'PN'}
    ev.to_mesh_clear()
    rest_bone = {sd: (rig.pose.bones['hand' + sd].head - rig.pose.bones['upperarm' + sd].head).length for sd in 'PN'}
    for nm, length in CLIPS:
        rig.animation_data.action = bpy.data.actions[nm]
        worst_s = worst_b = 0.0
        for f in range(1, length + 1, max(1, length // 12)):
            scene.frame_set(f)
            dg.update()
            ev = suit.evaluated_get(dg)
            m1 = ev.to_mesh()
            for sd in 'PN':
                L_ = sleeve_len(m1, sd)
                if L_ and rest_len[sd]:
                    worst_s = max(worst_s, L_ / rest_len[sd])
                lb = (rig.pose.bones['hand' + sd].head - rig.pose.bones['upperarm' + sd].head).length / rest_bone[sd]
                worst_b = max(worst_b, lb)
            ev.to_mesh_clear()
        length_report[nm] = {'sleeve': round(worst_s, 3), 'bones': round(worst_b, 3)}
        print('LENGTH', nm, length_report[nm])
    sleeve_report['_length_max_ratio'] = length_report
    import json as _json
    with open(os.path.join(ROOT, 'art-src', 'sleeve-volume.json'), 'w') as fh:
        _json.dump(sleeve_report, fh, indent=1)
    # what each clip does with his hands: their lowest point against the desk's top (his waist, 0.97)
    for nm, length in CLIPS:
        rig.animation_data.action = bpy.data.actions[nm]
        low = {}
        for f in range(1, length + 1, 2):
            scene.frame_set(f)
            for side in 'PN':
                hb = rig.pose.bones['hand' + side]
                z = min((rig.matrix_world @ hb.head).z, (rig.matrix_world @ hb.tail).z)
                if z < low.get(side, (9, 0))[0]:
                    low[side] = (z, f)
        print('HANDS', nm, length, {k: (round(v[0], 3), v[1]) for k, v in low.items()})
    track_clips(dict(CLIPS))
    rig.animation_data.action = bpy.data.actions[CLIPS[0][0]]
    scene.frame_set(1)

# ───────────────────────── the pose ─────────────────────────
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='POSE')
pb = rig.pose.bones
for b_ in pb:
    b_.rotation_mode = 'QUATERNION'


def turn(name, axis, deg):
    """Rotate a bone about a WORLD axis, keeping its place."""
    bpy.context.view_layer.update()
    b_ = pb[name]
    M = rig.matrix_world @ b_.matrix
    R = Matrix.Rotation(math.radians(deg), 4, axis)
    T = Matrix.Translation(M.translation)
    b_.matrix = rig.matrix_world.inverted() @ (T @ R @ T.inverted() @ M)


def aim(name, direction):
    bpy.context.view_layer.update()
    b_ = pb[name]
    M = rig.matrix_world @ b_.matrix
    cur = (M.to_3x3() @ Vector((0, 1, 0))).normalized()
    q = cur.rotation_difference(Vector(direction).normalized()).to_matrix().to_4x4()
    T = Matrix.Translation(M.translation)
    b_.matrix = rig.matrix_world.inverted() @ (T @ q @ T.inverted() @ M)


if not os.environ.get('REST') and not CLIP:
    turn('spine', 'X', 14)       # he leans over the desk (his front is -Y)
    turn('chest', 'X', 10)
    turn('chest', 'Z', -8)
    turn('neck', 'X', 12)
    turn('head', 'X', 16)
    turn('head', 'Z', 10)
    rig.pose.bones['jaw'].rotation_quaternion = Quaternion((1, 0, 0), math.radians(JAW_SIGN * 16))  # the mouth open
    aim('upperarmN', (-0.35, -0.75, -0.55))   # one hand comes down on the desk
    aim('forearmN', (0.10, -0.88, -0.46))
    aim('handN', (0.05, -0.97, -0.25))
    aim('upperarmP', (0.55, -0.35, 0.75))     # the other is up, about to fall
    aim('forearmP', (-0.10, -0.55, 0.83))
    aim('handP', (-0.15, -0.75, 0.65))
bpy.ops.object.mode_set(mode='OBJECT')

if os.environ.get('EXPORT') and not os.environ.get('NOGLB'):   # (NOGLB=1: bake, then render strips, write nothing)
    rig.animation_data.action = None
    for tr in rig.animation_data.nla_tracks:
        tr.mute = False
    for b_ in rig.pose.bones:
        b_.rotation_quaternion = (1, 0, 0, 0)
        b_.scale = (1, 1, 1)
        b_.location = (0, 0, 0)
    bpy.ops.object.select_all(action='DESELECT')
    for o in (rig, suit, bones, eyeballs, cigar_held, skull, collar_back, cuffs, pharynx,
              *([weave_shell] if weave_shell else [])):
        o.select_set(True)
    bpy.context.view_layer.objects.active = rig
    out_glb = os.path.join(ROOT, 'assets', 'models', 'boss.glb')
    bpy.ops.export_scene.gltf(filepath=out_glb, export_format='GLB', use_selection=True, export_yup=True,
                              export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True,
                              export_optimize_animation_size=True, export_skins=True, export_image_format='AUTO',
                              export_jpeg_quality=92)
    stage.jpeg(out_glb)
    print('EXPORTED', out_glb, os.path.getsize(out_glb))
    # the fire of his eyes, one file a level (the scene shows one at a time and plays the same clip on it as on him)
    keep = {'root', 'spine', 'chest', 'neck', 'head', 'eyeP', 'eyeN', 'fireP', 'fireN'} | {f'flm{sd}{k}' for sd in 'PN' for k in range(4)}
    for act_ in bpy.data.actions:
        for fc in list(act_.fcurves):
            if fc.data_path.startswith('pose.bones["') and fc.data_path.split('"')[1] not in keep:
                act_.fcurves.remove(fc)
    for lv_, o_ in enumerate(eyefire):
        bpy.ops.object.select_all(action='DESELECT')
        rig.select_set(True)
        o_.select_set(True)
        bpy.context.view_layer.objects.active = rig
        out_f = os.path.join(ROOT, 'assets', 'models', f'boss-fire-{lv_}.glb')
        bpy.ops.export_scene.gltf(filepath=out_f, export_format='GLB', use_selection=True, export_yup=True,
                                  export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True,
                                  export_optimize_animation_size=True, export_skins=True, export_image_format='AUTO')
        print('EXPORTED', out_f, os.path.getsize(out_f))
    raise SystemExit

DESK_Z = 0.97  # where the desk's top cuts him, in his own metres
BOSS_Y = 13.0
rig.scale = (SIZE, SIZE, SIZE)
rig.location = (0, BOSS_Y, -DESK_Z * SIZE)
bpy.context.view_layer.update()


def follow(o, bone_name):
    """Hang an object from a bone, where it now is."""
    bpy.context.view_layer.update()
    W = o.matrix_world.copy()
    o.parent = rig
    o.parent_type = 'BONE'
    o.parent_bone = bone_name
    bpy.context.view_layer.update()
    o.matrix_world = W


def on_bone(name, rest_point):
    """Where a point given in the rest pose ends up, in the world."""
    b_ = pb[name]
    return rig.matrix_world @ b_.matrix @ b_.bone.matrix_local.inverted() @ Vector(rest_point)


# ───────────────────────── light from his eyes (for the picture only) ─────────────────────────
for side in 'PN':
    c = on_bone('head', EYES[side])
    L = bpy.data.lights.new('eyeLight', 'POINT')
    L.color = (1.0, 0.38, 0.06)
    L.energy = 700
    L.shadow_soft_size = 0.3
    lo = bpy.data.objects.new('eyeLight', L)
    col.objects.link(lo)
    lo.location = c + Vector((0, -2.6, -0.5))
    follow(lo, 'head')


# ───────────────────────── the desk and the office ─────────────────────────
def slab(name, size, loc, material, uvscale=8.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    col.objects.link(o)
    o.location = loc
    me.materials.append(material)
    uv = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        ax = max(range(3), key=lambda i: abs(p.normal[i]))
        for li in p.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co
            a, b2 = [(c.y, c.z), (c.x, c.z), (c.x, c.y)][ax]
            uv.data[li].uv = (a / uvscale, b2 / uvscale)
    return o


wood = textured('DeskWood', os.path.join(TEX, 'dark_paneled_wood.webp'), rough=0.22, tint=0.55)
slab('desk', (50, 20, 1.2), (0, 0, -0.6), wood, uvscale=10)
slab('deskfront', (50, 0.8, 16), (0, -9.6, -9.2), wood, uvscale=10)
slab('blotter', (15, 9, 0.08), (0, -2.5, 0.04), flat('Blotter', (0.02, 0.035, 0.03), rough=0.6), uvscale=4)


def prop(rel, x, y, rz=0, scale=SIZE, z=0.0):
    path = os.path.join(LIB, rel + '.glb')
    if not os.path.exists(path):
        print('MISSING', path)
        return None
    o = join(import_flat(path), rel.split('/')[-1])
    xs = [v.co.x for v in o.data.vertices]
    ys = [v.co.y for v in o.data.vertices]
    zs = [v.co.z for v in o.data.vertices]
    o.data.transform(Matrix.Translation((-(min(xs) + max(xs)) / 2, -(min(ys) + max(ys)) / 2, -min(zs))))
    o.scale = (scale, scale, scale)
    o.location = (x, y, z)
    o.rotation_euler = (0, 0, math.radians(rz))
    print('PROP', rel, [round((max(a) - min(a)) * scale, 2) for a in (xs, ys, zs)])
    return o


prop('retro-office/computer-cream', 19.0, 5.5, rz=-35)
prop('retro-office/desk-phone', -15.0, 2.5, rz=20)
prop('retro-office/desk-fan', -21.0, 6.0, rz=40)
prop('retro-office/lamp-black', -12.5, -3.5, rz=215)
prop('retro-office/mug-1', -8.0, -5.5, rz=40)
prop('retro-office/binder-red', -16.5, -2.0, rz=80)
prop('retro-office/binder-black', 9.0, 5.5, rz=10)
prop('retro-office/pen-holder', 8.5, -5.8, rz=0)

# paper: on the desk, and thrown in the air
yy, xx = np.mgrid[0:180, 0:128]
px = np.ones((180, 128, 4))
px[..., :3] = 0.86 + (rng.random((180, 128, 1)) - 0.5) * 0.04
line = ((yy % 7) == 3) & (xx > 14) & (xx < 114 - (yy * 13) % 40) & (yy > 16) & (yy < 150)
px[line, :3] = 0.18
px[152:166, 14:70, :3] = (0.55, 0.05, 0.05)
paper = bpy.data.materials.new('Paper')
paper.use_nodes = True
pt = paper.node_tree.nodes.new('ShaderNodeTexImage')
pt.image = image('paper', px)
paper.node_tree.links.new(pt.outputs['Color'], principled(paper).inputs['Base Color'])
paper.use_backface_culling = False


def sheet(loc, rot):
    bm = bmesh.new()
    q = [bm.verts.new(x) for x in ((-1.26, -1.78, 0), (1.26, -1.78, 0), (1.26, 1.78, 0), (-1.26, 1.78, 0))]
    f = bm.faces.new(q)
    uv = bm.loops.layers.uv.new('UVMap')
    for l, t in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        l[uv].uv = t
    me = bpy.data.meshes.new('sheet')
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new('sheet', me)
    col.objects.link(o)
    me.materials.append(paper)
    o.location = loc
    o.rotation_euler = [math.radians(a) for a in rot]


for i in range(7):
    sheet((random.uniform(-5, 6), random.uniform(-6, 1), 0.1 + i * 0.012), (0, 0, random.uniform(-40, 40)))
for i in range(14):
    sd = random.choice((-1, 1))
    sheet((sd * random.uniform(12, 24), random.uniform(2, 12), random.uniform(4, 22)),
          (random.uniform(-80, 80), random.uniform(-80, 80), random.uniform(0, 180)))

# the night outside
S = 512
yy, xx = np.mgrid[0:S, 0:S]
sky = np.zeros((S, S, 4))
sky[..., 3] = 1
sky[..., :3] = np.array([0.010, 0.016, 0.045]) + (1 - yy[..., None] / S) * np.array([0.05, 0.03, 0.05])
x = 0
while x < S:
    w = int(rng.integers(22, 60))
    h = int(rng.integers(120, 430))
    w2 = max(1, min(w - 3, S - x))
    sky[0:h, x:x + w2, :3] = np.array([0.006, 0.008, 0.016])
    sub_y, sub_x = np.mgrid[0:h, 0:w2]
    lit = (rng.random(sub_y.shape) < 0.5) & ((sub_y % 9) > 5) & ((sub_x % 7) > 3)
    lit &= (rng.random(h) < 0.35)[:, None]
    warm = np.array([1.0, 0.72, 0.30]) if rng.random() < 0.7 else np.array([0.55, 0.8, 1.0])
    block = sky[0:h, x:x + w2, :3]
    block[lit] = warm * rng.uniform(0.5, 1.0)
    x += w
night = emissive('Night', image('night', sky), strength=1.4)
back = slab('windows', (150, 0.5, 75), (0, 46, 18), night, uvscale=75)
me = back.data
for l in me.loops:
    c = me.vertices[l.vertex_index].co
    me.uv_layers[0].data[l.index].uv = (c.x / 150 + 0.5, c.z / 75 + 0.5)
frame = flat('Frame', (0.01, 0.01, 0.012), rough=0.4, metal=0.6)
for x in range(-75, 76, 15):
    slab('mullion', (0.9, 1.2, 75), (x, 45, 18), frame)
for z in (-2, 16, 34):
    slab('transom', (150, 1.2, 0.9), (0, 45, z), frame)
wall = flat('Wall', (0.03, 0.032, 0.036), rough=0.9)
slab('ceiling', (150, 110, 1), (0, -5, 38), wall)
slab('floor', (150, 110, 1), (0, -5, -17.5), textured('Floor', os.path.join(TEX, 'smooth_concrete_floor.webp'), rough=0.3, tint=0.25), uvscale=20)
for s in (-1, 1):
    slab('side', (1, 110, 60), (s * 60, -5, 10), wall)
tube_on = emissive('Tube', color=(0.75, 0.9, 1.0), strength=12)
tube_off = flat('TubeOff', (0.1, 0.11, 0.12))
for i, x in enumerate((-36, -12, 12, 36)):
    for j, y in enumerate((-12, 14, 34)):
        on = (i, j) in ((0, 1), (3, 2), (2, 0))
        slab('tube', (10, 1.2, 0.4), (x, y, 37.2), tube_on if on else tube_off)
        if on:
            A = bpy.data.lights.new('tubeL', 'AREA')
            A.color = (0.55, 0.75, 1.0)
            A.energy = 2500
            A.size = 10
            ao_ = bpy.data.objects.new('tubeL', A)
            col.objects.link(ao_)
            ao_.location = (x, y, 36.6)

# the little one on the desk (stands in for the player's avatar, 1.8 m)
pm = flat('Player', (0.55, 0.57, 0.62), rough=0.7)
slab('p-legs', (0.5, 0.3, 0.9), (1.5, -3.0, 0.45), pm)
slab('p-body', (0.6, 0.32, 0.65), (1.5, -3.0, 1.22), pm)
slab('p-head', (0.3, 0.3, 0.3), (1.5, -3.0, 1.70), pm)


def light(kind, name, loc, energy, color, size=1.0, rot=None, spot=None):
    L = bpy.data.lights.new(name, kind)
    L.energy = energy
    L.color = color
    if kind == 'AREA':
        L.size = size
    if kind == 'SPOT':
        L.spot_size = math.radians(spot or 60)
        L.spot_blend = 0.5
        L.shadow_soft_size = size
    o = bpy.data.objects.new(name, L)
    col.objects.link(o)
    o.location = loc
    if rot:
        o.rotation_euler = [math.radians(a) for a in rot]
    return o


light('AREA', 'storm', (-20, 40, 26), 60000, (0.30, 0.45, 1.0), size=40, rot=(105, 0, -25))   # cold rim from the windows
light('AREA', 'storm2', (30, 38, 14), 25000, (0.35, 0.5, 1.0), size=30, rot=(100, 0, 35))
light('SPOT', 'lamp', (-11.5, -3.0, 5.0), 9000, (1.0, 0.62, 0.30), size=0.5, rot=(35, 0, -70), spot=75)  # the desk lamp
light('AREA', 'underfire', (0, 4.0, 6.0), 2500, (1.0, 0.30, 0.05), size=8, rot=(-150, 0, 0))  # the fire's glow up his chest
light('AREA', 'fill', (10, -14, 16), 14000, (0.75, 0.85, 1.0), size=20, rot=(62, 0, 28))  # so the suit reads
if os.environ.get('FLAT'):  # an even light, to check the model itself
    light('SUN', 'check', (0, 0, 0), 9.0, (1, 1, 1), rot=(62, 0, 15))

world = bpy.data.worlds.new('w')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (0.002, 0.003, 0.007, 1)
scene.world = world

# ───────────────────────── camera and render ─────────────────────────
cam = bpy.data.cameras.new('cam')
cam.lens = float(os.environ.get('LENS', 16))
co = bpy.data.objects.new('cam', cam)
col.objects.link(co)
co.location = Vector([float(v) for v in os.environ.get('CAM', '4.5,-11.5,4.6').split(',')])
target = Vector([float(v) for v in os.environ.get('LOOK', '0.5,7.0,9.5').split(',')])
co.rotation_euler = (target - co.location).to_track_quat('-Z', 'Y').to_euler()
scene.camera = co

scene.render.engine = 'BLENDER_EEVEE_NEXT'
scene.render.resolution_x, scene.render.resolution_y = SHOT
scene.eevee.taa_render_samples = 48
scene.eevee.use_raytracing = True
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Punchy'
try:  # bloom on the fire, as the Explorer does on bright emissive things
    scene.use_nodes = True
    tree = scene.node_tree
    rl = tree.nodes['Render Layers']
    cp = tree.nodes['Composite']
    gl = tree.nodes.new('CompositorNodeGlare')
    gl.glare_type = 'BLOOM'
    try:
        gl.threshold = 1.2
        gl.size = 6
    except Exception:
        pass
    tree.links.new(rl.outputs['Image'], gl.inputs['Image'])
    tree.links.new(gl.outputs['Image'], cp.inputs['Image'])
except Exception as e:
    print('no bloom:', e)
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = os.path.join(OUT, os.environ.get('NAME', 'boss-real') + '.png')
if os.environ.get('EMIT_ONLY'):  # what the Explorer shows: only the baked emission (no lamp lights anything there)
    for o in list(scene.objects):
        if o.type == 'LIGHT':
            o.hide_render = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1)
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
if CLIP:  # a strip of moments of the clip, to judge the motion
    scene.eevee.taa_render_samples = 8
    scene.eevee.use_raytracing = False
    count = int(os.environ.get('MOMENTS', 8))
    # ONLY=lean,breath renders only those clips; FRAMES='lean:1,22,34;breath:46' picks the frames; VIEWS gives more
    # cameras, 'name=x,y,z>lx,ly,lz@lens;...' in the set's metres (the desk's top at z = 0, the player at y < 0)
    only = [s for s in os.environ.get('ONLY', '').split(',') if s]
    picks = {k: [int(x) for x in v.split(',')] for k, v in
             (p_.split(':') for p_ in os.environ.get('FRAMES', '').split(';') if ':' in p_)}
    views = [('', co.location.copy(), target.copy(), cam.lens)]
    for v_ in os.environ.get('VIEWS', '').split(';'):
        if '=' in v_:
            vn, rest_ = v_.split('=')
            lens_ = float(rest_.split('@')[1]) if '@' in rest_ else cam.lens
            a_, b_ = rest_.split('@')[0].split('>')
            views.append((vn, Vector([float(x) for x in a_.split(',')]), Vector([float(x) for x in b_.split(',')]), lens_))
    if os.environ.get('VIEWS'):
        views = views[1:]
    if os.environ.get('BARE'):  # the props and the thrown paper out of the way of the cameras
        for o in scene.objects:
            if o.type == 'MESH' and (o.name.startswith(('sheet', 'computer', 'desk-', 'lamp', 'mug', 'binder', 'pen-'))):
                o.hide_render = True
    if os.environ.get('SKULLDMG_VIEWS') and SKULL_DMG.get('imgs'):
        rig.animation_data.action = bpy.data.actions['idle']
        scene.frame_set(1)
        bpy.context.view_layer.update()
        dg_ = bpy.context.evaluated_depsgraph_get()
        ev_ = skull.evaluated_get(dg_)
        hc = np.array([(ev_.matrix_world @ v.co)[:] for v in ev_.data.vertices]).mean(0)
        hc = Vector(hc) + Vector((0, 0, 0.4))
        tex_ = next(n for n in skull.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE' and n.name != 'BAKE')
        img0 = tex_.image
        print('SKULLDMG material', skull.data.materials[0].name, 'image', img0.name)
        for fl in flame_objs.values():
            fl.hide_render = True
        for k_ in range(4):
            tex_.image = img0 if k_ == 0 else bpy.data.images.load(SKULL_DMG['imgs'][k_])
            if k_:
                tex_.image.colorspace_settings.name = img0.colorspace_settings.name
            for vn, loc_, lens_ in (('front', hc + Vector((0, -14.0, 1.0)), 60), ('three', hc + Vector((-10.0, -10.0, 2.5)), 60),
                                    ('low', Vector((-1.5, -5.0, 1.7)), 55)):
                co.location = loc_
                co.rotation_euler = (hc - loc_).to_track_quat('-Z', 'Y').to_euler()
                cam.lens = lens_
                scene.render.filepath = os.path.join(OUT, 'clip', f'skull-d{k_}-{vn}.png')
                bpy.ops.render.render(write_still=True)
        rig.animation_data.action = bpy.data.actions['tantrum']
        scene.frame_set(150)
        bpy.context.view_layer.update()
        dg_ = bpy.context.evaluated_depsgraph_get()
        ev_ = skull.evaluated_get(dg_)
        hc2 = Vector(np.array([(ev_.matrix_world @ v.co)[:] for v in ev_.data.vertices]).mean(0))
        for k_ in (0, 3):
            tex_.image = img0 if k_ == 0 else bpy.data.images.load(SKULL_DMG['imgs'][k_])
            for vn, loc_ in (('hold', hc2 + Vector((0.0, -16.0, 5.0))), ('holdtop', hc2 + Vector((0.0, -2.0, 16.0)))):
                co.location = loc_
                co.rotation_euler = (hc2 - loc_).to_track_quat('-Z', 'Y').to_euler()
                cam.lens = 50
                scene.render.filepath = os.path.join(OUT, 'clip', f'skull-d{k_}-{vn}.png')
                bpy.ops.render.render(write_still=True)
        tex_.image = img0
    if os.environ.get('SETPROPS'):   # the real ashtray, cigar, mug and pen of the scene (assets/models/set-*.glb)
        for part_ in os.environ['SETPROPS'].split(','):
            _b4 = set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'assets', 'models', part_ + '.glb'))
            print('SETPROPS', part_, [o.name for o in bpy.data.objects if o not in _b4][:12])
    if os.environ.get('TAKECHECK'):   # the held cigar against the ashtray's, in the render (clip:frame;...)
        _sc = bpy.data.objects.get('cigar')
        for tc_ in os.environ['TAKECHECK'].split(';'):
            nm_, fr_ = tc_.split(':')
            rig.animation_data.action = bpy.data.actions[nm_]
            scene.frame_set(int(fr_))
            dg_ = bpy.context.evaluated_depsgraph_get()
            ev_ = cigar_held.evaluated_get(dg_)
            hv = np.array([(ev_.matrix_world @ v.co)[:] for v in ev_.data.vertices])
            sv = np.array([(_sc.matrix_world @ v.co)[:] for v in _sc.data.vertices]) if _sc else hv
            cb_ = rig.pose.bones['cigar']
            print('TAKECHECK', nm_, fr_, 'held centre', hv.mean(0).round(3), 'ashtray cigar centre', sv.mean(0).round(3),
                  'held bbox', hv.min(0).round(2), hv.max(0).round(2), 'set bbox', sv.min(0).round(2), sv.max(0).round(2),
                  'bone head (set m)', (rig.matrix_world @ cb_.head).to_tuple(3), 'scale', cb_.scale[:])
    if os.environ.get('PROPCHECK'):   # the bone hand against the mug and the pen as they stand (clip:frame;...)
        for tc_ in os.environ['PROPCHECK'].split(';'):
            nm_, fr_ = tc_.split(':')
            rig.animation_data.action = bpy.data.actions[nm_]
            scene.frame_set(int(fr_))
            dg_ = bpy.context.evaluated_depsgraph_get()
            ev_ = bones.evaluated_get(dg_)
            W_ = np.array([(ev_.matrix_world @ v.co)[:] for v in ev_.data.vertices])
            r_ = np.hypot(W_[:, 0] - 12.5, W_[:, 1] - 6.8)            # the mug: 0.86 round, 1.95 tall, at (12.5, 6.8)
            dr_ = np.maximum(r_ - 0.86, 0)
            dz_ = np.maximum(np.maximum(W_[:, 2] - 1.95, -W_[:, 2]), 0)
            inside = (r_ < 0.86) & (W_[:, 2] > 0) & (W_[:, 2] < 1.95)
            gm = np.where(inside, -np.minimum(0.86 - r_, 1.95 - W_[:, 2]), np.hypot(dr_, dz_))
            u_ = np.array((math.cos(math.radians(24)), math.sin(math.radians(24)), 0.0))
            c_ = np.array((2.5, -2.4, 0.24))
            t_ = np.clip((W_ - c_) @ u_, -1.35, 1.35)
            gp = np.linalg.norm(W_ - c_ - np.outer(t_, u_), axis=1) - 0.1
            print('PROPCHECK', nm_, fr_, 'mug gap', round(float(gm.min()), 3), 'at', W_[gm.argmin()].round(2),
                  'pen gap', round(float(gp.min()), 3), 'at', W_[gp.argmin()].round(2), 'set metres')
    stand_in = [o for o in scene.objects if o.name.startswith('p-')]
    eyes.hide_render = True                  # (the old ember-and-flame eyes: not in the model any more)
    for fl in flame_objs.values():
        fl.hide_render = True
    if os.environ.get('NOSKULL'):
        skull.hide_render = True
    for nm, length in CLIPS:
        if only and nm not in only:
            continue
        rig.animation_data.action = bpy.data.actions[nm]
        frames_ = picks.get(nm) or [1 + round(i * (length - 1) / max(1, count - 1)) for i in range(count)]
        for vn, loc_, look_, lens_ in views:
            co.location = loc_
            co.rotation_euler = (look_ - loc_).to_track_quat('-Z', 'Y').to_euler()
            cam.lens = lens_
            for o in stand_in:  # the little man shows only from the side (the other cameras are his eyes)
                o.hide_render = not vn.startswith('side') and bool(os.environ.get('VIEWS'))
            for i, fr in enumerate(frames_):
                scene.frame_set(fr)
                tag = f"{vn}-f{fr:03d}" if picks.get(nm) else f"{vn + '-' if vn else ''}{i:02d}"
                scene.render.filepath = os.path.join(OUT, 'clip', f"{nm}-{tag}.png")
                bpy.ops.render.render(write_still=True)
    # HEADCAMS='breath:75;tantrum:150' the head from below in front, below at three-quarter, in profile, and from the
    # players' place on the desk (TAG names the set: before / after)
    for hc_ in os.environ.get('HEADCAMS', '').split(';'):
        if ':' not in hc_:
            continue
        nm, fr = hc_.split(':')
        rig.animation_data.action = bpy.data.actions[nm]
        scene.frame_set(int(fr))
        bpy.context.view_layer.update()
        dg_ = bpy.context.evaluated_depsgraph_get()
        ev_ = skull.evaluated_get(dg_)
        c_ = Vector(np.array([(ev_.matrix_world @ v.co)[:] for v in ev_.data.vertices]).mean(0))
        for fl in flame_objs.values():
            fl.hide_render = True
        lying = nm in ('tantrum', 'deathSlump')     # (on the desk: seen from the desk's level and from above)
        for vn, loc_, lens_ in ((('front', c_ + Vector((0.0, -10.0, 1.2)), 50), ('three', c_ + Vector((-7.0, -7.0, 2.5)), 50),
                                 ('above', c_ + Vector((0.0, -4.0, 9.0)), 50)) if lying else
                                (('lowfront', c_ + Vector((0.0, -9.0, -5.5)), 50), ('low34', c_ + Vector((6.5, -6.5, -5.5)), 50),
                                 ('profile', c_ + Vector((10.0, -0.5, -2.0)), 50))) + (('player', Vector((1.5, -15.0, 1.7)), 50),):
            co.location = loc_
            co.rotation_euler = (c_ - loc_).to_track_quat('-Z', 'Y').to_euler()
            cam.lens = lens_
            for o in stand_in:
                o.hide_render = True
            for lv_ in [int(x) for x in os.environ.get('EYEFIRE_LEVELS', '-9').split(',')]:
                if lv_ != -9:     # the eye fire at one level: its ember and its flames
                    for o in eyefire:
                        o.hide_render = o.name not in (f'eyefire{lv_}', 'eyefire0') or lv_ < 0
                tag_ = os.environ.get('TAG', 'x') + (f'-L{lv_}' if lv_ != -9 else '')
                scene.render.filepath = os.path.join(OUT, 'clip', f"neck-{tag_}-{nm}{int(fr)}-{vn}.png")
                bpy.ops.render.render(write_still=True)
    # HANDCAMS='poundP:44:P;swatMug:35:N' close-ups that follow a hand: from the players' side and from his outside
    for hc_ in os.environ.get('HANDCAMS', '').split(';'):
        if hc_.count(':') != 2:
            continue
        nm, fr, sd = hc_.split(':')
        rig.animation_data.action = bpy.data.actions[nm]
        scene.frame_set(int(fr))
        bpy.context.view_layer.update()
        pbm = rig.pose.bones[FINGER[sd]['middle'][0]]
        c_ = rig.matrix_world @ pbm.head
        sx = 1 if sd == 'P' else -1
        D = float(os.environ.get('HANDCAM_D', '3.2'))
        for vn, off in (('hf', Vector((0.15 * D, -D, 0.45 * D))), ('hs', Vector((sx * D, -0.35 * D, 0.4 * D)))):
            co.location = c_ + off
            co.rotation_euler = (c_ - co.location).to_track_quat('-Z', 'Y').to_euler()
            cam.lens = 50
            for o in stand_in:
                o.hide_render = True
            scene.render.filepath = os.path.join(OUT, 'clip', f"{nm}-{vn}{sd}-f{int(fr):03d}.png")
            bpy.ops.render.render(write_still=True)
else:
    bpy.ops.render.render(write_still=True)
print('rendered', scene.render.filepath)
