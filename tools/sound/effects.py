"""Everything that is not a machine, a person, a voice or music. One function per cue; k is the take."""
import numpy as np
from dsp import *

CUES = {}       # name: {'file', 'make', 'takes', 'lufs', 'how'}


def cue(file, lufs, takes=1, how='max'):
    def keep(make):
        CUES[make.__name__] = {'file': file, 'make': make, 'takes': takes, 'lufs': lufs, 'how': how}
        return make
    return keep


# ---------------------------------------------------------------- small helpers

def felt(k=0, hard=0):
    """The padded underside of whatever lands on the table: cloth over thick wood."""
    return lp(thump(.13, 205 - 12 * k + hard, 96 + hard / 4, .09, .012, 4), 1100)


def struck_pipe(freq, secs, bright=1.0):
    """A hanging iron pipe: tones of a free bar, a little out of tune with each other."""
    n = count(secs)
    x = modes(n, [(freq, secs * 1.1, 1), (freq * 1.004, secs * .9, .5), (freq * 2.756, secs * .55, .5 * bright),
                  (freq * 5.404, secs * .3, .28 * bright), (freq * 8.933, secs * .16, .14 * bright)])
    return x + bp(noise(n), 1500, 7000) * fall(n, .03) * .8 * bright


def low_string(freq, secs, swell=.4, bright=900, voices=5, spread=.0045):
    """A few bowed low strings slightly apart in tune."""
    n = count(secs)
    x = np.zeros(n)
    for v in range(voices):
        drift = 1 + spread * (v - (voices - 1) / 2) + .0016 * np.sin(2 * np.pi * (3.1 + .5 * v) * np.arange(n) / SR + v)
        x += tone(freq * drift, n, 'saw', phase=v * 1.7)
    x = x / voices + bp(noise(n, 1), 400, 2500) * .05
    x = lp(x, bright, 2)
    return x * line([(0, 0), (swell, 1), (max(swell, secs - .35), .8), (secs, 0)], n, 1.4)


def static(secs, tilt=.6):
    """Snow of an old television: hiss chopped at 50 Hz."""
    n = count(secs)
    chop = .72 + .28 * np.sign(tone(50, n)) * (.6 + .4 * rng.random())
    return bp(noise(n, tilt), 350, 9500, 1) * chop


def piano(freq, secs=2.5, dark=2600):
    """The pack's grand piano (C4), moved to another note and darkened."""
    x = speed(rec('es:note-grand_piano', 0, 6), freq / 261.63)
    return shaped(lp(fit(x, count(secs)), dark), (0, 1), (secs * .6, .8), (secs, 0))


# ---------------------------------------------------------------- buttons

@cue('ui', -30, 3)
def tap(k):
    click = rec('fm:interface/click-%s-soft' % ('rocker', 'latch', 'rocker')[k])
    body = thump(.05, 330 - 30 * k, 210 - 20 * k, .045, .008)
    return lp(tight(mix((speed(click, (1, .84, .9)[k]), 0, 0), (body, 0, -9))), 8000)


@cue('ui', -37, 2)
def hover(k):
    return lp(tight(speed(rec('fm:interface/click-hover-soft'), (.8, .72)[k])), 6500)


@cue('ui', -30)
def back(k):
    return lp(tight(mix((speed(rec('fm:interface/click-toggle-off-medium'), .8), 0, 0), (thump(.07, 240, 130, .06, .01), .018, -8))), 6500)


@cue('ui', -21)
def buy(k):
    drawer = speed(rec('es:drawer-slide', .03, .66), 1.5)
    coins = hp(speed(rec('es:coins-handful'), .86), 500)
    return room(mix((lp(coins, 9000), 0, -3), (drawer, .1, -4), (rec('es:lock-latch', .035, .26), .44, -13)), 'table', -13)


@cue('ui', -24)
def equip(k):
    slide = hp(speed(rec('fm:foley/foley-card-slide', .06, .3), 1.5), 700)
    snap = rec('es:lock-latch', .038, .2)
    return room(mix((slide, 0, 6), (rec('es:flick-paper', .172, .21), .13, -3), (speed(snap, .8), .15, -5), (felt(0), .15, -5)), 'table', -13)


