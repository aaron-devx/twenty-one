// Pictures by hand: JOBS='[["name","row",[["you",0]],"stand"]]' node tools/shot.js tools/avatar/index.html <outdir> tools/avatar/shots.js 960x540
module.exports = async (page, shot) => {
  await page.evaluate(() => document.fonts.load('22px "Share Tech Mono"'));
  for (const [name, f, ...args] of JSON.parse(process.env.JOBS)) {
    await page.evaluate(() => { const p = document.getElementById('photos'); if (p) p.remove(); });
    const out = await page.evaluate(([f, args]) => { const r = Lab[f](...args); return r === undefined ? '' : r; }, [f, args]);
    console.log(Array.isArray(out) ? out.join('\n') : JSON.stringify(out));
    await shot(name);
  }
};
