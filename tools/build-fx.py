"""Small soft sprites for the fight's particles (assets/textures/fx-glow.png, fx-spark.png, fx-splinter.png).
Drawn here with numpy so they stay original and tiny: python -I tools/build-fx.py"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'textures')


def grid(n):
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    c = (n - 1) / 2
    return (x - c) / c, (y - c) / c


def save(name, rgba):
    im = Image.fromarray(np.clip(rgba * 255, 0, 255).astype(np.uint8), 'RGBA')
    p = os.path.join(OUT, name)
    im.save(p, optimize=True)
    print(p, os.path.getsize(p) // 1024, 'KB')


def white(a):
    return np.dstack([np.ones_like(a), np.ones_like(a), np.ones_like(a), a])


n = 128
x, y = grid(n)
r = np.sqrt(x * x + y * y)
# a soft glow: bright core, long falloff
save('fx-glow.png', white(np.clip(np.exp(-r * r * 5) * 1.1 + np.exp(-r * r * 1.6) * 0.35 - 0.02, 0, 1) * (r < 1)))
# a four-point sparkle
star = np.exp(-np.abs(x) * 26) * np.exp(-np.abs(y) * 2.6) + np.exp(-np.abs(y) * 26) * np.exp(-np.abs(x) * 2.6)
save('fx-spark.png', white(np.clip(star + np.exp(-r * r * 30), 0, 1)))


# a wood splinter (the desk's chips when a blow lands), drawn and blurred a little
def shape(draw_fn, size=128, blur=1.2):
    im = Image.new('L', (size, size), 0)
    draw_fn(ImageDraw.Draw(im))
    im = im.filter(ImageFilter.GaussianBlur(blur))
    return np.asarray(im, np.float32) / 255


w = shape(lambda d: d.polygon([(20, 60), (100, 40), (112, 56), (30, 80)], fill=255), blur=0.8)
save('fx-splinter.png', np.dstack([np.full_like(w, 0.72), np.full_like(w, 0.5), np.full_like(w, 0.3), w]))
