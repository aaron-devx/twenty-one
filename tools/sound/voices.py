"""Who says what, and how each of them sounds. Every line is an ordinary short sentence of our own."""
from dsp import *
from people import speak, breath_in, breath_out, gasp

# How the mood of a line changes any voice: pitch in semitones, melody, haste, air, a bent line.
MOODS = {
    'draw': dict(curve=[(0, .4), (.6, 0), (1, -1.5)]),
    'stay': dict(curve=[(0, .3), (.5, 0), (1, -1.8)], tempo=.97),
    'trump': dict(curve=[(0, 0), (.5, .8), (1, -1)], tempo=.96),
    'win': dict(curve=[(0, .8), (1, -1.5)], range_=1.15, tempo=.94),
    'lose': dict(pitch=-.6, range_=.75, breath=.12, tempo=.9, curve=[(0, .5), (1, -2)]),
    'scared': dict(pitch=3.4, range_=1.3, breath=.12, tempo=1.14, rough=.35),
}
ADDS = ('pitch', 'breath', 'rough')         # these add up; the others multiply


def in_mood(voice, line):
    out = dict(voice)
    for k, v in MOODS[line].items():
        out[k] = v if k == 'curve' else out.get(k, 0) + v if k in ADDS else out.get(k, 1) * v
    return out


# ---------------------------------------------------------------- me: close, low, dry

ME = ('rh', 'bdl', dict(pitch=-1.4, range_=.82, throat=.975, breath=.2, tilt=.25))


def close_up(x):
    x = peak(peak(peak(x, 165, .8, 3), 480, 1, -2.5), 3300, .9, 2.5)
    return room(sat(squash(x, -24, 3), 3), 'table', -27, .05)


def shiver(k):
    """No words, only air in and out too fast."""
    a = mix((gasp(0), 0, 0), (breath_out(1, 1.7), .36, -5), (breath_in(2, 1.9), .72, -6), (breath_out(3, 1.75), 1.02, -8))
    return ends(lp(a, 8000, 1), .002, .12)


ME_LINES = {
    'draw': ['Draw.', 'One more.', 'Give me another.'],
    'stay': ['I stay.', "I'll stay.", "I'm good."],
    'trump': ['Try this.', 'Now this.'],
    'win': ["That's mine.", 'Got you.'],
    'lose': ['Oh no.', 'Not good.'],
    'scared': ['No, no, no.', ''],            # '' is breath only: no subtitle
}


# ---------------------------------------------------------------- the rivals, across the table

def across(x, wet=-15, dull=7500):
    x = lp(hp(x, 120), dull, 1)
    return room(sat(squash(x, -22, 3), 4), 'room', wet, .18)


def in_a_box(x):
    """Spoken inside a mask."""
    x = peak(peak(lp(hp(x, 170), 3000, 2), 520, 2.5, 8), 1150, 3, 7)
    return room(sat(squash(x, -22, 3), 9), 'room', -15, .18)


FOES = [
    # name, engine, voice, shape, place, sex
    ('dry', 'fl', 'rms', dict(pitch=-1.2, range_=.85, throat=.98, breath=.1), across, 'm'),
    ('big', 'rh', 'alan', dict(pitch=-3.2, range_=.85, throat=.925, breath=.05, rough=.22, tempo=.95, tilt=.4), across, 'm'),
    ('old', 'fl', 'awb', dict(pitch=1.2, range_=1.15, throat=1.04, breath=.38, rough=.5, tempo=.86), across, 'm'),
    ('mask', 'rh', 'bdl', dict(pitch=-2.6, range_=.7, throat=.93, breath=.12, tempo=.92), in_a_box, 'm'),
    ('nurse', 'rh', 'slt', dict(pitch=-1, range_=.75, throat=1.0, breath=.16, tempo=.95), across, 'f'),
    ('widow', 'rh', 'clb', dict(pitch=-3, range_=.85, throat=.965, breath=.32, tempo=.9), across, 'f'),
]
FOE_LINES = {
    'dry': {'draw': ['Card.', 'One more.'], 'stay': ['I stay.', "That's enough."], 'trump': ['Look at this.', 'My trump.'], 'win': ['Too bad.', 'Mine.'],
            'lose': ['That is not possible.', 'You got lucky.'], 'scared': ['No, no, no!', 'Stop the machine!']},
    'big': {'draw': ['One more.', 'Give me a card.'], 'stay': ['Enough.', 'I stay.'], 'trump': ['Take this.', 'Now you see.'], 'win': ['You are done.', 'Too easy.'],
            'lose': ['Impossible.', 'Again.'], 'scared': ['Get it away!', 'No, no, no!']},
    'old': {'draw': ['One more card.', 'Another one.'], 'stay': ['I am staying.', 'No more for me.'], 'trump': ['An old trick.', 'Watch closely.'], 'win': ['Not today, my friend.', 'I win again.'],
            'lose': ['Oh dear.', 'I lost count.'], 'scared': ['Please, no!', 'Not like this!']},
    'mask': {'draw': ['Another.', 'Give me one.'], 'stay': ['Stay.', 'I stay.'], 'trump': ['Try this.', 'Surprise.'], 'win': ['You lose.', 'Good.'],
             'lose': ['Not fair.', 'That was luck.'], 'scared': ['No! Stop!', 'Turn it off!']},
    'nurse': {'draw': ['One more, please.', 'Next card.'], 'stay': ['I will stay.', 'That will do.'], 'trump': ['This may hurt.', 'Hold still.'], 'win': ['There we go.', 'What a pity.'],
              'lose': ['Excuse me?', 'How strange.'], 'scared': ['No! Please!', 'Turn it off!']},
    'widow': {'draw': ['Give me one.', 'Another card.'], 'stay': ['I am fine.', "I'll stay."], 'trump': ['A gift for you.', 'Look again.'], 'win': ['Good night.', 'So sorry.'],
              'lose': ['How rude.', 'Not again.'], 'scared': ['No, no!', 'Help me!']},
}


