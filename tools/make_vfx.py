"""The fight's fire, beams and marks for the second effects pass, painted by code (no downloads): layered, domain-warped
noise coloured by a heat ramp, the alpha eroded at the edges, so nothing reads as a drawn shape.

  python -I tools/make_vfx.py
      -> assets/textures/fx-flow.png      2048 x 512  the body of his breath: turbulent fire streaming along u (tiles
                                                      along u: the scene scrolls it), dense and hot down the middle of v,
                                                      torn dark-red edges
      -> assets/textures/fx-flowcore.png  1024 x 128  its white-yellow core, the same way
      -> assets/textures/fx-curtain.png   1024 x 256  a curtain of flames standing on the desk: roots along the bottom
                                                      (v = 1), licking tongues fading upward; tiles along u (scrolled
                                                      sideways in two layers it churns in place)
      -> assets/textures/fx-firering.png  1024 x 1024 the fire wall's mark on the desk: its light just behind the front,
                                                      a charred band and glowing cinders behind that, nothing inside
      -> assets/textures/fx-beam.png      512 x 64    a beam of his eyes: a blinding thread, a wider red glow round it,
                                                      shimmer along u (tiles along u)
      -> assets/textures/fx-groove.png    256 x 128   a stretch of the groove the beam cuts: a jagged molten seam in wide
                                                      charred lips, drops of melt, soft at both ends (laid overlapping)
      -> assets/textures/fx-streak.png    128 x 128   a spark: a tiny hot streak (particles draw it along their motion)
      -> assets/textures/fx-flamewhite.png 2048 x 2048 the breath's flipbook as white-blue light (cold fire, tinted)
      -> assets/textures/fx-doorlight.png 512 x 1024  the elevator's light fanning across the office floor
      -> assets/textures/fx-skullcrack.png 512 x 512  a crack in his skull, his fire glowing in it (one per blow)
      -> assets/textures/fx-cracklight.png 512 x 512  the white-hot crack of light out of his temple on a stomp
      -> assets/ui/hurt-burn.png          1024 x 1024 the screen's edge catching fire when you are hit (4 frames)
      -> assets/ui/hurt-burn-side.png     1024 x 1024 the same for the sides
      -> assets/textures/fx-warn.png      512 x 512   where a blow or an ember will land: the lacquer starting to scorch
                                                      in a ring, glowing cinders on it, heat light inside (readable, not a
                                                      drawn circle)
      -> assets/textures/fx-closer.png    512 x 512   a ring of sparks and cinders closing in on it
      -> assets/textures/fx-pool.png      512 x 512   the light of a fire on the desk: an uneven warm pool, no rim
      -> assets/textures/fx-impact.png    512 x 512   the flash of a blow: a hot core with torn tendrils of fire, no star
      -> assets/textures/fx-shock.png     512 x 512   the dust a fist throws out along the desk: a soft, broken ring
      -> design/vfx-textures.png                      all of them over black, to look at

Colour is the light and alpha how much of it (drawn emissive, alpha-blended); the bytes are raised the way
tools/make_fire.py does it, for the Explorer."""
import os
import numpy as np
from PIL import Image

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.environ.get('VFX_OUT') or os.path.join(ROOT, 'assets', 'textures')
UI_OUT = os.environ.get('VFX_UI_OUT') or os.path.join(ROOT, 'assets', 'ui')
rng = np.random.default_rng(7731)


class Lattice:
    """smooth value noise on a lattice wrapping gx cells across and gy down"""

    def __init__(self, gx, gy):
        self.g = rng.random((gy, gx)).astype(np.float32)
        self.gx, self.gy = gx, gy

    def __call__(self, u, v):
        x0 = np.floor(u).astype(int)
        y0 = np.floor(v).astype(int)
        fx = u - x0
        fy = v - y0
        fx = fx * fx * (3 - 2 * fx)
        fy = fy * fy * (3 - 2 * fy)
        g = self.g
        a = g[y0 % self.gy, x0 % self.gx]
        b = g[y0 % self.gy, (x0 + 1) % self.gx]
        c = g[(y0 + 1) % self.gy, x0 % self.gx]
        d = g[(y0 + 1) % self.gy, (x0 + 1) % self.gx]
        return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def fbm(u, v, cx, cy, octaves=5, gain=0.55):
    """fractal noise, periodic over u in 0..1 (cx cells) and v in 0..1 (cy cells)"""
    s, amp, tot = 0.0, 1.0, 0.0
    for o in range(octaves):
        k = 2 ** o
        s = s + amp * Lattice(cx * k, cy * k)(u * cx * k, v * cy * k)
        tot += amp
        amp *= gain
    return s / tot


