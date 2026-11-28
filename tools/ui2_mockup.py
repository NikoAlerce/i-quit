# Mock-ups of the fight interface (ui2) over a real capture of the game, built from the same atlases and the same
# layout numbers as src/ui/hud.tsx, so what is judged here is what gets built.
#   python -I tools/ui2_mockup.py <capture.png> [tag]   -> design/ui2-mockup<tag>.jpg, design/ui2-states<tag>.jpg
import os, sys, json, math
import numpy as np
import cv2
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UI = os.path.join(ROOT, 'assets', 'ui')
W, H = 1920, 1080


def atlas_meta():
    out = {}
    for line in open(os.path.join(ROOT, 'src', 'ui', 'atlas.ts'), encoding='utf-8'):
        if line.startswith('export const '):
            k, v = line[len('export const '):].split(' = ', 1)
            out[k] = json.loads(v)
    return out


M = atlas_meta()
G, B, CK = M['GLYPHS'], M['BAR'], M['CLOCK']
TEX = {}


def tex(name):
    if name not in TEX:
        TEX[name] = np.asarray(Image.open(os.path.join(UI, name)).convert('RGBA')).astype(np.float32) / 255.0
    return TEX[name]


def over(dst, src, x, y, alpha=1.0, tint=None):
    h, w = src.shape[:2]
    x, y = int(round(x)), int(round(y))
    x0, y0, x1, y1 = max(0, x), max(0, y), min(dst.shape[1], x + w), min(dst.shape[0], y + h)
    if x1 <= x0 or y1 <= y0:
        return
    s = src[y0 - y:y1 - y, x0 - x:x1 - x]
    rgb = s[..., :3] * (np.array(tint, np.float32) if tint is not None else 1)
    a = s[..., 3:4] * alpha
    dst[y0:y1, x0:x1, :3] = dst[y0:y1, x0:x1, :3] * (1 - a) + rgb * a


def crop(t, x, y, w, h, dw=None, dh=None):
    c = t[int(y):int(y + h), int(x):int(x + w)]
    if dw is not None:
        c = cv2.resize(c, (max(1, int(round(dw))), max(1, int(round(dh)))), interpolation=cv2.INTER_AREA if dw < w else cv2.INTER_CUBIC)
    return c


KERN = {'LT': -0.14, 'LY': -0.14, 'LV': -0.12, 'LW': -0.1, "L'": -0.12, 'LA': -0.06, 'AT': -0.1, 'AV': -0.12, 'AW': -0.1,
        'AY': -0.12, 'TA': -0.1, 'VA': -0.12, 'WA': -0.1, 'YA': -0.12, 'FA': -0.08, 'PA': -0.08, 'T.': -0.1, 'Y.': -0.1,
        'F.': -0.08, 'P.': -0.08, "'R": -0.04, "U'": -0.04, 'LL': -0.08}


def text_width(s, cap, track=0.12):
    k = cap / G['cap']
    w, n, prev = 0, 0, ''
    for ch in s:
        if ch == ' ':
            w += cap * 0.34
            prev = ''
            continue
        if ch not in G['ink']:
            continue
        a, b = G['ink'][ch]
        w += (b - a) * k + track * cap + (KERN.get(prev + ch, 0) * cap if prev else 0)
        prev = ch
        n += 1
    return max(0, w - track * cap) if n else w


def text(dst, s, finish, cap, x, y, align='left', track=0.12, alpha=1.0):
    t = tex('type-%s.png' % finish)
    k = cap / G['cap']
    tw = text_width(s, cap, track)
    cx = x - (tw if align == 'right' else tw / 2 if align == 'center' else 0)
    top = y - (G['base'] - G['cap']) * k
    prev = ''
    for ch in s:
        if ch == ' ':
            cx += cap * 0.34
            prev = ''
            continue
        if ch not in G['ink']:
            continue
        if prev:
            cx += KERN.get(prev + ch, 0) * cap
        prev = ch
        i = G['chars'].index(ch)
        a, b = G['ink'][ch]
        col, row = i % G['cols'], i // G['cols']
        img = crop(t, col * G['cw'] + a, row * G['ch'], b - a, G['ch'], (b - a) * k, G['ch'] * k)
        over(dst, img, cx, top, alpha)
        cx += (b - a) * k + track * cap
    return tw


def wrap(s, cap, maxw, track):
    lines, cur = [], ''
    for w in s.split(' '):
        nxt = (cur + ' ' + w) if cur else w
        if cur and text_width(nxt, cap, track) > maxw:
            lines.append(cur)
            cur = w
        else:
            cur = nxt
    if cur:
        lines.append(cur)
    return lines


def smoke(dst, i, x, y, w, h, alpha):
    sx, sy, sw, sh = B['smoke'][i]
    over(dst, crop(tex('bar.png'), sx, sy, sw, sh, w, h), x, y, alpha)


