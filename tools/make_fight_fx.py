"""The fight's world-space effects, painted by code (no downloads): the Boss's blows leave marks on his desk and every
attack is announced on the desk before it lands.

  python -I tools/make_fight_fx.py
      -> assets/textures/fx-warn.png     512 x 512   where a blow will land: a hot ring with tick marks, a faint hatched
                                                     fill and a grain of noise (drawn emissive, alpha-blended)
      -> assets/textures/fx-closer.png   512 x 512   a thin bright ring that closes in on a warning (nothing inside it)
      -> assets/textures/fx-lane.png     256 x 1024  where the fire will run: chevrons along a hot strip, tileable lengthwise
      -> assets/textures/fx-shock.png    512 x 512   a slam's shockwave: a ring of dust and splinters, bright leading edge
      -> assets/textures/fx-crack.png    512 x 512   the cracks a fist leaves in the lacquer: forked dark lines, chips
      -> assets/textures/fx-scorch.png   512 x 512   a burn on the desk: char, a brown halo, a few live embers
      -> assets/textures/fx-impact.png   512 x 512   the flash of a blow you land: a white-hot star with uneven spikes
      -> assets/textures/fx-slit.png     256 x 512   light spilling from opening elevator doors: a soft vertical beam
      -> design/fight-fx-sheet.png                   all of them over a mid grey, to look at

Colour is the light, alpha how much of it; everything is soft-edged so no quad shows its square."""
import os
import numpy as np
from PIL import Image

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.path.join(ROOT, 'assets', 'textures')
rng = np.random.default_rng(1159)


def value_noise(h, w, cells, seed, octaves=4):
    """Smooth fractal noise in 0..1 (tileable in both directions)."""
    r = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        c = cells * 2 ** o
        g = r.random((c, c)).astype(np.float32)
        y = np.linspace(0, c, h, endpoint=False)
        x = np.linspace(0, c, w, endpoint=False)
        y0 = np.floor(y).astype(int)
        x0 = np.floor(x).astype(int)
        fy = (y - y0)[:, None]
        fx = (x - x0)[None, :]
        fy = fy * fy * (3 - 2 * fy)
        fx = fx * fx * (3 - 2 * fx)
        a = g[y0 % c][:, x0 % c]
        b = g[y0 % c][:, (x0 + 1) % c]
        cc = g[(y0 + 1) % c][:, x0 % c]
        d = g[(y0 + 1) % c][:, (x0 + 1) % c]
        out += amp * ((a * (1 - fx) + b * fx) * (1 - fy) + (cc * (1 - fx) + d * fx) * fy)
        tot += amp
        amp *= 0.5
    return out / tot


def polar(n):
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    x = (x + 0.5) / n * 2 - 1
    y = (y + 0.5) / n * 2 - 1
    return np.hypot(x, y), np.arctan2(y, x)


def save(name, rgb, a):
    rgb = np.clip(rgb, 0, 1)
    a = np.clip(a, 0, 1)
    img = np.dstack([rgb, a[..., None]]) if rgb.ndim == 3 else np.dstack([rgb, rgb, rgb, a])
    Image.fromarray((img * 255 + 0.5).astype(np.uint8), 'RGBA').save(os.path.join(OUT, name), optimize=True)
    return img


def heat(t):
    """0 deep red .. 1 white, a fire's colours"""
    t = np.clip(t, 0, 1)[..., None]
    stops = np.array([[0.35, 0.02, 0.0], [0.9, 0.12, 0.02], [1.0, 0.45, 0.05], [1.0, 0.8, 0.35], [1.0, 0.97, 0.85]], np.float32)
    x = t * (len(stops) - 1)
    i = np.clip(np.floor(x).astype(int), 0, len(stops) - 2)
    f = x - i
    return stops[i[..., 0]] * (1 - f) + stops[i[..., 0] + 1] * f


def warn():
    n = 512
    r, th = polar(n)
    nz = value_noise(n, n, 6, 3)
    ring = np.exp(-((r - 0.9) / 0.035) ** 2)                               # the rim
    inner = np.exp(-((r - 0.78) / 0.012) ** 2) * 0.6                       # a thin second line
    ticks = (np.cos(th * 24) > 0.93) * ((r > 0.66) & (r < 0.86)) * 0.9      # tick marks inside the rim
    hatch = (np.sin((np.cos(th) * r + np.sin(th) * r) * 70) > 0.6) * (r < 0.86) * 0.16
    fill = np.clip(1 - r / 0.9, 0, 1) ** 0.5 * 0.22 * (r < 0.9)
    a = np.clip(ring + inner + ticks + hatch + fill, 0, 1) * (0.75 + 0.25 * nz)
    a *= np.clip((1 - r) / 0.05, 0, 1)
    col = heat(0.12 + 0.5 * np.clip(ring + inner * 0.6 + ticks * 0.5, 0, 1) + 0.1 * nz)
    return save('fx-warn.png', col, a)


