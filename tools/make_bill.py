# The Boss's money for the victory's money rain (src/payday.ts): an ORIGINAL banknote of "THE FIRM", drawn by code.
# It reads at a distance as a green US-style hundred (engraved border, guilloche, big "$" and "100", a portrait oval),
# but the portrait is a skull in a suit and nothing is copied from real currency.
#
#   python tools/make_bill.py
#
# writes
#   assets/textures/bill.png       512 x 512, front (top half) and back (bottom half): the tumbling hero bills' two faces
#   assets/textures/bill-p1.png    256 x 256, the front centred on a clear square (a particle is a square quad)
#   assets/textures/bill-p2.png    256 x 256, the back, the same way
#   assets/textures/bill-pile.png  512 x 512, a heap of overlapping bills with soft contact shadows, clear around it
#   assets/textures/coin.png       128 x 128, a gold coin with a skull, clear around it
#   assets/textures/bundle-edge.png 256 x 64, the side of a strapped bundle (paper edges and the band)
import math
import random
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

OUT = Path(__file__).resolve().parent.parent / 'assets' / 'textures'
FONTS = Path('C:/Windows/Fonts')
random.seed(100)

W, H = 1040, 460  # drawn at 2x and reduced: the fine line work survives as tone
PAPER = (226, 230, 208)
INK = (26, 74, 50)
INK2 = (52, 104, 74)
INK3 = (98, 140, 108)


def font(name, size):
    try:
        return ImageFont.truetype(str(FONTS / name), size)
    except OSError:
        return ImageFont.load_default()


def paper(w, h, tint=PAPER):
    im = Image.new('RGB', (w, h), tint)
    noise = Image.effect_noise((w, h), 18).convert('L')
    im = Image.blend(im, Image.merge('RGB', [noise] * 3), 0.07)
    d = ImageDraw.Draw(im)
    for _ in range(70):  # fibres
        x, y = random.uniform(0, w), random.uniform(0, h)
        a = random.uniform(0, math.pi)
        l = random.uniform(4, 14)
        c = random.choice([(196, 150, 140), (150, 160, 196)])
        d.line([(x, y), (x + l * math.cos(a), y + l * math.sin(a))], fill=c, width=1)
    return im


def guilloche_band(d, x0, y0, x1, y1, color, waves=7, n=5, amp=None, horizontal=True, phase=0.0):
    """interlaced sine lines filling a band: the engraved rope of a banknote border"""
    if horizontal:
        mid = (y0 + y1) / 2
        amp = amp or (y1 - y0) / 2 - 1
        for k in range(n):
            ph = phase + k * 2 * math.pi / n
            pts = [(x, mid + amp * math.sin((x - x0) / (x1 - x0) * waves * 2 * math.pi + ph)) for x in range(int(x0), int(x1) + 1, 2)]
            d.line(pts, fill=color, width=1)
    else:
        mid = (x0 + x1) / 2
        amp = amp or (x1 - x0) / 2 - 1
        for k in range(n):
            ph = phase + k * 2 * math.pi / n
            pts = [(mid + amp * math.sin((y - y0) / (y1 - y0) * waves * 2 * math.pi + ph), y) for y in range(int(y0), int(y1) + 1, 2)]
            d.line(pts, fill=color, width=1)


def rosette(d, cx, cy, r, color, petals=18, rings=6):
    for k in range(rings):
        rr = r * (0.45 + 0.55 * k / max(1, rings - 1))
        pts = []
        for i in range(361):
            a = math.radians(i)
            rad = rr * (0.82 + 0.18 * math.cos(petals * a + k * 0.7))
            pts.append((cx + rad * math.cos(a), cy + rad * math.sin(a)))
        d.line(pts, fill=color, width=1)


def border(d, w, h, ink):
    d.rectangle([6, 6, w - 7, h - 7], outline=ink, width=5)
    d.rectangle([16, 16, w - 17, h - 17], outline=ink, width=2)
    # the engraved rope all round
    guilloche_band(d, 22, 20, w - 22, 44, ink, waves=46, n=4)
    guilloche_band(d, 22, h - 44, w - 22, h - 20, ink, waves=46, n=4, phase=1.0)
    guilloche_band(d, 20, 44, 44, h - 44, ink, waves=16, n=4, horizontal=False)
    guilloche_band(d, w - 44, 44, w - 20, h - 44, ink, waves=16, n=4, horizontal=False, phase=1.0)
    d.rectangle([48, 48, w - 49, h - 49], outline=ink, width=2)
    d.rectangle([54, 54, w - 55, h - 55], outline=ink, width=1)


