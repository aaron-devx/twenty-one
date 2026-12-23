/* Twenty-One: the rules, with no drawing or sound in this file.
   A match is one plain object (s). Actions change it and return a list of events for the screen to play.
   One deck of 1 to 11 for both players, closest to 21 wins the round. The loser goes down by the bet; whoever reaches 0 dies.
   cfg.shared: one machine between the two (saw, water), so what one loses the other gains.
   Without it (electric chair) each has a meter: only the loser moves, and raising the bet hits the opponent only. */
(function (root) {
  const LL = root.LL = root.LL || {};
  const DEFAULTS = { goal: 21, low: 1, high: 11, start: 7, perRound: 2, luck: .2, handCap: 8, railCap: 5, stake: 1, step: 1, special: true, shared: true, machine: 'saw' };

  function rnd(s) { s.rng = (s.rng + 0x6D2B79F5) | 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function shuffle(s, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  const card = id => LL.GEAR_BY_ID[id];

  // --- reading the table ---
  function total(p) { let t = 0; for (const c of p.cards) t += c.n; return t; }
  function shown(p) { let sum = 0, hidden = 0; for (const c of p.cards) if (c.up) sum += c.n; else hidden++; return { sum, hidden }; }
  function goal(s) { let g = s.cfg.goal, at = -1; for (const p of s.p) for (const x of p.rail) { const c = card(x.id); if (c.goal && x.seq > at) { at = x.seq; g = c.goal; } } return g; }
  function stake(s) { let n = s.stake; for (const p of s.p) for (const x of p.rail) n += card(x.id).stake || 0; return n; }
  // What this seat goes down by if it loses the round now.
  function bet(s, i) {
    let n = s.stake;
    for (const x of s.p[1 - i].rail) n += card(x.id).stake || 0;
    if (s.cfg.shared !== false) for (const x of s.p[i].rail) n += card(x.id).stake || 0;
    return Math.max(0, n - saved(s.p[i]));
  }
  function saved(p) { let n = 0; for (const x of p.rail) n += card(x.id).save || 0; return n; }
  const last = p => p.cards.length > 1 ? p.cards.length - 1 : -1;      // your first card can't be touched, except by New hand
  const spared = s => s.p.some(p => p.rail.some(x => x.id === 'spare'));
  const canDraw = (s, i) => s.deck.length > 0 && total(s.p[i]) < goal(s);
  // The number that gets closest without going over; if none fits, the smallest left.
  function bestCard(s, i) { const room = goal(s) - total(s.p[i]); let b = -1; for (const n of s.deck) if (n <= room && n > b) b = n; return b > 0 ? b : Math.min(...s.deck); }

  // --- the result of a round, without changing anything ---
  function result(s, late) {
    const g = goal(s), t = [total(s.p[0]), total(s.p[1])], over = [t[0] > g, t[1] > g]; let w = -1;
    if (late != null) w = 1 - late; else if (over[0] !== over[1]) w = over[0] ? 1 : 0; else if (t[0] !== t[1]) w = (over[0] ? t[0] < t[1] : t[0] > t[1]) ? 0 : 1;
    const r = { goal: g, totals: t, over, winner: w, n: 0, late: late == null ? -1 : late };
    if (w >= 0) r.n = bet(s, 1 - w);
    return r;
  }

  function dealSpecial(s, i) {
    const p = s.p[i]; if (!s.cfg.special || p.hand.length >= s.cfg.handCap) return null;
    let all = 0; for (const g of LL.GEAR) all += g.odds; let id = null;
    for (let k = 0; k < 4; k++) { let x = rnd(s) * all; for (const g of LL.GEAR) { x -= g.odds; if (x < 0) { id = g.id; break; } } if (!p.hand.includes(id)) break; }
    p.hand.push(id); return id;
  }

  // --- events ---
  const look = s => ({ round: s.round, stake: stake(s), goal: goal(s), deck: s.deck.length, turn: s.turn, bets: [bet(s, 0), bet(s, 1)], p: s.p.map(p => ({ left: p.left, hand: p.hand.slice(), cards: p.cards.map(c => ({ n: c.n, up: c.up })), rail: p.rail.map(x => ({ id: x.id, seq: x.seq })), total: total(p), shown: shown(p) })) });
  function emit(s, out, e) { e.s = look(s); out.push(e); }

  function newMatch(o) {
    o = o || {}; const cfg = Object.assign({}, DEFAULTS, o.cfg || {});
    const s = { v: 3, cfg, rng: (o.seed == null ? Math.random() * 4294967296 : o.seed) | 0, script: o.script || null, p: [0, 1].map(() => ({ left: cfg.start, hand: [], cards: [], rail: [], said: 0 })), deck: [], round: 0, stake: 0, seq: 0, first: 0, turn: 0, stays: 0, phase: 'between', winner: -1, last: null };
    s.first = o.first == null ? (rnd(s) < .5 ? 0 : 1) : o.first; return s;
  }
  function deal(s) {
    const out = [], g = s.cfg; s.round++; s.stake = g.stake + g.step * (s.round - 1); s.deck = []; for (let i = g.low; i <= g.high; i++) s.deck.push(i); shuffle(s, s.deck);
    const set = s.script && s.script[s.round - 1]; if (set) s.deck = s.deck.filter(x => !set.includes(x)).concat(set.slice().reverse());
    for (const p of s.p) { p.cards = []; p.rail = []; p.said = 0; } emit(s, out, { t: 'round' });
    for (let up = 0; up < 2; up++) for (let k = 0; k < 2; k++) s.p[k].cards.push({ n: s.deck.pop(), up: up === 1 }); emit(s, out, { t: 'deal' });
    for (let k = 0; k < g.perRound; k++) for (let i = 0; i < 2; i++) { const id = dealSpecial(s, i); if (id) emit(s, out, { t: 'got', who: i, id }); }
    s.stays = 0; s.phase = 'act'; s.turn = s.first; emit(s, out, { t: 'turn', who: s.turn }); return out;
  }

  // '' if the card can be played now, else why not.
  function check(s, who, id) {
    const me = s.p[who], foe = s.p[1 - who], c = card(id);
    if (s.phase !== 'act' || s.turn !== who) return 'Not your turn'; if (c.stays && me.rail.length >= s.cfg.railCap) return 'No room';
    if (c.n || id === 'best' || id === 'hide') return canDraw(s, who) ? '' : 'Over'; if (id === 'back') return last(me) >= 0 ? '' : 'Nothing'; if (id === 'toss') return last(foe) >= 0 ? '' : 'Nothing';
    if (id === 'swap') return last(me) >= 0 && last(foe) >= 0 ? '' : 'Nothing'; if (id === 'push') return s.deck.length ? '' : 'Nothing'; if (id === 'snip' || id === 'snap') return foe.rail.length ? '' : 'Nothing'; if (id === 'spare') return spared(s) ? 'Already' : ''; if (c.goal) return goal(s) === c.goal ? 'Already' : ''; return '';
  }
  function act(s, who, a) {
    const out = [], me = s.p[who], no = w => { const e = new Error(w); e.rule = true; throw e; };
    if (s.phase !== 'act') no('The round is over'); if (s.turn !== who) no('Not your turn');
    if (a.a === 'draw') {
      if (!canDraw(s, who)) no('You can\u2019t draw'); const n = s.deck.pop(); me.cards.push({ n, up: true }); s.stays = 0; me.said = 0; emit(s, out, { t: 'draw', who, n });
      if (rnd(s) < s.cfg.luck) { const id = dealSpecial(s, who); if (id) emit(s, out, { t: 'got', who, id }); } next(s, out);
    } else if (a.a === 'stay') { s.stays++; me.said = 1; emit(s, out, { t: 'stay', who }); if (s.stays >= 2) settle(s, out, result(s)); else next(s, out); }
    else if (a.a === 'late') { emit(s, out, { t: 'late', who }); settle(s, out, result(s, who)); }
    else if (a.a === 'special') { if (!me.hand.includes(a.id)) no('You don\u2019t have that'); const w = check(s, who, a.id); if (w) no(w); play(s, out, who, a.id); }
    else no('Unknown move');
    return out;
  }
  const next = (s, out) => { s.turn = 1 - s.turn; emit(s, out, { t: 'turn', who: s.turn }); };
  function play(s, out, who, id) {
    const me = s.p[who], foe = s.p[1 - who], c = card(id), e = { t: 'play', who, id }, putBack = (p, i) => { const n = p.cards.splice(i, 1)[0].n; s.deck.push(n); shuffle(s, s.deck); return n; };
    me.hand.splice(me.hand.indexOf(id), 1); s.stays = 0;
    if (c.n || id === 'best') { const n = c.n || bestCard(s, who), at = s.deck.indexOf(n); e.n = n; if (at < 0) e.miss = true; else { s.deck.splice(at, 1); me.cards.push({ n, up: true }); } }
    else if (id === 'hide') me.cards.push({ n: s.deck.pop(), up: false });
    else if (id === 'back') putBack(me, last(me)); else if (id === 'toss') putBack(foe, last(foe));
    else if (id === 'swap') { const i = last(me), j = last(foe), t = me.cards[i].n; me.cards[i] = { n: foe.cards[j].n, up: true }; foe.cards[j] = { n: t, up: true }; }
    else if (id === 'fresh') { while (me.cards.length) putBack(me, 0); me.cards.push({ n: s.deck.pop(), up: false }, { n: s.deck.pop(), up: true }); }
    else if (id === 'push') { e.n = s.deck.pop(); foe.cards.push({ n: e.n, up: true }); }
    else if (id === 'snip' || id === 'snap') e.gone = foe.rail.pop().id;
    else if (id === 'gift') { /* only the new cards, below */ }
    else { if (c.goal) for (const p of s.p) p.rail = p.rail.filter(x => !card(x.id).goal); me.rail.push({ id, seq: ++s.seq }); }
    emit(s, out, e); for (const [w, k] of [[who, c.mine], [1 - who, c.theirs]]) for (let i = 0; i < (k || 0); i++) { const x = dealSpecial(s, w); if (x) emit(s, out, { t: 'got', who: w, id: x }); }
  }
  function settle(s, out, r) {
    s.phase = 'between'; s.last = r; emit(s, out, { t: 'showdown', r });
    if (r.winner >= 0 && r.n > 0) {
      const w = s.p[r.winner], l = s.p[1 - r.winner], from = [s.p[0].left, s.p[1].left], safe = r.n >= l.left && spared(s), n = safe ? l.left - 1 : Math.min(r.n, l.left); l.left -= n; if (s.cfg.shared !== false) w.left += n;
      if (safe) emit(s, out, { t: 'spared', who: 1 - r.winner }); if (n > 0) emit(s, out, { t: 'sink', who: 1 - r.winner, n, from, dead: l.left <= 0 });
      if (l.left <= 0) { s.phase = 'over'; s.winner = r.winner; emit(s, out, { t: 'over', winner: r.winner }); return; }
    }
    s.first = 1 - s.first;
  }
  function forfeit(s, who) { const out = []; if (s.phase === 'over') return out; s.phase = 'over'; s.winner = 1 - who; emit(s, out, { t: 'over', winner: 1 - who }); return out; }

  LL.Rules = { DEFAULTS, newMatch, deal, act, check, forfeit, total, shown, goal, stake, bet, saved, spared, last, canDraw, bestCard, result, look, card };
  if (typeof module !== 'undefined') module.exports = LL;
})(typeof globalThis !== 'undefined' ? globalThis : this);
