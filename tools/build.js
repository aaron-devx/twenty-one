// Builds the game. dist/web: a website that installs on a home screen and works offline. dist/www: the files for the Android app.
// Usage: node tools/build.js
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'), WEB = path.join(ROOT, 'dist/web'), APP = path.join(ROOT, 'dist/www');
const read = f => fs.readFileSync(path.join(ROOT, f)), list = (dir, ok) => fs.readdirSync(path.join(ROOT, dir)).filter(ok).sort().map(f => dir + '/' + f);
const put = (dir, f, data) => { const to = path.join(dir, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, data); };
const once = (text, from, to) => { if (text.split(from).length !== 2) throw new Error('expected exactly one: ' + from); return text.replace(from, () => to); };

// Only a browser needs these.
const HEAD = `<meta name="description" content="A 1v1 card duel to twenty-one.">
<meta name="robots" content="noindex">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Twenty-One">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" sizes="192x192" href="icons/icon-192.png">
<link rel="apple-touch-icon" href="icons/apple-180.png">
`;
const page = once(String(read('index.html')), '<script src="js/game.js"></script>', '<script src="js/app.js"></script>\n<script src="js/game.js"></script>');

const files = {};
for (const f of [...list('css', f => /\.(css|txt)$/.test(f)), ...list('js', f => f.endsWith('.js')), ...list('snd', f => /\.(mp3|txt)$/.test(f))]) files[f] = read(f);
files['js/app.js'] = read('app/app.js'); files['index.html'] = Buffer.from(page);
for (const d of [WEB, APP]) if (fs.existsSync(d)) fs.rmSync(d, { recursive: true });
for (const f in files) put(APP, f, files[f]);

for (const f of list('app/icons', f => f.endsWith('.png'))) files['icons/' + path.basename(f)] = read(f);
files['manifest.webmanifest'] = read('app/manifest.webmanifest'); files['index.html'] = Buffer.from(once(page, '<link rel="stylesheet" href="css/fonts.css">', HEAD + '<link rel="stylesheet" href="css/fonts.css">'));

const sum = crypto.createHash('sha256'); for (const f of Object.keys(files).sort()) sum.update(f).update(files[f]); const version = sum.digest('hex').slice(0, 10);
const keep = Object.keys(files).filter(f => f !== 'index.html' && !f.endsWith('.txt') && !f.startsWith('icons/')).sort();     // the phone keeps the icon by itself
files['sw.js'] = Buffer.from(once(once(String(read('app/sw.js')), "'@VERSION@'", JSON.stringify(version)), "['@FILES@']", JSON.stringify(['./', ...keep])));
for (const f in files) put(WEB, f, files[f]);
console.log('dist/web', Object.keys(files).length + ' files', (Object.values(files).reduce((n, b) => n + b.length, 0) / 1e6).toFixed(2) + ' MB', 'version ' + version);
