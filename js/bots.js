/* Twenty-One: how computer rivals think.
   A bot only uses what a person in its seat could see. It guesses the rest: it deals the unknown cards at random
   many times, plays each guess out, and picks the move that does best. */
(function (root) {
  const LL = root.LL = root.LL || {};
  const R = LL.Rules, rand = Math.random;
  const clone = s => ({ cfg: s.cfg, stake: s.stake, seq: s.seq, deck: s.deck.slice(), p: s.p.map(p => ({ left: p.left, said: p.said, hand: p.hand, cards: p.cards.map(c => ({ n: c.n, up: c.up })), rail: p.rail.slice() })) });
  const mix = a => { for (let i = a.length - 1; i > 0; i--) { const j = (rand() * (i + 1)) | 0, t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  function unseen(s, me) { const seen = {}; for (const c of s.p[me].cards) seen[c.n] = 1; for (const c of s.p[1 - me].cards) if (c.up) seen[c.n] = 1; const l = []; for (let i = s.cfg.low; i <= s.cfg.high; i++) if (!seen[i]) l.push(i); return l; }

  // Fill in the cards this seat can't see with a fair guess.
  function guess(s, me) {
    const o = clone(s), foe = o.p[1 - me], pool = unseen(s, me);
    for (let t = 0; t < 20; t++) {
      mix(pool); let q = 0; for (const c of foe.cards) if (!c.up) c.n = pool[q++];
      if (t === 19 || !(foe.said === 1 && R.total(foe) < R.goal(o) - 6 && rand() < .75)) { o.deck = pool.slice(q); break; }   // a rival who stayed is rarely that low
    }
    return o;
  }
  // A plain, sensible player, used to finish each guess.
  function plain(s, i) {
    if (!R.canDraw(s, i)) return false; const g = R.goal(s), t = R.total(s.p[i]); let bust = 0; for (const n of s.deck) if (n > g - t) bust++;
    if (bust / s.deck.length < .45) return true; const v = R.shown(s.p[1 - i]).sum; return v > t && v <= g;
  }
  function finish(s, turn, stays) { for (let k = 0; stays < 2 && k < 24; k++) { if (plain(s, turn)) { s.p[turn].cards.push({ n: s.deck.pop(), up: true }); stays = 0; } else stays++; turn = 1 - turn; } }
  function worth(s, me, r) { if (r.winner < 0) return 0; const l = s.p[1 - r.winner].left, u = r.n < l ? r.n : R.spared(s) ? l - 1 : l + 4; return r.winner === me ? u : -u; }
  function tryAct(s, me, draw, stays, N) {
    let u = 0, w = 0;
    for (let n = 0; n < N; n++) { const o = guess(s, me); if (draw) { o.p[me].cards.push({ n: o.deck.pop(), up: true }); finish(o, 1 - me, 0); } else finish(o, 1 - me, stays + 1); const r = R.result(o); u += worth(o, me, r); w += r.winner === me ? 1 : r.winner < 0 ? .5 : 0; }
    return { u: u / N, p: w / N, draw };
  }
  function best(s, me, stays, N) { const h = tryAct(s, me, false, stays, N); if (!R.canDraw(s, me)) return h; const d = tryAct(s, me, true, stays, N); return d.u > h.u ? d : h; }

  // What playing a special card would be worth.
  function withCard(s, me, id, base, N) {
    const c = clone(s), p = c.p[me], q = c.p[1 - me], g = R.card(id), left = unseen(s, me), M = Math.max(2, N >> 1);
    if (g.n) { if (!left.includes(g.n)) return -99; const hid = q.cards.filter(x => !x.up).length, chance = 1 - hid / left.length; p.cards.push({ n: g.n, up: true }); return chance * best(c, me, 0, N).u + (1 - chance) * base; }
    const over = f => { let u = 0; for (let i = 0; i < 5; i++) { const k = clone(s); f(guess(s, me), k.p[me], k.p[1 - me]); u += best(k, me, 0, M).u; } return u / 5; }, extra = R.DEFAULTS.handCap - p.hand.length;   // average over five guesses
    if (id === 'best') return over((o, a) => a.cards.push({ n: R.bestCard(o, me), up: true })); if (id === 'hide') return over((o, a) => a.cards.push({ n: o.deck.pop(), up: false })) + .1;
    if (id === 'push') return over((o, a, b) => b.cards.push({ n: o.deck.pop(), up: true })); if (id === 'fresh') return over((o, a) => { const d = mix(o.deck.concat(p.cards.map(x => x.n))); a.cards = [{ n: d[0], up: false }, { n: d[1], up: true }]; });
    if (id === 'gift') return base + .3 * (Math.min(2, extra + 1) - Math.min(2, R.DEFAULTS.handCap - q.hand.length)) + (p.hand.length > 5 ? .5 : 0);
    if (id === 'back') p.cards.splice(R.last(p), 1); else if (id === 'toss') q.cards.splice(R.last(q), 1);
    else if (id === 'swap') { const i = R.last(p), j = R.last(q), t = p.cards[i].n; p.cards[i] = { n: q.cards[j].up ? q.cards[j].n : left[(rand() * left.length) | 0], up: true }; q.cards[j] = { n: t, up: true }; }
    else if (id === 'snip' || id === 'snap') q.rail.pop(); else { if (g.goal) for (const x of c.p) x.rail = x.rail.filter(y => !R.card(y.id).goal); p.rail.push({ id, seq: ++c.seq }); }
    if (g.mine) return best(c, me, 0, N).u + .3;
    return best(c, me, 0, N).u;
  }

  // The one call the game makes. Returns the next move for the seat `me`.
  function think(s, me, bot) {
    const N = bot.N, p = s.p[me], b = best(s, me, s.stays, N);
    if (p.hand.length && rand() < (bot.gear == null ? 1 : bot.gear)) {
      let gain = Math.max(.3, (bot.keep || .75) - p.hand.length * .06), pick = null;
      for (const id of new Set(p.hand)) { if (R.check(s, me, id)) continue; const u = withCard(s, me, id, b.u, N) - b.u; if (u > gain) { gain = u; pick = id; } }
      if (pick) return { a: 'special', id: pick };
    }
    let draw = b.draw; if (bot.slip && rand() < bot.slip && R.canDraw(s, me)) draw = !draw;
    return { a: draw ? 'draw' : 'stay' };
  }
  LL.Bots = { think, best, guess };
  if (typeof module !== 'undefined') module.exports = LL;
})(typeof globalThis !== 'undefined' ? globalThis : this);