@cue('ui', -24)
def deny(k):
    n = count(.26)
    buzz = lp(tone(98, n, 'saw') + tone(104, n, 'saw') * .7, 1300) * line([(0, 0), (.006, 1), (.17, .9), (.24, 0), (.26, 0)], n)
    return room(mix((sat(buzz, 8), 0, -4), (rec('es:toggle-rocker_off', .006, .2), 0, -2)), 'table', -16)


@cue('ui', -25, 3)
def coin(k):
    x = speed(rec('es:coin-drop', 0, .62), (.74, .8, .69)[k])
    return tight(room(mix((lp(x, 8500), 0, 0), (felt(k), 0, -8), (felt(k), (.215, .2, .23)[k], -13)), 'table', -15), tail_floor=-44)


@cue('ui', -19)
def rank_up(k):
    """Three iron plates turning over, then a warm open fifth."""
    plates = mix(*[(rec('es:hit-metal', .0, .3) * fall(count(.3), .16), .09 * i, -9 + 2 * i) for i in range(3)])
    notes = mix((piano(146.83, 2.4), .27, 0), (piano(220, 2.3), .33, -3), (piano(293.66, 2.2), .42, -3), (low_string(73.42, 2.0, .5, 700), .2, -9))
    return room(mix((lp(plates, 5000), 0, -8), (notes, 0, 0)), 'cellar', -15, tail=.5)


# ---------------------------------------------------------------- cards

def card_slap(k):
    """The moment a stiff card meets the cloth."""
    ref, a, b, rate = [('es:paper-card', .1065, .24, 1), ('es:next-page', .327, .43, .9), ('es:book-place', .0805, .2, 1.15), ('es:paper-card', .1065, .24, .9),
                       ('es:flick-paper', .305, .37, .85)][k % 5]
    return speed(rec(ref, a, b), rate)


@cue('cards', -24, 4)
def deal(k):
    slide = hp(rec('fm:foley/foley-card-slide', .05, .3), 800)
    slide = speed(shaped(slide, (0, .6), (.08, 1), (.16, .25), (.22, 0)), (1.9, 1.7, 2.1, 1.8)[k])
    flick = rec('es:paper-card', 0, .03) if k % 2 == 0 else rec('es:flick-paper', .173, .21)
    at = (.07, .082, .062, .076)[k]
    return tight(room(mix((flick, 0, -4), (slide, 0, 13), (hp(card_slap(k), 170, 1), at, 0), (felt(k), at, -8)), 'table', -14, .2), tail_floor=-48)


@cue('cards', -23, 4)
def flip(k):
    air = hp(speed(rec('fm:appear-and-vanish/appear-flip-quick', .02, .15), (2.0, 1.7, 2.3, 1.85)[k]), 900)
    snap = [rec('es:flick-paper', .1735, .21), rec('es:next-page', .177, .21), rec('es:flick-paper', .312, .35), rec('es:next-page', .3275, .37)][k]
    at = (.05, .058, .044, .054)[k]
    return tight(room(mix((air, 0, 6), (hp(snap, 500), at, 0), (hp(card_slap(k + 1), 250), at + .012, -4), (felt(k, 20), at + .012, -10)), 'table', -14, .18), tail_floor=-48)


@cue('cards', -21, 3)
def draw(k):
    """Pulled off the deck with a scrape, then put down hard. The heaviest of the card sounds."""
    scrape = hp(speed(rec('es:slide-paper', .06, .262), (1.4, 1.25, 1.5)[k]), 600)
    at = len(scrape) / SR + .012
    hit = thump(.28, 150 - 8 * k, 62, .22, .02, 7)
    return tight(room(mix((rec('es:paper-card', 0, .03), 0, -4), (scrape, 0, 5), (hp(card_slap((0, 2, 3)[k]), 150, 1), at, 1), (lp(hit, 1200), at, -7)), 'table', -13, .25), tail_floor=-46)


@cue('cards', -21, 3)
def stay(k):
    """A palm, or knuckles, on the table: that is enough."""
    def palm(rate):
        flesh = lp(speed(rec('es:hit-slap', 0, .13), .8 * rate), 3200)
        return mix((flesh, 0, 1), (speed(rec('es:cajon-bass', 0, .32), 1.12 * rate), 0, -5), (rec('es:knock-table', .009, .2), 0, -7))
    knuckle = mix((rec('es:knock-table', .009, .26), 0, 0), (rec('es:tap-knuckle'), 0, -6), (felt(1), 0, -4))
    if k == 0:
        x = mix((palm(1.05), 0, -3), (palm(.96), .135, 0))
    elif k == 1:
        x = mix((speed(knuckle, 1.04), 0, -2), (speed(knuckle, .97), .15, 0))
    else:
        x = mix((palm(.88), 0, 0), (hp(rec('es:cards-shuffle', .79, .93), 700), .03, -20))
    return tight(room(x, 'table', -12, .3), tail_floor=-46)


