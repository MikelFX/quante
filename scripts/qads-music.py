# Qads voice-over music beds — synthesised here, no samples, no third-party licence.
#   python3 scripts/qads-music.py            → public/qads/music/{drive,calm,luxe}.m4a
# Each bed is a whole number of bars and loops seamlessly (the reverb tail is folded back onto
# the start), so ffmpeg's -stream_loop can cover any clip length. They sit under a narrator:
# nothing busy in the 1–4 kHz speech band, no melody that fights the voice.
import os, subprocess, tempfile
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile

SR = 48000
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'qads', 'music')


def mtof(m): return 440 * 2 ** ((m - 69) / 12)
def tt(d): return np.arange(int(d * SR)) / SR
def filt(x, kind, f, order=2): return sosfilt(butter(order, np.clip(f, 20, SR * .47), btype=kind, fs=SR, output='sos'), x)


def env(n, a, r, curve=4.):
    t = np.arange(n) / SR
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t * curve / max(r, 1e-4))


class Mix:
    def __init__(self, dur):
        self.dur = dur
        self.n = int(dur * SR)
        self.dry = np.zeros((2, self.n + SR * 4))
        self.wet = np.zeros((2, self.n + SR * 4))

    def add(self, sig, t, g=1., pan=0., verb=.2):
        i = int(t * SR)
        n = min(len(sig), self.dry.shape[1] - i)
        if n <= 0:
            return
        l, r = np.cos((pan + 1) * np.pi / 4) * 1.414, np.sin((pan + 1) * np.pi / 4) * 1.414
        self.dry[0, i:i + n] += sig[:n] * g * l
        self.dry[1, i:i + n] += sig[:n] * g * r
        self.wet[0, i:i + n] += sig[:n] * g * l * verb
        self.wet[1, i:i + n] += sig[:n] * g * r * verb

    def render(self, room=2.2):
        rng = np.random.default_rng(7)
        ir_t = tt(room)
        ir = rng.standard_normal((2, len(ir_t))) * np.exp(-ir_t * 6.5 / room)
        ir = np.stack([filt(ir[0], 'low', 5000), filt(ir[1], 'low', 4600)]) * .05
        wet = np.stack([fftconvolve(self.wet[c], ir[c])[: self.dry.shape[1]] for c in range(2)])
        full = self.dry + wet
        out = full[:, : self.n].copy()
        tail = full[:, self.n:]
        out[:, : tail.shape[1]] += tail[:, : self.n]  # loop seam: the tail rings into bar 1
        out = np.stack([filt(out[c], 'high', 35) for c in range(2)])
        peak = np.max(np.abs(out)) or 1
        return out / peak * .89


def saw(f, t): return 2 * ((t * f) % 1) - 1


def pad(m, notes, t0, d, cutoff, g, verb=.45, det=.08):
    t = tt(d)
    sig = np.zeros_like(t)
    for n in notes:
        for dv in (-det, det):
            sig += saw(mtof(n + dv), t + dv)
    sig = filt(sig, 'low', cutoff) / len(notes)
    e = np.minimum(1, t / .6) * np.minimum(1, (d - t) / .8)
    for pan in (-.5, .5):
        m.add(sig * e * g, t0, pan=pan, verb=verb)


def kick(m, t0, g=1.):
    t = tt(.4)
    f = 48 + 90 * np.exp(-t * 35)
    sig = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(t), .002, .38, 5)
    m.add(sig * g, t0, verb=.02)


def hat(m, t0, g=1., pan=.25):
    rng = np.random.default_rng(int(t0 * 1000))
    t = tt(.08)
    sig = filt(rng.standard_normal(len(t)), 'high', 8000) * env(len(t), .001, .06, 6)
    m.add(sig * g, t0, pan=pan, verb=.08)


def bass(m, note, t0, d, g=1.):
    t = tt(d)
    f = mtof(note)
    sig = np.sin(2 * np.pi * f * t) + .25 * np.sin(4 * np.pi * f * t)
    sig = filt(sig, 'low', 400) * env(len(t), .01, d, 2.2)
    m.add(sig * g, t0, verb=.03)


def pluck(m, note, t0, g=1., pan=0., cutoff=2400):
    t = tt(.9)
    f = mtof(note)
    sig = saw(f, t) * .6 + np.sin(2 * np.pi * f * t)
    sig = filt(sig, 'low', cutoff) * env(len(t), .003, .7, 6)
    m.add(sig * g, t0, pan=pan, verb=.35)