def corner_100(d, cx, cy, ink, size=56, r=46):
    rosette(d, cx, cy, r, ink, petals=14, rings=5)
    d.ellipse([cx - r * 0.55, cy - r * 0.55, cx + r * 0.55, cy + r * 0.55], fill=PAPER, outline=ink, width=2)
    f = font('georgiab.ttf', size)
    d.text((cx, cy + 2), '100', font=f, fill=ink, anchor='mm', stroke_width=1, stroke_fill=PAPER)


def hatch(im, box, ink, step=4, angle=0, width=1, mask=None):
    """parallel engraved lines inside `mask` (an L image the size of `im`) or a box"""
    layer = Image.new('L', im.size, 0)
    d = ImageDraw.Draw(layer)
    x0, y0, x1, y1 = box
    diag = int(math.hypot(x1 - x0, y1 - y0)) + 4
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    ca, sa = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    for t in range(-diag // 2, diag // 2, step):
        p = (cx + t * -sa - diag * ca, cy + t * ca - diag * sa)
        q = (cx + t * -sa + diag * ca, cy + t * ca + diag * sa)
        d.line([p, q], fill=255, width=width)
    clip = Image.new('L', im.size, 0)
    ImageDraw.Draw(clip).rectangle(box, fill=255)
    layer = ImageChops.multiply(layer, clip)
    if mask is not None:
        layer = ImageChops.multiply(layer, mask)
    im.paste(Image.new('RGB', im.size, ink), (0, 0), layer)


def skull_in_suit(im, cx, cy, ow, oh, ink):
    """the portrait: a grinning skull in a dark suit and tie, engraved in one ink"""
    d = ImageDraw.Draw(im)
    oval = [cx - ow / 2, cy - oh / 2, cx + ow / 2, cy + oh / 2]
    # the oval's background: fine horizontal lines, then a frame of rings
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).ellipse(oval, fill=255)
    d.ellipse(oval, fill=PAPER)
    hatch(im, [int(v) for v in oval], INK3, step=3, angle=0, mask=m)
    s = ow / 200.0
    # suit: shoulders
    body = Image.new('L', im.size, 0)
    bd = ImageDraw.Draw(body)
    bd.polygon([(cx - 92 * s, cy + oh / 2), (cx - 84 * s, cy + 58 * s), (cx - 40 * s, cy + 36 * s), (cx + 40 * s, cy + 36 * s),
                (cx + 84 * s, cy + 58 * s), (cx + 92 * s, cy + oh / 2)], fill=255)
    body = ImageChops.multiply(body, m)
    im.paste(Image.new('RGB', im.size, PAPER), (0, 0), body)
    hatch(im, [int(v) for v in oval], ink, step=3, angle=60, mask=body)
    hatch(im, [int(v) for v in oval], ink, step=5, angle=-30, mask=body)
    # shirt and tie
    d.polygon([(cx - 26 * s, cy + 38 * s), (cx + 26 * s, cy + 38 * s), (cx, cy + 108 * s)], fill=PAPER, outline=ink)
    d.polygon([(cx - 7 * s, cy + 44 * s), (cx + 7 * s, cy + 44 * s), (cx + 11 * s, cy + 100 * s), (cx, cy + 112 * s), (cx - 11 * s, cy + 100 * s)], fill=ink)
    d.polygon([(cx - 8 * s, cy + 38 * s), (cx + 8 * s, cy + 38 * s), (cx + 6 * s, cy + 47 * s), (cx - 6 * s, cy + 47 * s)], fill=ink)
    # lapels
    for sg in (-1, 1):
        d.line([(cx + sg * 26 * s, cy + 38 * s), (cx + sg * 6 * s, cy + 112 * s)], fill=PAPER, width=max(2, int(3 * s)))
        d.line([(cx + sg * 40 * s, cy + 36 * s), (cx + sg * 30 * s, cy + 74 * s), (cx + sg * 12 * s, cy + 116 * s)], fill=PAPER, width=max(1, int(2 * s)))
    # skull: cranium and cheeks, paper-white with shading lines on its right side
    sk = Image.new('L', im.size, 0)
    sd = ImageDraw.Draw(sk)
    sd.ellipse([cx - 46 * s, cy - 92 * s, cx + 46 * s, cy + 6 * s], fill=255)
    sd.rounded_rectangle([cx - 34 * s, cy - 20 * s, cx + 34 * s, cy + 30 * s], radius=int(14 * s), fill=255)
    im.paste(Image.new('RGB', im.size, PAPER), (0, 0), sk)
    shade = Image.new('L', im.size, 0)
    ImageDraw.Draw(shade).ellipse([cx + 4 * s, cy - 92 * s, cx + 70 * s, cy + 40 * s], fill=255)
    hatch(im, [int(v) for v in oval], INK2, step=3, angle=75, mask=ImageChops.multiply(sk, shade))
    d.ellipse([cx - 46 * s, cy - 92 * s, cx + 46 * s, cy + 6 * s], outline=ink, width=2)
    # eye sockets, nose, teeth
    for sg in (-1, 1):
        d.ellipse([cx + sg * 22 * s - 15 * s, cy - 44 * s, cx + sg * 22 * s + 15 * s, cy - 18 * s], fill=ink)
        d.ellipse([cx + sg * 22 * s - 4 * s, cy - 36 * s, cx + sg * 22 * s + 3 * s, cy - 29 * s], fill=INK3)
    d.polygon([(cx - 7 * s, cy - 6 * s), (cx + 7 * s, cy - 6 * s), (cx, cy - 18 * s)], fill=ink)
    d.rectangle([cx - 26 * s, cy + 4 * s, cx + 26 * s, cy + 24 * s], fill=PAPER, outline=ink, width=2)
    for i in range(-3, 4):
        x = cx + i * 7.4 * s
        d.line([(x, cy + 4 * s), (x, cy + 24 * s)], fill=ink, width=1)
    d.line([(cx - 26 * s, cy + 14 * s), (cx + 26 * s, cy + 14 * s)], fill=ink, width=1)
    # cheekbones
    d.arc([cx - 46 * s, cy - 24 * s, cx - 14 * s, cy + 4 * s], 180, 300, fill=ink, width=1)
    d.arc([cx + 14 * s, cy - 24 * s, cx + 46 * s, cy + 4 * s], 240, 360, fill=ink, width=1)
    # the frame of the oval
    for k, wdt in ((0, 4), (8, 1), (13, 2)):
        d.ellipse([oval[0] - k, oval[1] - k, oval[2] + k, oval[3] + k], outline=ink, width=wdt)
    rosette_ring(d, cx, cy, ow / 2 + 26, oh / 2 + 26, ink)


