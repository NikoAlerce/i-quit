"""A mock-up of the fight's screen: the paperwork (art-src/ui, from tools/blender/render_ui.py and tools/make_stamps.py)
laid over a real capture of the game. The world behind gets the PlayStation 1 pass; the papers stay sharp.
  python -I tools/ui_mockup.py [shot.jpg] -> design/ui-mockup.jpg"""
import sys
import numpy as np
from PIL import Image

U = 'art-src/ui/'
W, H = 1920, 1018
shot = Image.open(sys.argv[1] if len(sys.argv) > 1 else U + 'shot.jpg').convert('RGB').resize((W, H), Image.LANCZOS)

# the world: dark corners, then 15-bit colour with its ordered dither at half resolution
yy, xx = np.mgrid[0:H, 0:W]
r = np.hypot((xx - W / 2) / (W / 2), (yy - H / 2) / (H / 2))
img = np.asarray(shot).astype(np.float32) * np.clip(1.1 - 0.6 * r ** 2.2, 0, 1)[..., None]
small = Image.fromarray(img.clip(0, 255).astype(np.uint8)).resize((W // 2, H // 2), Image.BOX)
a = np.asarray(small).astype(np.float32)
bayer = np.array([[-4, 0, -3, 1], [2, -2, 3, -1], [-3, 1, -4, 0], [3, -1, 2, -2]], dtype=np.float32)
d = np.tile(bayer, (a.shape[0] // 4 + 1, a.shape[1] // 4 + 1))[:a.shape[0], :a.shape[1], None]
a = (np.floor(np.clip(a + d, 0, 255) / 8) * 8 + 4).clip(0, 255).astype(np.uint8)
shot = Image.fromarray(a).resize((W, H), Image.NEAREST).convert('RGBA')


def piece(name, width=None, turn=0):
    im = Image.open(U + name + '.png').convert('RGBA')
    if width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    if turn:
        im = im.rotate(turn, expand=True, resample=Image.BICUBIC)
    return im


def put(im, x, y):
    shot.alpha_composite(im, (int(x), int(y)))


# your letter of resignation, across the top: the first signature done and approved, the second half written
letter = piece('letter', 900)
lx, ly = (W - letter.width) // 2, 2
put(letter, lx, ly)
k = letter.width / (31.6 * 60)          # mock-up pixels per render pixel
cx, cy = lx + letter.width / 2, ly + letter.height / 2
for i, (x_cm, done) in enumerate(zip((-9.7, 0.0, 9.7), (1.0, 0.55, 0.0))):
    if done <= 0:
        continue
    sig = piece(f'sig-{i + 1}', int(8.6 * 60 * k))
    sig = sig.crop((0, 0, int(sig.width * done), sig.height))
    put(sig, cx + (x_cm - 4.3) * 60 * k, cy + 2.55 * 60 * k - sig.height / 2)
ok = piece('stamp-approved', 150, turn=4)
put(ok, cx + (-9.7 + 1.0) * 60 * k, cy - 1.6 * 60 * k)

# the warnings he has stapled on you
put(piece('warning-1', 300), 30, 150)
put(piece('warning-2', 300), 78, 300)

# your time card, the hour punched in red
card = piece('timecard', 215)
tx, ty = W - card.width - 40, 150
put(card, tx, ty)
digits = piece('ink-digits')
dw = digits.width / 11
x = tx + 86
for ch in '11:57':
    i = '0123456789:'.index(ch)
    dg = digits.crop((int(i * dw), 0, int((i + 1) * dw), digits.height)).resize((22, 31), Image.LANCZOS)
    put(dg, x, ty + 124)
    x += 19

# what he says, and the blow
memo = piece('memo-denied', 600)
put(memo, (W - memo.width) // 2, ly + letter.height - 6)
slam = piece('stamp-denied', 560)
put(slam, W // 2 + 90, 520)

shot.convert('RGB').save('design/ui-mockup.jpg', quality=92)
print('wrote design/ui-mockup.jpg')
