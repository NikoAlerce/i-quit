# Sets every line the fight can send (say / hint / teach in src/bossFight.ts) and the interface's own words in the
# cast-letter atlases, with the same metrics as src/ui/kit.tsx (the font's advances and kerning, optical tracking),
# and flags any character the atlas lacks.   python -I tools/ui2_typecheck.py  -> design/ui2-type-check.jpg
import os, re, json
import numpy as np
import cv2
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def meta():
    for line in open(os.path.join(ROOT, 'src', 'ui', 'atlas.ts'), encoding='utf-8'):
        if line.startswith('export const GLYPHS = '):
            return json.loads(line.split(' = ', 1)[1])


G = meta()
TEX = {f: np.asarray(Image.open(os.path.join(ROOT, 'assets', 'ui', 'type-%s.png' % f)).convert('RGBA')).astype(np.float32) / 255 for f in ('fire', 'lamp', 'hot')}


def optical(cap):
    return 0.02 + 0.07 * max(0.0, min(1.0, (72 - cap) / 56))


def clean(s):
    s = s.upper().replace('’', "'").replace('`', "'")
    return ''.join(ch for ch in s if ch == ' ' or ch in G['ink'])


def layout(s, cap, track=0.0):
    k = cap / G['cap']
    tr = (track + optical(cap)) * cap
    pen, prev, out = 0.0, '', []
    for ch in s:
        if ch == ' ':
            pen += G['space'] * k + tr
            prev = ''
            continue
        if ch not in G['ink']:
            continue
        if prev:
            pen += G['kern'].get(prev + ch, 0) * k
        a, b = G['ink'][ch]
        out.append((ch, pen + (a - G['ox'][ch]) * k, (b - a) * k))
        pen += G['adv'][ch] * k + tr
        prev = ch
    if not out:
        return [], 0
    x0 = min(o[1] for o in out)
    return [(c, x - x0, w) for c, x, w in out], max(x + w for _, x, w in out) - x0


def draw(dst, s, finish, cap, x, y, track=0.0):
    t = TEX[finish]
    k = cap / G['cap']
    glyphs, width = layout(clean(s), cap, track)
    top = y - (G['base'] - G['cap']) * k
    for ch, gx, gw in glyphs:
        i = G['chars'].index(ch)
        a, b = G['ink'][ch]
        col, row = i % G['cols'], i // G['cols']
        crop = t[row * G['ch']:(row + 1) * G['ch'], col * G['cw'] + a:col * G['cw'] + b]
        img = cv2.resize(crop, (max(1, int(round(gw))), max(1, int(round(G['ch'] * k)))), interpolation=cv2.INTER_AREA)
        X, Y = int(round(x + gx)), int(round(top))
        h, w = img.shape[:2]
        if X < 0 or Y < 0 or Y + h > dst.shape[0] or X + w > dst.shape[1]:
            continue
        al = img[..., 3:4]
        dst[Y:Y + h, X:X + w, :3] = dst[Y:Y + h, X:X + w, :3] * (1 - al) + img[..., :3] * al
    return width


src = open(os.path.join(ROOT, 'src', 'bossFight.ts'), encoding='utf-8').read()
fight = []
for m in re.finditer(r"\b(say|hint|teach)\(\s*(?:'[^']*',\s*)?(['\"`])(.*?)\2", src):
    kind, text = m.group(1), m.group(3)
    text = text.replace('${Fight.clockedOut}', '11:58:12 PM')
    if text and (kind, text) not in fight:
        fight.append((kind, text))
mine = ['THE BOSS', '11:55 PM. FIVE MINUTES TO MIDNIGHT.', 'WALK UP TO HIS DESK. CLICK HIM TO QUIT.', 'SLAM', 'SWAT', 'EYES', 'FIRE',
        'SMOKE', 'OUT OF THE RINGS', 'GET CLEAR', 'KEEP MOVING', 'JUMP THE FLAMES', 'FIND THE GAP', 'HIT HIS FISTS', 'CRACK HIS SKULL',
        'YOU QUIT.', 'CLOCKED OUT 11:58:12 PM', 'IN 3:02  -  41 BLOWS  -  BEST 2:51', "YOU'RE FIRED.", 'MIDNIGHT. HE KEEPS YOUR DESK.',
        'NO HEARTS LEFT. HE KEEPS YOUR DESK.', 'BACK TO WORK  -  NIGHT 3', 'II', 'III', '11:57:48', 'PM']
rows = [(k, t, 'hot' if k == 'say' else 'lamp', 34 if k == 'say' else 21) for k, t in fight] + [('ui', t, 'fire', 30) for t in mine]
H = 40 + sum(int(c * 1.9) for *_, c in rows)
sheet = np.zeros((H, 1700, 3), np.float32) + np.array([0.06, 0.05, 0.045])
y = 30
missing = set()
for kind, text, finish, cap in rows:
    for ch in text.upper():
        if ch != ' ' and ch not in G['ink'] and ch not in '’`':
            missing.add(ch)
    draw(sheet, text, finish, cap, 170, y)
    y += int(cap * 1.9)
img = Image.fromarray((np.clip(sheet, 0, 1) * 255).astype(np.uint8))
d = ImageDraw.Draw(img)
y = 30
for kind, text, finish, cap in rows:
    d.text((12, y + cap * 0.2), kind, fill=(150, 130, 100))
    y += int(cap * 1.9)
img.save(os.path.join(ROOT, 'design', 'ui2-type-check.jpg'), quality=90)
print('lines:', len(rows), 'missing characters:', ''.join(sorted(missing)) or 'none')