@cue('cards', -31)
def ask(k):
    lift = hp(speed(rec('es:slide-paper', .02, .2), 1.7), 1200)
    return tight(mix((shaped(lift, (0, 1), (.1, 0)), 0, -2), (speed(rec('fm:interface/click-tap-soft'), .7), .0, -6)))


@cue('cards', -29, 4)
def flap(k):
    """One leaf of the counter falling onto the next: thin steel on a stop."""
    leaf = speed(rec('fm:interface/click-clip-%s' % ('soft', 'medium', 'soft', 'medium')[k]), (.62, .7, .55, .66)[k])
    stop = speed(rec('fm:foley/foley-plastic-touch'), (.9, 1.0, .82, 1.1)[k])
    return tight(room(mix((leaf, 0, 0), (stop, .004, -5), (thump(.04, 420, 300, .03, .004), .004, -12)), 'table', -17, .05), tail_floor=-42)


# ---------------------------------------------------------------- time

@cue('time', -23)
def turn(k):
    """My turn: a relay closes and the televisions hum a low D and A."""
    n = count(1.1)
    hum = lp(tone(73.42, n, 'saw') * .5 + tone(146.83, n, 'saw') * .55 + tone(220.6, n, 'saw') * .4, 1500)
    hum *= line([(0, 0), (.02, 1), (.16, .55), (.6, .22), (1.1, 0)], n)
    relay = mix((rec('es:switch-lamp', .312, .46), 0, 0), (thump(.12, 170, 88, .1, .015, 5), .0, -2))
    return room(mix((relay, 0, -5), (hum, .012, -3), (struck_pipe(293.66, .9, .5), .012, -13), (shaped(static(.14), (0, 1), (.14, 0)), 0, -14)), 'room', -13, .3)


@cue('time', -28)
def wait(k):
    """His turn: the same relay opens, duller, and the hum sinks."""
    n = count(.8)
    f = 73.42 * semis(line([(0, 0), (.8, -3)], n))
    hum = lp(tone(f, n, 'saw') + tone(f * 2.004, n, 'saw') * .5, 800) * line([(0, 0), (.02, 1), (.25, .5), (.8, 0)], n)
    return room(mix((lp(rec('es:switch-lamp', .073, .2), 2600), 0, -2), (hum, .01, -2), (shaped(lp(static(.25), 2500), (0, 1), (.25, 0)), 0, -12)), 'room', -13, .25)


@cue('time', -27, 4)
def tick(k):
    """A heavy clock: tick, tock, tick, tock."""
    wheel = [rec('es:clock-tick'), rec('es:stopwatch-tick', .043, .16), speed(rec('es:clock-tick'), 1.06), rec('es:stopwatch-tick', .043, .16)][k]
    rate = (1, .82, 1.05, .78)[k]
    case = thump(.08, 300 * rate, 190 * rate, .07, .006)
    return tight(room(lp(mix((speed(wheel, rate), 0, 0), (case, .001, -5)), 4200, 1), 'table', -14, .12), tail_floor=-46)


@cue('time', -18)
def hurry(k):
    """Time is nearly up: a warning horn in short breaths over a ratchet that runs away."""
    n = count(1.5)
    gate = np.clip(np.sin(2 * np.pi * np.cumsum(line([(0, 4.2), (1.5, 7)], n)) / SR) * 6, 0, 1)
    gate = lp(gate, 60, 1)
    f = 146.83 * semis(line([(0, 0), (1.5, 1)], n))
    horn = lp(tone(f, n, 'square') + tone(f * 1.059, n, 'square') * .8, 1500) * gate * line([(0, .7), (1.2, 1), (1.42, 1), (1.5, 0)], n)
    beats, t = [], 0.0
    while t < 1.42:
        beats.append((speed(rec('es:stopwatch-tick', .043, .13), 1 + .25 * t), t, -4 + 3 * t))
        t += .16 - .07 * t
    return room(mix((sat(horn, 6), 0, -6), *beats, (low_string(73.42, 1.5, 1.2, 900), 0, -8)), 'room', -13, .3)