def bell(m, note, t0, g=1., pan=0.):
    t = tt(3.)
    f = mtof(note)
    sig = np.sin(2 * np.pi * f * t + 1.2 * np.sin(2 * np.pi * f * 3.5 * t) * np.exp(-t * 3))
    m.add(sig * env(len(t), .004, 3, 4) * g, t0, pan=pan, verb=.6)


def drive():
    # 112 BPM, A minor → F → C → G, four-on-the-floor, offbeat hats, pumping pad.
    bpm = 112; beat = 60 / bpm; bar = 4 * beat; bars = 16
    m = Mix(bars * bar)
    prog = [([57, 60, 64, 67], 45), ([53, 57, 60, 64], 41), ([48, 52, 55, 60], 36), ([55, 59, 62, 65], 43)]
    for b in range(bars):
        notes, root = prog[b % 4]
        t0 = b * bar
        pad(m, notes, t0, bar + .3, 1400 + 400 * ((b // 4) % 2), .14)
        for k in range(4):
            kick(m, t0 + k * beat, .9)
            hat(m, t0 + k * beat + beat / 2, .22, pan=.3)
            bass(m, root, t0 + k * beat + beat / 2, beat * .45, .5)
        if b % 2 == 1:
            for k, n in enumerate([notes[1] + 12, notes[2] + 12, notes[3] + 12, notes[2] + 12]):
                pluck(m, n, t0 + k * beat + beat * .75, .14, pan=-.4 + .25 * k, cutoff=2000)
    return m.render(1.6)


def calm():
    # 84 BPM, D major (Dmaj7 – Bm7 – Gmaj9 – A6), soft pulse, airy arpeggio, no drums.
    bpm = 84; beat = 60 / bpm; bar = 4 * beat; bars = 12
    m = Mix(bars * bar)
    prog = [([62, 66, 69, 73], 50), ([59, 62, 66, 69], 47), ([55, 59, 62, 66, 69], 43), ([57, 61, 64, 66], 45)]
    for b in range(bars):
        notes, root = prog[b % 4]
        t0 = b * bar
        pad(m, notes, t0, bar + .6, 1100, .16, verb=.55)
        bass(m, root, t0, bar * .95, .38)
        arp = [notes[0] + 12, notes[2] + 12, notes[1] + 12, notes[-1] + 12]
        for k in range(8):
            pluck(m, arp[k % 4], t0 + k * beat / 2, .07 if k % 2 else .1, pan=-.5 + k / 8, cutoff=1800)
    return m.render(2.8)


def luxe():
    # 70 BPM, C minor, deep pads, slow sub pulse, sparse bells — dark and expensive.
    bpm = 70; beat = 60 / bpm; bar = 4 * beat; bars = 10
    m = Mix(bars * bar)
    prog = [([48, 55, 63, 67, 70], 36), ([44, 51, 60, 63, 67], 32), ([46, 53, 62, 65, 70], 34), ([43, 50, 59, 62, 67], 31)]
    for b in range(bars):
        notes, root = prog[b % 4]
        t0 = b * bar
        pad(m, notes, t0, bar + 1., 800, .2, verb=.6, det=.11)
        for k in range(4):
            bass(m, root, t0 + k * beat, beat * .9, .42 if k == 0 else .22)
            if k % 2 == 1:
                hat(m, t0 + k * beat, .06, pan=-.2)
        if b % 2 == 0:
            bell(m, notes[-1] + 12, t0 + beat * 2.5, .05, pan=.35)
    return m.render(3.2)


def write(name, audio):
    os.makedirs(OUT, exist_ok=True)
    with tempfile.TemporaryDirectory() as d:
        wav = os.path.join(d, f'{name}.wav')
        wavfile.write(wav, SR, (audio.T * 32767).astype(np.int16))
        out = os.path.join(OUT, f'{name}.m4a')
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out], check=True)
        print(out, f'{audio.shape[1] / SR:.1f}s', f'{os.path.getsize(out) // 1024} KB')


if __name__ == '__main__':
    for name, fn in (('drive', drive), ('calm', calm), ('luxe', luxe)):
        write(name, fn())
