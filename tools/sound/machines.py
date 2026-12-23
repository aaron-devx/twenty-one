"""The three machines, the room they stand in, and every loop."""
import numpy as np
from dsp import *
from people import cry, breath_out

CUES = {}
LOOPS = {}      # name: {'make', 'lufs'}; each make returns one exact period


def cue(file, lufs, takes=1, how='max', hold=None):
    """hold = (from, to, done): the steady part, in seconds, that js may repeat or cut when a cue must last longer or
    shorter, and the moment its action is over (the box lands, the current stops). from = to: change the speed instead."""
    def keep(make):
        CUES[make.__name__] = {'file': file, 'make': make, 'takes': takes, 'lufs': lufs, 'how': how, 'hold': hold}
        return make
    return keep


def loop(lufs):
    def keep(make):
        LOOPS[make.__name__] = {'make': make, 'lufs': lufs}
        return make
    return keep


def around(x, work):
    """Run a process over an exact period so that its end meets its beginning."""
    n = len(x)
    return work(np.tile(x, 3))[n:2 * n]


def round_trip(x, secs, seam=.5):
    """A recording made endless: its last seam seconds melt into its beginning (equal power)."""
    n, m = count(secs), count(seam)
    x = fit(x, n + m).copy()
    w = np.linspace(0, np.pi / 2, m)
    x[:m] = x[:m] * np.sin(w) + x[n:n + m] * np.cos(w)
    return x[:n]


# ---------------------------------------------------------------- the chainsaw
# One cylinder, one bang per turn. Each bang is a pressure pulse plus torn air, sent through the
# resonances of a small silencer, then given the colour of the recorded saw.

def bangs(speed_curve, n, uneven, weak, wrap=False):
    """Moments and strengths of the bangs for a curve of turns per second."""
    at, out, strong = 0.0, [], True
    while at < n:
        f = speed_curve[int(at)]
        strong = rng.random() > weak
        out.append((at, (1.0 if strong else rng.uniform(.18, .45)) * rng.uniform(.86, 1.08)))
        at += SR / f * (1 + rng.normal(0, uneven) + (0 if strong else uneven))
    if wrap:                                                    # stretch the last turns so that the loop closes on a bang
        k = n / at
        out = [(a * k, s) for a, s in out]
    return out


def exhaust(n, hits, sharp=1.0, dirt=.5, wrap=False):
    m = count(.03)
    t = np.arange(m) / SR
    push = (t / .0009) * np.exp(1 - t / .0009) - .55 * (t / .0034) * np.exp(1 - t / .0034)
    out = np.zeros(n + m)
    for at, s in hits:
        i = int(at)
        torn = rng.standard_normal(m) * np.exp(-t / (.0032 / sharp)) * dirt
        late = rng.standard_normal(m) * np.exp(-((t - .011) / .004) ** 2) * dirt * .22      # the intake breathes half a turn later
        out[i:i + m] += (push + torn + late) * s
    if wrap:
        out[:m] += out[n:]
    return out[:n]


def silencer(x, open_=1.0):
    y = hp(x, 60)
    for f, q, g in ((118, 1.6, 6), (245, 2.2, 5), (430, 3, 7), (770, 3.5, 6), (1280, 4, 6), (2350, 5, 5), (3600, 5, 4)):
        y = peak(y, f, q, g)
    return lp(y, 1300 + 5200 * open_, 1)


def coloured(x, ref, amount=.7):
    """Pull the long-term colour of x towards that of ref, in third-octave steps."""
    f = np.geomspace(60, 14000, 26)

    def bands(s):
        p = np.abs(np.fft.rfft(s * np.hanning(len(s)))) ** 2
        k = np.fft.rfftfreq(len(s), 1 / SR)
        return np.array([10 * np.log10(p[(k > a / 1.12) & (k <= a * 1.12)].mean() + 1e-12) for a in f])
    d = bands(ref) - bands(x)
    d = np.clip((d - d.mean()) * amount, -14, 14)
    h = signal.firwin2(2047, np.concatenate([[0], f, [SR / 2]]), db(np.concatenate([[d[0]], d, [d[-1] - 6]])), fs=SR)
    return signal.oaconvolve(x, h, 'same')


