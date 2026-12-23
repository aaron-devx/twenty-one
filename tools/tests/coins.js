// Everybody starts with 20,000 coins. Games begun with 200 get the rest exactly once.
module.exports = async (page, shot) => {
  const out = [], ok = (name, v) => { out.push((v ? 'ok   ' : 'FAIL ') + name); };
  const prep = async () => { await page.waitForFunction(() => LL.Game.ready, null, { timeout: 60000 }); await page.evaluate(() => { LL.Game.manual = true; LL.Room.testing = true; LL.Room.sharp = 1; LL.Room.resize(); window.run = async (secs, dt) => { dt = dt || 1 / 30; for (let t = 0; t < secs; t += dt) { LL.Game.step(dt); await null; await null; await null; await null; } LL.Room.draw(); }; }); };
  const again = async () => { await page.reload(); await prep(); }, coins = () => page.evaluate(() => LL.Ladder.load().coins), shown = () => page.evaluate(() => document.querySelectorAll('#purse b')[1].textContent), put = d => page.evaluate(d => { localStorage.clear(); if (d) localStorage.setItem('leadline.v1', JSON.stringify(d)); }, d), save = () => page.evaluate(() => LL.Ladder.save());
  const T = await page.evaluate(() => navigator.maxTouchPoints > 0), press = async l => T ? l.tap() : l.click();
  await prep(); await page.evaluate(() => run(.4)); await shot('new'); ok('a new game: ' + await shown(), await coins() === 20000 && await shown() === '20,000');
  await save(); await again(); ok('still so after a reload: ' + await coins(), await coins() === 20000);
  // a game begun with 200, a match played, a skin bought
  const now = { v: 1, name: 'Alex', elo: 1031, best: 1031, games: 2, wins: 1, losses: 1, run: 1, bestRun: 1, last: 3, coins: 190, owned: ['paper', 'slate'], skin: 'slate', tone: 1, set: { music: .5 } };
  await put(now); await again(); const d = await page.evaluate(() => { const d = LL.Ladder.load(); return [d.name, d.elo, d.wins, d.owned.join(), d.skin, d.tone, d.set.music, d.set.sound]; });
  ok('a game begun with 200 and now at 190: ' + await coins(), await coins() === 19990); ok('the rest of it is untouched: ' + d.join(' '), d.join(' ') === 'Alex 1031 1 paper,slate slate 1 0.5 0.8');
  await again(); ok('reloaded before anything was saved: ' + await coins(), await coins() === 19990);
  await save(); await again(); await save(); await again(); ok('not given twice: ' + await coins(), await coins() === 19990);
  // spending it
  await page.evaluate(() => run(.3)); await press(page.locator('#menuList button', { hasText: 'Skins' })); await page.evaluate(() => run(2.2)); await shot('skins'); const price = await page.evaluate(() => [...document.querySelectorAll('.skins button')].map(b => b.querySelector('i:last-child').textContent)); console.log(price.join(' | ')); ok('nothing is too dear', await page.evaluate(() => !document.querySelector('.skins .poor')));
  await press(page.locator('.skins button[data-s="static"]')); await page.evaluate(() => run(.2)); await shot('buy'); const q = await page.evaluate(() => document.querySelector('#choice h3').textContent); ok(q, /for 8,000 coins\?$/.test(q)); await press(page.locator('#choice button').first()); await page.evaluate(() => run(.3)); ok('bought: ' + await coins() + ' ' + await page.evaluate(() => document.querySelector('#bookCoins').textContent), await coins() === 11990);
  await again(); ok('spent coins stay spent: ' + await coins(), await coins() === 11990 && await page.evaluate(() => LL.Ladder.load().skin) === 'static');
  // the end of a ranked match
  await page.evaluate(() => { const r = LL.RIVALS[3], rec = LL.Ladder.record(r, true); LL.UI.after(true, 'You win', rec, [['Play again', () => {}], ['Menu', () => {}]]); return run(2.2); }); await shot('after'); ok('after a match: ' + await page.evaluate(() => document.querySelector('#after dl').innerText.replace(/\s+/g, ' ')), await page.evaluate(() => document.querySelector('#after dl').textContent.includes(LL.Ladder.load().coins.toLocaleString('en-US')) && document.querySelector('#after dl').textContent.includes(String(LL.Ladder.load().elo))));
  // the first version kept no coins
  await put({ v: 1, elo: 1234, best: 1250, wins: 9, losses: 4, run: 2, bestRun: 3, played: 13 }); await again(); ok('a save without coins: ' + await coins(), await coins() === 20000 && await page.evaluate(() => LL.Ladder.load().elo) === 1234);
  await page.evaluate(() => LL.Ladder.reset()); ok('after erasing: ' + await coins(), await coins() === 20000);
  console.log(out.join('\n'));
};