def rosette_ring(d, cx, cy, rx, ry, ink):
    for k in range(3):
        pts = []
        for i in range(721):
            a = math.radians(i / 2)
            wob = 1 + 0.035 * math.sin(44 * a + k * 2.1)
            pts.append((cx + rx * wob * math.cos(a), cy + ry * wob * math.sin(a)))
        d.line(pts, fill=ink, width=1)


def front():
    im = paper(W, H)
    d = ImageDraw.Draw(im)
    border(d, W, H, INK)
    # a faint green wash behind the centre, with fine line field
    hatch(im, [60, 60, W - 60, H - 60], (206, 218, 196), step=3, angle=0)
    d = ImageDraw.Draw(im)
    cx, cy = W // 2, H // 2 + 6
    skull_in_suit(im, cx, cy, 176, 212, INK)
    d = ImageDraw.Draw(im)
    # lettering
    d.text((cx, 84), 'THE FIRM', font=font('timesbd.ttf', 50), fill=INK, anchor='mm')
    d.text((cx, H - 80), 'ONE HUNDRED DOLLARS', font=font('timesbd.ttf', 34), fill=INK, anchor='mm')
    # the left seal with the big "$", the right seal (a different ink, as real notes have)
    lx, rx = 196, W - 196
    rosette(d, lx, cy - 8, 74, INK, petals=24, rings=7)
    d.ellipse([lx - 46, cy - 54, lx + 46, cy + 38], fill=PAPER, outline=INK, width=3)
    d.text((lx, cy - 6), '$', font=font('georgiab.ttf', 92), fill=INK, anchor='mm')
    rosette(d, rx, cy - 8, 66, (40, 92, 70), petals=30, rings=6)
    d.ellipse([rx - 40, cy - 48, rx + 40, cy + 32], fill=PAPER, outline=(40, 92, 70), width=3)
    d.text((rx, cy - 8), 'TF', font=font('georgiab.ttf', 44), fill=(40, 92, 70), anchor='mm')
    # serials (the in-joke: overtime and 666)
    f = font('courbd.ttf', 22)
    d.text((300, 150), 'TF 0013 6660 A', font=f, fill=(44, 96, 66), anchor='mm')
    d.text((lx, H - 150), 'PAYABLE AT MIDNIGHT', font=font('timesbd.ttf', 15), fill=INK2, anchor='mm')
    d.text((W - 300, H - 150), 'TF 0013 6660 A', font=f, fill=(44, 96, 66), anchor='mm')
    d.text((lx, H - 128 + 0), 'SERIES 2026', font=font('timesbd.ttf', 16), fill=INK2, anchor='mm')
    d.text((rx, 148), 'OVERTIME NOTE', font=font('timesbd.ttf', 16), fill=INK2, anchor='mm')
    # the four big corner hundreds
    for (x, y) in ((104, 104), (W - 104, 104), (104, H - 104), (W - 104, H - 104)):
        corner_100(d, x, y, INK)
    return im


