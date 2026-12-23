// The website version with the internet switched off, and the files inside the APK as Android's web view gets them.
// Usage: node tools/tests/offline.js web|apk [outdir]
const fs = require('fs'), path = require('path'), http = require('http'), { execSync } = require('child_process'), { chromium } = require('/opt/node22/lib/node_modules/playwright');
const ROOT = path.resolve(__dirname, '../..'), kind = process.argv[2] || 'web', OUT = process.argv[3] || '/tmp/offline'; fs.mkdirSync(OUT, { recursive: true });
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', mp3: 'audio/mpeg', png: 'image/png', txt: 'text/plain', webmanifest: 'application/manifest+json' }, type = f => TYPES[f.split('.').pop()] || 'application/octet-stream';
const out = [], ok = (n, v) => { out.push((v ? 'ok   ' : 'FAIL ') + n); };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', ...(kind === 'apk' ? ['--autoplay-policy=no-user-gesture-required'] : [])] });
  const ua = 'Mozilla/5.0 (Linux; Android 15; Pixel 8 Build/AP4A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36' + (kind === 'apk' ? ' TwentyOneApp/1' : '');
  const cx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, userAgent: ua }), page = await cx.newPage(), errors = [], asked = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('request', q => asked.push(q.url()));
  const prep = async () => { await page.waitForFunction(() => window.LL && LL.Game && LL.Game.ready, null, { timeout: 60000 }); };
  const play = async tag => {                                                   // a real match, up to my second move
    await page.evaluate(() => { LL.Game.manual = true; LL.Room.testing = true; LL.Room.sharp = 1; LL.Room.resize(); window.run = async (secs, dt) => { dt = dt || 1 / 30; for (let t = 0; t < secs; t += dt) { LL.Game.step(dt); await null; await null; await null; await null; } LL.Room.draw(); }; });
    await page.evaluate(() => run(.4)); await page.screenshot({ path: OUT + '/' + kind + '_' + tag + '_menu.jpg', type: 'jpeg', quality: 86 });
    await page.locator('#menuList button', { hasText: 'Practice' }).tap(); await page.evaluate(() => run(1.5)); await page.locator('.foes button').first().tap(); for (let i = 0; i < 40 && await page.evaluate(() => LL.UI.now) !== 'versus'; i++) { await page.evaluate(() => run(.2)); await page.waitForTimeout(50); } await page.evaluate(() => run(.8)); await page.locator('#versus').tap({ position: { x: 400, y: 100 } }); await page.evaluate(() => run(1));
    const mine = async () => { for (let i = 0; i < 60; i++) { if (await page.evaluate(() => !!LL.UI.wait)) return true; await page.evaluate(() => run(.4)); } return false; };
    ok(tag + ': my turn comes', await mine()); await page.touchscreen.tap(640, 220); await page.evaluate(() => run(.2)); await page.touchscreen.tap(640, 220); await page.evaluate(() => run(1.6)); ok(tag + ': drew a card, total ' + await page.evaluate(() => document.querySelector('#myTotal').textContent), await page.evaluate(() => LL.UI.last.p[0].cards.length) === 3);
    await page.screenshot({ path: OUT + '/' + kind + '_' + tag + '_match.jpg', type: 'jpeg', quality: 86 });
    for (let i = 0; i < 40 && await page.evaluate(() => LL.Sound.state().loaded.length) < 27; i++) await page.waitForTimeout(250); const s = await page.evaluate(() => LL.Sound.state()); ok(tag + ': sounds ' + JSON.stringify({ loaded: s.loaded.length, missing: s.missing, running: s.running }), s.loaded.length >= 27 && !s.missing.length);
  };
  if (kind === 'web') {
    const dir = path.join(ROOT, 'dist/web'), base = '/twenty-one/'; let hits = 0;                       // in a folder, as on GitHub Pages
    const srv = http.createServer((q, r) => { hits++; const u = decodeURIComponent(q.url.split('?')[0]); if (!u.startsWith(base)) { r.writeHead(404); return r.end(); } fs.readFile(path.join(dir, u.slice(base.length) || 'index.html'), (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': type(u.endsWith('/') ? 'x.html' : u), 'cache-control': 'max-age=600' }); r.end(d); }); }), socks = new Set(); srv.on('connection', s => { socks.add(s); s.on('close', () => socks.delete(s)); });
    await new Promise(f => srv.listen(0, '127.0.0.1', f)); const url = 'http://localhost:' + srv.address().port + base;
    await page.goto(url); await prep(); ok('first visit works', true); await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForFunction(() => /offline/.test(document.querySelector('#purse').textContent), null, { timeout: 15000 }).then(() => ok('it says: ' + 'Ready to play offline', true), () => ok('it says ready', false));
    const kept = await page.evaluate(async () => { const out = []; for (const k of await caches.keys()) out.push([k, (await (await caches.open(k)).keys()).length]); return out; }); ok('kept on the phone: ' + JSON.stringify(kept), kept.length === 1 && kept[0][1] > 50);
    await new Promise(f => { srv.close(f); for (const s of socks) s.destroy(); }); await cx.setOffline(true); const before = hits;                        // the server is gone and so is the internet
    await page.goto(url); await prep(); ok('starts with no internet', true); await play('offline'); ok('nothing reached the server', hits === before);
    // a new page, as when the app is started from its icon
    const p2 = await cx.newPage(); await p2.goto(url + '?source=icon'); await p2.waitForFunction(() => window.LL && LL.Game && LL.Game.ready, null, { timeout: 60000 }); ok('a second start with no internet', true); await p2.close();
  } else {
    const dir = '/tmp/apk_out'; execSync('rm -rf ' + dir + ' && mkdir -p ' + dir + ' && unzip -q ' + path.join(ROOT, 'dist/Twenty-One.apk') + ' -d ' + dir);
    await cx.route('**/*', r => { const u = new URL(r.request().url()); if (!/^https?:$/.test(u.protocol)) return r.continue(); const f = path.join(dir, 'assets/www', u.pathname === '/' ? 'index.html' : u.pathname); if (u.host !== 'appassets.androidplatform.net' || !fs.existsSync(f)) { errors.push('not in the app: ' + u.href); return r.fulfill({ status: 404, body: '' }); } r.fulfill({ status: 200, contentType: type(f), headers: { 'cache-control': 'no-store' }, body: fs.readFileSync(f) }); });
    await page.goto('https://appassets.androidplatform.net/'); await prep(); const e = await page.evaluate(() => ({ secure: isSecureContext, own: LL.App.own, install: LL.App.canInstall(), touch: LL.UI.touch, worker: !!navigator.serviceWorker.controller })); ok('page: ' + JSON.stringify(e), e.secure && e.own && !e.install && e.touch);
    await page.waitForTimeout(400); ok('sound runs before the first touch', await page.evaluate(() => LL.Sound.state().running)); await play('app');
    // the back button
    const back = () => page.evaluate(() => { const r = LL.UI.stepBack(); return [r, LL.UI.now, LL.Clock.held, document.querySelector('#choice').hidden]; }); let v = await back(); ok('back in a match pauses: ' + v, v[0] && v[2] && !v[3]); v = await back(); ok('back again resumes: ' + v, v[0] && !v[2] && v[3]);
    await back(); await page.locator('#choice button').nth(2).tap(); await page.evaluate(() => run(.6)); v = await page.evaluate(() => LL.UI.now); ok('left to the ' + v, v === 'menu'); await page.locator('#menuList button', { hasText: 'Skins' }).tap(); await page.evaluate(() => run(.4)); v = await back(); ok('back closes a page: ' + v, v[0] && v[1] === 'menu'); v = await back(); ok('back in the menu leaves the app: ' + v, v[0] === false);
    await page.evaluate(() => { const d = LL.Ladder.load(); d.name = 'test'; LL.Ladder.save(); }); await page.reload(); await prep(); ok('progress is kept', await page.evaluate(() => LL.Ladder.load().name) === 'test');
    ok('only the app itself was asked', asked.every(u => u.startsWith('https://appassets.androidplatform.net/') || u.startsWith('data:') || u.startsWith('blob:')));
  }
  ok('no errors' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''), !errors.length); console.log(out.join('\n')); await b.close();
})().catch(e => { console.log(out.join('\n')); console.log('STOPPED', e.message.slice(0, 900)); process.exit(1); });