def chain(n, speed_curve, load=0.0):
    """Steel teeth running round the bar."""
    teeth = .5 + .5 * np.sin(2 * np.pi * np.cumsum(speed_curve * 7) / SR)
    return bp(noise(n), 2600, 9000) * (.4 + .6 * teeth) * np.clip((speed_curve - 60) / 70, 0, 1) * (1 + load)


SAW = lambda: rec('es:chainsaw-cut', 2.4, 5.0)


def running(speed_curve, uneven, weak, open_=1.0, dirt=.5, wrap=False):
    n = len(speed_curve)
    x = exhaust(n, bangs(speed_curve, n, uneven, weak, wrap), .7 + open_ * .6, dirt, wrap)

    def pipe(y):
        return silencer(y, open_)
    return around(x, pipe) if wrap else pipe(x)


@loop(-20)
def saw_idle():
    """Slow and uneven, with weak bangs in between: a cold engine that would like to stop."""
    n = count(8)
    t = np.arange(n) / n * 2 * np.pi
    turns = 31 + 1.6 * np.sin(t * 2 + 1) + 1.1 * np.sin(t * 5) + .7 * np.sin(t * 11 + 2)
    x = running(turns, .05, .42, .12, .32, wrap=True)
    x = around(x, lambda y: room(coloured(lp(y, 1500, 1), lp(SAW(), 1500), .35), 'room', -12, 0)[:len(y)])
    return around(x, lambda y: lp(sat(y, 5), 3000, 1))


@loop(-16)
def saw_rev():
    """Full throttle, nothing in the teeth."""
    n = count(3)
    t = np.arange(n) / n * 2 * np.pi
    turns = 132 + 1.8 * np.sin(t * 3) + 1.2 * np.sin(t * 7 + 1) + .8 * np.sin(t * 19)
    x = running(turns, .012, .10, 1, .55, wrap=True)
    x = around(x, lambda y: sat(coloured(y, SAW(), .75), 7))
    x = x / np.abs(x).max() + around(chain(n, turns), lambda y: y) * .5
    return around(x, lambda y: room(y, 'room', -13, 0)[:len(y)])


def revs(points, secs, uneven=.015, weak=.08, load=0.0, dirt=.55):
    """The engine along a curve of (second, turns per second)."""
    n = count(secs)
    turns = line(points, n) * (1 + .012 * lp(noise(n), 6) * 30)
    x = running(np.maximum(turns, 7), uneven, weak, 1, dirt)
    x = sat(coloured(x, SAW(), .7), 8)
    return x / np.abs(x).max() + chain(n, turns, load) * .5


@cue('saw', -14)
def saw_start(k):
    """Two pulls on the rope, a cough, and it catches."""
    pull = rec('es:chainsaw-cut', .215, .58)
    pull2 = rec('es:chainsaw-cut', .585, 1.0)
    cough = revs([(0, 14), (.4, 22)], .42, .12, .3) * .5
    caught = shaped(revs([(0, 26), (.2, 60), (.42, 150), (.62, 142), (.95, 62), (1.25, 38), (1.75, 32)], 1.75, .03, .16), (0, .5), (.35, 1), (.7, .9), (1.2, .42), (1.75, 0))
    return room(mix((hp(pull, 200), 0, 9), (hp(pull2, 200), .42, 13), (cough, .5, -10), (caught, .84, -2), (rec('es:lock-latch', .04, .15), 0, -20)), 'room', -13, .3)


