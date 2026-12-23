// The question about movement that a page around the game may ask: once, before the match, only on a phone.
module.exports = async (page) => {
  const out = [], ok = (n, v) => out.push((v ? 'ok   ' : 'FAIL ') + n); const touch = process.env.TOUCH === '1';
  for (const answer of ['granted', 'denied', 'unavailable', 'slow']) {
    await page.addInitScript(a => { window.asks = 0; window.heard = 0; const add = window.addEventListener; window.addEventListener = function (t, ...r) { if (t === 'deviceorientation') window.heard++; return add.call(this, t, ...r); }; let st = a === 'unavailable' ? a : a === 'slow' ? 'granted' : 'prompt'; window.LL = { Host: { motion: async () => { if (a === 'slow') await new Promise(f => setTimeout(f, 90000)); return { state: async () => st, request: async () => { window.asks++; await new Promise(f => setTimeout(f, 400)); st = a; return a; } }; } } }; }, answer);
    await page.reload(); await page.waitForFunction(() => LL.Game && LL.Game.ready, null, { timeout: 60000 }); await page.evaluate(() => { LL.Game.manual = true; LL.Room.sharp = .5; LL.Room.resize(); }); await page.waitForTimeout(100);
    const b = page.locator('#menuList button').first(); const t0 = Date.now(); if (touch) await b.tap(); else await b.click(); await page.waitForFunction(() => LL.UI.now !== 'menu' || LL.Room.fx.dark > 0 || LL.Clock.busy, null, { timeout: 3000 }).catch(() => {});
    await page.evaluate(async () => { for (let i = 0; i < 25; i++) { LL.Game.step(.05); await new Promise(f => setTimeout(f, 40)); } }); const r = await page.evaluate(() => ({ now: LL.UI.now, asks, heard, sensor: LL.Look.sensor }));
    ok((touch ? 'phone ' : 'mouse ') + answer + ' ' + JSON.stringify(r), r.now === 'versus' && r.asks === (touch && (answer === 'granted' || answer === 'denied') ? 1 : 0) && r.heard === (touch && answer === 'granted' ? 1 : 0) && (answer !== 'unavailable' || !touch || r.sensor === 'none'));
    if (touch && answer === 'unavailable') { await page.evaluate(() => { LL.Game.home(); LL.UI.book('Settings'); }); ok('no switch for it in the settings', await page.evaluate(() => !document.querySelector('#setLook'))); }
  }
  console.log(out.join('\n'));
};