def back():
    im = paper(W, H, (214, 224, 200))
    d = ImageDraw.Draw(im)
    # the back is greener: a full field of guilloche lines
    for k in range(0, H, 22):
        guilloche_band(d, 20, k, W - 20, k + 22, (150, 182, 150), waves=30, n=2, phase=k * 0.1)
    border(d, W, H, INK)
    cx, cy = W // 2 + 120, H // 2 + 4
    # an oval vignette: the office tower at night (the Firm's building), engraved
    ow, oh = 300, 250
    oval = [cx - ow / 2, cy - oh / 2, cx + ow / 2, cy + oh / 2]
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).ellipse(oval, fill=255)
    d.ellipse(oval, fill=PAPER)
    hatch(im, [int(v) for v in oval], INK3, step=3, angle=0, mask=m)
    tower = Image.new('L', im.size, 0)
    td = ImageDraw.Draw(tower)
    td.rectangle([cx - 52, cy - 96, cx + 52, cy + oh / 2], fill=255)
    td.polygon([(cx - 52, cy - 96), (cx, cy - 122), (cx + 52, cy - 96)], fill=255)
    td.rectangle([cx - 120, cy - 20, cx - 58, cy + oh / 2], fill=255)
    td.rectangle([cx + 58, cy - 40, cx + 116, cy + oh / 2], fill=255)
    tower = ImageChops.multiply(tower, m)
    im.paste(Image.new('RGB', im.size, PAPER), (0, 0), tower)
    hatch(im, [int(v) for v in oval], INK, step=3, angle=90, mask=tower)
    d = ImageDraw.Draw(im)
    for row in range(cy - 84, cy + 110, 14):  # lit windows
        for col in range(cx - 44, cx + 44, 14):
            if random.random() < 0.6:
                d.rectangle([col, row, col + 7, row + 8], fill=PAPER)
    for k, wdt in ((0, 4), (8, 1), (13, 2)):
        d.ellipse([oval[0] - k, oval[1] - k, oval[2] + k, oval[3] + k], outline=INK, width=wdt)
    # the big hundred, outlined, on the left
    big = font('georgiab.ttf', 170)
    lx = 290
    d.text((lx, cy - 4), '100', font=big, fill=(198, 214, 190), anchor='mm', stroke_width=5, stroke_fill=INK)
    d.text((lx, cy - 4), '100', font=big, fill=None, anchor='mm', stroke_width=1, stroke_fill=INK2)
    d.text((W // 2, 84), 'THE FIRM', font=font('timesbd.ttf', 50), fill=INK, anchor='mm')
    d.text((W // 2, 122), 'IN OVERTIME WE TRUST', font=font('timesbd.ttf', 20), fill=INK2, anchor='mm')
    d.text((W // 2, H - 80), 'ONE HUNDRED DOLLARS', font=font('timesbd.ttf', 34), fill=INK, anchor='mm')
    for (x, y) in ((104, 104), (W - 104, 104), (104, H - 104), (W - 104, H - 104)):
        corner_100(d, x, y, INK)
    return im


def age(im, amount=0.0):
    """a crease or two, a little grime: money that has been handled"""
    w, h = im.size
    shade = Image.new('L', (w, h), 255)
    d = ImageDraw.Draw(shade)
    x = w * random.uniform(0.3, 0.7)
    d.rectangle([x, 0, x + 3, h], fill=225)
    shade = shade.filter(ImageFilter.GaussianBlur(3))
    vign = Image.radial_gradient('L').resize((w, h)).point(lambda v: 255 - int(v * 0.25))
    shade = ImageChops.multiply(shade, vign)
    return ImageChops.multiply(im, Image.merge('RGB', [shade] * 3))


def bundle(pile, face, x, y, ang):
    """a strapped stack of hundreds seen from above at a slant: the paper edges of the stack on two sides, a band
    across, a deep soft shadow"""
    w, h = face.size
    th = 9  # the stack's visible thickness
    st = Image.new('RGBA', (w + th + 2, h + th + 2), (0, 0, 0, 0))
    sd = ImageDraw.Draw(st)
    # the stack's sides: layered paper edges
    for k in range(th, 0, -1):
        c = 180 - k * 6
        sd.rectangle([k, k, w + k - 1, h + k - 1], fill=(c, c + 8, c - 18, 255))
    for k in range(1, th, 2):
        sd.line([(k, h + k - 1), (w + k - 1, h + k - 1)], fill=(120, 128, 100, 255))
    st.paste(face.convert('RGBA'), (0, 0))
    # the band
    bx = w // 2 - 9
    sd.rectangle([bx, 0, bx + 18, h + th], fill=(196, 160, 92, 255))
    sd.rectangle([bx, 0, bx + 18, h + th], outline=(120, 90, 40, 255))
    sd.text((bx + 9, h // 2), '$', font=font('georgiab.ttf', 14), fill=(90, 50, 20, 255), anchor='mm')
    rot = st.rotate(ang, expand=True, resample=Image.BICUBIC)
    sh = Image.new('RGBA', rot.size, (0, 0, 0, 0))
    sh.putalpha(rot.getchannel('A').point(lambda v: int(v * 0.6)))
    sh = sh.filter(ImageFilter.GaussianBlur(6))
    px, py = int(x - rot.width / 2), int(y - rot.height / 2)
    if px < 0 or py < 0 or px + rot.width + 8 > pile.width or py + rot.height + 8 > pile.height:
        return
    pile.alpha_composite(sh, (px + 6, py + 8))
    pile.alpha_composite(rot, (px, py))


def main():
    f = age(front())
    b = age(back())
    # hero atlas: front over back, each 512 x 256
    atlas = Image.new('RGB', (512, 512))
    atlas.paste(f.resize((512, 256), Image.LANCZOS), (0, 0))
    atlas.paste(b.resize((512, 256), Image.LANCZOS), (0, 256))
    atlas.quantize(colors=128, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(OUT / 'bill.png', optimize=True)

    # particles: a square quad, the bill across its middle
    for name, src in (('bill-p1.png', f), ('bill-p2.png', b)):
        sq = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
        small = src.resize((252, 112), Image.LANCZOS).convert('RGBA')
        sq.paste(small, (2, 72))
        sq.quantize(colors=96, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(OUT / name, optimize=True)

    # the heap: many small bills, densest in the middle, each throwing a soft contact shadow on those beneath
    N = 512
    pile = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    faces = [f.resize((104, 46), Image.LANCZOS), b.resize((104, 46), Image.LANCZOS)]
    count = 0
    for i in range(420):
        r = N * 0.43 * math.sqrt(random.random()) ** 1.15
        a = random.uniform(0, 2 * math.pi)
        x, y = N / 2 + r * math.cos(a), N / 2 + r * math.sin(a)
        face = random.choice(faces)
        # a little lighter or darker: bills facing the lamp more or less
        tone = random.uniform(0.78, 1.08)
        face = face.point(lambda v, t=tone: min(255, int(v * t)))
        rgba = face.convert('RGBA')
        ang = random.uniform(0, 360)
        rot = rgba.rotate(ang, expand=True, resample=Image.BICUBIC)
        sh = Image.new('RGBA', rot.size, (0, 0, 0, 0))
        sh.putalpha(rot.getchannel('A').point(lambda v: int(v * 0.42)))
        sh = sh.filter(ImageFilter.GaussianBlur(4))
        px, py = int(x - rot.width / 2), int(y - rot.height / 2)
        if px >= 0 and py >= 0 and px + rot.width + 4 <= N and py + rot.height + 4 <= N:
            pile.alpha_composite(sh, (px + 3, py + 4))
            pile.alpha_composite(rot, (px, py))
            count += 1
        if i in (250, 330, 400):  # strapped bundles, half buried, then more loose bills over them
            for _ in range(2):
                bundle(pile, faces[0], random.uniform(N * 0.28, N * 0.72), random.uniform(N * 0.28, N * 0.72), random.uniform(0, 360))
    pile.quantize(colors=128, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(OUT / 'bill-pile.png', optimize=True)

    # a gold coin, struck with the skull
    C = 256
    coin = Image.new('RGBA', (C, C), (0, 0, 0, 0))
    grad = Image.radial_gradient('L').resize((C, C))
    gold_hi, gold_lo = (255, 222, 120), (150, 96, 22)
    base = Image.new('RGB', (C, C), gold_lo)
    base = Image.composite(base, Image.new('RGB', (C, C), gold_hi), grad)
    lin = Image.linear_gradient('L').resize((C, C)).rotate(35)
    base = Image.blend(base, Image.composite(Image.new('RGB', (C, C), gold_hi), Image.new('RGB', (C, C), gold_lo), lin), 0.45)
    cd = ImageDraw.Draw(base)
    cd.ellipse([10, 10, C - 11, C - 11], outline=(120, 74, 14), width=6)
    for i in range(0, 360, 4):  # milled edge
        a = math.radians(i)
        cd.line([(C / 2 + 118 * math.cos(a), C / 2 + 118 * math.sin(a)), (C / 2 + 126 * math.cos(a), C / 2 + 126 * math.sin(a))], fill=(196, 140, 40), width=2)
    cd.ellipse([34, 34, C - 35, C - 35], outline=(255, 236, 160), width=3)
    # the skull in relief: a light edge and a dark edge
    for off, col in ((2, (110, 66, 10)), (-2, (255, 240, 180))):
        o = C / 2 + off
        cd.ellipse([o - 46, o - 62, o + 46, o + 22], outline=col, width=5)
        cd.ellipse([o - 34, o - 34, o - 8, o - 10], outline=col, width=4)
        cd.ellipse([o + 8, o - 34, o + 34, o - 10], outline=col, width=4)
        cd.rectangle([o - 26, o + 18, o + 26, o + 40], outline=col, width=4)
    cd.text((C / 2, C - 58), 'THE FIRM', font=font('timesbd.ttf', 26), fill=(120, 74, 14), anchor='mm')
    mask = Image.new('L', (C, C), 0)
    ImageDraw.Draw(mask).ellipse([4, 4, C - 5, C - 5], fill=255)
    coin.paste(base, (0, 0), mask)
    coin.resize((128, 128), Image.LANCZOS).save(OUT / 'coin.png', optimize=True)

    # the side of a strapped bundle: a hundred paper edges, a paper band round its middle, darker toward the bottom
    E = Image.new('RGB', (256, 64), (200, 206, 182))
    ed = ImageDraw.Draw(E)
    for y in range(64):
        v = random.uniform(0.82, 1.06) * (1 - 0.35 * y / 63)
        c = (int(214 * v), int(220 * v), int(192 * v)) if y % 3 else (int(150 * v), int(168 * v), int(140 * v))
        ed.line([(0, y), (255, y)], fill=c)
    ed.rectangle([112, 0, 144, 63], fill=(196, 160, 92))
    ed.line([(112, 0), (112, 63)], fill=(120, 90, 40), width=2)
    ed.line([(144, 0), (144, 63)], fill=(120, 90, 40), width=2)
    E.save(OUT / 'bundle-edge.png', optimize=True)

    f.resize((1040, 460)).save(Path(__file__).resolve().parent.parent / 'design' / 'payday-bill-front.png')
    b.resize((1040, 460)).save(Path(__file__).resolve().parent.parent / 'design' / 'payday-bill-back.png')
    total = 0
    for n in ('bill.png', 'bill-p1.png', 'bill-p2.png', 'bill-pile.png', 'coin.png', 'bundle-edge.png'):
        s = (OUT / n).stat().st_size
        total += s
        print(f'{n:16s} {s // 1024:4d} KB')
    print(f'total            {total // 1024:4d} KB   ({count} bills in the heap)')


if __name__ == '__main__':
    main()
