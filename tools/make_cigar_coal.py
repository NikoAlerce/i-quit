"""The lit end of the cigar in the Boss's hand, as the scene shows it. The model's held cigar (node `cigarHeld` of
assets/models/boss.glb) wears the set's baked picture, whose coal and ash were baked blazing (they read white in the
Explorer). This repaints that picture's coal as embers and its ash as dark ash-grey, at three heats; src/office.ts
dresses the node with them (GltfNodeModifiers): dim between his draws, hot on them.

  python -I tools/make_cigar_coal.py
      -> assets/textures/cigar-held-0.png   between draws: dark ash, a dull red coal
         assets/textures/cigar-held-1.png   warming
         assets/textures/cigar-held-2.png   on a draw: the coal hot orange (never white)
Run it again after a new export of boss.glb (it reads the picture out of the model)."""
import io
import json
import os
import struct

import numpy as np
from PIL import Image

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
glb = open(os.path.join(ROOT, 'assets', 'models', 'boss.glb'), 'rb').read()
jlen = struct.unpack_from('<I', glb, 12)[0]
gltf = json.loads(glb[20:20 + jlen])
bin_ = glb[20 + jlen + 8:]
mat = next(m for m in gltf['materials'] if m['name'] == 'cigar-lit')
tex = (mat.get('emissiveTexture') or mat['pbrMetallicRoughness']['baseColorTexture'])['index']
view = gltf['bufferViews'][gltf['images'][gltf['textures'][tex]['source']]['bufferView']]
src = np.asarray(Image.open(io.BytesIO(bin_[view.get('byteOffset', 0):view.get('byteOffset', 0) + view['byteLength']])).convert('RGB')).astype(np.float32) / 255
r, g, b = src[..., 0], src[..., 1], src[..., 2]
lum = src.max(axis=2)
# what was baked as coal: blazing yellow; as ash: pale, unsaturated
coal = np.clip((np.minimum(r, g) - 0.8) / 0.1, 0, 1) * np.clip((0.75 - b) / 0.2, 0, 1)
ash = np.clip((np.minimum(np.minimum(r, g), b) - 0.55) / 0.12, 0, 1) * (1 - coal)
rng = np.random.default_rng(3)
h, w = lum.shape
grain = np.asarray(Image.fromarray((rng.random((h // 8, w // 8)) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(np.float32) / 255
stops = np.array([[0.18, 0.02, 0.0], [0.55, 0.06, 0.01], [0.9, 0.24, 0.03], [1.0, 0.45, 0.08], [1.0, 0.6, 0.2]], np.float32)


def ramp(x):
    xx = np.clip(x, 0, 1) * (len(stops) - 1)
    i = np.clip(np.floor(xx).astype(int), 0, len(stops) - 2)
    f = (xx - i)[..., None]
    return stops[i] * (1 - f) + stops[i + 1] * f


ashv = (0.13 + 0.09 * grain)[..., None] * np.array([1.0, 0.97, 0.93])
for k, heat in enumerate((0.35, 0.6, 0.85)):
    ember = ramp(heat * (0.75 + 0.4 * (grain - 0.5) * 2))
    out = src * (1 - coal[..., None] - ash[..., None]) + ember * coal[..., None] + ashv * ash[..., None]
    path = os.path.join(ROOT, 'assets', 'textures', f'cigar-held-{k}.png')
    Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(path, optimize=True)
    print(path, round(float(coal.mean()), 3), round(float(ash.mean()), 3))
