module.exports = async (page, shot) => {
  const kind = process.env.KIND || 'saw';
  await page.waitForFunction(() => LL.Game.ready, null, { timeout: 60000 });
  await page.evaluate(() => { LL.Game.manual = true; LL.Room.testing = true; LL.Room.sharp = 1; LL.Room.resize(); LL.Bots.think = () => ({ a: 'late' }); window.run = async (secs, dt) => { dt = dt || 1 / 30; for (let t = 0; t < secs; t += dt) { LL.Game.step(dt); await null; await null; await null; await null; } LL.Room.draw(); }; });
  await page.evaluate(() => run(.3)); await page.evaluate(kind => { LL.Game.practice('bandage_betty', kind); }, kind);
  await page.evaluate(() => run(1)); await page.keyboard.press('Space'); await page.evaluate(() => run(1));
  await page.evaluate(() => { const s = LL.UI.match; s.p[0].left = 13; s.p[1].left = 1; });
  for (let i = 0; i < 90; i++) { await page.evaluate(() => { if (LL.UI.wait) LL.UI.answer({ a: 'stay' }); return run(.2); }); if (await page.evaluate(() => document.querySelector('#match').hidden)) break; }
  let n = 0; for (let i = 0; i < 40; i++) { const now = await page.evaluate(() => LL.UI.now); if (now === 'after') break; await page.evaluate(() => run(.3)); if (i < 15) await shot('k' + String(n++).padStart(2, '0')); }
  await page.evaluate(() => run(2)); await shot('after'); console.log(kind, 'after:', await page.evaluate(() => document.querySelector('#after').innerText.replace(/\n+/g, ' | ')), 'steps', n);
};
