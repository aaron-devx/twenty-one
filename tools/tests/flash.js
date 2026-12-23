// How often the picture flashes. A flash: up and down again by a tenth of full brightness or more, the dark side below .8. The limit is three in any second.
module.exports = async (page) => {
  const what = process.env.WHAT, kind = process.env.KIND || 'chair', secs = +(process.env.SECS || 9);
  await page.waitForFunction(() => LL.Game.ready, null, { timeout: 60000 });
  await page.evaluate(() => { LL.Game.manual = true; LL.Room.testing = true; LL.Room.sharp = 1; LL.Room.resize(); window.run = async (secs, dt) => { dt = dt || 1 / 30; for (let t = 0; t < secs; t += dt) { LL.Game.step(dt); await null; await null; await null; await null; } LL.Room.draw(); };
    const c = document.createElement('canvas'); c.width = 48; c.height = 27; const g = c.getContext('2d', { willReadFrequently: true }), lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
    window.film = async secs => { const out = []; for (let t = 0; t < secs; t += 1 / 30) { LL.Game.step(1 / 30); await null; await null; await null; await null; LL.Room.draw(); g.drawImage(LL.Room.canvas, 0, 0, 48, 27); const d = g.getImageData(0, 0, 48, 27).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += .2126 * lin(d[i]) + .7152 * lin(d[i + 1]) + .0722 * lin(d[i + 2]); out.push(s / (48 * 27)); } return out; }; });
  await page.evaluate(() => run(.3)); await page.evaluate(kind => { LL.Game.practice('bandage_betty', kind); }, kind);
  let v;
  if (what === 'intro') v = await page.evaluate(s => film(s), secs);
  else {
    await page.evaluate(() => run(1)); await page.keyboard.press('Space'); await page.evaluate(() => run(1));
    for (let i = 0; i < 60; i++) { if (await page.evaluate(() => !!LL.UI.wait)) break; await page.evaluate(() => run(.4)); }
    if (what === 'hit') { await page.evaluate(() => { const s = LL.Room.machine; LL.Count.set([2, 12], [2, 2], 2); s.hit(0, 5, [2, 12]); }); v = await page.evaluate(s => film(s), secs); }
    else { await page.evaluate(who => { const s = LL.UI.wait.s, a = who ? [5, 1] : [1, 5]; s.p[0].left = a[0]; s.p[1].left = a[1]; LL.Room.machine.set(a, true); LL.Count.set(a, [1, 1], 1, true); if (who) { LL.Bots.think = () => ({ a: 'late' }); LL.UI.answer({ a: 'stay' }); } else LL.UI.answer({ a: 'late' }); }, what === 'him' ? 1 : 0);
      for (let i = 0; i < 90; i++) { await page.evaluate(() => run(.1)); if (await page.evaluate(() => document.querySelector('#match').hidden)) break; } v = await page.evaluate(s => film(s), secs); }
  }
  // turning points
  const swings = []; let lo = v[0], hi = v[0], dir = 0, at = 0;
  for (let i = 1; i < v.length; i++) { if (dir >= 0) { if (v[i] > hi) { hi = v[i]; at = i; } else if (hi - v[i] >= .1 && Math.min(hi, v[i]) < .8) { if (dir > 0 || hi - lo >= .1) swings.push([at, 'up']); dir = -1; lo = v[i]; at = i; continue; } } if (dir <= 0) { if (v[i] < lo) { lo = v[i]; at = i; } else if (v[i] - lo >= .1 && lo < .8) { swings.push([at, 'down']); dir = 1; hi = v[i]; at = i; } } if (dir === 0) { lo = Math.min(lo, v[i]); hi = Math.max(hi, v[i]); } }
  let worst = 0, when = 0; for (let i = 0; i < v.length; i++) { const n = swings.filter(s => s[0] >= i && s[0] < i + 30).length; if (n > worst) { worst = n; when = i; } }
  console.log(kind, what, 'most turns in one second:', worst, '= flashes', worst / 2, 'at', (when / 30).toFixed(1) + 's', 'max', Math.max(...v).toFixed(2)); console.log(v.map(x => Math.round(x * 100)).join(' '));
};