# ---------------------------------------------------------------- the televisions: an old loudspeaker

TV = ('rh', 'alan', dict(pitch=-1.4, range_=.9, tempo=.9, tilt=1.2))
TV_LINES = {
    'start': 'The game begins.', 'your_turn': 'Your turn.', 'wait': 'Wait.', 'hurry': 'Hurry up.', 'showdown': 'Showdown.',
    'you_win': 'You win.', 'you_lose': 'You lose.', 'you_are_dead': 'You are dead.', 'you_survived': 'You survived.',
}
# "win" and "lose" are hard to tell apart through a horn, so one of them rises and the other falls.
TV_MELODY = {
    'hurry': dict(pitch=.4, range_=1.1, tempo=.86, curve=[(0, 1), (.5, 0), (1, 1.5)]),
    'showdown': dict(tempo=.84),
    'you_win': dict(pitch=.4, range_=1.1, tempo=.84, curve=[(0, -.5), (.45, 2), (1, 1)]),
    'you_lose': dict(pitch=-1.8, curve=[(0, .6), (1, -1.8)]),
    'you_are_dead': dict(pitch=-2.4, tempo=.84, curve=[(0, .5), (1, -2)]),
}


LEAD = .085         # the click comes this long before the first word


def loudspeaker(x):
    """Switched on with a click, squeezed through a tin horn, slightly torn, with the room's metal behind it."""
    lead = LEAD
    n = count(len(x) / SR + lead + .1)
    voice = np.zeros(n)
    voice[count(lead):count(lead) + len(x)] = squash(x / np.abs(x).max(), -26, 5)
    horn = peak(peak(bp(voice, 320, 4400, 2), 1050, 1.6, 3), 2600, 1.6, 6)
    horn = sat(horn, 6.5)
    gate = 1 - .25 * (lp(np.abs(noise(n)), 9) > .268)                     # a loose wire
    horn *= lp(gate, 200, 1)
    line_hum = bp(sat(tone(100, n), 14), 300, 2600, 1) * .008 + bp(noise(n), 700, 4200) * .01
    out = (horn / np.abs(horn).max() + line_hum) * line([(0, 0), (.004, 1), (n / SR - .02, 1), (n / SR, 0)], n)
    click = bp(rec('es:switch-panel', .02, .08), 400, 5000)
    out = mix((out, 0, 0), (click / np.abs(click).max(), 0, -9), (click / np.abs(click).max(), n / SR - .02, -17))
    tin = np.zeros(count(.12))
    for ms, g in ((0, 1), (9.3, .15), (17.1, -.13), (26.7, .11), (38.9, -.08), (55.3, .07), (78, -.05)):
        tin[count(ms / 1000) - (ms > 0)] += g
    return room(signal.oaconvolve(out, tin), 'cellar', -23, .35)


# ---------------------------------------------------------------- everything, ready to cut

def groups(wanted):
    """Yields (file, who, voice number, [(line, words, sound)]) for the files asked for."""
    if 'me' in wanted:
        e, v, shape = ME
        yield 'me', 'me', 0, [(ln, text, close_up(speak(e, v, text, **in_mood(shape, ln)) if text else shiver(k)))
                              for ln, texts in ME_LINES.items() for k, text in enumerate(texts)]
    if 'speaker' in wanted:
        e, v, shape = TV
        yield 'speaker', 'tv', 0, [(ln, text, loudspeaker(speak(e, v, text, **{**shape, **TV_MELODY.get(ln, {})}))) for ln, text in TV_LINES.items()]
    for i, (name, e, v, shape, place, _) in enumerate(FOES):
        if 'foe_' + name in wanted:
            yield 'foe_' + name, 'foe', i, [(ln, text, place(speak(e, v, text, **in_mood(shape, ln)))) for ln, texts in FOE_LINES[name].items() for text in texts]


LEVEL = {'me': -20, 'foe': -21, 'tv': -19}