@cue('saw', -20, hold=(.3, 1.05, 1.4))
def saw_move(k):
    """The trolley on its rail: motor, wheels over a joint, and the chain it hangs on."""
    n = count(1.5)
    motor = lp(sat(tone(line([(0, 52), (.15, 96), (1.3, 98), (1.5, 60)], n), n, 'saw'), 10), 1100) * line([(0, 0), (.04, 1), (1.3, .9), (1.5, 0)], n)
    wheels = shaped(bp(rec('es:garage_door-open', 1.0, 2.5), 180, 4200), (0, 0), (.08, 1), (1.3, 1), (1.5, 0))
    joints = [(lp(speed(rec('es:brake_drum-hit', 0, .5), .62), 2600), at, -13) for at in (.02, .62, 1.36)]
    return room(mix((motor, 0, -9), (wheels, 0, 0), *joints, (rec('es:chain-rattle', .46, .8), .1, 2), (rec('es:chain-rattle', .9, 1.4), .9, 2)), 'cellar', -17, .35)


def blocks(times, gain=0):
    """Pieces of a person made of blocks, landing on wood."""
    kinds = [('es:hit-wood', 0, .25), ('es:dice-throw', .1, .4), ('es:knock-hollow', .005, .25), ('es:drop-sack', .02, .2), ('es:land-wood', .1, .4)]
    out = []
    for i, at in enumerate(times):
        ref, a, b = kinds[i % 5]
        out.append((speed(rec(ref, a, b), rng.uniform(.62, .95)), at, gain - rng.uniform(0, 6)))
    return out


@cue('saw', -12, hold=(.55, 1.6, 1.95))
def saw_cut(k):
    """The bar goes in: the engine drops under the load and fights, chips fly, pieces fall."""
    e = revs([(0, 120), (.12, 158), (.3, 104), (.55, 98), (.9, 112), (1.2, 96), (1.6, 104), (1.9, 150), (2.2, 120), (2.8, 48)], 2.8, .02, .04, 1.2, .8)
    n = len(e)
    bite = np.clip(lp(noise(n), 9) * 14 + .9, .15, 1.6) * line([(0, 0), (.2, .1), (.32, 1), (1.7, 1), (1.95, 0), (2.8, 0)], n)
    chips = hp(crackle(n, 260 * bite + 1, (.1, 1), 7000, 500), 400) * bite
    grind = sweep(noise(n, .4), 900 + 700 * bite, 'bandpass', 1.1) * bite
    x = mix((shaped(e, (0, .3), (.1, .9), (.3, 1), (1.8, 1), (2.2, .7), (2.8, 0)), 0, -3), (chips, 0, 2), (grind, 0, 1), (rec('es:break-crate', 0, .5), .28, -3),
            *blocks((.62, .95, 1.3, 1.74, 1.93, 2.16, 2.4), 2), (thump(.4, 160, 60, .3, .03, 12), .28, -2))
    return limit(room(sat(x, 4), 'room', -13, .35), -1)


@cue('saw', -18)
def saw_stop(k):
    """Switched off: it runs down, two last bangs, and the bar swings on its chain."""
    down = revs([(0, 70), (.35, 40), (.7, 20), (.95, 9), (1.1, 7)], 1.02, .06, .25)
    down = shaped(down, (0, .9), (.4, .8), (.9, .5), (1.0, .4), (1.02, 0))
    return room(mix((down, 0, 0), (rec('es:switch-panel', .02, .2), 0, -3), (rec('es:chain-rattle', .46, .82), .95, -4), (lp(speed(rec('es:brake_drum-hit', 0, .6), .55), 1800), 1.0, -12)), 'room', -13, .35)


# ---------------------------------------------------------------- the electric chair

def mains(n, dirt=14, base=50.0):
    """Mains hum: the coil at twice the line, with its overtones."""
    x = .5 * tone(base, n) + tone(base * 2, n) + .55 * tone(base * 4, n, phase=1) + .4 * tone(base * 6, n, phase=2) + .22 * tone(base * 12, n)
    return sat(x, dirt)


