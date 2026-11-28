"""Rubber stamps, as their ink lands on the screen: a word in a double frame, struck a little crooked, the ink thin in
places and pooled in others, with the spatter a hard blow throws.
  python -I tools/make_stamps.py -> art-src/ui/stamp-<name>.png"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUT = 'art-src/ui/'
os.makedirs(OUT, exist_ok=True)
FONT = os.environ.get('STAMP_FONT') or os.path.join(os.environ.get('FONT_DIR') or os.path.join(os.environ.get('WINDIR', ''), 'Fonts'), 'impact.ttf')
RED = (176, 16, 22)
GREEN = (24, 110, 60)
STAMPS = {'denied': ('DENIED', RED, -9), 'fired': ('FIRED', RED, -12), 'overtime': ('OVERTIME', RED, -6), 'urgent': ('URGENT', RED, 7),
          'approved': ('APPROVED', GREEN, -8), 'quit': ('I QUIT!', (20, 30, 120), -7), 'slam': ('SLAM!', RED, 5), 'crack': ('CRACK!', (20, 30, 120), -5),
          'jump': ('JUMP!', (20, 30, 120), 6), 'midnight': ('MIDNIGHT', RED, -4)}
rng = np.random.default_rng(9)


def grain(h, w, cell):
    g = rng.random((h // cell + 2, w // cell + 2))
    return np.asarray(Image.fromarray((g * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(np.float32) / 255


for name, (word, ink, angle) in STAMPS.items():
    font = ImageFont.truetype(FONT, 260)
    l, t, r, b = font.getbbox(word)
    tw, th = r - l, b - t
    pad, gap, edge = 70, 26, 22
    W, H = tw + pad * 2 + 80, th + pad * 2 + 80
    m = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(m)
    d.rounded_rectangle((20, 20, W - 20, H - 20), radius=36, outline=255, width=edge)
    d.rounded_rectangle((20 + edge + gap, 20 + edge + gap, W - 20 - edge - gap, H - 20 - edge - gap), radius=20, outline=255, width=8)
    d.text(((W - tw) / 2 - l, (H - th) / 2 - t), word, font=font, fill=255)
    a = np.asarray(m).astype(np.float32) / 255
    # the rubber never prints evenly: big patches where it barely touched, a fine tooth everywhere
    patch = grain(H, W, 90)
    tooth = grain(H, W, 3)
    a = a * np.clip((patch - 0.1) * 3.2, 0.6, 1.0) * np.clip(0.55 + tooth * 0.9, 0, 1)
    a = np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32) / 255
    img = np.zeros((H, W, 4), dtype=np.uint8)
    img[..., :3] = ink
    img[..., 3] = (np.clip(a * 1.15, 0, 1) * 235).astype(np.uint8)
    im = Image.fromarray(img).rotate(angle, expand=True, resample=Image.BICUBIC)
    # the spatter of the blow
    big = Image.new('RGBA', (im.width + 240, im.height + 240), (0, 0, 0, 0))
    big.paste(im, (120, 120), im)
    d = ImageDraw.Draw(big)
    for _ in range(46):
        ang = rng.uniform(0, 6.283)
        dist = rng.uniform(0.42, 0.62)
        x = big.width / 2 + np.cos(ang) * big.width * dist * rng.uniform(0.8, 1.0)
        y = big.height / 2 + np.sin(ang) * big.height * dist * rng.uniform(0.8, 1.0)
        s = rng.uniform(2, 13) ** 1.0
        d.ellipse((x - s, y - s * rng.uniform(0.6, 1.0), x + s, y + s * rng.uniform(0.6, 1.0)), fill=(*ink, int(rng.uniform(120, 230))))
    big.save(f'{OUT}stamp-{name}.png')
    print('stamp', name, big.size)
