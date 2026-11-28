"""The PlayStation 1 screen laid over a finished picture: shrunk to the console's resolution, 15-bit colour (5 bits a
channel) with its ordered dither, then shown big again without smoothing.
  python -I tools/ps1_post.py in.png out.png [width=480]"""
import sys
import numpy as np
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
width = int(sys.argv[3]) if len(sys.argv) > 3 else 480
full = Image.open(src).convert('RGB')
small = full.resize((width, round(full.height * width / full.width)), Image.BOX)
im = np.asarray(small).astype(np.float32)
bayer = np.array([[-4, 0, -3, 1], [2, -2, 3, -1], [-3, 1, -4, 0], [3, -1, 2, -2]], dtype=np.float32)
h, w = im.shape[:2]
d = np.tile(bayer, (h // 4 + 1, w // 4 + 1))[:h, :w, None]
out = (np.floor(np.clip(im + d, 0, 255) / 8) * 8 + 4).clip(0, 255).astype(np.uint8)
k = max(1, round(full.width / width))
Image.fromarray(out).resize((w * k, h * k), Image.NEAREST).save(dst)
print('wrote', dst)
