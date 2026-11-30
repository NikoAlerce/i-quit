"""The game's cover and poster: the Boss leaning over his desk at night, toward the lens, eyes on fire, laughing with
cigar smoke pouring out of his teeth, rendered in Cycles from the game's own models and relit like a film still.

It only READS the game's assets (assets/models/boss.glb or a copy of it, assets/models/set-*.glb,
assets/textures/night-city.jpg, assets/ui/type-lamp.png, src/ui/atlas.ts) and writes only under art-src/poster/ (git
ignored), images/scene-thumbnail.png and design/ (the finished pictures).

Two halves, one file:

  python -I tools/blender/build_poster.py glyphs     (first: traces the letters' outlines, needs OpenCV)
  blender --background --python tools/blender/build_poster.py -- title          (the lettering, transparent ground)
  blender --background --python tools/blender/build_poster.py -- wide [SAMPLES] (the master render, 1920 x 1080)
      -> art-src/poster/out/title.png, tagline.png, wide.png
      (also: `pose`, a quick solid-shaded check of the pose; PCT=40 renders smaller, CROP=x0,x1,y0,y1 a part)
  The shipped master is made in passes (same camera and pose, so they line up), then composited:
      PASS=plate, PASS=fire (FIRE_EM=200 ROOT_HOT=1.0), PASS=smoke, PASS=mask, each:
      blender --background --python tools/blender/build_poster.py -- wide [SAMPLES]   -> out/pass-*.png, marks.json
      python -I tools/blender/build_poster.py comp     -> out/wide.png (tie graded red, fire added, breath laid over)
  python -I tools/blender/build_poster.py compose    (lays the title over the master and its crops; Pillow, numpy)
      -> design/poster-clean.png, design/poster-wide.png, design/cover-itch.png (630 x 500, a crop of the master),
         images/scene-thumbnail.png (1280 x 720, a crop of the master, the title kept in the middle so that a 2:1 or a
         square crop of it still shows it)
  Settings are environment variables read with ENV(...) below (lights, flames, smoke, camera), defaults as shipped.

The lettering: Libre Baskerville Bold (Impallari Type, SIL OFL 1.1), as the game's own atlas assets/ui/type-lamp.png
holds it (rendered by tools/ui2_art.py); no font file is needed. `glyphs` traces each letter's outline from that atlas
(upsampled 8 times, smoothed), `title` extrudes the outlines into cast-brass letters and lights them.

The boss model: POSTER_BOSS (default art-src/poster/boss-copy.glb, copied from assets/models/boss.glb when missing).
Its pictures carry the game's baked light, so the poster gives it new materials: ivory bone drawn by code, the suit's
wool, shirt and tie told apart by the baked picture's colour, the eyes' own vein and iris pictures."""
import os
import sys
import json
import math

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
WORK = os.path.join(ROOT, 'art-src', 'poster')
OUTD = os.path.join(WORK, 'out')
GLYPH_JSON = os.path.join(WORK, 'glyphs.json')
ATLAS_PNG = os.path.join(ROOT, 'assets', 'ui', 'type-lamp.png')
ATLAS_TS = os.path.join(ROOT, 'src', 'ui', 'atlas.ts')

try:
    import bpy
except ImportError:
    bpy = None

# the lettering (the game is "I WANT A RAISE!" since 30 Nov 2026): the title's lines, and the tagline
TITLE_LINES = os.environ.get('TITLE', 'I WANT|A RAISE!').split('|')
TAGLINE = os.environ.get('TAGLINE', 'PAYROLL CLOSES AT MIDNIGHT.')
SUBTITLE = os.environ.get('SUBTITLE', 'FINAL BOSS')


def atlas_meta():
    s = open(ATLAS_TS, encoding='utf-8').read()
    i = s.index('export const GLYPHS = ') + len('export const GLYPHS = ')
    return json.JSONDecoder().raw_decode(s[i:])[0]


# =====================================================================================================================
# glyphs: the letters' outlines, traced from the game's type atlas (system Python, OpenCV)
# =====================================================================================================================
def trace_glyphs():
    import numpy as np
    import cv2
    from PIL import Image
    meta = atlas_meta()
    a = np.asarray(Image.open(ATLAS_PNG).convert('RGBA'))[..., 3].astype(np.float32) / 255.0
    cw, ch, cols = meta['cw'], meta['ch'], meta['cols']
    cap, base = meta['cap'], meta['base']
    UP = 8
    out = {'cap': cap, 'space': meta['space'], 'advance': meta['adv'], 'kern': meta.get('kern', {}), 'glyphs': {}}
    for idx, c in enumerate(meta['chars']):
        r, k = divmod(idx, cols)
        cell = a[r * ch:(r + 1) * ch, k * cw:(k + 1) * cw]
        pad = 8
        cell = np.pad(cell, pad)
        big = cv2.resize(cell, None, fx=UP, fy=UP, interpolation=cv2.INTER_CUBIC)
        big = cv2.GaussianBlur(big, (0, 0), UP * 0.22)
        m = (big > 0.5).astype(np.uint8)
        cs, hier = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
        loops = []
        for cn in cs:
            p = cn[:, 0, :].astype(np.float32)
            if len(p) < 12:
                continue
            # a circular moving average takes the pixel stairs out; then a light simplification
            w = 3
            pp = np.concatenate([p[-w:], p, p[:w]])
            ker = np.ones(2 * w + 1) / (2 * w + 1)
            sm = np.stack([np.convolve(pp[:, 0], ker, 'same'), np.convolve(pp[:, 1], ker, 'same')], 1)[w:-w]
            ap = cv2.approxPolyDP(sm.astype(np.float32).reshape(-1, 1, 2), 0.2, True)[:, 0, :]
            # cell px (1x) -> glyph units: x from the pen's origin, y up from the baseline, 1 = the cap height
            xs = (ap[:, 0] / UP - pad - meta['ox'][c]) / cap
            ys = (base - (ap[:, 1] / UP - pad)) / cap
            loops.append([[round(float(x), 5), round(float(y), 5)] for x, y in zip(xs, ys)])
        # drop the slivers of the neighbouring cells' glyphs (a wide W or M reaches into the next cell): every loop
        # must lie within the biggest one's columns (as the holes and the dot of the ! do)
        if loops:
            big_ = max(loops, key=len)
            bx0, bx1 = min(p[0] for p in big_) - 0.06, max(p[0] for p in big_) + 0.06
            loops = [l for l in loops if all(bx0 <= p[0] <= bx1 for p in l)]
        out['glyphs'][c] = loops
    json.dump(out, open(GLYPH_JSON, 'w'))
    print('glyphs ->', GLYPH_JSON, sum(len(v) for v in out['glyphs'].values()), 'loops')


