// Many whole duels played by the computer for both sides, clock stepped fast, nothing drawn except now and then.
module.exports = async (page, shot) => {
  const kind = process.env.KIND, secs = +(process.env.SECS || 45), errs = []; page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  await page.waitForFunction(() => LL.Game.ready, null, { timeout: 60000 });
  await page.evaluate(() => { LL.Game.manual = true; LL.Room.testing = true; LL.Room.sharp = .5; LL.Room.resize(); });
  const r = await page.evaluate(async ([kind, secs]) => {
    const t0 = performance.now(), log = [], bot = { }, hop = async () => { for (let i = 0; i < 6; i++) await null; }, mem = () => { const m = LL.Room.ren.info.memory; return [m.geometries, m.textures, LL.Room.scene.children.length, document.querySelectorAll('*').length]; };
    LL.Room.draw(); log.push(['start', ...mem()]); let n = 0, wins = 0, moves = 0, late = 0, trumps = 0, rounds = 0, longest = 0, skips = 0, times = [];
    const names = LL.RIVALS.map(r => r.name);
    while (performance.now() - t0 < secs * 1000) {
      const ranked = n % 2 === 0, name = names[Math.floor(Math.random() * names.length)]; let t = 0, seen = 0;
      if (ranked) LL.Game.ranked(); else LL.Game.practice(name, kind);
      const skip = n % 3 === 1, lvl = LL.Ladder.botFor(LL.RIVALS[Math.floor(Math.random() * LL.RIVALS.length)]);
      while (LL.UI.now !== 'after') {
        LL.Game.step(.1); t += .1; await hop(); if (skip && LL.UI.now === 'versus' && t > 1) { LL.Game.skip(); skips++; }
        if (LL.UI.wait) { const s = LL.UI.wait.s; if (Math.random() < .015) { late++; LL.UI.answer({ a: 'late' }); } else if (Math.random() < .3) { const a = LL.Bots.think(s, 0, lvl); moves++; if (a.a === 'special') { trumps++; LL.UI.openTrumps(); } LL.UI.answer(a); } }
        if (++seen % 400 === 0) { LL.Room.draw(); await new Promise(f => setTimeout(f, 0)); } if (t > 1500) throw new Error('stuck ' + JSON.stringify([LL.UI.now, LL.UI.match && LL.UI.match.phase, LL.UI.match && LL.UI.match.turn]));
      }
      times.push(Math.round(t)); rounds += LL.UI.match.round; if (LL.UI.match.winner === 0) wins++; n++; longest = Math.max(longest, LL.UI.match.round);
      for (let i = 0; i < 12; i++) { LL.Game.step(.1); await hop(); } LL.Room.draw();
      if (n % 2 === 0) { LL.Game.home(); for (let i = 0; i < 12; i++) { LL.Game.step(.1); await hop(); } LL.Room.draw(); log.push([n, ...mem()]); }
    }
    return { n, wins, rounds, longest, moves, trumps, late, skips, avg: times.reduce((a, b) => a + b, 0) / n, first: log[1], last: log[log.length - 1], start: log[0], loops: LL.Sound.state };
  }, [kind, secs]);
  console.log(kind, JSON.stringify(r), 'errors:', errs.length, errs.slice(0, 3).join(' || '));
};
