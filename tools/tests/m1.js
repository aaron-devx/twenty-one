module.exports = async (page, shot) => {
  const kind = process.env.KIND || 'saw';
  await page.waitForFunction(() => LL.Game.ready, null, { timeout: 60000 });
  await page.evaluate(() => { LL.Game.manual = true; LL.Room.testing = true; LL.Room.sharp = 1; LL.Room.resize(); window.run = async (secs, dt) => { dt = dt || 1 / 30; for (let t = 0; t < secs; t += dt) { LL.Game.step(dt); await null; await null; await null; } LL.Room.draw(); }; });
  await page.evaluate(() => run(1)); await shot('menu');
  await page.evaluate(kind => { LL.Game.practice('glassjaw', kind); }, kind);
  await page.evaluate(() => run(1.2)); await shot('vs1');
  await page.evaluate(() => run(4.0)); await shot('vs2');
  for (let i = 0; i < 40; i++) { await page.evaluate(() => run(.4)); if (i === 3 || i === 6) await shot('demo' + i); if (await page.evaluate(() => !!LL.UI.wait)) break; }
  await page.evaluate(() => run(.4)); await shot('turn');
  // now drive the machine by hand
  const hit = async (who, n, left, name, times) => { await page.evaluate(([who, n, left]) => { const s = LL.Room.machine; window.done = false; LL.Count.set(left, [2, 2], 2); s.hit(who, n, left).then(() => { window.done = true; }); }, [who, n, left]); for (const [i, t] of times.entries()) { await page.evaluate(t => run(t), t); await shot(name + i); } };
  await hit(1, 5, [12, 2], 'him', [1.2, .8, 1.5]);
  await hit(0, 11, [1, 13], 'me', [1.2, .8, 2.2]);
};
