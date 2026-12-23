// The APK on a real Android system: an emulator, or a phone with USB debugging. Installs it, starts it, plays into a match by touch, goes to the
// home screen and comes back. Pictures and the phone's log land in the output folder.
// The page answers through the web view's own debugging socket. Android opens that only on test systems, such as its emulators.
// Usage: [TEXT=1] node tools/tests/phone.js [apk] [outdir]      (needs adb and Node 22)
// TEXT=1 also writes small pictures into the output as text, for a place where the files can't be fetched.
const fs = require('fs'), { execFileSync } = require('child_process');
const APK = process.argv[2] || 'download/Twenty-One.apk', OUT = process.argv[3] || 'phone', APP = 'app.twentyone.duel', PORT = 9333;
const adb = (...a) => execFileSync('adb', a, { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }), sh = (...a) => String(adb('shell', ...a)).trim();
const sleep = ms => new Promise(f => setTimeout(f, ms)), t0 = Date.now(), report = [];
const say = text => { report.push(Math.round((Date.now() - t0) / 1000) + ' s  ' + text); console.log(report[report.length - 1]); };
let bad = 0; const ok = (what, yes) => { if (!yes) bad++; say((yes ? 'ok    ' : 'FAIL  ') + what); return yes; };
const shot = name => { try { fs.writeFileSync(OUT + '/' + name + '.png', adb('exec-out', 'screencap', '-p')); } catch (e) { say('no picture of ' + name); } };

let line = null, nth = 0; const open = new Map();
async function connect() {
  const pid = sh('pidof', APP).split(' ')[0]; adb('forward', 'tcp:' + PORT, 'localabstract:webview_devtools_remote_' + pid);
  const page = (await (await fetch('http://127.0.0.1:' + PORT + '/json')).json()).find(p => p.type === 'page'); if (!page) throw new Error('no page yet');
  const l = new WebSocket(page.webSocketDebuggerUrl); await new Promise((yes, no) => { l.onopen = yes; l.onerror = () => no(new Error('no line to the page')); });
  l.onmessage = m => { const r = JSON.parse(m.data), f = open.get(r.id); if (f) { open.delete(r.id); f(r); } };
  l.onclose = () => { line = null; for (const f of open.values()) f({ error: { message: 'the page went away' } }); open.clear(); }; line = l;
}
async function call(method, params) {
  if (!line) await connect(); const id = ++nth;
  const r = await Promise.race([new Promise(f => { open.set(id, f); line.send(JSON.stringify({ id, method, params })); }), sleep(20000).then(() => ({ error: { message: 'the page is silent' } }))]);
  if (r.error) throw new Error(r.error.message); return r.result;
}
async function ask(code) {
  const r = await call('Runtime.evaluate', { expression: 'JSON.stringify(' + code + ')', returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception.description.split('\n')[0]);
  return JSON.parse(r.result.value === undefined ? 'null' : r.result.value);
}
// What the page shows, small enough for a line of text.
async function text(name) {
  if (!process.env.TEXT) return;
  try { const [width, height] = await ask('[innerWidth, innerHeight]'); console.log('PICTURE ' + name + ' ' + (await call('Page.captureScreenshot', { format: 'jpeg', quality: 60, clip: { x: 0, y: 0, width, height, scale: .4 } })).data); } catch (e) { say('no small picture of ' + name + ': ' + e.message); }
}
// Asks again and again until the page says yes.
async function until(what, code, secs) {
  const end = Date.now() + secs * 1000; let yes = false, why = '';
  while (!yes && Date.now() < end) { try { yes = await ask(code); why = ''; } catch (e) { why = ' (' + e.message + ')'; } if (!yes) await sleep(400); }
  return ok(what + why, !!yes);
}
const tap = async (x, y, times = 1) => { const d = await ask('devicePixelRatio'); sh(Array(times).fill('input tap ' + Math.round(x * d) + ' ' + Math.round(y * d)).join('; ')); };
const tapOn = async q => tap(...await ask(`(r => [r.x + r.width / 2, r.y + r.height / 2])(document.querySelector('${q}').getBoundingClientRect())`));
const speed = async secs => { const a = await ask('LL.Game.drawn'), t = Date.now(); await sleep(secs * 1000); return ((await ask('LL.Game.drawn') - a) / (Date.now() - t) * 1000).toFixed(1) + ' pictures a second, sharpness ' + await ask('LL.Room.px'); };

async function play() {
  const v = /versionName=(\S+)/.exec(sh('dumpsys', 'package', 'com.google.android.webview')); say('Android ' + sh('getprop', 'ro.build.version.release') + ', web view ' + (v ? v[1] : '?'));
  adb('install', '-r', APK); sh('settings', 'put', 'secure', 'immersive_mode_confirmations', 'confirmed'); adb('logcat', '-c'); sh('am', 'start', '-W', '-n', APP + '/.MainActivity');
  if (!await until('the game starts', 'LL.Game.ready', 120)) return;
  say(JSON.stringify(await ask('{ app: LL.App.apk, touch: LL.UI.touch, light: LL.Room.plain, screen: [innerWidth, innerHeight, devicePixelRatio], webgl2: LL.Room.ren.capabilities.isWebGL2 }')));
  say('menu: ' + await speed(4)); shot('menu'); await text('menu');
  await tapOn('#menuList button'); if (!await until('a touch on Play begins a match', "LL.UI.now === 'versus'", 20)) return;
  for (let i = 1; i <= 4; i++) { shot('intro_' + i); await sleep(1200); }
  if (!await until('the match goes on after the white flash, and my turn comes', '!!LL.UI.wait', 150)) return;
  say('match: ' + await speed(4)); shot('turn'); await text('turn');
  const W = await ask('innerWidth'), H = await ask('innerHeight'), cards = 'LL.UI.last.p[0].cards.length', had = await ask(cards);
  await tap(W * .75, H * .55); await until('a touch on the right half asks Draw?', "!document.querySelector('#ask').hidden && document.querySelector('#ask').textContent === 'Draw?'", 5); shot('draw');
  await sleep(3500); await tap(W * .75, H * .55, 2); await until('two touches draw a card', cards + ' > ' + had, 10); shot('drawn');                                        // the question lives for 2.6 seconds
  sh('input', 'keyevent', 'KEYCODE_HOME'); await sleep(6000); shot('home'); sh('am', 'start', '-W', '-n', APP + '/.MainActivity');
  const before = await ask('LL.Game.drawn'); await until('back from the home screen, the same match waits, paused', "LL.Room.mode === 'match' && LL.Clock.held && LL.Game.drawn > " + (before + 2), 30); shot('back'); await text('back');
  sh('input', 'keyevent', 'KEYCODE_BACK'); await until('the back button goes on with the match', '!LL.Clock.held', 10);
  sh('input', 'keyevent', 'KEYCODE_BACK'); await until('the back button pauses it again', 'LL.Clock.held', 10); shot('pause');
  const errors = await ask('[...LL.Game.troubles]'); ok('no errors in the game ' + errors.join(' | '), !errors.length);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  try { await play(); } catch (e) { ok('stopped: ' + e.message, false); shot('stopped'); }
  const log = String(adb('logcat', '-d')); fs.writeFileSync(OUT + '/log.txt', log); const broke = log.split('\n').filter(l => /FATAL EXCEPTION|Renderer process .* (crash|kill)|has died: fg +TOP/.test(l));
  ok('nothing crashed ' + broke.slice(0, 3).join(' | '), !broke.length);
  if (process.env.GITHUB_ACTIONS) console.log('::notice title=The APK on Android::' + report.join('%0A'));
  process.exit(bad ? 1 : 0);
})();
