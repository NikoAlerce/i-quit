"""The fight's screen, held to the standard of today's best action games: restraint. One accent colour, a fine
grotesque with wide tracking, hairlines, dark glass, light that blooms, nothing that shouts unless something happened.
Drawn at twice the size and brought down, so every edge is clean.
  python -I tools/ui_frame.py [shot.jpg] -> design/ui-frame.jpg"""
import os
import sys
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

S = 2                                  # supersampling
W, H = 1920 * S, 1018 * S
FONT = os.environ.get('FRAME_FONT') or os.path.join(os.environ.get('FONT_DIR') or os.path.join(os.environ.get('WINDIR', ''), 'Fonts'), 'bahnschrift.ttf')
BONE = (237, 230, 214)
HOT = (255, 86, 30)
EMBER = (255, 176, 84)
rng = np.random.default_rng(2)


def f(size, style='SemiBold'):
    ft = ImageFont.truetype(FONT, int(size * S))
    try:
        ft.set_variation_by_name(style)
    except Exception:
        pass
    return ft


def layer():
    return Image.new('RGBA', (W, H), (0, 0, 0, 0))


def tracked(d, x, y, text, font, fill, track=0.0, anchor='l'):
    """Text with tracking (in ems of the font size); returns its width."""
    gap = font.size * track
    ws = [d.textlength(c, font=font) for c in text]
    total = sum(ws) + gap * (len(text) - 1)
    x = x * S - (total / 2 if anchor == 'm' else total if anchor == 'r' else 0)
    for c, w in zip(text, ws):
        d.text((x, y * S), c, font=font, fill=fill)
        x += w + gap
    return total / S


def bloom(base, lay, radius, gain=1.0):
    g = lay.filter(ImageFilter.GaussianBlur(radius * S))
    if gain != 1.0:
        g.putalpha(g.split()[3].point(lambda v: int(min(255, v * gain))))
    base.alpha_composite(g)
    base.alpha_composite(lay)