@cue('time', -15)
def late(k):
    """Too late: the buzzer of a machine, then the penalty card stamped down."""
    n = count(.62)
    b = tone(87.3, n, 'square') + tone(92.5, n, 'square') + tone(174.6, n, 'saw') * .4
    b = lp(sat(b, 12), 2600) * line([(0, 0), (.004, 1), (.55, .95), (.62, 0)], n)
    stamp = mix((rec('es:stamp-press', 0, .2), 0, 0), (thump(.5, 140, 46, .4, .03, 8), 0, 2), (rec('es:impact-slam', .25, .5), 0, -4), (card_slap(0), 0, -3))
    return room(mix((b, 0, -7), (stamp, .66, 0)), 'room', -11, .4)


# ---------------------------------------------------------------- bigger tools

def whoosh(secs, top, lo=260, hi=1500, body=1.0):
    """Air pushed aside by something heavy. top is the second when it passes."""
    n = count(secs)
    t = np.arange(n) / SR
    shape = np.where(t < top, .16 + .84 * (t / top) ** 2.2, np.exp(-(t - top) * 4.6 / max(.05, secs - top)))
    ripple = 1 + .35 * lp(noise(n), 22, 2) * 12
    air = sweep(noise(n, .8), lo + (hi - lo) * shape, 'bandpass', .7)
    low = lp(noise(n, 2), 170) * body
    return (air * 1.4 + low * .5) * shape * np.clip(ripple, .3, 1.7) * line([(0, 0), (.004, 1), (secs - .03, 1), (secs, 0)], n)


def brass(freq, secs, bright=1700, attack=.05, drive=9, bend=0.0):
    """Low horns blown hard: the tone opens and closes with the breath."""
    n = count(secs)
    f = freq * semis(line([(0, -.35), (attack * 1.5, 0), (secs * .45, 0), (secs, bend)], n))
    x = sum(tone(f * d, n, 'saw', phase=p) for d, p in ((1, 0), (1.006, 2), (.9945, 4))) / 3
    breath = line([(0, 0), (attack, 1), (secs * .4, .62), (secs, 0)], n, 1.3)
    x = sweep(x, 160 + bright * breath ** 1.4, 'lowpass', .9)
    return sat(x * breath, drive) * breath ** .3


def big_drum(rate=1.0, secs=2.2):
    x = speed(rec('es:bass_drum-orchestral', 0, 3.2), rate)
    skin = bp(speed(rec('es:door-slam', .055, .6), rate * .95), 260, 3500, 1)       # what a phone can still play of it
    x = mix((hp(x, 45), 0, -2), (speed(rec('es:hit-crit', 0, .4), rate * .9), 0, -7), (thump(.7, 130 * rate, 52 * rate, .6, .035, 14), 0, -6), (skin, 0, 0))
    return shaped(fit(x, count(secs)), (0, 1), (secs * .5, .8), (secs, 0))


def snow_hit(secs, gain=0):
    return shaped(static(secs), (0, 1), (secs * .25, .5), (secs, 0), curve=1.5) * db(gain)


# ---------------------------------------------------------------- versus

@cue('versus', -15)
def vs_in(k):
    """Two people are shoved in front of the wall."""
    rush = mix((whoosh(.6, .24, 240, 1900), 0, 0), (rec('es:cloth-flag', .0, .25), 0, -8))
    slam = mix((rec('es:door-slam', .05, .69), 0, 0), (rec('es:step-metal', 0, .3), .0, -5), (thump(.5, 125, 47, .42, .03, 8), 0, -1), (speed(rec('es:gate-metal', .47, 1.6), .9), .0, -7))
    return room(mix((rush, 0, 6), (slam, .24, 0)), 'cellar', -15, .5)


@cue('versus', -18, 2)
def vs_pose(k):
    """An accent for each pose: a low drum and the camera's shutter."""
    shutter = speed(rec('es:shutter-mirror', .055, .3), (.95, .85)[k])
    drum = shaped(speed(rec('es:tom-floor', 0, 1.1), (.92, .82)[k]), (0, 1), (.9, 0))
    return room(mix((hp(drum, 60), 0, -3), (shutter, 0, 0), (bp(rec('es:door-slam', .055, .5), 250, 3000, 1), 0, -1), (thump(.3, 150, 70, .25, .02, 12), 0, -8)), 'cellar', -17, .3)


