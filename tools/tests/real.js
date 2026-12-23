// The APK's files in real time, as on a slow phone: nothing is stepped by hand. Prints what the game does second by second, what it compiles, and how long frames take.
// HAND=0 leaves the phone's movement sensor silent.
// Usage: [SECS=40] [THROTTLE=4] [SIZE=844x390] [DPR=2.6] [FROM=dist/www] node tools/tests/real.js [outdir]
const fs = require('fs'), path = require('path'), { chromium } = require('/opt/node22/lib/node_modules/playwright');
const ROOT = path.resolve(__dirname, '../..'), OUT = process.argv[2] || '/tmp/real', E = process.env, dir = path.resolve(ROOT, E.FROM || 'dist/www'); fs.mkdirSync(OUT, { recursive: true });
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', mp3: 'audio/mpeg', txt: 'text/plain' }, [w, h] = (E.SIZE || '844x390').split('x').map(Number);
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  const cx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: +E.DPR || 2.6, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-A155F; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 TwentyOneApp/1' }), page = await cx.newPage(), t0 = Date.now(), errors = [], say = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1).padStart(6), ...a);
  page.on('pageerror', e => { errors.push(e.message); say('ERROR', (e.stack || e.message).slice(0, 700)); }); page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') say('console', m.text().slice(0, 300)); });
  await cx.route('**/*', r => { const u = new URL(r.request().url()); if (!/^https?:$/.test(u.protocol)) return r.continue(); const f = path.join(dir, u.pathname === '/' ? 'index.html' : u.pathname); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); r.fulfill({ status: 200, contentType: TYPES[f.split('.').pop()] || 'application/octet-stream', body: fs.readFileSync(f) }); });
  await page.addInitScript(() => {
    const M = window.M = { links: [], frames: [], long: [], tex: 0, texMs: 0, last: 0 }, P = WebGL2RenderingContext.prototype;
    const link = P.linkProgram; P.linkProgram = function (p) { const t = performance.now(); link.call(this, p); this.getProgramParameter(p, this.LINK_STATUS); M.links.push([Math.round(t), Math.round(performance.now() - t), window.LL && LL.Room ? LL.Room.mode : '']); };
    for (const k of ['texImage2D', 'texSubImage2D']) { const f = P[k]; P[k] = function (...a) { const t = performance.now(); f.apply(this, a); M.tex++; M.texMs += performance.now() - t; }; }
    const raf = window.requestAnimationFrame; window.requestAnimationFrame = f => raf.call(window, t => { const s = performance.now(); f(t); const e = performance.now(); M.frames.push([s, e - s]); if (e - s > 250) M.long.push([Math.round(s), Math.round(e - s), window.LL && LL.Room ? LL.Room.mode + (LL.Room.fx.flash > .5 ? '+white' : '') : '']); });
  });
  if (+E.THROTTLE) { const c = await cx.newCDPSession(page); await c.send('Emulation.setCPUThrottlingRate', { rate: +E.THROTTLE }); }
  await page.goto('https://appassets.androidplatform.net/'); await page.waitForFunction(() => window.LL && LL.Game && LL.Game.ready, null, { timeout: 90000 }); say('ready');
  const look = () => page.evaluate(() => { const n = performance.now(), f = M.frames.filter(x => x[0] > n - 2000), R = LL.Room; return { now: LL.UI.now, mode: R.mode, flash: +R.fx.flash.toFixed(2), speed: R.fx.flashSpeed, dark: +R.fx.dark.toFixed(2), fps: (f.length / 2).toFixed(1), ms: f.length ? Math.round(f.reduce((a, x) => a + x[1], 0) / f.length) : 0, sharp: R.sharp || 0, jobs: LL.Cards.preparing(), links: M.links.length, held: LL.Clock.held, wait: !!LL.UI.wait }; });
  await page.waitForTimeout(3000); say(JSON.stringify(await look()));
  // a phone in somebody's hands: its movement sensor speaks 60 times a second, from before the match
  if (E.HAND !== '0') await page.evaluate(() => { let n = 0; setInterval(() => { n++; dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 40 + Math.sin(n / 40) * 3, beta: 2 + Math.sin(n / 55) * 2, gamma: -62 + Math.sin(n / 30) * 2, absolute: false })); }, 16); });
  await page.evaluate(() => LL.Game.practice(LL.RIVALS[0].name, undefined)); let seen = ''; const end = Date.now() + (+E.SECS || 40) * 1000;
  while (Date.now() < end) { const s = await look(); say(JSON.stringify(s)); if (s.wait) { say('MY TURN'); break; } const tag = s.mode + (s.flash > .5 ? '_white' : ''); if (tag !== seen) { seen = tag; } await page.waitForTimeout(1500); }
  await page.waitForTimeout(3000); say(JSON.stringify(await look())); await page.screenshot({ path: OUT + '/end.jpg', type: 'jpeg', quality: 85 });
  const m = await page.evaluate(() => ({ links: M.links, long: M.long, tex: M.tex, texMs: Math.round(M.texMs), info: LL.Room.ren.info.programs.length, tri: LL.Room.ren.info.render })); const by = {}; for (const [, ms, mode] of m.links) { by[mode] = by[mode] || [0, 0]; by[mode][0]++; by[mode][1] += ms; }
  console.log('programs by stage (count, ms):', JSON.stringify(by), 'long frames:', JSON.stringify(m.long), 'textures', m.tex, m.texMs + ' ms', JSON.stringify(m.tri)); console.log(errors.length ? 'ERRORS ' + errors.length : 'no errors'); await b.close();
})().catch(e => { console.log('STOPPED', e.message.slice(0, 600)); process.exit(1); });
