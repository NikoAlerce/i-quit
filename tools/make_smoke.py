"""A soft wisp of smoke for the cigar's particles: assets/textures/fx-smoke.png (128 x 128, white, the shape in alpha).
  python -I tools/make_smoke.py"""
import os
import numpy as np
from PIL import Image

rng = np.random.default_rng(3)
S = 128


def noise(octaves=5):
    out = np.zeros((S, S))
    amp = tot = 0.0
    amp = 1.0
    for o in range(octaves):
        n = 2 ** (o + 2)
        g = rng.random((n + 1, n + 1))
        g[-1, :] = g[0, :]
        g[:, -1] = g[:, 0]
        t = np.linspace(0, n, S, endpoint=False)
        i = t.astype(int)
        f = t - i
        f = f * f * (3 - 2 * f)
        a = g[i][:, i] * (1 - f)[None, :] + g[i][:, i + 1] * f[None, :]
        b = g[i + 1][:, i] * (1 - f)[None, :] + g[i + 1][:, i + 1] * f[None, :]
        out += (a * (1 - f)[:, None] + b * f[:, None]) * amp
        tot += amp
        amp *= 0.55
    return out / tot


yy, xx = np.mgrid[0:S, 0:S]
r = np.hypot(xx - S / 2 + 0.5, yy - S / 2 + 0.5) / (S / 2)
n = noise()
alpha = np.clip((n - 0.35) * 2.2, 0, 1) * np.clip(1 - r, 0, 1) ** 1.6
alpha = alpha / alpha.max() * 0.9
px = np.zeros((S, S, 4), dtype=np.uint8)
px[..., :3] = 255
px[..., 3] = (alpha * 255).astype(np.uint8)
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'textures', 'fx-smoke.png')
Image.fromarray(px, 'RGBA').save(out)
print('wrote', os.path.normpath(out))
