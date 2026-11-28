"""Three directions for the fight's screen, each over the same real capture, to choose one before building it.
  python -I tools/ui_styles.py [shot.jpg] -> design/ui-style-1.jpg, -2.jpg, -3.jpg and design/ui-styles.jpg (the three)

  1 INFERNAL   dark and ceremonial: thin gold, serif capitals, embers, a black band for the verdict
  2 STRIKE     loud and fast: black, white and one hot red, everything slanted, huge italic type, halftone
  3 BRUTAL     cold corporate brutalism: giant grotesque type, red blocks, a grid of squares for his life, data in mono"""
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops

F = (os.environ.get('FONT_DIR') or os.path.join(os.environ.get('WINDIR', ''), 'Fonts')) + os.sep  # the system's fonts; FONT_DIR overrides
W, H = 1920, 1018
SRC = Image.open(sys.argv[1] if len(sys.argv) > 1 else 'art-src/ui/shot.jpg').convert('RGB').resize((W, H), Image.LANCZOS)
rng = np.random.default_rng(4)


def font(name, size):
    return ImageFont.truetype(F + name, size)


def world(darken=0.75, tint=(1, 1, 1), contrast=1.0):
    a = np.asarray(SRC).astype(np.float32) / 255
    a = ((a - 0.5) * contrast + 0.5) * darken * np.array(tint)
    yy, xx = np.mgrid[0:H, 0:W]
    r = np.hypot((xx - W / 2) / (W / 2), (yy - H / 2) / (H / 2))
    a *= np.clip(1.1 - 0.55 * r ** 2.2, 0, 1)[..., None]
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).convert('RGBA')


def layer():
    return Image.new('RGBA', (W, H), (0, 0, 0, 0))


def spaced(d, xy, text, f, fill, gap=0, anchor='l'):
    """Text with letter-spacing; anchor l / m / r on x."""
    widths = [d.textlength(ch, font=f) for ch in text]
    total = sum(widths) + gap * (len(text) - 1)
    x = xy[0] - (total / 2 if anchor == 'm' else total if anchor == 'r' else 0)
    for ch, w in zip(text, widths):
        d.text((x, xy[1]), ch, font=f, fill=fill)
        x += w + gap
    return total


def glow(base, lay, radius, strength=1.0):
    g = lay.filter(ImageFilter.GaussianBlur(radius))
    if strength != 1.0:
        g.putalpha(g.split()[3].point(lambda v: int(min(255, v * strength))))
    base.alpha_composite(g)
    base.alpha_composite(lay)


def shear(lay, k):
    """Slant a whole layer (k > 0 leans right)."""
    return lay.transform((W, H), Image.AFFINE, (1, k, -k * H / 2, 0, 1, 0), resample=Image.BICUBIC)


