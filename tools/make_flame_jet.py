"""The Boss's breath of fire, painted by code: one gout of flame through its whole short life, as a 64-frame flipbook
for the particles of the jet (src/bossFx.ts plays it once over each particle's life).

  python -I tools/make_flame_jet.py
      -> assets/textures/fx-flamejet.png   2048 x 2048, 8 x 8 frames left to right, top to bottom (256 x 256 each)
      -> design/fight-flamejet-frames.png  every 4th frame over black, to look at

Frame 0 is the gout as it leaves the mouth: small, dense, white-hot. Through the frames it swells, tears into licking
tongues (domain-warped noise, the same family as tools/make_fire.py), cools through yellow and orange to a deep red
and thins into wisps. Nothing in it is round: the edge is ragged at every frame, so a jet of a few hundred of them
overlapping reads as one roaring stream and no single sprite can be picked out. The colour is the flame's light and
the alpha how much of it there is (drawn additive)."""
import os
import numpy as np
from PIL import Image

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
rng = np.random.default_rng(4646)
F = 256
N = 64


class Noise3:
    """Smooth value noise on a 3D lattice (x, y, time), periodic in x and y."""

    def __init__(self, g, gt):
        self.g = rng.random((gt, g, g)).astype(np.float32)
        self.n, self.nt = g, gt

    def __call__(self, u, v, w):
        n, nt, g = self.n, self.nt, self.g
        x0 = np.floor(u).astype(int)
        y0 = np.floor(v).astype(int)
        z0 = int(np.floor(w))
        fx = u - x0
        fy = v - y0
        fz = w - z0
        fx = fx * fx * (3 - 2 * fx)
        fy = fy * fy * (3 - 2 * fy)
        fz = fz * fz * (3 - 2 * fz)

        def plane(z):
            a = g[z % nt][y0 % n, x0 % n]
            b = g[z % nt][y0 % n, (x0 + 1) % n]
            c = g[z % nt][(y0 + 1) % n, x0 % n]
            d = g[z % nt][(y0 + 1) % n, (x0 + 1) % n]
            return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy

        return plane(z0) * (1 - fz) + plane(z0 + 1) * fz


def fbm(noises, u, v, w):
    s, amp, tot = 0.0, 1.0, 0.0
    for i, nz in enumerate(noises):
        s = s + amp * nz(u * 2 ** i, v * 2 ** i, w * (1 + 0.6 * i))
        tot += amp
        amp *= 0.55
    return s / tot


def heat(t):
    """0 nothing .. 1 white: deep red, orange, yellow, white"""
    t = np.clip(t, 0, 1)[..., None]
    stops = np.array([[0.0, 0.0, 0.0], [0.45, 0.04, 0.01], [0.95, 0.22, 0.03], [1.0, 0.55, 0.08], [1.0, 0.85, 0.35], [1.0, 0.98, 0.85]], np.float32)
    x = t * (len(stops) - 1)
    i = np.clip(np.floor(x).astype(int), 0, len(stops) - 2)
    f = x - i
    return stops[i[..., 0]] * (1 - f) + stops[i[..., 0] + 1] * f


warpA = [Noise3(6, 8) for _ in range(3)]
warpB = [Noise3(6, 8) for _ in range(3)]
body = [Noise3(5, 8) for _ in range(4)]

y, x = np.mgrid[0:F, 0:F].astype(np.float32)
u = (x + 0.5) / F * 2 - 1
v = (y + 0.5) / F * 2 - 1
r = np.hypot(u, v)
ang = np.arctan2(v, u)

sheet = np.zeros((F * 8, F * 8, 4), np.float32)
for k in range(N):
    a = k / (N - 1)                      # age 0..1
    w = a * 7.0                          # time through the noise
    # the domain warp grows with age: young gouts are compact, old ones torn into tongues
    wa = fbm(warpA, u * 2.2 + 3, v * 2.2, w) - 0.5
    wb = fbm(warpB, u * 2.2, v * 2.2 + 5, w) - 0.5
    amt = 0.25 + 0.9 * a
    uu = u + wa * amt
    vv = v + wb * amt
    rr = np.hypot(uu, vv)
    size = 0.38 + 0.5 * a ** 0.7         # how far the gout reaches in its frame
    n = fbm(body, uu * 3 + 11, vv * 3, w)
    # a ragged mass: radial falloff cut by noise, tongues licking out along random directions
    tongues = 0.5 + 0.5 * np.sin(ang * 5 + n * 6 + a * 4)
    edge = size * (0.75 + 0.45 * tongues * (0.4 + a))
    dens = np.clip((edge - rr) / (0.18 + 0.25 * a), 0, 1) * np.clip(n * 1.6 - 0.15 - 0.45 * a, 0, 1)
    # a young gout has a solid white-hot heart
    dens = np.maximum(dens, np.clip(1 - rr / (size * 0.6), 0, 1) ** 0.7 * (1 - a) ** 1.5)
    # it thins as it ages, holes open in it
    dens *= np.clip(1.25 - a * 0.9, 0, 1)
    hot = np.clip((1 - rr / max(size, 1e-3)) * (1.25 - a * 1.1) + (n - 0.5) * 0.6, 0, 1)
    rgb = heat(0.15 + 0.85 * hot * (0.55 + 0.45 * dens))
    alpha = np.clip(dens * (1.1 - 0.3 * a), 0, 1)
    # soft frame border so nothing is ever cut square
    alpha *= np.clip((1 - r) / 0.12, 0, 1)
    cy, cx = divmod(k, 8)
    sheet[cy * F:(cy + 1) * F, cx * F:(cx + 1) * F, :3] = rgb
    sheet[cy * F:(cy + 1) * F, cx * F:(cx + 1) * F, 3] = alpha

img = Image.fromarray((np.clip(sheet, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
img.save(os.path.join(ROOT, 'assets', 'textures', 'fx-flamejet.png'), optimize=True)

prev = Image.new('RGB', (F * 8, F * 2), (0, 0, 0))
for i, k in enumerate(range(0, N, 4)):
    cy, cx = divmod(k, 8)
    fr = img.crop((cx * F, cy * F, (cx + 1) * F, (cy + 1) * F))
    bg = Image.new('RGB', (F, F), (0, 0, 0))
    a = np.asarray(fr).astype(np.float32) / 255
    add = np.clip(a[..., :3] * a[..., 3:4], 0, 1)
    prev.paste(Image.fromarray((add * 255).astype(np.uint8)), ((i % 8) * F, (i // 8) * F))
prev.save(os.path.join(ROOT, 'design', 'fight-flamejet-frames.png'))
print('fx-flamejet.png', img.size)
