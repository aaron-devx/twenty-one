// Plays everything the game can ask for through the real engine in headless Chrome and measures what comes out.
// Usage: node tools/sound/check.js [part ...]     parts: files cues loops voices music crowd loud padding missing live (default: all)
// Loudness is ffmpeg's ebur128. SAVE=<dir> keeps the renders as wav files.
const fs = require('fs'), path = require('path');
const { spawnSync } = require('child_process');
const { open } = require('../shot.js');
const RATE = 44100, ROOT = path.resolve(__dirname, '../..'), SND = path.join(ROOT, 'snd'), SAVE = process.env.SAVE;

// What each thing should measure in the game (LUFS, sliders at their middle), and how far off it may be.
const TARGET = {
  tap: -30, hover: -37, back: -30, buy: -21, equip: -24, deny: -24, coin: -25, rank_up: -19,
  deal: -24, flip: -23, draw: -21, stay: -21, ask: -31, flap: -29, turn: -23, wait: -28, tick: -30, hurry: -18, late: -15,
  vs_in: -15, vs_pose: -18, flash: -15, begin: -13, tv_on: -21, tv_change: -25, tv_lose: -16, tv_win: -19, tv_dead: -17,
  trump_open: -25, trump_close: -27, trump_pick: -29, trump_play: -16, trump_get: -23, trump_break: -17, trump_fail: -22,
  goal: -18, bet_up: -19, bet_down: -21, bless: -20, over: -16, exact: -18, showdown: -15, reveal: -16, round_win: -17, round_lose: -17,
  dead_sting: -13, win_sting: -15, gasp: -23, pant: -24, hurt: -19, scream: -16, sigh: -25, laugh: -21,
  saw_start: -14, saw_move: -20, saw_cut: -12, saw_stop: -18, chair_charge: -19, chair_arc: -19, chair_zap: -13, chair_die: -18,
  box_down: -18, water_valve: -20, water_pour: -19, water_drain: -19, drown: -15, clank: -20, winch: -20, lights_out: -15,
  'loop saw_idle': -36, 'loop saw_rev': -22, 'loop chair_hum': -33, 'loop water_run': -25, 'loop tv_hum': -40, 'bed room': -41, 'bed menu': -46,
  me: -20, foe: -21, tv: -19,
  title: -30, 'duel 0': -31, 'duel 1': -29, 'duel 2': -27, 'duel 3': -25, punish: -26, won: -27
};
const SLACK = 1.6;

let page, bad = 0;
const rows = [];

function report(name, r, notes) {
  rows.push([name, r]);
  bad += notes.length;
  const n = (x, d = 1) => x === undefined || x === null ? '' : x.toFixed(d);
  console.log(name.padEnd(22) + n(r.secs, 2).padStart(6) + ' s' + n(r.lufs).padStart(8) + ' LUFS' + n(r.peak).padStart(7) + ' dBFS' + (r.onset === undefined ? '' : n(r.onset, 0).padStart(5) + ' ms') + (r.nodes ? String(r.nodes).padStart(5) + ' nodes' : '') + (notes.length ? '   <-- ' + notes.join('; ') : ''));
}

// --- measuring ---

function ebur128(pcm) {
  const out = spawnSync('ffmpeg', ['-v', 'info', '-nostats', '-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', '-', '-af', 'ebur128=peak=sample', '-f', 'null', '-'], { input: pcm, maxBuffer: 1 << 28 }).stderr.toString();
  const moments = [...out.matchAll(/ M:\s*(-?[\d.]+|nan|-inf)/g)].map(m => +m[1]).filter(isFinite);
  const whole = /Integrated loudness:\s*I:\s*(-?[\d.]+|-inf)/.exec(out);
  return { most: Math.max(-99, ...moments), whole: whole ? +whole[1] : -99, moments };
}

// Where the sound begins and ends, its peak, and how loud its very last moment still is.
function look(f) {
  const n = f.length / 2;
  let peak = 0, broken = 0;
  for (let i = 0; i < f.length; i++) { const a = Math.abs(f[i]); if (a !== a || a === Infinity) broken++; else if (a > peak) peak = a; }
  const at = (i, k) => Math.max(Math.abs(f[i * 2]), Math.abs(f[i * 2 + 1])) > peak * k;
  let a = 0, b = n - 1;
  while (a < n && !at(a, .01)) a++;
  while (b > 0 && !at(b, .0005)) b--;
  let tail = 0;
  for (let i = Math.max(0, b - 90); i <= b; i++) tail = Math.max(tail, Math.abs(f[i * 2]));
  return { peak: 20 * Math.log10(peak + 1e-9), first: a / RATE, end: b / RATE, tail: 20 * Math.log10((tail + 1e-9) / (peak + 1e-9)), broken };
}

