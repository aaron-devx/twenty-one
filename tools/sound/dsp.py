"""Small sound workshop: loading, filters, envelopes, rooms, loudness. Everything is mono, 44.1 kHz, float64."""
import subprocess
import numpy as np
from scipy import signal
from scipy.fft import next_fast_len
from scipy.ndimage import minimum_filter1d, uniform_filter1d

SR = 44100
used = set()                    # every pack file a cue was built from, for CREDITS.txt
PACKS = {'fm': '/tmp/npmx/fm/package/sounds/%s.flac', 'es': '/tmp/npmx/es/package/files/%s.mp3'}
rng = np.random.default_rng(21)


def reseed(n):
    """Each cue starts from its own seed, so changing one cue never changes another."""
    global rng
    rng = np.random.default_rng(n)


def count(secs):
    return max(1, int(round(secs * SR)))


def db(x):
    return 10 ** (x / 20)


def to_db(x):
    return 20 * np.log10(np.maximum(x, 1e-9))


# --- loading ---
_cache = {}


def rec(ref, start=0.0, end=None, ch='loud'):
    """A piece of a pack recording. ref is 'es:name' or 'fm:folder/name'. Stereo files give their louder side."""
    used.add(ref)
    if ref not in _cache:
        pack, name = ref.split(':')
        cmd = ['ffmpeg', '-v', 'error', '-i', PACKS[pack] % name, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-']
        _cache[ref] = np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, np.float32).reshape(-1, 2).astype(float)
    a = _cache[ref]
    side = {'L': 0, 'R': 1}.get(ch, int(np.sum(a[:, 1] ** 2) > np.sum(a[:, 0] ** 2)))
    x = a[count(start) - 1 if start else 0: count(end) if end else None, side]
    return x.copy()


# --- filters (order 2 means 12 dB per octave) ---
def _sos(kind, f, order):
    return signal.butter(order, f, kind, fs=SR, output='sos')


def hp(x, f, order=2):
    return signal.sosfilt(_sos('highpass', f, order), x)


def lp(x, f, order=2):
    return signal.sosfilt(_sos('lowpass', min(f, SR * .49), order), x)


def bp(x, lo, hi, order=2):
    return hp(lp(x, hi, order), lo, order)


def _biquad(x, b, a):
    return signal.lfilter(np.array(b) / a[0], np.array(a) / a[0], x)


def peak(x, f, q, gain):
    """Bell filter: lifts or cuts gain dB around f."""
    A, w = 10 ** (gain / 40), 2 * np.pi * f / SR
    al, c = np.sin(w) / (2 * q), np.cos(w)
    return _biquad(x, [1 + al * A, -2 * c, 1 - al * A], [1 + al / A, -2 * c, 1 - al / A])


def shelf(x, f, gain, high=True):
    A, w = 10 ** (gain / 40), 2 * np.pi * f / SR
    c, al, s = np.cos(w), np.sin(w) / 2 * np.sqrt(2), 2 * np.sqrt(A) * np.sin(w) / 2 * np.sqrt(2)
    k = 1 if high else -1
    b = [A * ((A + 1) + k * (A - 1) * c + s), -2 * k * A * ((A - 1) + k * (A + 1) * c), A * ((A + 1) + k * (A - 1) * c - s)]
    a = [(A + 1) - k * (A - 1) * c + s, 2 * k * ((A - 1) - k * (A + 1) * c), (A + 1) - k * (A - 1) * c - s]
    return _biquad(x, b, a)


