# The fight interface's art pipeline (ui2). Flat designs are drawn here, turned into chisel height maps, rendered as
# real material in Blender (tools/blender/ui2_*.py) and finished here (downsampling, bloom, atlases, metrics).
#   python -I tools/ui2_art.py glyphs     lettering atlases (fire brass, lamp brass, hot) + assets/ui/glyphs.json
# The font only lends its outlines to the renders; no font file is shipped. Paths are relative to the project root.
import os, sys, json, math, subprocess
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'ui')
WORK = os.environ.get('UI2_WORK') or os.path.join(ROOT, 'art-src', 'ui2-work')
BLENDER = os.environ.get('BLENDER') or 'blender'  # Blender 4.5; set BLENDER to its executable if it is not on the PATH
# The lettering's outlines: Libre Baskerville Bold by Impallari Type, SIL Open Font License 1.1 (free from Google Fonts,
# fonts.google.com/specimen/Libre+Baskerville, or github.com/impallari/Libre-Baskerville). Point UI2_FONT at your copy
# of LibreBaskerville-Bold.ttf; without it the scripts look in art-src/fonts/.
SERIF = next((p for p in [os.environ.get('UI2_FONT', ''),
                          os.path.join(ROOT, 'art-src', 'fonts', 'LibreBaskerville-Bold.ttf')]
              if p and os.path.exists(p)), None)
if SERIF is None:
    raise SystemExit('Libre Baskerville Bold not found: set UI2_FONT to LibreBaskerville-Bold.ttf (see the comment above)')
os.makedirs(OUT, exist_ok=True)
os.makedirs(WORK, exist_ok=True)