# ───────────────────────── the world, graded ─────────────────────────
src = Image.open(sys.argv[1] if len(sys.argv) > 1 else 'art-src/ui/shot.jpg').convert('RGB').resize((W, H), Image.LANCZOS)
a = np.asarray(src).astype(np.float32) / 255
lum = a.mean(axis=2, keepdims=True)
a = a * 0.86 + (1 - lum) * np.array([-0.02, 0.01, 0.05]) + lum * np.array([0.05, 0.01, -0.03])   # cold shadows, warm lights
a = (a - 0.5) * 1.12 + 0.47
yy, xx = np.mgrid[0:H, 0:W]
r = np.hypot((xx - W / 2) / (W / 2), (yy - H / 2) / (H / 2))
a *= np.clip(1.08 - 0.62 * r ** 2.4, 0, 1)[..., None]
a *= (1 - 0.55 * np.clip((yy - H * 0.72) / (H * 0.28), 0, 1) ** 1.6)[..., None]                    # the foot of the screen sinks, the bar reads
a *= (1 - 0.35 * np.clip((H * 0.14 - yy) / (H * 0.14), 0, 1) ** 1.5)[..., None]
img = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).convert('RGBA')
hi = Image.fromarray((np.clip((a - 0.62) * 3, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(14 * S))
img = Image.fromarray(np.clip(np.asarray(img.convert('RGB')).astype(int) + np.asarray(hi).astype(int) // 2, 0, 255).astype(np.uint8)).convert('RGBA')

# ───────────────────────── the Boss: name, title, life ─────────────────────────
cx = 960
by = 902                                # the bar's top
bw, bh = 1040, 10
x0 = cx - bw // 2
seg_gap = 8
seg_w = (bw - 2 * seg_gap) / 3
life = [1.0, 0.46, 0.0]                 # phase one spent... he is in his second third (read right to left: what is left)
left = [0.0, 0.62, 1.0]                 # how much of each third is still his
ghost = [0.0, 0.74, 1.0]                # where it was before the last blow

l = layer()
d = ImageDraw.Draw(l)
# emblem: a diamond with a tie in it
ex, ey = x0 - 44, by - 22
d.polygon([((ex) * S, (ey - 26) * S), ((ex + 26) * S, ey * S), (ex * S, (ey + 26) * S), ((ex - 26) * S, ey * S)], outline=(*BONE, 230), width=2 * S // 2 + 1)
d.polygon([((ex - 5) * S, (ey - 12) * S), ((ex + 5) * S, (ey - 12) * S), ((ex + 3) * S, (ey - 6) * S), ((ex + 7) * S, (ey + 8) * S), (ex * S, (ey + 15) * S),
           ((ex - 7) * S, (ey + 8) * S), ((ex - 3) * S, (ey - 6) * S)], fill=(*HOT, 255))
tracked(d, x0, by - 62, 'THE BOSS', f(34, 'Bold'), (*BONE, 255), track=0.26)
tracked(d, x0 + 2, by - 24, 'CHIEF EXECUTIVE', f(12.5, 'SemiBold'), (*HOT, 255), track=0.42)
tracked(d, x0 + bw, by - 24, 'PHASE  II  /  III', f(12.5, 'SemiBold'), (*BONE, 190), track=0.42, anchor='r')
img.alpha_composite(l)

track_l = layer()
d = ImageDraw.Draw(track_l)
fill_l = layer()
df = ImageDraw.Draw(fill_l)
for i in range(3):
    sx = x0 + i * (seg_w + seg_gap)
    d.rectangle((sx * S, by * S, (sx + seg_w) * S, (by + bh) * S), fill=(10, 10, 12, 190))
    d.rectangle((sx * S, by * S, (sx + seg_w) * S, (by + bh) * S), outline=(*BONE, 70), width=1)
    if ghost[i] > left[i]:
        df.rectangle(((sx + seg_w * left[i]) * S, (by + 1) * S, (sx + seg_w * ghost[i]) * S, (by + bh - 1) * S), fill=(*BONE, 150))
    if left[i] > 0:
        w_px = int(seg_w * left[i] * S)
        grad = np.zeros((int((bh - 2) * S), w_px, 4), dtype=np.uint8)
        t = np.linspace(0, 1, w_px)[None, :]
        v = (1 - np.abs(np.linspace(-1, 1, grad.shape[0]))[:, None] ** 2 * 0.45)
        grad[..., 0] = np.clip((150 + 105 * t) * v, 0, 255)
        grad[..., 1] = np.clip((16 + 90 * t ** 1.5) * v, 0, 255)
        grad[..., 2] = np.clip((14 + 30 * t ** 3) * v, 0, 255)
        grad[..., 3] = 255
        fill_l.paste(Image.fromarray(grad), (int(sx * S), int((by + 1) * S)))
        df.line((sx * S, (by + 1) * S + 1, (sx + seg_w * left[i]) * S, (by + 1) * S + 1), fill=(255, 220, 190, 150), width=1)   # a light along its top
        if left[i] < 1:
            ex2 = (sx + seg_w * left[i]) * S
            df.rectangle((ex2 - 2 * S, (by - 3) * S, ex2, (by + bh + 3) * S), fill=(255, 244, 224, 255))                       # the live edge
img.alpha_composite(track_l)
bloom(img, fill_l, 9, 1.25)

# hairlines that carry the bar out to the sides, and the three marks
l = layer()
d = ImageDraw.Draw(l)
d.line(((x0 - 150) * S, (by + bh / 2) * S, (x0 - 86) * S, (by + bh / 2) * S), fill=(*BONE, 90), width=1)
d.line(((x0 + bw + 14) * S, (by + bh / 2) * S, (x0 + bw + 150) * S, (by + bh / 2) * S), fill=(*BONE, 90), width=1)
for i in range(3):
    sx = x0 + i * (seg_w + seg_gap) + seg_w / 2
    tracked(d, sx, by + 20, ('I', 'II', 'III')[i], f(10.5), (*(HOT if i == 1 else BONE), 255 if i == 1 else 110), track=0.3, anchor='m')
img.alpha_composite(l)

# ───────────────────────── you: three lives, low on the right ─────────────────────────
l = layer()
d = ImageDraw.Draw(l)
px, py = 1920 - 250, 902
tracked(d, px, py - 26, 'YOU', f(12.5), (*BONE, 200), track=0.42)
for i in range(3):
    xx0 = px + i * 62
    if i < 2:
        d.rectangle((xx0 * S, py * S, (xx0 + 52) * S, (py + 10) * S), fill=(*BONE, 255))
    else:
        d.rectangle((xx0 * S, py * S, (xx0 + 52) * S, (py + 10) * S), outline=(*BONE, 110), width=1)
bloom(img, l, 6, 0.7)

# ───────────────────────── the hour: a ring that closes at midnight ─────────────────────────
l = layer()
d = ImageDraw.Draw(l)
rx, ry, rr = 960, 74, 40
box = ((rx - rr) * S, (ry - rr) * S, (rx + rr) * S, (ry + rr) * S)
d.ellipse(box, outline=(*BONE, 60), width=2 * S)
d.arc(box, start=-90, end=-90 + 360 * 0.44, fill=(*HOT, 255), width=3 * S)
for k in range(12):
    ang = math.radians(k * 30 - 90)
    d.line(((rx + math.cos(ang) * (rr + 6)) * S, (ry + math.sin(ang) * (rr + 6)) * S, (rx + math.cos(ang) * (rr + 10)) * S, (ry + math.sin(ang) * (rr + 10)) * S), fill=(*BONE, 120), width=1)
tracked(d, rx, ry - 14, '11:57', f(21, 'Bold'), (*BONE, 255), track=0.04, anchor='m')
tracked(d, rx, ry + 60, 'MIDNIGHT IN  02:48', f(11.5), (*BONE, 170), track=0.4, anchor='m')
bloom(img, l, 7, 0.8)

# ───────────────────────── what is coming, and what to do ─────────────────────────
l = layer()
d = ImageDraw.Draw(l)
ax, ay = 1920 - 560, 432
tracked(d, ax, ay, 'INCOMING', f(13), (*HOT, 255), track=0.5)
d.line((ax * S, (ay + 24) * S, (ax + 330) * S, (ay + 24) * S), fill=(*BONE, 120), width=1)
tracked(d, ax - 4, ay + 26, 'SLAM', f(104, 'Bold Condensed'), (*BONE, 255), track=0.06)
d.rectangle((ax * S, (ay + 146) * S, (ax + 330) * S, (ay + 149) * S), fill=(40, 40, 44, 255))
d.rectangle((ax * S, (ay + 146) * S, (ax + 214) * S, (ay + 149) * S), fill=(*HOT, 255))                 # how long until it lands
tracked(d, ax, ay + 160, 'LEAVE THE RING', f(13), (*BONE, 210), track=0.36)
bloom(img, l, 10, 0.75)

l = layer()
d = ImageDraw.Draw(l)
hx, hy = 960, 812
label = 'HIT HIS FISTS'
tw = tracked(ImageDraw.Draw(layer()), 0, 0, label, f(14), (0, 0, 0, 0), track=0.4)
total = 44 + 14 + tw
sx = hx - total / 2
d.rounded_rectangle((sx * S, (hy - 4) * S, (sx + 44) * S, (hy + 24) * S), radius=5 * S, outline=(*BONE, 230), width=2)
tracked(d, sx + 22, hy + 1, 'LMB', f(11.5, 'Bold'), (*BONE, 255), track=0.12, anchor='m')
tracked(d, sx + 58, hy, label, f(14), (*BONE, 255), track=0.4)
bloom(img, l, 6, 0.6)

# a hit: the number it took, small and exact, by his hand
l = layer()
d = ImageDraw.Draw(l)
tracked(d, 742, 566, '–1', f(30, 'Bold'), (*EMBER, 255), track=0.02)
bloom(img, l, 8, 1.2)

# the frame's four corners
l = layer()
d = ImageDraw.Draw(l)
m, n = 34, 26
for (qx, qy, sx_, sy_) in ((m, m, 1, 1), (1920 - m, m, -1, 1), (m, 1018 - m, 1, -1), (1920 - m, 1018 - m, -1, -1)):
    d.line((qx * S, qy * S, (qx + n * sx_) * S, qy * S), fill=(*BONE, 110), width=1)
    d.line((qx * S, qy * S, qx * S, (qy + n * sy_) * S), fill=(*BONE, 110), width=1)
img.alpha_composite(l)

out = img.convert('RGB').resize((1920, 1018), Image.LANCZOS)
g = np.asarray(out).astype(np.float32) + rng.normal(0, 3.2, (1018, 1920, 1))                            # film grain
Image.fromarray(g.clip(0, 255).astype(np.uint8)).save('design/ui-frame.jpg', quality=93)
print('wrote design/ui-frame.jpg')
