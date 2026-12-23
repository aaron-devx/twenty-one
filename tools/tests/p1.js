// A phone. Upright (the stage is turned) or sideways.
module.exports = async (page, shot) => {
  const out = [], ok = (name, v) => { out.push((v ? 'ok   ' : 'FAIL ') + name); };
  await page.waitForFunction(() => LL.Game.ready, null, { timeout: 60000 });
  await page.evaluate(() => { LL.Game.manual = true; LL.Room.testing = true; LL.Room.sharp = 1; LL.Room.resize(); window.run = async (secs, dt) => { dt = dt || 1 / 30; for (let t = 0; t < secs; t += dt) { LL.Game.step(dt); await null; await null; await null; await null; } LL.Room.draw(); }; });
  const U = await page.evaluate(() => ({ W: LL.UI.W, H: LL.UI.H, turn: LL.UI.turn, touch: LL.UI.touch, u: LL.UI.u })); console.log(JSON.stringify(U)); ok('touch and wide', U.touch && U.W > U.H);
  // a place on the stage to a place on the glass
  const at = (x, y) => U.turn ? [U.H - y, x] : [x, y], tap = async (x, y) => { await page.touchscreen.tap(...at(x, y)); };
  const tapOn = async q => { const b = await page.locator(q).first().boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };
  await page.evaluate(() => run(.8)); await shot('menu');
  await page.evaluate(() => { LL.Game.practice('quietplease', 'saw'); }); await page.evaluate(() => run(2.2)); await shot('vs');
  await tap(U.W / 2, U.H / 2); await page.evaluate(() => run(1));
  const mine = async () => { for (let i = 0; i < 60; i++) { if (await page.evaluate(() => !!LL.UI.wait)) return true; if (await page.evaluate(() => LL.UI.now !== 'match')) return false; await page.evaluate(() => run(.4)); } return false; };
  ok('my turn', await mine()); await page.evaluate(() => run(.5)); await shot('turn');
  const st = () => page.evaluate(() => ({ panel: !!LL.UI.panel, ask: document.querySelector('#ask').hidden ? '' : document.querySelector('#ask').textContent, wait: !!LL.UI.wait, cards: LL.UI.last.p[0].cards.length, total: document.querySelector('#myTotal').textContent, tags: [...document.querySelectorAll('#tags span')].map(e => e.textContent), yaw: LL.Room.cam.rotation.y, pitch: LL.Room.cam.rotation.x }));
  await tap(U.W * .3, U.H * .6); await page.evaluate(() => run(.25)); let a = await st(); ok('left half asks Stay? ' + a.ask, a.ask === 'Stay?'); await shot('ask_stay');
  await tap(U.W * .75, U.H * .55); await page.evaluate(() => run(.25)); a = await st(); ok('right half asks Draw? ' + a.ask, a.ask === 'Draw?'); await shot('ask_draw');
  await page.evaluate(() => run(3));
  await tapOn('#star'); await page.evaluate(() => run(.4)); a = await st(); ok('star opens the panel', a.panel); await shot('panel');
  await tapOn('#tiles .tile:nth-child(2)'); await page.evaluate(() => run(.3)); await shot('panel_pick'); const s = await page.evaluate(() => [LL.UI.pick, LL.UI.sure, document.querySelector('#about h3').textContent]); ok('tapping a trump shows it: ' + s.join(), s[0] === 1);
  ok('star hides behind the open panel', !(await page.locator('#star').isVisible())); await tap(U.W * .3, U.H * .5); await page.evaluate(() => run(.2)); a = await st(); ok('a tap beside the panel closes it and asks nothing', !a.panel && a.ask === '');
  const had = a.cards, can = await page.evaluate(() => LL.Rules.canDraw(LL.UI.wait.s, 0));
  if (can) { await tap(U.W * .75, U.H * .55); await page.evaluate(() => run(.15)); await tap(U.W * .75, U.H * .55); await page.evaluate(() => run(1.3)); a = await st(); ok('two taps draw ' + had + ' -> ' + a.cards, a.cards === had + 1); await shot('drawn'); }
  await mine();
  // swipe to look
  const cdp = await page.context().newCDPSession(page), touch = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1], id: 1 }] : [] });
  const y0 = (await st()).yaw; await touch('touchStart', at(U.W * .7, U.H * .5)); for (let i = 1; i <= 8; i++) await touch('touchMove', at(U.W * (.7 - i * .05), U.H * .5)); await page.evaluate(() => run(.5)); a = await st(); ok('dragging to the left looks right: ' + y0.toFixed(2) + ' -> ' + a.yaw.toFixed(2), a.yaw < y0 - .15); await shot('swipe'); await touch('touchEnd'); await page.evaluate(() => run(.1)); a = await st(); ok('no question after a drag', a.ask === ''); await page.evaluate(() => run(4));
  // the phone itself: fake the sensor
  const feel = (yaw, pitch, wrist = 0) => page.evaluate(([yaw, pitch, wrist, turned]) => {                          // wrist: turned around its own upright line, however it is held
    const T = THREE, cam = new T.Quaternion().setFromEuler(new T.Euler(pitch, -yaw + 1.1, 0, 'YXZ')).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -wrist)), angle = turned ? 90 : (screen.orientation ? screen.orientation.angle : 0);
    const turn = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -angle * Math.PI / 180), flat = new T.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), dev = cam.clone().multiply(turn.clone().invert()).multiply(flat.clone().invert()), e = new T.Euler().setFromQuaternion(dev, 'YXZ'), d = 180 / Math.PI;
    window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: e.y * d, beta: e.x * d, gamma: -e.z * d, absolute: false }));
  }, [yaw, pitch, wrist, U.turn]), wait = secs => page.evaluate(s => run(s), secs);
  await page.evaluate(() => LL.Look.ask()); await feel(0, -.3); await page.evaluate(() => run(.6)); const c = await st();
  for (const a of [.15, .3, .45, .5, .5]) { await feel(a, -.3); await wait(.2); } let r = await st(); ok('phone to the right: ' + c.yaw.toFixed(2) + ' -> ' + r.yaw.toFixed(2), r.yaw < c.yaw - .35); await shot('phone_right');
  for (const a of [.25, 0, -.25, -.5, -.5]) { await feel(a, -.3); await wait(.2); } r = await st(); ok('phone to the left: ' + r.yaw.toFixed(2), r.yaw > c.yaw + .35); await shot('phone_left');
  for (const [a, b] of [[-.25, -.2], [0, -.1], [0, .1], [0, .1]]) { await feel(a, b); await wait(.25); } r = await st(); ok('phone up: ' + c.pitch.toFixed(2) + ' -> ' + r.pitch.toFixed(2), r.pitch > c.pitch + .25); await shot('phone_up');
  await wait(5); r = await st(); const lay = r.yaw; await feel(.02, .11); await wait(.4); r = await st();
  ok('put down, the phone looks straight ahead soon, and a touch does not turn it away again: ' + lay.toFixed(2) + ' ' + r.yaw.toFixed(2), Math.abs(lay - y0) < .12 && Math.abs(r.yaw - y0) < .12);
  // sitting, on the table, lying on my back: the same turn of the wrist turns the view as far, and a tremble stays a tremble
  for (const [how, tilt] of [['on the lap', -.9], ['flat on the table', -1.55], ['over my face', 1.3]]) {
    await page.evaluate(() => LL.Look.center()); await feel(0, tilt); await wait(.6); let far = 0; for (const [a, b, w] of [[.01, 0, .01], [-.01, .01, -.01], [.02, -.01, 0], [0, .01, .01]]) { await feel(a, tilt + b, w); await wait(.2); far = Math.max(far, Math.abs((await st()).yaw - y0)); }
    for (const w of [.1, .2, .3, .3]) { await feel(0, tilt, w); await wait(.25); } r = await st(); ok(how + ': a tremble turns the view by ' + far.toFixed(3) + ', the wrist by ' + (y0 - r.yaw).toFixed(2), far < .08 && y0 - r.yaw > .25 && y0 - r.yaw < .5);
  }
  await page.evaluate(() => LL.Look.center());
  await tapOn('#pause'); await page.evaluate(() => run(.3)); await shot('pause'); ok('paused', await page.evaluate(() => LL.Clock.held));
  await feel(.8, -.1); await tapOn('#choice [data-i="0"]'); for (let i = 0; i < 4; i++) { await feel(.8, -.1); await page.evaluate(() => run(.25)); }
  r = await st(); ok('after a pause, where the phone points is straight ahead: ' + r.yaw.toFixed(2), !(await page.evaluate(() => LL.Clock.held)) && Math.abs(r.yaw - y0) < .12); await shot('resumed');
  // the sensor starts anew after a pause, and may swing by a quarter turn by itself
  await page.evaluate(() => LL.Look.center()); for (let i = 0; i <= 30; i++) { await feel(i * .05, -.1); await wait(1 / 30); } await wait(.4); r = await st(); const early = r.yaw;
  for (let i = 0; i <= 30; i++) { await feel(1.5 - i * .05, -.1); await wait(1 / 30); } r = await st(); const late = r.yaw; await wait(5); r = await st();
  ok('a swing of the sensor right after a pause turns nothing (' + (early - y0).toFixed(2) + '), a later one (' + (late - y0).toFixed(2) + ') is over soon (' + (r.yaw - y0).toFixed(2) + ')', Math.abs(early - y0) < .12 && late - y0 > .5 && Math.abs(r.yaw - y0) < .12);
  // the sensor loses its way: from one moment to the next the phone is said to lie flat. Or it says nothing but zeros
  await wait(1); await feel(0, 0); await wait(1); let most = 0; const look = async () => { await wait(.2); const x = await st(); most = Math.max(most, Math.abs(x.yaw - y0), Math.abs(x.pitch - c.pitch)); };
  await feel(0, 0); await feel(0, -1.48); await look(); await look(); await page.evaluate(() => dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: 0, gamma: 0 }))); await look(); await feel(0, -1.48); await feel(0, 0); await look(); await look();
  ok('a jump that no hand can make turns nothing: ' + most.toFixed(2), most < .15);
  // some graphics lose the picture that the room is drawn into: it is noticed, and made anew
  const gone = await page.evaluate(async () => {
    const R = LL.Room, ren = R.ren, gl = ren.getContext(), set = ren.setRenderTarget, play = async secs => { for (let t = 0; t < secs; t += .1) { LL.Game.step(.1); R.draw(); await new Promise(f => setTimeout(f, 5)); } };
    let big = null; ren.setRenderTarget = (t, a, b) => { if (t && t.width === R.canvas.width) big = t; return set.call(ren, t, a, b); }; const whole = () => { R.draw(); gl.bindFramebuffer(gl.FRAMEBUFFER, ren.properties.get(big).__webglFramebuffer); const yes = gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE) !== gl.NONE; ren.resetState(); return yes; };
    await play(3); const before = [R.lost, whole()]; gl.bindFramebuffer(gl.FRAMEBUFFER, ren.properties.get(big).__webglFramebuffer); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0); ren.resetState();
    const broken = whole(); await play(3); const after = [R.lost, whole()]; await play(3); ren.setRenderTarget = set; return { before, broken, after, later: R.lost };
  });
  ok('a lost picture is made anew, once: ' + JSON.stringify(gone), gone.before[0] === 0 && gone.before[1] && !gone.broken && gone.after[0] === 1 && gone.after[1] && gone.later === 1); await shot('anew');
  console.log(out.join('\n'));
};
