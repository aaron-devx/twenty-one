"""Makes every file in snd/ from the two free sound packs and the speech engines, and writes the list of cuts into js/sound.js.
Run it through build.sh, which prepares Python. Optional arguments: names of files to make again (the rest is kept)."""
import json
import os
import re
import subprocess
import sys
import numpy as np
import dsp
import effects
import machines
import music
import people
import voices
from dsp import SR, count, db, to_db

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
SND = os.path.join(ROOT, 'snd')
ENGINE = os.path.join(ROOT, 'js', 'sound.js')
NOTES = os.path.join(HERE, 'cuts.json')         # what was made last time, so that one file can be made again alone

# Every sprite starts with one sharp click. Decoders put a different silence before an mp3; js looks for the click
# and knows where everything is. The click itself is never played.
PIP_AT, FIRST, GAP = .02, .075, .06
TOP = -1.5                      # no cue goes above this at its own level, dBFS
# kilobits per second: more for crisp things, less for dark ones
BITS = dict(ui=80, cards=88, time=72, versus=72, tv=72, trump=72, round=64, end=64, people=56, saw=64, chair=72, water=56, room=64, notes=64,
            saw_idle=40, saw_rev=64, chair_hum=40, water_run=56, tv_hum=48, air=40, under=40, drone=48, string=56, drums=72, me=48, speaker=48)
FOE_BITS = 44


def encode(x, name):
    path = os.path.join(SND, name + '.mp3')
    cmd = ['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-abr', '1', '-b:a', '%dk' % BITS.get(name, FOE_BITS), '-map_metadata', '-1', '-id3v2_version', '0', path]
    subprocess.run(cmd, input=x.astype(np.float32).tobytes(), check=True)
    return os.path.getsize(path)


def trimmed(x):
    """Cut the inaudible end of a tail."""
    a = np.abs(x)
    last = np.nonzero(a > a.max() * db(-56))[0][-1]
    return dsp.ends(x[:min(len(x), last + count(.03))], .0005, min(.06, len(x) / SR / 5))


def levelled(x, lufs, how):
    """The sound at its own loudness, with its peaks held under TOP."""
    y = dsp.at_level(x, lufs, how)
    for _ in range(3):
        if to_db(np.abs(y).max()) <= TOP + .01:
            break
        y = dsp.limit(y, TOP)
        y = dsp.at_level(y, lufs, how)
    return np.clip(y, -db(TOP + .3), db(TOP + .3))


def sprite(name, cuts):
    """cuts: [(label, sound at its own level)]. Each is stored as loud as it fits; js turns it down again."""
    head = np.zeros(count(FIRST))
    head[count(PIP_AT)] = .9
    out, at, rows = [head], len(head), []
    for label, x in cuts:
        up = db(-2) / np.abs(x).max()
        out += [x * up, np.zeros(count(GAP))]
        rows.append((label, round(at / SR, 4), round(len(x) / SR, 4), round(1 / up, 4)))
        at += len(x) + count(GAP)
    return rows, encode(np.concatenate(out), name)


def endless(name, x, lufs):
    """One period with a bit of the neighbours on both sides, so that any starting point loops cleanly."""
    x = dsp.at_level(x, lufs, 'whole') if dsp.loud(np.tile(x, 2), 'whole') > -60 else x
    up = db(-2) / np.abs(x).max()
    m = count(.12)
    size = encode(np.concatenate([x[-m:], x, x[:m]]) * up, name)
    return dict(secs=len(x) / SR, gain=round(1 / up, 4)), size


def make_cues(book, only):
    files = {}
    for name, c in book.CUES.items():
        files.setdefault(c['file'], []).append((name, c))
    for file, cues in files.items():
        if only and file not in only:
            continue
        cuts, holds = [], {}
        for name, c in cues:
            for k in range(c['takes']):
                dsp.reseed(sum(map(ord, name)) * 7 + k)
                x = levelled(trimmed(c['make'](k)), c['lufs'], c['how'])
                assert np.isfinite(x).all(), name
                cuts.append(((name, k), x))
            if c.get('hold'):
                holds[name] = c['hold']
        rows, size = sprite(file, cuts)
        yield file, size, dict(kind='cues', holds=holds, rows=rows)