def sprite(dst, name, c, x, y, w, h, alpha=1.0, tint=None):
    over(dst, crop(tex(name), c[0], c[1], c[2], c[3], w, h), x, y, alpha, tint)


LEFT = 230
TITLE_W = 600
CK_ = 0.86


def boss_plate(dst, hp=1.0, ghost=None, flame_frame=3, embers=0):
    Wb = 1100
    k = Wb / B['w']
    h = B['h'] * k
    X, Y = (W - Wb) / 2, 30
    x0, span = B['x0'], B['x1'] - B['x0']
    fx = x0 + span * hp
    gx = x0 + span * max(hp, ghost or hp)
    smoke(dst, 0, X - 90, Y - 80, Wb + 180, h + 130, 0.6)
    sprite(dst, 'bar.png', (0, B['rows']['empty'], B['w'], 224), X, Y, Wb, h)
    if gx > fx + 1:
        sprite(dst, 'bar.png', (fx, B['rows']['ghost'], gx - fx, 224), X + fx * k, Y, (gx - fx) * k, h)
    sprite(dst, 'bar.png', (0, B['rows']['full'], fx, 224), X, Y, fx * k, h)
    fl = B['flame']
    fw, fh = fl[2] * k * 1.3, fl[3] * k * 1.3
    if hp < 0.999:
        sprite(dst, 'bar.png', (fl[0] + fl[2] * flame_frame, fl[1], fl[2], fl[3]), X + fx * k - fw / 2, Y + B['h'] / 2 * k - fh * 0.62, fw, fh)
    rng = np.random.default_rng(4)
    for i in range(embers):
        s_ = rng.uniform(6, 13)
        sprite(dst, 'bar.png', B['ember'], X + fx * k + rng.uniform(-10, 60), Y + B['h'] / 2 * k - rng.uniform(5, 80), s_, s_, rng.uniform(0.4, 1))
    text(dst, 'THE BOSS', 'fire', 21, W / 2, Y - 2, 'center', 0.46)


