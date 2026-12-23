"""The instruments of the music. The notes themselves are written in js/sound.js, which plays these samples.
Only the versus piece is made here from beginning to end, because its drums must land to the millisecond."""
import numpy as np
from dsp import *
from machines import around, round_trip
from effects import whoosh, felt

D2, A2, D3, A3, D4, A4 = 73.416, 110.0, 146.832, 220.0, 293.665, 440.0
CUES, LOOPS = {}, {}


def note(lufs):
    def keep(make):
        CUES['_' + make.__name__] = {'file': 'notes', 'make': lambda k: make(), 'takes': 1, 'lufs': lufs, 'how': 'max'}
        return make
    return keep


def loop(lufs):
    def keep(make):
        LOOPS[make.__name__] = {'make': make, 'lufs': lufs}
        return make
    return keep


@note(-20)
def piano_lo():
    """D3 on a piano in the next room."""
    x = speed(rec('es:note-grand_piano', 0, 3.2), D3 / 261.63)
    x = shaped(peak(lp(x, 3400, 1), 850, .7, 4), (0, 1), (2.5, .7), (4.4, 0))
    return room(mix((x, 0, 0), (felt(2), 0, -22)), 'cellar', -9, .6)


@note(-22)
def piano_hi():
    """A4, soft hammers."""
    x = speed(rec('es:note-felt_piano', 0, 3.4), A4 / 523.4)
    x = shaped(lp(hp(x, 260), 3600, 1), (0, 1), (2.2, .7), (3.4, 0))
    return room(x, 'cellar', -8, .6)


@note(-20)
def bass():
    """D2, plucked and stopped at once."""
    x = shaped(rec('es:note-upright_bass', 0, .9), (0, 1), (.16, .8), (.42, .12), (.62, 0))[:count(.62)]
    growl = bp(sat(hp(x, 90), 20), 260, 1900, 1)                             # what a small speaker can still play of it
    return room(mix((sat(lp(x, 1500, 1), 7), 0, 0), (growl / np.abs(growl).max() * np.abs(x).max(), 0, -3)), 'table', -18, .08)


@note(-22)
def pluck():
    """D3 on muted strings."""
    x = shaped(speed(rec('es:note-muted_guitar'), D3 / 164.9), (0, 1), (.2, .7), (.34, 0))[:count(.34)]
    return room(lp(x, 2300, 1), 'room', -15, .15)


@note(-24)
def tock_a():
    return tight(room(lp(mix((rec('es:clock-tick'), 0, 0), (rec('es:note-wood_block', 0, .12), 0, -9)), 3200, 1), 'room', -14, .12), tail_floor=-44)


@note(-24)
def tock_b():
    return tight(room(lp(mix((speed(rec('es:clock-tick'), .8), 0, 0), (speed(rec('es:rim-click', 0, .2), .8), 0, -9)), 2600, 1), 'room', -14, .12), tail_floor=-44)


@note(-26)
def shake():
    """A pinch of sand, for the off-beats."""
    return tight(room(bp(speed(rec('es:shaker-tick', 0, .3), 1.3), 1800, 7500), 'room', -16, .1), tail_floor=-42)


@note(-18)
def drum():
    skin = bp(speed(rec('es:tom-mid', 0, .7), .9), 320, 2400, 1)
    x = mix((hp(speed(rec('es:frame_drum-deep', 0, 1.1), .8), 50), 0, 0), (thump(.4, 130, 62, .34, .025, 14), 0, -7), (skin / np.abs(skin).max(), 0, -2))
    return room(shaped(x, (0, 1), (.5, .5), (1.2, 0)), 'cellar', -16, .4)


@note(-24)
def scrape():
    """A bow drawn over the edge of a gong, far away."""
    x = shaped(lp(hp(rec('es:swell-gong', .3, 5.7), 180), 2600), (0, 0), (1.6, 1), (3.4, .7), (5.4, 0))
    return room(speed(x, 1.12), 'cellar', -8, .8)


def rich(n, f, tops, cut, weight=1.0):
    """A bowed tone whose every part fits the period n a whole number of times."""
    secs = n / SR
    f = round(f * secs) / secs
    t = np.arange(n) / SR
    sway = .012 * np.sin(2 * np.pi * round(4.9 * secs) / secs * t + rng.uniform(0, 6))
    ph = 2 * np.pi * f * t + sway * f / 60
    out = np.zeros(n)
    for k in range(1, tops + 1):
        if k * f > cut * 3:
            break
        out += np.sin(k * ph + rng.uniform(0, 6)) / k ** weight / (1 + (k * f / cut) ** 2.4)
    return out


