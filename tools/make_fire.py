"""The fire in the Boss's eyes as a looping flipbook, painted by code: tongues of flame rising and licking out of a hot
root, turbulent (domain-warped noise carried upward), coloured by heat from deep red through orange to a white heart.

  python -I tools/make_fire.py
      -> assets/textures/fire-sheet.png     2048 x 2048, 8 x 8 frames left to right, top to bottom; each frame a flame
                                            256 wide x 512 tall squeezed to 256 x 256 (the card that shows it is 1:2)
      -> design/fire-sheet-preview.png      the sheet over black, and design/fire-frames.png, four frames at full size

The loop is exact: every layer of noise is periodic upward, and in 64 frames each one rises by a whole number of its
periods, so frame 63 runs into frame 0. The picture's colour is the flame's light and its alpha how much of it there is,
so drawn as emissive with that alpha over the dark it reads like added light. The bytes are raised for the Explorer,
which shows emissive pictures brighter than they are (tools/blender/stage.py, for_explorer)."""
import os
import numpy as np
from PIL import Image

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
rng = np.random.default_rng(21)
FW, FH = 256, 512
N = 64

EXP_B = np.array([0, 17, 34, 51, 68, 85, 102, 119, 136, 153, 170, 187, 204, 221, 238, 255], dtype=np.float32)
EXP_D = np.array([0, 23, 59, 99, 131, 158, 184, 203, 216, 225, 232, 237, 240, 243, 245, 247], dtype=np.float32)


def for_explorer(d):
    return np.interp(np.clip(d * 255, 0, 247), EXP_D, EXP_B) / 255


class Periodic:
    """Smooth value noise on a lattice that wraps in both directions (gx cells across, gy cells up)."""

    def __init__(self, gx, gy):
        self.g = rng.random((gy, gx)).astype(np.float32)
        self.gx, self.gy = gx, gy

    def __call__(self, u, v):  # u, v in cells (any real); wraps
        x0 = np.floor(u).astype(int)
        y0 = np.floor(v).astype(int)
        fx = u - x0
        fy = v - y0
        fx = fx * fx * (3 - 2 * fx)
        fy = fy * fy * (3 - 2 * fy)
        g = self.g
        a = g[y0 % self.gy, x0 % self.gx]
        b = g[y0 % self.gy, (x0 + 1) % self.gx]
        c = g[(y0 + 1) % self.gy, x0 % self.gx]
        d = g[(y0 + 1) % self.gy, (x0 + 1) % self.gx]
        return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def fbm(layers, u, v, t, rise):
    """Octaves of periodic noise; octave k rises rise[k] whole periods over the loop (t in 0..1)."""
    out = 0.0
    amp = 1.0
    tot = 0.0
    for (nz, (sx, sy)), r in zip(layers, rise):
        out = out + nz(u * sx, (v - t * r) * sy) * amp
        tot += amp
        amp *= 0.55
    return out / tot


# the layers: (noise, (cells across the frame, cells up the frame per unit))
def make_layers(base_x, base_y, octaves):
    ls = []
    for k in range(octaves):
        cx, cy = base_x * 2 ** k, base_y * 2 ** k
        ls.append((Periodic(cx, cy), (cx, cy)))
    return ls


shape_l = make_layers(4, 3, 5)
warp_l = make_layers(2, 1, 4)
# each octave of the flame rises 2^k * 3 whole frames-heights over the loop (finer licks rise faster); the warp drifts
RISE_S = [3, 5, 8, 13, 21]
RISE_W = [1, 2, 3, 5]

v, u = np.mgrid[0:FH, 0:FW].astype(np.float32)
v = 1 - (v + 0.5) / FH        # 0 at the bottom, 1 at the top
u = (u + 0.5) / FW            # 0..1 across
x = (u - 0.5) * 2             # -1..1


def heat_colour(h):
    """heat 0..1 -> light (linear-ish display values): smoky red, orange, yellow, white heart"""
    stops = np.array([0.0, 0.2, 0.45, 0.7, 0.9, 1.0])
    cols = np.array([[0.0, 0.0, 0.0], [0.45, 0.04, 0.01], [0.95, 0.22, 0.03], [1.0, 0.52, 0.08], [1.0, 0.82, 0.38], [1.0, 0.97, 0.88]])
    return np.stack([np.interp(h, stops, cols[:, i]) for i in range(3)], -1)


frames = []
for i in range(N):
    t = i / N
    # the warp: the whole flame sways and twists
    wx = fbm(warp_l, u, v, t, RISE_W) - 0.5
    wy = fbm(warp_l, u + 0.37, v + 0.21, t, RISE_W) - 0.5
    uu = u + wx * 0.38 * (0.25 + v)
    vv = v + wy * 0.25
    n = fbm(shape_l, uu, vv, t, RISE_S)
    # the body: a rounded root, widest a little above it, thinning and breaking up as it rises
    width = 0.58 * np.clip(v / 0.14, 0, 1) ** 0.45 * (1 - v) ** 0.7 + 0.02
    xs = (x + wx * 0.7 * v) / width
    body = np.clip(1 - xs ** 2, 0, 1) ** 0.8
    ridge = 1 - np.abs(2 * n - 1)            # sharp creases: the tongues
    h = body * (1.1 - v * 1.0) * (0.45 + 0.9 * ridge ** 2) - (1 - n) * (0.35 + v * 0.8)
    h = np.clip(h * 1.35, 0, 1)
    # licks that tear loose above the body
    lick = np.clip((ridge - 0.72) * 3.5, 0, 1) * np.clip((n - 0.45) * 3, 0, 1) * np.clip(1 - np.abs(x) * 1.3, 0, 1) * (1 - v) ** 1.5
    h = np.maximum(h, lick * 0.75)
    col = heat_colour(h)
    alpha = np.clip(h * 1.4, 0, 1) ** 1.2
    frames.append(np.concatenate([col, alpha[..., None]], -1))
    print('frame', i, round(float(h.max()), 2))

sheet = np.zeros((8 * 256, 8 * 256, 4), np.float32)
prev = np.zeros((8 * 256, 8 * 256, 3), np.float32)
for i, f in enumerate(frames):
    sq = 0.5 * (f[0::2] + f[1::2])        # 256 x 512 -> 256 x 256
    r, c = divmod(i, 8)
    sl = (slice(r * 256, (r + 1) * 256), slice(c * 256, (c + 1) * 256))
    out = sq.copy()
    out[..., :3] = for_explorer(np.where(sq[..., 3:4] > 0, sq[..., :3], 0))
    sheet[sl] = out
    prev[sl] = sq[..., :3] * sq[..., 3:4]
Image.fromarray((sheet * 255 + 0.5).astype(np.uint8), 'RGBA').save(os.path.join(ROOT, 'assets', 'textures', 'fire-sheet.png'))
Image.fromarray((prev * 255 + 0.5).astype(np.uint8), 'RGB').save(os.path.join(ROOT, 'design', 'fire-sheet-preview.png'))
strip = np.concatenate([frames[k][..., :3] * frames[k][..., 3:4] for k in (0, 16, 32, 48)], axis=1)
Image.fromarray((strip * 255 + 0.5).astype(np.uint8), 'RGB').save(os.path.join(ROOT, 'design', 'fire-frames.png'))
print('wrote fire-sheet.png')
