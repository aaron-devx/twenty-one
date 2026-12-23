// Real mouse and keyboard on a real match.
module.exports = async (page, shot) => {
  const kind = process.env.KIND || 'saw', out = []; const ok = (name, v) => { out.push((v ? 'ok   ' : 'FAIL ') + name); if (!v) console.log('FAIL', name); };
  await page.waitForFunction(() => LL.Game.ready, null, { timeout: 60000 });
  await page.evaluate(() => { LL.Game.manual = true; LL.Room.testing = true; LL.Room.sharp = 1; LL.Room.resize(); window.run = async (secs, dt) => { dt = dt || 1 / 30; for (let t = 0; t < secs; t += dt) { LL.Game.step(dt); await null; await null; await null; await null; } LL.Room.draw(); }; });
  await page.evaluate(() => run(.5));
  await page.evaluate(kind => { LL.Game.practice('glassjaw', kind); }, kind);
  await page.evaluate(() => run(1)); await page.keyboard.press('Space');                 // skip the photographs
  await page.evaluate(() => run(1));
  const mine = async () => { for (let i = 0; i < 60; i++) { if (await page.evaluate(() => !!LL.UI.wait)) return true; if (await page.evaluate(() => LL.UI.now !== 'match')) return false; await page.evaluate(() => run(.4)); } return false; };
  ok('my turn comes', await mine());
  const st = () => page.evaluate(() => ({ panel: !!LL.UI.panel, ask: document.querySelector('#ask').hidden ? '' : document.querySelector('#ask').textContent, wait: !!LL.UI.wait, cards: LL.UI.last.p[0].cards.length, total: document.querySelector('#myTotal').textContent, hand: LL.UI.last.p[0].hand, tags: [...document.querySelectorAll('#tags span')].map(e => e.textContent), tv: LL.TV.rows, held: LL.Clock.held, time: document.querySelector('#time').textContent }));
  // look around
  await page.mouse.move(1200, 200); await page.evaluate(() => run(1)); const g1 = await page.evaluate(() => LL.Room.cam.rotation.y); await shot('look_right');
  await page.mouse.move(60, 600); await page.evaluate(() => run(1)); const g2 = await page.evaluate(() => LL.Room.cam.rotation.y); await shot('look_left'); ok('head turns with the mouse ' + g1.toFixed(2) + ' ' + g2.toFixed(2), g1 < -.3 && g2 > .3);
  await page.mouse.move(640, 420); await page.evaluate(() => run(.8));
  let a = await st(); const before = a.cards;
  await page.mouse.click(640, 420); await page.evaluate(() => run(.2)); a = await st(); ok('left click asks Draw? (' + a.ask + ')', a.ask === 'Draw?' && a.wait); await shot('ask_draw');
  await page.mouse.click(700, 430, { button: 'right' }); await page.evaluate(() => run(.2)); a = await st(); ok('right click asks Stay? (' + a.ask + ')', a.ask === 'Stay?' && a.wait);
  await page.evaluate(() => run(3)); a = await st(); ok('the question goes away', a.ask === '' && a.wait);
  // the trump panel
  await page.keyboard.press('Space'); await page.evaluate(() => run(.4)); a = await st(); ok('space opens the panel, tags ' + a.tags.join(), a.panel && a.tags.length > 2 && a.tags.includes('H')); await shot('panel');
  const n = await page.evaluate(() => document.querySelectorAll('#tiles .tile').length); ok('tiles ' + n + ' = hand ' + a.hand.length, n === a.hand.length);
  if (n > 1) { const box = await page.locator('#tiles .tile').nth(1).boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.evaluate(() => run(.2)); const name = await page.evaluate(() => [document.querySelector('#about h3').textContent, LL.GEAR_BY_ID[LL.UI.last.p[0].hand[1]].name, document.querySelector('#about p').textContent]); ok('hover shows ' + name.join(' | '), name[0] === name[1]); await shot('panel_hover'); }
  await page.keyboard.press('Space'); await page.evaluate(() => run(.2)); a = await st(); ok('space closes it', !a.panel);
  // use one that can be used
  const usable = await page.evaluate(() => LL.UI.last.p[0].hand.findIndex(id => !LL.Rules.check(LL.UI.wait.s, 0, id)));
  if (usable >= 0) {
    await page.keyboard.press('Space'); await page.evaluate(() => run(.3)); const t = page.locator('#tiles .tile').nth(usable), id = a.hand[usable]; await t.click(); await page.evaluate(() => run(.2)); await shot('use_ask'); a = await st(); ok('first click asks', a.wait && a.panel && await page.evaluate(() => !!document.querySelector('#tiles .tile.ask')));
    await t.click(); await page.evaluate(() => run(.5)); await shot('use_done'); const used = await page.evaluate(id => ({ hand: LL.UI.last.p[0].hand, shown: !document.querySelector('#played').hidden, text: document.querySelector('#played').textContent }), id); ok('second click uses ' + id + ' (' + used.text + ')', used.shown);
    await page.evaluate(() => run(2.4)); ok('still my turn after a trump', await mine());
  }
  a = await st(); const had = a.cards; const can = await page.evaluate(() => LL.Rules.canDraw(LL.UI.wait.s, 0));
  if (can) { await page.mouse.click(640, 420); await page.evaluate(() => run(.15)); await page.mouse.click(640, 420); await page.evaluate(() => run(.12)); await shot('draw_sure'); await page.evaluate(() => run(1.2)); a = await st(); ok('two clicks draw: ' + had + ' -> ' + a.cards + ' ' + a.total, a.cards === had + 1); await shot('drawn'); }
  // the clock: do nothing
  if (await mine()) { await page.evaluate(() => run(19)); await shot('near'); a = await st(); ok('after 19 s: ' + a.time + ' ' + a.tv, +a.time <= 11); await page.evaluate(() => run(6)); await shot('hurry'); a = await st(); ok('hurry up ' + a.tv, /HURRY/.test(a.tv)); await page.evaluate(() => run(5.6)); await shot('late'); a = await st(); ok('too late ' + a.tv + ' ' + a.total, /LATE/.test(a.tv) && a.total === 'TOO LATE'); await page.evaluate(() => run(3)); await shot('late2'); await page.evaluate(() => run(3)); await shot('late3'); }
  ok('next round comes', await mine()); await shot('next');
  // pause
  await page.keyboard.press('Escape'); await page.evaluate(() => run(.3)); a = await st(); ok('paused', a.held); await shot('pause'); const was = a.time; await page.evaluate(() => run(3)); a = await st(); ok('time stands still ' + was + ' ' + a.time, a.time === was);
  await page.locator('#choice button').nth(0).click(); await page.evaluate(() => run(.3)); a = await st(); ok('resumed', !a.held);
  console.log(out.join('\n'));
};