@loop(-22)
def drone():
    """Low D and A, slightly out of tune with themselves, so that they beat slowly. 12 seconds."""
    n = count(12)
    t = np.arange(n) / n * 2 * np.pi
    x = np.zeros(n)
    for f, g, turn in ((D2, 1, 1), (D2 + .17, .8, 2), (A2, .5, 3), (A2 + .25, .42, 1), (D3 - .17, .34, 2), (D3 + .25, .3, 5), (D2 * 3.0 + .4, .16, 4)):
        x += rich(n, f, 24, 760, .92) * g * (1 + .3 * np.sin(t * turn + f))
    breath = around(noise(n, 1.3), lambda y: bp(y, 120, 900, 1)) * (.7 + .5 * np.sin(t * 2 + 1)) * .5
    return around(x + breath, lambda y: room(sat(peak(hp(y, 55, 1), 420, .8, 3), 4), 'cellar', -10, 0)[:len(y)])


@loop(-22)
def string():
    """A3 on a small group of low strings. 5 seconds; js plays it higher or lower for every chord."""
    n = count(5)
    t = np.arange(n) / n * 2 * np.pi
    x = sum(rich(n, A3 + d, 30, 1250, .95) * (1 + .15 * np.sin(t * (i + 1) + i)) for i, d in enumerate((-.8, -.3, 0, .4, .9)))
    hair = around(noise(n, .6), lambda y: bp(y, 900, 4200, 1)) * .5
    return around(x + hair, lambda y: room(peak(peak(lp(y, 2600, 1), 480, 1.6, 4), 1250, 2, 3), 'cellar', -9, 0)[:len(y)])


# ---------------------------------------------------------------- versus: four seconds of rising drums, then a held roll

VERSUS_RISE, VERSUS_HOLD = 4.0, 2.0


def beat(kind, gain):
    skins = [('es:tom-floor', .92), ('es:tom-floor', 1.1), ('es:tom-mid', .82), ('es:frame_drum-deep', .9), ('es:tom-mid', .95)]
    ref, rate = skins[kind]
    x = speed(rec(ref, 0, .9), rate * rng.uniform(.985, 1.015))
    x = mix((hp(shaped(x, (0, 1), (.25, .4), (.7, 0)), 55), 0, 0), (bp(rec('es:door-slam', .055, .3), 300, 3000, 1), 0, -9))
    return x * db(gain)


def versus_parts():
    """The rise, and the roll that waits for the flash (an exact loop)."""
    hits, t = [], 0.0
    plan = [(0, 0), (.5, 0), (.75, 1), (1.0, 0), (1.25, 1), (1.5, 0), (1.625, 2), (1.75, 1), (2.0, 0), (2.125, 2), (2.25, 1), (2.375, 2), (2.5, 0), (2.625, 2), (2.75, 1), (2.875, 4)]
    hits += [(at, kind, -13 + 3.1 * at) for at, kind in plan]
    hits += [(3 + i * .0625, (0, 4, 2, 4)[i % 4], -5 + .22 * i) for i in range(16)]
    n = count(VERSUS_RISE)
    drums = mix(*[(beat(k, 0), at, g) for at, k, g in hits], secs=VERSUS_RISE + 1)
    f = D3 * semis(line([(0, 0), (4, 12)], n, 1.0))
    climb = sum(tone(f * d, n, 'saw', phase=i) for i, d in enumerate((1, 1.006, 1.059, 1.5))) / 4
    climb = sweep(climb, line([(0, 300), (4, 3400)], n), 'lowpass', .9) * line([(0, 0), (.3, .12), (4, 1)], n, 1.3)
    wind = whoosh(4.2, 4.15, 200, 3200)[:n]
    rise = mix((drums, 0, 0), (climb, 0, -12), (wind, 0, -5))
    m = count(VERSUS_HOLD)
    roll = [(i * .0625, (0, 4, 2, 4)[i % 4], -1.7 + rng.uniform(-1.5, 0)) for i in range(int(VERSUS_HOLD / .0625))]
    held = np.zeros(2 * m)
    held[:] = mix(*[(beat(k, 0), at, g) for at, k, g in roll], secs=2 * VERSUS_HOLD)
    held = held[:m] + held[m:]
    tone_ = sum(rich(m, f_, 24, 2600, 1) for f_ in (D4, D4 * 1.006, D4 * 1.059, D4 * 1.5)) / 4
    gust = around(noise(m, .8), lambda y: bp(y, 700, 3600, 1))
    hold = held + tone_ * db(-12) * .55 + gust * db(-5) * .8
    both = np.concatenate([rise[:n], np.tile(hold, 2)[:m + count(.5)]])
    seam = count(.05)                                                        # the drums of the rise ring over into the hold
    both[n:n + seam] = both[n:n + seam] * np.linspace(0, 1, seam) + rise[n:n + seam] * np.linspace(1, 0, seam)
    wet = around(hold, lambda y: room(sat(y, 5), 'cellar', -14, 0)[:len(y)])
    rise_wet = room(sat(both, 5), 'cellar', -14, 0)[:len(both)]
    a = n + count(.3)                                                        # by now both rooms sound the same
    k = np.clip((np.arange(len(both)) - a) / count(.1), 0, 1)
    out = rise_wet * (1 - k) + np.concatenate([np.zeros(n), np.tile(wet, 2)])[:len(both)] * k
    return ends(limit(out, -2), .001, .004)
