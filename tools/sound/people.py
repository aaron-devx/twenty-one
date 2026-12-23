"""Breath, pain, laughter, and the spoken lines. Speech comes from RHVoice and flite and is reshaped here:
WORLD splits it into pitch, throat shape and breathiness, so one engine can give several people."""
import os
import subprocess
import tempfile
import warnings
import numpy as np
import scipy.io.wavfile as wavfile
from dsp import *
warnings.filterwarnings('ignore')
import pyworld


# ---------------------------------------------------------------- speech engines

def read_aloud(engine, voice, text, rate=1.0, pitch=1.0):
    """Raw speech at the engine's own sample rate."""
    path = tempfile.mktemp('.wav')
    if engine == 'rh':
        subprocess.run(['RHVoice-test', '-p', voice, '-r', str(int(100 * rate)), '-t', str(int(100 * pitch)), '-o', path], input=text.encode(), check=True, capture_output=True)
    else:
        subprocess.run(['flite', '-voice', voice, '--setf', 'duration_stretch=%.3f' % (1 / rate), '-t', text, '-o', path], check=True, capture_output=True)
    sr, x = wavfile.read(path)
    os.remove(path)
    return x.astype(float) / 32768, sr


def reshape(x, sr, pitch=0.0, range_=1.0, throat=1.0, breath=0.0, tilt=0.0, tempo=1.0, curve=None, rough=0.0):
    """pitch in semitones; range_ scales the melody; throat below 1 is a longer throat (bigger person);
    breath 0..1 turns voice into air; tilt lifts (+) or dulls (-) the top, dB per octave above 500 Hz;
    curve bends the melody: (part of the line 0..1, semitones) points; rough shakes the pitch like a sore throat."""
    f0, t = pyworld.harvest(x, sr, f0_floor=65, f0_ceil=420, frame_period=5)
    f0 = pyworld.stonemask(x, f0, t, sr)
    sp, ap = pyworld.cheaptrick(x, f0, t, sr), pyworld.d4c(x, f0, t, sr)
    if tempo != 1.0:
        at = np.arange(0, len(f0) - 1, tempo)
        i, w = at.astype(int), (at % 1)[:, None]
        voiced = (f0[i] > 0) & (f0[i + 1] > 0)
        f0 = np.where(voiced, f0[i] * (1 - w[:, 0]) + f0[i + 1] * w[:, 0], np.where(w[:, 0] < .5, f0[i], f0[i + 1]))
        sp = np.exp(np.log(sp[i]) * (1 - w) + np.log(sp[i + 1]) * w)
        ap = ap[i] * (1 - w) + ap[i + 1] * w
    on = f0 > 0
    mid = np.exp(np.mean(np.log(f0[on]))) if on.any() else 110
    place = np.linspace(0, 1, len(f0))
    bend = np.interp(place, *zip(*curve)) if curve else 0
    shake = rough * lp(rng.standard_normal(len(f0) * 220), 200)[::220] * 6 if rough else 0
    f0 = np.where(on, mid * (np.maximum(f0, 1) / mid) ** range_ * semis(pitch + bend + shake), 0)
    bins = np.arange(sp.shape[1])
    f = bins * sr / 2 / (sp.shape[1] - 1)
    if throat != 1.0:
        src = np.clip(bins / throat, 0, sp.shape[1] - 1)
        sp = np.exp(np.array([np.interp(src, bins, np.log(row)) for row in sp]))
    if tilt:
        sp = sp * 10 ** (tilt * np.maximum(0, np.log2(np.maximum(f, 1) / 500)) / 10)[None, :]
    if breath:
        amount = breath * np.clip(.35 + f / 3500, 0, 1)
        ap = np.clip(1 - (1 - ap) * (1 - amount[None, :]), .001, .999)
    y = pyworld.synthesize(f0.astype(float), np.ascontiguousarray(sp), np.ascontiguousarray(ap), sr, 5)
    return signal.resample_poly(y, SR, sr) if sr != SR else y