def closer():
    """the thin ring that closes in on a warning: bright, soft, nothing inside it"""
    n = 512
    r, th = polar(n)
    nz = value_noise(n, n, 8, 21)
    ring = np.exp(-((r - 0.9) / 0.022) ** 2) + 0.35 * np.exp(-((r - 0.9) / 0.06) ** 2)
    a = np.clip(ring * (0.8 + 0.2 * nz), 0, 1) * np.clip((1 - r) / 0.04, 0, 1)
    col = heat(0.35 + 0.6 * np.clip(ring, 0, 1))
    return save('fx-closer.png', col, a)


def lane():
    h, w = 1024, 256
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    u = (x + 0.5) / w * 2 - 1                                                   # across, -1..1
    v = (y + 0.5) / h                                                           # along, 0..1 (tiles)
    nz = value_noise(h, w, 4, 5)
    edge = np.exp(-((np.abs(u) - 0.88) / 0.05) ** 2)
    band = np.clip(1 - np.abs(u) / 0.95, 0, 1) ** 0.6 * 0.25
    # four chevrons along the strip, pointing toward v = 0 (the far end)
    k = (v * 4) % 1.0
    chev = np.exp(-((k - (0.35 + 0.35 * np.abs(u))) / 0.05) ** 2) * (np.abs(u) < 0.7)
    a = np.clip(edge + band + chev * 0.9, 0, 1) * (0.7 + 0.3 * nz)
    a *= np.clip((1 - np.abs(u)) / 0.06, 0, 1)
    col = heat(0.12 + 0.55 * np.clip(edge + chev, 0, 1) + 0.12 * nz)
    return save('fx-lane.png', col, a)


def shock():
    n = 512
    r, th = polar(n)
    nz = value_noise(n, n, 8, 7)
    streak = value_noise(n, n, 3, 8)
    ragged = 0.86 + 0.035 * (np.sin(th * 7 + 2) * 0.4 + (nz - 0.5) * 2)
    lead = np.exp(-((r - ragged) / 0.03) ** 2)                               # the bright front
    dust = np.clip((r - (ragged - 0.38)) / 0.38, 0, 1) * (r < ragged) * (0.35 + 0.65 * nz)
    rays = np.clip(np.cos(th * 90 + streak * 14) * 0.5 + 0.5, 0, 1) ** 10 * (r > 0.5) * (r < ragged) * 0.35
    chips = (rng.random((n, n)) > 0.9965) * (r > 0.55) * (r < ragged + 0.06)
    a = np.clip(lead + dust * 0.55 + rays + chips, 0, 1) * np.clip((1 - r) / 0.05, 0, 1)
    tone = 0.55 + 0.45 * np.clip(lead + rays, 0, 1)
    col = np.dstack([tone * 1.0, tone * 0.86, tone * 0.66])
    return save('fx-shock.png', col, a)


def crack():
    n = 512
    can = np.zeros((n, n), np.float32)
    glow = np.zeros((n, n), np.float32)

    def stroke(x0, y0, ang, length, width, depth):
        x, y = x0, y0
        steps = int(length / 2)
        for i in range(steps):
            ang += rng.normal(0, 0.22)
            x += np.cos(ang) * 2
            y += np.sin(ang) * 2
            wdt = width * (1 - i / steps) + 0.6
            xi, yi = int(x), int(y)
            if not (2 < xi < n - 3 and 2 < yi < n - 3):
                return
            rr = int(np.ceil(wdt)) + 1
            yy, xx = np.mgrid[yi - rr:yi + rr + 1, xi - rr:xi + rr + 1]
            m = np.clip(wdt - np.hypot(xx - x, yy - y), 0, 1)
            ys = np.clip(yy, 0, n - 1)
            xs = np.clip(xx, 0, n - 1)
            can[ys, xs] = np.maximum(can[ys, xs], m)
            glow[ys, xs] = np.maximum(glow[ys, xs], m * (1 - i / steps))
            if depth > 0 and rng.random() < 0.035:
                stroke(x, y, ang + rng.choice([-1, 1]) * rng.uniform(0.4, 0.9), length * 0.45, wdt * 0.7, depth - 1)

    c = n / 2
    for k in range(9):
        a0 = k / 9 * 2 * np.pi + rng.normal(0, 0.2)
        stroke(c + np.cos(a0) * 18, c + np.sin(a0) * 18, a0, rng.uniform(150, 235), rng.uniform(3.0, 5.0), 2)
    r, th = polar(n)
    nz = value_noise(n, n, 10, 11)
    pit = np.clip(1 - r / 0.16, 0, 1) ** 0.7 * (0.6 + 0.4 * nz)                  # the dent where the fist hit
    chips = np.clip(1 - r / 0.32, 0, 1) * (nz > 0.62) * 0.7
    a = np.clip(can + pit + chips, 0, 1) * np.clip((1 - r) / 0.08, 0, 1)
    dark = np.clip(1 - (can + pit) * 0.9, 0, 1) * 0.12
    col = np.dstack([dark + 0.05 + glow * 0.25, dark + 0.03 + glow * 0.07, dark + 0.02 + glow * 0.0])
    return save('fx-crack.png', col, a)


