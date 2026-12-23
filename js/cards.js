/* Twenty-One: what lies on the table. The number cards of both players, the deck, and the trump cards in play.
   There is only one of each number, so a card is known by its number. */
(function (root) {
  const LL = root.LL = root.LL || {};
  const T = root.THREE, K = LL.Kit, A = LL.Art;
  const { lerp, v3 } = K;
  const W = .20, D = .28, TOP = .80, THICK = .0026;
  const DECK = { x: .86, z: -.04, turn: .06 };
  const Cards = LL.Cards = { skins: ['paper', 'paper'] };
  let scene, shape, deck, deckTop;
  const cards = new Map(), tiles = new Map(), leaving = [], jobs = [];

  // ------------------------------------------------------------------ pictures

  const atlases = {};
  // One picture for both sides of a card: the number on the left, the back on the right.
  function atlas(skin, what) {
    const key = skin + ':' + what;
    if (atlases[key]) return atlases[key];
    const front = LL.Skins.paint(skin, what), back = (atlases[skin + ':sides'] = atlases[skin + ':sides'] || LL.Skins.paint(skin, 'back'));
    const join = part => { const c = A.canvas(640, 448), g = c.getContext('2d'); if (front[part]) g.drawImage(front[part], 0, 0); if (back[part]) g.drawImage(back[part], 320, 0); return c; };
    const map = join('map'), out = atlases[key] = { map: K.texture(map), front, back, canvas: map };
    if (front.glow || back.glow) { out.glow = front.glow === front.map ? out.map : K.texture(join('glow')); out.glow.shared = true; }
    out.map.shared = true;
    return out;
  }
  // Paints the cards of these skins ahead of time, now and then one, or one per frame when they are needed (hurry).
  Cards.prepare = skins => { jobs.length = 0; Cards.hurry = false; for (const s of new Set(skins)) for (let n = 1; n <= 11; n++) if (!atlases[s + ':' + n]) jobs.push(() => { const a = atlas(s, n); if (LL.Room.ren) { LL.Room.ren.initTexture(a.map); if (a.glow) LL.Room.ren.initTexture(a.glow); } }); };
  Cards.preparing = () => jobs.length;
  // Frees the pictures of skins nobody uses now.
  Cards.forget = keep => {
    for (const key of Object.keys(atlases)) if (!keep.includes(key.split(':')[0])) { const a = atlases[key]; if (a.map && a.map.dispose) { a.map.dispose(); if (a.glow) a.glow.dispose(); } delete atlases[key]; }
  };

  // A flat card with rounded corners: face up, back down, and a thin side.
  function cardShape() {
    const r = W * .05, s = new T.Shape(), x = W / 2, y = D / 2;
    s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
    const flat = new T.ShapeGeometry(s, 3), p = flat.attributes.position, ix = flat.index.array, P = [], N = [], U = [], I = [], n = p.count;
    for (const side of [1, -1]) for (let i = 0; i < n; i++) { P.push(p.getX(i), side * THICK / 2, -p.getY(i)); N.push(0, side, 0); const u = p.getX(i) / W + .5, v = p.getY(i) / D + .5; U.push(side > 0 ? u * .5 : .5 + (1 - u) * .5, v); }
    for (let i = 0; i < ix.length; i += 3) { I.push(ix[i], ix[i + 1], ix[i + 2]); I.push(n + ix[i], n + ix[i + 2], n + ix[i + 1]); }
    const rim = s.getPoints(3);
    for (let i = 0; i < rim.length - 1; i++) {
      const a = rim[i], b = rim[i + 1], at = P.length / 3, nx = b.y - a.y, nz = b.x - a.x, l = Math.hypot(nx, nz) || 1;
      for (const [q, e] of [[a, 1], [b, 1], [b, -1], [a, -1]]) { P.push(q.x, e * THICK / 2, -q.y); N.push(nx / l, 0, nz / l); U.push((q.x / W * .96 + .5) * .5, q.y / D * .97 + .5); }
      I.push(at, at + 2, at + 1, at, at + 3, at + 2);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I);
    return g;
  }
  function dress(skin, what) {
    const a = atlas(skin, what), s = what === 'over' ? LL.Skins.over : LL.SKINS.find(x => x.id === skin) || LL.SKINS[0], m = K.shaded(new T.MeshStandardMaterial({ map: a.map, roughness: s.rough, metalness: s.metal, envMapIntensity: .8, side: T.DoubleSide }));
    if (a.glow) { m.emissive.set('#ffffff'); m.emissiveMap = a.glow; m.emissiveIntensity = s.glowK; }
    return m;
  }

  // ------------------------------------------------------------------ places

  // Where card i of n lies. My row starts further right when it gets long, to stay clear of my total.
  function place(who, i, n) {
    if (who === 0) { const gap = Math.min(.232, 1.0 / Math.max(1, n - 1)), first = Math.max(-.27, -(n - 1) / 2 * gap - .01); return { x: first + i * gap, z: .335, turn: 0 }; }
    const gap = Math.min(.222, 1.0 / Math.max(1, n - 1)); return { x: (i - (n - 1) / 2) * gap - .01, z: -.405, turn: Math.PI };
  }
  const crooked = n => ((n * 37) % 9 - 4) * .011;
  const homeOf = () => ({ x: DECK.x, y: TOP + .004 + (Cards.left || 11) * .0042, z: DECK.z, turn: DECK.turn, flip: Math.PI });

  // Sends a card to a place. secs: how long it takes, lift: how high it flies, wait: when it leaves.
  function send(c, to, secs, lift, wait) {
    Object.assign(c, { from: Object.assign({}, c.now), to, age: -(wait || 0), secs: secs || .0001, lift: lift || 0 });
  }
  function newCard(who, what, skin) {
    const mesh = new T.Mesh(shape, dress(skin, what)); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
    const c = { mesh, who, what, skin, now: homeOf() }; Cards.pose(c); return c;
  }
  Cards.pose = c => { const p = c.now; c.mesh.position.set(p.x, p.y, p.z); c.mesh.rotation.set(0, p.turn, p.flip, 'YXZ'); };

  // Brings the table in line with a moment of the match. o.now: at once. o.gap: seconds between two cards that are dealt.
  Cards.table = (look, o) => {
    const s = o || {}, seen = new Set(); let order = 0;
    Cards.left = look.deck;
    const longest = Math.max(...look.p.map(p => p.cards.length));
    for (let i = 0; i < longest; i++) for (const who of [1, 0]) {
      const spot = look.p[who].cards[i]; if (!spot) continue;
      const n = look.p[who].cards.length + (Cards.fine === who ? 1 : 0), at = place(who, i, n), to = { x: at.x, y: TOP + THICK / 2 + .0008 + i * .0011, z: at.z, turn: at.turn + crooked(spot.n), flip: spot.up ? 0 : Math.PI };
      let c = cards.get(spot.n); const fresh = !c;
      if (fresh) { c = newCard(who, spot.n, Cards.skins[who]); cards.set(spot.n, c); }
      seen.add(spot.n);
      const g = c.to || c.now, moved = Math.hypot(g.x - to.x, g.z - to.z) > .3, same = !fresh && Math.abs(g.x - to.x) + Math.abs(g.z - to.z) + Math.abs(g.flip - to.flip) + Math.abs(g.y - to.y) < .0005;
      c.who = who;
      if (same) continue;
      if (s.now) { c.now = to; c.to = null; Cards.pose(c); continue; }
      send(c, to, fresh ? .36 : moved ? .42 : Math.abs(g.flip - to.flip) > .1 ? .34 : .24, fresh ? .13 : moved ? .16 : Math.abs(g.flip - to.flip) > .1 ? .11 : 0, fresh ? order++ * (s.gap || 0) : 0);
    }
    for (const [n, c] of cards) if (!seen.has(n)) { cards.delete(n); if (s.now) drop(c); else { send(c, homeOf(), .34, .10, leaving.length * .03); leaving.push(c); } }
    if (!look.p[0].cards.length && Cards.fineCard) { const c = Cards.fineCard; Cards.fineCard = null; Cards.fine = -1; send(c, homeOf(), .34, .1, 0); leaving.push(c); }
    rails(look, s);
    return order;
  };
  // The dark red card for whoever let the time run out.
  Cards.penalty = (who, look) => {
    Cards.fine = who; const n = look.p[who].cards.length, at = place(who, n, n + 1), c = Cards.fineCard = newCard(who, 'over', 'paper');
    c.now.flip = 0; send(c, { x: at.x, y: TOP + .012, z: at.z, turn: at.turn - .05, flip: 0 }, .30, .2, .12); Cards.table(look);
  };
  function drop(c) { scene.remove(c.mesh); c.mesh.material.dispose(); }

  // ------------------------------------------------------------------ trump cards in play

  const faces = {};
  function tileMap(id) {
    if (faces[id]) return faces[id];
    const g = LL.GEAR_BY_ID[id], c = A.canvas(160, 160, q => {
      q.fillStyle = '#f1f0ea'; q.fillRect(0, 0, 160, 160); A.dirt(q, 160, 160, 'multiply', .22, 200, (g.odds * 31) % 90); q.strokeStyle = '#c9c7bd'; q.lineWidth = 5; q.strokeRect(2, 2, 156, 156);
      const ink = g.kind === 'stake' ? '#b3141f' : '#0c0c0c'; q.fillStyle = q.strokeStyle = ink;
      if (g.face === '@') { q.translate(20, 20); q.scale(1.875, 1.875); q.lineWidth = 5; q.lineJoin = q.lineCap = 'round'; q.stroke(new Path2D(LL.ICONS[id])); } else { q.font = '700 104px "Barlow Condensed", "Arial Narrow", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(g.face, 80, 86); }
    });
    return faces[id] = Object.assign(K.texture(c), { shared: true });
  }
  function newTile(id, who) {
    const side = new T.MeshStandardMaterial({ color: '#d9d7cd', roughness: .7 }), top = new T.MeshStandardMaterial({ map: tileMap(id), roughness: .6, emissive: '#ffffff', emissiveMap: tileMap(id), emissiveIntensity: .12 });
    const mesh = new T.Mesh(K.plain(.098, .010, .098), [side, side, top, side, side, side]); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
    return { mesh, id, who, now: { x: who ? .12 : -.12, y: TOP + .22, z: who ? -.62 : .95, turn: who ? 1.2 : -1.2, flip: 0 } };
  }
  function rails(look, s) {
    const seen = new Set();
    look.p.forEach((p, who) => p.rail.forEach((x, i) => {
      seen.add(x.seq); let t = tiles.get(x.seq);
      const to = { x: -.40 + i * .118, y: TOP + .006, z: who ? -.17 : .06, turn: crooked(x.seq) * 1.4, flip: 0 };
      if (!t) { t = newTile(x.id, who); tiles.set(x.seq, t); if (s.now) { t.now = to; Cards.pose(t); } else send(t, to, .42, .06, 0); } else if (Math.abs((t.to || t.now).x - to.x) > .001) send(t, to, .25, .02, 0);
    }));
    for (const [k, t] of tiles) if (!seen.has(k)) { tiles.delete(k); if (s.now) dropTile(t); else { t.gone = 0; leaving.push(t); if (look.p[0].cards.length) shatter(t); } }
  }
  function dropTile(t) { scene.remove(t.mesh); t.mesh.geometry.dispose(); t.mesh.material.forEach(m => m.dispose()); }
  function shatter(t) { LL.Room.chips.burst([t.now.x, TOP + .02, t.now.z], 18, { speed: .7, push: [0, .7, 0], life: .7, size: .010, color: ['#efeee8', '#cfcdc3', '#1a1a1a'], spread: .08 }); }
  // A trump card that works at once: it lands in the middle, is seen, and goes.
  Cards.flash = (id, who) => { const t = newTile(id, who); send(t, { x: -.40 + .118 * (Cards.railLength || 0), y: TOP + .006, z: who ? -.17 : .06, turn: .05, flip: 0 }, .34, .06, 0); t.leaveAt = 1.25; leaving.push(t); };

  // ------------------------------------------------------------------ each frame

  Cards.build = where => {
    scene = where; shape = cardShape();
    deck = new T.Mesh(K.box(W, 1, D, .0001), K.shaded(new T.MeshStandardMaterial({ color: '#8f8a7c', roughness: .9 }))); deck.castShadow = deck.receiveShadow = true; deck.rotation.y = DECK.turn;
    deckTop = new T.Mesh(shape, dress('paper', 1)); deckTop.receiveShadow = true; deckTop.rotation.set(0, DECK.turn, Math.PI, 'YXZ');
    const o = new T.Group(); o.add(deck, deckTop); scene.add(o); Cards.left = 11; Cards.fine = -1; stack();
  };
  function stack() { const h = Math.max(.0005, Cards.left * .0042); deck.scale.y = h; deck.position.set(DECK.x, TOP + h / 2, DECK.z); deckTop.position.set(DECK.x, TOP + h + .001, DECK.z); deck.visible = deckTop.visible = Cards.left > 0; Cards.shown = Cards.left; }
  const smooth = x => x * x * (3 - 2 * x);
  function move(c, dt) {
    if (!c.to) return; c.age += dt; if (c.age < 0) return;
    const x = Math.min(1, c.age / c.secs), e = smooth(x), a = c.from, b = c.to, p = c.now;
    for (const k of ['x', 'z', 'turn', 'flip']) p[k] = lerp(a[k], b[k], e);
    p.y = lerp(a.y, b.y, e) + Math.sin(Math.PI * x) * c.lift;
    if (x >= 1) { Object.assign(p, b); c.to = null; }
    Cards.pose(c);
  }
  let turnOf = 0, rest = 0;
  Cards.tick = (t, dt) => {
    if (jobs.length && (Cards.hurry || ++rest % 7 === 0)) jobs.shift()();
    if (Cards.shown !== Cards.left) stack();
    const alive = []; for (const c of cards.values()) { move(c, dt); alive.push(c); }
    for (const x of tiles.values()) move(x, dt);
    if (Cards.fineCard) move(Cards.fineCard, dt);
    for (let i = leaving.length - 1; i >= 0; i--) {
      const c = leaving[i]; move(c, dt);
      if (c.id) { if (c.leaveAt !== undefined) { c.leaveAt -= dt; if (c.leaveAt > 0) continue; } c.gone = (c.gone || 0) + dt * 5; c.mesh.scale.setScalar(Math.max(.001, 1 - c.gone)); if (c.gone >= 1) { dropTile(c); leaving.splice(i, 1); } } else if (!c.to) { drop(c); leaving.splice(i, 1); }
    }
    for (const c of alive) { const m = c.mesh.material; if (m.emissiveMap && c.what !== 'over') { const s = LL.SKINS.find(x => x.id === c.skin); m.emissiveIntensity = s.glowK * LL.Skins.live(c.skin, t + c.what * .37) * .85; } }
    // moving pictures: one card per frame is repainted, on a phone one every fourth frame
    if (alive.length && (!LL.Room.plain || ++turnOf % 4 === 0)) { const c = alive[(LL.Room.plain ? turnOf >> 2 : turnOf++) % alive.length], a = atlases[c.skin + ':' + c.what]; if (a && a.front.frame && a.front.frame(t)) { a.canvas.getContext('2d').drawImage(a.front.map, 0, 0); a.map.needsUpdate = true; } }
  };
  Cards.clear = () => { for (const c of cards.values()) drop(c); cards.clear(); for (const t of tiles.values()) dropTile(t); tiles.clear(); for (const c of leaving) c.id ? dropTile(c) : drop(c); leaving.length = 0; if (Cards.fineCard) drop(Cards.fineCard); Cards.fineCard = null; Cards.fine = -1; Cards.left = 11; };

  // The far edge of a card on the screen: where its small sign goes. null while it is moving.
  Cards.spot = n => {
    const c = cards.get(n); if (!c || (c.to && c.age / c.secs < .85)) return null;
    const p = c.now, z = p.z - D * .5, a = LL.Room.where(p.x - W / 2, TOP, z), b = LL.Room.where(p.x + W / 2, TOP, z); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, w: b.x - a.x };
  };
  Cards.list = () => cards;
})(typeof globalThis !== 'undefined' ? globalThis : this);
