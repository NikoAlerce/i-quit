"""The fight's sounds, synthesised from scratch (numpy; nothing recorded or downloaded), written as .ogg next to the other
sounds. Each is short and mono: the scene places them in the world (src/fightFx.ts).

  python -I tools/make_fight_sounds.py      (needs ffmpeg on the PATH for the .ogg encode)
      -> assets/sounds/fight-*.ogg

  slam    a giant fist into a walnut desk: a sub thump that drops in pitch, the wood's knock, splinters
  whoosh  an arm the size of a bus cutting the air
  fire    his breath of fire: a roaring rush with crackle
  smoke   a long exhale of cigar smoke
  laugh   a skeleton's laugh: the jaw chattering in bursts, a hollow throat under it
  roar    his angry bellow
  hurt    you are hit
  pow     you punch a fist
  crack   you crack his skull
  tick    the clock near midnight
  heart   your heartbeat on the last heart
  win     the sting when he signs (you quit)
  fired   the sting when you are fired
  ding    the elevator arrives"""
import os
import subprocess
import tempfile
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.path.join(ROOT, 'assets', 'sounds')
SR = 32000
rng = np.random.default_rng(1200)


def t_(secs):
    return np.arange(int(SR * secs)) / SR


def env(t, attack, decay, hold=0.0):
    a = np.clip(t / max(attack, 1e-4), 0, 1)
    d = np.where(t < attack + hold, 1.0, np.exp(-(t - attack - hold) / decay))
    return a * d


def lp(x, f, order=2):
    return sosfilt(butter(order, f, 'low', fs=SR, output='sos'), x)


def hp(x, f, order=2):
    return sosfilt(butter(order, f, 'high', fs=SR, output='sos'), x)


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], 'band', fs=SR, output='sos'), x)


def noise(n):
    return rng.standard_normal(n)


def sweep_sine(t, f0, f1, k=1.0):
    f = f1 + (f0 - f1) * np.exp(-t * k)
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


def norm(x, peak=0.9):
    x = x - np.mean(x)
    return x / (np.max(np.abs(x)) + 1e-9) * peak


def fade(x, secs=0.02):
    n = int(SR * secs)
    x[-n:] *= np.linspace(1, 0, n)
    return x


def slam():
    t = t_(1.4)
    sub = sweep_sine(t, 95, 32, 7) * env(t, 0.004, 0.35)
    knock = bp(noise(len(t)), 120, 900) * env(t, 0.001, 0.07) * 1.4
    wood = sum(np.sin(2 * np.pi * f * t + rng.uniform(0, 6)) * np.exp(-t * d) for f, d in [(173, 14), (241, 18), (388, 22), (617, 30)]) * 0.35
    splinter = hp(noise(len(t)), 2500) * env(t, 0.002, 0.04) * 0.5
    rubble = lp(noise(len(t)), 300) * env(t, 0.02, 0.4) * 0.6
    return fade(norm(np.tanh((sub * 1.6 + knock + wood + splinter + rubble) * 1.3)))


def whoosh():
    t = t_(0.8)
    x = noise(len(t))
    out = np.zeros_like(x)
    # a band that rises then falls, slices summed
    for i, c in enumerate(np.linspace(0, 1, 16)):
        f = 300 + 1300 * np.sin(np.pi * c)
        seg = bp(x, f * 0.7, f * 1.3)
        w = np.exp(-((t / 0.8 - c) / 0.09) ** 2)
        out += seg * w
    return fade(norm(out * np.sin(np.pi * np.clip(t / 0.8, 0, 1)) ** 1.5, 0.8))


def fire():
    t = t_(2.4)
    rush = lp(noise(len(t)), 1800) * 0.8 + bp(noise(len(t)), 200, 600) * 0.6
    rumble = lp(noise(len(t)), 90, 4) * 3
    crackle = np.zeros(len(t))
    for _ in range(140):
        i = rng.integers(0, len(t) - 400)
        crackle[i:i + 400] += hp(noise(400), 3000) * np.exp(-np.arange(400) / 40) * rng.uniform(0.3, 1)
    shape = np.clip(t / 0.25, 0, 1) * np.clip((2.4 - t) / 0.5, 0, 1)
    wob = 1 + 0.25 * np.sin(2 * np.pi * 5.5 * t) * np.sin(2 * np.pi * 0.7 * t)
    return fade(norm(np.tanh((rush * wob + rumble + crackle * 0.5) * shape * 1.4), 0.85))


