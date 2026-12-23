module.exports = async (page) => {
  for (let i = 0; i < 2; i++) {
    await page.addInitScript(() => { window.T0 = performance.now(); addEventListener('load', () => { window.TL = performance.now(); }); });
    await page.reload(); await page.waitForFunction(() => window.LL && LL.Game && LL.Game.ready, null, { timeout: 60000 });
    console.log(await page.evaluate(() => { const t = performance.now(), r = performance.getEntriesByType('paint').map(p => p.name + ' ' + Math.round(p.startTime)); return JSON.stringify({ ready: Math.round(t), load: Math.round(window.TL || 0), paint: r }); }));
  }
  const parts = await page.evaluate(() => { const A = LL.Art.Paint, out = {}; for (const k of Object.keys(A)) { const t = performance.now(); A[k](); out[k] = Math.round(performance.now() - t); } for (const [n, f] of [['avatar', () => LL.Avatar.build('dealer', 0)], ['skin set', () => { for (let i = 1; i <= 11; i++) LL.Skins.paint('paper', i); }]]) { const t = performance.now(); f(); out[n] = Math.round(performance.now() - t); } return out; }); console.log(JSON.stringify(parts));
};
