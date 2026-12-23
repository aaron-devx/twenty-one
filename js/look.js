/* Twenty-One: where I look. With a mouse my head follows the cursor. On a phone it follows the way the phone is pointed;
   where the phone can't tell (or won't), dragging a finger turns my head instead. */
(function (root) {
  const LL = root.LL = root.LL || {};
  const T = root.THREE, clamp = LL.Kit.clamp;
  const WIDE = .60, HIGH = .24, PHONE_WIDE = 1.05, PHONE_HIGH = .5, MORE = 1.3;      // MORE: sideways the view turns this much further than the phone
  const Look = LL.Look = { sensor: 'unknown', turned: false };
  const bent = x => Math.sign(x) * Math.pow(Math.abs(x), 1.35);          // calm in the middle, further at the edges

  // x and y: where the cursor is on the stage, each from 0 to 1.
  Look.mouse = (x, y) => { const g = LL.Room.gaze; g.yaw = bent(clamp(x, 0, 1) * 2 - 1) * WIDE; g.pitch = bent(clamp(y, 0, 1) * 2 - 1) * HIGH; };

  // ------------------------------------------------------------------ the phone as a window

  // The middle of the picture is a nail in a wall of the real world, and the glass shows where it lies from here. That works the same whether I sit, lie on my
  // back or have the phone flat on the table, where a compass direction would jump about with every tremble.
  const aim = { yaw: 0, pitch: 0, set: false, from: null, calm: 0, moved: 0, heard: 0 }, FAR = PHONE_WIDE / MORE;
  let q, back, near, rest, flat, turn, e, nail, v;
  function pose(o) {                                                      // q: how the glass lies in the world
    if (!q) { [q, back, near, rest, flat, turn] = Array.from({ length: 6 }, () => new T.Quaternion()); flat.set(-Math.SQRT1_2, 0, 0, Math.SQRT1_2); e = new T.Euler(); nail = new T.Vector3(); v = new T.Vector3(); }
    const rad = Math.PI / 180, screenAngle = Look.turned ? 90 : (root.screen && screen.orientation && screen.orientation.angle !== undefined ? screen.orientation.angle : root.orientation || 0);
    e.set((o.beta || 0) * rad, (o.alpha || 0) * rad, -(o.gamma || 0) * rad, 'YXZ');
    q.setFromEuler(e).multiply(flat).multiply(turn.setFromAxisAngle(v.set(0, 0, 1), -screenAngle * rad));
  }
  // Puts the nail where it lies this far beside the place I look at.
  function put(yaw, pitch) { aim.yaw = yaw; aim.pitch = pitch; nail.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).applyQuaternion(q); }
  function moved(o) {
    if (!o.beta && !o.gamma && !o.alpha) return;                          // no sensor, or it isn't awake yet
    Look.sensor = 'on';
    if (!Look.wanted) return;
    const now = LL.Room.t, gap = (o.timeStamp - aim.heard) / 1000; aim.heard = o.timeStamp; if (q) back.copy(q); pose(o); const step = back.angleTo(q);
    if (aim.set && step > .35 && step > gap * 10) free();                 // no hand is as quick as that: the sensor lost its way, so straight ahead is set anew
    if (rest.angleTo(q) > .008) { rest.copy(q); aim.moved = now; }
    // The nail was just taken out. It goes along until the phone is held still: the sensor starts anew after a pause, and on some phones it first swings by a
    // quarter turn, by itself, for two or three seconds.
    if (!aim.set) {
      if (aim.from === null || near.angleTo(q) > .03) { near.copy(q); aim.calm = now; if (aim.from === null) aim.from = now; }
      return put(0, 0);
    }
    v.copy(nail).applyQuaternion(back.copy(q).invert());
    const yaw = -Math.atan2(v.x, -v.z), pitch = Math.asin(clamp(v.y, -1, 1)), y = clamp(yaw, -FAR, FAR), p = clamp(pitch, -PHONE_HIGH, PHONE_HIGH);
    if (y !== yaw || p !== pitch) put(y, p); else { aim.yaw = y; aim.pitch = p; }                                    // beyond the limits the nail comes along, so I never have to turn back all the way
  }
  const free = () => { aim.set = false; aim.from = null; aim.yaw = aim.pitch = 0; };
  Look.center = () => { free(); drag.yaw = drag.pitch = 0; };

  // Two questions may stand before the sensor: that of a page around the game (LL.Host; allowing it reloads the page) and the phone's (only inside a tap).
  // Listening alone would already ask, so a computer with a mouse never listens.
  let gate = null, state = '', listening = false, asked = false;
  const listen = () => { if (!listening) { listening = true; addEventListener('deviceorientation', moved); } };
  const patience = s => new Promise(f => setTimeout(f, s * 1000));
  Look.boot = async touch => {
    if (!touch) return;
    try { gate = LL.Host && LL.Host.motion ? await LL.Host.motion() : null; if (gate) state = await gate.state(); } catch (e) { gate = null; }
    if (state === 'unavailable') Look.sensor = 'none';                               // the page around the game can't pass it on: only the finger
  };
  // Call it inside a tap, before a match. Done when nobody is being asked any more. Whether the sensor works shows only when it speaks.
  Look.ask = async () => {
    Look.wanted = true;
    if (Look.sensor === 'none' || Look.sensor === 'on' || asked || (LL.Host && LL.Host.motion && !gate)) return;
    asked = true;
    try {
      if (gate && state !== 'granted') { if (state === 'denied') return; await Promise.race([gate.request(), patience(20)]); state = await gate.state(); if (state !== 'granted') return; }
      listen(); const D = root.DeviceOrientationEvent; if (D && D.requestPermission && !(LL.App && LL.App.apk)) await Promise.race([D.requestPermission(), patience(20)]);
    } catch (e) { /* the finger does it */ }
  };
  Look.stop = () => { Look.wanted = false; Look.center(); };

  // ------------------------------------------------------------------ a finger on the glass

  const drag = { yaw: 0, pitch: 0, on: false };
  Look.drag = (dx, dy) => { drag.on = true; drag.yaw = clamp(drag.yaw - dx * 2.0, -PHONE_WIDE, PHONE_WIDE); drag.pitch = clamp(drag.pitch - dy * .9, -PHONE_HIGH, PHONE_HIGH); };
  Look.release = () => { drag.on = false; };

  // Each frame on a phone: sensor plus finger. A turned head slowly comes back once the finger is gone.
  Look.tick = dt => {
    if (!drag.on) { const k = Math.exp(-dt * 1.1); drag.yaw *= k; drag.pitch *= k; }
    const now = LL.Room.t, g = LL.Room.gaze;
    if (aim.from !== null && !aim.set) aim.set = now - aim.calm > .3 || now - aim.from > 3;
    // very slowly, where the phone points becomes the middle again, sooner far out at the edge, and soon once the phone lies still because I put it down
    if (aim.set) { const far = Math.max(Math.abs(aim.yaw) / FAR, Math.abs(aim.pitch) / PHONE_HIGH), k = Math.exp(-dt * (now - aim.moved > 2.5 ? 1.5 : .035 + .25 * Math.pow(far, 4))); put(aim.yaw * k, aim.pitch * k); }
    g.yaw = clamp(aim.yaw * MORE + drag.yaw, -PHONE_WIDE, PHONE_WIDE); g.pitch = clamp(aim.pitch + drag.pitch, -PHONE_HIGH, PHONE_HIGH);
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