@cue('versus', -15)
def flash(k):
    """The flash gun of an old press camera: shutter, pop, and the whine as it loads again."""
    n = count(1.25)
    whine = tone(line([(0, 1500), (1.25, 6200)], n), n) * line([(0, 0), (.12, 0), (.35, 1), (1.0, .5), (1.25, 0)], n)
    m = count(.35)
    burst = bp(noise(m), 500, 11000, 1) * fall(m, .2, .0004)
    return room(mix((burst, .004, 2), (rec('es:bulb-burst', .018, .3), 0, 2), (rec('es:shutter-mirror', .058, .3), 0, 0), (thump(.4, 230, 70, .3, .025, 14), .003, -5), (whine, 0, -33)), 'cellar', -14, .5)


@cue('versus', -13)
def begin(k):
    """The duel starts: one great stroke on drum and iron, horns on D with a sour second above."""
    iron = speed(rec('es:impact-metal', 0, 3.2), .92)
    horns = mix((brass(73.42, 2.6, 1500), 0, 0), (brass(110, 2.4, 1300), .01, -4), (brass(155.56, 2.0, 1100, bend=-1), .02, -10))
    return limit(room(mix((big_drum(.95, 2.6), 0, 0), (iron, 0, -4), (horns, .02, -8), (speed(rec('es:gate-metal', .47, 2.2), .72), .0, -10)), 'cellar', -14, .7), -1)


# ---------------------------------------------------------------- televisions

@cue('tv', -21)
def tv_on(k):
    """A cold tube wakes: switch, the thud of the coil, snow, then a thin whine."""
    n = count(1.4)
    coil = hp(lp(sat(tone(50, n) + .8 * tone(100, n) + .6 * tone(150, n), 16), 1100), 90, 1) * line([(0, 0), (.015, 1), (.2, .45), (.8, .1), (1.4, 0)], n, 1.2)
    snow = shaped(static(1.1), (0, 0), (.1, .15), (.4, 1), (.6, .5), (1.1, 0))
    whine = tone(line([(0, 3900), (.5, 7800), (1.4, 7800)], n), n) * line([(0, 0), (.4, 1), (1.4, 0)], n)
    return room(mix((rec('es:switch-lamp', .314, .5), 0, -1), (coil, .012, -4), (snow, .03, -9), (whine, .03, -40), (shaped(hp(crackle(n, 16), 900), (0, 1), (.7, 0)), .02, -14)), 'room', -13, .3)


@cue('tv', -25, 3)
def tv_change(k):
    """The picture jumps to another sign."""
    secs = (.2, .15, .24)[k]
    roll = 1 - .85 * (np.mod(np.arange(count(secs)) / SR * (17, 23, 14)[k], 1) < .25)
    snow = shaped(static(secs) * roll, (0, 1), (secs * .8, .7), (secs, 0))
    pip = thump(.09, (190, 230, 160)[k], 60, .07, .02, 8)
    return tight(room(mix((snow, 0, -3), (pip, 0, -2), (rec('es:toggle-rocker_on', .008, .1), 0, -4)), 'room', -15, .15), tail_floor=-44)


@cue('tv', -16)
def tv_lose(k):
    """All screens turn red: snow, then a low sour buzz that sinks."""
    n = count(1.5)
    bend = semis(line([(0, 0), (.25, 0), (1.5, -2.5)], n))
    buzz = sum(tone(f * bend, n, 'saw') for f in (73.42, 77.78, 103.83)) / 2
    buzz = sweep(sat(buzz, 12), line([(0, 2600), (.3, 1500), (1.5, 260)], n), 'lowpass', 1.0) * line([(0, 0), (.01, 1), (.35, .8), (1.5, 0)], n)
    return room(mix((snow_hit(.4), 0, -7), (buzz, 0, -4), (big_drum(1.1, 1.3), 0, -1), (rec('es:switch-panel', .02, .2), 0, -6)), 'cellar', -17, .4)


