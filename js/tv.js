/* Twenty-One: the televisions that tell you what is going on, and the counter box with both players' numbers.
   All screens show the same picture. The words are painted on one canvas, the bad reception is made in the shader. */
(function (root) {
  const LL = root.LL = root.LL || {};
  const T = root.THREE, K = LL.Kit, A = LL.Art;
  const FONT = '"Barlow Condensed", "Arial Narrow", sans-serif';

  // Middle of the glass, how it is turned, its size, how deep the case is, how bright it is.
  const SETS = [
    { at: [.99, 1.40, -1.92], turn: [.02, -.27, .015], w: .90, h: .76, deep: .46, bright: 1 },
    { at: [-1.74, 1.68, -1.66], turn: [.12, .48, .06], w: .42, h: .46, deep: .34, bright: .9 },
    { at: [-.74, 1.545, -1.66], turn: [.24, .16, -.23], w: .74, h: .42, deep: .3, bright: .82 },
    { at: [-.90, .90, -1.80], turn: [0, .22, 0], w: .48, h: .44, deep: .34, bright: .72 },
    { at: [.93, 2.03, -1.90], turn: [0, -.27, Math.PI / 2], w: .34, h: .42, deep: .32, bright: .8 },
    { at: [-2.22, 1.42, -.62], turn: [.02, 1.22, 0], w: .80, h: .64, deep: .44, bright: .85 },
    { at: [-2.28, .82, .42], turn: [0, 1.5, .05], w: .50, h: .42, deep: .36, bright: .7 },
    { at: [2.30, 1.58, -.62], turn: [.05, -1.15, -.05], w: .66, h: .54, deep: .4, bright: .8 },
    { at: [2.34, .84, .50], turn: [0, -1.5, .03], w: .52, h: .44, deep: .36, bright: .75 },
    { at: [-1.05, 1.62, 2.55], turn: [0, 2.7, .04], w: .72, h: .58, deep: .4, bright: .8 }
  ];

  const VERTEX = 'attribute vec3 color; varying vec2 vU; varying vec3 vK; void main(){ vU=uv; vK=color; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
  const FRAGMENT = `
    varying vec2 vU; varying vec3 vK;                       // vK: a number of its own, brightness, width by height
    uniform sampler2D tWord; uniform float uT, uOn, uRed, uBurst; uniform vec3 uInk;
    float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    void main(){
      vec2 uv=vU, e=abs(uv-.5)*2.; float seed=vK.x*17.;
      vec2 e2=e*e, e8=e2*e2; e8*=e8; float mask=smoothstep(1.126,.752,e8.x+e8.y);
      float jump=step(.988,h(vec2(floor(uT*2.6)+seed,1.)))*.09+uBurst*.25*h(vec2(floor(uT*21.),seed));
      float tear=(h(vec2(floor(uv.y*64.),floor(uT*25.)+seed))-.5)*(.003+.07*uBurst)+sin(uv.y*9.+uT*3.+seed)*.0022;
      vec2 q=vec2(uv.x+tear,fract(uv.y+jump));
      float b1=sin((uv.y+uT*.065+seed)*44.)*.5+.5, b2=sin((uv.y-uT*.10+seed*.3)*15.)*.5+.5, bars=.46+.40*b1*b2+.14*b2;
      float n=h(floor(uv*vec2(190.*vK.z,190.))+floor(uT*30.)*.371+seed);
      vec3 ground=vec3(.60,.64,.645)*(bars+(n-.5)*.34);
      float a=vK.z/1.3333; vec2 w=q-.5; if(a>1.) w.x*=mix(1.,a,.65); else w.y*=mix(1.,1./a,.65); w+=.5;
      float inside=step(0.,w.x)*step(w.x,1.)*step(0.,w.y)*step(w.y,1.);
      #ifdef PLAIN
      vec3 word=vec3(texture2D(tWord,w).r*inside);
      #else
      vec3 word=vec3(texture2D(tWord,w+vec2(.0055,0.)).r,texture2D(tWord,w).r,texture2D(tWord,w-vec2(.0055,0.)).r)*inside;
      #endif
      vec3 c=mix(ground*.86,uInk*(1.02+.14*b1),word);
      vec3 red=vec3(.66,.035,.045)*(bars*1.45+(n-.5)*.36); red=mix(red,vec3(1.,.90,.86),word);
      c=mix(c,red,uRed); c=mix(c,vec3(n)*vec3(.95,1.,1.),uBurst*.75);
      #ifdef PLAIN
      c*=.88;
      #else
      c*=.88+.12*sin(uv.y*400.);
      #endif
      float rim=max(e2.x,e2.y); c*=1.-.5*rim*rim*max(e.x,e.y);
      c+=vec3(.10,.11,.12)*smoothstep(.42,.0,length((uv-vec2(.24,.84))*vec2(1.,1.9)));       // the lamp in the glass
      gl_FragColor=vec4(c*mask*uOn*vK.y,1.);
    }`;

  const TV = LL.TV = { on: 1, burst: 0, redness: 0, wantRed: 0, now: '' };
  let words, wordTex, screens;

  // The cases: a front frame, a body, a smaller back, two knobs and a line of slots.
  function cases() {
    const bag = new K.Bag(), dark = '#232323', trim = '#3a3936';
    SETS.forEach((s, i) => {
      const under = new T.Matrix4().compose(K.v3(...s.at), new T.Quaternion().setFromEuler(new T.Euler(...s.turn, 'YXZ')), K.v3(1, 1, 1));
      const { w, h, deep } = s, f = Math.min(w, h) * .085, low = f * 1.9, put = (g, o) => bag.add(g, Object.assign({ under }, o));
      const shade = i % 3 === 1 ? '#2d2722' : dark;
      put(K.box(w + f * 2, f, .07, .012), { at: [0, h / 2 + f / 2, 0], color: shade }); put(K.box(w + f * 2, low, .07, .012), { at: [0, -h / 2 - low / 2, 0], color: shade });
      for (const x of [-1, 1]) put(K.box(f, h + .02, .07, .012), { at: [x * (w / 2 + f / 2), 0, 0], color: shade });
      put(K.box(w + f * 1.7, h + f + low * .8, deep * .55, .02), { at: [0, -low * .25, -.03 - deep * .275], color: shade });
      put(K.box(w * .72, h * .74, deep * .5, .03), { at: [0, 0, -deep * .75], color: '#191919' });
      put(K.plain(w * 1.012, .004, .012), { at: [0, h / 2 + .002, .036], color: trim }); put(K.plain(w * 1.012, .004, .012), { at: [0, -h / 2 - .002, .036], color: trim });
      for (const x of [.40, .46]) put(K.rod(f * .30, .022, 12), { at: [w * x, -h / 2 - low * .5, .042], turn: [Math.PI / 2, 0, 0], color: trim });
      put(K.plain(w * .1, f * .16, .006), { at: [0, -h / 2 - low * .55, .038], color: '#77746c' });
      for (let k = 0; k < 5; k++) put(K.plain(w * .2, .003, .004), { at: [-w * .34, -h / 2 - low * (.28 + k * .12), .036], color: '#0a0a0a' });
    });
    // what they hang from and stand on
    const pole = (x, z, y0, y1, r) => bag.add(K.rod(r || .012, y1 - y0, 8), { at: [x, (y0 + y1) / 2, z], color: '#1d1c1b' });
    pole(-1.42, -1.86, 1.9, 3, .014); pole(-1.60, -1.86, 1.9, 3, .014); pole(-.50, -1.80, 1.7, 3); pole(-.98, -1.76, 1.76, 3);
    bag.add(K.box(1.3, .06, .62, .01), { at: [1.02, .95, -2.12], turn: [0, -.27, 0], color: '#2a2019' });
    for (const [x, z] of [[.52, -1.80], [1.50, -1.92], [.60, -2.34], [1.60, -2.42]]) bag.add(K.box(.07, .94, .07, .006), { at: [x, .47, z], color: '#241b15' });
    bag.add(K.box(.8, .62, .6, .012), { at: [-1.02, .31, -1.98], turn: [0, .2, 0], color: '#2b2119' });
    bag.add(K.box(.7, 1.0, .9, .012), { at: [-2.55, .5, -.7], color: '#1f1b18' }); bag.add(K.box(.6, .5, .7, .012), { at: [-2.6, .25, .42], color: '#241d18' });
    bag.add(K.box(.6, 1.2, .8, .012), { at: [2.65, .6, -.72], color: '#1f1b18' }); bag.add(K.box(.6, .52, .7, .012), { at: [2.65, .26, .52], color: '#241d18' });
    bag.add(K.box(.9, 1.2, .5, .012), { at: [-1.12, .6, 2.78], color: '#1f1b18' });
    return bag.mesh(K.paint({ roughness: .42, envMapIntensity: .7 }));
  }

  function glass() {
    const bag = new K.Bag();
    SETS.forEach((s, i) => {
      const g = new T.PlaneGeometry(s.w, s.h, 10, 8), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const x = p.getX(k) / s.w * 2, y = p.getY(k) / s.h * 2; p.setZ(k, .010 + .045 * s.w * (1 - x * x) * (1 - y * y)); }
      const under = new T.Matrix4().compose(K.v3(...s.at), new T.Quaternion().setFromEuler(new T.Euler(...s.turn, 'YXZ')), K.v3(1, 1, 1));
      bag.add(g, { under, color: new T.Color((i * .37 + .11) % 1, s.bright, s.w / s.h) });
    });
    const m = new T.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: (LL.Room.plain ? '#define PLAIN\n' : '') + FRAGMENT, uniforms: { tWord: { value: wordTex }, uT: { value: 0 }, uOn: { value: 1 }, uRed: { value: 0 }, uBurst: { value: 0 }, uInk: { value: new T.Color(1, 1, 1) } } });
    return bag.mesh(m, false);
  }

  // The haze around each screen: light in dusty air. It turns red with the picture.
  function haze() {
    const bag = new K.Bag();
    SETS.forEach(s => bag.add(new T.PlaneGeometry(s.w * 2.3, s.h * 2.4), { under: new T.Matrix4().compose(K.v3(...s.at), new T.Quaternion().setFromEuler(new T.Euler(...s.turn, 'YXZ')), K.v3(1, 1, 1)), at: [0, 0, .09], color: new T.Color(0, s.bright, 1) }));
    const m = new T.ShaderMaterial({ vertexShader: VERTEX, transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uOn: screens.material.uniforms.uOn, uRed: screens.material.uniforms.uRed },
      fragmentShader: 'varying vec2 vU; varying vec3 vK; uniform float uOn,uRed; void main(){ vec2 p=(vU-.5)*2.; float d=length(p*vec2(1.,1.)), k=pow(max(0.,1.-d),1.7); gl_FragColor=vec4(mix(vec3(.62,.70,.74),vec3(1.,.10,.10),uRed)*k*uOn*vK.y*.17,1.); }' });
    const o = bag.mesh(m, false); o.renderOrder = 3; return o;
  }

  // Paints the words. rows: [text, size] with size 1 for the largest.
  function write(rows, foot) {
    const g = words.getContext('2d'), W = words.width, H = words.height;
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    const room = H * (foot ? .58 : .84), tall = Math.min(room / rows.reduce((n, r) => n + r[1], 0), H * .46);
    let y = (foot ? H * .365 : H / 2) - tall * rows.reduce((n, r) => n + r[1], 0) / 2;
    for (const [text, size] of rows) {
      const px = tall * size * 1.08;
      g.font = '700 ' + px + 'px ' + FONT;
      const wide = g.measureText(text).width, fit = Math.min(1, W * .88 / wide);
      g.save(); g.translate(W / 2, y + tall * size / 2 + px * .03); g.scale(fit, 1); g.shadowColor = 'rgba(255,255,255,.60)'; g.shadowBlur = px * .30; g.fillText(text, 0, 0); g.shadowBlur = 0; g.fillText(text, 0, 0); g.restore();
      y += tall * size;
    }
    if (foot) { g.font = '700 ' + H * .235 + 'px ' + FONT; g.fillText(foot, W / 2, H * .825); }
    wordTex.needsUpdate = true;
  }

  // What the screens say. o.red: the screens turn red. o.ink: colour of the words. o.foot: a small line below (the seconds left).
  TV.say = (rows, o) => {
    const s = o || {}, list = (Array.isArray(rows) ? rows : [rows]).map(r => Array.isArray(r) ? r : [r, 1]), key = JSON.stringify(list) + (s.foot || '') + (s.red || '') + (s.ink || '');
    if (key === TV.now) return;
    const same = TV.rows === JSON.stringify(list) && !!s.red === !!TV.wantRed;           // only the seconds changed: no jump in the picture
    TV.now = key; TV.rows = JSON.stringify(list); TV.wantRed = s.red ? 1 : 0;
    if (!screens) return;
    write(list, s.foot);
    screens.material.uniforms.uInk.value.set(s.ink || '#f4f8fa');
    if (!same) TV.burst = 1;
  };
  TV.tick = (t, dt) => {
    TV.burst = Math.max(0, TV.burst - dt * 3.6);
    TV.redness += (TV.wantRed - TV.redness) * K.near(TV.wantRed ? 14 : 6, dt);
    const u = screens.material.uniforms;
    u.uT.value = t % 600; u.uBurst.value = TV.burst * (LL.calm ? .35 : 1); u.uRed.value = TV.redness; u.uOn.value = TV.on * (.97 + Math.sin(t * 23) * .015 + Math.sin(t * 7.1) * .015);
  };

  // --- the counter box: what each has left, and what each loses if this round goes wrong ---
  const Count = LL.Count = { left: [7, 7], bets: [0, 0], seen: [7, 7, 0, 0], turn: 0, busy: false };
  let face, faceTex, dirty = true;
  function flap(g, x, y, w, h, text, ink, roll) {
    g.fillStyle = '#0b0b0b'; g.fillRect(x, y, w, h);
    const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, '#1d1d1c'); q.addColorStop(.5, '#101010'); q.addColorStop(.52, '#1a1a19'); q.addColorStop(1, '#0c0c0c');
    g.fillStyle = q; g.fillRect(x + 3, y + 3, w - 6, h - 6);
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.translate(x + w / 2, y + h / 2); g.scale(1, roll ? .55 : 1);
    g.font = '700 ' + h * .98 + 'px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ink; g.fillText(text, 0, h * .045);
    g.restore();
    g.fillStyle = '#000'; g.fillRect(x, y + h / 2 - 1.5, w, 3);
  }
  function drawCount() {
    const g = face.getContext('2d'), W = face.width, H = face.height, two = n => String(Math.max(0, n)).padStart(2, '0');
    g.fillStyle = '#121110'; g.fillRect(0, 0, W, H); A.dirt(g, W, H, 'multiply', .5, 512);
    ['ENEMY', 'YOU'].forEach((name, row) => {
      const who = 1 - row, y = 26 + row * 160, n = Count.seen[who], bet = Count.seen[2 + who], roll = Count.roll === who, low = n <= 2 && Count.round;
      g.font = '700 46px ' + FONT; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#c9c4b6'; g.fillText(name, 26, y + 70);
      [...two(n)].forEach((d, i) => flap(g, 168 + i * 92, y, 86, 134, d, low ? '#ff4a4a' : '#f2f1ea', roll));
      if (Count.round) { g.font = '700 74px ' + FONT; g.fillStyle = '#e0252f'; g.textAlign = 'center'; g.fillText(bet ? '\u2212' + bet : '0', 428, y + 72); }
    });
    faceTex.needsUpdate = true; dirty = false;
  }
  // The box shows new numbers at once, or rolls to them one by one with a flap each.
  Count.set = (left, bets, round, now) => {
    Count.left = left.slice(); Count.bets = bets.slice(); Count.round = round;
    if (now) { Count.seen = [...left, ...bets]; Count.roll = -1; dirty = true; }
  };
  Count.tick = dt => {
    const goal = [...Count.left, ...Count.bets];
    if ((Count.wait = (Count.wait || 0) - dt) <= 0) {
      const i = goal.findIndex((x, k) => x !== Count.seen[k]);
      if (i >= 0) { Count.seen[i] += Math.sign(goal[i] - Count.seen[i]); Count.roll = i; Count.wait = .085; dirty = true; if (Count.sound) Count.sound(); } else if (Count.roll >= 0) { Count.roll = -1; dirty = true; }
    }
    if (dirty && face) drawCount();
  };
  function box() {
    const o = new T.Group(), bag = new K.Bag(), W = .52, H = .334;
    face = A.canvas(512, 340); faceTex = K.texture(face);
    bag.add(K.box(W + .05, H + .05, .16, .012), { at: [0, 0, -.085], color: '#201f1d' }); bag.add(K.box(W + .08, .03, .20, .006), { at: [0, H / 2 + .03, -.07], color: '#2b2926' }); bag.add(K.box(W + .08, .025, .20, .006), { at: [0, -H / 2 - .03, -.07], color: '#2b2926' });
    for (const x of [-.2, .2]) { bag.add(K.rod(.010, 1.2, 8), { at: [x, H / 2 + .62, -.08], color: '#171615' }); bag.add(K.rod(.024, .03, 10), { at: [x, H / 2 + .05, -.08], color: '#3a3733' }); }
    for (const x of [-1, 1]) for (const y of [-1, 1]) bag.add(K.rod(.008, .012, 8), { at: [x * (W / 2 + .012), y * (H / 2 + .012), .0], turn: [Math.PI / 2, 0, 0], color: '#56524b' });
    o.add(bag.mesh(K.paint({ roughness: .5, metalness: .55 })));
    const front = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshStandardMaterial({ map: faceTex, emissive: '#ffffff', emissiveMap: faceTex, emissiveIntensity: .62, roughness: .55 }));
    front.position.z = .002; o.add(front);
    return o;
  }

  TV.build = scene => {
    words = A.canvas(640, 480); wordTex = K.texture(words); wordTex.encoding = T.LinearEncoding;
    screens = glass(); scene.add(cases(), screens, haze());
    const b = Count.box = box(); b.position.set(-.77, 1.60, -.95); b.scale.setScalar(.94); b.rotation.set(.13, .27, 0, 'YXZ'); scene.add(b);
    const was = TV.now; TV.now = ''; if (was) { const rows = JSON.parse(TV.rows); TV.say(rows, { red: !!TV.wantRed }); }
    dirty = true;
  };
  // The fonts may arrive after the first picture.
  TV.repaint = () => { dirty = true; if (screens && TV.rows) { const rows = JSON.parse(TV.rows), red = !!TV.wantRed; TV.now = ''; TV.say(rows, { red }); } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
