// Checks the card skins against the plan: names and prices, sizes, glow, repeatability, live(), calm mode, digit height.
//   node tools/skins/check.js
const fs = require('fs'), path = require('path');
const { open } = require('../shot.js');

const PLAN = [
  'paper common 0', 'slate common 150', 'cardboard common 250', 'blueprint rare 500', 'ticket rare 600', 'xray rare 750',
  'velvet premium 1200', 'steel premium 1500', 'neon premium 1800', 'molten legendary 3200', 'gold legendary 4000', 'static mythic 8000'
];
const GLOWING = ['neon', 'molten', 'gold', 'static'], SIDES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 'back', 'over'];
const BANNED = new RegExp(['\\.filter\\s*=', 'roundRect', 'createConicGradient', 'Math\\.random', 'Date\\.now', 'setTimeout', 'setInterval',
  'requestAnimationFrame', 'https?:', 'import ', 'export '].join('|'));

let bad = 0;
function expect(what, ok, detail) {
  if (!ok) bad++;
  console.log((ok ? 'ok    ' : 'WRONG ') + what + (detail === undefined ? '' : '  (' + detail + ')'));
}

// Runs in the page: facts about every side of every skin.
function survey([glowing, sides]) {
  const data = c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  const sum = c => data(c).reduce((h, v, i) => i % 7 ? h : Math.imul(h ^ v, 16777619), 7);
  const light = c => {
    const p = data(c);
    let s = 0;
    for (let i = 0; i < p.length; i += 4) s += p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11;
    return s / p.length * 4;
  };
  const out = { sizes: true, glow: true, same: true, over: new Set(), clear: true };
  for (const { id } of LL.SKINS) for (const what of sides) {
    const a = LL.Skins.paint(id, what), b = LL.Skins.paint(id, what), p = data(a.map);
    out.sizes = out.sizes && [a.map, a.glow || a.map].every(c => c.width === 320 && c.height === 448);
    out.glow = out.glow && !!a.glow === (glowing.includes(id) && what !== 'over');
    out.same = out.same && sum(a.map) === sum(b.map);
    for (let i = 3; i < p.length; i += 4) if (p[i] !== 255) out.clear = false;
    if (what === 'over') out.over.add(sum(a.map));
  }
  out.over = out.over.size;
  out.heights = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(n => tall(data(LL.Skins.paint('paper', n).map)));
  out.previews = LL.SKINS.every(({ id }) => { const c = LL.Skins.preview(id); return c.width === 480 && c.height === 320; });
  for (const calm of [false, true]) {
    LL.calm = calm;
    out[calm ? 'calm' : 'free'] = Object.fromEntries(LL.SKINS.map(({ id }) => {
      const all = []; for (let t = 0; t < 90; t += .03) all.push(LL.Skins.live(id, t));
      return [id, [Math.min(...all), Math.max(...all)]];
    }));
    const art = LL.Skins.paint('static', 8), seen = []; let changes = 0;
    for (let t = 0; t < 4; t += 1 / 60) if (art.frame(t)) { changes++; seen.push(light(art.map)); }
    out[calm ? 'calmFrames' : 'freeFrames'] = { perSecond: changes / 4, light: [Math.min(...seen), Math.max(...seen)] };
  }
  LL.calm = false;
  return out;

  // Share of the card's height that the dark ink of a paper card covers, without the short line under 6 and 9.
  function tall(p) {
    const dark = i => p[i] + p[i + 1] + p[i + 2] < 130;
    const inked = y => { let n = 0; for (let x = 16; x < 304; x++) if (dark((y * 320 + x) * 4)) n++; return n > 3; };
    let best = 0, run = 0;
    for (let y = 16; y < 432; y++) { run = inked(y) ? run + 1 : 0; best = Math.max(best, run); }
    return +(best / 448).toFixed(2);
  }
}

(async () => {
  const source = fs.readFileSync(path.join(__dirname, '../../js/skins.js'), 'utf8').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '');
  expect('nothing banned in js/skins.js', !BANNED.test(source), (source.match(BANNED) || [])[0]);
  const view = await open({ size: { width: 960, height: 540 } });
  await view.page.goto(view.url('tools/skins/page.html'));
  const list = await view.page.evaluate('LL.SKINS'), tiers = await view.page.evaluate('LL.TIERS');
  const whole = s => tiers[s.tier] && s.name && /^#[0-9a-f]{6}$/.test(s.edge) && ['rough', 'metal', 'glowK'].every(k => s[k] >= 0 && s[k] <= 1);
  expect('names, tiers and prices as planned', list.map(s => [s.id, s.tier, s.price].join(' ')).join() === PLAN.join());
  expect('every skin has all its fields', list.every(whole));
  const got = await view.page.evaluate(survey, [GLOWING, SIDES]);
  expect('all 156 sides are 320 x 448, previews 480 x 320', got.sizes && got.previews);
  expect('no transparent pixels', got.clear);
  expect('glow only for ' + GLOWING.join(', '), got.glow);
  expect('the same card is painted the same way twice', got.same);
  expect('one penalty card for all skins', got.over === 1);
  expect('digits cover at least 62% of the height', got.heights.every(h => h >= .62), got.heights.join(' '));
  for (const name of ['free', 'calm']) {
    const wide = GLOWING.map(id => id + ' ' + got[name][id].map(v => v.toFixed(2)).join('..')).join(', ');
    expect('live() within 0 and 1.5, ' + name, Object.values(got[name]).every(([lo, hi]) => lo >= 0 && hi <= 1.5), wide);
  }
  expect('calm glow swings less than 25% either way', Object.values(got.calm).every(([lo, hi]) => !hi || (lo > .75 && hi < 1.25)));
  for (const name of ['freeFrames', 'calmFrames']) {
    const { perSecond, light: [lo, hi] } = got[name];
    expect('static picture, ' + name, hi / lo < 1.25, perSecond + ' new pictures a second, light ' + lo.toFixed(0) + '..' + hi.toFixed(0));
  }
  expect('no errors in the page', !view.errors.length, view.errors[0]);
  await view.close();
  console.log(bad ? bad + ' WRONG' : 'all fine');
  process.exitCode = bad ? 1 : 0;
})();