@cue('tv', -19)
def tv_win(k):
    """The snow clears and the picture stands still."""
    n = count(1.5)
    clear = lp(tone(146.83, n, 'saw') + tone(220, n, 'saw') * .7 + tone(293.66, n, 'saw') * .5, 1400) * line([(0, 0), (.05, .3), (.35, 1), (1.5, 0)], n)
    return room(mix((snow_hit(.3), 0, -10), (rec('es:switch-lamp', .314, .5), 0, -7), (clear, .02, -5), (struck_pipe(587.33, 1.2, .3), .16, -14)), 'room', -13, .4)


@cue('tv', -17)
def tv_dead(k):
    """The picture shrinks to a dot and is gone."""
    n = count(.55)
    fold = tone(line([(0, 7600), (.12, 2600), (.55, 180)], n), n) * line([(0, .8), (.1, 1), (.55, 0)], n)
    m = count(1.9)
    hum = lp(sat(tone(line([(0, 100), (1.9, 34)], m), m), 14), 900) * line([(0, 0), (.02, 1), (.9, .4), (1.9, 0)], m)
    ticks = hp(crackle(m, line([(0, 30), (1.5, 2), (1.9, 0)], m)), 1500)
    return room(mix((fold, 0, -13), (snow_hit(.22), 0, -6), (hum, .02, -5), (thump(.6, 170, 52, .5, .04, 14), .0, -4), (rec('es:switch-power_strip', .015, .2), 0, 0), (ticks, .25, -10)), 'room', -12, .4)


# ---------------------------------------------------------------- trump cards

@cue('trump', -25)
def trump_open(k):
    """A steel drawer runs out of the desk."""
    run = bp(speed(rec('es:drawer-slide', .08, .56), 1.7), 200, 5000)
    return room(mix((rec('es:lock-latch', .04, .16), 0, -7), (run, .02, 5), (rec('es:switch-panel', .022, .15), .28, -7), (thump(.1, 170, 100, .08, .01, 6), .28, -8)), 'table', -13, .2)


@cue('trump', -27)
def trump_close(k):
    run = bp(speed(rec('es:drawer-slide', .1, .5), 2.2), 200, 4200)
    return room(mix((shaped(run, (0, 1), (.18, .5)), 0, 4), (rec('es:lock-latch', .042, .14), .15, -8), (thump(.12, 170, 100, .1, .01, 7), .15, -7)), 'table', -13, .15)


@cue('trump', -29)
def trump_pick(k):
    return tight(room(mix((rec('es:dial-click', .012, .12), 0, 0), (struck_pipe(1174.7, .25, .3), .004, -13), (thump(.05, 280, 180, .04, .006), 0, -6)), 'table', -16, .1), tail_floor=-44)


@cue('trump', -16)
def trump_play(k):
    """A trump card goes into the machine: slap, bolt, and the current behind it."""
    n = count(.9)
    volt = lp(sat(tone(73.42, n, 'saw') + tone(110.3, n, 'saw') * .7, 10), 1900) * line([(0, 0), (.02, 1), (.18, .35), (.9, 0)], n)
    bolt = mix((rec('es:gun-reload', .378, .56), 0, 3), (thump(.4, 170, 62, .34, .025, 14), .055, -5), (bp(rec('es:door-slam', .055, .45), 250, 3200, 1), .055, 0))
    return room(mix((card_slap(0), 0, -3), (bolt, .035, 0), (volt, .09, -8), (hp(crackle(n, line([(0, 90), (.3, 0)], n)), 1200), .09, -9), (rec('es:hit-metal', 0, .5), .09, -14)), 'room', -12, .35)


@cue('trump', -23)
def trump_get(k):
    """One more trump card slides to me."""
    slide = hp(speed(rec('es:slide-paper', .02, .25), 1.3), 700)
    glint = hp(rec('fm:shimmers/shimmer-short-soft', 0, .45), 1500)
    return room(mix((slide, 0, -1), (card_slap(1), .16, -2), (felt(1), .16, -8), (glint, .15, -18), (struck_pipe(440, .7, .25), .16, -14)), 'table', -13, .25)


@cue('trump', -17)
def trump_break(k):
    """His trump is torn out of the machine."""
    snap = mix((rec('es:trap-snap', .242, .5), 0, 0), (rec('es:bulb-burst', .018, .3), .01, -6), (rec('es:paper-tear', 0, .5), .03, -8))
    return room(mix((snap, 0, 3), (thump(.45, 180, 60, .36, .03, 14), 0, -5), (bp(rec('es:door-slam', .055, .45), 250, 3200, 1), 0, -3), (hp(crackle(count(.5), line([(0, 120), (.5, 0)], count(.5))), 900), .02, -8)), 'room', -12, .35)