def sweep(x, freqs, kind='lowpass', q=.8):
    """A filter whose frequency moves along freqs (one value per sample), in short overlapping blocks."""
    n, hop = len(x), 256
    out, win = np.zeros(n + 2 * hop), np.hanning(2 * hop + 1)[:-1]
    pad = np.concatenate([np.zeros(hop), x, np.zeros(2 * hop)])
    for i in range(0, n + hop, hop):
        f = float(np.clip(freqs[min(i, n - 1)], 30, SR * .45))
        w = 2 * np.pi * f / SR
        al, c = np.sin(w) / (2 * q), np.cos(w)
        b = {'lowpass': [(1 - c) / 2, 1 - c, (1 - c) / 2], 'highpass': [(1 + c) / 2, -1 - c, (1 + c) / 2], 'bandpass': [al, 0, -al]}[kind]
        lead = max(0, i - 2048)                         # run-in, so that each block starts settled
        y = _biquad(pad[lead:i + 2 * hop], b, [1 + al, -2 * c, 1 - al])[i - lead:]
        seg = y[:2 * hop] * win[:len(y[:2 * hop])]
        out[i:i + len(seg)] += seg[:len(out) - i]
    return out[hop:hop + n]


# --- shapes ---
def line(points, n, curve=1.0):
    """Straight pieces through (second, value) points, as n samples."""
    t, v = zip(*points)
    y = np.interp(np.arange(n) / SR, t, v)
    return y if curve == 1.0 else np.sign(y) * np.abs(y) ** curve


def shaped(x, *points, curve=1.0):
    """x under a volume line of (second, value) points."""
    return x * line(points, len(x), curve)


def fall(n, t60, attack=.0008):
    """Struck-object envelope: a short attack, then an exponential fall of 60 dB in t60 seconds."""
    t = np.arange(n) / SR
    return np.exp(-6.9078 * t / t60) * np.clip(t / max(attack, 1e-5), 0, 1)