def air(x, gain=-20, lo=6500):
    """The engines stop at 8 to 11 kHz. A little hiss that follows the consonants closes the gap."""
    env = lp(np.abs(hp(x, 2500)), 40)
    return x + hp(noise(len(x)), lo) * np.maximum(env, 0) * db(gain + 26)


def speak(engine, voice, text, rate=1.0, **shape):
    x, sr = read_aloud(engine, voice, text, rate)
    y = air(reshape(x, sr, **shape))
    return tight(hp(y, 70), floor=-38, tail_floor=-46, tail=.04)


_vowels = {}


def vowel(engine, voice, word, part=(.35, .65)):
    """The steady middle of a spoken vowel: throat shape and breathiness, free of any melody."""
    key = (engine, voice, word)
    if key not in _vowels:
        x, sr = read_aloud(engine, voice, word)
        f0, t = pyworld.harvest(x, sr, f0_floor=65, f0_ceil=420)
        sp, ap = pyworld.cheaptrick(x, f0, t, sr), pyworld.d4c(x, f0, t, sr)
        on = np.nonzero(f0 > 0)[0]
        a, b = on[int(len(on) * part[0])], on[int(len(on) * part[1])]
        _vowels[key] = np.exp(np.log(sp[a:b]).mean(0)), ap[a:b].mean(0), sr
    return _vowels[key]


def cry(secs, melody, shape, sounds, tilt=2.0, breath=.25, rough=.5, throat=1.0):
    """A shout made from scratch. melody: (second, Hz) points; shape: (second, volume) points;
    sounds: [(second, (engine, voice, word)), ...], the mouth moves from one to the next."""
    n = int(secs * 200)
    t = np.arange(n) / 200
    sr = vowel(*sounds[0][1])[2]
    marks = [m for m, _ in sounds]
    sps, aps = [np.log(vowel(*s)[0]) for _, s in sounds], [vowel(*s)[1] for _, s in sounds]
    sp = np.array([[np.interp(x, marks, [s[b] for s in sps]) for b in range(len(sps[0]))] for x in t]) if len(sounds) > 1 else np.repeat(sps[0][None], n, 0)
    ap = np.repeat(aps[0][None], n, 0)
    bins = np.arange(sp.shape[1])
    f = bins * sr / 2 / (len(bins) - 1)
    if throat != 1.0:
        sp = np.array([np.interp(np.clip(bins / throat, 0, len(bins) - 1), bins, row) for row in sp])
    sp = np.exp(sp) * 10 ** (tilt * np.clip(np.log2(np.maximum(f, 1) / 500), 0, 3) / 10)[None]
    sp *= (np.interp(t, *zip(*shape)) ** 2)[:, None] + 1e-12
    ap = np.clip(1 - (1 - ap) * (1 - breath * np.clip(.3 + f / 3000, 0, 1))[None], .001, .999)
    wander = lp(rng.standard_normal(n * 220), 9)[::220] * 9 + lp(rng.standard_normal(n * 220), 60)[::220] * 5 * rough
    f0 = np.interp(t, *zip(*melody)) * semis(wander * .5)
    y = pyworld.synthesize(f0.astype(float), np.ascontiguousarray(sp), np.ascontiguousarray(ap), sr, 5)
    y = signal.resample_poly(y, SR, sr)
    m = len(y)
    f_long = np.interp(np.arange(m) / SR, t, f0)
    growl = 1 - rough * .55 * (.5 + .5 * np.sign(tone(f_long / 2, m))) * (.6 + .4 * np.clip(lp(rng.standard_normal(m), 14) * 14, -1, 1))
    y = sat(y * lp(growl, 900, 1), 7 + 6 * rough)
    return y * np.interp(np.arange(m) / SR, *zip(*shape)) ** .5


# ---------------------------------------------------------------- breath and pain
# Takes: 0 and 1 are a man, 2 is a woman; the engine picks by who is meant.