def scorch():
    n = 512
    r, th = polar(n)
    nz = value_noise(n, n, 5, 13)
    fine = value_noise(n, n, 48, 14, 2)
    rr = r / (0.72 + 0.25 * (nz - 0.5) * 2)
    char = np.clip(1 - rr, 0, 1) ** 0.6
    halo = np.exp(-((rr - 0.95) / 0.18) ** 2) * 0.55
    embers = np.clip((fine - 0.7) / 0.08, 0, 1) * (rr < 0.75) * np.clip(1 - rr, 0, 1)
    a = np.clip(char * (0.75 + 0.25 * fine) + halo, 0, 1) * np.clip((1 - r) / 0.1, 0, 1)
    base = np.dstack([0.05 + halo * 0.35, 0.035 + halo * 0.18, 0.025 + halo * 0.06]) * (0.7 + 0.3 * fine[..., None])
    col = base * (1 - embers[..., None]) + heat(0.25 + 0.5 * fine) * embers[..., None]
    a = np.maximum(a, embers)
    return save('fx-scorch.png', col, a)


def impact():
    n = 512
    r, th = polar(n)
    spikes = np.zeros_like(r)
    for k in range(11):
        a0 = rng.uniform(0, 2 * np.pi)
        ln = rng.uniform(0.45, 0.98)
        d = np.abs(np.angle(np.exp(1j * (th - a0))))
        spikes = np.maximum(spikes, np.clip(1 - d / (0.07 * (1 - r / ln) + 0.004), 0, 1) * (r < ln))
    core = np.exp(-(r / 0.16) ** 2)
    halo = np.exp(-(r / 0.45) ** 2) * 0.35
    a = np.clip(core + spikes + halo, 0, 1) * np.clip((1 - r) / 0.05, 0, 1)
    col = heat(0.55 + 0.45 * np.clip(core + spikes * 0.6, 0, 1))
    return save('fx-impact.png', col, a)


def slit():
    h, w = 512, 256
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    u = (x + 0.5) / w * 2 - 1
    v = (y + 0.5) / h
    nz = value_noise(h, w, 4, 17, 3)
    core = np.exp(-(u / 0.35) ** 2)
    rays = np.clip(np.sin(u * 24 + nz * 4) * 0.5 + 0.5, 0, 1) ** 3 * 0.25 * np.exp(-(u / 0.8) ** 2)
    fade = np.clip(v / 0.04, 0, 1) * np.clip((1 - v) / 0.04, 0, 1)
    a = np.clip(core * 0.9 + rays, 0, 1) * fade * np.clip((1 - np.abs(u)) / 0.1, 0, 1)
    col = np.dstack([np.ones_like(u), 0.86 + 0.1 * core, 0.62 + 0.25 * core])
    return save('fx-slit.png', col, a)


if __name__ == '__main__':
    made = [warn(), closer(), lane(), shock(), crack(), scorch(), impact(), slit()]
    sheet = Image.new('RGB', (len(made) * 260, 520), (70, 70, 74))
    for i, img in enumerate(made):
        im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8), 'RGBA')
        im.thumbnail((256, 512))
        sheet.paste(im, (i * 260 + 2, 4), im)
    os.makedirs(os.path.join(ROOT, 'design'), exist_ok=True)
    sheet.save(os.path.join(ROOT, 'design', 'fight-fx-sheet.png'))
    print('made', len(made), 'textures')