def steady_mains(n, dirt, base):
    """One exact period of the hum, taken from the middle of a longer one: the ends of a treated sound are not steady."""
    return mains(3 * n, dirt, base)[n:2 * n]


@loop(-20)
def chair_hum():
    n = count(4)
    t = np.arange(n) / n * 2 * np.pi
    x = steady_mains(n, 11, 50.0) * (1 + .1 * np.sin(t * 3) + .06 * np.sin(t * 13))
    buzz = around(tone(100, n, 'saw'), lambda y: bp(y, 900, 4200)) * (.5 + .5 * np.sin(t * 2 + 1) * np.sin(t * 7)) * .35
    return around(x + buzz, lambda y: lp(peak(hp(y, 45), 300, 1.2, 4), 5000, 1))


def arcing(n, on, base=100.0):
    """A naked arc: noise torn at twice the mains, with a sour buzz under it. on: how much, 0 to 1."""
    gate = np.clip(np.abs(np.sin(np.pi * base * np.arange(n) / SR)) ** 3 * 1.6 * (.55 + 1.2 * np.abs(lp(noise(n), 45) * 9)), 0, 1.4)
    torn = bp(noise(n), 700, 9500, 1) * gate
    growl = sat(tone(base * (1 + .01 * lp(noise(n), 20) * 20), n, 'square') + .5 * noise(n), 16)
    return (torn * 1.7 + bp(growl, 120, 3200, 1) * .45 + crackle(n, 420 * on + .1, (.2, 1), 10000, 900) * 1.1) * on


@cue('chair', -19, hold=(0, 0, 2.09))
def chair_charge(k):
    """Current is let into the coils: the pitch climbs and climbs, then a contactor drops."""
    n = count(2.2)
    up = line([(0, 0), (2.1, 1), (2.2, 1)], n)
    whine = tone(320 * semis(34 * up ** 1.3), n) * .5 + tone(323 * semis(34 * up ** 1.3), n) * .4
    hum = lp(sat(tone(50 * semis(5 * up), n, 'saw') + tone(100 * semis(5 * up), n, 'saw'), 12), 2400)
    x = (whine * .16 * (1 - .4 * up) + hum * .55) * line([(0, 0), (.03, .25), (1.6, .85), (2.08, 1), (2.13, 0), (2.2, 0)], n)
    spits = crackle(n, 4 + 70 * up ** 3, (.1, .8)) * line([(0, 0), (2.08, 1), (2.13, 0)], n)
    end = mix((rec('es:switch-industrial', .0, .8), 0, 1), (thump(.3, 170, 66, .25, .02, 12), 0, -6))
    return room(mix((rec('es:switch-heater', .015, .3), 0, -4), (x, 0, 0), (spits, 0, -6), (end, 2.09, 3)), 'room', -14, .35)


@cue('chair', -19, 3)
def chair_arc(k):
    """One spark jumping from the strap to the arm of the chair."""
    secs = (.24, .16, .34)[k]
    n = count(secs)
    on = line([(0, 1), (secs * .3, .55), (secs * .5, .9 if k == 2 else .3), (secs, 0)], n)
    return tight(limit(room(mix((arcing(n, on), 0, 0), (hp(rec('es:bulb-burst', .018, .12), 400), 0, -4), (thump(.12, 240, 90, .1, .012, 12), 0, -10)), 'room', -14, .25), -5), tail_floor=-46)


@cue('chair', -13, hold=(.6, 1.7, 2.42))
def chair_zap(k):
    """The full current: a crack, then a roar in bursts that lets go twice before it is cut off."""
    n = count(2.6)
    on = line([(0, 1), (.1, .85), (.62, .95), (.7, .8), (1.0, 1), (1.42, .8), (1.7, 1), (2.0, .95), (2.06, .25), (2.14, .9), (2.35, .7), (2.42, 0), (2.6, 0)], n)
    x = arcing(n, on) + bp(mains(n, 20), 80, 1800) * on * .55
    crack = mix((rec('es:thunder-crack', .02, .7), 0, 2), (rec('es:bulb-burst', .018, .3), 0, 2), (thump(.6, 210, 55, .45, .03, 14), 0, -1))
    roar = sat(x, 5) * (.12 + .88 * on ** 1.5)
    return limit(room(mix((roar, 0, 0), (crack, 0, 1), (rec('es:switch-industrial', 0, .5), 2.4, -8)), 'cellar', -17, .4), -1)


