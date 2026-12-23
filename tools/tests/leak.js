module.exports = async (page) => {
  await page.waitForFunction(() => LL.Game.ready, null, { timeout: 60000 });
  await page.evaluate(() => { LL.Game.manual = true; LL.Room.testing = true; LL.Room.sharp = .5; LL.Room.resize(); });
  const r = await page.evaluate(async () => {
    const mem = () => { const m = LL.Room.ren.info.memory; return m.geometries + '/' + m.textures; }, out = {}; LL.Room.setMode('match'); LL.Room.fx.dark = 0;
    const seat = (n) => { const r = LL.RIVALS[n % LL.RIVALS.length]; LL.Room.seat(r.look, r.tone); LL.Room.tick(.03); LL.Room.draw(); };
    LL.Room.draw(); out.a = mem(); for (let i = 0; i < 44; i++) { seat(i); if (i % 11 === 10) out['seat' + i] = mem(); } for (let i = 0; i < 44; i++) seat(i); out.seatAgain = mem();
    for (const k of ['saw', 'chair', 'water']) for (let i = 0; i < 4; i++) { const m = LL.Machines.create(k, LL.Room); LL.Room.machine = m; m.set([7, 7], true); LL.Room.tick(.03); LL.Room.draw(); m.dispose(); LL.Room.machine = null; LL.Room.draw(); if (i === 0 || i === 3) out[k + i] = mem(); }
    const s = LL.Rules.newMatch({ cfg: { machine: 'saw', shared: true } }); LL.Rules.deal(s); for (let i = 0; i < LL.SKINS.length; i++) { const id = LL.SKINS[i].id; LL.Cards.skins = [id, id]; LL.Cards.forget([id, 'paper']); LL.Cards.prepare([id]); while (LL.Cards.preparing()) { LL.Cards.tick(1, .02); await new Promise(f => setTimeout(f, 0)); } LL.Cards.table(LL.Rules.look(s), { now: true }); LL.Room.tick(.03); LL.Room.draw(); LL.Cards.clear(); LL.Room.draw(); out['skin ' + id] = mem(); }
    return out;
  });
  console.log(JSON.stringify(r, null, 1));
};
