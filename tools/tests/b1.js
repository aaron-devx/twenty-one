// The pages, the shop, a held match, an old save.
module.exports = async (page, shot) => {
  const out = [], ok = (name, v) => { out.push((v ? 'ok   ' : 'FAIL ') + name); };
  const prep = async () => { await page.waitForFunction(() => LL.Game.ready, null, { timeout: 60000 }); await page.evaluate(() => { LL.Game.manual = true; LL.Room.testing = true; LL.Room.sharp = 1; LL.Room.resize(); window.run = async (secs, dt) => { dt = dt || 1 / 30; for (let t = 0; t < secs; t += dt) { LL.Game.step(dt); await null; await null; await null; await null; } LL.Room.draw(); }; }); };
  await prep(); const T = await page.evaluate(() => LL.UI.touch); const press = async l => T ? l.tap() : l.click();
  const go = async name => { await press(page.locator('#menuList button', { hasText: name })); await page.evaluate(() => run(2.2)); };
  const back = async () => { await press(page.locator('#bookClose')); await page.evaluate(() => run(.2)); ok('back to the menu', await page.evaluate(() => LL.UI.now) === 'menu'); };
  await page.evaluate(() => { const d = LL.Ladder.load(); d.coins = 900; LL.Ladder.save(); LL.Game.home(); return run(.2); });
  await go('Skins'); await shot('skins'); ok('12 skins', await page.locator('.skins button').count() === 12);
  const buy = await page.evaluate(() => { const d = LL.Ladder.load(), s = LL.SKINS.find(s => !LL.Ladder.owns(s.id) && s.price <= 900 && s.tier !== 'common'); return s && [s.id, s.price]; }); console.log('buying', JSON.stringify(buy));
  await press(page.locator('.skins button[data-s="' + buy[0] + '"]')); await page.evaluate(() => run(.2)); await shot('buy'); await press(page.locator('#choice button').first()); await page.evaluate(() => run(.2)); let d = await page.evaluate(() => { const d = LL.Ladder.load(); return [d.coins, d.skin, d.owned]; }); ok('bought: ' + JSON.stringify(d), d[0] === 900 - buy[1] && d[2].includes(buy[0]));
  await press(page.locator('.skins button[data-s="' + buy[0] + '"]')); await page.evaluate(() => run(.2)); d = await page.evaluate(() => LL.Ladder.load().skin); ok('worn: ' + d, d === buy[0]); await shot('skins2');
  await page.evaluate(() => { document.querySelector('#bookBody').scrollTop = 9999; }); await page.evaluate(() => run(1)); await shot('skins3'); await back();
  await go('Leaderboard'); await shot('board'); await press(page.locator('#bookTabs button').nth(3)); await page.evaluate(() => run(.3)); await shot('ranks'); await back();
  await go('Trump cards'); await shot('trumps'); await back();
  await go('Practice'); await shot('practice'); await back();
  await go('Settings'); await shot('settings'); await page.locator('#setName').fill('Alex'); await page.evaluate(() => document.activeElement.blur()); await press(page.locator('[data-t="2"]')); ok('name and outfit kept', await page.evaluate(() => { const d = LL.Ladder.load(); return d.name === 'Alex' && d.tone === 2; })); await back();
  // a ranked match, closed in the middle
  await go('Play'); await page.evaluate(() => run(.8)); await page.evaluate(() => LL.Game.skip()); await page.evaluate(() => run(1.5)); const mine = async () => { for (let i = 0; i < 70; i++) { if (await page.evaluate(() => !!LL.UI.wait)) return true; await page.evaluate(() => run(.4)); } return false; }; ok('ranked match runs', await mine());
  await page.evaluate(() => { const w = LL.UI.wait; LL.UI.answer({ a: LL.Rules.canDraw(w.s, 0) ? 'draw' : 'stay' }); return run(1.5); }); await mine(); const before = await page.evaluate(() => { const k = LL.UI.last; return JSON.stringify([k.p.map(p => [p.total, p.left, p.hand.length]), k.round]); });
  await page.reload(); await prep(); await page.evaluate(() => run(.3)); await shot('menu_held'); ok('menu says Resume', await page.locator('#menuList button').first().textContent() === 'Resume');
  await go('Resume'); ok('resumed on my turn', await mine()); const after = await page.evaluate(() => { const k = LL.UI.last; return JSON.stringify([k.p.map(p => [p.total, p.left, p.hand.length]), k.round]); }); ok('same table: ' + before + ' ' + after, before === after); await page.evaluate(() => run(.5)); await shot('resumed');
  // leaving a ranked match
  const elo = await page.evaluate(() => LL.Ladder.load().elo); await press(page.locator('#pause')); await page.evaluate(() => run(.2)); await press(page.locator('#choice button').nth(2)); await page.evaluate(() => run(.2)); await shot('leave'); await press(page.locator('#choice button').nth(1)); await page.evaluate(() => run(2)); await shot('left'); ok('leaving costs Elo', await page.evaluate(() => LL.Ladder.load().elo) < elo); await press(page.locator('#after button').nth(1)); await page.evaluate(() => run(.5)); ok('menu says Play', await page.locator('#menuList button').first().textContent() === 'Play');
  // a save from the live version
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('leadline.v1', JSON.stringify({ v: 1, elo: 1234, best: 1250, wins: 9, losses: 4, run: 2, bestRun: 3, played: 13 })); }); await page.reload(); await prep(); await page.evaluate(() => run(.3)); const old = await page.evaluate(() => { const d = LL.Ladder.load(); return [d.elo, d.wins, d.coins, d.skin, d.rivals.length]; }); ok('old save: ' + JSON.stringify(old), old[0] === 1234 && old[1] === 9 && old[2] === 20000);
  console.log(out.join('\n'));
};