@cue('chair', -18)
def chair_die(k):
    """The current goes away: the coil sinks, something still sizzles, two late sparks."""
    n = count(1.8)
    sink = lp(sat(tone(100 * semis(line([(0, 0), (1.8, -26)], n)), n, 'saw'), 12), 1500) * line([(0, .9), (.5, .55), (1.8, 0)], n)
    fry = shaped(hp(rec('es:water-sizzle', .1, 1.15), 900), (0, 0), (.15, 1), (1.05, 0))
    return room(mix((rec('es:switch-industrial', 0, 1.0), 0, 0), (sink, 0, -4), (fry, .15, -5), (chair_arc(1), .8, -14), (chair_arc(1), 1.32, -20)), 'room', -13, .4)


# ---------------------------------------------------------------- the glass box

@cue('water', -18, hold=(.35, 1.55, 1.82))
def box_down(k):
    """A heavy glass box comes down on its chain and seats itself."""
    teeth = [(speed(rec('fm:mechanical/mechanical-ratchet-heavy', 0, .06), .8 + .03 * (i % 3)), .1 * i, 1 + (i % 2)) for i in range(18)]
    run = shaped(bp(rec('es:garage_door-open', 2.0, 3.8), 150, 2400), (0, 0), (.1, 1), (1.7, 1), (1.8, 0))
    glass = shaped(lp(speed(rec('es:glass-knock', .02, .25), .5), 3200), (0, 1), (.3, .6), (.46, 0))
    seat = mix((thump(.45, 150, 62, .36, .025, 12), 0, -4), (rec('es:dumbbell-place', .27, .6), 0, 0), (glass, .01, 2), (rec('es:step-metal', .085, .4), .02, -5))
    hiss = shaped(hp(noise(count(.5)), 2200), (0, 0), (.02, 1), (.5, 0))
    return room(mix((rec('es:chain-rattle', .0, .8), 0, 1), *teeth, (run, 0, 1), (seat, 1.82, 2), (hiss, 1.9, -23)), 'cellar', -16, .4)


@cue('water', -20)
def water_valve(k):
    """A wheel that has not been turned for years, and the pipe answers."""
    turn1 = shaped(hp(speed(rec('es:door-creak', .12, 1.0), 1.75), 350), (0, .5), (.05, 1), (.5, 0))
    turn2 = shaped(hp(speed(rec('es:gate-metal', .02, .45), .9), 350), (0, .5), (.05, 1), (.47, 0))
    squeal = mix((turn1, 0, 0), (turn2, .5, 8), (shaped(hp(speed(rec('es:door-creak', .5, 1.4), 2.0), 350), (0, 1), (.44, 0)), .86, -4))
    knock = lp(speed(rec('es:brake_drum-hit', 0, .8), .5), 1500)
    rush = shaped(bp(rec('es:faucet-run', .5, 1.6), 200, 3000), (0, 0), (.6, .5), (1.0, 1), (1.1, 0))
    return room(mix((squeal, 0, 2), (rec('es:switch-heater', .015, .3), 0, -8), (knock, .47, -9), (knock, .84, -15), (rush, .7, -6)), 'room', -13, .4)


def stream(secs, start=0.0):
    """Water falling from a pipe into a box that somebody's head is in."""
    a = rec('es:faucet-run', .3, 2.7)
    b = rec('es:drink-pour', .5, 4.0)
    n = count(secs)
    a, b = np.tile(a, 3), np.tile(b, 3)
    i, j = count(start), count(start * 1.3 + .4)
    return mix((bp(a[i:i + n], 160, 7000, 1), 0, 0), (hp(b[j:j + n], 250), 0, -1))