# =====================================================================================================================
# compose: the title over the renders (system Python, Pillow + numpy)
# =====================================================================================================================
def compose():
    import numpy as np
    from PIL import Image, ImageFilter

    def load(name):
        return Image.open(os.path.join(OUTD, name)).convert('RGBA')

    def lin(img):
        return np.asarray(img).astype(np.float32) / 255.0

    def trim(img):
        bb = img.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
        return img.crop(bb)

    # the title's lines stacked and centred (rendered at one scale: their cap heights match), a line gap between
    lines = [load('title-%d.png' % i) for i in range(len(TITLE_LINES))]
    rows = []
    for im in lines:
        a = im.getchannel('A').point(lambda v: 255 if v > 8 else 0)
        bb = a.getbbox()
        rows.append(im.crop((bb[0], 0, bb[2], im.size[1])))   # (full height kept: the baselines line up)
    lead = int(rows[0].size[1] * float(os.environ.get('TITLE_LEAD', 0.62)))
    Wt = max(r.size[0] for r in rows)
    block = Image.new('RGBA', (Wt, lead * (len(rows) - 1) + rows[-1].size[1]), (0, 0, 0, 0))
    for i, r in enumerate(rows):
        block.alpha_composite(r, ((Wt - r.size[0]) // 2, i * lead))
    title = trim(block)
    tag = trim(load('tagline.png'))

    def place(art, layer, cx, cy, width, glow=0.85, glow_r=0.08, heat=0.0, band=0.0, tilt=0.0, shadow=0.0):
        """the lettering scaled to `width` px, centred at (cx, cy) (fractions of the picture), over a soft dark halo
        so it reads over anything; `heat` adds a fire-orange glow behind it, `tilt` turns it (degrees, counter-
        clockwise), `shadow` drops a dark shadow down and right"""
        W, H = art.size
        w = int(width)
        h = int(layer.size[1] * w / layer.size[0])
        L = layer.resize((w, h), Image.LANCZOS)
        if tilt:
            L = L.rotate(tilt, resample=Image.BICUBIC, expand=True)
            w, h = L.size
        x, y = int(cx * W - w / 2), int(cy * H - h / 2)
        A = Image.new('L', (W, H), 0)
        A.paste(L.getchannel('A'), (x, y))
        r = max(2, int(h * glow_r))
        halo = A.filter(ImageFilter.GaussianBlur(r))
        base = lin(art)
        ha = lin(halo)[..., None] * glow
        base[..., :3] *= (1 - ha)
        if shadow:
            S = Image.new('L', (W, H), 0)
            S.paste(L.getchannel('A'), (x + max(2, h // 40), y + max(3, h // 22)))
            S = S.filter(ImageFilter.GaussianBlur(max(2, h // 45)))
            base[..., :3] *= (1 - lin(S)[..., None] * shadow)
        if band:   # a soft dark band behind the whole block, so what lies under the gaps between words sinks
            B = Image.new('L', (W, H), 0)
            B.paste(255, (x - h // 6, y - h // 10, x + w + h // 6, y + h + h // 10))
            B = B.filter(ImageFilter.GaussianBlur(h // 6))
            base[..., :3] *= (1 - lin(B)[..., None] * band)
        if heat:
            hot = lin(A.filter(ImageFilter.GaussianBlur(r * 2.2)))[..., None]
            base[..., :3] += hot * heat * np.array([1.0, 0.36, 0.08])
        top = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        top.paste(L, (x, y))
        t = lin(top)
        out = base[..., :3] * (1 - t[..., 3:4]) + t[..., :3] * t[..., 3:4]
        return Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)).convert('RGBA')

    def finish(img, grain=0.012):
        """film grain and a vignette: the last touch of a printed poster"""
        a = lin(img)[..., :3]
        H, W = a.shape[:2]
        yy, xx = np.mgrid[0:H, 0:W]
        d = np.hypot((xx - W / 2) / (W / 2), (yy - H / 2) / (H / 2))
        a *= (1 - 0.35 * np.clip(d - 0.55, 0, 1) ** 1.5)[..., None]
        g = np.random.default_rng(7).normal(0, grain, (H, W, 1))
        a = np.clip(a + g * (0.3 + a), 0, 1)
        return Image.fromarray((a * 255 + 0.5).astype(np.uint8))

    def vibe(img):
        """key-art punch on the master: banknotes in the air (pass-bills.png), a gold glow behind his skull where
        the ground is black, sparks rising off the eye fire and the cigar, a colour grade (deep green-black shadows,
        warm highlights) and a little more contrast. VIBE=0 leaves the master as it is."""
        if os.environ.get('VIBE', '1') == '0':
            return img
        import cv2
        a = lin(img)[..., :3]
        H, W = a.shape[:2]
        M = json.load(open(os.path.join(OUTD, 'marks.json')))
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        lum = a.mean(-1, keepdims=True)
        # the gold glow behind the skull (only where the ground is dark: it sits behind him)
        ex = (M['eyes'][0][0] + M['eyes'][1][0]) / 2
        ey = (M['eyes'][0][1] + M['eyes'][1][1]) / 2 - 40
        d = np.hypot((xx - ex) / 1.0, (yy - ey) / 1.15)[..., None]
        halo = np.exp(-(d / (W * 0.13)) ** 2) * float(os.environ.get('GOLD', 0.35))
        dark = np.clip((0.22 - lum) / 0.22, 0, 1)
        a = a + halo * dark * np.array([1.0, 0.55, 0.16], np.float32)
        # banknotes
        if os.environ.get('VIBE_BILLS', '1') != '0' and os.path.exists(os.path.join(OUTD, 'pass-bills.png')):
            b = lin(Image.open(os.path.join(OUTD, 'pass-bills.png')).convert('RGBA'))
            a = a * (1 - b[..., 3:4]) + b[..., :3] * b[..., 3:4]
        # sparks: embers lifting off the flames' tips and the cigar's coal, short streaks, a glow
        rng = np.random.default_rng(5)
        sp = Image.new('L', (W, H), 0)
        from PIL import ImageDraw
        dr = ImageDraw.Draw(sp)
        reg = a[int(H * 0.45):, :int(W * 0.55)].max(-1)
        cy0, cx0 = np.unravel_index(np.argmax(reg), reg.shape)
        coal = (cx0, cy0 + int(H * 0.45))
        sources = [(r[0], r[1] - 60, 70, 1.0) for r in M['roots']] + [(coal[0], coal[1] - 10, 25, 0.6)]
        for sx, sy, n, s in sources:
            for _ in range(int(n * float(os.environ.get('SPARKS', 1.0)))):
                t = rng.uniform(0, 1) ** 1.4
                x = sx + rng.normal(0, 18 + 140 * t) * s + 60 * t * s
                y = sy - t * rng.uniform(150, 420) * s
                L_ = rng.uniform(3, 12) * (1 - 0.5 * t)
                ang = rng.uniform(-0.5, 0.5)
                bright = int(255 * (1 - t) ** 0.7 * rng.uniform(0.4, 1.0))
                dr.line([(x, y), (x + L_ * np.sin(ang), y + L_ * np.cos(ang))], fill=bright, width=max(1, W // 900))
        spa = lin(sp)[..., None]
        spg = cv2.GaussianBlur(spa, (0, 0), 3)[..., None] * 1.6
        a = 1 - (1 - a) * (1 - np.clip((spa + spg) * np.array([1.0, 0.55, 0.15], np.float32), 0, 1))
        # grade: shadows toward a deep green-black, highlights warm, a gentle S-curve
        lum = a.mean(-1, keepdims=True)
        a = a + (1 - lum) ** 6 * np.array([-0.004, 0.012, 0.006], np.float32) * float(os.environ.get('GREEN', 1.0))
        a = a * (1 + lum * np.array([0.05, 0.01, -0.04], np.float32))
        a = np.clip(a, 0, 1)
        a = a + (a - a * a * (3 - 2 * a)) * -float(os.environ.get('CONTRAST', 0.35))
        return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).convert('RGBA')

    os.makedirs(os.path.join(ROOT, 'design'), exist_ok=True)
    L = json.load(open(os.path.join(OUTD, 'layout.json'))) if os.path.exists(os.path.join(OUTD, 'layout.json')) else {}

    sub = trim(load('subtitle.png')) if os.path.exists(os.path.join(OUTD, 'subtitle.png')) else None
    TT = float(os.environ.get('TITLE_TILT', 4.0))   # the title's slant: energy, not a tidy caption
    T_KW = dict(heat=0.28, shadow=0.75, tilt=TT)

    wide = vibe(load('wide.png'))
    finish(wide).save(os.path.join(ROOT, 'design', 'poster-clean.png'))
    lw = L.get('wide', {'title': [0.255, 0.35, 0.42], 'sub': [0.255, 0.555, 0.20], 'tag': [0.255, 0.635, 0.27]})
    p = place(wide, title, lw['title'][0], lw['title'][1], lw['title'][2] * wide.size[0], **T_KW)
    if sub is not None:
        p = place(p, sub, lw['sub'][0], lw['sub'][1], lw['sub'][2] * wide.size[0], glow=0.8, glow_r=0.3, heat=0.15)
    p = place(p, tag, lw['tag'][0], lw['tag'][1], lw['tag'][2] * wide.size[0], glow=0.7, glow_r=0.3)
    finish(p).save(os.path.join(ROOT, 'design', 'poster-wide.png'))

    def recrop(img, cx, top, w, size):
        """a part of the master render around the Boss: `w` px wide at the master's scale, the aspect of `size`,
        centred on cx (fraction), from `top` (fraction) down"""
        W, H = img.size
        h = w * size[1] / size[0]
        x0 = min(max(cx * W - w / 2, 0), W - w)
        y0 = min(max(top * H, 0), H - h)
        return img.crop((int(x0), int(y0), int(x0 + w), int(y0 + h))).resize(size, Image.LANCZOS)

    ci = L.get('itch_crop', [0.64, 0.0, 1340])
    itch = recrop(wide, ci[0], ci[1], ci[2], (630, 500))
    li = L.get('itch', {'title': [0.64, 0.74, 0.60], 'sub': [0.64, 0.925, 0.36]})
    p = place(itch, title, li['title'][0], li['title'][1], li['title'][2] * itch.size[0], glow=0.96, glow_r=0.16, band=0.55, **T_KW)
    if sub is not None:
        p = place(p, sub, li['sub'][0], li['sub'][1], li['sub'][2] * itch.size[0], glow=0.9, glow_r=0.3, heat=0.15)
    finish(p).save(os.path.join(ROOT, 'design', 'cover-itch.png'))

    ct = L.get('thumb_crop', [0.64, 0.03, 1600])
    th = recrop(wide, ct[0], ct[1], ct[2], (1280, 720))
    lt = L.get('thumb', {'title': [0.585, 0.755, 0.36], 'sub': [0.585, 0.905, 0.20]})
    p = place(th, title, lt['title'][0], lt['title'][1], lt['title'][2] * th.size[0], glow=0.96, glow_r=0.16, band=0.55, **T_KW)
    if sub is not None:
        p = place(p, sub, lt['sub'][0], lt['sub'][1], lt['sub'][2] * th.size[0], glow=0.9, glow_r=0.3, heat=0.15)
    p = finish(p, grain=0.0)   # (no grain: the file stays under 1 MB as a full-colour PNG, no palette banding)
    path = os.path.join(ROOT, 'images', 'scene-thumbnail.png')
    p.save(path, optimize=True)
    if os.path.getsize(path) > 1000000:
        p.quantize(256, dither=Image.Dither.FLOYDSTEINBERG).save(path, optimize=True)
    print('compose done', os.path.getsize(path))


def comp_passes():
    """the master picture from its passes, all from one camera and one pose (so they line up):
    pass-plate.png (the Boss, the cigar's smoke, no eye fire, no breath), pass-mask.png (red = his tie, green = his
    eyeballs), pass-fire.png (the eye fire alone, sharp, no bloom, on black), pass-smoke.png (the breath alone, with
    its alpha). The tie is graded blood red through its mask, the fire added with a short controlled glow and kept off
    the eyeballs, the breath laid over and kept off the eyes. -> art-src/poster/out/wide.png (then `compose`)."""
    import numpy as np
    from PIL import Image, ImageFilter
    import cv2
    M = json.load(open(os.path.join(OUTD, 'marks.json')))
    rd = lambda n, mode='RGB': np.asarray(Image.open(os.path.join(OUTD, n)).convert(mode)).astype(np.float32) / 255.0
    plate = rd('pass-plate.png')
    H, W = plate.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

    def disc(c, r, soft):
        d = np.hypot(xx - c[0], yy - c[1])
        return np.clip((r + soft - d) / max(soft, 1e-3), 0, 1)

    out = plate.copy()
    # the tie: blood red, its shading kept (from the plate's brightness), so it reads even at thumbnail size
    mk = rd('pass-mask.png')
    tie = cv2.GaussianBlur(np.clip(mk[..., 0] - mk[..., 1], 0, 1), (0, 0), 2.5)[..., None]
    lum = plate.mean(-1, keepdims=True)
    red = np.clip(0.10 + lum * 2.6, 0, 1.4) * np.array([0.62, 0.035, 0.03], np.float32)
    red += np.clip(lum - 0.25, 0, 1) * np.array([0.5, 0.18, 0.12], np.float32)   # its sheen
    out = out * (1 - tie * 0.92) + red * tie * 0.92
    # the fire: added, with a short glow; never over the eyeballs (they stay seen, locked on the lens)
    if os.path.exists(os.path.join(OUTD, 'pass-fire.png')):
        fire = rd('pass-fire.png')
        keep = np.ones((H, W, 1), np.float32)
        for c, r in zip(M['eyes'], M['eye_r']):
            keep *= 1 - disc(c, r * float(os.environ.get('EYE_CLEAR', 0.95)), r * 0.3)[..., None]
        fire *= keep
        # (deeper in colour: the white-hot only at the very core, the body orange)
        fire = np.clip(fire, 0, 1) ** float(os.environ.get('FIRE_GAMMA', 1.6)) * np.array(
            [1.0, 0.82, 0.62], np.float32) * 1.15
        glow = cv2.GaussianBlur(fire, (0, 0), W / 160) * float(os.environ.get('FIRE_GLOW', 0.3))
        out = 1 - (1 - out) * (1 - np.clip(fire * float(os.environ.get('FIRE_GAIN', 1.0)) + glow, 0, 1))   # screen
    # the breath: over everything, kept off the eyes
    if os.path.exists(os.path.join(OUTD, 'pass-smoke.png')):
        sm = rd('pass-smoke.png', 'RGBA')
        a = sm[..., 3:4] * float(os.environ.get('BREATH', 1.0))
        for c, r in zip(M['eyes'], M['eye_r']):
            a *= 1 - disc(c, r * 1.6, r * 0.8)[..., None]
        out = out * (1 - a) + sm[..., :3] * a
    Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUTD, 'wide.png'))
    print('comp ->', os.path.join(OUTD, 'wide.png'))


if bpy is None:
    if 'comp' in sys.argv:
        comp_passes()
    if 'glyphs' in sys.argv:
        trace_glyphs()
    if 'compose' in sys.argv:
        compose()
    raise SystemExit(0)

# =====================================================================================================================
# Blender
# =====================================================================================================================
import shutil
import numpy as np
from mathutils import Vector, Matrix, Euler, Quaternion

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SHOT = ARGS[0] if ARGS else 'wide'
SAMPLES = int(ARGS[1]) if len(ARGS) > 1 else 256
ENV = lambda k, d: float(os.environ.get(k, d))
os.makedirs(OUTD, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection


# ---------------------------------------------------------------------------------------------------------------------
# node helpers
# ---------------------------------------------------------------------------------------------------------------------
class G:
    """a small node-graph writer: G(tree).math('ADD', a, b) etc., where a and b are sockets or numbers"""

    def __init__(self, nt):
        self.nt = nt

    def n(self, kind, **inp):
        n = self.nt.nodes.new(kind)
        for k, v in inp.items():
            self.put(n.inputs[k], v)
        return n

    def put(self, sock, v):
        if hasattr(v, 'is_output') or hasattr(v, 'links'):
            self.nt.links.new(v, sock)
        else:
            sock.default_value = v

    def math(self, op, a, b=None, clamp=False):
        n = self.nt.nodes.new('ShaderNodeMath')
        n.operation = op
        n.use_clamp = clamp
        self.put(n.inputs[0], a)
        if b is not None:
            self.put(n.inputs[1], b)
        return n.outputs[0]

    def vmath(self, op, a, b=None, scale=None):
        n = self.nt.nodes.new('ShaderNodeVectorMath')
        n.operation = op
        self.put(n.inputs[0], a)
        if b is not None:
            self.put(n.inputs[1], b)
        if scale is not None:
            self.put(n.inputs['Scale'], scale)
        return n.outputs['Value'] if op in ('LENGTH', 'DOT_PRODUCT', 'DISTANCE') else n.outputs['Vector']

    def mix(self, fac, a, b, blend='MIX'):
        n = self.nt.nodes.new('ShaderNodeMix')
        n.data_type = 'RGBA'
        n.blend_type = blend
        self.put(n.inputs['Factor'], fac)
        self.put(n.inputs[6], a)
        self.put(n.inputs[7], b)
        return n.outputs[2]

    def sep(self, v):
        n = self.n('ShaderNodeSeparateXYZ')
        self.put(n.inputs[0], v)
        return n.outputs['X'], n.outputs['Y'], n.outputs['Z']

    def comb(self, x, y, z):
        n = self.n('ShaderNodeCombineXYZ')
        self.put(n.inputs[0], x)
        self.put(n.inputs[1], y)
        self.put(n.inputs[2], z)
        return n.outputs[0]

    def noise(self, vec, scale, detail=4.0, rough=0.55, dims='3D', w=None, out='Fac'):
        n = self.nt.nodes.new('ShaderNodeTexNoise')
        n.noise_dimensions = dims
        self.put(n.inputs['Vector'], vec)
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = rough
        if w is not None:
            n.inputs['W'].default_value = w
        return n.outputs[out]

    def ramp(self, fac, stops):
        n = self.nt.nodes.new('ShaderNodeValToRGB')
        self.put(n.inputs[0], fac)
        cr = n.color_ramp
        while len(cr.elements) < len(stops):
            cr.elements.new(0.5)
        for e, (p, c) in zip(cr.elements, stops):
            e.position = p
            e.color = c if len(c) == 4 else (*c, 1)
        return n.outputs['Color']

    def smooth(self, e0, e1, x):
        n = self.nt.nodes.new('ShaderNodeMapRange')
        n.interpolation_type = 'SMOOTHSTEP'
        self.put(n.inputs['Value'], x)
        n.inputs['From Min'].default_value = e0
        n.inputs['From Max'].default_value = e1
        return n.outputs['Result']


def new_mat(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    return m, nt, G(nt), nt.nodes['Principled BSDF'], nt.nodes['Material Output']


def obj_coord(g, obj):
    tc = g.n('ShaderNodeTexCoord')
    tc.object = obj
    return tc.outputs['Object']


# =====================================================================================================================
# TITLE: the lettering alone, cast brass, on a transparent ground
# =====================================================================================================================
def build_title():
    data = json.load(open(GLYPH_JSON))
    adv, kern = data['advance'], data['kern']
    cap = data['cap']

    def word(text, name, depth, bevel, z0=0.0, track=0.0):
        pen = 0.0
        objs = []
        prev = None
        for ch in text:
            if ch == ' ':
                pen += data['space'] / cap * ENV('WORD_SPACE', 1.5)   # (a wider gap: the words part at thumbnail size)
                prev = None
                continue
            if prev is not None:
                pen += kern.get(prev + ch, 0) / cap if isinstance(kern, dict) else 0
            cu = bpy.data.curves.new(name + ch, 'CURVE')
            cu.dimensions = '2D'
            cu.fill_mode = 'BOTH'
            cu.extrude = depth
            cu.bevel_depth = bevel
            cu.bevel_resolution = 4
            cu.resolution_u = 2
            for loop in data['glyphs'][ch]:
                sp = cu.splines.new('POLY')
                sp.points.add(len(loop) - 1)
                for pt, (x, y) in zip(sp.points, loop):
                    pt.co = (x + pen, y, 0, 1)
                sp.use_cyclic_u = True
            o = bpy.data.objects.new(name + ch, cu)
            col.objects.link(o)
            objs.append(o)
            pen += adv[ch] / cap + track
            prev = ch
        return objs, pen

    m, nt, g, b, out = new_mat('Brass')
    tc = g.n('ShaderNodeTexCoord')
    grain = g.noise(tc.outputs['Object'], 6.0, 6.0, 0.6)
    pits = g.noise(tc.outputs['Object'], 260.0, 3.0, 0.5)
    # cast brass, polished on its faces, a faint darker patina drifting across it
    brass = g.mix(g.smooth(0.45, 0.8, grain), (0.86, 0.62, 0.32, 1), (0.62, 0.42, 0.20, 1))
    g.put(b.inputs['Base Color'], brass)
    b.inputs['Metallic'].default_value = 1.0
    g.put(b.inputs['Roughness'], g.math('ADD', 0.16, g.math('MULTIPLY', g.smooth(0.4, 0.8, grain), 0.18)))
    bump = g.n('ShaderNodeBump', Strength=0.06, Distance=0.002)
    g.put(bump.inputs['Height'], pits)
    g.put(b.inputs['Normal'], bump.outputs['Normal'])

    # the reflection card above the lens: what the flat faces mirror (the ortho camera looks straight down, so a
    # face mirrors the card right above it): dark at the letters' feet, warm lamp light toward their tops
    cm, cnt, cg, cb, cout = new_mat('Card')
    ctc = cg.n('ShaderNodeTexCoord')
    cx, cy_, cz = cg.sep(ctc.outputs['Object'])
    yy = cg.math('DIVIDE', cg.math('ADD', cy_, 0.35), 1.45)
    ce = cg.n('ShaderNodeEmission')
    cg.put(ce.inputs['Color'], cg.ramp(yy, [(0.0, (0.01, 0.005, 0.002)), (0.4, (0.16, 0.07, 0.03)), (0.72, (1.0, 0.62, 0.32)),
                                            (0.9, (1.0, 0.85, 0.62)), (1.0, (0.4, 0.3, 0.2))]))
    ce.inputs['Strength'].default_value = ENV('CARD', 1.6)
    cnt.links.new(ce.outputs[0], cout.inputs['Surface'])

    def shoot(text, name, file, res_h, track=0.0):
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o, do_unlink=True)
        objs, width = word(text, name, 0.09, 0.03 if len(text) < 10 else 0.022, track=track)
        for o in objs:
            o.data.materials.append(m)
        # the camera: square on, a little from below like the poster's own lens
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
        col.objects.link(cam)
        scene.camera = cam
        cam.data.type = 'ORTHO'
        pad = 0.25
        VH = 1.9   # the frame's height in cap heights (the Q's tail goes below the baseline)
        cam.data.ortho_scale = width + 2 * pad
        cam.location = (width / 2, 0.40, 6.0)
        scene.render.resolution_x = int(res_h * (width + 2 * pad) / VH)
        scene.render.resolution_y = int(res_h)
        # lights: a warm lamp from low left, a fire-orange glint from the right, a cold top edge
        def lamp(kind, loc, power, color, size, aim):
            L = bpy.data.lights.new(kind, kind)
            L.energy = power
            L.color = color
            if kind == 'AREA':
                L.size = size
            else:
                L.shadow_soft_size = size
            o = bpy.data.objects.new(kind, L)
            col.objects.link(o)
            o.location = loc
            o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
            return o
        me = bpy.data.meshes.new('card')
        me.from_pydata([(-5, -3, 0), (width + 5, -3, 0), (width + 5, 4, 0), (-5, 4, 0)], [], [(0, 1, 2, 3)])
        card = bpy.data.objects.new('card', me)
        col.objects.link(card)
        card.location = (0, 0, 8.0)      # above the camera: never seen, only mirrored
        me.materials.append(cm)
        # the bevels: a warm lamp low at the left, the fire's orange from the right, a cold edge from above
        lamp('AREA', (-1.5, -2.5, 3.0), 800 * (1 + width / 10), (1.0, 0.70, 0.42), 2.5, (width * 0.4, 0.5, 0))
        lamp('AREA', (width + 1.5, -1.0, 2.0), 500 * (1 + width / 10), (1.0, 0.40, 0.12), 1.5, (width * 0.7, 0.4, 0))
        lamp('AREA', (width / 2, 4.0, 2.5), 300 * (1 + width / 10), (0.55, 0.65, 1.0), width + 2, (width / 2, 0.8, 0))
        w = bpy.data.worlds.new('w')
        w.use_nodes = True
        w.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1)
        # a dim environment so the metal has something to reflect
        w.node_tree.nodes['Background'].inputs[1].default_value = 0.0
        scene.world = w
        scene.render.film_transparent = True
        scene.render.filepath = os.path.join(OUTD, file)
        bpy.ops.render.render(write_still=True)

    # a reflection card so the brass faces read bright, not black
    scene.render.engine = 'CYCLES'
    use_gpu()
    scene.cycles.samples = 128
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Punchy'
    scene.render.image_settings.color_mode = 'RGBA'

    # the title, a line per picture (TITLE: lines split by '|'), all at one scale; the tagline
    for i, line in enumerate(TITLE_LINES):
        shoot(line, 'T%d' % i, 'title-%d.png' % i, 700)
    shoot(TAGLINE, 'S', 'tagline.png', 220)
    shoot(SUBTITLE, 'B', 'subtitle.png', 300, track=ENV('SUB_TRACK', 0.35))   # spaced capitals, a label


def use_gpu():
    scene.render.engine = 'CYCLES'
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'OPTIX'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type == 'OPTIX'
        scene.cycles.device = 'GPU' if any(d.use for d in prefs.devices) else 'CPU'
    except Exception as e:
        print('Cycles on the CPU:', e)


if SHOT == 'title':
    build_title()
    raise SystemExit(0)

# =====================================================================================================================
# THE BOSS
# =====================================================================================================================
BOSS = os.environ.get('POSTER_BOSS') or os.path.join(WORK, 'boss-copy.glb')
if not os.path.exists(BOSS):
    shutil.copyfile(os.path.join(ROOT, 'assets', 'models', 'boss.glb'), BOSS)
bpy.ops.import_scene.gltf(filepath=BOSS)
rig = bpy.data.objects['Boss']
for n in ('Icosphere', 'weave', 'throat'):
    if n in bpy.data.objects:
        bpy.data.objects.remove(bpy.data.objects[n], do_unlink=True)
OB = {o.name: o for o in bpy.data.objects}

# ---------------------------------------------------------------------------------------------------------------------
# the camera's place first: the pose aims his head and eyes at it
# ---------------------------------------------------------------------------------------------------------------------
SHOTS = {
    #        camera position             aim at                  lens  res          f-stop
    'wide': ((0.10, -1.12, 1.05), (-0.16, -0.45, 1.52), 28, (1920, 1080), 7.0),
    'thumb': ((0.10, -1.12, 1.05), (-0.03, -0.45, 1.41), 24, (1280, 720), 2.2),
    'itch': ((0.10, -1.12, 1.05), (-0.03, -0.45, 1.40), 22, (1260, 1000), 2.2),
}
SHOTS['pose'] = SHOTS[os.environ.get('POSE_OF', 'wide')]
CAM_LOC, CAM_AIM, LENS, RES, FSTOP = SHOTS[SHOT]
CAM_LOC = Vector([ENV('CX', CAM_LOC[0]), ENV('CY', CAM_LOC[1]), ENV('CZ', CAM_LOC[2])])
CAM_AIM = Vector(CAM_AIM)
# his gaze goes to the lens of the wide shot in every version (the shots differ little; the look stays the same)
GAZE_AT = Vector(SHOTS['wide'][0])

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
col.objects.link(cam)
scene.camera = cam
cam.location = CAM_LOC
cam.data.lens = ENV('LENS', LENS)
cam.data.sensor_width = 36
cam.rotation_euler = (CAM_AIM - CAM_LOC).to_track_quat('-Z', 'Y').to_euler()
cam.rotation_euler.rotate_axis('Z', math.radians(ENV('ROLL', 0)))
scene.render.resolution_x, scene.render.resolution_y = RES
scene.render.resolution_percentage = int(ENV('PCT', 100))


# ---------------------------------------------------------------------------------------------------------------------
# the pose: half his lean over the desk, the cigar hand of his smoking clip at his cheek, the head turned square to
# the lens and a little down, the eyes on the lens, the jaw dropped in a laugh
# ---------------------------------------------------------------------------------------------------------------------
def sample(action, frame):
    rig.animation_data.action = bpy.data.actions[action]
    scene.frame_set(frame)
    return {pb.name: pb.matrix_basis.copy() for pb in rig.pose.bones}


rig.animation_data_create()
base = sample(os.environ.get('ARMA', 'cigar'), int(ENV('ARMF', 88)))
lean = sample('lean', 48)
T_LEAN = ENV('LEAN', 0.5)
for k in base:
    l1, q1, s1 = base[k].decompose()
    l2, q2, s2 = lean[k].decompose()
    t = T_LEAN
    if k.endswith('N') or k[:-1].endswith('N') or k == 'cigar':
        t = 0.0  # his right arm keeps the cigar at his face
    base[k] = Matrix.LocRotScale(l1.lerp(l2, t), q1.slerp(q2, t), s1.lerp(s2, t))
rig.animation_data.action = None
for pb in rig.pose.bones:
    pb.matrix_basis = base[pb.name]
bpy.context.view_layer.update()


def rot_local(name, deg):
    pb = rig.pose.bones[name]
    loc, q, s = pb.matrix_basis.decompose()
    pb.matrix_basis = Matrix.LocRotScale(loc, q @ Euler([math.radians(v) for v in deg]).to_quaternion(), s)
    bpy.context.view_layer.update()


def face_to(name, target, down=0.0, roll=0.0, forward=Vector((0, -1, 0)), up=Vector((0, 0, 1))):
    """turn a bone (armature space) so that what faced `forward` in the rest pose faces `target`, tipped `down`
    degrees below it and rolled `roll` degrees"""
    pb = rig.pose.bones[name]
    M = rig.matrix_world.inverted()
    h = pb.matrix.translation.copy()
    f = ((M @ target) - h).normalized()
    side = f.cross(Vector((0, 0, 1))).normalized()
    f = Quaternion(side, math.radians(-down)) @ f
    u = (up - f * up.dot(f)).normalized()
    u = Quaternion(f, math.radians(roll)) @ u
    # the rest frame: forward, up; the wanted frame: f, u
    R0 = Matrix((forward.cross(up), -forward, up)).transposed()   # columns: x, y, z of the rest frame (y = back)
    R1 = Matrix((f.cross(u), -f, u)).transposed()
    rest = pb.bone.matrix_local.to_3x3()
    rot = R1 @ R0.inverted() @ rest
    pb.matrix = Matrix.Translation(h) @ rot.to_4x4()
    bpy.context.view_layer.update()


rot_local('chest', (ENV('CHEST', -6), 0, 0))
# the cigar hand swung out from his chest toward his shoulder (camera left), so it does not hide his tie
rot_local('upperarmN', (ENV('ARM_X', 0), ENV('ARM_Y', 30), ENV('ARM_ABD', 0)))
rot_local('forearmN', (ENV('FORE_X', 0), ENV('FORE_Y', 0), ENV('FORE_Z', 0)))
face_to('head', GAZE_AT, down=ENV('HEAD_DOWN', 9), roll=ENV('HEAD_ROLL', -5))
JAW = ENV('JAW', 24)
rot_local('jaw', (JAW, 0, 0))
for side in 'PN':
    pb = rig.pose.bones['eye' + side]
    rest = pb.bone.matrix_local.to_3x3()
    h = pb.matrix.translation.copy()
    d = ((rig.matrix_world.inverted() @ GAZE_AT) - h).normalized()
    pb.matrix = Matrix.Translation(h) @ (Vector((0, -1, 0)).rotation_difference(d).to_matrix() @ rest).to_4x4()
    bpy.context.view_layer.update()


def bone_world(name, tail=False):
    pb = rig.pose.bones[name]
    return rig.matrix_world @ (pb.tail if tail else pb.head)


HEAD_M = rig.matrix_world @ rig.pose.bones['head'].matrix
EYE = {s: bone_world('eye' + s) for s in 'PN'}
for k in ('head', 'jaw', 'eyeP', 'eyeN', 'cigar', 'handN', 'handP', 'chest'):
    print('POSE', k, tuple(round(v, 3) for v in bone_world(k)), tuple(round(v, 3) for v in bone_world(k, True)))

if SHOT == 'pose':
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'TEXTURE'
    bpy.ops.mesh.primitive_plane_add(size=3, location=(0, -0.6, 0.97))
    scene.render.filepath = os.path.join(OUTD, os.environ.get('OUTNAME', 'pose') + '.png')
    bpy.ops.render.render(write_still=True)
    raise SystemExit(0)

# =====================================================================================================================
# MATERIALS
# =====================================================================================================================
def bone_material(name, skull=False):
    m, nt, g, b, out = new_mat(name)
    tc = g.n('ShaderNodeTexCoord')
    P = tc.outputs['Object']
    mott = g.noise(P, 45.0, 6.0, 0.6)
    stain = g.noise(P, 14.0, 8.0, 0.62)
    pores = g.noise(P, 1100.0, 3.0, 0.6)
    # hairline cracks: the edges of large cells, wandering (the cells warped by a noise), only here and there
    Pc = g.vmath('ADD', P, g.vmath('SCALE', g.vmath('SUBTRACT', g.noise(P, 30.0, 3.0, 0.5, out='Color'), (0.5, 0.5, 0.5)),
                                   scale=0.02))
    vor = g.n('ShaderNodeTexVoronoi', Scale=55.0)
    g.put(vor.inputs['Vector'], Pc)
    vor.feature = 'DISTANCE_TO_EDGE'
    cracks = g.math('SUBTRACT', 1.0, g.smooth(0.0, 0.018, vor.outputs['Distance']))
    crack_mask = g.smooth(0.48, 0.62, g.noise(P, 9.0, 3.0, 0.5))
    cracks = g.math('MULTIPLY', cracks, crack_mask)
    grime = g.smooth(0.50, 0.66, g.noise(P, 26.0, 7.0, 0.65))
    ao = g.n('ShaderNodeAmbientOcclusion', Distance=0.03)
    ao.samples = 16
    geo = g.n('ShaderNodeNewGeometry')
    # old ivory: pale where it bulges, brown-grey in its hollows and the seams, tea stains, a speckle of pores
    ivory = g.mix(mott, (0.44, 0.37, 0.26, 1), (0.66, 0.59, 0.46, 1))
    ivory = g.mix(g.smooth(0.42, 0.72, stain), ivory, (0.33, 0.24, 0.13, 1))
    ivory = g.mix(g.math('MULTIPLY', grime, 0.7), ivory, (0.22, 0.15, 0.08, 1))
    ivory = g.mix(g.math('MULTIPLY', g.smooth(0.55, 0.75, pores), 0.5), ivory, (0.25, 0.19, 0.12, 1))
    dirt = g.math('POWER', g.math('SUBTRACT', 1.0, ao.outputs['AO']), 0.6)
    dirt = g.math('ADD', dirt, g.math('MULTIPLY', g.smooth(0.52, 0.40, geo.outputs['Pointiness']), 0.8), clamp=True)
    col_ = g.mix(dirt, ivory, (0.09, 0.06, 0.035, 1))
    col_ = g.mix(g.math('MULTIPLY', cracks, 0.85), col_, (0.07, 0.05, 0.03, 1))
    g.put(b.inputs['Base Color'], col_)
    g.put(b.inputs['Roughness'], g.math('ADD', 0.38, g.math('MULTIPLY', g.math('ADD', stain, grime), 0.22)))
    b.inputs['Specular IOR Level'].default_value = 0.45
    b.inputs['Subsurface Weight'].default_value = 0.12
    b.inputs['Subsurface Radius'].default_value = (1.0, 0.45, 0.25)
    b.inputs['Subsurface Scale'].default_value = 0.004
    h = g.math('ADD', g.math('MULTIPLY', pores, 0.5), g.math('MULTIPLY', cracks, -1.0))
    h = g.math('ADD', h, g.math('MULTIPLY', mott, 0.5))
    bump = g.n('ShaderNodeBump', Strength=ENV('BONE_BUMP', 0.6), Distance=0.0006)
    g.put(bump.inputs['Height'], h)
    g.put(b.inputs['Normal'], bump.outputs['Normal'])
    return m


BONE = bone_material('PosterBone')
SKULL = bone_material('PosterSkull', skull=True)
for n in ('bones', 'skull', 'pharynx'):
    if n in OB:
        OB[n].data.materials.clear()
        OB[n].data.materials.append(SKULL if n == 'skull' else BONE)
m, nt, g, b, out = new_mat('Gullet')
b.inputs['Base Color'].default_value = (0.004, 0.002, 0.001, 1)
b.inputs['Roughness'].default_value = 0.9
if 'pharynx' in OB:
    OB['pharynx'].data.materials[0] = m


# --- the suit: each face told by the baked picture: dark wool, the shirt, the red tie ---------------------------------
def suit_materials():
    o = OB['suit']
    img = next(n.image for n in o.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE')
    px = np.array(img.pixels[:], dtype=np.float32).reshape(img.size[1], img.size[0], 4)
    H_, W_ = px.shape[:2]
    me = o.data
    uv = me.uv_layers[0].data
    wool, shirt, tie = new_mat('Wool'), new_mat('Shirt'), new_mat('Tie')

    m, nt, g, b, out = wool
    tc = g.n('ShaderNodeTexCoord')
    P = tc.outputs['Generated']
    # Generated is the body at rest (0..1 over his bounds): vertical chalk stripes every 1.4 cm across x
    x, y, z = g.sep(tc.outputs['Object'])
    gx, gy, gz = g.sep(P)
    xr = g.math('MULTIPLY', gx, 0.67 / 0.0135)
    stripe = g.math('ABSOLUTE', g.math('SUBTRACT', g.math('FRACT', xr), 0.5))
    stripe = g.smooth(0.47, 0.495, stripe)
    heather = g.noise(P, 900.0, 2.0, 0.5)
    tw = g.math('SINE', g.math('MULTIPLY', g.math('ADD', g.math('MULTIPLY', gx, 0.67), g.math('MULTIPLY', gz, 0.81)), 2600.0))
    woolc = g.mix(heather, (0.006, 0.006, 0.008, 1), (0.014, 0.014, 0.018, 1))
    woolc = g.mix(g.math('MULTIPLY', stripe, 0.5), woolc, (0.16, 0.16, 0.17, 1))
    g.put(b.inputs['Base Color'], woolc)
    b.inputs['Roughness'].default_value = 0.62
    b.inputs['Specular IOR Level'].default_value = 0.3
    b.inputs['Sheen Weight'].default_value = 0.15
    b.inputs['Sheen Roughness'].default_value = 0.35
    b.inputs['Sheen Tint'].default_value = (0.75, 0.78, 0.9, 1)
    bump = g.n('ShaderNodeBump', Strength=0.12, Distance=0.0003)
    g.put(bump.inputs['Height'], g.math('ADD', tw, g.math('MULTIPLY', heather, 2.0)))
    g.put(b.inputs['Normal'], bump.outputs['Normal'])

    m, nt, g, b, out = shirt
    tc = g.n('ShaderNodeTexCoord')
    hz = g.noise(tc.outputs['Object'], 700.0, 2.0, 0.5)
    g.put(b.inputs['Base Color'], g.mix(hz, (0.42, 0.41, 0.38, 1), (0.50, 0.49, 0.45, 1)))
    b.inputs['Roughness'].default_value = 0.7
    b.inputs['Subsurface Weight'].default_value = 0.1
    b.inputs['Subsurface Scale'].default_value = 0.002

    m, nt, g, b, out = tie
    tc = g.n('ShaderNodeTexCoord')
    gx, gy, gz = g.sep(tc.outputs['Object'])
    rep = g.math('LESS_THAN', g.math('FRACT', g.math('MULTIPLY', g.math('ADD', gx, gz), 1 / 0.012)), 0.16)
    g.put(b.inputs['Base Color'], g.mix(rep, (0.70, 0.012, 0.014, 1), (0.95, 0.040, 0.030, 1)))
    b.inputs['Roughness'].default_value = 0.32
    b.inputs['Sheen Weight'].default_value = 0.4
    b.inputs['Coat Weight'].default_value = 0.15

    me.materials.clear()
    for mm in (wool, shirt, tie):
        me.materials.append(mm[0])
    for p in me.polygons:
        u = sum(uv[li].uv.x for li in p.loop_indices) / p.loop_total
        v = sum(uv[li].uv.y for li in p.loop_indices) / p.loop_total
        c = px[min(H_ - 1, int(v * H_)), min(W_ - 1, int(u * W_))][:3]
        if c[0] > 0.15 and c[0] > 2.0 * c[1]:
            p.material_index = 2
        elif c.max() > 0.42 or (c.max() > 0.2 and c.min() > 0.8 * c.max()):
            p.material_index = 1
        else:
            p.material_index = 0


suit_materials()
if 'cuffs' in OB:
    OB['cuffs'].data.materials.clear()
    OB['cuffs'].data.materials.append(bpy.data.materials['Shirt'])


# --- the eyes: the model's own vein and iris pictures, re-lit, the iris hot ------------------------------------------
def eye_materials():
    o = OB['eyeballs']
    for mm in o.data.materials:
        nt = mm.node_tree
        b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        tex = next(n for n in nt.nodes if n.type == 'TEX_IMAGE')
        g = G(nt)
        for l in list(b.inputs['Base Color'].links):
            nt.links.remove(l)
        for k in ('Emission Color',):
            for l in list(b.inputs[k].links):
                nt.links.remove(l)
        b.inputs['Emission Strength'].default_value = 0.0
        if mm.name.startswith('EyeSclera'):
            # the baked sclera: bloodshot veins on a dirty white; brightened, its painted light flattened
            c = g.n('ShaderNodeHueSaturation', Saturation=1.25, Value=2.2)
            g.put(c.inputs['Color'], tex.outputs['Color'])
            g.put(b.inputs['Base Color'], g.mix(0.25, c.outputs['Color'], (0.55, 0.42, 0.33, 1), 'MULTIPLY'))
            b.inputs['Roughness'].default_value = 0.12
            b.inputs['Coat Weight'].default_value = 1.0
            b.inputs['Coat Roughness'].default_value = 0.02
            b.inputs['Subsurface Weight'].default_value = 0.2
            b.inputs['Subsurface Scale'].default_value = 0.003
            b.inputs['Subsurface Radius'].default_value = (1.0, 0.3, 0.2)
        else:
            # the iris: a ring of embers round a black pupil
            lum = g.n('ShaderNodeRGBToBW')
            g.put(lum.inputs[0], tex.outputs['Color'])
            hot = g.ramp(lum.outputs[0], [(0.0, (0.0, 0.0, 0.0)), (0.12, (0.35, 0.05, 0.0)), (0.3, (1.0, 0.35, 0.04)),
                                          (0.6, (1.0, 0.75, 0.3))])
            g.put(b.inputs['Base Color'], g.mix(0.5, hot, (0.02, 0.01, 0.0, 1), 'MULTIPLY'))
            g.put(b.inputs['Emission Color'], hot)
            b.inputs['Emission Strength'].default_value = ENV('IRIS', 12.0)
            b.inputs['Roughness'].default_value = 0.1
            b.inputs['Coat Weight'].default_value = 1.0
            b.inputs['Coat Roughness'].default_value = 0.02


eye_materials()


# --- the cigar: its own picture, the coal lit from inside ------------------------------------------------------------
def cigar_material():
    o = OB['cigarHeld']
    mm = o.data.materials[0]
    nt = mm.node_tree
    g = G(nt)
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    tex = next(n for n in nt.nodes if n.type == 'TEX_IMAGE')
    for k in ('Base Color', 'Emission Color', 'Alpha'):
        for l in list(b.inputs[k].links):
            nt.links.remove(l)
    hsv = g.n('ShaderNodeSeparateColor')
    hsv.mode = 'HSV'
    g.put(hsv.inputs[0], tex.outputs['Color'])
    leaf = g.n('ShaderNodeHueSaturation', Value=0.55, Saturation=0.9)
    g.put(leaf.inputs['Color'], tex.outputs['Color'])
    Po = g.n('ShaderNodeTexCoord').outputs['Object']
    # the lit end, drawn by where it is: `along` = how far back from the coal's face, along the cigar
    along = g.vmath('DOT_PRODUCT', g.vmath('SUBTRACT', Po, tuple(COAL)), tuple(COAL_AX))
    ember = g.noise(Po, 1400.0, 5.0, 0.65)
    cracks = g.n('ShaderNodeTexVoronoi', Scale=900.0)
    cracks.feature = 'DISTANCE_TO_EDGE'
    g.put(cracks.inputs['Vector'], Po)
    hot = g.smooth(0.0035, 0.0, along)                       # the glowing face and its rim
    ash = g.math('MULTIPLY', g.smooth(0.012, 0.004, along), g.math('SUBTRACT', 1.0, hot))   # the grey ash behind it
    glow_in_cracks = g.math('MULTIPLY', ash, g.smooth(0.08, 0.0, cracks.outputs['Distance']))
    base = g.mix(ash, leaf.outputs['Color'], (0.13, 0.12, 0.11, 1))
    base = g.mix(hot, base, (0.04, 0.01, 0.0, 1))
    g.put(b.inputs['Base Color'], base)
    heat = g.math('ADD', g.math('MULTIPLY', hot, g.math('ADD', 0.35, ember)), g.math('MULTIPLY', glow_in_cracks, 0.5))
    g.put(b.inputs['Emission Color'], g.ramp(heat, [(0.0, (0, 0, 0)), (0.2, (0.5, 0.03, 0.0)), (0.5, (1.0, 0.22, 0.01)),
                                                   (0.8, (1.0, 0.55, 0.1)), (1.0, (1.0, 0.85, 0.5))]))
    b.inputs['Emission Strength'].default_value = ENV('COAL', 30.0)
    b.inputs['Roughness'].default_value = 0.6
    mm.surface_render_method = 'DITHERED'


for o in OB.values():
    if o.type == 'MESH':
        for mm in o.data.materials:
            if mm and hasattr(mm, 'surface_render_method'):
                mm.surface_render_method = 'DITHERED'
                mm.use_transparency_overlap = False

# where the coal is: the cigar bone's end away from his fingers
CIGAR_A, CIGAR_B = bone_world('cigar'), bone_world('cigar', True)
cg = OB['cigarHeld']
# the coal: the mesh's vertex farthest along the cigar's axis toward its lit end (found from the deformed mesh)
dg = bpy.context.evaluated_depsgraph_get()
ce = cg.evaluated_get(dg)
vs = [ce.matrix_world @ v.co for v in ce.to_mesh().vertices]
ce.to_mesh_clear()
ax = (CIGAR_B - CIGAR_A).normalized()
lo = min(vs, key=lambda v: v.dot(ax))
hi = max(vs, key=lambda v: v.dot(ax))
print('CIGAR ends', tuple(round(v, 3) for v in lo), tuple(round(v, 3) for v in hi))
# the lit end is the one away from his fingers (the bone runs from the fingers toward it... the far end is `lo` here,
# the end nearer the lens; COAL_HI=1 takes the other)
_lit_sign = 1 if os.environ.get('COAL_HI') else -1
_ext = (max if _lit_sign > 0 else min)(v.dot(ax) for v in vs)
_face = [v for v in vs if abs(v.dot(ax) - _ext) < 0.0025]
COAL = sum(_face, Vector()) / len(_face)
COAL_AX = -ax * _lit_sign      # from the coal's face back along the cigar
# (the cigar's object sits on the rig at the origin: its object space is the world)
cigar_material()

# =====================================================================================================================
# THE SET: the desk's top, the banker's lamp, the night window far behind
# =====================================================================================================================
DESK_Z = 0.97


def import_set(name):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'assets', 'models', name))
    new = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new('root-' + name, None)
    col.objects.link(root)
    for o in new:
        if o.parent is None:
            o.parent = root
    # set metres -> his metres: the set is 20 times his size, its y from the player toward him (stage.py)
    root.scale = (1 / 20,) * 3
    root.location = (0, -13.0 / 20, DESK_Z)
    return new


desk = import_set('set-desk.glb')
lampo = import_set('set-lamp.glb')

m, nt, g, b, out = new_mat('Mahogany')
tc = g.n('ShaderNodeTexCoord')
P = tc.outputs['Object']
wv = g.n('ShaderNodeTexWave', Scale=6.0, Distortion=9.0, Detail=6.0, **{'Detail Scale': 1.5})
wv.bands_direction = 'X'
g.put(wv.inputs['Vector'], g.vmath('MULTIPLY', P, (0.05, 1.0, 1.0)))
fine = g.noise(g.vmath('MULTIPLY', P, (0.2, 8.0, 8.0)), 6.0, 8.0, 0.7)
wood = g.mix(g.math('MULTIPLY', wv.outputs['Fac'], fine), (0.035, 0.012, 0.006, 1), (0.16, 0.06, 0.025, 1))
g.put(b.inputs['Base Color'], wood)
b.inputs['Roughness'].default_value = 0.22
b.inputs['Coat Weight'].default_value = 0.7
b.inputs['Coat Roughness'].default_value = 0.05
for o in desk:
    if o.type == 'MESH':
        o.data.materials.clear()
        o.data.materials.append(m)


def relit(o, value=0.6):
    """a set piece's baked picture used as its colour, darkened (its painted light is mostly gone in the dark)"""
    for mm in o.data.materials:
        nt = mm.node_tree
        b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        tex = next((n for n in nt.nodes if n.type == 'TEX_IMAGE'), None)
        if tex is None:
            continue
        for k in ('Emission Color',):
            for l in list(b.inputs[k].links):
                nt.links.remove(l)
        b.inputs['Emission Strength'].default_value = 0
        hs = nt.nodes.new('ShaderNodeHueSaturation')
        hs.inputs['Value'].default_value = value
        nt.links.new(tex.outputs['Color'], hs.inputs['Color'])
        nt.links.new(hs.outputs['Color'], b.inputs['Base Color'])


for o in lampo:
    if o.type == 'MESH':
        relit(o, 0.8)
        o.hide_render = not ENV('SHOW_LAMP', 0)

# the dark behind him: a wall far back where the lamp's spill dies, a dull warm glow round his head and shoulders so
# his outline stands off the black (the night window of the game read as stray specks at this size: left out)
me = bpy.data.meshes.new('wall')
me.from_pydata([(-4, 0, -1), (4, 0, -1), (4, 0, 4), (-4, 0, 4)], [], [(0, 1, 2, 3)])
wall = bpy.data.objects.new('wall', me)
col.objects.link(wall)
wall.location = (0, ENV('WALL_Y', 2.2), 0)
m, nt, g, b, out = new_mat('WallGlow')
P = obj_coord(g, wall)
# (centred where his head falls on the wall, seen from the lens)
_h = bone_world('head') + Vector((ENV('GLOW_X', 0.0), 0, ENV('GLOW_Z', -0.05)))
c = CAM_LOC + (_h - CAM_LOC) * ((wall.location.y - CAM_LOC.y) / (_h.y - CAM_LOC.y))
d = g.vmath('DISTANCE', g.vmath('MULTIPLY', P, (1.0, 0.0, 1.25)), (c.x, 0.0, c.z * 1.25))
glow = g.math('POWER', g.math('SUBTRACT', 1.0, g.math('DIVIDE', d, ENV('GLOW_R', 1.3)), clamp=True), 2.2)
grain_ = g.noise(P, 4.0, 5.0, 0.6)
glow = g.math('MULTIPLY', glow, g.math('ADD', 0.7, g.math('MULTIPLY', grain_, 0.6)))
em = g.n('ShaderNodeEmission')
g.put(em.inputs['Color'], g.mix(glow, (0.0, 0.0, 0.0, 1), (0.55, 0.20, 0.07, 1)))
g.put(em.inputs['Strength'], g.math('MULTIPLY', glow, ENV('WALL_GLOW', 0.5)))
nt.links.new(em.outputs[0], out.inputs['Surface'])
me.materials.append(m)
wall.visible_shadow = False
wall.visible_diffuse = False
wall.visible_glossy = False


# =====================================================================================================================
# LIGHT
# =====================================================================================================================
def light(kind, loc, power, color, size=0.05, aim=None, spot=None, name=None):
    L = bpy.data.lights.new(name or kind, kind)
    L.energy = power
    L.color = color
    if kind == 'AREA':
        L.shape = 'DISK'
        L.size = size
    else:
        L.shadow_soft_size = size
    if spot:
        L.spot_size = math.radians(spot)
        L.spot_blend = 0.6
    o = bpy.data.objects.new(name or kind, L)
    if kind == 'POINT' and not os.environ.get('LIGHTS_SEEN'):
        o.visible_camera = False      # (a light is a source, never a ball seen by the lens)
    col.objects.link(o)
    o.location = loc
    if aim is not None:
        o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o


HEAD = bone_world('head')
FACE = (EYE['P'] + EYE['N']) / 2
LAMP = (1.0, 0.62, 0.30)
FIRE = (1.0, 0.40, 0.08)
RIM = (0.42, 0.56, 1.0)
K = ENV('KEY', 1.3)
# the key: the banker's lamp, low at his right (camera left), throwing warm light up into his face
light('SPOT', (-0.78, -0.72, 1.10), 16.0 * K, LAMP, 0.10, aim=FACE + Vector((0.03, 0, -0.02)), spot=ENV('KEY_CONE', 34),
      name='key')
# a hot orange edge from behind his left (camera right): the fire's colour carving the skull's far side
light('SPOT', (0.55, 0.05, 1.62), 22.0 * ENV('HOTRIM', 1.0), (1.0, 0.38, 0.10), 0.05, aim=HEAD + Vector((0.02, -0.06, 0.02)),
      spot=20, name='hotRim')
# the desk's own glow under his chin (the lamp's pool bouncing up), faint
light('SPOT', (-0.15, -0.80, DESK_Z + 0.01), 3.0 * ENV('BOUNCE', 1.0), (1.0, 0.5, 0.22), 0.15, aim=FACE, spot=30,
      name='bounce')
# the rims: cold moonlight from the window behind, one either side, skimming his skull and shoulders
light('SPOT', (0.75, 0.55, 1.95), 60.0 * ENV('RIMS', 1.0), RIM, 0.08, aim=HEAD + Vector((0, 0, 0.05)), spot=30, name='rimL')
light('SPOT', (-0.80, 0.45, 1.85), 45.0 * ENV('RIMS', 1.0), RIM, 0.08, aim=HEAD + Vector((0, 0, 0.0)), spot=30, name='rimR')
# the same moonlight wider and lower, to draw his shoulders and sleeves out of the black
CHEST = bone_world('chest', True)
light('SPOT', (0.95, 0.75, 1.75), 160.0 * ENV('SHOULDERS', 1.0), RIM, 0.15, aim=CHEST + Vector((0.15, 0, -0.1)), spot=40,
      name='rimShoulderL')
light('SPOT', (-1.0, 0.65, 1.70), 130.0 * ENV('SHOULDERS', 1.0), RIM, 0.15, aim=CHEST + Vector((-0.15, 0, -0.1)), spot=40,
      name='rimShoulderR')
# his left arm (the lens's right, leaving the frame): a cold edge from behind along the shoulder and the sleeve, and a
# faint warm touch from the front on the forearm so the pinstripes and the cuff show
ARM_P = (bone_world('forearmP') + bone_world('handP')) / 2
light('SPOT', (1.05, 0.35, 1.30), 90.0 * ENV('ARMRIM', 1.0), RIM, 0.12, aim=ARM_P + Vector((0, 0.05, 0.05)), spot=40,
      name='rimArm')
light('SPOT', (0.75, -0.95, 1.02), 6.0 * ENV('ARMFILL', 1.0), LAMP, 0.15, aim=ARM_P, spot=30, name='fillArm')
# the lamp's spill on his chest: the lapels, the shirt and the red tie under his chin, so the torso reads
NECK = bone_world('neck')
light('SPOT', (-0.55, -0.95, 1.08), 24.0 * ENV('CHESTLIGHT', 1.0), LAMP, 0.12,
      aim=NECK + Vector((0.0, -0.06, -0.14)), spot=ENV('CHEST_CONE', 34), name='chestKey')
# a narrow touch on the tie itself: the one red on his front
light('SPOT', (-0.35, -1.0, 1.10), 12.0 * ENV('TIELIGHT', 1.0), LAMP, 0.05, aim=NECK + Vector((0.0, -0.08, -0.20)), spot=12,
      name='tieKey')
# a warm top kick so the crown is not lost
light('SPOT', (0.1, -0.1, 2.4), 3.0 * ENV('TOP', 1.0), (1.0, 0.75, 0.5), 0.2, aim=HEAD, spot=25, name='top')
# the fire in his eyes lights the orbits, the brow and the cheekbones from inside
for s in 'PN':
    e = EYE[s]
    fwd = (GAZE_AT - e).normalized()
    light('POINT', e + fwd * 0.012 + Vector((0, 0, 0.006)), 0.9 * ENV('FIRELIGHT', 1.0), FIRE, 0.012, name='fire' + s)
    # the flames' own light on the brow and the temples round them: from their roots, just in front of the bone
    fb = bone_world('fire' + s)
    light('POINT', fb + fwd * 0.02 + Vector((0, 0, 0.05)), 0.6 * ENV('BROWLIGHT', 1.0), (1.0, 0.45, 0.12), 0.012,
          name='brow' + s)
light('POINT', FACE + (GAZE_AT - FACE).normalized() * 0.05 + Vector((0, 0, 0.03)), 1.2 * ENV('FIRELIGHT', 1.0), FIRE, 0.03, name='fireFront')
# the coal
light('POINT', COAL, 0.25 * ENV('COALLIGHT', 1.0), (1.0, 0.32, 0.06), 0.006, name='coal')

w = bpy.data.worlds.new('night')
w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.002, 0.0025, 0.004, 1)
w.node_tree.nodes['Background'].inputs[1].default_value = 1.0
scene.world = w


# =====================================================================================================================
# VOLUMES: the fire in his eyes, the smoke out of his teeth and off the cigar
# =====================================================================================================================
def domain(name, center, size, rot=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    if rot is not None:
        o.rotation_euler = rot
    # (no shadows from the volumes: the smoke must not grey out his face where it crosses the lamp's light)
    o.visible_shadow = False
    return o


def empty(name, loc, rot_matrix=None):
    e = bpy.data.objects.new(name, None)
    col.objects.link(e)
    e.location = loc
    if rot_matrix is not None:
        e.rotation_euler = rot_matrix.to_euler()
    return e


# --- the eye fire ----------------------------------------------------------------------------------------------------
# Each eye's frame: x across his face, y back into his head, z up his face. The fire is a ring of flame round the
# eyeball (the socket's rim) whose upper half streams upward in licking tongues, hottest at the rim.


def eye_fire(side):
    e = bone_world('fire' + side)   # the game's own fire anchor: the socket's mouth, in front of the eyeball
    fwd = (GAZE_AT - e).normalized()
    up = Vector((0, 0, 1))
    up = (up - fwd * up.dot(fwd)).normalized()
    R = Matrix((up.cross(fwd), -fwd, up)).transposed()   # x, y (back into the head), z: a right-handed frame
    E = empty('fireframe' + side, e, R)
    dom = domain('fire' + side, e + up * 0.055 + fwd * 0.03, (0.07, 0.11, 0.16))
    dom.rotation_euler = R.to_euler()
    m = bpy.data.materials.new('Fire' + side)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(nt.nodes['Principled BSDF'])
    g = G(nt)
    out = nt.nodes['Material Output']
    P = obj_coord(g, E)
    seed = 3.1 if side == 'P' else 7.7
    x, y, z = g.sep(P)
    zp = g.math('MAXIMUM', z, 0.0)
    # turbulence: noise stretched along z (flames are tall), stronger as the flame rises
    Pn = g.comb(g.math('MULTIPLY', x, 1.0), g.math('MULTIPLY', y, 1.0), g.math('ADD', g.math('MULTIPLY', z, 0.45), seed))
    n1 = g.noise(Pn, 55.0, 6.0, 0.62, out='Color')
    warp = g.vmath('SUBTRACT', n1, (0.5, 0.5, 0.5))
    amp = g.math('ADD', 0.006, g.math('MULTIPLY', zp, 0.32))
    Pw = g.vmath('ADD', P, g.vmath('SCALE', warp, scale=amp))
    wx, wy, wz = g.sep(Pw)
    # the ring: radius RR round the eyeball, its upper half pulled upward (z squeezed)
    RR = ENV('RING', 0.0175)
    zs = g.math('MULTIPLY', wz, g.math('ADD', 0.28, g.math('MULTIPLY', g.math('LESS_THAN', wz, 0.0), 0.9)))
    rho = g.math('SQRT', g.math('ADD', g.math('MULTIPLY', wx, wx), g.math('MULTIPLY', zs, zs)))
    dr = g.math('SUBTRACT', rho, RR)
    # the ring sits at the socket's rim, in front of the eyeball (forward is -y)
    dy = g.math('MULTIPLY', g.math('ADD', wy, ENV('RING_FWD', 0.0)), 1.3)
    d = g.math('SQRT', g.math('ADD', g.math('MULTIPLY', dr, dr), g.math('MULTIPLY', dy, dy)))
    TH = ENV('FLAME_TH', 0.0075)
    core = g.math('SUBTRACT', 1.0, g.math('DIVIDE', d, TH), clamp=True)
    ring = g.math('MULTIPLY', core, g.math('ADD', 0.30, g.math('MULTIPLY', g.noise(Pw, 160.0, 3.0, 0.5), ENV('RING_HOT', 0.85))))
    # the flames proper: a sheet of fire rising off the socket's upper rim, narrowing as it climbs, cut into tongues
    FH = ENV('FLAME_H', 0.17)
    climb = g.math('DIVIDE', g.math('SUBTRACT', wz, RR * ENV('FLAME_START', 0.8)), FH)
    climb_c = g.math('MAXIMUM', climb, 0.0)
    # (narrow at the root on the rim, widest a little above it, tapering to the tips)
    width = g.math('MULTIPLY', RR * ENV('FLAME_W', 1.55), g.math('POWER', g.math('SUBTRACT', 1.0, climb_c, clamp=True), 0.65))
    across = g.math('DIVIDE', g.math('ABSOLUTE', wx), g.math('MAXIMUM', width, 1e-4))
    # (it leans out toward the lens as it rises: the fire pours out of the socket, it does not lick the forehead)
    yc = g.math('ADD', g.math('ADD', wy, ENV('FLAME_OUT', 0.010)), g.math('MULTIPLY', climb_c, ENV('FLAME_LEAN', 0.03)))
    deep = g.math('DIVIDE', g.math('ABSOLUTE', yc), g.math('MAXIMUM', g.math('MULTIPLY', width, 0.8), 1e-4))
    body = g.math('SUBTRACT', 1.0, g.math('ADD', g.math('POWER', across, 2.0), g.math('POWER', deep, 2.0)), clamp=True)
    body = g.math('MULTIPLY', body, g.smooth(-0.04, 0.10, climb))   # starts at the rim, above the eyeball
    tongues = g.noise(g.comb(g.math('MULTIPLY', wx, 1.0), g.math('MULTIPLY', wy, 1.0),
                             g.math('SUBTRACT', g.math('MULTIPLY', wz, 0.30), seed)), ENV('TONGUE_SCALE', 48.0), 5.0, 0.6)
    streaks = g.noise(g.comb(g.math('MULTIPLY', wx, 1.0), g.math('MULTIPLY', wy, 1.0),
                             g.math('SUBTRACT', g.math('MULTIPLY', wz, 0.18), seed * 2)), ENV('STREAK_SCALE', 130.0), 3.0, 0.5)
    tg = g.math('ADD', g.math('MULTIPLY', tongues, 0.6), g.math('MULTIPLY', streaks, 0.4))
    tongues = g.smooth(0.40, 0.56, g.math('SUBTRACT', g.math('ADD', tg, ENV('TONGUE_BIAS', 0.05)),
                                          g.math('MULTIPLY', climb_c, ENV('FLAME_CUT', 0.30))))
    flame = g.math('MULTIPLY', body, tongues)
    # the root: the ring's upper arc burns hottest, white-yellow, where the tongues leave the socket's rim
    upper = g.smooth(0.0, RR * 0.9, wz)
    ring = g.math('MULTIPLY', ring, g.math('ADD', 1.0, g.math('MULTIPLY', upper, ENV('ROOT_HOT', 0.4))))
    f = g.math('MAXIMUM', ring, flame)
    heat = g.smooth(0.08, 0.9, f)
    color = g.ramp(heat, [(0.0, (0.0, 0.0, 0.0)), (0.12, (0.35, 0.015, 0.0)), (0.35, (1.0, 0.10, 0.0)),
                          (0.65, (1.0, 0.33, 0.02)), (0.88, (1.0, 0.62, 0.18)), (1.0, (1.0, 0.88, 0.6))])
    em = nt.nodes.new('ShaderNodeEmission')
    g.put(em.inputs['Color'], color)
    g.put(em.inputs['Strength'], g.math('MULTIPLY', g.math('POWER', heat, 1.6), ENV('FIRE_EM', 800.0)))
    if os.environ.get('FIRE_DEBUG'):
        for l in list(em.inputs['Color'].links):
            nt.links.remove(l)
        em.inputs['Color'].default_value = (0.2, 1.0, 0.2, 1)
        for l in list(em.inputs['Strength'].links):
            nt.links.remove(l)
        g.put(em.inputs['Strength'], 2.0 if os.environ['FIRE_DEBUG'] == 'box' else g.math('MULTIPLY', core, 30.0))
    nt.links.new(em.outputs[0], out.inputs['Volume'])
    dom.data.materials.append(m)
    return dom


PASS = os.environ.get('PASS', '')   # '' all in one; plate / fire / smoke / mask: the separate passes of comp, see below
for s in ('PN' if PASS in ('', 'fire') else ''):
    eye_fire(s)


# --- smoke ------------------------------------------------------------------------------------------------------------
def smoke_volume(name, g, out, dens, color=(0.72, 0.70, 0.67), aniso=0.45):
    pv = g.n('ShaderNodeVolumePrincipled')
    pv.inputs['Color'].default_value = (*color, 1)
    g.put(pv.inputs['Density'], dens)
    pv.inputs['Anisotropy'].default_value = aniso
    pv.inputs['Absorption Color'].default_value = (0.05, 0.045, 0.04, 1)
    g.nt.links.new(pv.outputs[0], out.inputs['Volume'])


def plume(name, origin, height, drift, r0, spread, seed, D, wobble=0.03):
    """a curling ribbon of smoke rising from `origin`: its centre wanders on slow sines, it widens and breaks up
    as it climbs; drift = where its top leans (x, y per unit of height)"""
    E = empty(name + 'frame', origin)
    dom = domain(name, origin + Vector((drift[0] * height / 2, drift[1] * height / 2, height / 2)),
                 (0.35, 0.35, height))
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(nt.nodes['Principled BSDF'])
    g = G(nt)
    out = nt.nodes['Material Output']
    P = obj_coord(g, E)
    x, y, z = g.sep(P)
    zp = g.math('MAXIMUM', z, 0.0)
    n1 = g.noise(g.vmath('ADD', g.vmath('MULTIPLY', P, (1.0, 1.0, 0.6)), (seed, seed, seed)), 9.0, 5.0, 0.6, out='Color')
    warp = g.vmath('SUBTRACT', n1, (0.5, 0.5, 0.5))
    amp = g.math('ADD', 0.002, g.math('MULTIPLY', zp, 0.55))
    Pw = g.vmath('ADD', P, g.vmath('SCALE', warp, scale=amp))
    wx, wy, wz = g.sep(Pw)
    # the path: slow sines that grow with height, plus the drift
    k = g.math('MINIMUM', g.math('MULTIPLY', zp, 6.0), 1.0)
    cx = g.math('ADD', g.math('MULTIPLY', g.math('SINE', g.math('ADD', g.math('MULTIPLY', wz, 14.0), seed)),
                                         g.math('MULTIPLY', k, wobble)), g.math('MULTIPLY', wz, drift[0]))
    cy = g.math('ADD', g.math('MULTIPLY', g.math('COSINE', g.math('ADD', g.math('MULTIPLY', wz, 11.0), seed * 2)),
                                         g.math('MULTIPLY', k, wobble * 0.7)), g.math('MULTIPLY', wz, drift[1]))
    dx = g.math('SUBTRACT', wx, cx)
    dy = g.math('SUBTRACT', wy, cy)
    r = g.math('ADD', r0, g.math('MULTIPLY', zp, spread))
    q = g.math('DIVIDE', g.math('ADD', g.math('MULTIPLY', dx, dx), g.math('MULTIPLY', dy, dy)), g.math('MULTIPLY', r, r))
    shape = g.math('EXPONENT', g.math('MULTIPLY', q, -2.0))
    # breakup: wisps, threads and holes
    br = g.noise(g.vmath('ADD', g.vmath('MULTIPLY', Pw, (1.0, 1.0, 0.5)), (seed * 3, 0, 0)), 40.0, 6.0, 0.62)
    br = g.smooth(0.42, 0.72, br)
    fade_in = g.smooth(0.0, 0.01, z)
    fade_out = g.math('SUBTRACT', 1.0, g.math('DIVIDE', zp, height), clamp=True)
    dens = g.math('MULTIPLY', g.math('MULTIPLY', shape, br), g.math('MULTIPLY', fade_in, g.math('POWER', fade_out, 1.5)))
    # thinner as it spreads
    dens = g.math('MULTIPLY', dens, g.math('DIVIDE', D, g.math('ADD', 1.0, g.math('MULTIPLY', zp, 8.0))))
    smoke_volume(name, g, out, dens)
    dom.data.materials.append(m)
    return dom


def mouth_cloud(name, origin, fwd, D):
    """the smoke rolling out between his teeth as he laughs: billows pushed toward the lens, then rising"""
    up = Vector((0, 0, 1))
    side = up.cross(fwd).normalized()
    R = Matrix((side, -fwd, up)).transposed()
    E = empty(name + 'frame', origin, R)
    dom = domain(name, origin + fwd * 0.15 + up * 0.08, (0.55, 0.55, 0.45))
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(nt.nodes['Principled BSDF'])
    g = G(nt)
    out = nt.nodes['Material Output']
    P = obj_coord(g, E)
    x, y, z = g.sep(P)
    # distance out of the mouth (forward is -y)
    t = g.math('MAXIMUM', g.math('MULTIPLY', y, -1.0), 0.0)
    n1 = g.noise(g.vmath('ADD', P, (1.3, 2.1, 0.7)), 7.0, 5.0, 0.6, out='Color')
    warp = g.vmath('SUBTRACT', n1, (0.5, 0.5, 0.5))
    Pw = g.vmath('ADD', P, g.vmath('SCALE', warp, scale=g.math('ADD', 0.01, g.math('MULTIPLY', t, 0.6))))
    wx, wy, wz = g.sep(Pw)
    # the path: out of the mouth, curling up as it goes (z centre rises with t^2), swelling
    # (and rolling away to his left, the lens's right, so it never veils his eyes)
    # a steady wind from his right: the plume dips a little as it leaves the teeth, then lifts (down, then up)
    cz = g.math('ADD', g.math('MULTIPLY', g.math('MULTIPLY', t, t), ENV('MOUTH_RISE', 1.0)), g.math('MULTIPLY', t, ENV('MOUTH_DIP', -0.12)))
    cx = g.math('MULTIPLY', t, ENV('MOUTH_SIDE', 0.0))
    r = g.math('ADD', 0.010, g.math('MULTIPLY', t, 0.35))
    dz = g.math('SUBTRACT', wz, cz)
    dx = g.math('SUBTRACT', wx, cx)
    q = g.math('DIVIDE', g.math('ADD', g.math('MULTIPLY', dx, dx), g.math('MULTIPLY', dz, dz)), g.math('MULTIPLY', r, r))
    shape = g.math('EXPONENT', g.math('MULTIPLY', q, -1.6))
    reach = g.math('SUBTRACT', 1.0, g.math('DIVIDE', t, ENV('MOUTH_REACH', 0.24)), clamp=True)
    start = g.smooth(-0.016, 0.0, g.math('MULTIPLY', wy, -1.0))   # (it starts inside the mouth, behind the teeth)
    bil = g.noise(g.vmath('MULTIPLY', Pw, (1.0, 1.0, 1.0)), 32.0, 6.0, 0.6)
    bil = g.smooth(0.48, 0.74, bil)
    bil = g.math('ADD', bil, g.math('MULTIPLY', g.math('SUBTRACT', 1.0, bil), g.smooth(0.05, 0.0, t)))   # dense at the lips
    dens = g.math('MULTIPLY', g.math('MULTIPLY', shape, bil), g.math('MULTIPLY', g.math('POWER', reach, 1.2), start))
    dens = g.math('MULTIPLY', dens, g.math('DIVIDE', D, g.math('ADD', 1.0, g.math('MULTIPLY', t, 6.0))))
    # never above his nose: a ceiling over the mouth (the eyes stay clear whatever the wind does)
    dens = g.math('MULTIPLY', dens, g.smooth(ENV('MOUTH_CAP', 0.03), ENV('MOUTH_CAP', 0.03) - 0.012, z))
    smoke_volume(name, g, out, dens, aniso=0.35)
    dom.data.materials.append(m)
    return dom


# the mouth: between the teeth, at their front (found on the posed skull: its most forward point below the nose)
mouth_fwd = (GAZE_AT - FACE).normalized()
mouth_fwd = (mouth_fwd - Vector((0, 0, mouth_fwd.z * 0.6))).normalized()
_sk = OB['skull'].evaluated_get(bpy.context.evaluated_depsgraph_get())
_vs = [OB['skull'].matrix_world @ v.co for v in _sk.to_mesh().vertices]
_sk.to_mesh_clear()
_teeth = [v for v in _vs if abs((v - FACE).dot(mouth_fwd.cross(Vector((0, 0, 1))).normalized())) < 0.015
          and FACE.z - 0.11 < v.z < FACE.z - 0.04]
_front = max(_teeth, key=lambda v: v.dot(mouth_fwd))
MOUTH = Vector((_front.x, _front.y, FACE.z - ENV('MOUTH_DZ', 0.085))) + mouth_fwd * ENV('MOUTH_OUT', 0.006)
# better: between the upper incisors' edge and the lower ones' (the jaw's vertices), a little behind them
_jg = OB['skull'].vertex_groups.get('jaw')
if _jg is not None:
    _isjaw = [any(gr.group == _jg.index and gr.weight > 0.5 for gr in v.groups) for v in OB['skull'].data.vertices]
    _sv = mouth_fwd.cross(Vector((0, 0, 1))).normalized()
    _mid = [(v, j) for v, j in zip(_vs, _isjaw) if abs((v - FACE).dot(_sv)) < 0.012 and FACE.z - 0.16 < v.z < FACE.z - 0.035]
    _up = [v for v, j in _mid if not j]
    _lo = [v for v, j in _mid if j]
    if _up and _lo:
        _fu = max(v.dot(mouth_fwd) for v in _up)
        _fl = max(v.dot(mouth_fwd) for v in _lo)
        _tu = min((v for v in _up if v.dot(mouth_fwd) > _fu - 0.006), key=lambda v: v.z)
        _tl = max((v for v in _lo if v.dot(mouth_fwd) > _fl - 0.006), key=lambda v: v.z)
        MOUTH = _tu - Vector((0, 0, ENV('MOUTH_GAP', 0.09))) - mouth_fwd * ENV('MOUTH_IN', 0.008)
        print('TEETH', tuple(round(v, 3) for v in _tu), tuple(round(v, 3) for v in _tl))
print('MOUTH', tuple(round(v, 3) for v in MOUTH), 'COAL', tuple(round(v, 3) for v in COAL))
if ENV('SMOKE', 1.0) > 0:
    if PASS in ('', 'plate'):
        plume('smokeCigar', COAL, ENV('PLUME_H', 0.55), (-0.16, 0.10), 0.003, 0.09, 1.7, ENV('CIGAR_SMOKE', 500.0), wobble=0.045)
    # (out of the grin toward his left, the lens's right, more across than toward the lens: it stays at his mouth's height)
    _side = Vector((0, 0, 1)).cross(mouth_fwd).normalized()
    _dir = (mouth_fwd * ENV('MOUTH_FWDMIX', 0.25) + _side).normalized()
    if PASS in ('', 'smoke'):
        mouth_cloud('smokeMouth', MOUTH, _dir, ENV('MOUTH_SMOKE', 600.0))
if ENV('HAZE', 0.0) > 0:
    # a slow haze hanging behind him, catching the rims
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.6, 1.6))
    hz = bpy.context.active_object
    hz.scale = (3.0, 1.6, 2.0)
    m = bpy.data.materials.new('Haze')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(nt.nodes['Principled BSDF'])
    g = G(nt)
    tc = g.n('ShaderNodeTexCoord')
    hn = g.noise(tc.outputs['Object'], 3.0, 4.0, 0.6)
    smoke_volume('Haze', g, nt.nodes['Material Output'], g.math('MULTIPLY', g.smooth(0.4, 0.75, hn), ENV('HAZE', 0.6)),
                 color=(0.6, 0.62, 0.66), aniso=0.6)
    hz.data.materials.append(m)

# =====================================================================================================================
# RENDER
# =====================================================================================================================
use_gpu()
cy = scene.cycles
cy.samples = SAMPLES
cy.use_adaptive_sampling = True
cy.adaptive_threshold = 0.01
cy.use_denoising = True
cy.denoiser = 'OPENIMAGEDENOISE'
cy.max_bounces = 8
cy.diffuse_bounces = 3
cy.glossy_bounces = 3
cy.transmission_bounces = 4
cy.volume_bounces = 1
cy.transparent_max_bounces = 16
cy.sample_clamp_indirect = 6.0
cy.volume_step_rate = ENV('VSTEP', 1.0)
cy.volume_preview_step_rate = 1.0
cy.volume_max_steps = int(ENV('VMAX', 384))
cy.adaptive_threshold = ENV('ADAPT', 0.01)
if os.environ.get('CROP'):
    # a border render of part of the frame (x0,x1,y0,y1 as fractions, y up), for quick looks at the face
    x0, x1, y0, y1 = [float(v) for v in os.environ['CROP'].split(',')]
    scene.render.use_border = True
    scene.render.use_crop_to_border = True
    scene.render.border_min_x, scene.render.border_max_x = x0, x1
    scene.render.border_min_y, scene.render.border_max_y = y0, y1
cam.data.dof.use_dof = True
cam.data.dof.focus_distance = (FACE - CAM_LOC).length
cam.data.dof.aperture_fstop = ENV('FSTOP', FSTOP)
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = os.environ.get('LOOK', 'AgX - Punchy')
scene.view_settings.exposure = ENV('EXPOSURE', 0.0)

# bloom on the fire and the coal
scene.use_nodes = True
ct = scene.node_tree
for n in list(ct.nodes):
    ct.nodes.remove(n)
rl = ct.nodes.new('CompositorNodeRLayers')
gl = ct.nodes.new('CompositorNodeGlare')
gl.glare_type = 'BLOOM'
gl.quality = 'HIGH'
if 'Threshold' in gl.inputs:   # (Blender 4.5: the settings are sockets)
    gl.inputs['Threshold'].default_value = ENV('BLOOM_T', 0.8)
    gl.inputs['Strength'].default_value = ENV('BLOOM', 0.07)
    gl.inputs['Size'].default_value = ENV('BLOOM_SIZE', 0.5)
co = ct.nodes.new('CompositorNodeComposite')
ct.links.new(rl.outputs['Image'], gl.inputs['Image'])
ct.links.new(gl.outputs['Image'], co.inputs['Image'])

scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.filepath = os.path.join(OUTD, os.environ.get('OUTNAME', ('pass-' + PASS) if PASS else SHOT) + '.png')

# where his eyes, their sockets' top rims and his mouth fall in the picture (for `comp`'s masks)
from bpy_extras.object_utils import world_to_camera_view
def _px(pt):
    v = world_to_camera_view(scene, cam, pt)
    return [v.x * RES[0], (1 - v.y) * RES[1]]
_sv = (GAZE_AT - FACE).normalized().cross(Vector((0, 0, 1))).normalized()
json.dump({'eyes': [_px(EYE[s]) for s in 'PN'],
           'eye_r': [abs(_px(EYE[s] + _sv * 0.016)[0] - _px(EYE[s])[0]) for s in 'PN'],
           'roots': [_px(bone_world('fire' + s) + Vector((0, 0, 0.016))) for s in 'PN'],
           'mouth': _px(MOUTH), 'nose': _px(FACE + Vector((0, 0, -0.035))), 'size': list(RES)},
          open(os.path.join(OUTD, 'marks.json'), 'w'))

if PASS == 'bills':
    # banknotes fluttering round him, lit by his fire and the lamp (the game's own bill picture, assets/textures/
    # bill.png: its upper half the face of the note); the ones near the lens fall out of focus
    # (softened first, in memory: its printed words must not be read, only the note's look)
    _src = bpy.data.images.load(os.path.join(ROOT, 'assets', 'textures', 'bill.png'))
    _px = np.array(_src.pixels[:], dtype=np.float32).reshape(_src.size[1], _src.size[0], 4)
    for _ in range(int(ENV('BILL_SOFT', 45))):   # a box blur, a few passes
        _px[1:-1, 1:-1, :3] = (_px[:-2, 1:-1, :3] + _px[2:, 1:-1, :3] + _px[1:-1, :-2, :3] + _px[1:-1, 2:, :3] + _px[1:-1, 1:-1, :3]) / 5
    bimg = bpy.data.images.new('billsoft', _src.size[0], _src.size[1], alpha=True)
    bimg.pixels = _px.ravel()
    bm_ = bpy.data.materials.new('Bill')
    bm_.use_nodes = True
    bnt = bm_.node_tree
    bb_ = bnt.nodes['Principled BSDF']
    bt_ = bnt.nodes.new('ShaderNodeTexImage')
    bt_.image = bimg
    bnt.links.new(bt_.outputs['Color'], bb_.inputs['Base Color'])
    bb_.inputs['Roughness'].default_value = 0.55
    bb_.inputs['Subsurface Weight'].default_value = 0.0
    bb_.inputs['Sheen Weight'].default_value = 0.3
    rng_ = np.random.default_rng(int(ENV('BILL_SEED', 7)))
    from bpy_extras.object_utils import world_to_camera_view as _w2c
    face_px = _w2c(scene, cam, FACE)
    placed = []
    tries = 0
    NB = int(ENV('BILLS', 20))
    while len(placed) < NB and tries < 4000:
        tries += 1
        near = len(placed) < int(ENV('BILLS_NEAR', 0))
        if near:   # a few right in front of the lens, at the frame's edges
            p = CAM_LOC + (CAM_AIM - CAM_LOC).normalized() * rng_.uniform(0.22, 0.32) + Vector(
                (rng_.uniform(-0.2, 0.2), 0, rng_.uniform(-0.1, 0.12)))
        else:
            p = Vector((rng_.uniform(-0.6, 0.6), rng_.uniform(-0.7, 0.0), rng_.uniform(1.1, 1.95)))
        v = _w2c(scene, cam, p)
        if not (0.02 < v.x < 0.98 and 0.02 < v.y < 0.98) or v.z < 0.1:
            continue
        if (v.x - face_px.x) ** 2 / 0.16 ** 2 + (v.y - face_px.y - 0.05) ** 2 / 0.3 ** 2 < 1:   # his head stays clear
            continue
        if v.x < 0.47 and 0.38 < v.y < 0.8 and not near:     # the wide poster's title
            continue
        if any((v.x - q.x) ** 2 + (v.y - q.y) ** 2 < 0.012 for q in placed):
            continue
        if (p - FACE).length < 0.25 and p.y > FACE.y - 0.05:
            continue
        placed.append(v)
        me_ = bpy.data.meshes.new('bill')
        W_, H_ = 0.156, 0.066
        verts, faces, uvs = [], [], []
        NX = 8
        for i in range(NX + 1):
            for j in range(2):
                verts.append(((i / NX - 0.5) * W_, 0, (j - 0.5) * H_))
        for i in range(NX):
            faces.append((i * 2, (i + 1) * 2, (i + 1) * 2 + 1, i * 2 + 1))
        me_.from_pydata(verts, [], faces)
        uvl = me_.uv_layers.new()
        for f in me_.polygons:
            for li in f.loop_indices:
                vi = me_.loops[li].vertex_index
                i, j = divmod(vi, 2)
                uvl.data[li].uv = (0.012 + i / NX * 0.976, 0.515 + j * 0.47)
        o = bpy.data.objects.new('bill', me_)
        col.objects.link(o)
        o.location = p
        _face = (CAM_LOC - p).to_track_quat('-Y', 'Z').to_euler()   # its face turned roughly to the lens, then tumbled
        o.rotation_euler = (_face.x + rng_.uniform(-0.7, 0.7), _face.y + rng_.uniform(-0.9, 0.9), _face.z + rng_.uniform(-0.7, 0.7))
        bend = o.modifiers.new('bend', 'SIMPLE_DEFORM')
        bend.deform_method = 'BEND'
        bend.deform_axis = 'Z'
        bend.angle = rng_.uniform(-1.2, 1.2)
        me_.materials.append(bm_)
    print('BILLS', len(placed))
    # lit by his fire more than by the moon: the cold rims down, a warm glow round his head
    for L_ in bpy.data.lights:
        if L_.color[2] > L_.color[0]:
            L_.energy *= 0.25
    light('POINT', FACE + Vector((0, -0.12, 0.05)), 25.0 * ENV('BILL_WARM', 1.0), (1.0, 0.5, 0.15), 0.08, name='billWarm')
    cam.data.dof.aperture_fstop = ENV('BILL_FSTOP', 2.4)
    for o in bpy.data.objects:
        if o.type == 'MESH' and o.name.split('.')[0] != 'bill':
            o.is_holdout = True
    ct.links.new(rl.outputs['Image'], co.inputs['Image'])
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = 'RGBA'

if PASS in ('fire', 'smoke', 'mask'):
    # every surface cut out (it still hides what is behind it): only the pass's own volume, or mask colours, remain
    vols = {o for o in bpy.data.objects if o.name.startswith(('fire', 'smoke')) and o.type == 'MESH'}
    for o in bpy.data.objects:
        if o.type == 'MESH' and o not in vols:
            o.is_holdout = True
    ct.links.new(rl.outputs['Image'], co.inputs['Image'])      # no bloom: `comp` adds a controlled glow
    if PASS == 'fire':
        cam.data.dof.use_dof = False                            # the flames sharp
        scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0.0
    if PASS == 'smoke':
        scene.render.film_transparent = True
        scene.render.image_settings.color_mode = 'RGBA'
    if PASS == 'mask':
        # red = the tie, green = the eyeballs, black = the rest (cut out), with the plate's own focus
        def flat_emit(mat, rgb):
            nt = mat.node_tree
            for n in list(nt.nodes):
                if n.type != 'OUTPUT_MATERIAL':
                    nt.nodes.remove(n)
            e = nt.nodes.new('ShaderNodeEmission')
            e.inputs['Color'].default_value = (*rgb, 1)
            e.inputs['Strength'].default_value = 1.0
            nt.links.new(e.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
        def flat_hold(mat):
            nt = mat.node_tree
            for n in list(nt.nodes):
                if n.type != 'OUTPUT_MATERIAL':
                    nt.nodes.remove(n)
            h = nt.nodes.new('ShaderNodeHoldout')
            nt.links.new(h.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
        OB['suit'].is_holdout = False
        flat_emit(bpy.data.materials['Tie'], (1, 0, 0))
        # (the baked picture marks hardly any of the tie as red: the tie is also found by where it hangs, the
        # narrow strip down the middle of his chest, between the collar and the waistcoat, facing forward)
        sme = OB['suit'].data
        sme.materials.append(bpy.data.materials['Tie'])
        ti = len(sme.materials) - 1
        TX, TZ0, TZ1 = ENV('TIE_X', 0.022), ENV('TIE_Z0', 1.28), ENV('TIE_Z1', 1.52)
        n_tie = 0
        for p_ in sme.polygons:
            c_ = p_.center
            if abs(c_.x) < TX and TZ0 < c_.z < TZ1 and p_.normal.y < -0.3:
                p_.material_index = ti
                n_tie += 1
        print('TIE faces', n_tie)
        flat_hold(bpy.data.materials['Wool'])
        flat_hold(bpy.data.materials['Shirt'])
        OB['eyeballs'].is_holdout = False
        for mm in OB['eyeballs'].data.materials:
            flat_emit(mm, (0, 1, 0))
        scene.view_settings.view_transform = 'Standard'
        scene.view_settings.look = 'None'
        cy.samples = 16
        cy.use_denoising = False
        for o in bpy.data.lights:
            o.energy = 0
if os.environ.get('SAVE_BLEND'):
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, 'poster-' + SHOT + '.blend'))
bpy.ops.render.render(write_still=True)
print('RENDERED', scene.render.filepath)
