"""Lay the moments of clips (design/clip/<name>-NN.png) in rows, one clip a row, with its name.
  python -I tools/strip.py out.jpg name [name ...]"""
import sys, glob
from PIL import Image, ImageDraw
out, names = sys.argv[1], sys.argv[2:]
rows = [(n, [Image.open(f).convert('RGB') for f in sorted(glob.glob(f'design/clip/{n}-[0-9][0-9].png'))]) for n in names]
rows = [r for r in rows if r[1]]
w, h = rows[0][1][0].size
cols = max(len(r[1]) for r in rows)
sheet = Image.new('RGB', (w * cols, h * len(rows)))
d = ImageDraw.Draw(sheet)
for j, (n, ims) in enumerate(rows):
    for i, im in enumerate(ims):
        sheet.paste(im, (i * w, j * h))
    d.rectangle((0, j * h, 8 + len(n) * 7, j * h + 16), fill=(0, 0, 0))
    d.text((4, j * h + 2), n, fill=(255, 255, 0))
sheet.save(out, quality=85)
print('wrote', out)