@cue('water', -19, hold=(0, 0, 3.1))
def water_pour(k):
    """It pours, and the note of the box climbs as it fills."""
    x = stream(3.2)
    n = len(x)
    fill = sweep(x, line([(0, 330), (3.2, 980)], n), 'bandpass', 3.2)
    plunge = shaped(speed(rec('es:splash-plunge', .1, .66), .8), (0, 1), (.6, .2))
    return room(mix((shaped(x, (0, .5), (.12, 1), (2.7, .9), (3.2, 0)), 0, 0), (shaped(fill, (0, 0), (.4, 1), (2.7, 1), (3.2, 0)), 0, 3), (plunge, 0, 0)), 'room', -15, .3)


@loop(-20)
def water_run():
    x = round_trip(stream(6), 5, .8)
    return around(x, lambda y: room(mix((y, 0, 0), (signal.sosfilt(signal.butter(2, [420, 700], 'bandpass', fs=SR, output='sos'), y), 0, 1)), 'room', -15, 0)[:len(y)])


@cue('water', -19)
def water_drain(k):
    """The plug is pulled: a rush, then the pipe swallows."""
    rush = shaped(bp(rec('es:toilet-flush', 1.0, 3.0), 180, 5000), (0, .2), (.15, 1), (1.3, .7), (2.0, 0))
    gulp = shaped(rec('es:drain-gurgle', 4.9, 6.15), (0, .4), (.15, 1), (1.0, 1), (1.24, 0))
    return room(mix((rec('es:lock-latch', .04, .2), 0, -8), (thump(.2, 150, 70, .16, .02, 10), 0, -8), (rush, .02, 0), (speed(gulp, .85), 1.45, -1)), 'room', -14, .4)


@cue('water', -15)
def drown(k):
    """Heard from inside the water: thrashing, a cry with no air in it, and the last bubbles."""
    deep = shaped(lp(rec('es:underwater-deep', .5, 4.2), 700), (0, 0), (.1, 1), (2.4, .9), (3.7, 0))
    shout = cry(1.3, [(0, 190), (.2, 300), (.7, 270), (1.3, 150)], [(0, 0), (.03, 1), (.7, .8), (1.3, 0)], [(0, ('rh', 'bdl', 'Ah.'))], 2, .2, .8)
    shout = lp(shout, 620, 4)
    b1, b2 = speed(rec('es:straw-bubbles', .02, 1.65), .74), speed(rec('es:bubble-rise', 0, .8), .6)
    beats = [(thump(.22, 110, 58, .18, .02, 12), at, -5 - 2 * i) for i, at in enumerate((.1, .55, 1.05, 1.62, 2.3, 3.1))]
    x = mix((speed(rec('es:splash-plunge', .1, .66), .55), 0, 0), (deep, 0, -7), (shout, .12, -1), (b1, .25, 0), (b1, 1.35, -5), (b2, 2.3, -5), (b2, 3.0, -11), *beats)
    return room(lp(x, 2400, 1), 'room', -12, .5)


# ---------------------------------------------------------------- the room

@cue('room', -20, 3)
def clank(k):
    """Iron somewhere above."""
    a = [mix((speed(rec('es:brake_drum-hit', 0, .9), .6), 0, 0), (rec('es:chain-rattle', .46, .8), .03, 4)), mix((speed(rec('es:hit-metal', 0, .7), .62), 0, -2), (rec('es:chain-rattle', .12, .35), .02, 6)),
         mix((speed(rec('es:anvil-strike', 0, .9), .42), 0, -4), (rec('es:step-metal', 0, .4), 0, 0))][k]
    return tight(room(lp(a, 4500, 1), 'cellar', -13, .4), tail_floor=-46)