OUT = [(.04, .72), (1.41, 2.05), (2.78, 3.48), (4.2, 4.92)]
IN = [(.76, 1.38), (2.1, 2.72), (3.5, 4.12), (4.93, 5.5)]
MAN, DEEP, WOMAN = ('rh', 'bdl'), ('rh', 'alan'), ('rh', 'slt')


def hurry(x, secs, grain=.04):
    """Shorter without a smaller throat: overlapping grains, laid closer together. Good for noise only, so for breath."""
    n, m = count(secs), count(grain)
    hop, win = m // 2, np.sqrt(np.hanning(m + 1)[:-1])
    out = np.zeros(n + 2 * m)
    for at in range(0, n, hop):
        src = int(at * (len(x) - m) / n) + int(rng.integers(-90, 90))
        src = min(max(0, src), len(x) - m)
        out[at:at + m] += x[src:src + m] * win
    out[:hop] += x[:hop] * (1 - win[:hop])                  # the first half grain has no neighbour before it
    return out[:n]


THROAT = .95                    # a little longer than that of the person recorded: these are my own breaths


def breath_in(i, rate=1.0):
    a, b = IN[i % 4]
    secs = (b - a) / rate
    x = rec('es:breath-pant', a, b)
    x = hurry(speed(x, THROAT), secs) if rate > 1 else speed(x, rate)
    return shaped(x, (0, 0), (.03, 1), (secs - .06, 1), (secs, 0))


def breath_out(i, rate=1.0):
    a, b = OUT[i % 4]
    secs = (b - a) / rate
    x = rec('es:breath-pant', a, b)
    x = hurry(speed(x, THROAT), secs) if rate > 1 else speed(x, rate)
    return shaped(x, (0, .4), (.015, 1), (secs - .1, .8), (secs, 0))


CUES = {}


def cue(file, lufs, takes=1, how='max'):
    def keep(make):
        CUES[make.__name__] = {'file': file, 'make': make, 'takes': takes, 'lufs': lufs, 'how': how}
        return make
    return keep


@cue('people', -23, 3)
def gasp(k):
    """Air snatched in, with a little voice caught in it."""
    a, b = IN[(0, 2, 1)[k]]
    pull = hurry(speed(rec('es:breath-pant', a + .06, b), (THROAT, .9, 1.15)[k]), .34)          # past its soft beginning
    pull = shaped(pull, (0, .45), (.04, .85), (.2, 1), (.32, 0))
    voice = speed(rec('es:gasp-breath', .17, .45), (.6, .54, .92)[k])
    return tight(room(mix((hp(pull, 350), 0, 0), (lp(voice, 2600), .02, (-13, -14, -9)[k])), 'table', -20, .1), tail_floor=-44)


@cue('people', -24)
def pant(k):
    """Getting my breath back: four quick ones, each a little slower."""
    parts, t = [(gasp(0), 0, 2)], .34
    for i, (rate, gain) in enumerate(((1.5, 0), (1.35, -2), (1.22, -4), (1.08, -7))):
        out, pull = breath_out(i, rate), breath_in(i + 1, rate * 1.05)
        parts += [(out, t, gain), (pull, t + len(out) / SR * .9, gain - 5)]
        t += len(out) / SR * .9 + len(pull) / SR * .88
    return room(ends(lp(mix(*parts), 7500, 1), .001, .15), 'table', -24, .05)