def make_all(only):
    done = {}

    def keep(file, size, what):
        what['from'] = sorted(dsp.used)
        what['size'] = size
        done[file] = what
        dsp.used.clear()
        print('%-10s %6.1f KB' % (file, size / 1024), flush=True)

    os.makedirs(SND, exist_ok=True)
    dsp.used.clear()
    for book in (effects, people, machines, music):
        for file, size, what in make_cues(book, only):
            keep(file, size, what)
    for book in (machines, music):
        for name, c in book.LOOPS.items():
            if only and name not in only:
                continue
            dsp.reseed(sum(map(ord, name)))
            row, size = endless(name, c['make'](), c['lufs'])
            keep(name, size, dict(kind='loop', row=row))
    if not only or 'drums' in only:
        dsp.reseed(3)
        x = music.versus_parts()
        rows, size = sprite('drums', [(('_versus', 0), x * db(-16 - dsp.loud(x[count(4.5):])))])
        keep('drums', size, dict(kind='cues', holds={'_versus': (music.VERSUS_RISE + .42, music.VERSUS_RISE + .42 + music.VERSUS_HOLD)}, rows=rows))
    wanted = [f for f in ['me', 'speaker'] + ['foe_' + v[0] for v in voices.FOES] if not only or f in only]
    if wanted:
        for file, who, i, takes in voices.groups(wanted):
            cuts = [((line, text), levelled(trimmed(x), voices.LEVEL[who], 'whole')) for line, text, x in takes]
            rows, size = sprite(file, cuts)
            keep(file, size, dict(kind='voice', who=who, index=i, rows=rows))
    return done


# ---------------------------------------------------------------- the list in js/sound.js

def num(x):
    s = ('%.3f' % x).rstrip('0').rstrip('.')
    return s[1:] if s.startswith('0.') else s


def table(done):
    lines = ['  // name: [file, [start, seconds, gain] for each take]. Names with a _ are for this file only.']
    lines.append('  const CUTS = {')
    holds = []
    for file, d in done.items():
        if d['kind'] != 'cues':
            continue
        byname = {}
        for (name, _), at, secs, gain in d['rows']:
            byname.setdefault(name, []).append('[%s, %s, %s]' % (num(at), num(secs), num(gain)))
        for name, takes in byname.items():
            lines.append("    %s: ['%s', %s]," % (name, file, ', '.join(takes)))
        holds += ['%s: [%s]' % (n, ', '.join(map(num, h))) for n, h in d['holds'].items()]
    lines[-1] = lines[-1].rstrip(',')
    lines += ['  };', '  // where a cue may be made longer or shorter: from, to, and the second its action is over', '  const HOLD = { %s };' % ', '.join(holds), '  // endless files: seconds of one turn, gain']
    loops = ['%s: [%s, %s]' % (f, num(d['row']['secs']), num(d['row']['gain'])) for f, d in done.items() if d['kind'] == 'loop']
    lines.append('  const LOOPS = { %s };' % ', '.join(loops))
    lines.append('  // spoken lines: [start, seconds, gain, words]')
    lines.append('  const LINES = {')
    for file, d in done.items():
        if d['kind'] != 'voice':
            continue
        byline = {}
        for (line, text), at, secs, gain in d['rows']:
            byline.setdefault(line, []).append('[%s, %s, %s, %s]' % (num(at), num(secs), num(gain), json.dumps(text)))
        lines.append('    %s: {' % file)
        lines += ['      %s: [%s],' % (line, ', '.join(t)) for line, t in byline.items()]
        lines[-1] = lines[-1].rstrip(',')
        lines.append('    },')
    lines[-1] = '    }'
    lines.append('  };')
    lines.append('  const FOES = [%s];' % ', '.join("['foe_%s', '%s']" % (v[0], v[5]) for v in voices.FOES))
    return '\n'.join(lines)


def write_table(done):
    if not os.path.exists(ENGINE):
        return print('js/sound.js is not there yet; the list is in cuts.json')
    src = open(ENGINE, encoding='utf-8').read()
    a, b = '  /* --- list of cuts, written by tools/sound/build.py --- */\n', '  /* --- end of the list --- */\n'
    i, j = src.index(a) + len(a), src.index(b)
    open(ENGINE, 'w', encoding='utf-8').write(src[:i] + table(done) + '\n' + src[j:])


# ---------------------------------------------------------------- credits

