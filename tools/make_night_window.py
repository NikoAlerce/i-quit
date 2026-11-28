"""The far window behind the Boss, seen out of focus across the dark office: a city at night as soft points of light, and
rain running down the glass.   python -I tools/make_night_window.py
  assets/textures/night-city.jpg   2048 x 1024, the city through the glass, out of focus (bokeh), mullions in black
  assets/textures/night-rain.png   256 x 512, tiling, streaks and drops of rain (white, shape in alpha)
Both are shown as emissive by src/office.ts; the Explorer shows emissive bytes brighter than they are, so they are kept
dark here (see tools/blender/stage.py, for_explorer)."""
import os
import numpy as np
from PIL import Image, ImageFilter

rng = np.random.default_rng(5)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'textures')
W, H = 2048, 1024

# the sky: a low glow of the city on the clouds, darkest at the top
y = np.linspace(0, 1, H)[:, None, None]
sky = np.zeros((H, W, 3), np.float32)
sky += np.array([0.010, 0.012, 0.022]) + (y ** 2.2) * np.array([0.05, 0.035, 0.045])
# towers: dark blocks with lit windows, far ones smaller and bluer
img = sky.copy()
lights = np.zeros((H, W, 3), np.float32)
for layer, (count, hmin, hmax, wmin, wmax, warm) in enumerate(((26, 0.25, 0.55, 40, 110, 0.4), (18, 0.35, 0.8, 70, 170, 0.7))):
    for _ in range(count):
        bw = int(rng.integers(wmin, wmax))
        bx = int(rng.integers(-bw // 2, W))
        bh = int(H * rng.uniform(hmin, hmax))
        top = H - bh
        x0, x1 = max(bx, 0), min(bx + bw, W)
        if x1 <= x0:
            continue
        img[top:, x0:x1] = np.array([0.006, 0.007, 0.012]) * (1 + layer)
        step_y, step_x = (9, 7) if layer == 0 else (13, 10)
        for wy in range(top + 6, H - 4, step_y):
            if rng.random() < 0.6:
                continue
            for wx in range(x0 + 3, x1 - 3, step_x):
                if rng.random() < 0.18:
                    c = np.array([1.0, 0.72, 0.38]) if rng.random() < warm else np.array([0.55, 0.75, 1.0])
                    lights[wy:wy + 3, wx:wx + 3] = c * rng.uniform(0.35, 1.0)
# out of focus: the lit windows bloom into soft discs
L = Image.fromarray((np.clip(lights, 0, 1) * 255).astype(np.uint8))
L = np.asarray(L.filter(ImageFilter.GaussianBlur(7)), np.float32) / 255 * 6.0
img = np.asarray(Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3)), np.float32) / 255
img = img + L
# the window's mullions and transoms, sharp, black, close
for x in range(0, W, W // 8):
    img[:, max(x - 6, 0):x + 6] = 0.0
for yy in (int(H * 0.3), int(H * 0.72)):
    img[yy - 5:yy + 5] = 0.0
img = np.clip(img * 0.5, 0, 1)  # kept dark: it is far behind him
Image.fromarray((img * 255).astype(np.uint8)).save(os.path.join(OUT, 'night-city.jpg'), quality=90)

# rain on the glass: thin streaks that run down, beads that cling
RW, RH = 256, 512
a = np.zeros((RH, RW), np.float32)
for _ in range(70):
    x = rng.uniform(0, RW)
    y0 = rng.uniform(0, RH)
    ln = rng.uniform(30, 160)
    wob = rng.uniform(0, 6.28)
    for k in range(int(ln)):
        yy = int(y0 + k) % RH
        xx = int(x + 1.5 * np.sin(wob + k * 0.05)) % RW
        a[yy, xx] = max(a[yy, xx], 0.55 * (k / ln) ** 0.5)
for _ in range(220):
    cx, cy, r = rng.uniform(0, RW), rng.uniform(0, RH), rng.uniform(0.8, 2.6)
    yy, xx = np.mgrid[0:RH, 0:RW]
    d = np.hypot(((xx - cx + RW / 2) % RW) - RW / 2, ((yy - cy + RH / 2) % RH) - RH / 2)
    a = np.maximum(a, np.clip(1 - d / r, 0, 1) * 0.7)
a = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6)), np.float32) / 255
rain = np.zeros((RH, RW, 4), np.uint8)
rain[..., :3] = 255
rain[..., 3] = (np.clip(a, 0, 1) * 255).astype(np.uint8)
Image.fromarray(rain, 'RGBA').save(os.path.join(OUT, 'night-rain.png'))
print('wrote night-city.jpg and night-rain.png')