def smoke():
    t = t_(1.7)
    x = bp(noise(len(t)), 400, 3200) * 0.7 + lp(noise(len(t)), 300) * 0.3
    shape = np.clip(t / 0.15, 0, 1) * np.clip((1.7 - t) / 0.9, 0, 1) ** 1.3
    return fade(norm(x * shape * (1 + 0.15 * np.sin(2 * np.pi * 3 * t)), 0.7))


def laugh():
    t = t_(2.2)
    out = np.zeros(len(t))
    # five bursts of "ha", each a run of jaw clacks over a hollow formant
    starts = [0.0, 0.36, 0.7, 1.02, 1.32]
    for k, s in enumerate(starts):
        dur = 0.3
        i0 = int(s * SR)
        n = int(dur * SR)
        tt = np.arange(n) / SR
        f0 = 120 - 10 * k
        glottal = (np.sin(2 * np.pi * f0 * tt) > 0.6).astype(float)
        throat = bp(glottal + noise(n) * 0.4, 380 - 20 * k, 900 - 40 * k) * np.sin(np.pi * tt / dur) ** 0.7
        clacks = np.zeros(n)
        for c in np.arange(0, dur, 1 / 15):
            j = int(c * SR)
            if j + 300 < n:
                clacks[j:j + 300] += bp(noise(300), 1500, 5000) * np.exp(-np.arange(300) / 25) * 1.5
                clacks[j:j + 300] += np.sin(2 * np.pi * 900 * np.arange(300) / SR) * np.exp(-np.arange(300) / 30) * 0.6
        out[i0:i0 + n] += (throat * 0.9 + clacks) * (1 - 0.12 * k)
    tail = bp(noise(len(t)), 200, 700) * np.exp(-((t - 1.75) / 0.25) ** 2) * 0.4
    return fade(norm(np.tanh((out + tail) * 1.2), 0.85))


def roar():
    t = t_(1.6)
    f = 52 + 8 * np.sin(2 * np.pi * 3 * t) + 10 * np.exp(-t * 3)
    ph = 2 * np.pi * np.cumsum(f) / SR
    saw = (ph / (2 * np.pi)) % 1.0 * 2 - 1
    growl = bp(saw + 0.4 * noise(len(t)), 120, 1100) * (1 + 0.5 * np.sin(2 * np.pi * 27 * t))
    breath = bp(noise(len(t)), 500, 2500) * 0.35
    shape = np.clip(t / 0.12, 0, 1) * np.clip((1.6 - t) / 0.6, 0, 1)
    return fade(norm(np.tanh((growl + breath) * shape * 2.2), 0.9))


def hurt():
    t = t_(0.55)
    thump = sweep_sine(t, 160, 60, 12) * env(t, 0.002, 0.12)
    crunch = bp(noise(len(t)), 600, 4000) * env(t, 0.001, 0.05)
    return fade(norm(np.tanh((thump * 1.5 + crunch) * 1.6)))


def pow_():
    t = t_(0.4)
    thump = sweep_sine(t, 220, 90, 18) * env(t, 0.002, 0.08)
    slap = bp(noise(len(t)), 900, 5000) * env(t, 0.0005, 0.02)
    return fade(norm(np.tanh((thump * 1.3 + slap * 0.9) * 1.5)))


def crack():
    t = t_(0.5)
    snap = hp(noise(len(t)), 1800) * env(t, 0.0003, 0.012) * 2
    bone = sum(np.sin(2 * np.pi * f * t) * np.exp(-t * d) for f, d in [(1320, 40), (1870, 55), (2650, 70), (760, 30)]) * 0.5
    body = sweep_sine(t, 300, 120, 20) * env(t, 0.001, 0.06)
    return fade(norm(np.tanh((snap + bone + body) * 1.4)))