@cue('people', -19, 4)
def hurt(k):
    """Two grunts and a cry from a man, one cry from a woman."""
    a, b, c = ('rh', 'bdl', 'Ugh.'), ('rh', 'bdl', 'Ah.'), ('rh', 'slt', 'Ah.')
    if k == 0:
        x = cry(.36, [(0, 170), (.05, 215), (.36, 105)], [(0, 0), (.012, 1), (.12, .8), (.36, 0)], [(0, a)], 1.5, .3, .7, .96)
    elif k == 1:
        x = cry(.5, [(0, 190), (.08, 270), (.22, 245), (.5, 130)], [(0, 0), (.015, 1), (.2, .85), (.5, 0)], [(0, b), (.5, a)], 2, .25, .8, .97)
    elif k == 2:
        x = cry(.3, [(0, 135), (.04, 165), (.3, 90)], [(0, 0), (.01, 1), (.1, .7), (.3, 0)], [(0, a)], 1, .4, .6, .9)
    else:
        x = cry(.46, [(0, 330), (.07, 470), (.2, 430), (.46, 260)], [(0, 0), (.015, 1), (.2, .85), (.46, 0)], [(0, c)], 1.5, .25, .4, 1.0)
    out = shaped(breath_out(k, 1.5), (0, 0), (.1, 1), (.4, 0))
    return tight(room(mix((hp(x, 120), 0, 0), (out, len(x) / SR * .55, -13)), 'room', -17, .2), tail_floor=-44)


@cue('people', -16, 3)
def scream(k):
    """0 and 1: a man. 2: a woman (from the recording)."""
    if k == 2:
        return room(shaped(rec('es:scream-person', .13, 1.68), (0, .3), (.06, 1), (1.4, .9), (1.55, 0)), 'cellar', -16, .4)
    who, ah = (MAN, DEEP)[k], 'Ah.'
    top = (415, 350)[k]
    x = cry(1.7, [(0, top * .6), (.09, top * .95), (.5, top * 1.06), (1.0, top), (1.45, top * .86), (1.7, top * .55)],
            [(0, 0), (.02, .8), (.3, 1), (1.3, .9), (1.7, 0)], [(0, who + (ah,))], 2.6, .22, 1.0, (.98, .93)[k])
    ghost = shaped(speed(rec('es:scream-person', .13, 1.68), .62), (0, 0), (.1, 1), (1.4, .8), (1.7, 0))[:len(x)]     # a real throat under the made one
    return room(mix((hp(x, 200), 0, 0), (hp(ghost, 350), 0, -9)), 'cellar', -16, .4)


@cue('people', -25)
def sigh(k):
    """Still here."""
    return room(ends(lp(speed(rec('es:sigh-person', .1, 2.1), .93), 6500, 1), .012, .3), 'table', -24, .05)


@cue('people', -21, 3)
def laugh(k):
    """Dry and short, not a cartoon. Takes 0 and 1 are a man, 2 a woman."""
    x = lp(rec('es:laugh-person', .01, 1.05), 6500)
    x = shaped(x, (0, 1), (.8, .9), (1.02, 0))
    return tight(room(speed(x, (.74, .66, .92)[k]), 'room', -15, .25), tail_floor=-42)


# ---------------------------------------------------------------- my own body, played by LL.Sound.fear

@cue('people', -26, 6)
def _breathe(k):
    """0 1 2 air in, 3 4 5 air out: through the mouth, after running."""
    x = breath_in((0, 1, 3)[k], 1.4) if k < 3 else breath_out((0, 2, 3)[k - 3], 1.4)
    return ends(peak(lp(hp(x, 260), 7000, 1), 1300, 1, 2), .012, .09)


@cue('people', -30, 4)
def _breathe_calm(k):
    """0 1 air in, 2 3 air out: slow, through the nose."""
    x = breath_in((0, 1)[k], .74) if k < 2 else breath_out((0, 2)[k - 2], .66)
    n = len(x)
    bell = np.sin(np.linspace(0, np.pi, n)) ** (.8 if k < 2 else .6)
    return ends(peak(bp(x, 420, 2600, 1), 1000, 1.4, 5) * bell, .05, .15)


@cue('people', -24, 2)
def _heart(k):
    """0 the first knock, 1 the second. Heard through the bones, so there is no top; the drive makes small speakers show it."""
    x = thump(*((.2, 98, 54, .16, .02, 13), (.15, 122, 66, .12, .016, 13))[k])
    valve = lp(speed(rec('es:heart-beat', *((.0, .18), (.26, .42))[k]), .9), 420)
    return ends(lp(mix((x, 0, 0), (valve, 0, -8)), 620), .002, .03)