async function render(name, secs, calls, o = {}) {
  const r = await page.evaluate(([s, c, p]) => render(s, c, p), [secs, calls, o]);
  const pcm = Buffer.from(r.pcm, 'base64'), f = new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.length));
  if (SAVE) {
    fs.mkdirSync(SAVE, { recursive: true });
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', '-', path.join(SAVE, name.replace(/\W+/g, '_') + '.wav')], { input: pcm });
  }
  return { ...r, pcm, f, ...look(f) };
}

function problems(r) {
  const notes = [];
  if (r.problem) notes.push('threw: ' + r.problem.split('\n')[0]);
  if (r.broken) notes.push(r.broken + ' broken samples');
  if (r.peak > -.2) notes.push('clips');
  return notes;
}

// Every name that docs/ARCHITECTURE.md lists must be there.
function missingNames(names) {
  const plan = fs.readFileSync(path.join(ROOT, 'docs/ARCHITECTURE.md'), 'utf8');
  const after = (label, end) => (new RegExp('^' + label + ' (.*)$', 'm').exec(plan) || ['', ''])[1].split(end)[0].match(/[a-z]\w*/g) || [];
  const voices = after('Voice lines: me/foe:', ' ; '), tv = (/tv \(an old loudspeaker\): (.*)$/m.exec(plan) || ['', ''])[1].match(/\w+/g) || [];
  return [...after('One-shots:', '\n').filter(n => !names.play.includes(n)), ...after('Loops:', '\n').filter(n => !names.loop.includes(n)),
    ...after('Music:', '(').filter(n => !names.music.includes(n)), ...voices.filter(n => !names.say.me.includes(n) || !names.say.foe.includes(n)), ...tv.filter(n => !names.say.tv.includes(n))];
}

const off = (name, lufs) => name in TARGET && Math.abs(lufs - TARGET[name]) > (name in { me: 1, foe: 1, tv: 1 } ? 2.2 : SLACK) ? ['should be ' + TARGET[name]] : [];

// --- the parts ---