@cue('trump', -22)
def trump_fail(k):
    """It does nothing: a dead relay, and the note falls."""
    n = count(.5)
    sag = lp(tone(110 * semis(line([(0, 0), (.5, -6)], n)), n, 'square'), 900) * line([(0, 0), (.01, 1), (.2, .5), (.5, 0)], n)
    return room(mix((rec('es:toggle-rocker_off', .008, .2), 0, 0), (rec('es:toggle-rocker_off', .008, .2), .11, -5), (sag, .01, -7), (thump(.2, 130, 70, .16, .02, 5), 0, -4)), 'room', -14, .25)


@cue('trump', -18)
def goal(k):
    """The number to reach changes: the counter runs over and locks."""
    leaves = [(flap(i % 4), .042 * i + .001 * i * i, -1 + (i % 3)) for i in range(9)]
    end = .042 * 9 + .09
    lock = mix((rec('fm:mechanical/mechanical-lock-heavy', .32, .46), 0, 0), (rec('es:step-metal', .085, .3), 0, 2), (thump(.35, 150, 65, .3, .02, 13), 0, -6))
    return room(mix(*leaves, (lock, end, 0), (struck_pipe(220, 1.1, .5), end, -8), (low_string(73.42, 1.0, .05, 900), end, -10)), 'room', -13, .4)


@cue('trump', -19)
def bet_up(k):
    """The stake goes up: a chain hoist, three teeth, each a little higher."""
    teeth = [(speed(rec('fm:mechanical/mechanical-ratchet-heavy', 0, .06), 1 + .09 * i), .1 * i, -4 + i) for i in range(4)]
    n = count(.95)
    lift = lp(tone(73.42 * semis(line([(0, 0), (.4, 3), (.95, 3)], n)), n, 'saw'), 1100) * line([(0, 0), (.4, 1), (.95, 0)], n)
    return room(mix(*teeth, (rec('es:chain-rattle', .46, .8), .02, 5), (rec('es:step-metal', .085, .3), .4, 1), (thump(.3, 150, 70, .25, .02, 13), .4, -7), (sat(lift, 6), 0, -10)), 'room', -13, .35)


@cue('trump', -21)
def bet_down(k):
    teeth = [(speed(rec('fm:mechanical/mechanical-ratchet-heavy', 0, .06), 1.2 - .1 * i), .085 * i, -4 - i) for i in range(4)]
    n = count(.8)
    drop = lp(tone(87.31 * semis(line([(0, 0), (.45, -3), (.8, -3)], n)), n, 'saw'), 800) * line([(0, 0), (.06, 1), (.8, 0)], n)
    return room(mix(*teeth, (rec('es:chain-rattle', .98, 1.3), .05, -2), (sat(drop, 5), 0, -8), (felt(0), .38, 0)), 'room', -13, .3)


@cue('trump', -20)
def bless(k):
    """Protection: warm open strings and a soft pipe. The only gentle sound on the table."""
    chord = mix((low_string(146.83, 1.7, .25, 1200), 0, 0), (low_string(220, 1.7, .3, 1300), 0, -2), (low_string(293.66, 1.6, .4, 1500), .05, -5))
    return room(mix((chord, 0, 0), (struck_pipe(587.33, 1.3, .2), .06, -12), (rec('es:lock-latch', .042, .14), 0, -16)), 'cellar', -13, .4)


# ---------------------------------------------------------------- the round

@cue('round', -16)
def over(k):
    """Past the goal: horns slide off their note."""
    horns = mix((brass(110, 1.1, 1500, .03, 10, -2.5), 0, 0), (brass(116.54, 1.1, 1300, .03, 10, -3.5), 0, -3))
    return room(mix((horns, .015, -3), (big_drum(1.15, 1.0), 0, -2), (snow_hit(.25), 0, -10), (rec('es:switch-panel', .02, .2), 0, -7)), 'cellar', -17, .35)


@cue('round', -18)
def exact(k):
    """Exactly on the goal: one clean stroke, everything in tune."""
    pipes = mix((struck_pipe(293.66, 1.9, .5), 0, 0), (struck_pipe(440, 1.7, .35), .0, -5), (struck_pipe(587.33, 1.6, .3), .07, -5))
    return room(mix((pipes, 0, -3), (low_string(73.42, 1.6, .04, 900), 0, -5), (low_string(146.83, 1.6, .06, 1200), 0, -8), (thump(.4, 130, 73.42, .35, .02, 5), 0, -2)), 'cellar', -14, .5)