def blender(script, *args):
    if os.environ.get('UI2_SKIP_RENDER'):
        return
    r = subprocess.run([BLENDER, '--background', '--python', os.path.join(ROOT, 'tools', 'blender', script), '--', *args],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    bad = [l for l in r.stdout.splitlines() + r.stderr.splitlines() if 'Error' in l or 'Traceback' in l]
    if bad or r.returncode:
        print('\n'.join(bad[-20:]) or r.stderr[-2000:])
        raise SystemExit('blender failed: ' + script)


def chisel(mask4, depth4):
    """mask at 4x (uint8 0/255) -> RGBA float at 1x of the 4x (caller downsamples): R = V-cut height, A = coverage"""
    d = cv2.distanceTransform((mask4 > 127).astype(np.uint8), cv2.DIST_L2, 5)
    h = np.clip(d / depth4, 0, 1) ** 0.8
    return h


def save_height(path, h4, a4, accent4=None, factor=2):
    """downsample 4x art to 2x (the render size) and write R height, G accent, A coverage"""
    H, W = h4.shape
    size = (W // factor, H // factor)
    h = cv2.resize(h4.astype(np.float32), size, interpolation=cv2.INTER_AREA)
    a = cv2.resize((a4 / 255.0).astype(np.float32), size, interpolation=cv2.INTER_AREA)
    g = cv2.resize(accent4.astype(np.float32), size, interpolation=cv2.INTER_AREA) if accent4 is not None else np.zeros_like(h)
    rgba = np.dstack([h, g, np.zeros_like(h), a])
    Image.fromarray((np.clip(rgba, 0, 1) * 255).astype(np.uint8), 'RGBA').save(path)


def load(path):
    return np.asarray(Image.open(path).convert('RGBA')).astype(np.float32) / 255.0


def to_img(a):
    return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')


def bloom(rgba, radius, amount, tint=None):
    """a soft glow around bright pixels, added to colour and coverage (the room is black, so this reads as light)"""
    rgb = rgba[..., :3] * rgba[..., 3:4]
    lum = rgb.max(axis=2, keepdims=True)
    src = rgb * np.clip((lum - 0.35) / 0.65, 0, 1)
    k = int(radius * 3) | 1
    g = cv2.GaussianBlur(src, (k, k), radius)
    if tint is not None:
        g = g.max(axis=2, keepdims=True) * np.array(tint, np.float32)
    out_rgb = rgb + g * amount
    a = np.clip(rgba[..., 3:4] + g.max(axis=2, keepdims=True) * amount, 0, 1)
    col = np.where(a > 1e-4, out_rgb / np.maximum(a, 1e-4), 0)
    return np.dstack([np.clip(col, 0, 1), a])


# ---------------------------------------------------------------------------------------------------------------------
GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.,!?:-&/()+"
G_COLS, G_ROWS, G_CW, G_CH = 8, 6, 128, 168  # atlas cell in px (1x)
G_CAP, G_BASE = 92, 124  # cap height and baseline (from the cell top) in px (1x)


def font_kerning(path, chars):
    """the font's own pair kerning (GPOS 'kern' pair adjustments, formats 1 and 2, the first subtable that covers the
    first glyph decides), in font units, for every pair of the atlas's characters"""
    from fontTools.ttLib import TTFont
    f = TTFont(path)
    upm = f['head'].unitsPerEm
    cmap = f.getBestCmap()
    names = {ch: cmap.get(ord(ch)) for ch in chars}
    out = {}
    if 'GPOS' not in f:
        return out, upm
    g = f['GPOS'].table
    idx = set()
    for fr in g.FeatureList.FeatureRecord:
        if fr.FeatureTag == 'kern':
            idx.update(fr.Feature.LookupListIndex)
    subtables = []
    for i in sorted(idx):
        lk = g.LookupList.Lookup[i]
        for st in lk.SubTable:
            if lk.LookupType == 9:
                st = st.ExtSubTable
            if lk.LookupType in (2, 9) and hasattr(st, 'Coverage'):
                subtables.append(st)

    def xadv(v):
        return (getattr(v, 'XAdvance', 0) or 0) if v is not None else 0
    for a in chars:
        for b in chars:
            ga, gb = names[a], names[b]
            if not ga or not gb:
                continue
            for st in subtables:
                cov = st.Coverage.glyphs
                if ga not in cov:
                    continue
                if st.Format == 1:
                    ps = st.PairSet[cov.index(ga)]
                    rec = next((r for r in ps.PairValueRecord if r.SecondGlyph == gb), None)
                    if rec is None:
                        continue
                    v = xadv(rec.Value1)
                else:
                    c1 = st.ClassDef1.classDefs.get(ga, 0)
                    c2 = st.ClassDef2.classDefs.get(gb, 0)
                    v = xadv(st.Class1Record[c1].Class2Record[c2].Value1)
                if v:
                    out[a + b] = v
                break
    return out, upm


def glyphs():
    S = 4  # draw at 4x
    W, H = G_COLS * G_CW * S, G_ROWS * G_CH * S
    mask = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(mask)
    probe = ImageFont.truetype(SERIF, 1000)
    bb = probe.getbbox('H')
    size = int(1000 * G_CAP * S / (bb[3] - bb[1]))
    font = ImageFont.truetype(SERIF, size)
    asc = font.getbbox('H')[1]  # top of the caps below the draw origin
    origin, advance = {}, {}
    for i, ch in enumerate(GLYPHS):
        c, r = i % G_COLS, i // G_COLS
        x0, y0 = c * G_CW * S, r * G_CH * S
        gb = font.getbbox(ch)
        w = gb[2] - gb[0]
        ox = (G_CW * S - w) / 2 - gb[0]  # where the glyph's pen origin sits in its cell
        d.text((x0 + ox, y0 + (G_BASE - G_CAP) * S - asc), ch, font=font, fill=255)
        origin[ch] = round(ox / S, 2)
        advance[ch] = round(font.getlength(ch) / S, 2)
    # the font's own kerning, from font units to atlas px
    kern_units, upm = font_kerning(SERIF, GLYPHS)
    px_per_unit = size / S / upm
    kern = {k: round(v * px_per_unit, 2) for k, v in kern_units.items()}
    m = np.asarray(mask)
    h = chisel(m, 13 * S / 2 * 2)
    hp = os.path.join(WORK, 'glyphs_h.png')
    save_height(hp, h, m)
    jobs = [{'height': hp, 'out': os.path.join(WORK, 'glyphs_%s.png' % f), 'finish': f, 'samples': 40, 'bump': 1.0}
            for f in ('fire', 'lamp', 'hot')]
    jp = os.path.join(WORK, 'glyph_jobs.json')
    json.dump(jobs, open(jp, 'w'))
    blender('ui2_relief.py', jp)
    ink = {}
    for f in ('fire', 'lamp', 'hot'):
        a = load(os.path.join(WORK, 'glyphs_%s.png' % f))
        a = cv2.resize(a, (G_COLS * G_CW, G_ROWS * G_CH), interpolation=cv2.INTER_AREA)
        if f == 'hot':
            for i in range(len(GLYPHS)):
                c, r = i % G_COLS, i // G_COLS
                cell = a[r * G_CH:(r + 1) * G_CH, c * G_CW:(c + 1) * G_CW]
                a[r * G_CH:(r + 1) * G_CH, c * G_CW:(c + 1) * G_CW] = bloom(cell, 3.0, 0.9)
        a = np.pad(a, ((0, 1024 - a.shape[0]), (0, 0), (0, 0)))
        to_img(a).save(os.path.join(OUT, 'type-%s.png' % f))
        # the drawn part of each cell, over all three finishes (the hot one glows wider): what the game crops
        for i, ch in enumerate(GLYPHS):
            c, r = i % G_COLS, i // G_COLS
            cov = a[r * G_CH:(r + 1) * G_CH, c * G_CW:(c + 1) * G_CW, 3].max(axis=0)
            xs = np.nonzero(cov > 0.02)[0]
            lo, hi = (int(xs[0]), int(xs[-1]) + 1) if len(xs) else (G_CW // 2 - 4, G_CW // 2 + 4)
            if ch in ink:
                lo, hi = min(lo, ink[ch][0]), max(hi, ink[ch][1])
            ink[ch] = [lo, hi]
    json.dump({'cols': G_COLS, 'rows': G_ROWS, 'cw': G_CW, 'ch': G_CH, 'cap': G_CAP, 'base': G_BASE,
               'w': G_COLS * G_CW, 'h': G_ROWS * G_CH, 'chars': GLYPHS, 'ink': ink, 'ox': origin, 'adv': advance,
               'space': round(font.getlength(' ') / S, 2), 'kern': kern},
              open(os.path.join(WORK, 'glyphs.json'), 'w'))
    print('kerning pairs:', len(kern))


# ---------------------------------------------------------------------------------------------------------------------
# procedural helpers (fire, smoke) - value-noise fBm, tileable when asked
def fbm(h, w, scale, octaves=5, seed=0, tile=False):
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        gh, gw = max(2, int(h / scale * 2 ** o)), max(2, int(w / scale * 2 ** o))
        g = rng.random((gh + 1, gw + 1)).astype(np.float32)
        if tile:
            g[-1, :] = g[0, :]
            g[:, -1] = g[:, 0]
        up = cv2.resize(g, (w + w // gw + 1, h + h // gh + 1), interpolation=cv2.INTER_CUBIC)[:h, :w]
        out += up * amp
        tot += amp
        amp *= 0.5
    return out / tot


def fire_ramp(v):
    """0..1 heat -> rgba (straight alpha)"""
    v = np.clip(v, 0, 1)
    stops = np.array([0.0, 0.25, 0.5, 0.75, 1.0])
    cols = np.array([[0.15, 0.0, 0.0], [0.7, 0.06, 0.0], [1.0, 0.32, 0.02], [1.0, 0.66, 0.2], [1.0, 0.95, 0.8]])
    rgb = np.stack([np.interp(v, stops, cols[:, k]) for k in range(3)], -1)
    a = np.clip(v * 1.6, 0, 1)
    return np.dstack([rgb, a]).astype(np.float32)


def edge_flames(frames=16, cw=96, ch=128):
    """the burning front of his life: tongues of flame licking up out of the tube where the fire ends"""
    big = fbm(ch * 4, cw, 18, 5, seed=7, tile=True)
    yy, xx = np.mgrid[0:ch, 0:cw].astype(np.float32)
    cx, cy = cw / 2, ch * 0.62  # the tube's centre in the cell
    out = []
    for f in range(frames):
        off = int(f * ch * 4 / frames)
        n = np.roll(big, -off, axis=0)[:ch]
        n2 = np.roll(big[:, ::-1], -off // 2, axis=0)[:ch]
        dx = (xx - cx) / (10 + 0.12 * np.clip(cy - yy, 0, None))
        up = np.clip((cy + 10 - yy) / (cy + 10), 0, 1)
        body = np.exp(-dx ** 2) * (up ** 0.7)
        heat = body * (0.55 + 0.9 * n - 0.35 * (1 - up)) - 0.18 * (1 - up) * n2
        seam = np.exp(-((xx - cx) / 3.2) ** 2) * np.exp(-((yy - cy) / 12) ** 2) * 1.2
        heat = np.clip(heat + seam, 0, 1)
        out.append(fire_ramp(heat ** 1.1))
    return out


def ember_dot(size=32):
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    r = np.hypot(xx - size / 2 + 0.5, yy - size / 2 + 0.5) / (size / 2)
    core = np.exp(-(r / 0.22) ** 2)
    glow = np.exp(-(r / 0.55) ** 2) * 0.6
    v = np.clip(core + glow, 0, 1)
    rgb = np.dstack([np.ones_like(v), 0.35 + 0.6 * core, 0.08 + 0.6 * core ** 2])
    return np.dstack([rgb, v]).astype(np.float32)


def smoke_puff(size=256, seed=3, dark=0.03):
    n = fbm(size, size, 48, 6, seed=seed)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    r = np.hypot((xx - size / 2) / (size / 2), (yy - size / 2) / (size / 2))
    a = np.clip((1 - r) * 1.7, 0, 1) ** 1.3 * np.clip(n * 2.2 - 0.3, 0, 1)
    rgb = np.dstack([np.full_like(n, dark * 1.1), np.full_like(n, dark), np.full_like(n, dark * 0.9)]) + n[..., None] * 0.03
    return np.dstack([rgb, np.clip(a, 0, 1)]).astype(np.float32)


def letterbox_edge(w=1024, h=128):
    """a black band whose lower edge is rolling smoke (tileable across, scrolled in the game)"""
    n = fbm(h, w, 40, 6, seed=11, tile=True)
    yy = np.mgrid[0:h, 0:w][0].astype(np.float32) / h
    edge = 0.74 + 0.22 * (n - 0.5) * 2
    a = np.clip((edge - yy) / 0.16, 0, 1) ** 1.3
    a = np.maximum(a, (yy < 0.62).astype(np.float32))
    glow = np.exp(-((yy - edge) / 0.05) ** 2) * 0.05
    rgb = np.dstack([0.012 + glow * 2.4, 0.01 + glow * 0.6, 0.01 + glow * 0.2])
    return np.dstack([np.clip(rgb, 0, 1), a]).astype(np.float32)


def scorch(w=1024, h=576):
    """being hit: soot creeping in from the edges, threaded with live embers (not a red rectangle)"""
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    ex = np.minimum(xx, w - 1 - xx) / (w / 2)
    ey = np.minimum(yy, h - 1 - yy) / (h / 2)
    e = np.minimum(ex * 1.25, ey * 1.0)
    n = fbm(h, w, 70, 6, seed=21)
    n2 = fbm(h, w, 22, 5, seed=22)
    edge = e + (n - 0.5) * 0.35
    soot = np.clip((0.3 - edge) / 0.26, 0, 1) ** 1.3
    n3 = fbm(h, w, 160, 3, seed=23)
    rim = np.exp(-((edge - 0.2) / 0.016) ** 2) * np.clip(n2 * 2.6 - 1.0, 0, 1) * np.clip(n3 * 3 - 1.2, 0, 1)
    veins = np.clip(rim * 2.0, 0, 1)
    soot_rgba = np.dstack([np.full_like(e, 0.02), np.full_like(e, 0.012), np.full_like(e, 0.01), soot * 0.92])
    vein_rgba = np.dstack([fire_ramp(veins * 0.95)[..., :3], np.clip(veins * 1.3, 0, 1)])
    return soot_rgba.astype(np.float32), vein_rgba.astype(np.float32)


def edge_glow(w=512, h=288):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    ex = np.minimum(xx, w - 1 - xx) / (w / 2)
    ey = np.minimum(yy, h - 1 - yy) / (h / 2)
    e = np.minimum(ex * 1.2, ey)
    a = np.clip(1 - e / 0.5, 0, 1) ** 2.2
    return np.dstack([np.ones_like(a), np.ones_like(a), np.ones_like(a), a]).astype(np.float32)


def heat(w=1024, h=256):
    """his fire rising from the bottom of the screen: a ragged, uneven glow, never a flat band"""
    n = fbm(h, w, 60, 6, seed=31, tile=True)
    n2 = fbm(h, w, 18, 4, seed=32, tile=True)
    yy = np.mgrid[0:h, 0:w][0].astype(np.float32) / h
    a = np.clip(yy - 0.15 - (n - 0.5) * 0.5, 0, 1) ** 2.0 * (0.55 + 0.7 * n2)
    a = np.clip(a, 0, 1) * 0.9
    col = fire_ramp(np.clip(a * 0.8 + 0.15, 0, 1))[..., :3]
    return np.dstack([col, a]).astype(np.float32)


def title_smoke(w=512, h=192):
    """the backing for big words: a long, dense breath of smoke, darkest behind the letters, ragged at the edges"""
    n = fbm(h, w, 40, 6, seed=41)
    n2 = fbm(h, w, 14, 4, seed=42)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    ex = (xx - w / 2) / (w / 2)
    ey = (yy - h / 2) / (h / 2)
    r = np.sqrt((np.abs(ex) ** 2.6) + ey ** 2)  # a flattened, square-shouldered oval
    core = np.clip((1.0 - r) / 0.55, 0, 1)
    a = np.clip(core * (0.82 + 0.3 * n) - 0.12 * n2 * (1 - core), 0, 1) ** 0.9
    a = np.clip(a * 1.05, 0, 0.94)
    rgb = np.dstack([np.full_like(a, 0.016), np.full_like(a, 0.013), np.full_like(a, 0.011)]) + n[..., None] * 0.02
    return np.dstack([rgb, a]).astype(np.float32)


def put(atlas, img, x, y):
    h, w = img.shape[:2]
    atlas[y:y + h, x:x + w] = img


# ---------------------------------------------------------------------------------------------------------------------
def bar():
    """his life bar (three renders), the flame front flipbook and the small fx, packed in one 2048x1024 atlas"""
    blender('ui2_bar.py', WORK)
    meta = json.load(open(os.path.join(WORK, 'bar.json')))
    atlas = np.zeros((1024, 2048, 4), np.float32)
    for k, v in enumerate(('full', 'ghost', 'empty')):
        a = load(os.path.join(WORK, 'bar-%s.png' % v))
        if v == 'full':
            a = bloom(a, 4.0, 0.5)
        put(atlas, a, 0, k * 224)
    for i, fr in enumerate(edge_flames()):
        put(atlas, fr, i * 96, 672)
    put(atlas, ember_dot(), 1536, 672)
    put(atlas, ember_dot(32) * np.array([0.6, 1.0, 0.75, 1.0], np.float32), 1568, 672)
    put(atlas, smoke_puff(224, 3), 0, 800)
    put(atlas, smoke_puff(224, 5), 224, 800)
    put(atlas, letterbox_edge(512, 128), 448, 800)
    put(atlas, edge_glow(512, 288)[::2, ::2], 1600, 672)
    put(atlas, heat(1024, 192), 1024, 832)
    to_img(atlas).save(os.path.join(OUT, 'bar.png'))
    to_img(title_smoke()).save(os.path.join(OUT, 'smoke-wide.png'))
    soot, veins = scorch()
    to_img(soot).save(os.path.join(OUT, 'hurt-soot.png'))
    to_img(veins).save(os.path.join(OUT, 'hurt-veins.png'))
    meta.update({'rows': {'full': 0, 'ghost': 224, 'empty': 448}, 'flame': [0, 672, 96, 128, 16], 'ember': [1536, 672, 32, 32],
                 'emberLamp': [1568, 672, 32, 32], 'smoke': [[0, 800, 224, 224], [224, 800, 224, 224]],
                 'letterbox': [448, 800, 512, 128], 'glow': [1600, 672, 256, 144], 'heat': [1024, 832, 1024, 192]})
    json.dump(meta, open(os.path.join(WORK, 'bar-meta.json'), 'w'))


def hearts():
    blender('ui2_hearts.py', os.path.join(WORK, 'hearts'))
    atlas = np.zeros((512, 512, 4), np.float32)
    for i in range(9):
        a = load(os.path.join(WORK, 'hearts', 'heart_%02d.png' % i))
        a = cv2.resize(a, (160, 160), interpolation=cv2.INTER_AREA)
        # the bezel aged like the lamp's brass (the render's brass comes out new and yellow): warm pixels only
        rgb = a[..., :3]
        warm = np.clip((rgb[..., 0] - rgb[..., 1]) * 6, 0, 1)[..., None]
        lum = rgb.mean(axis=2, keepdims=True)
        aged = np.clip(lum * np.array([1.02, 0.86, 0.62]) * 0.78, 0, 1)
        a[..., :3] = rgb * (1 - warm) + aged * warm
        if i < 4:
            a = bloom(a, 3.0, 0.35 if i < 3 else 0.2, tint=(0.75, 1.0, 0.6))
        put(atlas, a, (i % 3) * 160, (i // 3) * 160)
    to_img(atlas).save(os.path.join(OUT, 'hearts.png'))


def clock():
    blender('ui2_clock.py', os.path.join(WORK, 'clock'))
    meta = json.load(open(os.path.join(WORK, 'clock', 'clock.json')))
    W, H = meta['w'] // 2, meta['h'] // 2
    dial = cv2.resize(load(os.path.join(WORK, 'clock', 'clock-dial.png')), (W, H), interpolation=cv2.INTER_AREA)
    hot = cv2.resize(load(os.path.join(WORK, 'clock', 'clock-dial-hot.png')), (W, H), interpolation=cv2.INTER_AREA)
    hot = bloom(hot, 3.0, 0.7)
    # hand frames: crop each to a fixed cell around its own ink, fade where it leaves the dial's bottom edge
    CW, CH = 128, 240
    fade = np.clip((H - np.arange(H, dtype=np.float32)) / (H * 0.3), 0, 1)[:, None]
    cells, offs = [], []
    for n in range(31):
        a = cv2.resize(load(os.path.join(WORK, 'clock', 'clock-hand-%02d.png' % n)), (W, H), interpolation=cv2.INTER_AREA)
        a[..., 3] *= fade
        ys, xs = np.nonzero(a[..., 3] > 0.02)
        cx, top = int((xs.min() + xs.max()) / 2), max(0, int(ys.min()) - 4)
        x0 = int(np.clip(cx - CW // 2, 0, W - CW))
        y0 = int(np.clip(top, 0, H - CH))
        cells.append(a[y0:y0 + CH, x0:x0 + CW])
        offs.append([x0, y0])
    atlas = np.zeros((1024, 2048, 4), np.float32)
    put(atlas, dial, 0, 0)
    put(atlas, hot, 0, 288)
    for n, c in enumerate(cells):
        put(atlas, c, 448 + (n % 12) * CW, (n // 12) * CH)
    to_img(atlas).save(os.path.join(OUT, 'clock.png'))
    json.dump({'w': W, 'h': H, 'dial': [0, 0], 'hot': [0, 288], 'cell': [CW, CH],
               'cells': [[448 + (n % 12) * CW, (n // 12) * CH] for n in range(31)], 'offs': offs},
              open(os.path.join(WORK, 'clock-meta.json'), 'w'))


SIGILS = ['slam', 'sweep', 'eyes', 'breath', 'smoke', 'skull', 'target', 'mouse']
HOT_SIGILS = {'slam', 'sweep', 'eyes', 'breath', 'smoke'}


def draw_sigil(d, name, x0, y0, s):
    """flat designs at 4x in a cell of side s: bold silhouettes, the chisel makes them metal"""
    def P(px, py):
        return (x0 + px * s, y0 + py * s)

    def flame(cx, cy, w, h, lean=0.0):
        pts = []
        for t in np.linspace(0, 1, 60):
            a = t * 2 * np.pi
            r = 0.5 + 0.5 * np.cos(a)  # teardrop: wide at the bottom, a point on top
            x = np.sin(a) * (0.35 + 0.65 * (1 - np.cos(a)) / 2)
            y = -np.cos(a)
            pts.append(P(cx + x * w * 0.5 + lean * (1 - y) * 0.25 * w * (y < 0), cy + y * h * 0.5 * (1.4 if y < 0 else 0.7)))
        d.polygon(pts, fill=255)
    if name == 'slam':
        for k, (yy, ww) in enumerate(((0.12, 0.5), (0.34, 0.62))):
            d.polygon([P(0.5 - ww / 2, yy), P(0.5 + ww / 2, yy), P(0.5, yy + 0.24)], fill=255)
            d.polygon([P(0.5 - ww / 2 + 0.12, yy), P(0.5 + ww / 2 - 0.12, yy), P(0.5, yy + 0.12)], fill=0)
        d.rectangle([P(0.1, 0.72), P(0.9, 0.8)], fill=255)
        for a_ in (-1, 1):
            d.polygon([P(0.5 + a_ * 0.18, 0.68), P(0.5 + a_ * 0.42, 0.56), P(0.5 + a_ * 0.24, 0.68)], fill=255)
    elif name == 'sweep':
        d.arc([P(0.08, 0.18), P(0.92, 1.1)], 195, 335, fill=255, width=int(s * 0.13))
        d.polygon([P(0.8, 0.12), P(0.98, 0.44), P(0.62, 0.4)], fill=255)
        for k, y in enumerate((0.62, 0.74)):
            d.rectangle([P(0.12 + k * 0.08, y), P(0.5 - k * 0.04, y + 0.05)], fill=255)
    elif name == 'eyes':
        for cx in (0.3, 0.7):
            flame(cx, 0.56, 0.3, 0.5)
            d.ellipse([P(cx - 0.06, 0.62), P(cx + 0.06, 0.74)], fill=0)
    elif name == 'breath':
        flame(0.5, 0.56, 0.7, 0.72)
        flame(0.5, 0.66, 0.3, 0.32)
        d.ellipse([P(0.43, 0.7), P(0.57, 0.82)], fill=0)
    elif name == 'smoke':
        for k, y in enumerate((0.26, 0.5, 0.74)):
            pts = [P(0.1 + t * 0.8, y + 0.07 * np.sin(t * 2 * np.pi * 1.25 + k * 1.3)) for t in np.linspace(0, 1, 50)]
            d.line(pts, fill=255, width=int(s * 0.11), joint='curve')
    elif name == 'skull':
        d.ellipse([P(0.18, 0.08), P(0.82, 0.68)], fill=255)
        d.rounded_rectangle([P(0.3, 0.55), P(0.7, 0.86)], radius=int(s * 0.05), fill=255)
        d.ellipse([P(0.27, 0.32), P(0.47, 0.54)], fill=0)
        d.ellipse([P(0.53, 0.32), P(0.73, 0.54)], fill=0)
        d.polygon([P(0.5, 0.54), P(0.45, 0.65), P(0.55, 0.65)], fill=0)
        for k in range(4):
            x = 0.36 + k * 0.08
            d.rectangle([P(x + 0.03, 0.72), P(x + 0.055, 0.86)], fill=0)
    elif name == 'target':
        d.ellipse([P(0.16, 0.16), P(0.84, 0.84)], outline=255, width=int(s * 0.09))
        d.ellipse([P(0.41, 0.41), P(0.59, 0.59)], fill=255)
        for (a0, a1, b0, b1) in ((0.5, 0.02, 0.5, 0.3), (0.5, 0.7, 0.5, 0.98), (0.02, 0.5, 0.3, 0.5), (0.7, 0.5, 0.98, 0.5)):
            d.line([P(a0, a1), P(b0, b1)], fill=255, width=int(s * 0.08))
    elif name == 'mouse':
        d.rounded_rectangle([P(0.26, 0.08), P(0.74, 0.92)], radius=int(s * 0.24), fill=255)
        d.rounded_rectangle([P(0.32, 0.15), P(0.48, 0.44)], radius=int(s * 0.07), fill=0)
        d.rectangle([P(0.49, 0.12), P(0.51, 0.46)], fill=0)
        d.rectangle([P(0.26, 0.46), P(0.74, 0.48)], fill=0)
        d.rounded_rectangle([P(0.345, 0.175), P(0.455, 0.415)], radius=int(s * 0.05), fill=255)


def stroke(d, pts, w):
    """a polyline of one weight with round caps and joins (every attack icon uses the same weight)"""
    d.line(pts, fill=255, width=int(w), joint='curve')
    r = w / 2
    for (x, y) in (pts[0], pts[-1]):
        d.ellipse([x - r, y - r, x + r, y + r], fill=255)


def draw_move(d, name, x0, y0, s):
    """his five moves, line drawings at one stroke weight, inside the medallion's field (centre 0.5, 0.5)"""
    def P(px, py):
        return (x0 + px * s, y0 + py * s)
    w = s * 0.072

    def arc(cx, cy, rx, ry, a0, a1, n=40):
        return [P(cx + rx * math.cos(math.radians(a)), cy + ry * math.sin(math.radians(a))) for a in np.linspace(a0, a1, n)]
    if name == 'slam':
        # a blow straight down onto the desk, the desk cracking under it
        stroke(d, [P(0.5, 0.22), P(0.5, 0.58)], w)
        stroke(d, [P(0.35, 0.45), P(0.5, 0.6), P(0.65, 0.45)], w)
        stroke(d, [P(0.24, 0.72), P(0.76, 0.72)], w)
        stroke(d, [P(0.32, 0.64), P(0.25, 0.56)], w * 0.8)
        stroke(d, [P(0.68, 0.64), P(0.75, 0.56)], w * 0.8)
    elif name == 'sweep':
        # a backhand swat: a long arc across, its head an arrow
        pts = arc(0.5, 0.78, 0.3, 0.36, 200, 330)
        stroke(d, pts, w)
        ex, ey = pts[-1]
        stroke(d, [(ex - s * 0.16, ey - s * 0.02), (ex, ey), (ex - s * 0.04, ey + s * 0.15)], w)
        stroke(d, [P(0.26, 0.74), P(0.44, 0.74)], w * 0.8)
    elif name == 'eyes':
        # one burning eye, its stare coming down at you
        stroke(d, arc(0.5, 0.56, 0.26, 0.2, 180, 360), w)
        stroke(d, arc(0.5, 0.36, 0.26, 0.2, 0, 180), w)
        r = s * 0.065
        cx, cy = P(0.5, 0.46)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=255)
        stroke(d, [P(0.4, 0.68), P(0.34, 0.8)], w * 0.8)
        stroke(d, [P(0.5, 0.7), P(0.5, 0.82)], w * 0.8)
        stroke(d, [P(0.6, 0.68), P(0.66, 0.8)], w * 0.8)
    elif name == 'breath':
        # a tongue of fire: one flame and the lick inside it
        outer = [P(0.5, 0.18), P(0.6, 0.32), P(0.7, 0.48), P(0.7, 0.62), P(0.62, 0.74), P(0.5, 0.78), P(0.38, 0.74),
                 P(0.3, 0.62), P(0.31, 0.5), P(0.38, 0.4), P(0.42, 0.48), P(0.44, 0.34), P(0.5, 0.18)]
        stroke(d, outer, w)
        stroke(d, [P(0.5, 0.48), P(0.56, 0.58), P(0.55, 0.68), P(0.5, 0.71), P(0.45, 0.67), P(0.46, 0.58), P(0.5, 0.48)], w * 0.8)
    elif name == 'smoke':
        # a rolling wall of cigar smoke
        for k, y in enumerate((0.34, 0.5, 0.66)):
            pts = [P(0.24 + t * 0.52, y + 0.05 * math.sin(t * 2 * math.pi * 1.2 + k * 1.6)) for t in np.linspace(0, 1, 40)]
            stroke(d, pts, w)


def sigils():
    S, C1 = 4, 160
    cols, rows = 4, 2
    cs = C1 * S
    plate = np.zeros((rows * cs, cols * cs), np.float32)  # medallion height
    pa = np.zeros_like(plate)  # medallion coverage
    icon = Image.new('L', (cols * cs, rows * cs), 0)
    di = ImageDraw.Draw(icon)
    lampm = Image.new('L', (cols * cs, rows * cs), 0)
    dl = ImageDraw.Draw(lampm)
    yy, xx = np.mgrid[0:cs, 0:cs].astype(np.float32)
    r = np.hypot(xx - cs / 2, yy - cs / 2) / (cs / 2)
    # a forged medallion: a heavy bevelled rim round a slightly sunk field
    rim = np.clip(1 - np.abs(r - 0.9) / 0.075, 0, 1) ** 0.6
    field = np.where(r < 0.83, 0.42, 0.0)
    disc_h = np.maximum(rim, field)
    disc_a = np.clip((0.985 - r) / 0.012, 0, 1)
    for i, nm in enumerate(SIGILS):
        x0, y0 = (i % cols) * cs, (i // cols) * cs
        if nm in HOT_SIGILS:
            plate[y0:y0 + cs, x0:x0 + cs] = disc_h
            pa[y0:y0 + cs, x0:x0 + cs] = disc_a
            draw_move(di, nm, x0 + cs * 0.06, y0 + cs * 0.06, cs * 0.88)
        else:
            draw_sigil(dl, nm, x0 + cs * 0.08, y0 + cs * 0.08, cs * 0.84)
    im = np.asarray(icon)
    # the move is cut into the field (a groove under the hot metal poured into it)
    groove = cv2.dilate((im > 127).astype(np.uint8), np.ones((9, 9), np.uint8))
    plate = np.where(groove > 0, plate * 0.25, plate)
    hp = os.path.join(WORK, 'medal_h.png')
    save_height(hp, plate, (pa * 255).astype(np.float32))
    ih = os.path.join(WORK, 'moves_h.png')
    save_height(ih, chisel(im, 7 * S), im)
    lm = np.asarray(lampm)
    lh = os.path.join(WORK, 'lampicons_h.png')
    save_height(lh, chisel(lm, 9 * S), lm)
    jobs = [{'height': hp, 'out': os.path.join(WORK, 'medal.png'), 'finish': 'fire', 'samples': 40},
            {'height': ih, 'out': os.path.join(WORK, 'moves.png'), 'finish': 'ember', 'samples': 40},
            {'height': lh, 'out': os.path.join(WORK, 'lampicons.png'), 'finish': 'lamp', 'samples': 40}]
    jp = os.path.join(WORK, 'sigil_jobs.json')
    json.dump(jobs, open(jp, 'w'))
    blender('ui2_relief.py', jp)
    size = (cols * C1, rows * C1)
    medal = cv2.resize(load(os.path.join(WORK, 'medal.png')), size, interpolation=cv2.INTER_AREA)
    moves = cv2.resize(load(os.path.join(WORK, 'moves.png')), size, interpolation=cv2.INTER_AREA)
    lamp = cv2.resize(load(os.path.join(WORK, 'lampicons.png')), size, interpolation=cv2.INTER_AREA)
    moves = bloom(moves, 2.5, 0.7)
    # the medallion's field blackened (soot of the fire poured into it), so the hot line reads first; the rim stays brass
    yy1, xx1 = np.mgrid[0:C1, 0:C1].astype(np.float32)
    r1 = np.hypot(xx1 - C1 / 2, yy1 - C1 / 2) / (C1 / 2)
    soot = np.tile(np.clip((0.86 - r1) / 0.06, 0, 1), (rows, cols))[..., None]
    medal[..., :3] *= 1 - 0.78 * soot
    out = medal.copy()
    a = moves[..., 3:4]
    out[..., :3] = out[..., :3] * (1 - a) + moves[..., :3] * a
    out[..., 3:4] = np.maximum(out[..., 3:4], a)
    for i, nm in enumerate(SIGILS):
        if nm not in HOT_SIGILS:
            x, y = (i % cols) * C1, (i // cols) * C1
            out[y:y + C1, x:x + C1] = bloom(lamp[y:y + C1, x:x + C1], 3.0, 0.35, tint=(0.6, 1.0, 0.7))
    to_img(out).save(os.path.join(OUT, 'sigils.png'))


def meta():
    """everything the game needs to crop the atlases, as one module (src/ui/atlas.ts)"""
    g = json.load(open(os.path.join(WORK, 'glyphs.json')))
    b = json.load(open(os.path.join(WORK, 'bar-meta.json')))
    c = json.load(open(os.path.join(WORK, 'clock-meta.json')))
    src = ['// Generated by tools/ui2_art.py (meta): where every piece sits in the interface atlases. Do not edit by hand.',
           'export const GLYPHS = ' + json.dumps(g),
           'export const BAR = ' + json.dumps(b),
           'export const CLOCK = ' + json.dumps(c),
           'export const SIGILS = ' + json.dumps({'names': SIGILS, 'cell': 160, 'cols': 4, 'w': 640, 'h': 320}),
           '']
    open(os.path.join(ROOT, 'src', 'ui', 'atlas.ts'), 'w').write('\n'.join(src))


if __name__ == '__main__':
    for cmd in sys.argv[1:]:
        globals()[cmd]()