const parts = {
  async files() {
    const list = fs.readdirSync(SND).filter(f => f.endsWith('.mp3')), size = list.reduce((s, f) => s + fs.statSync(path.join(SND, f)).size, 0);
    const notes = [];
    if (size > 2.5e6) notes.push('too large');
    if (list.length > 70) notes.push('too many');
    if (!fs.existsSync(path.join(SND, 'CREDITS.txt'))) notes.push('no credits');
    console.log(list.length + ' files, ' + size + ' bytes' + (notes.length ? '   <-- ' + notes.join('; ') : ''));
    bad += notes.length;
    const lost = missingNames(await page.evaluate(() => S.names));
    console.log('names in docs/ARCHITECTURE.md that the engine does not know: ' + (lost.join(' ') || 'none'));
    bad += lost.length;
  },

  // Every take of every cue, alone.
  async cues() {
    const names = await page.evaluate(() => S.names.play.map(name => [name, takes(name)]));
    for (const [name, n] of names) {
      const one = [];
      for (let k = 0; k < n; k++) {
        const r = await render(name + '_' + k, 6, [[.5, `Math.random = () => ${(k + .5) / n}; S.play('${name}')`]]);
        const m = ebur128(r.pcm), notes = problems(r), onset = (r.first - .5) * 1000;
        if (onset > 22) notes.push('late');                                    // 15 ms, and 6 for the limiter's look ahead
        if (r.tail > -30 && r.end < 5.9) notes.push('ends hard ' + r.tail.toFixed(0) + ' dB');
        one.push({ secs: r.end - .5, lufs: m.most, peak: r.peak, onset, notes });
      }
      const mean = k => one.reduce((s, r) => s + r[k], 0) / n;
      report(name + (n > 1 ? ' x' + n : ''), { secs: mean('secs'), lufs: mean('lufs'), peak: Math.max(...one.map(r => r.peak)), onset: Math.max(...one.map(r => r.onset)) },
        [...new Set(one.flatMap(r => r.notes)), ...off(name, mean('lufs'))]);
    }
  },

  // Loops: loudness, and whether the join can be heard.
  async loops() {
    const names = await page.evaluate(() => S.names.loop.map(name => [name, turn(name)]));
    for (const [name, t] of names) {
      const r = await render('loop_' + name, t * 2 + 2.5, [[0, `S.loop('${name}', true, { fade: .05 })`]]);
      const m = ebur128(r.pcm.subarray(RATE * 8)), notes = problems(r);
      report('loop ' + name, { secs: t, lufs: m.whole, peak: r.peak }, notes.concat(off('loop ' + name, m.whole)));
    }
    const joins = await page.evaluate(() => Object.keys(lists.LOOPS).map(name => [name, join(name)]));
    console.log('step at the join against the usual ones: ' + joins.map(([name, k]) => name + ' ' + k.toFixed(2) + (k > 2 ? ' <--' : '')).join(', '));
    bad += joins.filter(j => j[1] > 2).length;
    for (const name of ['room', 'menu']) {
      const r = await render('bed_' + name, 60, [[0, `S.bed('${name}')`]], { dt: .05 }), m = ebur128(r.pcm.subarray(RATE * 8 * 5));
      report('bed ' + name, { secs: 60, lufs: m.whole, peak: r.peak, nodes: r.nodes }, problems(r).concat(off('bed ' + name, m.whole)));
    }
  },

  async voices() {
    const names = await page.evaluate(() => S.names.say), foes = await page.evaluate(() => lists.FOES.map(f => f[0]));
    for (const [who, voice] of [['me', null], ['tv', null], ...foes.map((_, i) => ['foe', i])]) {
      if (voice !== null) await page.evaluate(i => { S.voiceOf(i); return filesHere(); }, voice);
      for (const what of names[who]) {
        const said = await page.evaluate(([w, f, l]) => words(w, f, l), [who, voice, what]), all = [];
        for (let k = 0; k < said.length; k++) {
          const r = await render([who, voice === null ? '' : foes[voice], what, k].join('_'), 4, [[.5, `Math.random = () => ${(k + .5) / said.length}; S.say('${who}', '${what}')`]]), m = ebur128(r.pcm.subarray(RATE * 8 * .5 | 0));
          all.push({ secs: r.end - .5, lufs: m.whole, peak: r.peak, onset: (r.first - .5) * 1000, notes: problems(r) });
        }
        const mean = k => all.reduce((s, r) => s + r[k], 0) / all.length;
        report((voice === null ? who : foes[voice]) + ' ' + what, { secs: mean('secs'), lufs: mean('lufs'), peak: Math.max(...all.map(r => r.peak)), onset: Math.max(...all.map(r => r.onset)) }, all.flatMap(r => r.notes).concat(off(who, mean('lufs'))));
        console.log('    ' + said.map(s => JSON.stringify(s)).join(' '));
      }
    }
  },

  async music() {
    const pieces = [['title', 100], ['duel 0', 72], ['duel 1', 72], ['duel 2', 72], ['duel 3', 72], ['punish', 36], ['won', 45], ['dead', 40], ['versus', 8]];
    for (const [what, secs] of pieces) {
      const [name, layer] = what.split(' ');
      const r = await render('music_' + what, secs, [[0, `S.layer(${layer || 0}); S.music('${name}')`]], { dt: .05 }), m = ebur128(r.pcm);
      report(what, { secs, lufs: m.whole, peak: r.peak, nodes: r.nodes }, problems(r).concat(off(what, m.whole)));
      if (name !== 'versus' && name !== 'dead') continue;
      console.log('    every second: ' + m.moments.filter((_, i) => i % 10 === 9).map(x => x.toFixed(0)).join(' '));
    }
    const calls = [[0, "S.layer(0); S.music('duel')"], [8, 'S.layer(1)'], [16, 'S.layer(2)'], [24, 'S.layer(3)'], [32, 'S.layer(1)'], [40, 'S.layer(0)']];
    const r = await render('music_layers', 48, calls, { dt: .05 }), m = ebur128(r.pcm);
    report('layers up and down', { secs: 48, lufs: m.whole, peak: r.peak, nodes: r.nodes }, problems(r));
    console.log('    every second: ' + m.moments.filter((_, i) => i % 10 === 9).map(x => x.toFixed(0)).join(' '));
  },

  // Forty calls in a second must not pile up, and the quiet moments of a match must stay light.
  async crowd() {
    const names = await page.evaluate(() => S.names.play);
    let worst = 0, most = 0;
    for (const name of names) {
      const alone = ebur128((await render('one', 3, [[.5, `S.play('${name}')`]])).pcm).most;
      const r = await render('crowd_' + name, 3, Array.from({ length: 40 }, (_, i) => [.5 + i / 40, `S.play('${name}')`]), { dt: 1 / 40 }), m = ebur128(r.pcm).most, notes = problems(r);
      worst = Math.max(worst, m - alone);
      most = Math.max(most, r.live);
      if (r.live > 9) notes.push(r.live + ' at once');
      if (m - alone > 9.5) notes.push('+' + (m - alone).toFixed(1) + ' dB');
      if (notes.length) report('40 x ' + name, { secs: 1, lufs: m, peak: r.peak }, notes);
    }
    console.log('40 calls in a second: at most ' + most + ' playing, at most ' + worst.toFixed(1) + ' dB louder than one');
    const quiet = await render('quiet', 66, [[0, "S.bed('room'); S.layer(0); S.music('duel'); S.fear(.3)"]], { dt: .05, watch: true }), nodes = quiet.states.slice(200).map(s => s[1]).sort((a, b) => a - b);
    report('quiet match', { secs: 66, lufs: ebur128(quiet.pcm).whole, peak: quiet.peak, nodes: quiet.nodes }, problems(quiet).concat(nodes[nodes.length >> 1] > 40 ? ['too many nodes'] : []));
    console.log('    nodes: usually ' + nodes[nodes.length >> 1] + ', at most ' + nodes[nodes.length - 1]);
  },

  // The worst moment: everything at once, with the sliders in the middle and at the top.
  async loud() {
    const calls = [[0, "S.bed('room'); S.layer(3); S.music('duel'); S.fear(1)"], [3, "S.loop('saw_idle', true); S.loop('saw_rev', true, { v: 1.4 }); S.loop('chair_hum', true)"],
      [5, "S.play('saw_cut'); S.play('scream'); S.play('chair_zap'); S.say('me', 'scared'); S.say('foe', 'win'); S.play('dead_sting')"], [6, "S.say('tv', 'you_are_dead'); S.play('late'); S.play('begin')"], [7, "S.play('flash'); S.play('drown'); S.play('tv_lose')"]];
    for (const [name, sliders] of [['all at once', '{ sound: .8, music: .6, voice: .8 }'], ['the same, sliders up', '{ sound: 1, music: 1, voice: 1 }']]) {
      const r = await render(name, 11, [[0, `S.volume(${sliders})`], ...calls]), m = ebur128(r.pcm);
      report(name, { secs: 11, lufs: m.most, peak: r.peak, nodes: r.nodes }, problems(r));
    }
    await page.evaluate(() => S.volume({ sound: .8, music: .6, voice: .8 }));
  },

  // Safari keeps the silence that an mp3 begins with. The engine must find its cuts there too, and loops must still close.
  async padding(h) {
    const names = ['tap', 'deal', 'begin', 'win_sting', 'pant', 'drown', 'clank', 'saw_stop', 'chair_die', 'trump_play'];
    const measure = async () => {
      const list = [];
      for (const name of names) list.push(await render('padding', 5, [[.5, `Math.random = () => .4; S.play('${name}')`]]));
      return list;
    };
    const fresh = () => page.goto(h.url('tools/sound/check.html'));          // the engine remembers its last takes, so both begin on a new page
    await fresh();
    const usual = await measure();
    await fresh();
    await page.evaluate(() => lateDecoder(2257));
    const late = await measure(), shifts = await page.evaluate(() => [lists.shelf.ui.shift * 44100, Math.max(...Object.keys(lists.LOOPS).map(join))]);
    const wrong = names.filter((_, i) => Math.abs(usual[i].first - late[i].first) > .001 || Math.abs(usual[i].end - late[i].end) > .01 || Math.abs(usual[i].peak - late[i].peak) > .3);
    console.log('decoder 2257 samples late: found ' + shifts[0].toFixed(0) + ', worst join ' + shifts[1].toFixed(2) + ', cues that moved: ' + (wrong.join(' ') || 'none'));
    bad += wrong.length + (shifts[1] > 2 ? 1 : 0);
    await fresh();
  },

  // No file at all: nothing may throw, short cues get their stand-ins.
  async missing(h) {
    await page.route('**/snd/*.mp3', r => r.abort());
    await page.goto(h.url('tools/sound/check.html'));
    const names = await page.evaluate(() => S.names), calls = [[0, "S.bed('room'); S.fear(1); S.under(.5); S.music('duel'); S.layer(3)"]];
    names.play.forEach((name, i) => calls.push([.2 + i * .1, `S.play('${name}', { far: ${i % 2}, pan: .3, n: 3, secs: ${i % 3} })`]));
    names.loop.forEach((name, i) => calls.push([1 + i, `S.loop('${name}', true, { v: .5 })`], [2 + i, `S.loop('${name}', false)`]));
    names.music.forEach((name, i) => calls.push([3 + i, `S.music('${name}')`]));
    calls.push([4, "for (const w in S.names.say) for (const l of S.names.say[w]) if (!S.say(w, l)) throw new Error('no words')"]);
    calls.push([5, "S.play('nothing'); S.play(); S.loop('nothing', true); S.play('deal', { v: NaN, pan: 'x', rate: null, n: Infinity }); S.voiceOf('nobody'); S.voiceOf(NaN); S.voiceOf(); S.volume(); S.volume({ sound: 'x' }); S.music('x'); S.bed(3); S.fear('a'); S.layer(99); S.stop()"]);
    const r = await render('missing', 9, calls), m = ebur128(r.pcm);
    report('without any file', { secs: 9, lufs: m.whole, peak: r.peak, nodes: r.nodes }, problems(r).concat(m.whole < -60 ? ['silent'] : []));
    await page.unroute('**/snd/*.mp3');
    await page.goto(h.url('tools/sound/check.html'));
  },

  // In a real, running context: does it start, and does tick() leave garbage behind?
  async live(h) {
    await page.goto(h.url('tools/sound/check.html'));
    const before = await page.evaluate(() => { S.play('tap'); S.say('me', 'draw'); S.bed('room'); S.music('duel'); S.start(); return S.play('tap'); });
    await page.waitForFunction(() => S.state().running && !S.state().waiting, null, { timeout: 20000 });
    const s = await page.evaluate(async () => {
      for (let i = 0; i < 60; i++) { S.tick(1 / 60); await sleep(16); }
      return S.state();
    });
    const cdp = await page.context().newCDPSession(page);
    await page.evaluate(() => { S.music(null); S.bed(null); S.loop('saw_idle', true); });
    const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); return (await cdp.send('Runtime.getHeapUsage')).usedSize; };
    await page.evaluate(async () => { for (let i = 0; i < 200; i++) { S.tick(1 / 60); await sleep(5); } });
    // bytes per frame, against the same loop without the engine
    const frames = work => page.evaluate(async code => {
      const run = new Function('S', code), m = performance.memory.usedJSHeapSize;
      for (let i = 0; i < 240; i++) { run(S); await sleep(8); }
      return (performance.memory.usedJSHeapSize - m) / 240;
    }, work);
    const idle = await frames(''), a = await heap(), dirt = await frames("S.loop('saw_idle', true, S.o = S.o || { v: 1 }); S.tick(1 / 60)") - idle, b = await heap();
    const notes = [];
    if (s.problem) notes.push(String(s.problem));
    if (!s.running || s.music !== 'duel') notes.push('did not start');
    if (b - a > 200000) notes.push('keeps ' + (b - a) + ' bytes');
    console.log('real context: running, first tap ' + before.toFixed(2) + ' s, ' + s.loaded.length + ' files, ' + s.nodes + ' nodes; a frame makes ' + dirt.toFixed(0) + ' bytes of garbage, 240 frames keep ' + (b - a) + (notes.length ? '   <-- ' + notes.join('; ') : ''));
    bad += notes.length;
  }
};

(async () => {
  const wanted = process.argv.slice(2), h = await open({ size: { width: 400, height: 300 }, args: ['--enable-precise-memory-info'] });
  page = h.page;
  try {
    await page.goto(h.url('tools/sound/check.html'));
    for (const name of wanted.length ? wanted : Object.keys(parts)) {
      console.log('\n--- ' + name);
      await parts[name](h);
    }
  } catch (e) {
    bad++;
    console.log('the check itself failed: ' + e.stack);
  }
  const errors = h.errors.filter(e => !/ERR_FAILED/.test(e));
  if (errors.length) console.log('page errors:\n' + errors.join('\n'));
  await h.close();
  console.log(bad + errors.length ? '\n' + (bad + errors.length) + ' things to look at' : '\nall good');
  process.exitCode = bad + errors.length ? 1 : 0;
})();
