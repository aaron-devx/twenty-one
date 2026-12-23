/* Twenty-One: Elo, ranks, coins, card skins, and what the game remembers.
   Everything is kept in this browser. The other names on the ladder are computer rivals. */
(function (root) {
  const LL = root.LL = root.LL || {};
  const KEY = 'leadline.v1';                                  // the name from the first version, so nobody loses their progress

  const TIERS = [['Rookie', 0], ['Regular', 880], ['Gambler', 940], ['Card Sharp', 1000], ['High Roller', 1055], ['Cutthroat', 1105], ['Executioner', 1155], ['The House', 1205]].map(([name, from]) => ({ name, from }));
  const START = 1000;
  const PURSE = 20000;                                        // the coins everybody starts with. A game begun with the first 200 gets the rest once

  function tierOf(elo) {
    let i = 0; while (i + 1 < TIERS.length && elo >= TIERS[i + 1].from) i++;
    const t = TIERS[i], top = i === TIERS.length - 1, lo = i ? t.from : 820, hi = top ? t.from + 60 : TIERS[i + 1].from;
    const f = Math.min(.999, Math.max(0, (elo - lo) / (hi - lo))), part = top ? 0 : 3 - Math.floor(f * 3);
    return { i, name: t.name, part, full: top ? t.name : t.name + ' ' + ['', 'I', 'II', 'III'][part], from: lo, to: hi, step: i * 3 + (top ? 0 : 3 - part) };
  }
  const expect = (a, b) => 1 / (1 + Math.pow(10, (b - a) / 400));
  const kOf = (elo, games) => games < 10 ? 48 : elo >= 1200 ? 16 : 24;
  const gain = (elo, foe, games, won) => { const d = Math.round(kOf(elo, games) * ((won ? 1 : 0) - expect(elo, foe))); return won ? Math.max(1, d) : Math.min(-1, d); };

  // How strong a rating plays: guesses per move, slips, use of special cards. Measured over 40,000 matches.
  const SKILL = [[558, 1, .40, .2], [681, 1, .28, .45], [870, 2, .18, .7], [972, 3, .10, .9], [1060, 6, .05, 1], [1120, 12, .02, 1], [1185, 24, 0, 1], [1216, 64, 0, 1], [1228, 160, 0, 1]];
  function botFor(r) {
    let a = SKILL[0], b = SKILL[0]; for (const q of SKILL) { if (q[0] <= r.str) a = q; b = q; if (q[0] >= r.str) break; }
    const f = b[0] === a[0] ? 0 : (r.str - a[0]) / (b[0] - a[0]), mix = i => a[i] + (b[i] - a[i]) * f;
    return { N: Math.max(1, Math.round(Math.exp(Math.log(a[1]) + (Math.log(b[1]) - Math.log(a[1])) * f))), slip: mix(2), gear: mix(3) };
  }

  // --- memory ---
  const fresh = () => ({
    v: 1, name: '', elo: START, best: START, games: 0, wins: 0, losses: 0, run: 0, bestRun: 0, last: -1,
    rivals: LL.RIVALS.map((r, i) => ({ elo: Math.round(r.str + Math.sin(i * 12.9) * 14), wins: 30 + Math.floor((Math.sin(i * 78.2) * .5 + .5) * 160 + Math.max(0, r.str - 850) * .55), run: 0, best: 3 + Math.floor((Math.sin(i * 41.3) * .5 + .5) * 5 + Math.max(0, r.str - 900) / 50) })),
    coins: PURSE, purse: PURSE, owned: ['paper'], skin: 'paper', tone: 0,
    set: { music: .6, sound: .8, voice: .8, calm: false, look: 'sensor' }
  });
  let data = null;
  function load() {
    if (data) return data;
    data = fresh();
    try {
      const d = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (d && d.v === 1) { const set = Object.assign(data.set, d.set || {}), rv = data.rivals; Object.assign(data, d); data.set = set; if (d.coins >= 0 && !d.purse) data.coins = d.coins + PURSE - 200; if (!Array.isArray(d.rivals) || d.rivals.length !== rv.length) data.rivals = rv; if (!Array.isArray(data.owned) || !data.owned.includes('paper')) data.owned = ['paper']; if (!data.owned.includes(data.skin)) data.skin = 'paper'; }
    } catch (e) { /* no storage here: the game still runs, it just forgets */ }
    return data;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* same */ } }
  const reset = () => { const set = load().set, name = data.name; data = fresh(); data.set = set; data.name = name; save(); dropMatch(); };

  // The duel in progress, so a reload doesn't lose it.
  const MK = 'leadline.duel';
  function keepMatch(m) { try { localStorage.setItem(MK, JSON.stringify(m)); } catch (e) { /* same */ } }
  function heldMatch() { try { const m = JSON.parse(localStorage.getItem(MK) || 'null'); return m && m.s && m.s.v === 3 && m.s.phase !== 'over' ? m : null; } catch (e) { return null; } }
  function dropMatch() { try { localStorage.removeItem(MK); } catch (e) { /* same */ } }

  // --- the ladder ---
  // The strongest one only sits down with somebody who has earned it.
  function findRival() {
    const d = load(), open = LL.RIVALS.filter(r => r.id !== d.last && (r.look !== 'dealer' || d.elo >= 1140));
    let w = 55; for (; ;) { const near = open.filter(r => Math.abs(d.rivals[r.id].elo - d.elo) <= w); if (near.length >= 4 || w > 600) return near[Math.floor(Math.random() * near.length)]; w += 25; }
  }
  // left: I walked out. That costs Elo and pays nothing.
  function record(r, won, left) {
    const d = load(), foe = d.rivals[r.id], was = d.elo, foeWas = foe.elo, before = tierOf(was);
    const g = gain(was, foe.elo, d.games, won); d.elo = Math.max(100, was + g); foe.elo = Math.max(100, foe.elo + Math.round(16 * ((won ? 0 : 1) - expect(foeWas, was))));
    d.games++; if (won) { d.wins++; d.run++; d.bestRun = Math.max(d.bestRun, d.run); foe.run = 0; } else { d.losses++; d.run = 0; foe.wins++; foe.run++; foe.best = Math.max(foe.best, foe.run); }
    d.best = Math.max(d.best, d.elo); d.last = r.id;
    const coins = left ? 0 : won ? 100 + Math.round(Math.max(0, foeWas - 800) / 10) : 40; d.coins += coins;
    others(); save();
    const after = tierOf(d.elo);
    return { coins, was, now: d.elo, delta: d.elo - was, before, after, moved: Math.sign(after.step - before.step) };
  }
  // --- card skins ---
  const owns = id => load().owned.includes(id);
  function buy(id) {
    const d = load(), skin = LL.SKINS.find(x => x.id === id);
    if (!skin || owns(id) || d.coins < skin.price) return false;
    d.coins -= skin.price; d.owned.push(id); d.skin = id; save(); return true;
  }
  function wear(id) { if (!owns(id)) return false; load().skin = id; save(); return true; }

  // While you play, the others play each other.
  function others() {
    const d = load(), n = d.rivals.length;
    for (let k = 0; k < 14; k++) {
      const a = Math.floor(Math.random() * n), b = Math.min(n - 1, Math.max(0, a + Math.round((Math.random() - .5) * 12))); if (a === b) continue;
      const A = d.rivals[a], B = d.rivals[b], w = Math.random() < expect(LL.RIVALS[a].str, LL.RIVALS[b].str), q = Math.round(12 * ((w ? 1 : 0) - expect(A.elo, B.elo)));
      A.elo += q; B.elo -= q; const W = w ? A : B, X = w ? B : A; W.wins++; W.run++; W.best = Math.max(W.best, W.run); X.run = 0;
    }
  }
  function board(by) {
    const d = load(), rows = LL.RIVALS.map(r => ({ name: r.name, look: r.look, tone: r.tone, elo: d.rivals[r.id].elo, wins: d.rivals[r.id].wins, run: d.rivals[r.id].best }));
    rows.push({ name: d.name || 'You', look: 'you', tone: d.tone || 0, elo: d.elo, wins: d.wins, run: d.bestRun, me: true });
    const k = by === 'wins' ? 'wins' : by === 'run' ? 'run' : 'elo'; rows.sort((a, b) => b[k] - a[k] || b.elo - a.elo); rows.forEach((r, i) => { r.at = i + 1; });
    return rows;
  }

  LL.Ladder = { TIERS, START, tierOf, gain, expect, botFor, load, save, reset, findRival, record, board, owns, buy, wear, keepMatch, heldMatch, dropMatch };
  if (typeof module !== 'undefined') module.exports = LL;
})(typeof globalThis !== 'undefined' ? globalThis : this);
