// The APK on a real Android system: an emulator, or a phone with USB debugging. Installs it, starts it, plays into a match by touch, goes to the
// home screen and comes back. Pictures and the phone's log land in the output folder.
// The page answers through the web view's own debugging socket. Android opens that only on test systems, such as its emulators.
// Usage: [TEXT=1] node tools/tests/phone.js [apk] [outdir]      (needs adb and Node 22)
// TEXT=1 also writes small pictures into the output as text, for a place where the files can't be fetched.
const fs = require('fs'), zlib = require('zlib'), { execFileSync } = require('child_process');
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
async function ask(code) {
  if (!line) await connect(); const id = ++nth, params = { expression: 'JSON.stringify(' + code + ')', returnByValue: true };
  const r = await Promise.race([new Promise(f => { open.set(id, f); line.send(JSON.stringify({ id, method: 'Runtime.evaluate', params })); }), sleep(20000).then(() => ({ error: { message: 'the page is silent' } }))]);
  if (r.error || r.result.exceptionDetails) throw new Error(r.error ? r.error.message : r.result.exceptionDetails.exception.description.split('\n')[0]);
  return JSON.parse(r.result.result.value === undefined ? 'null' : r.result.result.value);
}
// What is really on the glass, six times smaller. (The page's own screenshots leave the 3D picture out on Android.)
function glass() {
  const raw = adb('exec-out', 'screencap'), W = raw.readUInt32LE(0), H = raw.readUInt32LE(4), at = raw.length - W * H * 4, w = Math.floor(W / 6), h = Math.floor(H / 6), rgb = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) { let n = 0; for (let k = 0; k < 36; k++) n += raw[at + ((y * 6 + Math.floor(k / 6)) * W + x * 6 + k % 6) * 4 + c]; rgb[(y * w + x) * 3 + c] = n / 36; }
  return { w, h, rgb };
}
function png({ w, h, rgb }) {
  const rows = Buffer.alloc((w * 3 + 1) * h), part = (kind, data) => { const b = Buffer.concat([Buffer.alloc(4), Buffer.from(kind), data, Buffer.alloc(4)]); b.writeUInt32BE(data.length); b.writeUInt32BE(zlib.crc32(b.subarray(4, -4)), b.length - 4); return b; };
  for (let y = 0; y < h; y++) rgb.copy(rows, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  const head = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 8, 2, 0, 0, 0]); head.writeUInt32BE(w); head.writeUInt32BE(h, 4);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), part('IHDR', head), part('IDAT', zlib.deflateSync(rows, { level: 9 })), part('IEND', Buffer.alloc(0))]);
}
// The 3D picture must be there. In the middle of the screen, where no words are, it is neither black nor white, and in a match the table is green to the left or to the
// right of my cards.
const part = (g, x0, x1, y0, y1) => { const sum = [0, 0, 0]; let n = 0; for (let y = Math.floor(g.h * y0); y < g.h * y1; y++) for (let x = Math.floor(g.w * x0); x < g.w * x1; x++, n++) for (let c = 0; c < 3; c++) sum[c] += g.rgb[(y * g.w + x) * 3 + c]; return sum.map(v => Math.round(v / n)); };
function seen(name, table) {
  const g = glass(), light = Math.round(part(g, .35, .65, .45, .75).reduce((a, b) => a + b) / 3), sides = [part(g, .21, .30, .74, .95), part(g, .64, .72, .62, .95)], green = Math.max(...sides.map(c => c[1] - c[0]));
  ok((table ? 'the table is on the screen (' : 'the room is on the screen (') + name + ', brightness ' + light + (table ? ', beside my cards ' + sides.map(c => c.join()).join(' and ') : '') + ')', light > 8 && light < 200 && (!table || green > 8));
  if (process.env.TEXT) console.log('PICTURE ' + name + ' ' + png(g).toString('base64'));
}
// And it must follow my look. A picture that has frozen under the words (seen on Android 14) stays the same but for its grain.
async function follows(when) {
  const a = glass(); await ask('(LL.Look.drag(-.3, 0), 1)'); await sleep(2500); const b = glass(); await ask('(LL.Look.release(), 1)');
  let change = 0; for (let i = 0; i < a.rgb.length; i++) change += Math.abs(a.rgb[i] - b.rgb[i]) / a.rgb.length;
  ok('the picture follows my look ' + when + ' (change ' + change.toFixed(1) + ')', change > 6); await sleep(1500);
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

// On a slow emulator the message that another app isn't responding may lie over the game.
function clear() {
  for (let i = 0; i < 5; i++) {
    const m = /Application (?:Not Responding|Error): (\S+)/.exec(sh('dumpsys', 'window', 'windows')); if (!m) return; if (m[1].startsWith(APP)) return ok('the game answers the system', false);
    say('closed: ' + m[0]); sh('am', 'broadcast', '-a', 'android.intent.action.CLOSE_SYSTEM_DIALOGS');
  }
}
async function play() {
  const v = /versionName=(\S+)/.exec(sh('dumpsys', 'package', 'com.google.android.webview')); say('Android ' + sh('getprop', 'ro.build.version.release') + ', web view ' + (v ? v[1] : '?'));
  adb('install', '-r', APK); sh('settings', 'put', 'secure', 'immersive_mode_confirmations', 'confirmed'); sh('settings', 'put', 'global', 'hide_error_dialogs', '1'); adb('logcat', '-c'); sh('am', 'start', '-W', '-n', APP + '/.MainActivity');
  if (!await until('the game starts', 'LL.Game.ready', 120)) return;
  say(JSON.stringify(await ask('{ app: LL.App.apk, touch: LL.UI.touch, light: LL.Room.plain, screen: [innerWidth, innerHeight, devicePixelRatio], webgl2: LL.Room.ren.capabilities.isWebGL2 }')));
  say('menu: ' + await speed(4)); clear(); shot('menu'); seen('menu');
  await tapOn('#menuList button'); if (!await until('a touch on Play begins a match', "LL.UI.now === 'versus'", 60)) return;
  for (let i = 1; i <= 4; i++) { shot('intro_' + i); await sleep(1200); }
  if (!await until('the match goes on after the white flash, and my turn comes', '!!LL.UI.wait', 150)) return;
  clear(); say('match: ' + await speed(4)); shot('turn'); await sleep(1500); seen('match', true); await follows('in the match');
  const W = await ask('innerWidth'), H = await ask('innerHeight'), cards = 'LL.UI.last.p[0].cards.length', had = await ask(cards);
  await tap(W * .75, H * .55); await until('a touch on the right half asks Draw?', "!document.querySelector('#ask').hidden && document.querySelector('#ask').textContent === 'Draw?'", 5); shot('draw');
  await sleep(3500); await tap(W * .75, H * .55, 2); await until('two touches draw a card', cards + ' > ' + had, 10); shot('drawn');                                        // the question lives for 2.6 seconds
  sh('input', 'keyevent', 'KEYCODE_HOME'); await sleep(6000); shot('home'); sh('am', 'start', '-W', '-n', APP + '/.MainActivity'); clear();
  const before = await ask('LL.Game.drawn'); await until('back from the home screen, the same match waits, paused', "LL.Room.mode === 'match' && LL.Clock.held && LL.Game.drawn > " + (before + 2), 30); shot('back');
  sh('input', 'keyevent', 'KEYCODE_BACK'); await until('the back button goes on with the match', '!LL.Clock.held', 10); await sleep(5000);
  await until('and I look at the table again, although the sensor may swing by itself after such a break', 'Math.abs(LL.Room.gaze.yaw) < .2', 15); seen('back', true);
  sh('input', 'keyevent', 'KEYCODE_BACK'); await until('the back button pauses it again', 'LL.Clock.held', 10); shot('pause');
  // some graphics lose the picture that the room is drawn into. Here it is taken away on purpose
  const lost = await ask('LL.Room.lost'); say('pictures lost by the graphics and made anew: ' + lost); sh('input', 'keyevent', 'KEYCODE_BACK');
  await ask(`(() => { const R = LL.Room, ren = R.ren, gl = ren.getContext(), set = ren.setRenderTarget; ren.setRenderTarget = (t, a, b) => { set.call(ren, t, a, b); if (t && t.width === R.canvas.width) { ren.setRenderTarget = set; gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0); } }; return 1; })()`);
  await until('a lost picture is noticed and made anew', 'LL.Room.lost > ' + lost, 10); await follows('after that');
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
