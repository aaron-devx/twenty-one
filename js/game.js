/* Twenty-One: the running order. Menu, the photographs, the duel move by move, the punishment, and what comes after. */
(function (root) {
  const LL = root.LL = root.LL || {};
  const R = LL.Rules, D = LL.Ladder, C = LL.Clock, Room = LL.Room, U = LL.UI, Snd = LL.Sound, TV = LL.TV, Count = LL.Count, Cards = LL.Cards, Intro = LL.Intro, Look = LL.Look;
  const G = LL.Game = {}, TURN = 30, HURRY = 10, snd = (n, o) => Snd.play(n, o), chance = k => Math.random() < k;
  let token = 0, cur = null, leap = null;                       // cur: the duel on screen. leap: cuts the photographs short

  function strip() { if (Room.machine) Room.machine.dispose(); Room.machine = null; Cards.clear(); Intro.clear(); }
  function stop() { token++; cur = null; leap = null; C.held = false; C.clear(); C.rate = 1; U.cancel(); }

  G.home = () => {
    stop(); if (Room.ready) { strip(); Room.setMode('menu'); if (!Room.rival || Room.rival.lookId !== 'dealer') Room.seat('dealer', 0); Room.rival.snap('stare'); Room.rival.look(-.32, -.06); Room.rival.face('calm'); Room.rival.fear = 0; Room.fade(0, .7); }
    Cards.prepare([D.load().skin]); Count.set([7, 7], [0, 0], 0, true); TV.say(['TWENTY', 'ONE']); Snd.fear(0); Snd.under(0); Snd.layer(0); Snd.music('title'); Snd.bed('menu');
    U.show('menu'); G.menu();
  };
  G.menu = () => {
    const held = D.heldMatch(), app = LL.App, more = app && app.canInstall() ? [['Install', app.install]] : [];
    U.menu([held ? ['Resume', G.resume] : ['Play', G.ranked], ['Practice', () => U.book('Practice')], ['Skins', () => U.book('Skins')], ['Leaderboard', () => U.book('Leaderboard')], ['Trump cards', () => U.book('Trump cards')], ['Settings', () => U.book('Settings')], ...more]);
  };
  // A different machine every time, not the last one again.
  function nextMachine() { const d = D.load(), list = LL.Machines.kinds.filter(k => k !== d.machine), kind = list[Math.floor(Math.random() * list.length)]; d.machine = kind; D.save(); return kind; }
  G.ranked = () => begin(() => duel({ ranked: true, rival: D.findRival() }));
  G.practice = (name, kind) => begin(() => duel({ rival: LL.rivalByName(name), kind, again: () => G.practice(name, kind) }));
  G.resume = () => { const m = D.heldMatch(); if (!m) return G.home(); begin(() => duel({ ranked: true, rival: LL.RIVALS[m.rival], s: m.s })); };
  G.skip = () => { if (leap) leap(); };
  // On a phone the question about its movement comes first, never in the middle of a match.
  let starting = false;
  const begin = async go => { if (starting || !Room.ready) return; if (U.touch && D.load().set.look === 'sensor') { starting = true; await Look.ask(); starting = false; } const mine = token + 1; go().catch(e => { G.trouble(e); if (token === mine) G.home(); }); };

  async function duel(o) {
    stop(); const my = token, live = () => my === token, d = D.load(), r = o.rival, bot = D.botFor(r), kind = o.s ? o.s.cfg.machine : o.kind || nextMachine();
    const s = o.s || R.newMatch({ seed: o.seed, script: o.script, first: o.first, cfg: { machine: kind, shared: LL.Machines.shared[kind] } }), m = cur = { o, s, r, live, kind, left: TURN, you: d.name || 'You' };
    Snd.voiceOf(r.look); Snd.music(null); await Room.fade(1, .28); if (!live()) return;
    if (!o.s) U.show('versus'); await C.wait(.02); if (!live()) return;
    strip(); Cards.skins = [d.skin, r.skin]; Cards.forget([d.skin, r.skin, 'paper']); Cards.prepare([d.skin, r.skin]);
    // the room is made ready while it is dark, so that behind the white of the flash it is only shown
    Room.setMode('match'); const rival = Room.seat(r.look, r.tone); rival.look(0, -.05); Room.machine = LL.Machines.create(kind, Room); Room.warm();
    if (!o.s) {
      const cut = new Promise(f => { leap = f; });
      const rank = e => D.tierOf(e).full + '  ' + e, photo = Intro.play({ name: d.name || 'You', look: 'you', tone: d.tone || 0, rank: rank(d.elo) }, { name: r.name, look: r.look, tone: r.tone, rank: rank(d.rivals[r.id].elo) });
      if (await Promise.race([photo.then(() => 'seen'), cut.then(() => 'cut')]) === 'cut') { if (!live()) return; Intro.stop(); C.clear(); await Intro.flash(); }
      leap = null; if (!live()) return;
    }
    Cards.hurry = true; while (Cards.preparing()) await C.wait(.02); if (!live()) return;
    const white = o.s ? 0 : Room.fx.flash; Room.setMode('match'); Intro.clear(); Room.fx.flash = white; Room.fx.flashSpeed = 1.15; Room.fx.dark = o.s ? 1 : 0; Look.center();
    Count.set([s.p[0].left, s.p[1].left], [0, 0], s.round, true); Snd.bed('room'); Snd.music('duel'); U.begin(s); mood(m);
    if (o.s) { const k = R.look(s); Cards.table(k, { now: true }); Room.machine.set([k.p[0].left, k.p[1].left], true); Count.set([k.p[0].left, k.p[1].left], k.bets, k.round, true); U.sync(k, s); face(m, k); say(k.turn === 0 ? 'turn' : 'wait', m); await Room.fade(0, .6); if (!live()) return; } else {
      snd('begin'); snd('tv_on', { at: .2 }); TV.say(Room.machine.word); rival.face('focus'); await C.wait(.5); if (!live()) return; Snd.say('tv', 'start'); await Room.machine.demo(); if (!live()) return; Room.machine.set([s.p[0].left, s.p[1].left], true);
    }
    while (s.phase !== 'over') {
      if (!live()) return; let ev;
      if (s.phase === 'between') { ev = R.deal(s); keep(m); await play(ev, m); continue; }
      let a;
      if (s.turn === 0) { m.left = TURN; m.near = 0; m.asking = true; a = await U.turnOf(s); m.asking = false; U.time(null); if (!live() || !a) return; mood(m); } else { a = LL.Bots.think(s, 1, bot); await C.wait(a.a === 'special' ? .9 : .9 + Math.random() * 1.3); if (!live()) return; }
      try { ev = R.act(s, s.turn, a); } catch (e) { if (s.turn === 0 && e.rule) continue; throw e; }
      keep(m); await play(ev, m);
    }
    if (live()) await ending(m);
  }
  // Only ranked duels are kept, so a reload can't cost you Elo.
  const keep = m => { if (m.o.ranked && m.s.phase !== 'over') D.keepMatch({ s: m.s, rival: m.r.id }); };

  // How tense it is: the music's layers, my heart and my breath.
  function mood(m) { const [a, b] = m.s.p.map(p => p.left), f = 1 - Math.min(a, b + 1) / 7; Snd.layer(f < .2 ? 0 : f < .5 ? 1 : f < .75 ? 2 : 3); Snd.fear(LL.Kit.clamp((7 - a) / 7 + .12, .12, 1)); }
  // How he sits there: sure of himself, thinking, or afraid.
  function face(m, k) {
    const r = Room.rival, his = k.p[1].left, mine = k.p[0].left; r.fear = LL.Kit.clamp((4 - his) / 4, 0, 1);
    if (k.turn === 1) { r.set(his <= 2 ? 'scared' : chance(.5) ? 'think' : 'read'); r.look(.02, his <= 2 ? .1 : .16); r.face(his <= 2 ? 'scared' : 'focus'); } else { r.set(his <= 2 ? 'scared' : mine <= 2 ? 'smug' : chance(.5) ? 'stare' : 'rest'); r.look(0, -.05); r.face(his <= 2 ? 'scared' : mine <= 3 ? 'smirk' : 'calm'); }
  }
  function say(what, m) {
    if (what === 'turn') TV.say(['YOUR', 'TURN'], { foot: String(Math.ceil(m.left)) }); else if (what === 'wait') TV.say('WAIT');
  }
  const open = k => { const q = JSON.parse(JSON.stringify(k)); q.p.forEach(p => { p.cards.forEach(c => { c.up = true; }); p.shown = { sum: p.total, hidden: 0 }; }); return q; };
  // Somebody speaks: the voice and its words at the bottom of the screen.
  function speak(m, who, line) { const x = Snd.say(who === 0 ? 'me' : 'foe', line); if (x && x.text) U.said(who === 0 ? m.you : m.r.name, x.text, x.secs); }

  async function play(ev, m) { for (const e of ev) { if (!m.live()) return; await one(e, m); } }
  async function one(e, m) {
    const s = m.s, k = m.open && e.t !== 'round' ? open(e.s) : e.s, mine = e.who === 0, W = t => C.wait(t), r = Room.rival, lefts = k.p.map(p => p.left), sync = () => { Count.set(lefts, k.bets, k.round); U.sync(k, s, m.late); };
    switch (e.t) {
      case 'round':
        m.open = false; m.late = undefined; Cards.railLength = 0; if (s.round > 1) snd('deal', { v: .5 }); Cards.table(k); r.set('rest'); r.face('calm'); TV.say([['ROUND', .62], [String(k.round), 1]]); snd('tv_change'); await W(.35); sync(); if (k.round > 1) snd('bet_up'); U.tell('Round ' + k.round + '. Bet ' + k.stake); await W(.75); break;
      case 'deal': r.set('reach'); snd('deal', { n: 4 }); Cards.table(k, { gap: .15 }); await W(.95); r.set('rest'); sync(); await W(.15); m.got = false; break;
      case 'got': sync(); if (mine && !m.got) { snd('trump_get'); m.got = true; C.wait(.6).then(() => { m.got = false; }); } await W(mine ? .10 : .03); break;
      case 'turn': sync(); m.left = TURN; say(mine ? 'turn' : 'wait', m); snd(mine ? 'turn' : 'wait'); if (mine && !m.told) { m.told = true; Snd.say('tv', 'your_turn'); } if (mine) U.tell('Your turn. You have ' + k.p[0].total + ' of ' + k.goal); face(m, k); break;
      case 'draw':
        if (mine) { if (chance(.6)) speak(m, 0, 'draw'); snd('draw'); } else { if (chance(.7)) speak(m, 1, 'draw'); r.set('reach'); r.look(.25, .2); await W(.38); snd('draw', { far: .4 }); }
        Cards.table(k); await W(.30); snd('flip', { far: mine ? 0 : .4 }); await W(.08); sync(); U.tell((mine ? 'You' : m.r.name) + ' drew ' + e.n); checkTotal(k, mine); if (!mine) r.set('rest'); await W(mine ? .55 : .7); break;
      case 'stay': if (mine) { if (chance(.75)) speak(m, 0, 'stay'); snd('stay'); } else { if (chance(.85)) speak(m, 1, 'stay'); r.set('tap'); await W(.16); snd('stay', { far: .4 }); } U.tell((mine ? 'You' : m.r.name) + ' stayed'); await W(mine ? .6 : .85); break;
      case 'late': m.late = e.who; TV.say(['TOO', 'LATE'], { red: true }); snd('late'); Cards.penalty(e.who, k); Room.shake(.8); sync(); if (!mine) r.face('scared'); await W(1.7); break;
      case 'play': await trump(e, k, m, mine, sync); break;
      case 'showdown': await showdown(e, k, m); break;
      case 'spared': U.played('spare', e.who, mine ? m.you : m.r.name); snd('bless'); await W(1.5); U.played(null); break;
      case 'sink': {
        const next = e.s.p.map(p => p.left); Count.set(next, e.s.bets, e.s.round); U.played(null); mood(m);
        if (e.dead) { U.closeTrumps(true); document.getElementById('match').hidden = true; Snd.music('punish'); await Room.machine.kill(e.who); break; }
        if (mine) r.face('smirk'); await Room.machine.hit(e.who, e.n, next); U.sync(open(e.s), s, m.late); if (!m.live()) return; if (mine) { if (chance(.7)) speak(m, 0, next[0] <= 2 ? 'scared' : 'lose'); } else if (next[1] <= 2) speak(m, 1, 'scared'); face(m, e.s); await W(.45); break;
      }
      default: break;
    }
  }
  function checkTotal(k, mine) { if (!mine) return; const p = k.p[0]; if (p.total > k.goal) { snd('over'); Room.shake(.35); } else if (p.total === k.goal) snd('exact'); }

  async function trump(e, k, m, mine, sync) {
    const g = R.card(e.id), W = t => C.wait(t), r = Room.rival, far = { far: mine ? 0 : .4 };
    if (!mine) { r.set('smug'); r.face('smirk'); } if (chance(.7)) speak(m, e.who, 'trump'); Cards.railLength = k.p[e.who].rail.length; if (!g.stays) Cards.flash(e.id, e.who); snd('trump_play', far);
    U.played(e.id, e.who, mine ? m.you : m.r.name, e.miss ? 'The ' + e.n + ' is not in the deck.' : ''); U.tell((mine ? 'You' : m.r.name) + ' used ' + g.name); await W(.62);
    Cards.table(k); if (e.miss) snd('trump_fail'); else if (g.kind === 'draw') { snd('draw', far); await W(.28); snd('flip', far); } else if (e.id === 'snip' || e.id === 'snap') { snd('trump_break'); Room.shake(.3); } else if (g.kind === 'table' && e.id !== 'gift') { snd('deal', { n: e.id === 'fresh' ? 4 : 2 }); await W(.2); } else if (g.goal) snd('goal'); else if (g.stake) { snd('bet_up'); Room.shake(.3); } else if (g.save) snd('bet_down'); else if (e.id === 'spare') snd('bless');
    sync(); checkTotal(k, mine && g.kind === 'draw'); if (e.id === 'push' && !mine && k.p[0].total > k.goal) { snd('over'); Room.shake(.35); }
    await W(mine ? 1.0 : 1.45); U.played(null); if (!mine) { r.set('rest'); r.face('calm'); }
  }

  async function showdown(e, k, m) {
    const x = e.r, W = t => C.wait(t), r = Room.rival, q = open(k), late = x.late >= 0;
    if (!late) { TV.say(['SHOW', 'DOWN']); snd('showdown'); Snd.say('tv', 'showdown'); r.set('stare'); r.face('focus'); r.look(0, .1); await W(1.05); }
    m.open = true; Cards.table(q); snd('reveal'); await W(.36); U.sync(q, m.s, m.late); r.look(0, .2);
    if (!late) { TV.say([['ENEMY ' + x.totals[1], 1], ['YOU ' + x.totals[0], 1]]); snd('tv_change'); await W(1.25); }
    const w = x.winner; if (w < 0) { TV.say('TIE'); snd('wait'); r.face('calm'); U.tell('A tie'); await W(1.2); return; }
    if (w === 0) { TV.say(['YOU', 'WIN'], { ink: '#7dff76' }); snd('tv_win'); snd('round_win'); Snd.say('tv', 'you_win'); r.set('slump'); r.face('scared'); } else { TV.say(['YOU', 'LOSE'], { red: true }); snd('tv_lose'); snd('round_lose'); Snd.say('tv', 'you_lose'); r.set('smug'); r.face('smirk'); Room.fx.wantRed = .35; C.wait(.9).then(() => { Room.fx.wantRed = 0; }); }
    U.tell((w === 0 ? 'You won' : 'You lost') + ' the round. ' + x.totals[0] + ' to ' + x.totals[1]); await W(.55); if (chance(.6)) speak(m, w, 'win'); else speak(m, 1 - w, 'lose'); await W(x.n ? .95 : .6);
    if (!x.n) { U.played(m.s.p[1 - w].rail.some(y => y.id === 'c2') ? 'c2' : 'c1', 1 - w, w === 0 ? m.r.name : m.you, 'Nothing is lost this round.'); snd('bet_down'); await W(1.3); U.played(null); }
  }

  async function ending(m) {
    const won = m.s.winner === 0; D.dropMatch(); const rec = m.o.ranked ? D.record(m.r, won) : null; U.closeTrumps(true); document.getElementById('match').hidden = true; Snd.fear(0); Snd.layer(0); Snd.music(null); Snd.loop('saw_rev', false);
    if (won) { TV.say(['YOU', 'WIN'], { ink: '#7dff76' }); snd('tv_win'); snd('win_sting'); await C.wait(.8); if (!m.live()) return; Snd.say('tv', 'you_survived'); snd('sigh', { at: 1.6 }); await C.wait(1.9); if (!m.live()) return; Room.watch(null, 0, 1.4); Room.lean(0, 1); Snd.music('won'); } else {
      Room.power(.12, .5); snd('lights_out'); TV.say(['YOU ARE', 'DEAD'], { red: true }); snd('tv_dead'); snd('dead_sting'); await C.wait(.9); if (!m.live()) return; Snd.say('tv', 'you_are_dead'); await C.wait(2.3); if (!m.live()) return; await Room.fade(.35, .5); Snd.under(0); Snd.music('dead');
    }
    show(m, won, rec);
  }
  const TITLES = { saw: 'Cut in half', chair: 'Electrocuted', water: 'Drowned' };
  function show(m, won, rec, title) { cur = null; U.after(won, title || (won ? 'You win' : TITLES[m.kind]), rec, [['Play again', m.o.again || G.ranked], ['Menu', G.home]]); if (rec && rec.moved > 0) snd('rank_up', { at: 1.4 }); }

  G.pause = () => {
    if (!cur || C.held) return; const m = cur; C.held = true; Snd.hush(true);
    const back = () => { C.held = false; Snd.hush(false); Look.center(); };      // the phone was put down or turned meanwhile: where it points now is straight ahead
    U.choose('Paused', [['Resume', back], ['Settings', () => { Snd.hush(false); U.book('Settings', () => { U.show('match'); U.place(); C.held = false; G.pause(); }); }], ['Leave', () => {
      if (!m.o.ranked) { back(); return G.home(); }
      U.choose('Leaving counts as a loss', [['Keep playing', back], ['Leave', () => { back(); stop(); D.dropMatch(); const rec = D.record(m.r, false, true); Room.fx.dark = .5; Snd.music('dead'); Snd.fear(0); show(m, false, rec, 'You left'); }]]);
    }]]);
  };

  // ------------------------------------------------------------------ time

  // My thirty seconds. In the last ten the screens shout, the clock ticks, and my heart races.
  function runTime(m, dt) {
    const was = Math.ceil(m.left); m.left -= dt; const now = Math.ceil(m.left); U.time(m.left, TURN); if (now === was) return;
    if (now > HURRY) { TV.say(['YOUR', 'TURN'], { foot: String(now) }); return; }
    if (now === HURRY) { snd('hurry'); Snd.say('tv', 'hurry'); Room.flicker(.35); }
    if (now > 0) { TV.say(['HURRY', 'UP'], { foot: String(now), red: now <= 5 }); snd('tick', { n: now }); Snd.fear(Math.max(.62 + (HURRY - now) * .04, LL.Kit.clamp((7 - m.s.p[0].left) / 7, 0, 1))); if (now <= 5) Room.shake(.12); } else if (U.wait) U.answer({ a: 'late' });
  }
  G.step = dt => {
    C.step(dt); if (!C.held) Room.tick(dt * C.rate); Snd.tick(dt); U.tick(dt); U.place();
    if (cur && cur.asking && !C.held && U.now === 'match') runTime(cur, dt);
  };
  let last = 0, nth = 0, seen = 0, beat = 16, odd = false;
  function loop(t) {
    requestAnimationFrame(loop);                                 // first: one bad moment must never freeze the picture
    beat += (Math.min(t - seen, 40) - beat) * .05; seen = t; if (Room.phone && beat < 10 && (odd = !odd)) return;      // a phone's screen with 120 pictures a second gets 60: that keeps it cool
    const dt = Math.min(.1, (t - last) / 1000 || .016); last = t; nth++; if (G.manual) return;
    try { G.step(dt); const calm = U.now === 'book' || C.held; if (!document.hidden && (!calm || nth % 5 === 0)) { Room.draw(); G.drawn++; G.longest = Math.max(G.longest, dt); } } catch (e) { G.trouble(e); }
  }
  // What went wrong, told once each. A duel that breaks off goes back to the menu; a ranked one is kept there.
  const told = new Set(); G.troubles = told; G.drawn = G.longest = 0;
  G.trouble = e => { const what = String(e && e.message || e); if (told.has(what)) return; told.add(what); console.error(e); };

  G.boot = async () => {
    const d = D.load(); Snd.volume({ sound: d.set.sound, music: d.set.music, voice: d.set.voice }); LL.calm = d.set.calm || matchMedia('(prefers-reduced-motion:reduce)').matches; Count.sound = () => snd('flap', { v: .8 });
    U.wire(); Look.boot(U.touch); const wake = () => Snd.start(); for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, wake);
    try { await Promise.race([Promise.all(['700 60px "Barlow Condensed"', 'italic 600 60px "Barlow Condensed"', '400 17px "Chakra Petch"', '600 17px "Chakra Petch"', '400 30px "Share Tech Mono"'].map(f => document.fonts.load(f))), new Promise(f => setTimeout(f, 3000))]); } catch (e) { /* system fonts will do */ }
    // The title and the menu stand there before the heavy work begins.
    G.home(); await Promise.race([new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f))), new Promise(f => setTimeout(f, 250))]);
    if (!Room.init(document.getElementById('view'))) { document.getElementById('menuList').innerHTML = '<p>This game needs 3D graphics (WebGL), and this browser has it turned off.</p>'; return; }
    Room.resize(U.W, U.H); G.home(); G.ready = true; requestAnimationFrame(loop);
  };
  G.boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