# ───────────────────────── 1 INFERNAL ─────────────────────────
def infernal():
    im = world(0.62, (1.0, 0.86, 0.78), 1.1)
    gold = (214, 170, 92, 255)
    pale = (236, 224, 200, 255)
    # embers drifting up
    e = layer()
    d = ImageDraw.Draw(e)
    for _ in range(140):
        x, y, s = rng.uniform(0, W), rng.uniform(0, H), rng.uniform(1, 3.4)
        d.ellipse((x - s, y - s, x + s, y + s), fill=(255, int(rng.uniform(110, 200)), 40, int(rng.uniform(90, 230))))
    glow(im, e, 5, 1.6)
    # his name and life, low and wide
    l = layer()
    d = ImageDraw.Draw(l)
    cx, y = W // 2, H - 150
    spaced(d, (cx, y - 58), 'THE BOSS', font('georgiab.ttf', 40), pale, gap=14, anchor='m')
    spaced(d, (cx, y - 16), 'Chief Executive of the Eternal Shift', font('georgiai.ttf', 19), (200, 180, 150, 220), gap=2, anchor='m')
    bw = 980
    x0, x1 = cx - bw // 2, cx + bw // 2
    d.rectangle((x0, y + 22, x1, y + 38), fill=(8, 4, 4, 230))
    life, lag = 0.58, 0.66
    d.rectangle((x0, y + 24, x0 + int(bw * lag), y + 36), fill=(232, 208, 150, 255))          # what the last blow took
    for i in range(int(bw * life)):                                                           # blood to ember
        t = i / (bw * life)
        d.line((x0 + i, y + 24, x0 + i, y + 36), fill=(int(120 + 110 * t), int(8 + 60 * t), int(10 + 10 * t), 255))
    d.rectangle((x0 + int(bw * life) - 3, y + 20, x0 + int(bw * life), y + 40), fill=(255, 240, 200, 255))
    d.line((x0 - 30, y + 30, x0, y + 30), fill=gold, width=2)
    d.line((x1, y + 30, x1 + 30, y + 30), fill=gold, width=2)
    for x in (x0 - 38, x1 + 38):
        d.polygon(((x, y + 20), (x + 10, y + 30), (x, y + 40), (x - 10, y + 30)), fill=gold)
    for k in (1, 2):                                                                           # the two marks where he changes
        x = x0 + bw * k // 3
        d.polygon(((x, y + 14), (x + 6, y + 20), (x, y + 26), (x - 6, y + 20)), fill=gold)
    glow(im, l, 8, 0.9)
    # your three lives: flames in thin lanterns, one out; the hour between hairlines
    l = layer()
    d = ImageDraw.Draw(l)
    for i in range(3):
        x, y = 90 + i * 62, 70
        d.polygon(((x, y - 30), (x + 18, y), (x, y + 30), (x - 18, y)), outline=gold, width=2)
        if i < 2:
            d.polygon(((x, y - 16), (x + 9, y + 2), (x, y + 14), (x - 9, y + 2)), fill=(255, 150, 40, 255))
            d.polygon(((x, y - 6), (x + 4, y + 3), (x, y + 9), (x - 4, y + 3)), fill=(255, 236, 170, 255))
    d.line((W - 330, 70, W - 250, 70), fill=gold, width=1)
    d.line((W - 110, 70, W - 60, 70), fill=gold, width=1)
    spaced(d, (W - 180, 46), '11:57', font('georgia.ttf', 42), pale, gap=4, anchor='m')
    spaced(d, (W - 180, 96), 'UNTIL MIDNIGHT', font('georgia.ttf', 13), (200, 180, 150, 220), gap=5, anchor='m')
    glow(im, l, 7, 1.0)
    # the verdict: a black band and one word
    band = layer()
    d = ImageDraw.Draw(band)
    for i in range(170):
        a = int(215 * (1 - abs(i - 85) / 85) ** 0.6)
        d.line((0, 400 + i, W, 400 + i), fill=(0, 0, 0, a))
    im.alpha_composite(band)
    l = layer()
    d = ImageDraw.Draw(l)
    spaced(d, (W // 2, 438), 'TERMINATED', font('georgia.ttf', 92), (196, 34, 28, 255), gap=26, anchor='m')
    glow(im, l, 16, 1.3)
    return im.convert('RGB')


# ───────────────────────── 2 STRIKE ─────────────────────────
def strike():
    im = world(0.7, (1.0, 0.95, 0.95), 1.25)
    red = (236, 28, 36, 255)
    black = (8, 8, 10, 255)
    white = (250, 250, 246, 255)
    K = 0.22
    # a halftone burst behind the shout
    l = layer()
    d = ImageDraw.Draw(l)
    cx, cy = 1010, 500
    for gy in range(-22, 23):
        for gx in range(-34, 35):
            x, y = cx + gx * 22 + (gy % 2) * 11, cy + gy * 19
            r = 11 * (1 - np.hypot(gx / 34, gy / 22)) ** 1.0
            if r > 1:
                d.ellipse((x - r, y - r, x + r, y + r), fill=(236, 28, 36, 200))
    im.alpha_composite(l)
    # the Boss's slab: name and life, slanted
    l = layer()
    d = ImageDraw.Draw(l)
    d.rectangle((70, 44, 1010, 178), fill=black)
    d.rectangle((70, 44, 1010, 52), fill=white)
    d.text((104, 44), 'THE BOSS', font=font('impact.ttf', 96), fill=white)
    d.text((520, 62), 'C.E.O. // FLOOR 66', font=font('impact.ttf', 30), fill=red)
    d.rectangle((86, 186, 1030, 228), fill=black)
    for i in range(3):                                                # three phases, three blocks
        x0 = 94 + i * 312
        full = (1.0, 0.75, 0.0)[i]
        d.rectangle((x0, 194, x0 + 300, 220), fill=(60, 60, 64, 255))
        if full > 0:
            d.rectangle((x0, 194, x0 + int(300 * full), 220), fill=red)
            for sx in range(x0, x0 + int(300 * full), 26):            # the stripes of speed
                d.polygon(((sx + 14, 194), (sx + 20, 194), (sx + 10, 220), (sx + 4, 220)), fill=(255, 120, 110, 255))
    d.text((524, 100), 'PHASE 2', font=font('impact.ttf', 44), fill=white)
    im.alpha_composite(shear(l, K))
    # your lives and the clock, slanted the other way
    l = layer()
    d = ImageDraw.Draw(l)
    d.rectangle((W - 420, 60, W - 80, 170), fill=white)
    d.rectangle((W - 420, 160, W - 80, 174), fill=red)
    d.text((W - 400, 52), '11:57', font=font('impact.ttf', 104), fill=black)
    for i in range(3):
        x0 = W - 420 + i * 116
        d.rectangle((x0, 190, x0 + 104, 236), fill=black if i < 2 else (60, 60, 64, 255), outline=white, width=4)
        d.text((x0 + 14, 190), 'LIFE' if i < 2 else 'GONE', font=font('impact.ttf', 36), fill=white if i < 2 else red)
    im.alpha_composite(shear(l, -K))
    # the shout
    for off, col in (((14, 14), black), ((7, 7), red), ((0, 0), white)):
        l = layer()
        d = ImageDraw.Draw(l)
        d.text((620 + off[0], 330 + off[1]), 'SLAM!!', font=font('impact.ttf', 300), fill=col, stroke_width=10 if col == white else 0, stroke_fill=black)
        im.alpha_composite(shear(l, K).rotate(7, resample=Image.BICUBIC, center=(1010, 500)))
    # what to do
    l = layer()
    d = ImageDraw.Draw(l)
    d.rectangle((640, H - 150, 1300, H - 76), fill=red)
    d.rectangle((640, H - 150, 660, H - 76), fill=white)
    d.text((684, H - 152), 'HIT HIS FISTS — NOW!', font=font('impact.ttf', 58), fill=white)
    im.alpha_composite(shear(l, K))
    return im.convert('RGB')


# ───────────────────────── 3 BRUTAL ─────────────────────────
def brutal():
    im = world(0.5, (0.9, 0.95, 1.05), 1.15)
    red = (228, 22, 32, 255)
    white = (244, 244, 240, 255)
    black = (6, 6, 8, 255)
    l = layer()
    d = ImageDraw.Draw(l)
    # the company's red spine down the left edge
    d.rectangle((0, 0, 74, H), fill=red)
    spine = Image.new('RGBA', (H, 74), (0, 0, 0, 0))
    ImageDraw.Draw(spine).text((40, 16), 'BONE & MARROW HOLDINGS   ///   FLOOR 66   ///   EXIT INTERVIEW IN PROGRESS', font=font('bahnschrift.ttf', 34), fill=white)
    l.alpha_composite(spine.rotate(90, expand=True), (0, 0))
    # his name: enormous, tight, and his life as a field of squares
    d.text((120, 22), 'THE BOSS', font=font('ariblk.ttf', 150), fill=white)
    d.line((124, 210, 1150, 210), fill=white, width=3)
    total, left = 40, 23
    for i in range(total):
        x0 = 124 + i * 25.6
        if i < left:
            d.rectangle((x0, 226, x0 + 19, 262), fill=white if i < left - 1 else red)
        else:
            d.rectangle((x0, 226, x0 + 19, 262), outline=(150, 150, 150, 255), width=2)
    d.text((124, 276), 'INTEGRITY 23/40      PHASE 02/03      STATUS: HOSTILE', font=font('consolab.ttf', 22), fill=white)
    # the clock and your warnings: reversed boxes on the right
    d.rectangle((W - 470, 40, W - 70, 150), fill=white)
    d.text((W - 452, 44), '23:57:12', font=font('consolab.ttf', 84), fill=black)
    d.text((W - 468, 158), 'TIME TO MIDNIGHT  00:02:48', font=font('consolab.ttf', 22), fill=white)
    d.rectangle((W - 470, 200, W - 70, 262), fill=red)
    d.text((W - 452, 206), 'WARNINGS 2/3', font=font('ariblk.ttf', 40), fill=white)
    # the verdict: a red plate with white type
    d.rectangle((120, 520, 1500, 760), fill=red)
    d.text((150, 500), 'YOU ARE FIRED.', font=font('ariblk.ttf', 150), fill=white)
    d.rectangle((120, 772, 800, 812), fill=white)
    d.text((132, 776), 'RETURN TO YOUR DESK. TRY AGAIN.', font=font('consolab.ttf', 30), fill=black)
    # cross-hairs of a grid, like a form
    for x in range(124, W, 240):
        for y in range(360, H, 220):
            d.line((x - 8, y, x + 8, y), fill=(255, 255, 255, 90), width=1)
            d.line((x, y - 8, x, y + 8), fill=(255, 255, 255, 90), width=1)
    im.alpha_composite(l)
    a = np.asarray(im).astype(np.float32)
    a[::3] *= 0.86                                                    # scan lines
    return Image.fromarray(a.clip(0, 255).astype(np.uint8)).convert('RGB')


frames = [infernal(), strike(), brutal()]
for i, fr in enumerate(frames):
    fr.save(f'design/ui-style-{i + 1}.jpg', quality=90)
sheet = Image.new('RGB', (W // 2, (H // 2) * 3 + 20), (0, 0, 0))
for i, fr in enumerate(frames):
    sheet.paste(fr.resize((W // 2, H // 2), Image.LANCZOS), (0, i * (H // 2 + 10)))
sheet.save('design/ui-styles.jpg', quality=90)
print('wrote design/ui-style-1..3.jpg and design/ui-styles.jpg')
