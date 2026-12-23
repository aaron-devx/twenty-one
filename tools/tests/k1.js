// The death scenes and what comes after. WHO=1: he dies, WHO=0: I die.
module.exports = async (page, shot) => {
  const kind = process.env.KIND || 'saw', who = +process.env.WHO, ranked = process.env.RANKED;
  await page.waitForFunction(() => LL.Game.ready, null, { timeout: 60000 });
  await page.evaluate(() => { LL.Game.manual = true; LL.Room.testing = true; LL.Room.sharp = 1; LL.Room.resize(); window.run = async (secs, dt) => { dt = dt || 1 / 30; for (let t = 0; t < secs; t += dt) { LL.Game.step(dt); await null; await null; await null; await null; } LL.Room.draw(); }; });
  await page.evaluate(() => run(.3));
  await page.evaluate(([kind, ranked]) => { if (ranked) { const d = LL.Ladder.load(); d.machine = LL.Machines.kinds.find(k => k !== kind); const m = Math.random; Math.random = () => LL.Machines.kinds.filter(k => k !== d.machine).indexOf(kind) / 2 + .01; LL.Game.ranked(); setTimeout(() => { Math.random = m; }, 0); } else LL.Game.practice('bandage_betty', kind); }, [kind, ranked]);
  await page.evaluate(() => run(1)); await page.keyboard.press('Space'); await page.evaluate(() => run(1));
  for (let i = 0; i < 60; i++) { if (await page.evaluate(() => !!LL.UI.wait)) break; await page.evaluate(() => run(.4)); }
  await page.evaluate(who => { const s = LL.UI.wait.s, a = [who ? 13 : 1, who ? 1 : 13]; if (!s.cfg.shared) { a[who ? 0 : 1] = 5; } s.p[0].left = a[0]; s.p[1].left = a[1]; LL.Room.machine.set(a, true); LL.Count.set(a, [1, 1], 1, true); if (who) { LL.Bots.think = () => ({ a: 'late' }); LL.UI.answer({ a: 'stay' }); } else LL.UI.answer({ a: 'late' }); }, who);
  let n = 0; for (let i = 0; i < 90; i++) { await page.evaluate(() => run(.1)); if (await page.evaluate(() => document.querySelector('#match').hidden)) break; }
  for (let i = 0; i < 40; i++) { const now = await page.evaluate(() => LL.UI.now); if (now === 'after') break; await page.evaluate(() => run(.45)); if (i < 16) await shot('k' + String(n++).padStart(2, '0')); }
  await page.evaluate(() => run(2)); await shot('after'); console.log(kind, who, 'after:', await page.evaluate(() => document.querySelector('#after').innerText.replace(/\n+/g, ' | ')), 'steps', n);
};