def recordings():
    """Reads the credits out of earshot's data as text; nothing in the pack is run."""
    text = open('/tmp/npmx/es/package/dist/index.js', encoding='utf-8').read()

    def plain(s):
        inner = s[1:-1].replace('"', '\\"') if s[0] == "'" else s[1:-1]          # titles with quotes in them stand in single ones
        return json.loads('"' + re.sub(r'\\x([0-9A-Fa-f]{2})', r'\\u00\1', inner) + '"')
    words = r"""("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')"""
    who = [tuple(map(plain, m)) for m in re.findall(r'\{ author: %s, work: %s, license: %s, url: %s' % ((words,) * 4), text)]
    assert len(who) == text.count('{ author: '), 'a credit was missed, and the sounds point to them by number'
    by = {}
    for m in re.finditer(r'^\s*(\["[^\n]*\]),?$', text, re.M):
        try:
            row = json.loads(m.group(1))
            by[row[5][:-4]] = [who[i] for i in row[7]]
        except (ValueError, IndexError, TypeError):
            pass
    return by


def write_credits(done):
    by = recordings()
    licence = open('/tmp/npmx/es/package/files/LICENSE-EARSHOT.md', encoding='utf-8').read()
    out = ['SOUND CREDITS', '', 'Every file here was cut, mixed and changed for this game by tools/sound/build.sh.', '',
           'WHERE THE SOUNDS COME FROM', '',
           '1. SFX Kit by Wyzowl, https://github.com/wyzowl/sfx-kit (packed as @fastmotion/sfx). CC0 1.0: no credit needed, given with thanks.',
           '2. earshot by Leon Lin, https://github.com/Leonxlnx/earshot (packed as @storytype/sounds-earshot). MIT, notice below.',
           '   Some of its sounds were made from public domain recordings; the people who recorded the ones used here are listed below.',
           '3. Voices: spoken by RHVoice by Olga Yakovleva (voices bdl, alan, slt, clb; LGPL 2.1 or later) and by flite of Carnegie Mellon University',
           '   (voices rms, awb; free to use), then reshaped with the WORLD vocoder. Nobody real is imitated. The lines were written for this game.',
           '4. Electricity, hums, drones and strings were made by code in tools/sound; the files made by nothing else are marked below.',
           '5. The music was written for this game. js/sound.js plays it from the single notes in notes.mp3, drums.mp3, drone.mp3 and string.mp3.', '',
           'WHAT EACH FILE IS MADE OF', '']
    used = set()
    for file, d in sorted(done.items()):
        src = d['from']
        used |= {s[3:] for s in src if s.startswith('es:')}
        kit, ear = [s[3:].split('/')[-1] for s in src if s.startswith('fm:')], [s[3:] for s in src if s.startswith('es:')]
        bits = (['speech engines'] if d['kind'] == 'voice' else []) + (['SFX Kit: ' + ', '.join(kit)] if kit else []) + (['earshot: ' + ', '.join(ear)] if ear else [])
        out.append('%s.mp3: %s' % (file, '; '.join(bits) if bits else 'made by code only'))
    out += ['', 'RECORDINGS BEHIND THE EARSHOT SOUNDS USED HERE', '']
    people_ = {}
    for name in sorted(used):
        for author, work, lic, url in by.get(name, []):
            people_.setdefault((author, work, lic, url), []).append(name)
    out += ['"%s" by %s, %s, %s (in: %s)' % (w, a, lic, url, ', '.join(names)) for (a, w, lic, url), names in sorted(people_.items(), key=lambda kv: kv[0][0].lower())]
    out += ['', 'LICENCE OF EARSHOT', '', licence[licence.index('MIT License'):].strip(), '']
    open(os.path.join(SND, 'CREDITS.txt'), 'w', encoding='utf-8').write('\n'.join(out))


def main():
    only = sys.argv[1:]
    old = json.load(open(NOTES)) if only and os.path.exists(NOTES) else {}
    done = make_all(only)
    done = {**old, **json.loads(json.dumps(done))}
    json.dump(done, open(NOTES, 'w'), indent=0)
    write_table(done)
    write_credits(done)
    total = sum(os.path.getsize(os.path.join(SND, f)) for f in os.listdir(SND) if f.endswith('.mp3'))
    print('%d files, %.2f MB' % (len([f for f in os.listdir(SND) if f.endswith('.mp3')]), total / 1048576))


main()