def clock_column(dst, secs_left, hearts_frames, heat=0.0):
    dw, dh = CK['w'] * CK_, CK['h'] * CK_
    X, Y = W - 40 - dw, 150
    hs = 90
    smoke(dst, 1, X - 60, Y - 50, dw + 120, dh + hs + 150, 0.7)
    sprite(dst, 'clock.png', (0, 0, CK['w'], CK['h']), X, Y, dw, dh)
    if heat > 0:
        sprite(dst, 'clock.png', (0, 288, CK['w'], CK['h']), X, Y, dw, dh, min(1, heat))
    n = int(min(30, max(0, (300 - math.ceil(secs_left)) // 10)))
    cx, cy = CK['cells'][n]
    ox, oy = CK['offs'][n]
    cw, ch = CK['cell']
    sprite(dst, 'clock.png', (cx, cy, cw, ch), X + ox * CK_, Y + oy * CK_, cw * CK_, ch * CK_)
    s_ = int(math.ceil(secs_left))
    g = 300 - s_
    label = '12:00' if s_ <= 0 else '11:%02d:%02d' % (55 + g // 60, g % 60)
    text(dst, label, 'hot' if heat > 0.6 else 'fire', 25, X + dw - 18, Y + dh - 40, 'right', 0.14)
    text(dst, 'PM' if s_ > 0 else 'AM', 'fire', 12, X + dw - 18, Y + dh - 6, 'right', 0.5)
    for i, f in enumerate(hearts_frames):
        sprite(dst, 'hearts.png', ((f % 3) * 160, (f // 3) * 160, 160, 160), X + dw - 14 - (3 - i) * hs, Y + dh + 30, hs, hs)
    return Y + dh + 30 + hs + 40


def your_side(dst, y, chance=None, left=0.6, stagger=0, hint=None):
    xr = W - 56
    if chance:
        word = 'HIT HIS FISTS' if chance == 'fists' else 'CRACK HIS SKULL'
        cap = 30
        w = text_width(word, cap, 0.12)
        barW = max(w, 260)
        bx = xr - (barW + 80)
        smoke(dst, 0, bx - 60, y - 50, barW + 200, 190, 0.8)
        icon = M['SIGILS']['names'].index('target' if chance == 'fists' else 'skull')
        sprite(dst, 'sigils.png', ((icon % 4) * 160, (icon // 4) * 160, 160, 160), bx, y - 10, 62, 62)
        text(dst, word, 'lamp', cap, xr, y + 2, 'right', 0.12)
        dst[int(y + 46):int(y + 49), int(xr - barW):int(xr)] = [0.05, 0.12, 0.07]
        dst[int(y + 46):int(y + 49), int(xr - barW * left):int(xr)] = [0.55, 1.0, 0.62]
        if chance == 'fists':
            for i in range(3):
                sprite(dst, 'bar.png', B['emberLamp'], bx + barW + 80 - (3 - i) * 22 - 4, y + 56, 20, 20, 1 if i < stagger else 0.18)
        y += 104
    if hint:
        cap = 19
        lines = wrap(hint, cap, 560, 0.14)
        w = max(text_width(l, cap, 0.14) for l in lines)
        smoke(dst, 1, xr - w - 80, y - 46, w + 160, len(lines) * 34 + 92, 0.75)
        for i, l in enumerate(lines):
            text(dst, l, 'lamp', cap, xr, y + i * 34, 'right', 0.14)


MOVES = {'slam': ('SLAM', 'slam', 'OUT OF THE RINGS'), 'breath': ('FIRE', 'breath', 'JUMP THE FLAMES'),
         'smoke': ('SMOKE', 'smoke', 'FIND THE GAP'), 'eyes': ('EYES', 'eyes', 'KEEP MOVING'), 'sweep': ('SWAT', 'sweep', 'GET CLEAR')}


def cue(dst, move, warn, act=True):
    word, sig, sub = MOVES[move]
    L, T = LEFT, H * 0.36
    smoke(dst, 0, L - 110, T - 90, 700, 330, 0.85)
    i = M['SIGILS']['names'].index(sig)
    sprite(dst, 'sigils.png', ((i % 4) * 160, (i // 4) * 160, 160, 160), L, T, 104, 104)
    text(dst, word, 'fire', 50, L + 124, T + 12, 'left', 0.12)
    text(dst, word, 'hot', 50, L + 124, T + 12, 'left', 0.12, 0.35)
    fw, yy = 360, int(T + 82)
    d0 = int(L + 124)
    dst[yy:yy + 2, d0:d0 + fw] = [0.16, 0.07, 0.03]
    dst[yy:yy + 2, d0:d0 + int(fw * warn)] = [1.0, 0.42, 0.08]
    sprite(dst, 'bar.png', B['ember'], d0 + fw * warn - 16, yy - 15, 32, 32)
    if act:
        text(dst, sub, 'lamp', 18, L + 126, T + 100, 'left', 0.16)


def subtitle(dst, s, hot=0.3):
    cap = 28
    base = H - 118 + 34
    for i, l in enumerate(wrap(s, cap, W - 300, 0.18)):
        text(dst, l, 'fire', cap, W / 2, base + i * 44, 'center', 0.18)
        text(dst, l, 'hot', cap, W / 2, base + i * 44, 'center', 0.18, hot)


def heat(dst, alpha, tint=None, k=1.0):
    hh = H * 0.42 * k
    sprite(dst, 'bar.png', B['heat'], 0, H - hh, W, hh, alpha, tint)


def overlay(dst, name, alpha):
    over(dst, cv2.resize(tex(name), (W, H), interpolation=cv2.INTER_CUBIC), 0, 0, alpha)


def letterbox(dst, k=1.0):
    lb = B['letterbox']
    band = crop(tex('bar.png'), *lb)
    hh = int(128 * k)
    tw = int(lb[2] * 1.2)
    img = cv2.resize(band, (tw + 1, hh), interpolation=cv2.INTER_CUBIC)
    for i in range(W // tw + 2):
        over(dst, img, i * tw - 40, 0)
        over(dst, img[::-1], i * tw - 90, H - hh)


def left_title(dst, s, finish, cap, top, hot=0.0, track=0.14):
    """wraps rather than reaching the centre column; returns the y under the last line"""
    lines = wrap(s, cap, TITLE_W, track)
    smoke(dst, 0, LEFT - 200, top - 150, 1000, 480 + 120 * (len(lines) - 1), 0.85)
    for i, l in enumerate(lines):
        text(dst, l, finish, cap, LEFT, top + i * cap * 1.28, 'left', track)
        if hot > 0:
            text(dst, l, 'hot', cap, LEFT, top + i * cap * 1.28, 'left', track, hot)
    return top + (len(lines) - 1) * cap * 1.28 + cap


def base(cap):
    img = Image.open(cap).convert('RGB')
    k = max(W / img.width, H / img.height)
    img = img.resize((int(img.width * k + 0.5), int(img.height * k + 0.5)), Image.LANCZOS)
    x0, y0 = (img.width - W) // 2, (img.height - H) // 2
    img = img.crop((x0, y0, x0 + W, y0 + H))
    return np.asarray(img).astype(np.float32) / 255.0


def state(capture, name):
    d = base(capture)
    T = H * 0.32
    if name == 'idle':
        boss_plate(d, 0.82)
        clock_column(d, 168, [0, 0, 0])
    elif name == 'attack':
        heat(d, 0.42)
        boss_plate(d, 0.62, flame_frame=7)
        clock_column(d, 132, [0, 0, 0])
        cue(d, 'slam', 0.62)
    elif name == 'hit':
        overlay(d, 'hurt-soot.png', 1.0)
        overlay(d, 'hurt-veins.png', 0.9)
        boss_plate(d, 0.62)
        y = clock_column(d, 121, [0, 0, 4])
        your_side(d, y, hint='LAST HEART!')
    elif name == 'phase':
        letterbox(d)
        boss_plate(d, 0.66, 0.72, flame_frame=11, embers=14)
        left_title(d, 'II', 'fire', 120, T, hot=0.5, track=0.05)
        subtitle(d, 'URGENT MEETING!')
        y = clock_column(d, 150, [2, 0, 0])
        your_side(d, y, hint='+1 HEART')
    elif name == 'midnight':
        heat(d, 0.5, (1, 0.35, 0.3), 1.2)
        boss_plate(d, 0.21)
        y = clock_column(d, 29, [0, 8, 8], heat=0.95)
        your_side(d, y, chance='skull', left=0.45)
    elif name == 'victory':
        letterbox(d)
        y = left_title(d, 'YOU QUIT.', 'lamp', 92, T) + 36
        text(d, 'CLOCKED OUT 11:58:12 PM', 'fire', 21, LEFT + 4, y, 'left', 0.3)
        text(d, 'IN 3:02  -  41 BLOWS', 'fire', 15, LEFT + 4, y + 40, 'left', 0.4)
        text(d, 'WALK INTO THE LIGHT TO WORK ANOTHER NIGHT', 'lamp', 22, W / 2, H - 82, 'center', 0.2)
    elif name == 'defeat':
        overlay(d, 'hurt-soot.png', 0.85)
        letterbox(d)
        y = left_title(d, "YOU'RE FIRED.", 'fire', 88, T, hot=0.35, track=0.1) + 36
        text(d, 'MIDNIGHT. HE KEEPS YOUR DESK.', 'fire', 20, LEFT + 4, y, 'left', 0.3)
        text(d, 'BACK TO WORK', 'hot', 17, LEFT + 4, y + 56, 'left', 0.42)
        yy = int(y + 90)
        d[yy:yy + 2, LEFT + 4:LEFT + 4 + 420] = [0.2, 0.08, 0.03]
        d[yy:yy + 2, LEFT + 4:LEFT + 4 + 250] = [1.0, 0.42, 0.08]
        sprite(d, 'bar.png', B['ember'], LEFT + 4 + 250 - 16, yy - 15, 32, 32)
    elif name == 'onboard':
        letterbox(d)
        y = left_title(d, 'THE BOSS', 'fire', 92, T, track=0.2) + 36
        text(d, '11:55 PM. FIVE MINUTES TO MIDNIGHT.', 'fire', 19, LEFT + 4, y, 'left', 0.3)
        i = M['SIGILS']['names'].index('mouse')
        py = y + 62
        sprite(d, 'sigils.png', ((i % 4) * 160, (i // 4) * 160, 160, 160), LEFT - 10, py - 16, 60, 60)
        for k, l in enumerate(wrap('YOU QUIT TONIGHT. CLICK THE BOSS TO TELL HIM.', 21, 520, 0.14)):
            text(d, l, 'lamp', 21, LEFT + 60, py + k * 36, 'left', 0.14)
    return d


def to_pil(d):
    return Image.fromarray((np.clip(d, 0, 1) * 255 + 0.5).astype(np.uint8))


if __name__ == '__main__':
    cap = sys.argv[1]
    tag = sys.argv[2] if len(sys.argv) > 2 else ''
    to_pil(state(cap, 'attack')).save(os.path.join(ROOT, 'design', 'ui2-mockup%s.jpg' % tag), quality=90)
    names = ['onboard', 'idle', 'attack', 'hit', 'phase', 'midnight', 'victory', 'defeat']
    labels = ['ONBOARDING', 'IDLE', 'INCOMING ATTACK', 'HIT TAKEN', 'PHASE CHANGE', 'NEAR MIDNIGHT', 'VICTORY', 'DEFEAT']
    sheet = Image.new('RGB', (2 * 960, 4 * 570), (10, 9, 8))
    dr = ImageDraw.Draw(sheet)
    for i, n in enumerate(names):
        im = to_pil(state(cap, n)).resize((960, 540), Image.LANCZOS)
        x, y = (i % 2) * 960, (i // 2) * 570
        sheet.paste(im, (x, y + 30))
        dr.text((x + 12, y + 8), labels[i], fill=(200, 180, 140))
    sheet.save(os.path.join(ROOT, 'design', 'ui2-states%s.jpg' % tag), quality=88)
