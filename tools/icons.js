// Paints the app's icons with the game's own felt, card and emblem.
// Usage: node tools/icons.js      writes app/icons/*.png and android/res/*
const fs = require('fs'), path = require('path'), { open } = require('./shot.js'), ROOT = path.resolve(__dirname, '..');
const put = (f, url) => { const to = path.join(ROOT, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, Buffer.from(url.split(',')[1], 'base64')); };

const painter = () => {
  const A = LL.Art, make = (n, draw) => { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.scale(n / 1024, n / 1024); draw(g); return c; };
  const felt = A.Paint.felt(), back = LL.Skins.paint('paper', 'back').map, face = LL.Skins.paint('paper', 11).map, tall = back.height / back.width;
  const box = (g, w, h, r) => { g.beginPath(); g.moveTo(-w / 2 + r, -h / 2); g.arcTo(w / 2, -h / 2, w / 2, h / 2, r); g.arcTo(w / 2, h / 2, -w / 2, h / 2, r); g.arcTo(-w / 2, h / 2, -w / 2, -h / 2, r); g.arcTo(-w / 2, -h / 2, w / 2, -h / 2, r); g.closePath(); };
  function card(g, map, x, y, turn, w, own) {
    const h = w * tall; g.save(); g.translate(x, y); g.rotate(turn);
    g.save(); g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 60; g.shadowOffsetX = -14; g.shadowOffsetY = 30; box(g, w, h, 30); g.fillStyle = '#000'; g.fill(); g.restore();
    g.save(); box(g, w, h, 30); g.clip(); if (own) own(g, w, h); else g.drawImage(map, -w / 2, -h / 2, w, h); g.restore();
    box(g, w, h, 30); g.strokeStyle = 'rgba(255,240,214,.34)'; g.lineWidth = 5; g.stroke(); g.restore();
  }
  // The black back with a bolder emblem than on the table, so it still reads at the size of a thumbnail.
  const bold = (g, w, h) => { g.fillStyle = '#17181a'; g.fillRect(-w / 2, -h / 2, w, h); g.globalAlpha = .55; g.drawImage(A.grain(256, 256, 20, 120), -w / 2, -h / 2, w, h); g.globalAlpha = 1; g.globalCompositeOperation = 'multiply'; g.fillStyle = '#5a5c60'; g.fillRect(-w / 2, -h / 2, w, h); g.globalCompositeOperation = 'source-over'; const s = w / 98; g.scale(s, s); g.fillStyle = g.strokeStyle = '#f6f2e6'; A.emblem(g, 8.5); };
  function ground(g) {
    g.drawImage(felt, 500, 290, 330, 330, 0, 0, 1024, 1024);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = '#8fa58c'; g.fillRect(0, 0, 1024, 1024); g.globalCompositeOperation = 'source-over';
    let q = g.createRadialGradient(760, 170, 40, 700, 260, 800); q.addColorStop(0, 'rgba(255,236,196,.50)'); q.addColorStop(.5, 'rgba(255,230,180,.12)'); q.addColorStop(1, 'rgba(255,230,180,0)'); g.fillStyle = q; g.fillRect(0, 0, 1024, 1024);
    q = g.createRadialGradient(600, 420, 300, 512, 512, 780); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.82)'); g.fillStyle = q; g.fillRect(0, 0, 1024, 1024);
  }
  const cards = (g, k) => { g.save(); g.translate(512, 512); g.scale(k, k); g.translate(-512, -512); card(g, face, 640, 500, .24, 500); card(g, back, 440, 526, -.13, 520, bold); g.restore(); };
  const round = (g, r) => { g.translate(512, 512); box(g, 1024, 1024, r); g.translate(-512, -512); g.clip(); };
  const url = c => c.toDataURL('image/png');
  return {
    full: n => url(make(n, g => { ground(g); cards(g, 1); })), maskable: n => url(make(n, g => { ground(g); cards(g, .80); })), old: n => url(make(n, g => { round(g, 200); ground(g); cards(g, 1); })),
    // Android moves the two layers against each other. The card stays inside the part that is always seen.
    front: n => url(make(n, g => cards(g, .64))), under: n => url(make(n, g => ground(g))), mono: n => url(make(n, g => { g.translate(512, 512); g.scale(5.6, 5.6); g.fillStyle = g.strokeStyle = '#fff'; A.emblem(g, 8.5); }))
  };
};
(async () => {
  const o = await open({ size: { width: 640, height: 360 } }); await o.page.goto(o.url('index.html')); await o.page.waitForFunction(() => LL.Game.ready, null, { timeout: 60000 });
  await o.page.evaluate('window.PAINT = (' + painter + ')()'); const get = (kind, n) => o.page.evaluate(([k, n]) => PAINT[k](n), [kind, n]);
  put('app/icons/icon-192.png', await get('full', 192)); put('app/icons/icon-512.png', await get('full', 512)); put('app/icons/apple-180.png', await get('full', 180)); put('app/icons/maskable-512.png', await get('maskable', 512));
  for (const [d, k] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) { put('android/res/mipmap-' + d + '/icon.png', await get('old', 48 * k)); }
  for (const kind of ['front', 'under', 'mono']) put('android/res/mipmap-xxxhdpi/icon_' + kind + '.png', await get(kind, 432));
  if (o.errors.length) console.log(o.errors.join('\n')); await o.close();
})();
