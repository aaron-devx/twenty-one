/* Twenty-One: where I look. With a mouse my head follows the cursor. On a phone it follows the way the phone is pointed;
   where the phone can't tell (or won't), dragging a finger turns my head instead. */
(function (root) {
  const LL = root.LL = root.LL || {};
  const T = root.THREE, clamp = LL.Kit.clamp;
  const WIDE = .60, HIGH = .24, PHONE_WIDE = 1.05, PHONE_HIGH = .5;
  const Look = LL.Look = { sensor: 'unknown', turned: false };
  const bent = x => Math.sign(x) * Math.pow(Math.abs(x), 1.35);          // calm in the middle, further at the edges

  // x and y: where the cursor is on the stage, each from 0 to 1.
  Look.mouse = (x, y) => { const g = LL.Room.gaze; g.yaw = bent(clamp(x, 0, 1) * 2 - 1) * WIDE; g.pitch = bent(clamp(y, 0, 1) * 2 - 1) * HIGH; };

  // ------------------------------------------------------------------ the phone as a window

  const aim = { zero: null, yaw: 0, pitch: 0, at: 0 };
  let q, flat, turn, e, ahead;
  function heading(v) {
    if (!q) { q = new T.Quaternion(); flat = new T.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2); turn = new T.Quaternion(); e = new T.Euler(); ahead = new T.Vector3(); }
    const rad = Math.PI / 180, screenAngle = Look.turned ? 90 : (root.screen && screen.orientation && screen.orientation.angle !== undefined ? screen.orientation.angle : root.orientation || 0);
    e.set((v.beta || 0) * rad, (v.alpha || 0) * rad, -(v.gamma || 0) * rad, 'YXZ');
    q.setFromEuler(e).multiply(flat).multiply(turn.setFromAxisAngle(ahead.set(0, 0, 1), -screenAngle * rad));
    ahead.set(0, 0, -1).applyQuaternion(q);
    return { yaw: Math.atan2(ahead.x, -ahead.z), pitch: Math.asin(clamp(ahead.y, -1, 1)) };
  }
  function moved(v) {
    if (v.beta === null && v.gamma === null && v.alpha === null) return;
    Look.sensor = 'on'; aim.at = LL.Room.t;
    if (!Look.wanted) return;
    const h = heading(v);
    if (!aim.zero) aim.zero = { yaw: h.yaw, pitch: h.pitch };
    let yaw = h.yaw - aim.zero.yaw; yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    let pitch = aim.zero.pitch - h.pitch;
    // beyond the limits the middle comes along, so I never have to turn back all the way
    const over = (x, m) => x - clamp(x, -m, m); aim.zero.yaw += over(yaw, PHONE_WIDE); aim.zero.pitch -= over(pitch, PHONE_HIGH);
    aim.yaw = clamp(yaw, -PHONE_WIDE, PHONE_WIDE); aim.pitch = clamp(pitch, -PHONE_HIGH, PHONE_HIGH);
  }
  Look.center = () => { aim.zero = null; aim.yaw = aim.pitch = 0; drag.yaw = drag.pitch = 0; };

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
    const live = aim.zero && Look.wanted && Look.sensor === 'on' && LL.Room.t - aim.at < 1.5, g = LL.Room.gaze;   // no zero yet: the middle was just set anew
    g.yaw = clamp((live ? aim.yaw : 0) + drag.yaw, -PHONE_WIDE, PHONE_WIDE); g.pitch = clamp((live ? aim.pitch : 0) + drag.pitch, -PHONE_HIGH, PHONE_HIGH);
    if (live) { const k = dt * .035; aim.zero.yaw += aim.yaw * k; aim.zero.pitch -= aim.pitch * k; }              // very slowly, straight ahead becomes the middle again
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