def warped(u, v, cx, cy, amt, octaves=5):
    """domain-warped fbm: noise looked up through noise (licking, torn shapes)"""
    wu = fbm(u, v, cx, cy, 3) - 0.5
    wv = fbm(u + 0.37, v + 0.11, cx, cy, 3) - 0.5
    return fbm(u + wu * amt / cx, v + wv * amt / cy, cx, cy, octaves)


def heat(t):
    """0 nothing .. 1 white: soot red, deep red, orange, yellow, white"""
    t = np.clip(t, 0, 1)[..., None]
    stops = np.array([[0.05, 0.01, 0.0], [0.42, 0.04, 0.01], [0.92, 0.2, 0.03], [1.0, 0.52, 0.08], [1.0, 0.83, 0.36], [1.0, 0.97, 0.86]], np.float32)
    x = t * (len(stops) - 1)
    i = np.clip(np.floor(x).astype(int), 0, len(stops) - 2)
    f = x - i
    return stops[i[..., 0]] * (1 - f) + stops[i[..., 0] + 1] * f


EXP_B = np.array([0, 17, 34, 51, 68, 85, 102, 119, 136, 153, 170, 187, 204, 221, 238, 255], dtype=np.float32)
EXP_D = np.array([0, 23, 59, 99, 131, 158, 184, 203, 216, 225, 232, 237, 240, 243, 245, 247], dtype=np.float32)


def for_explorer(d):
    return np.interp(np.clip(d * 255, 0, 247), EXP_D, EXP_B) / 255


made = []