def ends(x, fade_in=.001, fade_out=.008):
    """Short fades on both ends, so nothing clicks."""
    x = x.copy()
    a, b = min(len(x), count(fade_in)), min(len(x), count(fade_out))
    x[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    x[-b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    return x


def fit(x, n):
    return x[:n] if len(x) >= n else np.concatenate([x, np.zeros(n - len(x))])


def mix(*parts, secs=None):
    """Lay parts over each other: (sound, second, gain in dB)."""
    parts = [(p + (0, 0))[:3] if isinstance(p, tuple) else (p, 0, 0) for p in parts]
    n = max(count(at) + len(x) for x, at, _ in parts) if secs is None else count(secs)
    out = np.zeros(n)
    for x, at, gain in parts:
        i = int(round(at * SR))
        seg = x[:max(0, n - i)]
        out[i:i + len(seg)] += seg * db(gain)
    return out


def tight(x, floor=-46, pre=.0015, tail_floor=-58, tail=.03):
    """Cut the silence before and after. The first sound comes within a couple of milliseconds."""
    a = np.abs(x)
    top = a.max()
    loud = np.nonzero(a > top * db(floor))[0]
    last = np.nonzero(a > top * db(tail_floor))[0]
    return ends(x[max(0, loud[0] - count(pre)): min(len(x), last[-1] + count(tail))], .001, min(.03, len(x) / SR / 5))


# --- changing pitch and length ---
def speed(x, rate):
    """Faster and higher, like a tape. rate may be one number or a curve with one value per output sample."""
    if np.isscalar(rate):
        if rate > 1:
            x = lp(x, SR * .47 / rate, 6)
        at = np.arange(0, len(x) - 1, rate)
    else:
        at = np.cumsum(rate) - rate[0]
        at = at[at < len(x) - 1]
    up = signal.resample_poly(x, 2, 1)
    return np.interp(at * 2, np.arange(len(up)), up)


def semis(n):
    return 2 ** (n / 12)


def stretch(x, tempo=1.0, pitch=0.0, formant=True):
    """Change length and pitch apart (ffmpeg's rubberband filter)."""
    opts = 'rubberband=tempo=%f:pitch=%f:formant=%s:pitchq=quality' % (tempo, semis(pitch), 'preserved' if formant else 'shifted')
    cmd = ['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', opts, '-f', 'f32le', '-']
    out = subprocess.run(cmd, input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout
    return np.frombuffer(out, np.float32).astype(float)


# --- tone makers ---
def noise(n, tilt=0.0, endless=False):
    """tilt 0 is white, 1 is pink, 2 is brown. endless: the end meets the beginning."""
    w = rng.standard_normal(n)
    if not tilt:
        return w * .3
    m = n if endless else next_fast_len(n)
    f = np.fft.rfft(w, m)
    k = np.maximum(np.fft.rfftfreq(m, 1 / SR), 25)
    y = np.fft.irfft(f * (k / 1000) ** (-tilt / 2), m)[:n]
    return y / (np.std(y) + 1e-9) * .3


def tone(freq, n, wave='sine', phase=0.0):
    """freq is a number or a curve. Saw and square are built from sines, so they do not alias."""
    f = np.full(n, float(freq)) if np.isscalar(freq) else fit(np.asarray(freq, float), n)
    ph = 2 * np.pi * np.cumsum(f) / SR + phase
    if wave == 'sine':
        return np.sin(ph)
    out, top = np.zeros(n), max(1.0, f.max())
    for k in range(1, min(80, int(SR * .42 / top)) + 1):
        if wave == 'square' and k % 2 == 0:
            continue
        out += np.sin(k * ph) / k
    return out * (.55 if wave == 'saw' else .75)


def modes(n, table, attack=.0006):
    """A struck solid: the sum of its own tones. table holds (frequency, fall time in seconds, gain)."""
    out = np.zeros(n)
    for f, t60, g in table:
        out += tone(f, n, phase=rng.uniform(0, 6.28)) * fall(n, t60, attack) * g
    return out


def thump(secs, f0, f1, t60, bend=.03, drive=0.0):
    """A soft low hit: a sine that drops from f0 to f1. drive adds overtones, so small speakers show it."""
    n = count(secs)
    t = np.arange(n) / SR
    x = tone(f1 + (f0 - f1) * np.exp(-t / bend), n) * fall(n, t60, .002)
    return sat(x, drive) if drive else x


def crackle(n, per_sec, size=(.05, 1.0), hi=9000, lo=700):
    """Sparks: short dry ticks at random moments, a few big and many small."""
    out = np.zeros(n)
    for i in np.nonzero(rng.random(n) < np.broadcast_to(per_sec, n) / SR)[0]:
        m = int(rng.uniform(.0004, .004) * SR)
        a = size[0] + (size[1] - size[0]) * rng.random() ** 3
        seg = rng.standard_normal(m) * np.exp(-np.arange(m) / m * 5) * a
        out[i:i + m] += seg[:n - i]
    return bp(out, lo, hi, 1)


# --- colour ---
def sat(x, drive=6.0):
    """Warm clipping at four times the rate, back to the same peak."""
    top = np.max(np.abs(x)) + 1e-9
    up = signal.resample_poly(x / top, 4, 1) * db(drive)
    y = signal.resample_poly(np.tanh(up), 1, 4)
    return y / (np.max(np.abs(y)) + 1e-9) * top


def squash(x, thresh=-20.0, ratio=4.0, attack=.004, release=.09):
    """Compressor. The level it leaves is not made up."""
    a, r = np.exp(-1 / (attack * SR)), np.exp(-1 / (release * SR))
    p, env, lev = np.abs(x), np.zeros(len(x)), 0.0
    step = 8
    pk = np.maximum.reduceat(p, np.arange(0, len(p), step))
    a, r, small = a ** step, r ** step, np.zeros(len(pk))
    for i, v in enumerate(pk):
        k = a if v > lev else r
        lev = k * lev + (1 - k) * v
        small[i] = lev
    env = np.interp(np.arange(len(x)), np.arange(len(pk)) * step, small)
    over = np.maximum(0, to_db(env) - thresh)
    return x * db(-over * (1 - 1 / ratio))


def limit(x, ceiling=-1.5, ahead=.003, release=.05):
    """Keeps every peak under the ceiling without folding the wave."""
    top = db(ceiling)
    need = np.minimum(1, top / np.maximum(np.abs(x), 1e-9))
    m = count(ahead)
    low = minimum_filter1d(need, 2 * m + 1)
    rel = np.exp(-1 / (release * SR / 16))
    coarse = np.minimum.reduceat(low, np.arange(0, len(low), 16))
    g, smooth = 1.0, np.zeros(len(coarse))
    for i, v in enumerate(coarse):
        g = v if v < g else rel * g + (1 - rel) * v
        smooth[i] = g
    gain = np.minimum(np.interp(np.arange(len(x)), np.arange(len(coarse)) * 16, smooth), low)
    gain = uniform_filter1d(gain, m)
    return np.clip(x * gain, -top, top)


# --- rooms ---
_rooms = {}
ROOMS = {
    # seconds of ring at: 125, 250, 500, 1k, 2k, 4k, 8k Hz; early taps in ms; first delay; low cut
    'table': ([.30, .30, .28, .26, .22, .16, .09], [(4.1, .5), (7.3, .42), (11.7, -.35), (16.9, .3), (23.5, -.22), (31, .16)], 3, 140),
    'room': ([.62, .60, .55, .48, .40, .28, .15], [(8.7, .5), (13.9, -.42), (19.3, .36), (27.1, .3), (38.7, -.24), (52, .16)], 7, 130),
    'cellar': ([2.3, 2.1, 1.8, 1.5, 1.1, .7, .35], [(17, .4), (29, -.36), (43, .32), (61, .26), (83, -.2), (117, .14)], 14, 70),
    'far': ([1.5, 1.5, 1.3, 1.0, .7, .4, .2], [(21, .3), (37, -.3), (53, .28), (79, .22)], 18, 110),
}


def ir(kind):
    if kind not in _rooms:
        rt, taps, pre, cut = ROOMS[kind]
        gen = np.random.default_rng(sum(map(ord, kind)))
        n = count(max(rt) * 1.05)
        t, out = np.arange(n) / SR, np.zeros(n)
        for f, sec in zip((125, 250, 500, 1000, 2000, 4000, 8000), rt):
            band = signal.sosfilt(signal.butter(2, [f / 1.42, min(f * 1.42, 20000)], 'bandpass', fs=SR, output='sos'), gen.standard_normal(n))
            out += band * np.exp(-6.9078 * t / sec)
        out *= np.clip(t / .012, 0, 1) ** .7                # the tail grows out of the first echoes
        out /= np.sqrt(np.sum(out ** 2))
        for ms, g in taps:
            out[count(ms / 1000)] += g * .55
        _rooms[kind] = hp(np.concatenate([np.zeros(count(pre / 1000)), out]), cut, 1)
        _rooms[kind] /= np.sqrt(np.sum(_rooms[kind] ** 2))
    return _rooms[kind]


def room(x, kind='room', wet=-12.0, tail=None):
    """The sound in a place. wet is the level of the echo against the dry sound."""
    h = ir(kind)
    y = signal.oaconvolve(x, h)
    if tail is not None:
        y = y[:len(x) + count(tail)]
    return ends(fit(x, len(y)) + y * db(wet), 0, min(.05, len(y) / SR / 6))


# --- loudness (ITU BS.1770, one channel) ---
def _weighted(x):
    x = signal.lfilter([1.5308412300503478, -2.650979995154729, 1.1690790799215869], [1.0, -1.6636551132560204, .7125954280732254], x)
    return signal.lfilter([1.0, -2.0, 1.0], [1.0, -1.9891696736297957, .9891990357870394], x)


def loud(x, how='max'):
    """'max': the loudest 0.4 s, for hits. 'whole': the gated average, for loops and speech."""
    w = count(.4)
    y = _weighted(np.concatenate([np.zeros(w), x, np.zeros(w)])) ** 2
    c = np.concatenate([[0], np.cumsum(y)])
    hop = count(.01 if how == 'max' else .1)
    p = (c[w::hop] - c[:-w:hop][:len(c[w::hop])]) / w
    lv = -.691 + 10 * np.log10(np.maximum(p, 1e-12))
    if how == 'max':
        return float(lv.max())
    keep = p[lv > -70]
    if not len(keep):
        return -99.0
    rel = -.691 + 10 * np.log10(keep.mean()) - 10
    return float(-.691 + 10 * np.log10(p[lv > max(rel, -70)].mean()))


def at_level(x, lufs, how='max'):
    return x * db(lufs - loud(x, how))
