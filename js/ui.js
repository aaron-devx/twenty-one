/* Twenty-One: everything flat on the screen, and what my hands do. Totals, small signs on the cards, "Draw?", the trump panel, and the pages.
   No rules are decided here. */
(function (root) {
  const LL = root.LL = root.LL || {};
  const R = LL.Rules, D = LL.Ladder, Room = LL.Room, Cards = LL.Cards, Look = LL.Look, C = LL.Clock;
  const $ = q => document.querySelector(q), $$ = q => Array.from(document.querySelectorAll(q)), app = $('#app');
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = n => n.toLocaleString('en-US');                  // 20000 reads as 20,000
  const U = LL.UI = { W: 0, H: 0, u: 8, now: 'menu' }, snd = (n, o) => LL.Sound.play(n, o);

  // ------------------------------------------------------------------ the stage: always wider than tall on a phone

  U.size = () => {
    const a = document.activeElement; if (a && a.type === 'text' && U.W) return;                // a phone keyboard is not a turn of the phone
    const page = document.documentElement, w = page.clientWidth, h = page.clientHeight, touch = matchMedia('(pointer:coarse)').matches || (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 600), turn = touch && h > w;
    if (U.key === w + 'x' + h + touch) return; U.key = w + 'x' + h + touch;
    U.W = turn ? h : w; U.H = turn ? w : h; U.u = Math.min(U.W / 100, U.H / 54); U.touch = touch; U.turn = Look.turned = turn; Room.phone = touch;
    app.style.width = U.W + 'px'; app.style.height = U.H + 'px'; app.style.setProperty('--u', U.u + 'px'); app.classList.toggle('turn', turn); $('#match').classList.toggle('touch', touch); $('#star').hidden = !touch;
    Room.resize(U.W, U.H); Look.center(); hints(); U.place();
  };
  // A place on the glass in the stage's own pixels.
  const spot = e => U.turn ? { x: e.clientY, y: U.H - e.clientX } : { x: e.clientX, y: e.clientY };
  U.show = id => { $$('.screen').forEach(x => { x.hidden = x.id !== id; }); U.now = id; };

  // ------------------------------------------------------------------ numbers on the table

  const MOUSE = side => '<svg viewBox="0 0 24 32" aria-hidden="true"><rect x="2" y="2" width="20" height="28" rx="9"/><path d="M12 2v11M2 13h20"/><path class="down" d="' + (side ? 'M13 3.4h1a7 7 0 0 1 7 7V12h-8z' : 'M11 3.4h-1a7 7 0 0 0-7 7V12h8z') + '"/></svg>';
  const FINGER = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M12 19V9a2.500 2.500 0 0 1 5 0v7l6.500 1.400a3 3 0 0 1 2.300 3.500L24.600 27H14l-5-6.200c-1.200-1.700 1-3.400 2.400-2.200z"/><path d="M8.500 11a6 6 0 1 1 12 0"/></svg>'.replace(/(\.\d)00/g, '$1');
  function hints() {
    const h = $('#hints'); h.className = U.touch ? 'touch' : '';
    h.innerHTML = U.touch ? '<li>' + FINGER + '<span>Draw</span></li><li>' + FINGER + '<span>Stay</span></li>' : '<li>' + MOUSE(0) + 'Draw a card</li><li>' + MOUSE(1) + 'Keep current hand</li><li><kbd>Space</kbd>Use a trump card</li>';
  }
  const put = (e, text) => { if (e.textContent !== text) { e.textContent = text; return true; } return false; };
  function total(e, text, state) {
    if (put(e, text)) { e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit'); }
    e.classList.toggle('over', state === 'over'); e.classList.toggle('exact', state === 'exact');
  }
  const stateOf = (n, goal) => n > goal ? 'over' : n === goal ? 'exact' : '';

  U.begin = s => { U.last = null; U.closeTrumps(true); U.unask(); U.played(null); U.time(null); U.said(null); $('#match').classList.remove('mine'); $('#tags').innerHTML = ''; U.show('match'); U.sync(R.look(s), s); };
  // Brings the numbers in line with the table. k is the table at one moment, s the whole match. late: who let the time run out.
  U.sync = (k, s, late) => {
    const p = k.p[0], q = k.p[1], of = '/' + k.goal; U.last = k; U.match = s;
    total($('#myTotal'), late === 0 ? 'TOO LATE' : p.cards.length ? p.total + of : '', late === 0 ? 'over' : p.cards.length ? stateOf(p.total, k.goal) : '');
    total($('#foeTotal'), late === 1 ? 'TOO LATE' : !q.cards.length ? '' : (q.shown.hidden ? '?' + (q.shown.sum ? '+' + q.shown.sum : '') : q.total) + of, late === 1 ? 'over' : q.shown.hidden ? (q.shown.sum > k.goal ? 'over' : '') : q.cards.length ? stateOf(q.total, k.goal) : '');
    put($('#star b'), p.hand.length ? String(p.hand.length) : ''); if (U.panel) tiles(); U.place();
  };
  // The small signs above cards: always on my own hidden card, on all of them while the trump panel is open.
  function signs() {
    const k = U.last, out = []; if (!k || U.now !== 'match') return out;
    k.p.forEach((p, who) => p.cards.forEach(c => { if (U.panel || (who === 0 && !c.up)) out.push([c.n, who === 1 && !c.up ? 'H' : String(c.n)]); }));
    return out;
  }
  const move = (e, x, y) => { e.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)'; };
  // Called every frame: signs and the rival's total stay where their cards are while my head moves.
  U.place = () => {
    if (U.now !== 'match' || !Room.ready) return;
    const f = $('#foeTotal'), a = Room.where(-.66, .875, -.72), w = f.offsetWidth, h = f.offsetHeight; if (w) move(f, LL.Kit.clamp(a.x - w, U.u * 3, U.W - w - U.u * 6), LL.Kit.clamp(a.y - h * .7, U.u * 5, U.H * .7)); f.classList.toggle('away', a.x - w < U.u * 15 && a.y > U.H * .5);          // I look away: it must not lie on my own total
    const box = $('#tags'), list = signs(); while (box.children.length < list.length) box.append(document.createElement('span')); while (box.children.length > list.length) box.lastChild.remove();
    list.forEach(([n, text], i) => { const e = box.children[i], s = Cards.spot(n); if (!s) { e.style.visibility = 'hidden'; return; } e.style.visibility = ''; put(e, text); const wide = Math.max(30, s.w * .96); e.style.width = wide.toFixed(0) + 'px'; move(e, s.x - wide / 2, s.y - e.offsetHeight * .52); });
  };

  // Seconds left. null hides it.
  U.time = (left, all) => {
    const e = $('#time'); if (left === null) { e.hidden = true; return; }
    const n = Math.max(0, Math.ceil(left)), near = n <= 10; e.hidden = false; e.style.setProperty('--k', Math.max(0, left / all).toFixed(3));
    if (e.dataset.n !== String(n)) { e.dataset.n = n; e.innerHTML = '<span>' + n + '</span><i></i>'; if (near) { e.classList.remove('near'); void e.offsetWidth; } } e.classList.toggle('near', near);
  };
  // A trump card somebody just used: its tile, its name, what it does.
  U.played = (id, who, name, note) => {
    const e = $('#played'); if (!id) { e.hidden = true; return; } const g = LL.GEAR_BY_ID[id];
    e.style.setProperty('--t', 'max(44px, calc(var(--u) * 5))'); e.innerHTML = '<div class="tile">' + LL.tile(id) + '</div><div><h3><em>' + esc(name) + ':</em> ' + esc(g.name) + '</h3><p>' + esc(note || g.tell) + '</p></div>'; e.hidden = true; void e.offsetWidth; e.hidden = false;
  };
  let speech = 0;
  U.said = (name, text, secs) => { const e = $('#said'), my = ++speech; if (!text) { e.hidden = true; return; } e.innerHTML = (name ? '<b>' + esc(name) + '</b>' : '') + esc(text); e.hidden = false; C.wait(Math.max(1.3, (secs || 1) + .5)).then(() => { if (my === speech) e.hidden = true; }); };
  U.tell = t => { $('#live').textContent = t; };                                   // for screen readers

  // ------------------------------------------------------------------ my move

  U.turnOf = s => new Promise(done => { U.wait = { s, done }; $('#match').classList.add('mine'); if (U.panel) tiles(); });
  U.answer = a => { const w = U.wait; if (!w) return; U.wait = null; $('#match').classList.remove('mine'); if (a.a !== 'special') U.closeTrumps(); else U.closeTrumps(true); w.done(a); };
  U.cancel = () => { const w = U.wait; U.wait = null; U.choose(null); U.unask(); U.closeTrumps(true); U.time(null); if (w) w.done(null); };

  // One press asks ("Draw?"), the second one does it.
  U.unask = () => { U.asking = null; const e = $('#ask'); if (!e.classList.contains('sure')) e.hidden = true; };
  U.press = (what, x, y) => {
    if (!U.wait || C.held) { if (!C.held) snd('deny', { v: .5 }); return; }
    const e = $('#ask'), can = what === 'stay' || R.canDraw(U.wait.s, 0), again = U.asking === what;
    e.classList.remove('sure');
    e.innerHTML = '<span>' + (what === 'draw' ? can ? again ? 'Draw!' : 'Draw?' : 'Can\u2019t draw' : again ? 'Stay!' : 'Stay?') + '</span>'; e.hidden = false;
    const w = e.offsetWidth, h = e.offsetHeight; move(e, LL.Kit.clamp(x - w / 2, U.u * 5, U.W - w - U.u * 5), LL.Kit.clamp(y - h * 1.35, U.u * 3, U.H - h - U.u * 3));
    if (!can) { snd('deny'); U.asking = 'no'; U.askLeft = 1.1; return; }
    if (!again) { snd('ask'); U.asking = what; U.askLeft = 2.6; return; }
    U.asking = null; e.classList.add('sure'); C.wait(.38).then(() => { e.classList.remove('sure'); if (!U.asking) e.hidden = true; });
    U.answer({ a: what });
  };

  // ------------------------------------------------------------------ the trump panel

  const why = id => { const s = U.wait && U.wait.s; if (!s) return 'Wait for your turn.'; const w = R.check(s, 0, id); return w ? { Over: 'You can\u2019t draw any more.', Nothing: 'There is nothing to use it on.', 'No room': 'You have no room for another card on the table.', Already: 'It is already in play.' }[w] || w : ''; };
  function tiles() {
    const hand = U.last ? U.last.p[0].hand : [], box = $('#tiles'), key = hand.join() + !!U.wait; if (box.dataset.key !== key) {
      box.dataset.key = key; U.sure = -1;
      box.innerHTML = hand.length ? hand.map((id, i) => '<button class="tile' + (why(id) ? ' no' : '') + '" data-i="' + i + '" aria-label="' + esc(LL.GEAR_BY_ID[id].name + '. ' + LL.GEAR_BY_ID[id].tell) + '">' + LL.tile(id) + '</button>').join('') : '<p>No trump cards</p>';
      if (U.pick >= hand.length) U.pick = hand.length - 1; if (U.pick < 0 && hand.length) U.pick = 0;
    }
    pick(U.pick);
  }
  function pick(i, sure) {
    const hand = U.last ? U.last.p[0].hand : [], id = hand[i], was = U.pick; U.pick = i; U.sure = sure ? i : i === was ? U.sure : -1;
    $$('#tiles .tile').forEach((b, k) => { b.classList.toggle('on', k === i); b.classList.toggle('ask', k === U.sure); });
    const g = LL.GEAR_BY_ID[id], w = id && why(id); $('#about h3').textContent = g ? g.name : ''; $('#about p').innerHTML = g ? esc(g.tell) + (w ? ' <span class="why">' + esc(w) + '</span>' : '') : '';
  }
  function use(i) {
    const id = U.last && U.last.p[0].hand[i]; if (!id) return; const w = why(id);
    if (w) { pick(i); snd('deny'); return; }
    if (U.sure !== i) { pick(i, true); snd('ask'); return; }
    U.answer({ a: 'special', id });
  }
  U.openTrumps = () => { if (U.panel || U.now !== 'match' || C.held) return; U.panel = true; U.unask(); Room.reach = .3; $('#trumps').hidden = false; $('#star').classList.add('open'); $('#tiles').dataset.key = ''; if (U.pick === undefined) U.pick = 0; tiles(); snd('trump_open'); };
  U.closeTrumps = quiet => { if (!U.panel) return; U.panel = false; Room.reach = 1; $('#trumps').hidden = true; $('#star').classList.remove('open'); if (!quiet) snd('trump_close'); };
  const flip = () => U.panel ? U.closeTrumps() : U.openTrumps();

  // ------------------------------------------------------------------ hands

  U.wire = () => {
    const m = $('#match'), t = $('#trumps'); let finger = null;
    m.addEventListener('contextmenu', e => e.preventDefault());
    m.addEventListener('pointerdown', e => {
      if (e.target.closest('button, #trumps')) return; const p = spot(e);
      if (e.pointerType === 'mouse') { if (U.panel) return U.closeTrumps(); if (e.button === 0) U.press('draw', p.x, p.y); else if (e.button === 2) U.press('stay', p.x, p.y); return; }
      finger = { id: e.pointerId, x: p.x, y: p.y, at: p, far: false, t: performance.now() };
    });
    addEventListener('pointermove', e => {
      const p = spot(e);
      if (e.pointerType === 'mouse') { if (!C.held || U.now !== 'match') Look.mouse(p.x / U.W, p.y / U.H); return; }
      if (!finger || e.pointerId !== finger.id) return; if (Math.hypot(p.x - finger.x, p.y - finger.y) > 14) finger.far = true;
      if (finger.far) Look.drag((p.x - finger.at.x) / U.W, (p.y - finger.at.y) / U.H); finger.at = p;
    }, { passive: true });
    const lift = e => {
      if (!finger || e.pointerId !== finger.id) return; const f = finger; finger = null; Look.release();
      if (e.type === 'pointercancel' || f.far || performance.now() - f.t > 700) return;
      if (U.panel) return U.closeTrumps(); U.press(f.x > U.W / 2 ? 'draw' : 'stay', f.x, f.y);
    };
    addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
    t.addEventListener('click', e => { const b = e.target.closest('.tile'); if (b) use(+b.dataset.i); });
    t.addEventListener('pointerover', e => { const b = e.target.closest('.tile'); if (b && e.pointerType === 'mouse' && +b.dataset.i !== U.pick) { pick(+b.dataset.i); snd('trump_pick'); } });
    $('#star').onclick = flip; $('#pause').onclick = () => { snd('tap'); LL.Game.pause(); }; $('#versus').onclick = () => LL.Game.skip();
    addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target && e.target.type === 'text')) return; const k = e.key;
      if (k === 'Escape') { if (!$('#choice').hidden) return; if (U.panel) U.closeTrumps(); else if (U.now === 'match') LL.Game.pause(); else if (U.now === 'book') $('#bookClose').click(); return; }
      if (U.now === 'versus' && (k === ' ' || k === 'Enter')) { e.preventDefault(); return LL.Game.skip(); }
      if (U.now !== 'match' || !$('#choice').hidden) return;
      if (k === ' ') { e.preventDefault(); if (!e.repeat) { if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); flip(); } return; }
      const mid = [U.W / 2, U.H * .56];
      if (U.panel) {
        const n = U.last ? U.last.p[0].hand.length : 0, step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 4, ArrowUp: -4 }[k];
        if (step && n) { e.preventDefault(); const to = U.pick + step; if (to >= 0 && to < n) { pick(to); snd('trump_pick'); } } else if (k === 'Enter') { e.preventDefault(); use(U.pick); } else if (/^[1-8]$/.test(k) && +k <= n) use(+k - 1);
      } else if (k === 'd' || k === 'D') U.press('draw', ...mid); else if (k === 's' || k === 'S') U.press('stay', ...mid); else if (k === 'Enter' && U.asking && U.asking !== 'no' && (!document.activeElement || document.activeElement === document.body)) U.press(U.asking, ...mid);
    });
    let later; const again = () => { clearTimeout(later); later = setTimeout(() => { U.size(); later = setTimeout(U.size, 400); }, 70); }; addEventListener('resize', again); addEventListener('orientationchange', again); U.size();
  };
  U.tick = dt => { if (U.asking && (U.askLeft -= dt) <= 0) U.unask(); if (U.touch) Look.tick(dt); work(); };

  // ------------------------------------------------------------------ menu, questions, the end of a match

  U.menu = items => {
    const m = $('#menuList'); m.innerHTML = items.map((x, i) => '<button data-i="' + i + '"' + (i ? '' : ' class="go"') + '>' + esc(x[0]) + '</button>').join('');
    m.querySelectorAll('button').forEach((b, i) => { b.onclick = () => { snd('tap'); items[i][1](); }; b.onpointerenter = e => { if (e.pointerType === 'mouse') snd('hover'); }; });
    U.purse();
  };
  U.purse = () => {
    const d = D.load(), news = LL.App && LL.App.news;
    $('#purse').innerHTML = '<span><b>' + d.elo + '</b> ' + esc(D.tierOf(d.elo).full) + '</span><span><i class="coin"></i><b>' + num(d.coins) + '</b></span>' + (news ? '<span>' + esc(news) + '</span>' : '');
  };
  // no: the choice that changes nothing. The back button of a phone takes that one.
  U.choose = (title, list, no, note) => {
    const x = $('#choice'); if (!list) { x.hidden = true; return; }
    x.dataset.no = no || 0; x.innerHTML = '<div>' + (title ? '<h3>' + esc(title) + '</h3>' : '') + (note ? '<p>' + esc(note) + '</p>' : '') + list.map((b, i) => '<button class="btn' + (i ? '' : ' go') + '" data-i="' + i + '">' + esc(b[0]) + '</button>').join('') + '</div>'; x.hidden = false;
    x.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => { snd('tap'); x.hidden = true; list[+b.dataset.i][1](); }; });
  };
  U.after = (won, title, rec, on) => {
    const x = $('#after'), up = (n, d, as) => '<b data-from="' + (n - d) + '" data-to="' + n + '"' + (as ? ' data-big' : '') + '>' + (as || String)(n - d) + '</b><em class="' + (d < 0 ? 'down' : '') + '">' + (d < 0 ? '\u2212' + -d : '+' + d) + '</em>', d = D.load(); x.className = 'screen ' + (won ? 'won' : 'lost');
    x.innerHTML = '<div class="in"><h2>' + esc(title) + '</h2>' + (rec ? '<dl><dt>Elo</dt><dd>' + up(rec.now, rec.delta) + '</dd><dt>Rank</dt><dd><b>' + esc(rec.after.full) + '</b></dd>' + (rec.coins ? '<dt>Coins</dt><dd>' + up(d.coins, rec.coins, num) + '</dd>' : '') + '</dl>' : '<p style="height:2em"></p>') + '<div class="row">' + on.map((b, i) => '<button class="btn' + (i ? '' : ' go') + '" data-i="' + i + '">' + esc(b[0]) + '</button>').join('') + '</div></div>'; U.show('after');
    x.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => { snd('tap'); on[+b.dataset.i][1](); }; });
    x.querySelectorAll('[data-to]').forEach(n => { const a = +n.dataset.from, b = +n.dataset.to; C.wait(.5).then(() => C.tween(1.1, k => { n.textContent = ('big' in n.dataset ? num : String)(Math.round(a + (b - a) * k)); })); });
    if (rec && rec.coins) snd('coin', { n: Math.min(8, 2 + Math.round(rec.coins / 25)), at: .5 });
  };

  // ------------------------------------------------------------------ pages

  // Slow pictures (faces, card sets) are painted one per frame, so the page opens at once.
  let queue = [];
  function work() { while (queue.length) { const j = queue.shift(); if (!j.e.isConnected) continue; j.f(j.e); return; } }
  const face = (look, tone) => '<div class="face" data-look="' + look + '" data-tone="' + (tone || 0) + '"></div>';
  const faces = b => b.querySelectorAll('.face').forEach(e => { const f = q => { const src = Room.portrait(q.dataset.look, +q.dataset.tone); if (src) q.style.backgroundImage = 'url(' + src + ')'; }; if (Room.portraitReady(e.dataset.look, +e.dataset.tone)) f(e); else queue.push({ e, f }); });
  const tabs = (list, on, go) => { $('#bookTabs').innerHTML = list.map(([k, n]) => '<button data-k="' + k + '" aria-pressed="' + (k === on) + '">' + n + '</button>').join(''); $$('#bookTabs button').forEach(b => { b.onclick = () => { snd('tap'); go(b.dataset.k); }; }); };

  const PAGES = {
    Leaderboard(b, by) {
      by = by || 'elo'; const d = D.load(), t = D.tierOf(d.elo); tabs([['elo', 'Elo'], ['wins', 'Wins'], ['run', 'Streak'], ['ranks', 'Ranks']], by, k => PAGES.Leaderboard(b, k));
      if (by === 'ranks') b.innerHTML = '<ol class="ranks">' + D.TIERS.map((x, i) => '<li' + (i === t.i ? ' class="me"' : '') + '><span>' + esc(i === t.i ? t.full : x.name) + '</span><span>' + (i === t.i ? d.elo : x.from || '') + '</span></li>').reverse().join('') + '</ol>';
      else b.innerHTML = '<table class="board"><tbody>' + D.board(by).map(r => '<tr' + (r.me ? ' class="me"' : '') + '><td>' + r.at + '</td><td><div class="who">' + face(r.look, r.tone) + esc(r.name) + '</div></td><td class="r">' + esc(D.tierOf(r.elo).full) + '</td><td class="v">' + r[by] + '</td></tr>').join('') + '</tbody></table><p class="note">The other players are computer rivals.</p>';
      const me = b.querySelector('.me'); b.scrollTop = me ? Math.max(0, me.offsetTop - b.clientHeight * .5) : 0;
      queue = []; faces(b); const mid = me ? me.offsetTop : 0; queue.sort((x, y) => Math.abs(x.e.closest('tr').offsetTop - mid) - Math.abs(y.e.closest('tr').offsetTop - mid));
    },
    'Trump cards'(b) {
      b.innerHTML = '<p class="rules">Get closer to 21 than your enemy without going over. On your turn draw a card or stay. When both of you stay, the cards are shown. Whoever loses the round is punished: the number on the wall goes down by the bet, and the bet grows every round. At 0 you are dead. The deck has one card of each number from 1 to 11. Using a trump card does not end your turn.</p><div class="lib">' + LL.GEAR.filter(g => !g.n || g.id === 'd5').map(g => '<article><div class="tile">' + LL.tile(g.id) + '</div><div><h3>' + esc(g.id === 'd5' ? 'Draw 2 to 7' : g.name) + '</h3><p>' + esc(g.id === 'd5' ? 'Take that number from the deck. If it is not there, nothing happens.' : g.tell) + '</p></div></article>').join('') + '</div>';
    },
    Practice(b) {
      const KINDS = [['', 'Any'], ['saw', 'Chainsaw'], ['chair', 'Electric chair'], ['water', 'Drowning']], d = D.load(); U.kind = U.kind || '';
      b.innerHTML = '<div class="pick">' + KINDS.map(([k, n]) => '<button data-k="' + k + '" aria-pressed="' + (k === U.kind) + '">' + n + '</button>').join('') + '</div><div class="foes">' + LL.PRACTICE.map(n => { const r = LL.rivalByName(n); return '<button data-f="' + esc(n) + '">' + face(r.look, r.tone) + '<span>' + esc(n) + '<small>' + d.rivals[r.id].elo + '</small></span></button>'; }).join('') + '</div>';
      b.querySelectorAll('[data-k]').forEach(q => { q.onclick = () => { snd('tap'); U.kind = q.dataset.k; b.querySelectorAll('[data-k]').forEach(z => z.setAttribute('aria-pressed', z === q)); }; }); b.querySelectorAll('[data-f]').forEach(q => { q.onclick = () => { snd('tap'); LL.Game.practice(q.dataset.f, U.kind); }; }); queue = []; faces(b);
    },
    Skins(b) {
      const d = D.load(), INK = { common: '#b9b5a8', rare: '#6fb1ff', premium: '#c08bff', legendary: '#ffb03a', mythic: '#ff6d8f' }, coins = () => { $('#bookCoins').innerHTML = '<i class="coin"></i><b>' + num(d.coins) + '</b>'; }; coins();
      const label = s => d.skin === s.id ? 'Equipped' : D.owns(s.id) ? 'Equip' : '<i class="coin"></i>' + num(s.price);
      b.innerHTML = '<div class="skins">' + LL.SKINS.map(s => '<button data-s="' + s.id + '" style="--tier:' + INK[s.tier] + '"><canvas width="480" height="320"></canvas><div><b>' + esc(s.name) + '</b><em>' + esc(LL.TIERS[s.tier].name) + '</em><i></i></div></button>').join('') + '</div>';
      const paint = () => { LL.Cards.prepare([d.skin]); b.querySelectorAll('[data-s]').forEach(q => { const s = LL.SKINS.find(x => x.id === q.dataset.s); q.querySelector('i:last-child').innerHTML = label(s); q.classList.toggle('worn', d.skin === s.id); q.classList.toggle('poor', !D.owns(s.id) && d.coins < s.price); }); }; paint();
      queue = []; b.querySelectorAll('canvas').forEach(e => queue.push({ e, f: c => c.getContext('2d').drawImage(LL.Skins.preview(c.closest('button').dataset.s), 0, 0, c.width, c.height) }));
      b.querySelectorAll('[data-s]').forEach(q => { q.onclick = () => {
        const s = LL.SKINS.find(x => x.id === q.dataset.s); if (d.skin === s.id) return snd('tap');
        if (D.owns(s.id)) { D.wear(s.id); snd('equip'); return paint(); } if (d.coins < s.price) return snd('deny');
        U.choose('Buy ' + s.name + ' for ' + num(s.price) + ' coins?', [['Buy', () => { if (D.buy(s.id)) { snd('buy'); coins(); paint(); } }], ['Not now', () => {}]], 1);
      }; });
    },
    Settings(b) {
      const d = D.load(), s = d.set, full = document.fullscreenEnabled && !(LL.App && LL.App.own), tick = (id, t, v) => '<label for="' + id + '">' + t + '<input type="checkbox" id="' + id + '"' + (v ? ' checked' : '') + '></label>', slide = (k, t) => '<label for="set_' + k + '">' + t + '<input type="range" id="set_' + k + '" min="0" max="1" step=".05" value="' + s[k] + '"></label>';
      b.innerHTML = '<div class="opts"><label for="setName">Name<input type="text" id="setName" maxlength="16" autocomplete="off" placeholder="You"></label><div>Outfit<div class="pick" style="margin:0">' + [0, 1, 2, 3].map(i => '<button data-t="' + i + '" aria-pressed="' + (i === (d.tone || 0)) + '" aria-label="Outfit ' + (i + 1) + '" style="padding:0">' + face('you', i) + '</button>').join('') + '</div></div>' + slide('sound', 'Sound') + slide('music', 'Music') + slide('voice', 'Voices') + (U.touch && Look.sensor !== 'none' ? tick('setLook', 'Look around by moving the phone', s.look === 'sensor') : '') + (full ? tick('setFull', 'Full screen', !!document.fullscreenElement) : '') + tick('setCalm', 'Less shaking and flashing', s.calm) + (LL.Host && LL.Host.share || '') + '<div>Erase progress<button class="btn" id="setReset">Erase</button></div></div>';
      queue = []; faces(b); b.querySelectorAll('[data-t]').forEach(q => { q.onclick = () => { d.tone = +q.dataset.t; D.save(); snd('equip'); b.querySelectorAll('[data-t]').forEach(z => z.setAttribute('aria-pressed', z === q)); }; });
      const n = b.querySelector('#setName'); n.value = d.name || ''; n.oninput = () => { d.name = n.value.trim().slice(0, 16); D.save(); }; n.onblur = () => setTimeout(U.size, 300); n.onkeydown = e => { if (e.key === 'Enter') n.blur(); };
      for (const k of ['sound', 'music', 'voice']) {
        const e = b.querySelector('#set_' + k); e.oninput = () => { s[k] = +e.value; LL.Sound.volume({ [k]: s[k] }); D.save(); }; e.onchange = () => { if (k === 'sound') snd('draw'); if (k === 'voice') LL.Sound.say('tv', 'your_turn'); };
        const drag = v => { const r = e.getBoundingClientRect(); e.value = U.turn ? (v.clientY - r.top) / r.height : (v.clientX - r.left) / r.width; e.oninput(); };              // browsers don't let a finger drag a slider on a turned screen
        e.onpointerdown = v => { if (v.pointerType !== 'mouse') { e.setPointerCapture(v.pointerId); drag(v); } }; e.onpointermove = v => { if (v.pointerType !== 'mouse' && e.hasPointerCapture(v.pointerId)) drag(v); };
      }
      b.querySelector('#setCalm').onchange = e => { s.calm = e.target.checked; LL.calm = s.calm; D.save(); };
      const l = b.querySelector('#setLook'); if (l) l.onchange = () => { s.look = l.checked ? 'sensor' : 'swipe'; D.save(); if (l.checked) Look.ask(); else Look.stop(); };
      const f = b.querySelector('#setFull'); if (f) f.onchange = () => { const q = f.checked ? document.documentElement.requestFullscreen() : document.exitFullscreen(); if (q && q.catch) q.catch(() => { f.checked = false; }); };
      b.querySelector('#setReset').onclick = () => U.choose('Erase your Elo, coins and skins?', [['Keep them', () => {}], ['Erase', () => { D.reset(); U.book('Settings', U.back); }]]);
    }
  };
  // Five taps on the word Settings show how the game runs on this machine, and hide it again.
  let meter = null, counting = 0, taps = 0;
  const speed = () => {
    if (meter) { meter.remove(); meter = null; clearInterval(counting); return; }
    const G = LL.Game, gl = Room.ren.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), chip = x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : '', who = (navigator.userAgent.match(/(Chrome|Version|Firefox|TwentyOneApp)\/[\d.]+/g) || []).join(' ');
    meter = document.createElement('pre'); meter.id = 'meter'; $('#app').append(meter); let was = G.drawn, at = performance.now(); G.longest = 0;
    const show = () => { const now = performance.now(); meter.textContent = Math.round((G.drawn - was) / (now - at) * 1000) + ' pictures a second, longest wait ' + Math.round(G.longest * 1000) + ' ms, usual ' + Math.round((Room.mid || 0) * 1000) + ' ms\nsharpness ' + Room.px.toFixed(2) + ' on ' + Room.W + 'x' + Room.H + ' x' + (root.devicePixelRatio || 1).toFixed(2) + '\n' + chip + '\n' + who + '\n' + ([...G.troubles].slice(-2).join('\n') || 'no errors'); was = G.drawn; at = now; G.longest = 0; };
    show(); counting = setInterval(show, 1000);
  };
  U.book = (name, back) => { taps = 0; $('#bookTitle').onclick = () => { if (name === 'Settings' && Room.ready && ++taps % 5 === 0) speed(); }; U.back = back || (() => LL.Game.home()); $('#bookTitle').textContent = name; $('#bookTabs').innerHTML = $('#bookCoins').innerHTML = ''; U.show('book'); $('#bookBody').scrollTop = 0; PAGES[name]($('#bookBody')); $('#bookClose').onclick = () => { snd('back'); queue = []; U.back(); }; };
  // One step back, for the back button of a phone. False when there is nothing left to go back to.
  U.stepBack = () => {
    const x = $('#choice'); if (!x.hidden) { x.querySelectorAll('[data-i]')[x.dataset.no].click(); return true; }
    if (U.now === 'versus') LL.Game.skip(); else if (U.now === 'match') { if (U.panel) U.closeTrumps(); else LL.Game.pause(); } else if (U.now === 'book') $('#bookClose').click(); else if (U.now === 'after') LL.Game.home(); else return false;
    return true;
  };
  U.$ = $; U.esc = esc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