def tick():
    t = t_(0.12)
    x = (np.sin(2 * np.pi * 2900 * t) + 0.5 * np.sin(2 * np.pi * 4700 * t)) * np.exp(-t * 90) + hp(noise(len(t)), 4000) * np.exp(-t * 400)
    return fade(norm(x, 0.7), 0.01)


def heart():
    t = t_(0.75)
    def beat(at, amp):
        tt = np.clip(t - at, 0, None)
        return np.sin(2 * np.pi * (55 + 25 * np.exp(-tt * 30)) * tt) * env(tt, 0.004, 0.07) * (t >= at) * amp
    return fade(norm(lp(beat(0, 1.0) + beat(0.22, 0.75), 400), 0.9))


def brass(t, f):
    ph = 2 * np.pi * f * t
    x = sum(np.sin(ph * k) / k ** 1.1 for k in range(1, 12))
    return x


def win():
    t = t_(2.8)
    out = np.zeros(len(t))
    notes = [(0.0, 392.0), (0.14, 493.9), (0.28, 587.3), (0.46, 784.0)]
    for at, f in notes:
        tt = np.clip(t - at, 0, None)
        e = (t >= at) * np.clip(tt / 0.03, 0, 1) * (np.exp(-tt * 1.4) if at > 0.4 else np.exp(-tt * 5))
        out += brass(tt, f) * e * (1.3 if at > 0.4 else 0.8)
        out += brass(tt, f / 2) * e * 0.4
    shimmer = sum(np.sin(2 * np.pi * f * t) for f in (1568, 2349, 3136)) * np.exp(-np.clip(t - 0.46, 0, None) * 2) * (t > 0.46) * 0.15
    return fade(norm(lp(out, 5000) + shimmer, 0.85), 0.2)


def fired():
    t = t_(2.6)
    out = np.zeros(len(t))
    for i, (at, f0) in enumerate([(0.0, 233.1), (0.5, 220.0), (1.0, 207.7), (1.5, 196.0)]):
        tt = np.clip(t - at, 0, None)
        last = i == 3
        f = f0 * (1 + (0.02 * np.sin(2 * np.pi * 6 * tt) if last else 0)) - (8 * tt if last else 0)
        ph = 2 * np.pi * np.cumsum(np.where(t >= at, f, 0)) / SR
        x = sum(np.sin(ph * k) / k for k in range(1, 9))
        e = (t >= at) * np.clip(tt / 0.04, 0, 1) * (np.exp(-np.clip(tt - 0.3, 0, None) * 12) if not last else np.clip((1.1 - tt) / 0.6, 0, 1))
        wah = 0.5 + 0.5 * np.clip(tt / 0.2, 0, 1)
        out += lp(x, 600 + 1600 * float(np.mean(wah))) * e
    return fade(norm(out, 0.8), 0.1)


def ding():
    t = t_(2.4)
    x = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * d) for f, a, d in [(1046.5, 1.0, 1.6), (2093, 0.4, 2.5), (2637, 0.25, 3.5), (3520, 0.15, 5), (523.25, 0.3, 1.2)])
    y = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * d) for f, a, d in [(830.6, 1.0, 1.5), (1661, 0.4, 2.4), (2093, 0.2, 3.4)])
    d2 = int(0.5 * SR)
    out = x.copy()
    out[d2:] += y[:-d2]
    return fade(norm(out * np.clip(t / 0.003, 0, 1), 0.8), 0.2)


SOUNDS = {'slam': slam, 'whoosh': whoosh, 'fire': fire, 'smoke': smoke, 'laugh': laugh, 'roar': roar, 'hurt': hurt,
          'pow': pow_, 'crack': crack, 'tick': tick, 'heart': heart, 'win': win, 'fired': fired, 'ding': ding}

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    tmp = tempfile.mkdtemp()
    for name, fn in SOUNDS.items():
        x = fn()
        wav = os.path.join(tmp, name + '.wav')
        wavfile.write(wav, SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))
        dst = os.path.join(OUT, 'fight-' + name + '.ogg')
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-c:a', 'libvorbis', '-q:a', '4', dst], check=True)
        print(name, round(len(x) / SR, 2), 's ->', os.path.relpath(dst, ROOT))
