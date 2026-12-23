// Opens a page of the game in headless Chrome and takes pictures of moments you name.
// Usage: node tools/shot.js <page> <outdir> <script.js> [WxH] [touch]
// The script exports async (page, shot, h) => {...}. shot('name') saves outdir/name.jpg.
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '..'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg', '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json', '.txt': 'text/plain' };
exports.serve = () => new Promise(done => {
  const s = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); });
  s.listen(0, '127.0.0.1', () => done(s));
});
exports.open = async (o = {}) => {
  const srv = await exports.serve();
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required', ...(o.args || [])] });
  const cx = await b.newContext({ viewport: o.size || { width: 1280, height: 720 }, deviceScaleFactor: o.dpr || 1, hasTouch: !!o.touch, isMobile: !!o.touch, userAgent: o.touch ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' : undefined });
  const page = await cx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + (e.stack || e.message))); page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  return { page, cx, b, errors, url: p => 'http://127.0.0.1:' + srv.address().port + '/' + p, close: async () => { await b.close(); srv.close(); } };
};
if (require.main === module) (async () => {
  const [pg, out, script, size, touch] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const [w, h] = (size || '1280x720').split('x').map(Number), o = await exports.open({ size: { width: w, height: h }, touch: !!touch });
  const t0 = Date.now(); await o.page.goto(o.url(pg));
  const shot = async n => { await o.page.screenshot({ path: path.join(out, n + '.jpg'), type: 'jpeg', quality: 86 }); console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', n); };
  try { await require(path.resolve(script))(o.page, shot, o); } catch (e) { console.log('SCRIPT ERROR', e.message.slice(0, 1500)); }
  if (o.errors.length) console.log('PAGE ERRORS\n' + o.errors.slice(0, 12).join('\n')); await o.close();
})();