def save(name, rgb, a, raise_=True):
    rgb = np.clip(rgb, 0, 1)
    if raise_:
        rgb = for_explorer(rgb)
    a = np.clip(a, 0, 1)
    img = np.dstack([rgb, a[..., None]])
    Image.fromarray((img * 255 + 0.5).astype(np.uint8), 'RGBA').save(os.path.join(OUT, name), optimize=True)
    made.append((name, img))
    print(name, img.shape[1], 'x', img.shape[0], os.path.getsize(os.path.join(OUT, name)) // 1024, 'KB')


def grid(h, w):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    return (x + 0.5) / w, (y + 0.5) / h


def polar(n):
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    x = (x + 0.5) / n * 2 - 1
    y = (y + 0.5) / n * 2 - 1
    return np.hypot(x, y), np.arctan2(y, x), x, y


# ── the breath: a stream of fire along u ──
def flow():
    h, w = 512, 2048
    u, v = grid(h, w)
    across = (v - 0.5) * 2                                     # -1..1
    n = warped(u, v, 6, 3, 2.2)                                # big turbulence
    fine = warped(u + 0.3, v, 16, 6, 1.5, 4)                   # tearing detail
    streak = fbm(u, v, 3, 14, 4)                               # streaks running along the flow
    # the edge of the stream wanders (torn tongues licking out of it)
    edge = 0.74 + 0.3 * (n - 0.5) * 2 + 0.12 * (fine - 0.5) * 2
    d = np.clip((edge - np.abs(across)) / 0.35, 0, 1)
    d = d * np.clip(0.55 + 0.9 * (n - 0.35) + 0.35 * (streak - 0.5), 0, 1)
    core = np.clip(1 - np.abs(across) / (0.3 + 0.18 * (n - 0.5)), 0, 1)
    hot = np.clip(0.22 + 0.7 * core + 0.35 * (fine - 0.5) + 0.25 * d, 0, 1)
    rgb = heat(hot * (0.55 + 0.45 * d))
    a = np.clip(d * 1.15, 0, 1) ** 1.1 * np.clip((1 - np.abs(across)) / 0.25, 0, 1)   # never up to the plane's edge
    save('fx-flow.png', rgb, a)


def flowcore():
    h, w = 128, 1024
    u, v = grid(h, w)
    across = (v - 0.5) * 2
    n = warped(u, v, 8, 2, 1.6)
    streak = fbm(u, v, 4, 10, 4)
    edge = 0.55 + 0.25 * (n - 0.5) * 2
    d = np.clip((edge - np.abs(across)) / 0.4, 0, 1) * np.clip(0.7 + 0.6 * (streak - 0.5), 0, 1)
    rgb = heat(0.72 + 0.28 * d)
    save('fx-flowcore.png', rgb, np.clip(d * 1.2, 0, 1) * np.clip((1 - np.abs(across)) / 0.3, 0, 1))


# ── flames standing on the desk: roots at the bottom (v = 1), tongues up ──
def curtain():
    h, w = 256, 1024
    u, v = grid(h, w)
    up = 1 - v                                                 # 0 at the root .. 1 at the top
    n = warped(u, v * 0.8, 10, 2, 2.6)
    tongues = fbm(u, v, 22, 1, 3)                              # how tall each tongue stands
    fine = warped(u + 0.2, v, 28, 4, 1.4, 4)
    top = 0.38 + 0.55 * tongues + 0.2 * (n - 0.5)
    d = np.clip((top - up) / (0.2 + 0.25 * up), 0, 1) * np.clip(0.4 + 1.1 * (fine - 0.3), 0, 1)
    d = np.maximum(d, np.clip(1 - up / 0.12, 0, 1) * 0.9)     # the bed of fire it stands on
    hot = np.clip(0.95 - up * 1.1 + 0.3 * (fine - 0.5) + 0.15 * (n - 0.5), 0, 1)
    rgb = heat(0.2 + 0.8 * hot * (0.6 + 0.4 * d))
    a = np.clip(d * (1.15 - 0.4 * up), 0, 1)
    a *= np.clip((1 - up) / 0.08, 0, 1)                        # nothing touches the frame's top
    save('fx-curtain.png', rgb, a)


# ── the fire wall's mark: light behind the front, char and cinders behind that ──
def firering():
    n = 1024
    r, th, x, y = polar(n)
    u = (th / (2 * np.pi)) % 1.0
    nz = fbm(u, np.clip(r, 0, 1), 24, 4, 4)
    big = fbm(u, np.clip(r, 0, 1), 7, 2, 3)
    rag = 0.95 + 0.015 * (nz - 0.5) * 2
    # the fire's light thrown on the wood round its foot: soft, uneven, strongest just behind the flames
    lead = np.exp(-((r - rag + 0.01) / (0.03 + 0.02 * big)) ** 2) * (0.45 + 0.55 * big)
    halo = np.exp(-((r - rag + 0.06) / 0.09) ** 2) * (0.2 + 0.35 * nz)
    behind = np.clip((r - (rag - 0.22)) / 0.22, 0, 1) * (r < rag)  # 0 deep inside .. 1 at the front
    char = behind ** 1.3 * 0.8 * (0.55 + 0.45 * nz)            # the lacquer it scorched
    cind = (rng.random((n, n)) > 0.992) * behind * (r < rag - 0.03) * (nz > 0.5)
    cind = np.clip(cind + np.roll(cind, 1, 0) * 0.5 + np.roll(cind, 1, 1) * 0.5, 0, 1)
    glow = np.clip(lead + halo + cind * 0.9, 0, 1)
    a = np.clip(glow * 0.9 + char * (1 - glow), 0, 1) * np.clip((1 - r) / 0.02, 0, 1)
    rgb = heat(0.15 + 0.7 * glow) * np.clip(glow * 1.3, 0.0, 1)[..., None]
    save('fx-firering.png', rgb, a)


# ── a beam of his eyes ──
def beam():
    h, w = 64, 512
    u, v = grid(h, w)
    across = (v - 0.5) * 2
    shimmer = fbm(u, v, 12, 1, 4)
    thread = np.exp(-(across / 0.07) ** 2)
    glow = np.exp(-(across / (0.2 + 0.06 * (shimmer - 0.5))) ** 2)
    outer = np.exp(-(across / 0.45) ** 2) * 0.22
    a = np.clip(thread + glow * (0.45 + 0.4 * shimmer) + outer, 0, 1) * np.clip((1 - np.abs(across)) / 0.35, 0, 1) ** 1.5
    hot = np.clip(thread * 1.0 + glow * 0.5 + outer * 0.2, 0, 1)
    save('fx-beam.png', heat(0.25 + 0.75 * hot), a)


def groove():
    """a stretch of the groove the beam cut: a narrow molten seam, jagged, in wide charred lips, drops of melt thrown
    out of it; soft only at its two ends (laid overlapping along the path)"""
    h, w = 128, 256
    u, v = grid(h, w)
    across = (v - 0.5) * 2
    along = (u - 0.5) * 2
    nz = fbm(u, v, 10, 4, 5)
    jag = fbm(u, 0.5 + 0 * v, 24, 1, 4)
    ends = np.clip((1 - np.abs(along)) / 0.3, 0, 1)
    seam = np.exp(-(np.abs(across + 0.12 * (jag - 0.5)) / (0.07 + 0.05 * nz)) ** 1.6)
    hotrim = np.exp(-(across / 0.22) ** 2) * 0.45
    lips = np.clip(1 - np.abs(across) / (0.75 + 0.2 * (nz - 0.5)), 0, 1) ** 0.6
    drops = (rng.random((h, w)) > 0.993) * (np.abs(across) < 0.6)
    drops = np.clip(drops + np.roll(drops, 1, 1) * 0.7, 0, 1)
    glow = np.clip(seam * 1.2 + hotrim + drops, 0, 1) * ends
    a = np.clip(glow + lips * 0.9 * (1 - glow), 0, 1) * ends ** 0.6
    rgb = heat(0.35 + 0.65 * np.clip(seam + drops, 0, 1)) * np.clip(glow * 1.4, 0, 1)[..., None]
    save('fx-groove.png', rgb, a)


def streak():
    """a spark: a tiny hot streak (it is drawn stretched along its motion), white-hot head, a fading tail"""
    n = 128
    u, v = grid(n, n)
    x = (u - 0.5) * 2
    y = (v - 0.5) * 2
    core = np.exp(-(x / 0.07) ** 2) * np.clip(1 - np.abs(y) / 0.95, 0, 1) ** 0.8 * np.clip(0.35 + 0.65 * (1 - y) / 2, 0, 1)
    halo = np.exp(-(x / 0.22) ** 2) * np.clip(1 - np.abs(y), 0, 1) * 0.35
    a = np.clip(core + halo, 0, 1)
    rgb = np.dstack([np.ones_like(a), 0.85 + 0.15 * core, 0.6 + 0.4 * core])
    save('fx-streak.png', rgb, a, raise_=False)


# ── warnings: scorch, cinders and light, readable from the player's low camera ──
def warn():
    """the light of the burning thing about to land, thrown on the wood under it, and the lacquer already scorching at
    its rim: a warm pool, brightest in the middle, ringed by a ragged brown scorch with cinders caught in it"""
    n = 512
    r, th, x, y = polar(n)
    u = (th / (2 * np.pi)) % 1.0
    nz = fbm(u, np.clip(r, 0, 1), 16, 4, 5)
    big = fbm(u, np.clip(r, 0, 1), 5, 2, 3)
    fine = fbm((x + 1) / 2, (y + 1) / 2, 10, 10, 5)
    rim = 0.82 + 0.06 * (big - 0.5) * 2
    pool = np.clip(1 - r / rim, 0, 1) ** 0.7 * (0.75 + 0.35 * fine)          # the light
    scorch = np.exp(-((r - rim) / (0.06 + 0.04 * nz)) ** 2) * (0.55 + 0.45 * nz)  # the lacquer browning
    edge = np.exp(-((r - rim + 0.02) / 0.018) ** 2) * np.clip((nz - 0.45) * 3, 0, 1)  # where it has caught: glowing
    cind = (rng.random((n, n)) > 0.994) * (np.abs(r - rim) < 0.07)
    cind = np.clip(cind + np.roll(cind, 1, 0) * 0.6 + np.roll(cind, 1, 1) * 0.6, 0, 1)
    glow = np.clip(pool * 0.75 + edge + cind, 0, 1)
    a = np.clip(glow * 0.85 + scorch * 0.7 * (1 - glow), 0, 1) * np.clip((1 - r) / 0.05, 0, 1)
    rgb = heat(0.25 + 0.65 * np.clip(pool * 0.6 + edge + cind, 0, 1)) * np.clip(0.15 + glow * 1.3, 0, 1)[..., None]
    save('fx-warn.png', rgb, a)


def closer():
    n = 512
    r, th, x, y = polar(n)
    u = (th / (2 * np.pi)) % 1.0
    nz = fbm(u, np.clip(r, 0, 1), 40, 2, 4)
    broken = np.clip((fbm(u, 0.5 + 0 * r, 18, 1, 3) - 0.35) * 3, 0, 1)
    ring = np.exp(-((r - 0.9) / 0.016) ** 2) * broken
    sparks = (rng.random((n, n)) > 0.992) * (np.abs(r - 0.9) < 0.03)
    sparks = np.clip(sparks + np.roll(sparks, 1, 1) * 0.7 + np.roll(sparks, 1, 0) * 0.7, 0, 1)
    halo = np.exp(-((r - 0.9) / 0.05) ** 2) * 0.3 * broken
    glow = np.clip(ring * (0.6 + 0.5 * nz) + sparks + halo, 0, 1)
    save('fx-closer.png', heat(0.4 + 0.6 * glow), glow * np.clip((1 - r) / 0.04, 0, 1))


def pool():
    n = 512
    r, th, x, y = polar(n)
    u = (th / (2 * np.pi)) % 1.0
    big = fbm(u, np.clip(r, 0, 1), 6, 2, 3)
    nz = fbm((x + 1) / 2, (y + 1) / 2, 6, 6, 5)
    rr = r / (0.75 + 0.25 * big)
    a = np.clip(1 - rr, 0, 1) ** 1.6 * (0.7 + 0.3 * nz)
    save('fx-pool.png', heat(0.35 + 0.5 * a), a * 0.9)


def impact():
    n = 512
    r, th, x, y = polar(n)
    u = (th / (2 * np.pi)) % 1.0
    tend = fbm(u, np.clip(r, 0, 1) * 0.5, 9, 2, 4)
    nz = fbm((x + 1) / 2, (y + 1) / 2, 8, 8, 5)
    reach = 0.35 + 0.55 * np.clip(tend - 0.3, 0, 1) ** 1.3
    d = np.clip((reach - r) / (0.25 + 0.2 * r), 0, 1) * (0.6 + 0.5 * nz)
    core = np.clip(1 - r / 0.28, 0, 1) ** 1.2
    hot = np.clip(core + d * 0.45, 0, 1)
    a = np.clip(d + core, 0, 1) * np.clip((1 - r) / 0.1, 0, 1)
    save('fx-impact.png', heat(0.3 + 0.7 * hot), a)


def shock():
    n = 512
    r, th, x, y = polar(n)
    u = (th / (2 * np.pi)) % 1.0
    nz = fbm(u, np.clip(r, 0, 1), 20, 4, 5)
    big = fbm(u, np.clip(r, 0, 1), 6, 1, 3)
    front = 0.82 + 0.08 * (big - 0.5) * 2
    dust = np.clip(1 - np.abs(r - front) / (0.12 + 0.08 * nz), 0, 1) ** 1.5 * (0.4 + 0.6 * nz) * np.clip((big - 0.2) * 2, 0, 1)
    a = np.clip(dust * 0.9, 0, 1) * np.clip((1 - r) / 0.05, 0, 1)
    tone = 0.5 + 0.3 * nz
    rgb = np.dstack([tone * 0.95, tone * 0.82, tone * 0.66])
    save('fx-shock.png', rgb, a, raise_=False)


def doorlight():
    """the elevator's light thrown across the dark office floor through its opening doors: a fan from the doorway,
    its sides the soft shadows of the door frame (sharper near the door, blurring with distance), falling off with
    distance, a grain of floorboards in it. v = 0 at the door"""
    h, w = 1024, 512
    u, v = grid(h, w)
    across = (u - 0.5) * 2
    half = 0.32 + 0.62 * v                      # the fan widens away from the door
    soft = 0.03 + 0.25 * v                       # the penumbra blurs with distance
    fan = np.clip((half - np.abs(across)) / (soft * half + 1e-3), 0, 1)
    fall = (1 - v) ** 1.4 * np.clip(v / 0.02, 0, 1)
    boards = 0.88 + 0.12 * fbm(u, v * 0.2, 2, 30, 3)
    a = np.clip(fan * fall * boards, 0, 1)
    rgb = np.dstack([np.ones_like(a), 0.8 * np.ones_like(a), 0.55 * np.ones_like(a)]) * (0.6 + 0.4 * a)[..., None]
    save('fx-doorlight.png', rgb, a * 0.95)


def hurtburn():
    """the screen's edge catching fire when you are hit: four frames of a ragged front of flame eating in from the edge
    (a hot white-yellow rim where it burns, orange tongues, a charred dark band and embers behind it), for the HUD
    (assets/ui/hurt-burn.png: frames stacked, each 1024 x 256, the edge along the bottom; the HUD turns it for the
    sides by cropping)"""
    W_, H_ = 1024, 256
    out = np.zeros((H_ * 4, W_, 4), np.float32)
    u, v = grid(H_, W_)
    up = 1 - v                                      # 0 at the screen's edge .. 1 inward
    for k in range(4):
        sh = k / 4.0
        n = warped((u + sh * 0.13) % 1.0, v * 0.8 + sh, 12, 2, 2.4)
        tongues = fbm((u + sh * 0.07) % 1.0, v * 0 + sh, 26, 1, 3)
        fine = warped((u + 0.3 + sh * 0.21) % 1.0, v + sh, 30, 4, 1.4, 4)
        reach = 0.32 + 0.45 * tongues + 0.15 * (n - 0.5)
        d = np.clip((reach - up) / (0.12 + 0.2 * up), 0, 1) * np.clip(0.45 + 1.1 * (fine - 0.3), 0, 1)
        char = np.clip(1 - up / 0.22, 0, 1) * (0.6 + 0.4 * n)        # the burnt edge itself, dark
        rim = np.exp(-((up - reach * 0.85) / 0.05) ** 2) * d
        hot = np.clip(0.2 + 0.45 * (1 - up / max(1e-3, 0.8)) * d + 0.45 * rim, 0, 1)
        emb = (rng.random((H_, W_)) > 0.9985) * (up < reach + 0.15) * (up > 0.05)
        emb = np.clip(emb + np.roll(emb, 1, 0) * 0.6 + np.roll(emb, 1, 1) * 0.6, 0, 1)
        glow = np.clip(d + emb, 0, 1)
        rgb = heat(0.15 + 0.75 * hot) * glow[..., None] + np.array([0.04, 0.02, 0.01]) * (char * (1 - glow))[..., None]
        a = np.clip(glow * 0.95 + char * 0.85 * (1 - glow), 0, 1)
        out[k * H_:(k + 1) * H_, :, :3] = rgb
        out[k * H_:(k + 1) * H_, :, 3] = a
    img = (np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(img, 'RGBA').save(os.path.join(UI_OUT, 'hurt-burn.png'), optimize=True)
    print('hurt-burn.png', W_, 'x', H_ * 4)
    # the same turned for the left edge (frames side by side, each 256 x 1024: the edge along the left; the HUD flips it
    # for the right)
    side = Image.new('RGBA', (H_ * 4, W_))
    full = Image.fromarray(img, 'RGBA')
    for k in range(4):
        side.paste(full.crop((0, k * H_, W_, (k + 1) * H_)).transpose(Image.ROTATE_270), (k * H_, 0))
    side.save(os.path.join(UI_OUT, 'hurt-burn-side.png'), optimize=True)


def skullcrack():
    """a crack in his skull: forked fissures with his fire glowing in them, chipped dark bone at their lips, readable
    from across the desk (laid on the cranium, one more for every blow)"""
    n = 512
    r, th, x, y = polar(n)
    a = np.zeros((n, n), np.float32)
    glow = np.zeros((n, n), np.float32)
    pts = []
    def branch(x0, y0, ang, length, width, depth):
        steps = int(length * 240)
        px, py = x0, y0
        for i in range(steps):
            ang += rng.normal(0, 0.07) + (0.5 if rng.random() < 0.02 else 0) * rng.choice([-1, 1])
            px += np.cos(ang) / 240
            py += np.sin(ang) / 240
            pts.append((px, py, width * (1 - i / steps * 0.7)))
            if depth < 3 and rng.random() < 0.015:
                branch(px, py, ang + rng.choice([-1, 1]) * (0.6 + rng.random() * 0.6), length * 0.45, width * 0.6, depth + 1)
    for k in range(4):
        branch(0, 0, k * np.pi / 2 + rng.normal(0, 0.4), 0.85 + rng.random() * 0.1, 0.04, 0)
    for (px, py, w) in pts[::2]:
        d = np.hypot(x - px, y - py)
        a = np.maximum(a, np.clip(1 - d / (w * 2.2), 0, 1))
        glow = np.maximum(glow, np.clip(1 - d / (w * 0.55), 0, 1))
    a *= np.clip((1 - r) / 0.1, 0, 1)
    rgb = heat(0.35 + 0.65 * glow) * glow[..., None] + np.array([0.06, 0.04, 0.03]) * ((a - glow).clip(0, 1))[..., None]
    save('fx-skullcrack.png', rgb, np.clip(a, 0, 1))


def cracklight():
    """the white-hot crack of light out of his temple when he is stomped: jagged rays bursting from a point"""
    n = 512
    r, th, x, y = polar(n)
    u = (th / (2 * np.pi)) % 1.0
    rays = fbm(u, 0.5 + 0 * r, 34, 1, 3)
    ray = np.clip((rays - 0.55) * 6, 0, 1) * np.clip(1 - r / (0.5 + 0.5 * rays), 0, 1) ** 1.5
    core = np.clip(1 - r / 0.18, 0, 1) ** 1.2
    halo = np.exp(-(r / 0.35) ** 2) * 0.5
    g = np.clip(ray + core + halo, 0, 1)
    save('fx-cracklight.png', heat(0.55 + 0.45 * g), g * np.clip((1 - r) / 0.08, 0, 1))


def flamewhite():
    """the breath's flipbook (fx-flamejet.png, tools/make_flame_jet.py) as white light with its shape: particles tint it
    (the cold white-blue fire of the stub you throw back)"""
    src = np.asarray(Image.open(os.path.join(ROOT, 'assets', 'textures', 'fx-flamejet.png')).convert('RGBA')).astype(np.float32) / 255
    lum = np.clip(src[..., :3].max(axis=2) * 1.3, 0, 1)
    rgb = np.dstack([0.55 + 0.45 * lum, 0.75 + 0.25 * lum, np.ones_like(lum)])
    save('fx-flamewhite.png', rgb, src[..., 3], raise_=False)


hurtburn()
for f in (flow, flowcore, curtain, firering, beam, groove, streak, warn, closer, pool, impact, shock, flamewhite, doorlight, skullcrack, cracklight):
    f()

# a contact sheet over black
tiles = []
for name, img in made:
    im = Image.fromarray((np.clip(img[..., :3] * img[..., 3:4], 0, 1) * 255).astype(np.uint8))
    im.thumbnail((512, 256))
    tiles.append((name, im))
W = 512 * 3
rows = (len(tiles) + 2) // 3
sheet = Image.new('RGB', (W, rows * 270), (0, 0, 0))
for i, (name, im) in enumerate(tiles):
    sheet.paste(im, ((i % 3) * 512, (i // 3) * 270))
sheet.save(os.path.join(ROOT, 'design', 'vfx-textures.png'))
print('design/vfx-textures.png')