@cue('room', -20, hold=(.3, 1.32, 1.52))
def winch(k):
    """An old electric hoist."""
    n = count(1.7)
    motor = lp(sat(tone(line([(0, 38), (.2, 74), (1.5, 74), (1.7, 40)], n), n, 'saw') + .5 * tone(line([(0, 77), (.2, 150), (1.5, 150), (1.7, 80)], n), n, 'saw'), 9), 1300)
    motor = hp(motor, 90, 1) * line([(0, 0), (.03, 1), (1.5, 1), (1.7, 0)], n)
    teeth = [(speed(rec('fm:mechanical/mechanical-ratchet-heavy', 0, .06), .7 + .04 * (i % 3)), .02 + .085 * i, (i % 2) * 2) for i in range(18)]
    return room(mix((motor, 0, -11), *teeth, (shaped(rec('es:chain-rattle', 0, 1.5), (0, 1), (1.5, .6)), 0, 5), (rec('es:switch-panel', .02, .2), 0, -4), (thump(.25, 140, 66, .2, .02, 10), 1.52, -5)), 'cellar', -17, .3)


@cue('room', -15)
def lights_out(k):
    """The big switch is thrown and the room dies."""
    n = count(2.0)
    fade_hum = lp(sat(tone(100 * semis(line([(0, 0), (2.0, -20)], n)), n, 'saw'), 9), 900) * line([(0, .8), (.5, .5), (2.0, 0)], n)
    return room(mix((rec('es:switch-industrial', 0, 2.4), 0, 2), (thump(.6, 180, 55, .5, .035, 13), 0, -5), (fade_hum, .02, -9), (hp(crackle(n, line([(0, 40), (.6, 0)], n)), 1500), .05, -12)), 'cellar', -14, .6)


@loop(-20)
def tv_hum():
    """Old televisions left on: the coil, and a breath of snow."""
    n = count(4)
    t = np.arange(n) / n * 2 * np.pi
    coil = steady_mains(n, 7, 60.0) * (1 + .07 * np.sin(t * 2) + .05 * np.sin(t * 9))
    buzz = around(tone(120, n, 'saw'), lambda y: bp(y, 700, 3600)) * .12
    snow = around(noise(n, .7, True), lambda y: bp(y, 1200, 8000, 1)) * (1 + .25 * np.sin(t * 5 + 1)) * .16
    return around(coil * .6 + buzz + snow, lambda y: hp(y, 50))


@loop(-20)
def air():
    """The room itself: thick air, a transformer behind the wall."""
    x = round_trip(rec('es:room_tone-quiet', .1, 6) + .0, 5.2, .6)
    y = round_trip(np.concatenate([rec('es:fridge-hum', .3, 4.7)]), 3.9, .5)
    n = count(9)
    t = np.arange(n) / n * 2 * np.pi
    wide = fit(np.tile(x, 2), n)
    m = count(.8)
    w = np.linspace(0, 1, m)
    low = around(noise(n, 1.6, True), lambda z: bp(z, 45, 420, 1)) * (1 + .35 * np.sin(t * 2) + .2 * np.sin(t * 5 + 2))
    hum = fit(np.tile(y, 3), n)
    for z, src in ((wide, x), (hum, y)):                # hide the joins of the shorter pieces
        z[-m:] = z[-m:] * np.cos(w * np.pi / 2) + src[-m:] * np.sin(w * np.pi / 2)
    wide = around(wide, lambda z: lp(z, 1600)) / np.std(wide)
    hum = around(hum, lambda z: lp(z, 500)) / np.std(hum)
    return around(low / np.std(low) * .1 + wide * .05 + hum * .035, lambda z: hp(z, 40))


@loop(-20)
def under():
    """My ears under water."""
    x = round_trip(rec('es:underwater-deep', .1, 6), 5, .8)
    return around(x, lambda y: lp(peak(y, 240, 1, 5), 900))
