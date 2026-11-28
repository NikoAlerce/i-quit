"""The fire in the Boss's eyes at smaller sizes, cut from the full flipbook (assets/textures/fire-sheet.png, painted by
tools/make_fire.py): the same 64 frames, each flame drawn smaller and standing on the same root (the bottom middle of
its frame), so the scene can grow his fire as he gets angrier by changing which sheet the cards show.

  python -I tools/make_fire_sizes.py
      -> assets/textures/fire-sheet-1.png   an iris: a point of flame in the socket (1024 x 1024)
         assets/textures/fire-sheet-2.png   a small flame, about a third of the full one (1024 x 1024)
         assets/textures/fire-sheet-3.png   two thirds (2048 x 2048)
      (fire-sheet.png itself is the full blaze)"""
import os
from PIL import Image

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
T = os.path.join(ROOT, 'assets', 'textures')
full = Image.open(os.path.join(T, 'fire-sheet.png')).convert('RGBA')
F = full.width // 8
# level: (height of the flame against the full one, its width against the full one, the sheet's size)
LEVELS = {1: (0.13, 0.20, 1024), 2: (0.36, 0.45, 1024), 3: (0.66, 0.74, 2048)}
for level, (h, w, size) in LEVELS.items():
    f = size // 8
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    for i in range(64):
        c, r = i % 8, i // 8
        frame = full.crop((c * F, r * F, (c + 1) * F, (r + 1) * F))
        small = frame.resize((max(2, round(f * w)), max(2, round(f * h))), Image.LANCZOS)
        out.alpha_composite(small, (c * f + (f - small.width) // 2, r * f + f - small.height))
    path = os.path.join(T, f'fire-sheet-{level}.png')
    out.save(path, optimize=True)
    print('fire', level, size, os.path.getsize(path) // 1024, 'KB')
