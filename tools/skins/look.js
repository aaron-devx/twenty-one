// Pictures and timings of the card skins, taken in headless Chrome.
//   node tools/skins/look.js <folder>                        every sheet: faces, glows, small, table, dim, store, live
//   node tools/skins/look.js <out.jpg> "<expression>"        one canvas, such as "Look.large([['gold', 6], ['neon', 9]])"
//   node tools/skins/look.js - "Look.times()"                prints anything that is not a canvas
// CHROME_ARGS adds switches, such as --disable-accelerated-2d-canvas.
const fs = require('fs'), path = require('path');
const { open } = require('../shot.js');

async function take(page, expression, file) {
  const result = await page.evaluate(async source => {
    const value = await (0, eval)(source);
    return value instanceof HTMLCanvasElement ? value.toDataURL('image/jpeg', .9) : value;
  }, expression);
  if (typeof result !== 'string' || !result.startsWith('data:')) return console.log(JSON.stringify(result, null, 1));
  fs.writeFileSync(file, Buffer.from(result.split(',')[1], 'base64'));
  console.log('saved', file);
}

(async () => {
  const [out, expression] = process.argv.slice(2);
  const view = await open({ size: { width: 960, height: 540 }, args: (process.env.CHROME_ARGS || '').split(' ').filter(Boolean) });
  try {
    await view.page.goto(view.url('tools/skins/page.html'));
    if (expression) await take(view.page, expression, out);
    else {
      fs.mkdirSync(out, { recursive: true });
      const names = await view.page.evaluate('Object.keys(Look.sheets)');
      for (const name of names) await take(view.page, `Look.sheets.${name}()`, path.join(out, name + '.jpg'));
    }
  } catch (e) { console.log('ERROR', e.message.slice(0, 1500)); }
  if (view.errors.length) console.log('PAGE ERRORS\n' + view.errors.slice(0, 8).join('\n'));
  await view.close();
})();