@cue('round', -15)
def showdown(k):
    """Both have stayed: a stroke, then a roll that grows and is cut off. Silence belongs to the card."""
    n = count(1.75)
    roll = rec('es:rise-tension', 1.75, 3.5)
    roll = shaped(lp(fit(roll, n), 5200), (0, .35), (1.5, 1), (1.74, 1), (1.75, 0))
    low = shaped(low_string(73.42, 1.75, 1.6, 1500, 6), (0, 1), (1.72, 1), (1.75, 0))
    second = shaped(low_string(77.78, 1.75, 1.7, 1300, 4), (0, 0), (.8, .3), (1.72, 1), (1.75, 0))
    return limit(mix((room(big_drum(1.0, 1.2), 'cellar', -15, .1), 0, 0), (roll, 0, 0), (low, 0, 0), (second, 0, -4), secs=1.8), -1)


@cue('round', -16)
def reveal(k):
    """The hidden card is turned over, and the room answers."""
    return room(mix((flip(0), 0, 1), (big_drum(1.05, 1.5), .05, 0), (speed(rec('es:gate-metal', .47, 1.6), .8), .05, -8)), 'cellar', -15, .5)


@cue('round', -17)
def round_win(k):
    """Air again: a low D opens into a fifth and an octave."""
    x = mix((low_string(73.42, 2.0, .3, 900), 0, 0), (low_string(146.83, 1.9, .5, 1300), .08, -2), (low_string(220, 1.8, .6, 1500), .16, -3),
            (piano(293.66, 2.0), .3, -1), (piano(440, 1.7), .5, -4), (thump(.4, 120, 73.42, .36, .02, 5), 0, 0))
    return room(x, 'cellar', -14, .5)


@cue('round', -17)
def round_lose(k):
    """The floor goes: A, F, D, each lower and darker, and a long drop under them."""
    n = count(1.9)
    drop = lp(sat(tone(line([(0, 110), (1.9, 41)], n), n), 14), 900) * line([(0, 0), (.05, 1), (.9, .7), (1.9, 0)], n)
    steps = [(220, 0, 1900), (174.61, .28, 1700), (146.83, .58, 1500)]
    x = mix(*[(piano(f, 2.1 - at, d), at, 0) for f, at, d in steps], *[(piano(f / 2, 2.0 - at, d), at, -2) for f, at, d in steps],
            (low_string(77.78, 1.7, .7, 1100), .3, -7), (low_string(155.56, 1.6, .8, 1200), .4, -13), (drop, 0, -11))
    return room(x, 'cellar', -13, .5)


# ---------------------------------------------------------------- the end of a match

@cue('end', -13)
def dead_sting(k):
    """I am dead: a stroke, horns that fall apart, scraped iron, then nothing."""
    horns = mix((brass(73.42, 3.0, 1700, .04, 12, -5), 0, 0), (brass(77.78, 3.0, 1500, .04, 12, -7), 0, -2), (brass(103.83, 2.6, 1300, .05, 12, -9), 0, -5))
    scrape = shaped(lp(rec('es:swell-gong', 1.2, 5.6), 3800), (0, 0), (.25, 1), (4.4, 0))
    return limit(room(mix((big_drum(.85, 2.6), 0, 1), (horns, .02, -5), (scrape, .1, -7), (big_drum(.7, 2.0), 1.15, -7)), 'cellar', -13, 1.0), -1)


@cue('end', -15)
def win_sting(k):
    """I walk out: strings climb from D to a bright third that the match never had."""
    x = mix((low_string(73.42, 3.4, .5, 900), 0, 0), (low_string(110, 3.3, .7, 1100), .1, -2), (low_string(185, 2.9, .8, 1500), .5, -3), (low_string(293.66, 2.6, .8, 1800), .8, -5),
            (piano(146.83, 3.0), .02, 0), (piano(220, 2.8), .28, -1), (piano(369.99, 2.6), .56, -1), (piano(587.33, 2.4, 3400), .84, -3), (thump(.5, 120, 73.42, .45, .02, 6), 0, 0))
    return room(x, 'cellar', -13, .8)
