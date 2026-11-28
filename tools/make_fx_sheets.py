"""Sprite sheets for the Boss's breath of fire and his cigar smoke, played by particles (src/bossFx.ts).
  python -I tools/make_fx_sheets.py
      -> assets/textures/fx-firebreath.png   1024 x 1024, 4 x 4 frames: a ball of flame born white-hot, swelling,
                                             tearing into tongues and cooling to dark red smoke as it goes
      -> assets/textures/fx-smokepuff.png    1024 x 1024, 4 x 4 frames: a puff of smoke curling open and thinning
      -> design/fx-sheets-preview.png        both over black
Each frame is one moment of a particle's life (the particle plays them in order). Fire: colour is its light (bytes
raised for the Explorer, see tools/blender/stage.py) and alpha how much of it there is; smoke: white, shape in alpha."""
import os
import numpy as np
from PIL import Image

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
rng = np.random.default_rng(9)
F = 256
EXP_B = np.array([0, 17, 34, 51, 68, 85, 102, 119, 136, 153, 170, 187, 204, 221, 238, 255], dtype=np.float32)
EXP_D = np.array([0, 23, 59, 99, 131, 158, 184, 203, 216, 225, 232, 237, 240, 243, 245, 247], dtype=np.float32)


def for_explorer(d):
    return np.interp(np.clip(d * 255, 0, 247), EXP_D, EXP_B) / 255


def noise(size, cells, seed):
    r = np.random.default_rng(seed)
    out = np.zeros((size, size), np.float32)
    amp = tot = 0.0
    amp = 1.0
    for o in range(5):
        n = cells * 2 ** o
        g = r.random((n + 1, n + 1)).astype(np.float32)
        t = np.linspace(0, n, size, endpoint=False)
        i = t.astype(int)
        f = t - i
        f = f * f * (3 - 2 * f)
        a = g[i][:, i] * (1 - f)[None, :] + g[i][:, i + 1] * f[None, :]
        b = g[i + 1][:, i] * (1 - f)[None, :] + g[i + 1][:, i + 1] * f[None, :]
        out += (a * (1 - f)[:, None] + b * f[:, None]) * amp
        tot += amp
        amp *= 0.55
    return out / tot


yy, xx = np.mgrid[0:F, 0:F].astype(np.float32)
cx = cy = (F - 1) / 2
r = np.hypot(xx - cx, yy - cy) / (F / 2)
ang = np.arctan2(yy - cy, xx - cx)
n1, n2, n3 = noise(F, 3, 1), noise(F, 5, 2), noise(F, 8, 3)


def heat(h):
    stops = np.array([0.0, 0.18, 0.4, 0.65, 0.85, 1.0])
    cols = np.array([[0, 0, 0], [0.35, 0.03, 0.01], [0.95, 0.2, 0.03], [1.0, 0.5, 0.08], [1.0, 0.8, 0.35], [1.0, 0.96, 0.85]])
    return np.stack([np.interp(h, stops, cols[:, i]) for i in range(3)], -1)


fire = np.zeros((4 * F, 4 * F, 4), np.float32)
smoke = np.zeros((4 * F, 4 * F, 4), np.float32)
prev = np.zeros((4 * F, 8 * F, 3), np.float32)
for k in range(16):
    t = k / 15.0
    # the ball swells, its edge torn by noise that grows rougher as it ages
    radius = 0.7 + 0.25 * t
    warp = (n1 - 0.5) * (0.35 + 0.5 * t) + (n2 - 0.5) * 0.25
    body = np.clip(1 - (r + warp * 0.6) / radius, 0, 1)
    tongues = np.clip((n3 - 0.45) * 3, 0, 1) * np.clip(1 - r / (radius + 0.25), 0, 1)
    h = np.clip(body * (2.0 - 1.4 * t) + tongues * 0.45 * (1 - t) - (1 - n2) * 0.25 * t, 0, 1)
    col = heat(h)
    a = np.clip(h * 1.8, 0, 1) * (1 - t ** 3)
    rr, cc = divmod(k, 4)
    sl = (slice(rr * F, (rr + 1) * F), slice(cc * F, (cc + 1) * F))
    fire[sl] = np.concatenate([for_explorer(col), a[..., None]], -1)
    prev[rr * F:(rr + 1) * F, cc * F:(cc + 1) * F] = col * a[..., None]
    # smoke: a soft curl that opens and thins
    sr = 0.35 + 0.55 * t
    sw = (n2 - 0.5) * (0.5 + 0.4 * t) + 0.15 * np.sin(ang * 3 + t * 4) * t
    sa = np.clip(1 - (r + sw * 0.7) / sr, 0, 1) ** 1.3 * (0.55 + 0.45 * n3) * (1 - t) ** 1.2 * 0.85
    smoke[sl] = np.concatenate([np.ones((F, F, 3)), sa[..., None]], -1)
    prev[rr * F:(rr + 1) * F, 4 * F + cc * F:4 * F + (cc + 1) * F] = sa[..., None] * 0.8
Image.fromarray((fire * 255 + 0.5).astype(np.uint8), 'RGBA').save(os.path.join(ROOT, 'assets', 'textures', 'fx-firebreath.png'))
Image.fromarray((smoke * 255 + 0.5).astype(np.uint8), 'RGBA').save(os.path.join(ROOT, 'assets', 'textures', 'fx-smokepuff.png'))
Image.fromarray((np.clip(prev, 0, 1) * 255).astype(np.uint8), 'RGB').resize((1024, 512)).save(os.path.join(ROOT, 'design', 'fx-sheets-preview.png'))
print('wrote fx-firebreath.png, fx-smokepuff.png')
