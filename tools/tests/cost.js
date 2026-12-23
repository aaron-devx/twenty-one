// What one frame costs on a phone-sized screen, part by part. Software graphics, so only the proportions count.
// Usage: [SIZE=915x412] [DPR=2.6] [N=6] node tools/tests/cost.js   (ROOT=folder for another version of the game)
const { open } = require('../shot.js'), E = process.env, [w, h] = (E.SIZE || '915x412').split('x').map(Number);
(async () => {
  const o = await open({ size: { width: w, height: h }, touch: true, dpr: +E.DPR || 2.6 }), page = o.page; await page.goto(o.url('index.html')); await page.waitForFunction(() => window.LL && LL.Game && LL.Game.ready, null, { timeout: 60000 });
  const r = await page.evaluate(async N => {
    const R = LL.Room, gl = R.ren.getContext(), px = new Uint8Array(4), out = {}; LL.Game.manual = true; R.testing = true;
    const run = async secs => { for (let t = 0; t < secs; t += 1 / 30) { LL.Game.step(1 / 30); await null; await null; await null; await null; } }, sync = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
    const cost = (name, n) => { R.draw(); R.draw(); sync(); const t = performance.now(); for (let i = 0; i < (n || N); i++) { LL.Game.step(1 / 60); R.draw(); } sync(); out[name] = +((performance.now() - t) / (n || N)).toFixed(1); };
    LL.Ladder.load().set.look = 'swipe'; await run(1); cost('menu');
    LL.Game.practice(LL.RIVALS[0].name, 'saw'); await run(3.5); cost('versus'); await run(5); LL.Game.skip(); await run(9);
    out.where = R.mode; out.size = R.canvas.width + 'x' + R.canvas.height; cost('match');
    const t = performance.now(); for (let i = 0; i < 60; i++) LL.Game.step(1 / 60); out.stepOnly = +((performance.now() - t) / 60).toFixed(2);
    R.scene.visible = true; const hide = [...R.scene.children]; hide.forEach(c => { if (!c.isLight) { c.was = c.visible; c.visible = false; } }); cost('empty room'); hide.forEach(c => { if (!c.isLight) c.visible = c.was; });
    const sh = R.ren.shadowMap; const old = R.ren.shadowMap.enabled; for (const m of ['key']) { R.lights[m].castShadow = false; } R.scene.traverse(x => { [].concat(x.material || []).forEach(m => { m.needsUpdate = true; }); }); cost('no shadows'); R.lights.key.castShadow = true;
    const env = R.scene.environment; R.scene.environment = null; R.scene.traverse(x => { [].concat(x.material || []).forEach(m => { m.needsUpdate = true; }); }); cost('no mirrors'); R.scene.environment = env;
    const off = ['flash', 'tvL', 'tvR', 'face']; off.forEach(k => { R.lights[k].visible = false; }); cost('one lamp only'); off.forEach(k => { R.lights[k].visible = true; });
    const each = f => { const seen = new Set(); R.scene.traverse(x => [].concat(x.material || []).forEach(m => { if (!seen.has(m)) { seen.add(m); f(m); } })); };
    each(m => { for (const k of ['map', 'emissiveMap', 'bumpMap']) if (m[k]) { m[k].anisotropy = 1; m[k].needsUpdate = true; } }); cost('plain filtering');
    each(m => { if (m.bumpMap) { m.bumpMap = null; m.needsUpdate = true; } }); cost('+ no bumps');
    R.scene.environment = null; each(m => { m.needsUpdate = true; }); cost('+ no mirrors');
    if (R.samples) { R.samples(0); cost('+ no smoothing'); }
    R.sharp = 1; R.resize(); cost('+ sharpness 1'); R.sharp = .8; R.resize(); cost('+ sharpness .8'); R.sharp = undefined; R.resize(); R.scene.environment = env;
    const flat = new THREE.MeshBasicMaterial({ color: '#555555' }); R.scene.overrideMaterial = flat; cost('flat colours'); R.scene.overrideMaterial = null;
    return out;
  }, +E.N || 6); console.log(JSON.stringify(r)); if (o.errors.length) console.log(o.errors.slice(0, 4).join('\n')); await o.close();
})().catch(e => { console.log('STOPPED', e.message.slice(0, 500)); process.exit(1); });
