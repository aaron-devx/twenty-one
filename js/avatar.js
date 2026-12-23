/* TWENTY-ONE: the people at the table.
   Block people, built and painted in code: big soft head, boxy body, painted clothes, faces as flat pictures.
   LL.Avatar.build(look, tone) returns a rig that sits, stands, moves, makes faces and can come apart.
   Sizes are metres. A person stands on y=0 and faces +z. "Out" always means away from the middle of the body. */
(function (root) {
  const LL = root.LL = root.LL || {};
  const PI = Math.PI;
  let T = null;                       // three.js, picked up on first use

  // ===== 1. Small tools =====

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const mix = (a, b, k) => a + (b - a) * k;
  const smooth = x => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };

  // Repeatable random numbers, so a look is built the same way every time.
  function dice(seed) {
    let s = Math.floor(seed) % 2147483646 + 1;
    const next = () => { s = s * 16807 % 2147483647; return s / 2147483647; };
    return { next, span: (a, b) => a + next() * (b - a), sign: () => next() < .5 ? -1 : 1 };
  }

  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const hex = a => '#' + a.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
  const blend = (a, b, k) => { const q = rgb(b); return hex(rgb(a).map((v, i) => mix(v, q[i], k))); };
  const shade = (c, k) => blend(c, k > 0 ? '#ffffff' : '#000000', Math.abs(k));
  const rgba = (c, a) => 'rgba(' + rgb(c).join(',') + ',' + a + ')';
  const linear = c => rgb(c).map(v => Math.pow(v / 255, 2.2));     // vertex colours are not converted by three.js

  // A smooth line through a few points (any number of coordinates).
  function curve(points, steps) {
    const out = [], n = points.length, at = i => points[clamp(i, 0, n - 1)];
    for (let i = 0; i < n - 1; i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        out.push(b.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t
          + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)));
      }
    }
    out.push(at(n - 1).slice());
    return out;
  }
  // A value that runs through a start, a middle and an end.
  function along(v, t) {
    if (typeof v === 'number') return v;
    if (typeof v === 'function') return v(t);
    return t < .5 ? mix(v[0], v[1], smooth(t * 2)) : mix(v[1], v[2], smooth(t * 2 - 1));
  }

  // ===== 2. Blocks =====
  // A part is a closed shape. Every corner point knows which side it is on, so a picture can go on the front only.

  const FRONT = 0, RIGHT = 1, BACK = 2, LEFT = 3, TOP = 4, BOTTOM = 5;
  const SIDE_NAMES = ['front', 'right', 'back', 'left', 'top', 'bottom'];
  const CORNERS = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  const newPart = () => ({ pos: [], nor: [], ab: [], side: [], idx: [] });

  function addPoint(part, side, p, n, a, b) {
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    part.pos.push(p[0], p[1], p[2]);
    part.nor.push(n[0] / l, n[1] / l, n[2] / l);
    part.ab.push(a, b);
    part.side.push(side);
    return part.side.length - 1;
  }

  // One side of a rounded rectangle, left to right as seen from outside. half = steps in half a corner.
  function sideOutline(ring, side, half) {
    const hx = ring.w / 2, hz = ring.d / 2, r = half ? Math.min(ring.r, hx, hz) : 0, out = [];
    for (let c = 0; c < 2; c++) {
      const [sx, sz] = CORNERS[(side + c) % 4];
      for (let i = 0; i <= half; i++) {
        const a = side * PI / 2 + (half ? c - 1 + i / half : 0) * PI / 4;
        const nx = Math.sin(a), nz = Math.cos(a);
        out.push({ x: sx * (hx - r) + nx * r + (ring.x || 0), z: sz * (hz - r) + nz * r + (ring.z || 0), nx, nz,
          flat: half ? Math.cos((c - 1 + i / half) * PI / 2) : 1 });
      }
    }
    return out;
  }
  const alongSide = (side, x, z) => side === FRONT ? x : side === RIGHT ? -z : side === BACK ? -x : z;

  function addWall(part, rings, side, half, puff, span) {
    const [low, high] = span || [rings[0].y, rings[rings.length - 1].y], middle = (low + high) / 2, tall = Math.abs(high - middle) || 1;
    const right = [Math.cos(side * PI / 2), -Math.sin(side * PI / 2)];
    let before = 0, count = 0;
    rings.forEach((ring, j) => {
      const line = sideOutline(ring, side, half), first = part.side.length;
      const wide = (side % 2 ? ring.d : ring.w) / 2 || 1;
      for (const q of line) {
        const a = alongSide(side, q.x - (ring.x || 0), q.z - (ring.z || 0));
        const bend = puff * a / wide * ring.nr * q.flat;      // flat walls catch the light like a soft pillow
        addPoint(part, side, [q.x, ring.y, q.z],
          [q.nx * ring.nr + right[0] * bend, ring.ny + puff * (ring.y - middle) / tall * ring.nr, q.nz * ring.nr + right[1] * bend],
          alongSide(side, q.x, q.z), ring.y);
      }
      if (j) for (let i = 0; i < count - 1; i++) {
        const a = before + i, b = a + 1, d = first + i, c = d + 1;
        part.idx.push(a, b, c, a, c, d);
      }
      before = first; count = line.length;
    });
  }

  function addLid(part, ring, side, half) {
    const up = side === TOP ? 1 : -1;
    const centre = addPoint(part, side, [ring.x || 0, ring.y, ring.z || 0], [0, up, 0], ring.x || 0, -(ring.z || 0));
    const first = part.side.length;
    for (let s = 0; s < 4; s++) for (const q of sideOutline(ring, s, half)) addPoint(part, side, [q.x, ring.y, q.z], [0, up, 0], q.x, -q.z);
    const n = part.side.length - first;
    for (let i = 0; i < n; i++) {
      const p = first + i, q = first + (i + 1) % n;
      if (up > 0) part.idx.push(centre, p, q); else part.idx.push(centre, q, p);
    }
  }

  // A stack of rounded rectangles from bottom to top: { y, w, d, r, nr, ny, x, z }. nr and ny say how the wall slopes.
  function loft(rings, half, o = {}) {
    const part = newPart();
    for (let side = 0; side < 4; side++) if (!o.sides || o.sides.includes(side)) addWall(part, rings, side, half, o.puff || 0, o.span);
    if (o.lids !== false && o.bottom !== false) addLid(part, rings[0], BOTTOM, half);
    if (o.lids !== false && o.top !== false) addLid(part, rings[rings.length - 1], TOP, half);
    return part;
  }

  // r: upright edges, t: top edge, b: bottom edge. grow: width and depth at the top compared with the bottom.
  function blockRings(w, h, d, o) {
    const r = o.r == null ? .03 : o.r, t = o.t == null ? r : o.t, b = o.b == null ? r : o.b, n = o.n || 2, rings = [];
    const ring = (inset, y, nr, ny) => rings.push({ y, w: w - 2 * inset, d: d - 2 * inset, r: Math.max(r - inset, .002), nr, ny });
    if (b) for (let i = 0; i <= n; i++) {
      const a = i / n * PI / 2;
      ring(b * (1 - Math.sin(a)), -h / 2 + b * (1 - Math.cos(a)), Math.sin(a), -Math.cos(a));
    }
    else ring(0, -h / 2, 1, 0);
    for (const y of o.cuts || []) ring(0, y, 1, 0);
    if (t) for (let i = 0; i <= n; i++) {
      const a = i / n * PI / 2;
      ring(t * (1 - Math.cos(a)), h / 2 - t * (1 - Math.sin(a)), Math.cos(a), Math.sin(a));
    }
    else ring(0, h / 2, 1, 0);
    const [gx, gz] = o.grow || [1, 1], [lx, lz] = o.lean || [0, 0];
    for (const q of rings) { const k = q.y / h + .5; q.w *= mix(1, gx, k); q.d *= mix(1, gz, k); q.x = lx * k; q.z = lz * k; }
    return rings;
  }
  function block(w, h, d, o = {}) {
    return loft(blockRings(w, h, d, o), o.r === 0 ? 0 : o.half || 1, { puff: o.puff == null ? .16 : o.puff });
  }

  // A turned shape from a list of [half width, height], bottom to top. Repeat a point for a hard edge.
  // round 1 is a circle, less is a circle with four soft corners. deep: depth compared with width.
  function turned(profile, o = {}) {
    const same = (p, q) => p && q && p[0] === q[0] && p[1] === q[1], deep = o.deep || 1, soft = o.round == null ? 1 : o.round;
    const rings = profile.map((c, i) => {
      const p = profile[i - 1], q = profile[i + 1];
      const from = !p || same(p, c) ? c : p, to = !q || same(q, c) ? c : q;
      const dx = to[0] - from[0], dy = to[1] - from[1], l = Math.hypot(dx, dy) || 1;
      const w = Math.max(c[0], .0005) * 2;
      return { y: c[1], w, d: w * deep, r: w / 2 * Math.min(1, deep) * soft, nr: dy / l, ny: -dx / l };
    });
    return loft(rings, o.half || 3, { lids: o.lids });
  }

  // A strip that follows a curve: hair, straps, strings, scarf ends. look: where its flat side faces.
  function sweep(points, o = {}) {
    const part = newPart(), path = curve(points, o.steps || 4), n = path.length - 1, around = o.around || 6;
    const face = new T.Vector3(...(o.look || [0, 0, 1])), v = p => new T.Vector3(p[0], p[1], p[2]);
    let length = 0;
    path.forEach((p, i) => {
      const t = i / n, tan = v(path[Math.min(n, i + 1)]).sub(v(path[Math.max(0, i - 1)])).normalize();
      const s = new T.Vector3().crossVectors(tan, face).normalize(), m = new T.Vector3().crossVectors(s, tan);
      const w = along(o.w, t) / 2, h = along(o.t, t) / 2;
      if (i) length += v(p).distanceTo(v(path[i - 1]));
      for (let k = 0; k <= around; k++) {
        const a = k / around * 2 * PI, c = Math.cos(a), e = Math.sin(a);
        const c1 = o.boxy ? Math.sign(c) * Math.pow(Math.abs(c), .35) : c, e1 = o.boxy ? Math.sign(e) * Math.pow(Math.abs(e), .35) : e;
        const q = v(p).addScaledVector(s, c1 * w).addScaledVector(m, e1 * h),
          nn = s.clone().multiplyScalar(c / (w + .001)).addScaledVector(m, e / (h + .001)).normalize();
        addPoint(part, FRONT, [q.x, q.y, q.z], [nn.x, nn.y, nn.z], .5 - c1 * .5, 1 - t);
      }
    });
    const row = around + 1;
    for (let j = 0; j < n; j++) for (let k = 0; k < around; k++) {
      const a = j * row + k, b = a + 1, d = a + row, c = d + 1;
      part.idx.push(a, d, b, b, d, c);
    }
    for (const [j, turn] of [[0, 1], [n, -1]]) for (let k = 1; k < around - 1; k++) {
      const a = j * row;
      if (turn > 0) part.idx.push(a, a + k, a + k + 1); else part.idx.push(a, a + k + 1, a + k);
    }
    part.own = true;                  // its picture coordinates already run 0..1
    part.length = length;
    return part;
  }

  // A closed tube in the shape of a rounded rectangle, standing up and facing +z: goggles, glasses, buckles.
  function hoop(w, h, r, tube, o = {}) {
    const part = newPart(), line = [], across = o.across || 6;
    for (let s = 0; s < 4; s++) sideOutline({ w, d: h, r }, s, o.half || 2).forEach((q, i) => { if (i || !s) line.push(q); });
    line.pop();
    const n = line.length, row = across + 1;
    for (let j = 0; j <= n; j++) {
      const q = line[j % n];
      for (let k = 0; k <= across; k++) {
        const a = k / across * 2 * PI, c = Math.cos(a), e = Math.sin(a);
        const t = tube / 2, deep = (o.deep || tube) / 2;
        addPoint(part, FRONT, [q.x + q.nx * c * t, q.z + q.nz * c * t, e * deep], [q.nx * c, q.nz * c, e], q.x, q.z);
      }
    }
    for (let j = 0; j < n; j++) for (let k = 0; k < across; k++) {
      const a = j * row + k, b = a + 1, d = a + row, c = d + 1;
      part.idx.push(a, b, d, b, c, d);
    }
    return part;
  }

  function ball(r, o = {}) {
    const n = o.n || 4, profile = [];
    for (let i = 0; i <= n; i++) { const a = -PI / 2 + PI * i / n; profile.push([Math.cos(a) * r, Math.sin(a) * r * (o.tall || 1)]); }
    return turned(profile, { half: o.half || 1, lids: false });
  }

  // Move the points of a part and work the slopes out again. Points at the same place share one slope, so no seams show.
  function warp(part, move) {
    const P = part.pos, sums = new Map(), key = i => Math.round(P[i * 3] * 5e3) + ',' + Math.round(P[i * 3 + 1] * 5e3) + ','
      + Math.round(P[i * 3 + 2] * 5e3);
    const n = part.side.length, sharp = part.side;
    for (let i = 0; i < n; i++) {
      const q = move(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
      P[i * 3] = q[0];
      P[i * 3 + 1] = q[1];
      P[i * 3 + 2] = q[2];
    }
    const name = i => key(i) + (sharp[i] > 3 ? 'l' + sharp[i] : '');
    const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), at = (v, i) => v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    for (let i = 0; i < part.idx.length; i += 3) {
      const [x, y, z] = [part.idx[i], part.idx[i + 1], part.idx[i + 2]];
      at(a, x); at(b, y).sub(a); at(c, z).sub(a); b.cross(c);
      for (const k of [x, y, z]) { const id = name(k), s = sums.get(id) || sums.set(id, new T.Vector3()).get(id); s.add(b); }
    }
    for (let i = 0; i < n; i++) {
      const s = sums.get(name(i));
      if (s && s.lengthSq() > 1e-16) { a.copy(s).normalize(); part.nor[i * 3] = a.x; part.nor[i * 3 + 1] = a.y; part.nor[i * 3 + 2] = a.z; }
    }
    return part;
  }

  // ===== 3. The painted sheet =====
  // One 1024 square picture per person. Nine faces fill the top left, clothes and small stuffs go around them.
  // On this sheet, half see-through means "stays white under soot" (eyes and teeth), it is never seen as a hole.

  const SHEET = 1024, CELL = 256;
  const FACES = ['calm', 'smirk', 'focus', 'angry', 'scared', 'pain', 'shout', 'dead', 'blink'];
  const RECT = {
    chest: [768, 0, 256, 256], hatA: [768, 256, 256, 96], back: [768, 352, 160, 160], side: [928, 352, 96, 160],
    hair: [768, 512, 128, 160], hatB: [896, 512, 128, 128],
    metal: [896, 640, 32, 32], shiny: [928, 640, 32, 32], plain: [960, 640, 32, 32], glass: [992, 640, 32, 32],
    clothA: [768, 672, 128, 128], clothB: [896, 672, 128, 128], skull: [768, 800, 128, 128], skin: [896, 800, 128, 128],
    hand: [768, 928, 96, 96], spare: [864, 928, 160, 96],
    armF: [0, 768, 112, 256], armS: [112, 768, 112, 256], armB: [224, 768, 112, 256],
    legF: [336, 768, 112, 208], legS: [448, 768, 112, 208], deco: [560, 768, 208, 256]
  };
  FACES.forEach((name, i) => { RECT['face-' + name] = [i % 3 * CELL, Math.floor(i / 3) * CELL, CELL, CELL]; });

  // Small stuffs are not stretched over a block: they keep this size in metres.
  const TILE_SIZE = { skin: .5, clothA: .42, clothB: .42, metal: .5, shiny: .5, plain: .5, glass: .5, hatB: .5, hand: .3, hair: .4,
    spare: .5 };

  // Turns 0..1 inside a named rectangle into picture coordinates, staying clear of the neighbours.
  function sheetUV(name, u, v) {
    const [x, y, w, h] = RECT[name], m = Math.min(3, w * .1);
    return [(x + m + clamp(u, 0, 1) * (w - 2 * m)) / SHEET, 1 - (y + m + (1 - clamp(v, 0, 1)) * (h - 2 * m)) / SHEET];
  }

  // Collects the blocks that move together, then makes one mesh of them.
  class Sculpt {
    constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.gloss = []; this.idx = []; this.dim = null; }

    // o: at, turn, size, on (rectangle name, or one per side), tint, gloss 0..1, window [u0, u1, v0, v1], reach {a, b}
    add(part, o = {}) {
      const m = new T.Matrix4().compose(new T.Vector3(...(o.at || [0, 0, 0])),
        new T.Quaternion().setFromEuler(new T.Euler(...(o.turn || [0, 0, 0]), 'YXZ')),
        new T.Vector3(...(o.size || [1, 1, 1])));
      const nm = new T.Matrix3().getNormalMatrix(m), first = this.pos.length / 3, tint = linear(o.tint || '#ffffff');
      const uv = this.pictures(part, o), p = new T.Vector3(), n = new T.Vector3();
      for (let i = 0; i < part.side.length; i++) {
        p.fromArray(part.pos, i * 3).applyMatrix4(m);
        n.fromArray(part.nor, i * 3).applyMatrix3(nm).normalize();
        const dim = this.dim ? this.dim(p, n) : 1;
        this.pos.push(p.x, p.y, p.z);
        this.nor.push(n.x, n.y, n.z);
        this.uv.push(uv[i * 2], uv[i * 2 + 1]);
        this.col.push(tint[0] * dim, tint[1] * dim, tint[2] * dim);
        this.gloss.push(o.gloss || 0);
      }
      for (const i of part.idx) this.idx.push(first + i);
      return first;
    }

    pictures(part, o) {
      const on = o.on || 'plain', out = [], range = {}, win = o.window || [0, 1, 0, 1], lid = o.lid || [.9, 1];
      const nameOf = side => typeof on === 'string' ? on : on[SIDE_NAMES[side]] || on.rest || 'plain';
      part.side.forEach((side, i) => {
        const r = range[side] = range[side] || [1e9, -1e9, 1e9, -1e9], a = part.ab[i * 2], b = part.ab[i * 2 + 1];
        r[0] = Math.min(r[0], a); r[1] = Math.max(r[1], a); r[2] = Math.min(r[2], b); r[3] = Math.max(r[3], b);
      });
      part.side.forEach((side, i) => {
        const name = nameOf(side), tile = TILE_SIZE[name], a = part.ab[i * 2], b = part.ab[i * 2 + 1];
        let u, v;
        if (part.own) { u = a; v = b; }
        else if (tile && !o.reach) { u = .5 + a / tile; v = .5 + b / tile; }
        else {
          const r = range[side], fit = o.reach && side < 4
            ? [o.reach.a ? -o.reach.a : r[0], o.reach.a || r[1], ...(o.reach.b || [r[2], r[3]])] : r;
          u = (a - fit[0]) / (fit[1] - fit[0] || 1); v = (b - fit[2]) / (fit[3] - fit[2] || 1);
          if (side >= TOP) v = lid[0] + v * (lid[1] - lid[0]);          // lids borrow the top rows, so the colours meet
        }
        if (o.mirror) u = 1 - u;
        out.push(...sheetUV(name, mix(win[0], win[1], u), mix(win[2], win[3], v)));
      });
      return out;
    }

    get empty() { return !this.idx.length; }

    mesh(material) {
      const g = new T.BufferGeometry(), set = (name, list, size) => g.setAttribute(name, new T.Float32BufferAttribute(list, size));
      set('position', this.pos, 3);
      set('normal', this.nor, 3);
      set('uv', this.uv, 2);
      set('color', this.col, 3);
      set('gloss', this.gloss, 1);
      g.setIndex(this.idx);
      const mesh = new T.Mesh(g, material);
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    }
  }

  // --- grey pictures laid over flat colours: weave, knit, strands, stains. Painted once, shared by everyone. ---

  function canvas(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    if (draw) draw(c.getContext('2d'), w, h);
    return c;
  }
  function dots(size, value) {          // value(x, y, random) gives a grey 0..255
    return canvas(size, size, g => {
      const d = g.createImageData(size, size), r = dice(size * 7 + 3);
      for (let i = 0; i < size * size; i++) {
        d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = value(i % size, Math.floor(i / size), r);
        d.data[i * 4 + 3] = 255;
      }
      g.putImageData(d, 0, 0);
    });
  }
  const GREYS = {
    stain() {
      return canvas(256, 256, (g, w) => {
        g.fillStyle = '#808080'; g.fillRect(0, 0, w, w);
        g.imageSmoothingQuality = 'high';
        [[5, .55], [11, .4], [23, .28], [52, .2]].forEach(([n, a], i) => {
          const s = dots(n, (x, y, r) => r.span(20 + i, 235));
          g.globalAlpha = a; g.drawImage(s, .5, .5, n - 1, n - 1, 0, 0, w, w);
        });
      });
    },
    weave: () => dots(64, (x, y, r) => 128 + ((x >> 1) + (y >> 1) & 1 ? 16 : -16) + r.span(-26, 26)),
    twill: () => dots(64, (x, y, r) => 128 + ((x + y) % 4 < 2 ? 20 : -20) + r.span(-20, 20)),
    knit: () => dots(64, (x, y, r) => {
      const c = x % 8, v = (y + Math.abs(c - 3.5) * 1.3) % 6;
      return 128 + (v < 1.6 ? -52 : v < 4 ? 26 : 0) + (c === 7 || c === 0 ? -34 : 0) + r.span(-12, 12);
    }),
    cord: () => dots(64, (x, y, r) => 128 + Math.sin(x / 8 * 2 * PI) * 34 + r.span(-16, 16)),
    leather: () => dots(128, (x, y, r) => 128 + r.span(-22, 22) + (r.next() < .04 ? -46 : 0))
  };
  const greys = {};
  const grey = name => greys[name] || (greys[name] = GREYS[name]());

  function lay(g, w, h, name, a, how, scale) {
    g.save();
    g.globalAlpha = a; g.globalCompositeOperation = how || 'overlay';
    const s = scale || 1;
    g.scale(s, s); g.fillStyle = g.createPattern(grey(name), 'repeat'); g.fillRect(0, 0, w / s, h / s);
    g.restore();
  }

  // --- strokes ---

  function trace(g, points) { points.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); }

  // A brush stroke: thick or thin along the way, a little uneven at the edges when rough is set.
  function brush(g, points, width, colour, rough) {
    const line = curve(points, 5), n = line.length - 1, left = [], right = [];
    line.forEach((p, i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(n, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const wobble = rough ? 1 + Math.sin(i * 12.9 + p[0]) * rough : 1, half = along(width, i / n) / 2 * wobble;
      const nx = -(b[1] - a[1]) / l * half, ny = (b[0] - a[0]) / l * half;
      left.push([p[0] + nx, p[1] + ny]); right.unshift([p[0] - nx, p[1] - ny]);
    });
    g.fillStyle = colour; g.beginPath(); trace(g, left.concat(right)); g.closePath(); g.fill();
  }
  // A stroke with soft edges: a few strokes on top of each other, because Safari has no blur filter.
  function soft(g, points, size, colour, a) {
    const line = curve(points, 6);
    g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = rgba(colour, a / 3);
    for (let i = 4; i > 0; i--) { g.lineWidth = size * i / 4; g.beginPath(); trace(g, line); g.stroke(); }
  }
  function fold(g, points, size, k) {                  // a crease in cloth: dark, with light on its upper lip
    soft(g, points, size, '#0c0a10', .5 * k);
    soft(g, points.map(p => [p[0] - size * .3, p[1] - size * .55]), size * .6, '#fff2e0', .22 * k);
  }
  function blob(g, x, y, rx, ry, colour, a, turn) {    // a soft round patch
    const q = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    q.addColorStop(0, rgba(colour, a)); q.addColorStop(.5, rgba(colour, a * .62)); q.addColorStop(1, rgba(colour, 0));
    g.save(); g.translate(x, y); g.rotate(turn || 0); g.scale(rx, ry); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore();
  }
  function ramp(g, x0, y0, x1, y1, w, h, stops) {      // a straight wash of colour: [[0..1, colour, alpha], ...]
    const q = g.createLinearGradient(x0, y0, x1, y1);
    for (const [k, c, a] of stops) q.addColorStop(k, rgba(c, a));
    g.fillStyle = q; g.fillRect(0, 0, w, h);
  }
  function stitch(g, points, colour, a) {
    g.save(); g.setLineDash([4, 3]); g.lineWidth = 1.4; g.strokeStyle = rgba(colour, a || .5);
    g.beginPath(); trace(g, curve(points, 5)); g.stroke(); g.restore();
  }

  // Plain cloth with light from above painted in.
  function cloth(g, w, h, colour, weave, dirt) {
    g.fillStyle = colour; g.fillRect(0, 0, w, h);
    if (weave) lay(g, w, h, weave, weave === 'knit' ? .8 : .5, 'overlay', weave === 'cord' ? 1.2 : 1);
    lay(g, w, h, 'stain', dirt == null ? .4 : dirt);
    ramp(g, 0, 0, 0, h, w, h, [[0, '#fff0dc', .13], [.35, '#fff0dc', 0], [.6, '#08060c', 0], [1, '#08060c', .34]]);
  }
  function edges(g, w, h, a) {                         // dark towards the sides, so a block looks full
    ramp(g, 0, 0, w, 0, w, h, [[0, '#08060c', a], [.2, '#08060c', 0], [.8, '#08060c', 0], [1, '#08060c', a]]);
  }
  function button(g, x, y, r, colour) {
    g.fillStyle = 'rgba(5,4,8,.55)'; g.beginPath(); g.arc(x + 1, y + 2, r + 1, 0, 7); g.fill();
    g.fillStyle = colour; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,248,230,.45)'; g.beginPath(); g.arc(x - r * .3, y - r * .35, r * .4, 0, 7); g.fill();
  }

  // ===== 4. Faces =====
  // A face picture covers the flat front of the head. The eyes sit above CUT and the mouth below it,
  // so a blink or another mouth can be shown without the other half changing.

  const CUT = 164;

  const FACE = {
    line: '#1a1211',
    eye: { x: 50, y: 122, w: 58, h: 38, square: 2.6, cant: 1.5, white: '#ddd6c8', iris: '#4c4a39', size: 13.5, lash: 7, under: 2.4 },
    socket: .34, bag: .3, blush: .16, hollow: 0, stubble: 0, crease: .5,
    brow: { y: 83, w: 64, t: 12, arch: 4, drop: 2, colour: '#241a18', bush: 0 },
    mouth: { y: 201, w: 42, t: 7.5, lip: null, lipT: 5, teeth: '#d9d0bd', gap: 11 },
    nose: 'soft'
  };

  // What each mood does to the parts. A pair means [left on the picture, right on the picture].
  // up: how far the upper lid is open, low: how far the lower lid is raised, slant: inner end of the lid down (cross) or up (worried).
  const MOODS = {
    calm: { up: .74, low: .05, slant: 1, browIn: 0, browOut: 0, lift: 0, mouth: { w: .9, curve: -3 } },
    smirk: { up: [.52, .7], low: [.18, .1], slant: [4, 0], browIn: [7, -3], browOut: [-1, -4], lift: [1, -9],
    mouth: { w: .95, curve: 4, skew: 9, x: 5 } },
    focus: { up: .54, low: .25, slant: 6, browIn: 9, browOut: -2, lift: 4, mouth: { w: .68, curve: -2, press: 1 } },
    angry: { up: .68, low: .16, slant: 13, browIn: 15, browOut: -10, lift: 4, iris: .88, frown: 1,
    mouth: { w: 1.05, curve: -9, open: 16, teeth: 'grit', square: 3 } },
    scared: { up: 1.2, low: 0, slant: -5, tall: 1.2, iris: .56, browIn: -14, browOut: 6, lift: -9, sweat: 1,
    mouth: { w: .82, curve: -6, open: 11, wave: 2.6, teeth: 'grit', square: 3 } },
    pain: { shut: 'tight', browIn: 14, browOut: -4, lift: 6, frown: 1, sweat: 1,
    mouth: { w: 1.08, curve: -7, open: 21, teeth: 'grit', square: 4 } },
    shout: { up: 1.15, low: 0, slant: 5, tall: 1.12, iris: .7, browIn: 5, browOut: -12, lift: -8, frown: 1,
    mouth: { w: .98, y: 3, open: 52, teeth: 'top', tongue: 1, square: 2.6 } },
    dead: { up: .58, low: .08, slant: -3, iris: 1.05, dull: 1, cross: 1, browIn: -5, browOut: 4, lift: -1,
    mouth: { w: .82, curve: -5, skew: -6, open: 10, square: 2 } },
    blink: { shut: 'calm', browIn: 1, browOut: 0, lift: 3, mouth: { w: .9, curve: -3 } }
  };
  const pick = (v, i) => Array.isArray(v) ? v[i] : v || 0;

  // The mood of one look: the common one with this person's own changes on top.
  function moodOf(F, name) {
    const own = F.moods && F.moods[name] || {}, base = MOODS[name];
    return Object.assign({}, base, own, { mouth: Object.assign({}, base.mouth, F.moods && F.moods.all && F.moods.all.mouth, own.mouth) });
  }

  // --- eyes. Drawn with +x always pointing away from the nose, so both eyes share the code. ---

  function eyeLines(E, X) {
    const top = [], bottom = [], roof = [], h = E.h * (X.tall || 1), n = 18;
    for (let i = 0; i <= n; i++) {
      const p = i / n * 2 - 1, x = p * E.w / 2, bow = Math.max(0, 1 - Math.pow(Math.abs(p), E.square));
      const high = -h * .56 * Math.pow(bow, .6) - p * E.cant, deep = h * .44 * Math.pow(bow, .7) - p * E.cant;
      const lid = -h * .56 + h * (1 - X.up) - p * X.slant - (1 - p * p) * h * .07;
      const rise = h * .44 - h * X.low - p * E.cant + p * p * 2;
      const a = Math.max(high, lid), b = Math.min(deep, rise), middle = (a + b) / 2;
      roof.push([x, high]); top.push([x, a < b ? a : middle]); bottom.push([x, a < b ? b : middle]);
    }
    return { top, bottom, roof };
  }
  const area = (g, a, b) => { g.beginPath(); trace(g, a.concat(b.slice().reverse())); g.closePath(); };

  function openEye(g, F, X, side, skin) {
    const E = F.eye, L = eyeLines(E, X), r = E.size * (X.iris || 1), h = E.h * (X.tall || 1);
    g.fillStyle = F.lid || rgba(blend(skin, '#2a0f10', .42), .9); area(g, L.roof, L.top); g.fill();           // the lid itself
    g.save();
    area(g, L.top, L.bottom); g.fillStyle = E.white; g.fill(); g.clip();
    const cx = (X.gx || 0) * side, cy = (X.gy || 0) - h * .05;
    g.fillStyle = X.dull ? blend(E.iris, '#a8a294', .55) : E.iris; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
    g.lineWidth = 2.4; g.strokeStyle = 'rgba(12,8,8,.85)'; g.stroke();
    g.fillStyle = X.dull ? '#4a4640' : '#0b0808'; g.beginPath(); g.arc(cx, cy, r * (X.dull ? .5 : .52), 0, 7); g.fill();
    if (!X.dull) { g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(cx + r * .38 * side, cy - r * .42, r * .27, 0, 7); g.fill(); }
    // shadow of the lid on the eye
    brush(g, L.top.map(p => [p[0], p[1] + 3]), h * .26, 'rgba(20,8,10,.42)');
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.5)'; area(g, L.top, L.bottom); g.fill();
    g.restore();
    const inner = L.top[0], outer = L.top[L.top.length - 1];
    brush(g, L.bottom, [E.under * .6, E.under, E.under], rgba(F.line, .75));
    brush(g, [[inner[0] - 1, inner[1] + 1]].concat(L.top.slice(2, -1), [[outer[0] + 5, outer[1] - 1 + (E.flick || 0)]]),
      [E.lash * .5, E.lash, E.lash * .55], F.line);
    if (F.crease) brush(g, L.roof.slice(2, -2).map(p => [p[0] * 1.04, p[1] - 5 + X.lift * .3]), [.8, 2, .8],
      rgba(blend(skin, '#1a0808', .75), F.crease));
    for (let i = 0; i < (E.lashes || 0); i++) {
      const p = L.top[L.top.length - 2 - i * 3];
      brush(g, [[p[0], p[1]], [p[0] + 6, p[1] - 6 + i]], [3, 2, .6], F.line);
    }
  }

  function shutEye(g, F, X, skin) {
    const E = F.eye, ink = F.shutInk || F.line, w = E.w / 2, lid = F.lid || rgba(blend(skin, '#2a0f10', .34), .75);
    if (X.shut === 'tight') {                         // squeezed: an arrow that points at the nose
      brush(g, [[w * .92, -E.h * .42], [w * .1, -E.h * .12], [-w * .82, 3]], [E.lash * .8, E.lash * 1.15, E.lash * .9], ink);
      brush(g, [[w * .92, E.h * .44], [w * .1, E.h * .22], [-w * .82, 3]], [E.lash * .5, E.lash * .9, E.lash * .9], ink);
      if (!F.shutInk) for (const [a, b] of [[-9, -13], [2, 3], [12, 18]])
        brush(g, [[w + 2, a], [w + 13, b]], [2.6, 2, .8], rgba(blend(skin, '#1a0808', .75), .6));
      return;
    }
    const L = eyeLines(E, { up: .3, low: .1, slant: 0, tall: 1 });
    g.fillStyle = lid; area(g, L.roof, L.bottom); g.fill();
    const line = [[-w, 1], [-w * .5, E.h * .2], [0, E.h * .28], [w * .55, E.h * .2], [w + 4, -1]];
    brush(g, line, [E.lash * .6, E.lash * 1.05, E.lash * .6], ink);
    for (let i = 0; i < (E.lashes || 0); i++)
      brush(g, [[w * (.9 - i * .3), E.h * .1 + i * 2], [w * (1.1 - i * .3), E.h * .1 + 8 + i * 2]], [3, 2, .6], F.line);
    if (F.crease) brush(g, L.roof.slice(2, -2).map(p => [p[0], p[1] - 1]), [.8, 2, .8], rgba(blend(skin, '#1a0808', .75), F.crease));
  }

  function browLine(g, F, X) {
    const B = F.brow, w = B.w / 2, y = B.y - F.eye.y + X.lift;
    if (!B.t) return;
    const line = [[-w, y + B.slope * -1 + X.browIn], [-w * .1, y - B.arch + (X.browIn + X.browOut) * .3], [w, y + B.drop + X.browOut]];
    brush(g, line, B.taper || [B.t * .85, B.t, B.t * .4], B.colour, .07);
    const r = dice(B.w * 31 + 7);
    const path = curve(line, 8);
    for (let i = 0; i < B.bush; i++) {                // loose hairs along a bushy brow, most of them near the nose
      const k = Math.floor(Math.pow(r.next(), 1.5) * 13), p = path[k], up = r.sign() * B.t * r.span(.3, .5), l = r.span(6, 11);
      brush(g, [[p[0] - 1, p[1] + up * .7], [p[0] + l * .5, p[1] + up * 1.05 - 1], [p[0] + l, p[1] + up * 1.1 - (up < 0 ? 2.5 : -.5)]],
        [3, 2.4, .7], B.colour);
    }
  }

  // Two scratches over a dead eye, as if somebody went over the photograph with a nail.
  function crossOut(g, F, seed) {
    const r = dice(seed), w = F.eye.w * .52, h = F.eye.w * .46, ink = F.shutInk || '#0d0909';
    for (const s of [1, -1]) {
      const a = [-w * s, -h], b = [w * s, h];
      brush(g, [a, [r.span(-3, 3), r.span(-3, 3)], b], [3, 8.5, 2.5], ink, .16);
      for (let i = 0; i < 2; i++) {
        const o = r.span(-6, 6);
        brush(g, [[a[0] + o, a[1] + r.span(-2, 5)], [o, r.span(-2, 2)], [b[0] + o * .4, b[1] - r.span(0, 6)]], [.6, 1.8, .5],
          rgba(ink, .8));
      }
    }
  }

  function paintEyes(g, F, mood, skin) {
    for (const i of [0, 1]) {
      const side = i ? 1 : -1, X = {};
      for (const k of Object.keys(mood)) if (k !== 'mouth') X[k] = typeof mood[k] === 'string' ? mood[k] : pick(mood[k], i);
      const own = F.each ? F.each[i] : null,
        look = own ? Object.assign({}, F, { eye: Object.assign({}, F.eye, own.eye), brow: Object.assign({}, F.brow, own.brow) }) : F;
      if (own && own.up) X.up = Math.min(X.up, own.up);
      g.save();
      g.translate(128 + side * F.eye.x, F.eye.y); g.scale(side, 1);
      if (X.shut || own && own.shut) shutEye(g, look, X.shut ? X : { shut: 'calm' }, skin); else openEye(g, look, X, side, skin);
      if (X.cross) crossOut(g, look, 40 + i * 9);
      browLine(g, look, X);
      g.restore();
    }
    const dark = rgba(blend(skin, '#1a0808', .75), .55), y = F.brow.y;
    if (mood.frown && F.frown !== 0) for (const s of [-1, 1])
      brush(g, [[128 + s * 6, y - 8], [128 + s * 8, y + 4], [128 + s * 5, y + 18]], [1, 3.4, 1], dark);
    if (mood.sweat) for (const [x, y2, r] of [[222, 74, 6], [28, 104, 4.6]]) drop(g, x, y2, r);
  }
  function drop(g, x, y, r) {
    g.beginPath(); g.moveTo(x, y - r * 2.2); g.quadraticCurveTo(x + r * 1.3, y, x + r * .8, y + r * .6);
    g.arc(x, y + r * .4, r * .9, .2, PI - .2); g.quadraticCurveTo(x - r * 1.3, y, x, y - r * 2.2);
    g.fillStyle = 'rgba(190,214,222,.8)'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = 'rgba(30,40,46,.55)'; g.stroke();
    g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(x - r * .3, y + r * .2, r * .25, 0, 7); g.fill();
  }

  // --- mouth ---

  function mouthLines(M, X) {
    const half = M.w * (X.w || 1), y0 = M.y + (X.y || 0), open = X.open || 0, top = [], bottom = [], n = 20;
    for (let i = 0; i <= n; i++) {
      const p = i / n * 2 - 1, x = 128 + (X.x || 0) + p * half, bow = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(p), X.square || 2)), .6);
      const y = y0 + (X.curve || 0) * (.35 - p * p) - (X.skew || 0) * p + (X.wave || 0) * Math.sin(p * 8);
      top.push([x, y - open * .42 * bow]); bottom.push([x, y + open * .58 * bow]);
    }
    return { top, bottom, half, open };
  }

  function teethRow(g, line, tall, colour, gap, phase) {
    const a = line[0][0], b = line[line.length - 1][0], end = line.map(p => [p[0], p[1] + tall]);
    g.fillStyle = colour; area(g, line, end); g.fill();
    g.fillStyle = 'rgba(40,18,14,.55)';
    for (let x = a + (phase || 0); x < b; x += gap) {
      const y = line[clamp(Math.round((x - a) / (b - a) * (line.length - 1)), 0, line.length - 1)][1];
      g.fillRect(x - .7, Math.min(y, y + tall), 1.4, Math.abs(tall));
    }
  }

  function paintMouth(g, F, mood, skin) {
    const M = F.mouth, X = mood.mouth, L = mouthLines(M, X), dark = blend(skin, '#1a0808', .72), n = L.top.length - 1;
    if (M.marker) return markerMouth(g, F, L, X);
    if (M.lip) paintLips(g, M, L);
    if (!L.open) {
      brush(g, L.top, [M.t * .5, M.t, M.t * .5], F.line);
      for (const i of [0, n]) {
        const p = L.top[i], s = i ? 1 : -1;
        brush(g, [[p[0] - s, p[1] - 3], [p[0] + s * 2.5, p[1] + 4]], [1.4, 3.4, 1], rgba(F.line, .85));
      }
      if (X.press) for (const s of [-1, 1])
        brush(g, [[128 + s * (L.half + 9), M.y - 7], [128 + s * (L.half + 12), M.y + 8]], [1, 3, 1], rgba(dark, .55));
    } else {
      g.save();
      area(g, L.top, L.bottom); g.fillStyle = '#1c0a0b'; g.fill(); g.clip();
      if (X.tongue) {
        g.fillStyle = '#8c3f3c';
        g.beginPath();
        g.ellipse(128 + (X.x || 0), L.bottom[n / 2][1] - 1, L.half * .6, L.open * .27, 0, 0, 7);
        g.fill();
      }
      const tall = X.teeth === 'grit' ? L.open : L.open * .26;
      if (X.teeth) {
        teethRow(g, L.top, X.teeth === 'grit' ? tall * .5 : tall, M.guard || M.teeth, M.guard ? 99 : M.gap, M.gap * .5);
        teethRow(g, L.bottom, X.teeth === 'grit' ? -tall * .5 : -tall * .55, shade(M.teeth, -.12), M.gap, M.gap * .85);
        if (M.missing) { g.fillStyle = '#1c0a0b'; g.fillRect(128 + M.missing, L.top[n / 2][1] - 4, M.gap, tall * .5 + 5); }
        g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, CUT, 256, 92);
        g.globalCompositeOperation = 'source-over';
      }
      if (X.teeth === 'grit') brush(g, L.top.map((p, i) => [p[0], (p[1] + L.bottom[i][1]) / 2]), [1, 2.6, 1], '#1c0a0b');
      g.restore();
      brush(g, L.top, [M.t * .5, M.t * .8, M.t * .5], F.line); brush(g, L.bottom, [M.t * .5, M.t * .6, M.t * .5], F.line);
    }
    const low = L.bottom[n / 2];
    soft(g, [[low[0] - L.half * .4, low[1] + 11], [low[0], low[1] + 13], [low[0] + L.half * .4, low[1] + 11]], 5, dark, .3);
    if (X.skew > 4) brush(g, [[128 + L.half + 8, M.y - 26], [128 + L.half + 19, M.y - 14], [128 + L.half + 18, M.y - 1]], [1, 3.4, 1],
      rgba(dark, .6));
    if (X.square > 2.5) for (const s of [-1, 1])
      brush(g, [[128 + s * (L.half + 3), M.y - 26], [128 + s * (L.half + 13), M.y - 8], [128 + s * (L.half + 10), M.y + 12]], [1, 3.6, 1],
        rgba(dark, .6));
  }
  // A mouth drawn on cardboard: outlines and zigzag teeth, no flesh.
  function markerMouth(g, F, L, X) {
    const ink = F.line, t = F.mouth.t;
    if (!L.open) return brush(g, L.top, [t * .7, t, t * .5], ink, .1);
    brush(g, L.top, [t * .7, t, t * .6], ink, .1);
    brush(g, L.bottom, [t * .6, t * .9, t * .7], ink, .1);
    const zig = [];
    for (let i = 1; i < 20; i++) zig.push([L.top[i][0], i % 2 ? L.top[i][1] + 3 : L.bottom[i][1] - (X.teeth === 'top' ? L.open * .55 : 3)]);
    g.strokeStyle = ink; g.lineWidth = t * .5; g.lineJoin = 'round'; g.beginPath(); trace(g, zig); g.stroke();
  }
  function paintLips(g, M, L) {
    const n = L.top.length - 1, k = i => Math.sin(i / n * PI);
    const over = L.top.map((p, i) => [p[0], p[1] - M.lipT * k(i) * (1 - .35 * Math.exp(-Math.pow((i / n - .5) * 9, 2)))]);
    const under = L.bottom.map((p, i) => [p[0], p[1] + M.lipT * 1.25 * Math.pow(k(i), .8)]);
    g.fillStyle = M.lip; area(g, over, under); g.fill();
    brush(g, under.slice(6, -6).map(p => [p[0], p[1] - 2.6]), [.5, 2, .5], 'rgba(255,240,235,.28)');
  }

  // --- skin under it all ---

  function paintNose(g, F, skin) {
    const dark = blend(skin, '#2a0c0a', .62), y = 154;
    if (F.nose === 'none') return;
    if (F.nose === 'soft') brush(g, [[116, y - 2], [128, y + 3], [140, y - 3]], [1, 4.6, 1], rgba(dark, .62));
    if (F.nose === 'long') {
      soft(g, [[120, 104], [113, 138], [110, 152]], 8, dark, .42);
      brush(g, [[108, y - 1], [118, y + 7], [130, y + 5], [143, y - 2]], [1.5, 5, 1.5], rgba(dark, .85));
      blob(g, 128, 146, 13, 10, '#ffffff', .16);
    }
    if (F.nose === 'wide') {
      blob(g, 128, 146, 24, 16, blend(skin, '#b0463a', .5), .55);
      blob(g, 124, 140, 11, 8, '#ffffff', .2);
      brush(g, [[101, y - 6], [106, y + 6], [128, y + 5], [150, y + 6], [155, y - 6]], [2, 4.5, 2], rgba(dark, .85));
    }
    if (F.nose === 'broken') {
      soft(g, [[122, 104], [113, 122], [124, 136], [115, 152]], 8, dark, .45);
      brush(g, [[107, y - 2], [116, y + 6], [130, y + 4], [144, y - 1]], [1.5, 5, 1.5], rgba(dark, .85));
    }
  }

  function paintStubble(g, k, colour) {
    const r = dice(77);
    blob(g, 128, 226, 122, 54, colour, .42 * k); blob(g, 128, 180, 56, 13, colour, .26 * k);
    g.fillStyle = rgba(colour, .55 * k);
    for (let i = 0; i < 620 * k; i++) {
      const x = r.span(8, 248), y = r.span(172, 254), jaw = 176 + 26 * (1 - Math.pow(Math.abs(x - 128) / 120, 2));
      const lip = Math.abs(x - 128) < 46 && y < 190, chin = y > jaw + r.span(-6, 6);
      if (lip || chin) g.fillRect(x, y, 1.5, 2.6);
    }
  }

  // Fade to the plain colour at the sides and the top, where the picture meets the rest of the head.
  function calmEdges(g, w, h, colour, m) {
    for (const [x0, y0, x1, y1] of [[0, 0, w * m, 0], [w, 0, w - w * m, 0], [0, 0, 0, h * m]])
      ramp(g, x0, y0, x1, y1, w, h, [[0, colour, 1], [.25, colour, .85], [1, colour, 0]]);
  }

  function faceBase(F, skin) {
    return canvas(CELL, CELL, (g, w, h) => {
      const deep = blend(skin, '#3a1412', .6), E = F.eye;
      g.fillStyle = skin; g.fillRect(0, 0, w, h);
      lay(g, w, h, 'stain', .26);
      calmEdges(g, w, h, skin, .16);
      blob(g, 128, 74, 104, 62, '#fff4e2', .16);
      ramp(g, 0, 150, 0, 256, w, h, [[0, deep, 0], [1, deep, .34]]);
      for (const s of [-1, 1]) {
        const x = 128 + s * E.x;
        blob(g, x, E.y - 4, E.w * .78, E.h * 1.05, deep, F.socket * 1.6);
        if (F.blush) blob(g, x + s * 8, 170, 34, 22, '#c0483c', F.blush * 1.4);
        if (F.hollow) {
          blob(g, x + s * 26, 196, 26, 40, deep, F.hollow);
          brush(g, [[x + s * 32, 160], [x + s * 14, 178], [x + s * 6, 206]], [1, 5, 1], rgba(deep, F.hollow * .7));
        }
        if (F.bag) paintBag(g, x, E.y + E.h * .5, E.w, s, F.bag, deep);
      }
      paintNose(g, F, skin);
      if (F.stubble) paintStubble(g, F.stubble, F.beard || F.brow.colour);
      if (F.under) F.under(g, skin);
    });
  }
  function paintBag(g, x, y, w, s, k, deep) {
    blob(g, x, y + 7, w * .56, 13, blend(deep, '#4a3048', .5), k * .95);
    brush(g, [[x - s * w * .42, y + 5], [x - s * 2, y + 14], [x + s * w * .4, y + 8]], [.8, 3.2, .8], rgba(deep, clamp(k * 1.2, 0, .9)));
  }

  // All nine faces, next to each other on the sheet.
  function paintFaces(g, F, skin, only) {
    const base = F.base ? F.base(skin) : faceBase(F, skin);
    for (const name of only || FACES) {
      const [x, y] = RECT['face-' + name], mood = moodOf(F, name);
      g.save();
      g.beginPath(); g.rect(x, y, CELL, CELL); g.clip(); g.translate(x, y);
      g.drawImage(base, 0, 0);
      if (F.before) F.before(g, name, mood);
      paintMouth(g, F, mood, skin);
      paintEyes(g, F, mood, skin);
      if (F.over) F.over(g, name, mood);
      g.restore();
    }
  }
  // The numbers in the looks were chosen for a close look. From across a table everything has to be heavier.
  const BOLD = { eye: { w: 1.13, h: 1.13, size: 1.12, x: 1.05, lash: 1.25, under: 1.2 }, brow: { w: 1.1, t: 1.3 },
    mouth: { w: 1.14, t: 1.25, lipT: 1.15 } };
  function bolder(part, o) {
    const out = Object.assign({}, o);
    for (const k of Object.keys(BOLD[part])) if (out[k]) out[k] *= BOLD[part][k];
    if (out.taper) out.taper = out.taper.map(v => v * BOLD.brow.t);
    return out;
  }
  // Fill in what a look leaves out.
  function wholeFace(own) {
    const F = Object.assign({}, FACE, own);
    for (const k of ['eye', 'brow', 'mouth']) F[k] = bolder(k, Object.assign({ slope: 0 }, FACE[k], own[k]));
    if (own.each) F.each = own.each.map(e => Object.assign({}, e, { eye: bolder('eye', e.eye || {}), brow: bolder('brow', e.brow || {}) }));
    return F;
  }

  // --- things on a face ---

  function plaster(g, x, y, w, h, turn, colour) {
    g.save(); g.translate(x, y); g.rotate(turn);
    const strip = (o, c) => {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(-w / 2 + h * .4, -h / 2 + o);
      g.arcTo(w / 2, -h / 2 + o, w / 2, h / 2 + o, h * .42);
      g.arcTo(w / 2, h / 2 + o, -w / 2, h / 2 + o, h * .42);
      g.arcTo(-w / 2, h / 2 + o, -w / 2, -h / 2 + o, h * .42);
      g.arcTo(-w / 2, -h / 2 + o, w / 2, -h / 2 + o, h * .42);
      g.closePath();
      g.fill();
    };
    strip(2.5, 'rgba(40,14,10,.45)'); strip(0, colour);
    g.fillStyle = 'rgba(255,246,228,.35)'; g.fillRect(-w / 2 + h * .4, -h / 2 + 1.5, w - h * .8, 1.6);
    g.fillStyle = shade(colour, .2); g.fillRect(-w * .16, -h * .4, w * .32, h * .8);
    g.strokeStyle = 'rgba(90,48,30,.4)'; g.lineWidth = 1; g.strokeRect(-w * .16, -h * .4, w * .32, h * .8);
    g.fillStyle = 'rgba(90,48,30,.5)';
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++)
      for (const q of [-1, 1]) g.fillRect(s * w * (.25 + i * .06) - .8, q * h * .2 - .8, 1.6, 1.6);
    g.restore();
  }
  function scar(g, points, size, colour, stitches) {
    brush(g, points, [size * .5, size, size * .4], rgba(colour, .85), .12);
    brush(g, points.map(p => [p[0] - size * .4, p[1] - 1]), [.5, size * .35, .5], 'rgba(255,232,214,.4)');
    const line = curve(points, 6), n = line.length - 1;
    for (let i = 0; i < stitches; i++) {
      const k = Math.round((i + .6) / (stitches + .2) * n), a = line[Math.max(0, k - 1)], b = line[Math.min(n, k + 1)],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / l * size * 1.7, ny = (b[0] - a[0]) / l * size * 1.7;
      brush(g, [[line[k][0] - nx, line[k][1] - ny], [line[k][0] + nx, line[k][1] + ny]], [1.4, 2.4, 1.4], '#1d1212');
    }
  }
  function smudge(g, x, y, w, h, turn, colour, a) {
    const r = dice(x * 7 + y);
    g.save(); g.translate(x, y); g.rotate(turn);
    for (let i = 0; i < 9; i++) blob(g, r.span(-w, w) * .4, r.span(-h, h) * .3, w * r.span(.25, .6), h * r.span(.3, .7), colour,
      a * r.span(.3, .8));
    for (let i = 0; i < 5; i++) brush(g, [[-w * .5, r.span(-h, h) * .5], [w * r.span(.2, .6), r.span(-h, h) * .5]], [1, r.span(1.5, 4), .6],
      rgba(colour, a * .6));
    g.restore();
  }
  function moustache(g, colour, half, y, t, droop, curl) {
    for (const s of [-1, 1]) {
      brush(g, [[128 + s, y], [128 + s * half * .45, y + droop * .25], [128 + s * half, y + droop],
        [128 + s * (half + curl), y + droop - curl]], v => t * (v < .5 ? mix(.7, 1, v * 2) : mix(1, .12, (v - .5) * 2)), colour, .05);
      for (let i = 0; i < 5; i++) brush(g,
        [[128 + s * (4 + i * half * .16), y - t * .2], [128 + s * (10 + i * half * .19), y + droop * (.2 + i * .14) + t * .3]],
        [.6, 1.6, .5], rgba(shade(colour, .3), .5));
    }
  }
  function dotsOn(g, colour, a, n, box, size) {         // freckles, pores, plaster crumbs
    const r = dice(n * 13 + 5);
    g.fillStyle = rgba(colour, a);
    for (let i = 0; i < n; i++) {
      g.beginPath();
      g.arc(r.span(box[0], box[2]), r.span(box[1], box[3]), r.span(size * .5, size), 0, 7);
      g.fill();
    }
  }
  function crack(g, points, size, colour) {
    const r = dice(points[0][0] * 3 + points[0][1]), line = [];
    points.forEach((p, i) => {
      if (i) { const q = points[i - 1]; line.push([mix(q[0], p[0], .5) + r.span(-5, 5), mix(q[1], p[1], .5) + r.span(-5, 5)]); }
      line.push(p);
    });
    g.lineJoin = 'miter';
    g.strokeStyle = 'rgba(255,255,250,.5)';
    g.lineWidth = size * .7;
    g.beginPath();
    trace(g, line.map(p => [p[0] + 1.4, p[1] + 1.4]));
    g.stroke();
    g.strokeStyle = colour; g.lineWidth = size; g.beginPath(); trace(g, line); g.stroke();
  }

  // ===== 6. The body and the things worn on it =====
  // Standing: hips at .52, chest .56 tall, head .35. Chest pieces measure up from the hips, head pieces from the middle of the head,
  // arm pieces down from the shoulder joint (upper) or the elbow (lower).

  const HIP = .52, NECK = .565, SHOULDER = .455, UPPER = .18, GRIP = .225;
  const HEAD = { w: .36, h: .35, d: .35, r: .075, t: .045, b: .045 };

  class Kit {
    constructor(look, tone, only) {
      const c = this.c = look.tones[tone];
      this.look = look;
      this.sheet = canvas(SHEET, SHEET);
      this.g = this.sheet.getContext('2d');
      this.face = wholeFace(look.face(c));
      this.body = Object.assign({ w: .56, h: .56, d: .30, arm: 1, head: HEAD }, look.body);
      this.dice = dice(tone * 97 + look.name.length * 131 + 11);
      for (const k of ['torso', 'head', 'hat', 'clear', 'leg']) this[k] = new Sculpt();
      this.up = [new Sculpt(), new Sculpt()];             // 0: his right arm (x < 0), 1: his left arm
      this.low = [new Sculpt(), new Sculpt()];
      this.only = only;
      this.torso.dim = (p, n) => 1 - .34 * smooth((p.y - .44) / .12) * smooth(1 - (Math.abs(p.x) - .06) / .16) * (n.y > .5 ? 1 : .6);
    }
    paint(name, draw) {
      const [x, y, w, h] = RECT[name], g = this.g;
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y);
      draw(g, w, h);
      g.restore();
    }
    // Small stuffs every person has: skin, hair, metal, and a white one that takes any tint.
    stuffs() {
      const c = this.c;
      this.paint('skin', (g, w, h) => plainSkin(g, w, h, c.skin));
      this.paint('hand', (g, w, h) => {
        g.fillStyle = c.skin;
        g.fillRect(0, 0, w, h);
        lay(g, w, h, 'stain', .3);
        ramp(g, 0, 0, 0, h, w, h, [[0, '#2a0c0a', 0], [1, '#2a0c0a', .3]]);
      });
      this.paint('hair', (g, w, h) => paintHair(g, w, h, c.hair));
      this.paint('metal', (g, w, h) => { g.fillStyle = '#c39a4c'; g.fillRect(0, 0, w, h); lay(g, w, h, 'stain', .5); });
      this.paint('shiny', (g, w, h) => { g.fillStyle = '#8f9296'; g.fillRect(0, 0, w, h); lay(g, w, h, 'stain', .5); });
      this.paint('plain', (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); lay(g, w, h, 'stain', .3, 'multiply'); });
      this.paint('glass', (g, w, h) => {
        ramp(g, 0, 0, w, h, w, h, [[0, '#3a3f42', 1], [.45, '#15181a', 1], [.55, '#6d7478', 1], [.65, '#1a1d1f', 1], [1, '#0b0c0d', 1]]);
      });
    }
    // Chest, back and sides in one cloth. front(g, w, h) paints on top of the front only.
    coat(colour, weave, front, back) {
      this.paint('chest', (g, w, h) => { cloth(g, w, h, colour, weave); edges(g, w, h, .3); if (front) front(g, w, h); });
      this.paint('back', (g, w, h) => { cloth(g, w, h, colour, weave); edges(g, w, h, .3); if (back) back(g, w, h); });
      this.paint('side', (g, w, h) => cloth(g, w, h, shade(colour, -.12), weave));
    }
    // Sleeves. until: where the sleeve ends (0 shoulder .. 1 wrist), under: what shows below it.
    sleeves(colour, weave, o = {}) {
      for (const name of ['armF', 'armS', 'armB']) this.paint(name, (g, w, h) => {
        const wrist = 208, end = (o.until == null ? 1.2 : o.until) * wrist, under = o.under || this.c.skin;
        g.fillStyle = under; g.fillRect(0, 0, w, h); lay(g, w, h, 'stain', .26); edges(g, w, h, .22);
        if (o.skin) o.skin(g, w, h, name);
        if (end > 0) {
          g.save(); g.beginPath(); g.rect(0, 0, w, end); g.clip();
          cloth(g, w, h, name === 'armB' ? shade(colour, -.12) : colour, weave); edges(g, w, h, .26);
          fold(g, [[4, 118], [w * .5, 132], [w - 6, 122]], 8, .9);
          fold(g, [[w - 4, 98], [w * .6, 112], [w * .2, 108]], 7, .7);
          fold(g, [[6, 146], [w * .45, 152], [w * .8, 144]], 7, .7);
          fold(g, [[w * .3, 6], [w * .36, 40], [w * .24, 66]], 7, .35);
          g.restore();
          if (end < h) { g.fillStyle = 'rgba(12,6,8,.5)'; g.fillRect(0, end, w, 5); }
        }
        if (o.cuff) {
          g.fillStyle = o.cuff;
          g.fillRect(0, wrist - 26, w, 60);
          g.fillStyle = 'rgba(10,6,10,.35)';
          g.fillRect(0, wrist - 28, w, 3);
        }
        if (o.extra) o.extra(g, w, h, name);
      });
    }
    legs(colour, weave, shoe) {
      for (const name of ['legF', 'legS']) this.paint(name, (g, w, h) => {
        cloth(g, w, h, colour, weave); edges(g, w, h, .28);
        fold(g, [[6, 96], [w * .5, 108], [w - 6, 98]], 9, .8);
        g.fillStyle = shoe; g.fillRect(0, h * .8, w, h); lay(g, w, h, 'stain', .2);
      });
    }
  }

  // The same wash of light as on the face, so the head looks like one piece.
  function plainSkin(g, w, h, colour) {
    const deep = blend(colour, '#3a1412', .6);
    g.fillStyle = colour; g.fillRect(0, 0, w, h);
    lay(g, w, h, 'stain', .26);
    calmEdges(g, w, h, colour, .16);
    ramp(g, 0, h * 150 / 256, 0, h, w, h, [[0, deep, 0], [1, deep, .34]]);
  }

  function paintHair(g, w, h, colour) {
    const r = dice(rgb(colour)[0] * 9 + 17);
    g.fillStyle = colour; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 74; i++) {
      const x = r.span(-4, w + 4), k = r.next();
      brush(g, [[x, -4], [x + r.span(-4, 4), h * .5], [x + r.span(-6, 6), h + 4]], [r.span(1, 3), r.span(1.5, 4.5), r.span(1, 3)],
        k < .5 ? rgba(shade(colour, -.55), .5) : rgba(shade(colour, k > .86 ? .42 : .2), .42));
    }
    ramp(g, 0, 0, 0, h, w, h, [[0, '#050308', .55], [.22, '#050308', .12], [.34, '#fff0e0', .17], [.46, '#fff0e0', 0], [.8, '#050308', 0],
      [1, '#050308', .3]]);
  }

  // --- the bare blocks ---

  function buildBody(k) {
    const B = k.body, t = k.torso;
    t.add(block(B.w, B.h, B.d, Object.assign({ r: .05, t: .05, b: .03 }, B.chest)),
      { at: [0, B.h / 2, 0], on: { front: 'chest', back: 'back', left: 'side', right: 'side', top: 'back', bottom: 'side' } });
    if (!B.noNeck) t.add(block(.17, .07, .16, { r: .05, t: 0, b: 0 }), { at: [0, B.h + .005, 0], on: 'skin', tint: '#c9b8b4' });
    for (const i of [0, 1]) buildArm(k, i);
    k.leg.add(block(.26, .47, .265, { r: .035, t: .02, b: .01 }),
      { at: [0, -.235, 0], on: { front: 'legF', rest: 'legS' }, reach: { b: [-.52, 0] } });
    k.leg.add(block(.265, .1, .33, { r: .05, t: .035, b: .012 }), { at: [0, -.47, .035], on: { rest: 'legS' }, window: [0, 1, 0, .17] });
  }

  function buildArm(k, i) {
    const s = i ? 1 : -1, a = k.body.arm, reach = { b: [-.46, .1] };
    const on = { front: 'armF', back: 'armB', [s > 0 ? 'right' : 'left']: 'armS', [s > 0 ? 'left' : 'right']: 'armB', top: 'armS',
      bottom: 'armB' };
    const upper = block(.236 * a, .285, .246 * a, { r: .04, t: .045, b: .015 }),
      lower = block(.222 * a, .275, .232 * a, { r: .038, t: .03, b: .012 });
    shift(upper, -.0425); shift(lower, -.0375 - UPPER);      // both take their picture from one long sleeve
    k.up[i].add(upper, { on, reach, mirror: i === 0 });
    k.low[i].add(lower, { at: [0, UPPER, 0], on, reach, mirror: i === 0 });
    buildHand(k, i);
  }
  function buildHand(k, i) {
    const s = i ? 1 : -1, a = k.body.arm, on = 'hand', tint = k.body.handTint;
    k.low[i].add(block(.2 * a, .118, .208 * a, { r: .045, t: .02, b: .04 }), { at: [0, -.224, 0], on, tint });
    k.low[i].add(block(.058, .092, .058, { r: .024, half: 1 }),
      { at: [-s * .056 * a, -.205, .088 * a], turn: [-.12, s * .5, s * -.16], on, tint });
  }
  function shift(part, y) {
    for (let i = 1; i < part.pos.length; i += 3) part.pos[i] += y;
    for (let i = 1; i < part.ab.length; i += 2) if (part.side[i >> 1] < TOP) part.ab[i] += y;
    return part;
  }

  // The head block. Its front is cut in three: mouth, eyes, and a plain strip on top.
  function buildHead(k) {
    const H = k.body.head, side = k.body.headOn || 'skin', s = k.head;
    const yb = -H.h / 2, yt = H.h / 2 - H.t, cut = yt - CUT / CELL * (yt - yb), wide = H.w / 2 - H.r * .293;
    const rings = blockRings(H.w, H.h, H.d, { r: H.r, t: H.t, b: H.b, n: 3, cuts: [cut, yt] }), half = H.r < .02 ? 1 : 2,
      puff = H.r < .02 ? .05 : .2, span = [-H.h / 2, H.h / 2];
    const iCut = rings.findIndex(q => q.y === cut), iTop = rings.findIndex(q => q.y === yt);
    k.faceSpots = [];
    const dynamic = (from, to, band) => {
      const part = loft(rings.slice(from, to + 1), half, { sides: [FRONT], lids: false, puff, span });
      const first = s.add(part, { on: side });
      part.side.forEach((_, i) => k.faceSpots.push({ i: first + i, u: clamp((part.ab[i * 2] / wide + 1) / 2, 0, 1),
        v: clamp((part.ab[i * 2 + 1] - yb) / (yt - yb), 0, 1), band }));
    };
    dynamic(0, iCut, 'mouth');
    dynamic(iCut, iTop, 'eyes');
    const reach = { b: [yb, yt] }, lid = [.86, .98];             // the sides use the same light as the face, so no edge shows
    s.add(loft(rings.slice(iTop), half, { sides: [FRONT], lids: false, puff, span }), { on: k.body.headTop || side, reach, lid });
    s.add(loft(rings, half, { sides: [RIGHT, BACK, LEFT], puff, span }), { on: k.body.headSides || side, reach, lid });
  }

  // --- hair ---

  // One chunky lock from root to tip.
  function lock(s, from, bend, to, w, t, o = {}) {
    const u = o.u == null ? .5 : o.u;
    s.add(sweep([from, bend, to], { w: v => w * (v < .3 ? mix(.72, 1, v / .3) : mix(1, .1, Math.pow((v - .3) / .7, o.blunt || 1.5))),
      t: v => t * mix(1, .3, v * v), look: o.look || [0, 0, 1], steps: 3 }),
      { on: 'hair', window: [clamp(u - .16, 0, .68), clamp(u + .16, .32, 1), o.tip || 0, 1], tint: o.tint });
  }
  // Hair that hugs the top, back and sides of the head and leaves the face free.
  function hairCap(s, o = {}) {
    const low = o.low == null ? -.06 : o.low, side = o.side == null ? .02 : o.side, top = o.top || .03, grow = o.grow || .018,
      tint = o.tint;
    const W = HEAD.w + grow * 2, on = { rest: 'hair' }, y1 = .175 + top;
    s.add(block(W, y1 - .06, HEAD.d + grow * .6, { r: .085, t: .06, b: .01, n: 3 }),
      { at: [0, (y1 + .06) / 2, -grow * .9], on, tint, reach: { b: [-.2, .1] }, lid: [.25, .8] });
    s.add(block(W - .004, .1 - side, .24, { r: .05, t: 0, b: .02 }), { at: [0, (.1 + side) / 2, -.07], on, tint, reach: { b: [-.1, .2] } });
    s.add(block(W - .008, .12 - low, .16, { r: .07, t: 0, b: .03 }),
      { at: [0, (.12 + low) / 2, -.115], on, tint, reach: { b: [-.12, .2] } });
  }

  // ===== 7. Clothes, hats and hair shared by several looks =====

  const both = f => { f(-1); f(1); };
  const plate = (r, h) => turned([[r, 0], [r, h * .6], [r * .86, h]], { half: 1 });        // a small round plate lying down

  function buttons(s, spots, r, tint, on) {
    for (const [x, y, z] of spots) s.add(plate(r, .012), { at: [x, y, z], turn: [PI / 2, 0, 0], on: on || 'metal', tint, gloss: .9 });
  }
  function shirtCollar(k, on, tint, spread) {
    const w = spread || .062;
    both(s => k.torso.add(block(.105, .055, .026, { r: .008, t: .008, b: .008, grow: [.8, 1] }),
      { at: [s * w, .553, .136], turn: [-.32, 0, s * -.5], on, tint }));
    k.torso.add(block(.21, .06, .2, { r: .07, t: .02, b: 0 }), { at: [0, .572, -.012], on, tint });
  }
  function bowTie(k, on, tint, size, gloss) {
    const q = size || 1;
    const reach = typeof on === 'string' ? null : {};
    both(s => k.torso.add(block(.078 * q, .062 * q, .032, { r: .012 }),
      { at: [s * .046 * q, .522, .168], turn: [0, 0, s * .12], on, tint, gloss, reach }));
    k.torso.add(block(.03 * q, .036 * q, .042, { r: .01 }), { at: [0, .522, .17], on, tint, gloss, reach, window: [.4, .6, .2, .6] });
  }
  function lapels(k, on, tint, o = {}) {
    const low = o.low || .24, z = o.z || .160, w = o.w || .075;
    both(s => k.torso.add(sweep([[s * .125, .585, .07], [s * .132, .5, z], [s * .085, .37, z + .006], [s * .024, low, z]],
      { w: v => w * (v < .35 ? 1 : mix(1, .35, (v - .35) / .65)), t: .022, boxy: true, around: 8 }),
      { on, tint, gloss: o.gloss, window: s < 0 ? [0, 1, 0, 1] : [1, 0, 0, 1] }));
  }
  // A strap over each shoulder, from the front of the chest to the back.
  function straps(k, on, tint, o = {}) {
    const x = o.x || .15, z = k.body.d / 2 + .008, w = o.w || .045;
    both(s => k.torso.add(sweep([[s * (o.x0 || x), o.y0 || .40, z + (o.dz || .01)], [s * x, .53, z + .004],
      [s * x, k.body.h + .008, z - .08], [s * x, k.body.h + .008, -z + .06], [s * (x - .03), .42, -z - .004]],
      { w, t: .014, boxy: true, around: 8 }), { on, tint }));
  }
  function band(s, w, h, d, y, o) {
    s.add(block(w, h, d, { r: o.r || .08, t: .006, b: .006, n: 1, half: 2 }), Object.assign({ at: [0, y, 0] }, o));
  }
  function cuffs(k, h, on, tint, y, grow) {
    const a = k.body.arm, g = grow || .012;
    for (const low of k.low) low.add(block(.222 * a + g, h, .232 * a + g, { r: .042, t: .01, b: .01, n: 1 }),
      { at: [0, y == null ? -.152 : y, 0], on, tint });
  }

  // A hat brim: flat ring with a soft edge. curl lifts the sides, dip lowers front and back.
  function brim(w, d, inner, o = {}) {
    const t = o.t || .016, r = w / 2, part = turned([[inner, -t / 2], [r - .006, -t / 2], [r, 0], [r - .006, t / 2], [inner, t / 2]],
      { deep: d / w, half: 4, lids: false, round: o.round });
    return warp(part, (x, y, z) => [x, y + (o.curl || 0) * Math.pow(Math.abs(x) / r, 3)
      - (o.dip || 0) * Math.pow(Math.abs(z) / (d / 2), 2), z]);
  }

  function goggles(s, o) {                  // two framed glasses on a strap. at: middle between them
    const [x, y, z] = o.at, w = o.w || .105, h = o.h || .09, gap = o.gap || .062, turn = o.tilt || 0;
    both(q => {
      s.add(hoop(w, h, Math.min(w, h) * .42, .026, { deep: .034, half: 2 }),
        { at: [x + q * gap, y, z], turn: [turn, q * (o.wrap || .1), 0], on: 'metal', tint: o.frame, gloss: .8 });
      if (o.glass) s.add(block(w - .012, h - .012, .012, { r: h * .38, t: .02, b: .02, n: 1, half: 2 }),
        { at: [x + q * gap, y, z - .002], turn: [turn, q * (o.wrap || .1), 0], on: { rest: 'glass' }, reach: { b: [-.05, .05] },
        tint: o.glass, gloss: 1 });
    });
    s.add(block(.028, .02, .024, { r: .008 }), { at: [x, y, z + .003], turn: [turn, 0, 0], on: 'metal', tint: o.frame, gloss: .8 });
  }

  // A row of locks over the forehead. sweepTo: which way they fall, low: how far down the tips go.
  function fringe(s, r, o) {
    const n = o.n || 8, wide = o.wide || .165;
    for (let i = 0; i < n; i++) {
      const p = (i + .5) / n * 2 - 1, x = p * wide, side = o.part == null ? 1 : Math.sign(p - o.part) || 1,
        push = (o.push || .05) * (o.part == null ? 1 : side) * r.span(.6, 1.3);
      const tip = (o.low || .07) + r.span(0, o.ragged || .035) - Math.abs(p) * (o.droop || .02);
      lock(s, [x - push * .5, .185, .10 + r.span(-.01, .02)], [x + push * .1, .20 - Math.abs(p) * .02, .20],
        [x + push, tip, .194 - Math.abs(p) * .012], o.w || .062, o.t || .034, { u: r.span(.2, .8) });
    }
  }
  function ribs(g, x, y, w, h, colour) {      // knitted hem
    g.fillStyle = colour; g.fillRect(x, y, w, h);
    for (let i = x; i < x + w; i += 5) {
      g.fillStyle = 'rgba(8,6,10,.4)';
      g.fillRect(i, y, 1.6, h);
      g.fillStyle = 'rgba(255,246,230,.1)';
      g.fillRect(i + 2.4, y, 1.4, h);
    }
    g.fillStyle = 'rgba(8,6,10,.4)'; g.fillRect(x, y, w, 2.5);
  }

  // --- hats ---

  function bowler(k, on, colour) {
    const H = k.hat, turn = [-.06, 0, .06], at = [0, .088, -.004];
    H.add(turned([[.206, 0], [.212, .05], [.208, .09], [.186, .135], [.142, .165], [.08, .180], [0, .184]],
      { half: 3, round: .66, lids: false }), { at, turn, on: { rest: on }, reach: { b: [-.1, .22] } });
    H.add(brim(.56, .545, .16, { curl: .052, dip: .008, t: .02 }), { at: [at[0], at[1] + .002, at[2]], turn, on: { rest: on } });
    H.add(turned([[.20, .008], [.2165, .008], [.2175, .052], [.20, .052]], { half: 3, round: .66, lids: false }),
      { at, turn, on: 'plain', tint: blend(colour, '#0a0808', .55) });
    H.add(block(.05, .04, .02, { r: .008 }),
      { at: [.212, .118, .02], turn: [0, PI / 2, .06], on: 'plain', tint: blend(colour, '#0a0808', .45) });
  }
  function topHat(k, on, colour, bandOn) {
    const H = k.hat, turn = [-.05, 0, -.075], at = [0, .108, -.004];
    H.add(turned([[.203, 0], [.196, .08], [.192, .17], [.198, .25], [.212, .295], [.212, .295], [.206, .302], [0, .303]],
      { half: 3, round: .68, lids: false }), { at, turn, on: { rest: on }, reach: { b: [-.05, .4] }, tint: '#e6e2ea', gloss: .18 });
    H.add(brim(.56, .53, .15, { curl: .045, dip: .012, t: .018 }), { at, turn, on: { rest: on }, gloss: .18 });
    H.add(turned([[.19, .008], [.2075, .008], [.2025, .072], [.19, .072]], { half: 3, round: .68, lids: false }),
      { at, turn, on: bandOn, gloss: .5 });
    H.add(block(.066, .094, .006, { r: .008, t: .002, b: .002, n: 1 }),
      { at: [.125, .215, .182], turn: [-.03, .28, -.34], on: 'plain', tint: '#d8d0bd' });
    H.add(block(.022, .030, .007, { r: .002, t: .002, b: .002, n: 1 }),
      { at: [.127, .222, .1845], turn: [-.03, .28, .45], on: 'plain', tint: '#7a2c30' });
  }
  // The see-through brim of a card dealer: a half ring in front of the forehead, higher in the middle.
  function visor(o) {
    const part = newPart(), n = 14, rows = [[0, .005], [.5, .009], [1, .003], [1, -.004], [0, -.004]];
    for (const [q, y] of rows) for (let i = 0; i <= n; i++) {
      const a = mix(-1.45, 1.45, i / n), x = Math.sin(a) * mix(o.x, o.x1, q), z = Math.cos(a) * mix(o.z, o.z1, q);
      addPoint(part, FRONT, [x, y - x * x * o.arch, z], [Math.sin(a) * .3, 1, .3], i / n, 1 - q);
    }
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i, b = a + 1, d = a + n + 1, c = d + 1;
      part.idx.push(a, d, b, b, d, c);
    }
    part.own = true;
    return part;
  }
  function glasses(s, o) {
    both(q => {
      s.add(hoop(o.w, o.h, o.h * .48, .011, { deep: .014, half: 3, across: 5 }),
        { at: [q * o.gap, o.y, .190], turn: [0, q * .06, 0], on: 'metal', tint: o.frame, gloss: 1 });
      s.add(block(.05, .008, .008, { r: .003, n: 1 }),
        { at: [q * (o.gap + o.w / 2 + .012), o.y + .018, .180], turn: [0, q * .5, 0], on: 'metal', tint: o.frame, gloss: 1 });
      s.add(block(.008, .008, .16, { r: .003, n: 1 }), { at: [q * .188, o.y + .018, .09], on: 'metal', tint: o.frame, gloss: 1 });
    });
    s.add(sweep([[-.016, o.y + .012, .192], [0, o.y + .022, .197], [.016, o.y + .012, .192]], { w: .01, t: .01, around: 5, steps: 2 }),
      { on: 'metal', tint: o.frame, gloss: 1 });
  }
  function rose(s, at, size, colour) {
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * 6.28, q = size * .55;
      s.add(ball(size * .62, { tall: .8, n: 3 }),
        { at: [at[0] + Math.cos(a) * q, at[1] + Math.sin(a) * q, at[2] - size * .1], turn: [0, 0, a], on: 'plain',
        tint: shade(colour, i % 2 ? -.18 : 0) });
    }
    s.add(ball(size * .55, { n: 3 }), { at: [at[0], at[1], at[2] + size * .25], on: 'plain', tint: shade(colour, .12) });
  }
  function pearls(s, wide, y, z, drop, n) {
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - .5) * PI * 1.06, x = Math.sin(a) * wide * 1.12, low = Math.pow(Math.cos(a), .8 ) || 0;
      s.add(ball(.0125, { n: 3 }), { at: [x, y - drop * Math.max(0, low) + .012,
        z + .045 * Math.max(0, low) - .03 * (1 - Math.max(0, low))],
        on: 'plain', tint: '#e6dfd2', gloss: .75 });
    }
  }

  // --- hair at the sides and the back ---

  function sideHair(s, r, side, o) {
    const n = o.n || 5, top = o.top == null ? .16 : o.top;
    for (let i = 0; i < n; i++) {
      const z = .13 - i * .052, out = .205 + r.span(-.004, .010) - (o.inward || 0);
      lock(s, [side * .168, top, z], [side * out, top * .5 - .01, z + .008],
        [side * (out - .014), o.low - i * .012 + r.span(-1, 1) * (o.ragged || .02), z + r.span(-.015, .02)], o.w || .075, .036,
        { look: [side, .1, .2], u: r.span(.2, .8), blunt: o.blunt });
    }
  }
  function backHair(s, r, o) {
    const n = o.n || 6;
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1) - .5) * .29;
      lock(s, [x, .15, -.165], [x * 1.1, .02, -.212], [x * 1.06 + r.span(-.015, .015), o.low + r.span(-.025, .02), -.186], .088, .04,
        { look: [0, 0, -1], u: r.span(.2, .8) });
    }
  }

  // --- painted cloth details ---

  function hairyArm(g, w, h, colour) {
    const r = dice(w + 3);
    for (let i = 0; i < 90; i++) {
      const x = r.span(6, w - 6), y = r.span(112, 206);
      brush(g, [[x, y], [x + r.span(-3, 5), y + r.span(5, 9)]], [1.4, 1, .4], rgba(colour, .4));
    }
  }
  function tattoo(g, x, y) {                // an anchorless old heart with a ribbon
    g.save(); g.translate(x, y); g.strokeStyle = 'rgba(38,52,66,.7)'; g.fillStyle = 'rgba(122,44,44,.35)'; g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(0, 16);
    g.bezierCurveTo(-30, -4, -14, -26, 0, -10);
    g.bezierCurveTo(14, -26, 30, -4, 0, 16);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(222,204,180,.8)'; g.fillRect(-22, -4, 44, 10); g.strokeRect(-22, -4, 44, 10); g.restore();
  }
  function armShade(g, w, h, deep) {
    soft(g, [[10, 60], [w * .5, 92], [w - 12, 56]], 11, deep, .45);
    soft(g, [[w * .3, 120], [w * .5, 130], [w * .8, 118]], 9, deep, .5);
  }
  function band2(g, w, y, colour) {         // a tattooed ring of thorns
    g.strokeStyle = rgba(colour, .75);
    g.lineWidth = 4;
    g.beginPath();
    for (let x = -4; x <= w + 4; x += 7) g.lineTo(x, y + Math.sin(x * .3) * 5);
    g.stroke();
    g.beginPath(); for (let x = -4; x <= w + 4; x += 7) g.lineTo(x, y - Math.sin(x * .3) * 5); g.stroke();
    for (let x = 4; x < w; x += 20) brush(g, [[x, y - 11], [x + 3, y], [x, y + 11]], [.6, 4, .6], rgba(colour, .75));
  }
  function wraps(g, w, h, from, seed) {     // bandage, wound around and around
    const r = dice(seed * 31 + 7);
    g.fillStyle = '#cfc8b8'; g.fillRect(0, from, w, h - from);
    g.save(); g.beginPath(); g.rect(0, from, w, h - from); g.clip(); lay(g, w, h, 'weave', .4); lay(g, w, h, 'stain', .55);
    for (let y = from - 10; y < h + 20; y += r.span(12, 17)) {
      const t = r.span(-16, 16);
      brush(g, [[-4, y + t + 2.5], [w * .5, y + r.span(-3, 3) + 2.5], [w + 4, y - t + 2.5]], [3, 4, 3], 'rgba(52,40,34,.35)');
      brush(g, [[-4, y + t], [w * .5, y + r.span(-3, 3)], [w + 4, y - t]], [1.6, 2, 1.6], 'rgba(28,20,18,.85)');
    }
    blob(g, w * .3, from + (h - from) * .75, 26, 20, '#8a3a30', .34); g.restore();
    if (from) { g.fillStyle = 'rgba(12,6,8,.45)'; g.fillRect(0, from - 1, w, 3); }
  }
  function patch(g, x, y, w, h, turn, colour, r) {
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    g.fillStyle = 'rgba(10,6,6,.4)';
    g.fillRect(-w / 2 - 1, -h / 2 + 2, w + 3, h + 2);
    g.fillStyle = colour;
    g.fillRect(-w / 2, -h / 2, w, h);
    g.strokeStyle = 'rgba(226,206,170,.75)'; g.lineWidth = 1.8;
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
      const q = (i + .5) / 6 - .5;
      g.beginPath();
      g.moveTo(q * w, s * h / 2 - 4);
      g.lineTo(q * w + r.span(-2, 2), s * h / 2 + 4);
      g.moveTo(s * w / 2 - 4, q * h);
      g.lineTo(s * w / 2 + 4, q * h + r.span(-2, 2));
      g.stroke();
    }
    g.restore();
  }
  function apron(g, w, h, colour, r) {
    cloth(g, w, h, colour, 'weave', .7);
    stitch(g, [[7, 6], [7, h]], '#7a6a54', .7);
    stitch(g, [[w - 7, 6], [w - 7, h]], '#7a6a54', .7);
    stitch(g, [[6, 8], [w - 6, 8]], '#7a6a54', .7);
    g.fillStyle = 'rgba(60,44,34,.16)';
    g.fillRect(48, 150, w - 96, 74);
    stitch(g, [[48, 224], [48, 150], [w - 48, 150], [w - 48, 224]], '#7a6a54', .7);
    for (const [x, y, q, a] of [[70, 70, 34, .5], [130, 100, 52, .42], [160, 60, 24, .5], [96, 140, 40, .45], [150, 180, 46, .34],
      [44, 190, 26, .4]]) {
      blob(g, x, y, q, q * r.span(.6, 1), '#7a221c', a);
      for (let i = 0; i < 6; i++) {
        const t = r.span(0, 6.28), d = q * r.span(.6, 1.2);
        blob(g, x + Math.cos(t) * d, y + Math.sin(t) * d, r.span(2, 6), r.span(2, 6), '#6a1c18', a * 1.4);
      }
    }
    brush(g, [[120, 96], [124, 130], [121, 166]], [5, 4, 1], 'rgba(110,30,24,.5)');
    brush(g, [[150, 74], [152, 96], [150, 122]], [4, 3, 1], 'rgba(110,30,24,.45)');
    // wiped fingers
    for (const s of [0, 1]) brush(g, [[s ? 190 : 24, 90], [s ? 150 : 60, 104], [s ? 128 : 84, 96]], [6, 9, 2], 'rgba(120,34,28,.35)');
  }
  function overalls(g, w, h, colour, r) {
    cloth(g, w, h, colour, 'twill', .7);
    stitch(g, [[8, 0], [8, h]], '#d8a860', .75);
    stitch(g, [[w - 8, 0], [w - 8, h]], '#d8a860', .75);
    stitch(g, [[4, 9], [w - 4, 9]], '#d8a860', .75);
    g.fillStyle = shade(colour, -.18);
    g.beginPath();
    trace(g, [[52, 66], [w - 52, 66], [w - 52, 150], [w / 2, 172], [52, 150]]);
    g.closePath();
    g.fill();
    stitch(g, [[52, 70], [w - 52, 70]], '#d8a860', .8);
    for (const x of [56, w - 56]) stitch(g, [[x, 66], [x, 148]], '#d8a860', .8);
    stitch(g, [[w / 2 + 18, 70], [w / 2 + 18, 160]], '#d8a860', .6);
    for (const [x, y, q] of [[60, 110, 44], [150, 180, 50], [120, 50, 24], [170, 90, 28]])
      smudge(g, x, y, q * 1.4, q * .7, r.span(-1, 1), '#120e0c', .5);
    g.fillStyle = '#b9622a';
    g.beginPath();
    trace(g, [[128, 60], [156, 54], [160, 84], [146, 96], [130, 82]]);
    g.closePath();
    g.fill();
    fold(g, [[132, 64], [144, 76], [146, 92]], 5, .7);
  }
  function fleece(g, w, h, colour, r) {
    g.fillStyle = shade(colour, -.25); g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const x = r.span(0, w), y = r.span(0, h), q = r.span(3, 7);
      g.fillStyle = rgba(shade(colour, r.span(-.15, .25)), .7);
      g.beginPath();
      g.arc(x, y, q, 0, 7);
      g.fill();
      g.strokeStyle = 'rgba(40,28,18,.25)';
      g.lineWidth = 1;
      g.beginPath();
      g.arc(x, y, q, .4, 2.8);
      g.stroke();
    }
    lay(g, w, h, 'stain', .5);
  }
  function lace(g, w, h, colour, step, a) {
    g.strokeStyle = rgba(colour, a || .9); g.fillStyle = rgba(colour, a || .9); g.lineWidth = step * .13;
    for (let y = 0; y < h + step; y += step) for (let x = (Math.round(y / step) % 2) * step * .5; x < w + step; x += step) {
      g.beginPath();
      g.arc(x, y, step * .42, 0, 7);
      g.stroke();
      g.beginPath();
      g.arc(x, y, step * .16, 0, 7);
      g.fill();
    }
  }
  function net(g, w, h) {                   // the veil: holes you can see through
    g.clearRect(0, 0, w, h); ramp(g, 0, 0, 0, h, w, h, [[0, '#0a080c', .36], [.5, '#0a080c', .08], [1, '#0a080c', .06]]);
    g.strokeStyle = 'rgba(8,6,10,.6)'; g.lineWidth = 1.3;
    for (let i = -h; i < w + h; i += 19) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + h * .8, h);
      g.moveTo(i, 0);
      g.lineTo(i - h * .8, h);
      g.stroke();
    }
    const r = dice(9);
    g.fillStyle = 'rgba(8,6,10,.95)';
    for (let i = 0; i < 22; i++) { g.beginPath(); g.arc(r.span(0, w), r.span(20, h), r.span(2, 3.6), 0, 7); g.fill(); }
    for (let x = 6; x < w; x += 13) { g.beginPath(); g.arc(x, h - 5, 6, PI, 0); g.fill(); }
    g.fillRect(0, h - 5, w, 5);
  }

  // ===== 5. The fourteen looks =====
  const LOOKS = {};

  LOOKS.you = {
    name: 'You', accent: '#dca27c',
    tones: [{ skin: '#cda58a', hair: '#241d1f' }, { skin: '#b58767', hair: '#4a2f22' }, { skin: '#80573f', hair: '#17161a' },
    { skin: '#d9b8a2', hair: '#6d5a40' }],
    face: c => ({
      eye: { w: 58, h: 37, iris: '#4f5a50', lash: 7.5 }, bag: .62, socket: .42, stubble: .2,
      brow: { t: 13, arch: 2, drop: 1, w: 62, bush: 7, colour: shade(c.hair, -.15) },
      mouth: { w: 38 },
      moods: { calm: { up: .66, slant: 3, mouth: { curve: -4 } }, blink: { mouth: { curve: -4 } } },
      over(g) {
        plaster(g, 196, 178, 58, 22, -.3, '#dca27c');
        brush(g, [[62, 158], [74, 166], [84, 180]], [.8, 2.6, .6], 'rgba(130,34,30,.75)');
      }
    })
  };

  LOOKS.banker = {
    name: 'Banker', accent: '#c9a24a',
    tones: [{ skin: '#d6b098', hair: '#77726c' }, { skin: '#c79a7c', hair: '#4b3524' }, { skin: '#93684c', hair: '#c9c4ba' },
    { skin: '#dcbca8', hair: '#8a5a32' }],
    face: c => ({
      eye: { w: 48, h: 34, iris: '#3f4c56', size: 11.5, lash: 7 }, bag: .5, blush: .34, nose: 'long', stubble: 0,
      brow: { t: 9, w: 52, y: 78, arch: 7, drop: 4, bush: 4, colour: shade(c.hair, -.2) },
      mouth: { w: 34, y: 212, t: 6.5 },
      moods: { shout: { mouth: { open: 42, y: 4 } }, smirk: { mouth: { skew: 6 } } },
      over(g, name) {
        const lift = name === 'shout' ? -4 : name === 'smirk' ? -2 : 0;
        moustache(g, c.hair, 58, 184 + lift, 21, 15, name === 'smirk' ? 13 : 9);
        for (const x of [78, 178]) {
          g.save();
          g.beginPath();
          g.arc(x, 122, 33, 0, 7);
          g.clip();
          g.fillStyle = 'rgba(226,238,240,.05)';
          g.fillRect(x - 40, 80, 80, 90);
          g.fillStyle = 'rgba(255,255,255,.17)';
          g.beginPath();
          trace(g, [[x - 26, 150], [x + 8, 88], [x + 20, 88], [x - 14, 150]]);
          g.fill();
          g.restore();
        }
      }
    })
  };

  LOOKS.butcher = {
    name: 'Butcher', accent: '#a03a30',
    tones: [{ skin: '#c88f78', hair: '#3a2620' }, { skin: '#b07a5e', hair: '#1f1a18' }, { skin: '#d6a893', hair: '#8a5532' },
    { skin: '#805843', hair: '#17120f' }],
    face: c => ({
      eye: { w: 46, h: 29, y: 126, x: 48, iris: '#37342c', size: 11, lash: 7 }, socket: .62, bag: .4, blush: .4, nose: 'wide', stubble: .85,
      brow: { t: 19, w: 74, y: 97, arch: -1, drop: 1, bush: 14, colour: c.hair, taper: [17, 20, 9] },
      mouth: { w: 50, t: 8.5, y: 205, gap: 14, missing: 12 },
      moods: { calm: { up: .66, slant: 8, mouth: { curve: -7 } }, blink: { mouth: { curve: -7 } }, focus: { slant: 10 },
      scared: { lift: -5, tall: 1.3, up: 1.15 } },
      under(g) {
        const d = 'rgba(70,24,18,.4)';
        for (const [y, w2] of [[40, 66], [54, 78], [67, 64]])
          brush(g, [[128 - w2, y + 5], [128, y - 3], [128 + w2, y + 5]], [.8, 4, .8], d);
      },
      over(g) {
        scar(g, [[186, 62], [196, 92], [205, 150]], 5, '#8a3a34', 4);
        brush(g, [[118, 92], [128, 98], [138, 92]], [8, 13, 8], c.hair, .1);
      }
    })
  };

  LOOKS.nurse = {
    name: 'Nurse', accent: '#8fc0ae',
    tones: [{ skin: '#d5bbad', hair: '#6a4a34' }, { skin: '#c39c84', hair: '#2b2326' }, { skin: '#8b6148', hair: '#1b1719' },
    { skin: '#dfcdc4', hair: '#9b9086' }],
    face: c => ({
      eye: { w: 56, h: 40, iris: '#5f776e', lash: 6.5, lashes: 2, size: 13 }, bag: 1, socket: .55, blush: .1,
      brow: { t: 7.5, w: 56, y: 80, arch: 8, drop: 6, colour: shade(c.hair, -.25) },
      mouth: { w: 30, t: 5, y: 203, lip: '#94595a', lipT: 5.5 },
      moods: { calm: { up: .58, slant: -2, mouth: { curve: -4 } }, blink: { mouth: { curve: -4 } } },
      over(g) { g.fillStyle = '#4a2a22'; g.beginPath(); g.arc(172, 188, 2.8, 0, 7); g.fill(); }
    })
  };

  LOOKS.mechanic = {
    name: 'Mechanic', accent: '#d9752b',
    tones: [{ skin: '#b98a69', hair: '#3b2a20' }, { skin: '#d0a78b', hair: '#8a4a24' }, { skin: '#7a523a', hair: '#19171a' },
    { skin: '#c49a7e', hair: '#7d756c' }],
    face: c => ({
      eye: { w: 54, h: 35, iris: '#5c4a2c', lash: 7 }, socket: .4, bag: .4, stubble: .7, nose: 'broken',
      brow: { t: 14, w: 62, arch: 3, drop: 3, bush: 9, colour: shade(c.hair, -.15) },
      mouth: { w: 44, t: 8, gap: 12, missing: -16 },
      moods: { calm: { mouth: { curve: -2, skew: 3 } }, blink: { mouth: { curve: -2, skew: 3 } } },
      over(g) {
        smudge(g, 62, 180, 46, 18, .35, '#17130f', .62);
        smudge(g, 196, 50, 34, 11, -.2, '#17130f', .4);
        smudge(g, 142, 150, 18, 6, .1, '#17130f', .3);
      }
    })
  };

  LOOKS.magician = {
    name: 'Magician', accent: '#9460b5',
    tones: [{ skin: '#dccbbc', hair: '#1b1719' }, { skin: '#c9a78e', hair: '#5a2f22' }, { skin: '#8c6248', hair: '#141216' },
    { skin: '#e2d5cb', hair: '#b4aca2' }],
    face: c => ({
      eye: { w: 58, h: 31, iris: '#6f4d86', lash: 8, flick: -6, size: 12 }, socket: .5, bag: .25, hollow: .34, blush: .06, nose: 'long',
      brow: { t: 7, w: 62, y: 76, arch: 13, drop: -3, colour: shade(c.hair, -.2) },
      mouth: { w: 47, t: 5.5, y: 207, gap: 10 },
      moods: {
        calm: { up: .68, mouth: { curve: 11, w: 1 } }, blink: { mouth: { curve: 11, w: 1 } },
        smirk: { mouth: { curve: 13, skew: 6, w: 1.05, open: 14, teeth: 'grit', square: 2.2 } },
        focus: { mouth: { curve: 5, w: .9, press: 0 } }
      },
      over(g, name) {
        const y = name === 'shout' ? 184 : 187;
        moustache(g, c.hair, 40, y, 7.5, 4, 13);
        brush(g, [[128, 230], [128, 243], [128, 255]], [9, 7, 3], c.hair, .1);
      }
    })
  };

  LOOKS.boxer = {
    name: 'Boxer', accent: '#4a86c5',
    tones: [{ skin: '#7a523c', hair: '#15110f' }, { skin: '#c79a7d', hair: '#3a2a22' }, { skin: '#553628', hair: '#0f0d0d' },
    { skin: '#a8765a', hair: '#1d1715' }],
    face: c => ({
      eye: { w: 56, h: 35, iris: '#2c1e16', lash: 7.5 }, socket: .4, bag: .35, blush: .1, nose: 'wide', stubble: .25,
      brow: { t: 13, w: 60, arch: 3, drop: 2, bush: 3, colour: shade(c.hair, -.1) },
      mouth: { w: 42, t: 7, lip: blend(c.skin, '#4a1a1c', .5), lipT: 6.5, guard: '#4a86c5' },
      each: [{ up: .3, eye: { h: 27, w: 54, crease: 0 }, brow: { y: 80 } }, {}],
      moods: { calm: { slant: 4 }, scared: { iris: .6 } },
      under(g) {
        blob(g, 78, 120, 48, 40, '#4a1f4a', .85);
        blob(g, 72, 100, 34, 16, '#8a4a52', .7);
        blob(g, 86, 146, 30, 13, '#5a2a30', .6);
      },
      over(g) {
        blob(g, 72, 103, 24, 8, '#ffd9c8', .3);
        g.save();
        g.translate(128, 138);
        g.rotate(-.05);
        g.fillStyle = 'rgba(20,8,8,.4)';
        g.fillRect(-36, -9, 72, 21);
        g.fillStyle = '#d8d0bf';
        g.fillRect(-36, -11, 72, 20);
        g.fillStyle = 'rgba(120,104,84,.35)';
        for (let i = -34; i < 34; i += 5) g.fillRect(i, -11, 1, 20);
        g.restore();
        scar(g, [[188, 66], [198, 78], [204, 94]], 4.5, '#6a2422', 0);
        for (const [x, y] of [[191, 71], [200, 84]]) {
          g.save();
          g.translate(x, y);
          g.rotate(-.5);
          g.fillStyle = '#ddd6c6';
          g.fillRect(-10, -2.6, 20, 5.2);
          g.restore();
        }
        brush(g, [[96, 196], [90, 206], [92, 214]], [1, 3, 1], '#5c1c1a');
      }
    })
  };

  LOOKS.usher = {
    name: 'Usher', accent: '#d0342c',
    tones: [{ skin: '#e2cab8', hair: '#3a2417' }, { skin: '#c79c7e', hair: '#191517' }, { skin: '#8f6349', hair: '#141113' },
    { skin: '#ead8cb', hair: '#b06a35' }],
    face: c => ({
      eye: { w: 50, h: 46, square: 2.1, iris: '#7f969c', size: 10.5, lash: 5.5, white: '#e8e2d6' }, socket: .5, bag: .55, blush: .22,
      brow: { t: 6.5, w: 44, y: 74, arch: 6, drop: 3, colour: shade(c.hair, -.1) },
      mouth: { w: 26, t: 5.5, y: 200, gap: 9 },
      moods: { calm: { up: .96, low: 0, slant: 0, mouth: { curve: 5, w: 1.05 } }, blink: { mouth: { curve: 5, w: 1.05 } },
      smirk: { up: [.9, .95], mouth: { curve: 9, skew: 3, w: 1.3 } }, focus: { up: .8, low: .1 }, angry: { up: .92, slant: 9 } },
      over(g) { dotsOn(g, '#8a4a30', .5, 26, [76, 150, 180, 172], 1.9); }
    })
  };

  LOOKS.mime = {
    name: 'Mime', accent: '#ece8dd',
    tones: [{ skin: '#e4dfd4', hair: '#1a1719' }, { skin: '#dcd8d0', hair: '#5a3a28' }, { skin: '#e8e2d2', hair: '#8f8a84' },
    { skin: '#dfdbd6', hair: '#8c4a2a' }],
    face: c => ({
      eye: { w: 52, h: 38, iris: '#2f2a28', lash: 7, size: 13, white: '#efece4' }, socket: .3, bag: .2, blush: 0, nose: 'soft',
      brow: { t: 6, w: 42, y: 66, arch: 11, drop: 0, colour: '#171315' },
      mouth: { w: 32, t: 5, y: 202, lip: '#1f181a', lipT: 6.5 },
      moods: { calm: { slant: -4, mouth: { curve: -7 } }, blink: { mouth: { curve: -7 } }, smirk: { mouth: { curve: 6 } } },
      before(g) {
        for (const x of [78, 178]) {
          g.fillStyle = '#171315';
          g.beginPath();
          trace(g, [[x, 84], [x + 7, 122], [x, 176], [x - 7, 122]]);
          g.closePath();
          g.fill();
        }
      },
      over(g) {
        crack(g, [[206, 0], [196, 26], [208, 48]], 1.8, 'rgba(70,58,54,.8)');
        crack(g, [[20, 214], [44, 204], [52, 226]], 1.8, 'rgba(70,58,54,.8)');
        crack(g, [[226, 180], [212, 196], [222, 220], [208, 236]], 1.6, 'rgba(70,58,54,.7)');
      }
    })
  };

  LOOKS.pilot = {
    name: 'Pilot', accent: '#d8c24a',
    tones: [{ skin: '#b27c5a', hair: '#7a3f1f' }, { skin: '#d2a78c', hair: '#c29a55' }, { skin: '#76503a', hair: '#1a1517' },
    { skin: '#c4906e', hair: '#2a2022' }],
    face: c => ({
      eye: { w: 52, h: 36, x: 50, y: 124, iris: '#4f6a4a', lash: 6.5, lashes: 1 }, socket: .4, bag: .3, blush: .24,
      brow: { t: 10, w: 54, y: 95, arch: 3, drop: 1, colour: shade(c.hair, -.3) },
      mouth: { w: 34, t: 6, y: 206, lip: blend(c.skin, '#8c2f30', .45), lipT: 5 },
      moods: { calm: { slant: 3, mouth: { curve: -1, skew: 3 } }, blink: { mouth: { curve: -1, skew: 3 } },
      scared: { lift: -4, tall: 1.15 },
      shout: { lift: -5 } },
      under(g) { dotsOn(g, '#6a3520', .45, 22, [92, 156, 170, 176], 1.7); },
      over(g) {
        scar(g, [[150, 186], [146, 200], [150, 220]], 4, '#a5544a', 0);
        for (const x of [78, 178]) {
          g.save();
          g.beginPath();
          g.ellipse(x, 122, 40, 35, 0, 0, 7);
          g.clip();
          g.fillStyle = 'rgba(214,150,60,.12)';
          g.fillRect(x - 44, 80, 88, 90);
          g.fillStyle = 'rgba(255,248,226,.16)';
          g.beginPath();
          trace(g, [[x - 32, 146], [x - 4, 88], [x + 8, 88], [x - 18, 156]]);
          g.fill();
          g.restore();
        }
      }
    })
  };

  LOOKS.widow = {
    name: 'Widow', accent: '#b0476a',
    tones: [{ skin: '#d3c5c1', hair: '#1a1518' }, { skin: '#b89c91', hair: '#6d6870' }, { skin: '#7c5c50', hair: '#141114' },
    { skin: '#e0d5d2', hair: '#5a2a24' }],
    face: c => ({
      eye: { w: 56, h: 34, iris: '#5d4c58', lash: 8, lashes: 3, flick: -4, size: 12.5 }, socket: .2, bag: .4, blush: .05, hollow: .3,
      brow: { t: 6.5, w: 58, y: 80, arch: 9, drop: 2, colour: '#1d1518' },
      mouth: { w: 30, t: 4.5, y: 204, lip: '#7d2743', lipT: 7 },
      moods: { calm: { up: .58, slant: -1, mouth: { curve: -3 } }, blink: { mouth: { curve: -3 } } },
      under(g) { for (const x of [78, 178]) { blob(g, x, 116, 48, 32, '#2a1a28', .62); blob(g, x, 104, 40, 18, '#3a2036', .4); } },
      over(g) {
        for (const [x, l, k] of [[70, 74, 1], [88, 40, .8], [184, 58, 1], [168, 28, .7]])
          brush(g, [[x, 138], [x - 2, 138 + l * .5], [x + 1, 138 + l]], [3, 2.6, .6], 'rgba(24,14,22,' + .62 * k + ')');
        g.fillStyle = '#2a1618'; g.beginPath(); g.arc(166, 186, 3, 0, 7); g.fill();
      }
    })
  };

  LOOKS.dealer = {
    name: 'Dealer', accent: '#35b36b',
    tones: [{ skin: '#bfa894', hair: '#8b8782' }, { skin: '#a98d77', hair: '#c9c4ba' }, { skin: '#7d5d49', hair: '#a5a099' },
    { skin: '#cdbcab', hair: '#5e5a58' }],
    face: c => ({
      eye: { w: 58, h: 31, iris: '#7f9aa0', lash: 7.5, size: 11 }, socket: .75, bag: .85, blush: 0, hollow: .75, nose: 'long',
      brow: { t: 11, w: 64, y: 88, arch: -1, drop: -5, slope: -4, bush: 8, colour: shade(c.hair, -.66) },
      mouth: { w: 46, t: 6.5, y: 208 },
      each: [{}, { eye: { iris: '#b9c0bb', size: 11 } }],
      moods: { calm: { up: .6, slant: 5, mouth: { curve: -9 } }, blink: { mouth: { curve: -9 } },
      smirk: { lift: [1, -4], mouth: { curve: -5, skew: 5, x: 2 } }, scared: { iris: .7, up: 1.08, tall: 1.1 } },
      under(g) {
        const d = 'rgba(60,34,28,.42)';
        for (const [y, w] of [[42, 70], [56, 82], [69, 60]]) brush(g, [[128 - w, y + 3], [128, y - 2], [128 + w, y + 3]], [.6, 2.8, .6], d);
        for (const s of [-1, 1]) brush(g, [[128 + s * 28, 160], [128 + s * 48, 180], [128 + s * 58, 214]], [1, 4, 1], d);
      },
      over(g) {
        scar(g, [[186, 60], [182, 92], [178, 120], [184, 160], [180, 188]], 4.5, '#7a4038', 0);
        ramp(g, 0, 0, 0, 112, 256, 164, [[0, '#1f8f55', .46], [.5, '#1f8f55', .24], [1, '#1f8f55', 0]]);
      }
    })
  };

  LOOKS.crate = {
    name: 'Crate', accent: '#b88a57',
    tones: [{ skin: '#ad8558', hair: '#1b1512' }, { skin: '#9a7a54', hair: '#1b1512' }, { skin: '#b9966b', hair: '#1b1512' },
    { skin: '#8f8468', hair: '#1b1512' }],
    face: c => ({
      line: '#17110d', lid: '#0d0908', shutInk: '#b7a88c', crease: 0, nose: 'none', bag: 0, blush: 0, frown: 0,
      base: paintBox,
      eye: { x: 54, y: 108, w: 46, h: 30, iris: '#3a2c20', size: 10.5, lash: 4, under: 0, white: '#e2dccd' },
      brow: { t: 0 },
      mouth: { w: 56, t: 9, y: 196, marker: 1 },
      moods: {
        calm: { up: .7, slant: 0, mouth: { curve: -6, w: 1 } }, blink: { mouth: { curve: -6, w: 1 } },
        smirk: { sweat: 0, mouth: { curve: 14, skew: 6, w: 1 } }, focus: { mouth: { w: .8, curve: 0, press: 0 } },
        scared: { sweat: 0 }, pain: { sweat: 0 }, dead: { mouth: { open: 0, wave: 5, w: .9 } }
      },
      before(g, name) {
        const r = dice(19), big = name === 'scared' || name === 'shout' ? 1.14 : 1;
        for (const s of [-1, 1]) {
          const x = 128 + s * 54, w = 33 * big, h = 24 * big,
            q = [[-w, -h], [w * .2, -h - 3], [w, -h + 2], [w + 2, h * .2], [w - 1, h], [-w * .3, h + 2],
            [-w - 1, h - 2]].map(p => [x + p[0] + r.span(-2, 2), 108 + p[1] + r.span(-2, 2)]);
          g.fillStyle = '#d8b487';
          g.beginPath();
          trace(g, q.map(p => [p[0] + (p[0] - x) * .09, p[1] + 2 + (p[1] - 108) * .1]));
          g.closePath();
          g.fill();
          g.fillStyle = '#0d0908'; g.beginPath(); trace(g, q); g.closePath(); g.fill();
        }
      }
    })
  };
  function paintBox(colour) {
    return canvas(CELL, CELL, (g, w, h) => {
      g.fillStyle = colour; g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 5) { g.fillStyle = x % 10 ? 'rgba(255,232,196,.07)' : 'rgba(40,20,8,.09)'; g.fillRect(x, 0, 2.5, h); }
      lay(g, w, h, 'stain', .5);
      blob(g, 40, 236, 70, 50, '#2c1a0e', .35); blob(g, 226, 26, 60, 40, '#2c1a0e', .28);
      ramp(g, 0, 0, 0, h, w, h, [[0, '#ffeccb', .12], [.5, '#ffeccb', 0], [1, '#1a0d06', .28]]);
      brush(g, [[14, 60], [30, 52], [50, 34]], [.6, 2, .6], 'rgba(50,28,14,.5)');
      brush(g, [[214, 226], [232, 206], [250, 200]], [.6, 2.4, .6], 'rgba(50,28,14,.5)');
      g.fillStyle = 'rgba(226,206,160,.5)';
      g.fillRect(0, 0, w, 26);
      g.fillStyle = 'rgba(255,250,230,.2)';
      g.fillRect(0, 3, w, 5);
      g.fillStyle = 'rgba(60,34,14,.35)';
      g.fillRect(0, 25, w, 2);
      g.strokeStyle = 'rgba(26,16,12,.55)'; g.lineWidth = 3.4; g.lineCap = 'butt';
      for (const x of [214, 234]) {
        g.beginPath();
        g.moveTo(x, 246);
        g.lineTo(x, 216);
        g.moveTo(x - 7, 226);
        g.lineTo(x, 214);
        g.lineTo(x + 7, 226);
        g.stroke();
      }
    });
  }

  LOOKS.rabbit = {
    name: 'Rabbit', accent: '#d98c94',
    tones: [{ skin: '#c39a80', mask: '#d6cdbd', hair: '#2a2122' }, { skin: '#a8785a', mask: '#c9c4bd', hair: '#6a4028' },
    { skin: '#704b38', mask: '#ddd0b4', hair: '#141214' }, { skin: '#d3b19c', mask: '#b9b3aa', hair: '#8c8478' }],
    face: c => ({
      lid: '#120c0c', shutInk: '#b7a894', crease: 0, nose: 'none', bag: 0, blush: 0, frown: 0, stubble: 0,
      base: skin => paintRabbit(skin, c),
      eye: { x: 52, y: 106, w: 44, h: 32, iris: '#6a2a22', size: 11, lash: 5, under: 0, white: '#e6ddcc' },
      brow: { t: 0 },
      mouth: { w: 36, t: 7, y: 216, gap: 10 },
      moods: { calm: { up: .74, mouth: { curve: -2, w: .9 } }, smirk: { sweat: 0, mouth: { open: 9, teeth: 'grit', square: 2.2 } },
      scared: { sweat: 0 }, pain: { sweat: 0 }, shout: { mouth: { open: 40, y: 0 } } },
      before(g) {
        for (const s of [-1, 1]) {
          const x = 128 + s * 52;
          g.fillStyle = 'rgba(70,52,46,.5)'; g.beginPath(); g.ellipse(x, 107, 37, 32, s * .15, 0, 7); g.fill();
          g.fillStyle = '#120c0c'; g.beginPath(); g.ellipse(x, 106, 32, 27, s * .15, 0, 7); g.fill();
        }
      }
    })
  };
  function paintRabbit(skin, c) {
    const real = faceBase(wholeFace({ nose: 'none', stubble: .6, bag: 0, brow: { colour: c.hair } }), skin);
    const edge = [[0, 204], [22, 192], [48, 186], [66, 172], [92, 180], [128, 174], [158, 182], [176, 176], [204, 192], [228, 190],
      [256, 204]];
    return canvas(CELL, CELL, (g, w, h) => {
      g.drawImage(real, 0, 0);
      soft(g, edge.map(p => [p[0], p[1] + 7]), 16, '#140808', .7);
      g.save();
      g.beginPath(); trace(g, [[0, 0], ...edge, [256, 0]].filter(Boolean)); g.closePath(); g.clip();
      g.fillStyle = c.mask;
      g.fillRect(0, 0, w, h);
      lay(g, w, h, 'stain', .3);
      calmEdges(g, w, h, c.mask, .16);
      dotsOn(g, '#5a4a40', .35, 90, [0, 0, 256, 200], 1.6);
      blob(g, 128, 70, 100, 60, '#ffffff', .16); blob(g, 128, 150, 60, 40, '#ffffff', .22);
      for (const s of [-1, 1]) {
        blob(g, 128 + s * 86, 158, 34, 22, '#d98c94', .5);
        for (let i = 0; i < 3; i++) dotsOn(g, '#3a2a28', .8, 1,
          [128 + s * (34 + i * 11), 152 + i % 2 * 9, 129 + s * (34 + i * 11), 153 + i % 2 * 9], 2.4);
      }
      g.fillStyle = '#c9737c'; g.beginPath(); trace(g, [[112, 138], [128, 134], [144, 138], [128, 154]]); g.closePath(); g.fill();
      brush(g, [[128, 152], [128, 164], [127, 178]], [2, 3.6, 2], '#3a2624');
      crack(g, [[150, 0], [160, 30], [148, 58], [166, 82]], 2.4, '#3a2c28');
      crack(g, [[160, 30], [186, 38], [204, 62]], 1.8, '#3a2c28');
      crack(g, [[40, 188], [30, 158], [44, 140]], 2.2, '#3a2c28');
      crack(g, [[212, 190], [222, 164], [214, 142]], 1.8, '#3a2c28');
      g.restore();
      g.strokeStyle = shade(c.mask, .35); g.lineWidth = 3; g.lineJoin = 'miter'; g.beginPath(); trace(g, edge); g.stroke();
      g.strokeStyle = 'rgba(40,24,20,.75)'; g.lineWidth = 1.6; g.beginPath(); trace(g, edge.map(p => [p[0], p[1] + 2.6])); g.stroke();
    });
  }

  const TONES = {                     // cloth colours for the four tones of each look
    you: [{ top: '#74767a', low: '#2f3440' }, { top: '#5d6354', low: '#38332e' }, { top: '#7d5f4d', low: '#2b2c33' },
    { top: '#4d5868', low: '#3a3a3c' }],
    banker: [{ top: '#3a3533', vest: '#5d4a2c', low: '#2f2c2d', hat: '#2b2624' },
    { top: '#2f3a3f', vest: '#6a3a30', low: '#2a3034', hat: '#23292c' },
    { top: '#4a3d2f', vest: '#3f4a38', low: '#3b3229', hat: '#3f3024' },
    { top: '#45454c', vest: '#4a3a4c', low: '#35353b', hat: '#3a3a42' }],
    butcher: [{ top: '#4c5a48', apron: '#c9c0ac', low: '#34342f' }, { top: '#5b4a52', apron: '#b7b3a8', low: '#2e2f38' },
    { top: '#3f5363', apron: '#c4b59a', low: '#383430' }, { top: '#6a5a44', apron: '#bdb9b2', low: '#2c2d2c' }],
    nurse: [{ top: '#5f7f7a', dress: '#cfcabd', low: '#b9b2a4' }, { top: '#7b6272', dress: '#c6c3bb', low: '#aaa59b' },
    { top: '#8a7a4e', dress: '#d0c8b4', low: '#b3ab99' }, { top: '#58677e', dress: '#c9c7c4', low: '#a9a8a4' }],
    mechanic: [{ top: '#968d78', over: '#3b4a58', cap: '#a65a2b', low: '#3b4a58' },
    { top: '#7c4a3c', over: '#5b5a44', cap: '#4d5a4a', low: '#5b5a44' },
    { top: '#8b8f8c', over: '#5a4636', cap: '#a8862f', low: '#5a4636' },
    { top: '#5a6470', over: '#6d5a48', cap: '#8a3a30', low: '#6d5a48' }],
    magician: [{ top: '#28252d', satin: '#5d3a72', vest: '#4a3358', low: '#25232a' },
    { top: '#2b2f3a', satin: '#74303f', vest: '#5a2c36', low: '#282b34' },
    { top: '#33282a', satin: '#2f6a68', vest: '#2c4c4a', low: '#2c2426' },
    { top: '#3a3630', satin: '#8a6a2c', vest: '#5a4826', low: '#312e2a' }],
    crate: [{ top: '#6b5a3c', low: '#38342f' }, { top: '#4f5a5c', low: '#35302c' }, { top: '#74463a', low: '#2f3236' },
    { top: '#4c5640', low: '#3c352c' }],
    boxer: [{ top: '#b9b2a2', trunks: '#365a80', low: '#365a80' }, { top: '#4a4d52', trunks: '#a43a32', low: '#a43a32' },
    { top: '#8f3f36', trunks: '#c9b05a', low: '#c9b05a' }, { top: '#d0cbbd', trunks: '#3f6a4c', low: '#3f6a4c' }],
    usher: [{ top: '#8a2b27', low: '#2a2628', hat: '#9c2f29' }, { top: '#2f5a63', low: '#26282c', hat: '#356670' },
    { top: '#6a2c4a', low: '#28242a', hat: '#7a3355' }, { top: '#3d5a38', low: '#2a2a26', hat: '#47683f' }],
    mime: [{ stripe: '#1f1c20', top: '#dcd7ca', low: '#232126' }, { stripe: '#2b3c58', top: '#d6d2c8', low: '#26262a' },
    { stripe: '#6a2a2c', top: '#d9d0bd', low: '#2a2325' }, { stripe: '#33523f', top: '#d3d0c4', low: '#22262a' }],
    pilot: [{ top: '#5e3f2a', fur: '#cdbd9c', cap: '#4d3322', scarf: '#b89c3a', low: '#524c3a' },
    { top: '#3f3a36', fur: '#a89a84', cap: '#35302c', scarf: '#a9433a', low: '#4a4c44' },
    { top: '#6e5638', fur: '#d8cdb6', cap: '#5c4529', scarf: '#5f8a8a', low: '#3f4438' },
    { top: '#4a4f3c', fur: '#8f7f66', cap: '#3f4433', scarf: '#c7c0ae', low: '#5a4c3a' }],
    widow: [{ top: '#2b262d', trim: '#4a3f4c', low: '#262228', rose: '#8f3352' },
    { top: '#2e2a3c', trim: '#4f4a66', low: '#282534', rose: '#5a4a8c' },
    { top: '#3a2329', trim: '#623c46', low: '#321f24', rose: '#b8863a' },
    { top: '#26302f', trim: '#43544f', low: '#212928', rose: '#b9b0a4' }],
    rabbit: [{ top: '#5f4a38', vest: '#8a7a58', bow: '#b56a74', low: '#4a3b30' },
    { top: '#444c56', vest: '#6a5a4a', bow: '#a8893f', low: '#383f48' },
    { top: '#55503a', vest: '#7a4a40', bow: '#5a8a86', low: '#45412f' },
    { top: '#5c3f45', vest: '#8a8578', bow: '#6f8a4c', low: '#4b3439' }],
    dealer: [{ top: '#d3cfc2', vest: '#25242a', low: '#232228' }, { top: '#c2c7c9', vest: '#3b2226', low: '#242226' },
    { top: '#d6cbb0', vest: '#1f2c2a', low: '#1f2524' }, { top: '#b9b4ac', vest: '#30303c', low: '#26262e' }]
  };
  for (const id of Object.keys(TONES)) TONES[id].forEach((c, i) => Object.assign(LOOKS[id].tones[i], c));

  // --- you: a hoodie that has seen worse days ---
  LOOKS.you.dress = k => {
    const c = k.c, top = c.top, r = k.dice, H = k.hat;
    k.coat(top, 'weave', (g, w, h) => {
      fold(g, [[30, 40], [70, 96], [60, 150]], 13, .6); fold(g, [[226, 40], [190, 90], [200, 146]], 13, .6);
      g.fillStyle = shade(top, -.16); g.beginPath(); trace(g, [[62, 172], [194, 172], [222, 226], [34, 226]]); g.closePath(); g.fill();
      stitch(g, [[62, 176], [194, 176]], '#e8e2d4', .5);
      stitch(g, [[62, 172], [34, 226]], '#e8e2d4', .5);
      stitch(g, [[194, 172], [222, 226]], '#e8e2d4', .5);
      fold(g, [[90, 200], [128, 206], [170, 198]], 8, .5);
      ribs(g, 0, 230, w, 26, shade(top, -.3));
    });
    k.sleeves(top, 'weave', { cuff: shade(top, -.34) });
    k.legs(c.low, 'twill', '#4a4644');
    k.paint('clothA', (g, w, h) => cloth(g, w, h, shade(top, -.06), 'weave', .5));
    k.torso.add(block(.36, .15, .15, { r: .065, n: 3 }), { at: [0, .565, -.115], on: 'clothA' });
    both(s => k.torso.add(sweep([[s * .12, .60, -.12], [s * .19, .605, -.02], [s * .155, .575, .10], [s * .035, .505, .165]],
      { w: v => mix(.12, .07, v), t: v => mix(.075, .035, v), look: [0, 1, .4], around: 8, steps: 4 }), { on: 'clothA', tint: '#dcdcdc' }));
    k.torso.add(block(.2, .05, .06, { r: .02 }), { at: [0, .555, .115], on: 'plain', tint: '#2a282b' });
    both(s => {
      const l = s > 0 ? .17 : .14;
      k.torso.add(sweep([[s * .05, .515, .172], [s * .058, .515 - l * .5, .176], [s * .052, .515 - l, .168]],
        { w: .012, t: .012, around: 5, steps: 2 }), { on: 'plain', tint: '#cfc8b8' });
      k.torso.add(block(.015, .03, .015, { r: .004 }), { at: [s * .052, .515 - l - .012, .167], on: 'metal', gloss: .8 });
    });
    hairCap(H, { low: -.10, side: -.02, top: .028 });
    fringe(H, r, { n: 9, low: .078, ragged: .04, push: .075, w: .07 });
    for (let i = 0; i < 14; i++) {                          // tufts that stand up
      const a = i / 14 * 6.28 + r.span(-.2, .2), q = i % 2 ? .13 : .07, x = Math.cos(a) * q, z = Math.sin(a) * q - .01;
      lock(H, [x * .7, .175, z * .7], [x * 1.15, .225, z * 1.15], [x * 1.5 + r.span(-.02, .02), .235 + r.span(-.005, .025), z * 1.5 + .015],
        .095, .055, { look: [x, 1, z], u: r.span(.2, .8), blunt: 1.2 });
    }
    both(s => sideHair(H, r, s, { n: 6, low: -.035, ragged: .05 }));
    backHair(H, r, { n: 6, low: -.13 });
  };

  // --- banker: bowler, round glasses, waistcoat over a comfortable belly ---
  LOOKS.banker.body = { w: .60, d: .33, chest: { grow: [.93, .9] } };
  LOOKS.banker.dress = k => {
    const c = k.c, r = k.dice, t = k.torso;
    k.coat(c.vest, 'twill', (g, w, h) => {
      for (let x = 6; x < w; x += 13) { g.fillStyle = 'rgba(240,214,160,.12)'; g.fillRect(x, 0, 1.6, h); }
      g.fillStyle = '#d8d2c4'; g.beginPath(); trace(g, [[70, 0], [186, 0], [128, 92]]); g.closePath(); g.fill();
      g.fillStyle = '#6d2c2c'; g.beginPath(); trace(g, [[116, 0], [140, 0], [147, 62], [128, 92], [109, 62]]); g.closePath(); g.fill();
      for (let y = 8; y < 90; y += 11) { g.fillStyle = 'rgba(255,226,180,.3)'; g.fillRect(108, y, 40, 2.2); }
      brush(g, [[128, 90], [130, 170], [128, 250]], [2, 3, 2], 'rgba(8,5,8,.65)');
      for (let i = 0; i < 5; i++) button(g, 121, 108 + i * 29, 5.4, '#c39a4c');
      fold(g, [[40, 170], [90, 186], [126, 180]], 9, .5); fold(g, [[216, 168], [176, 184], [136, 180]], 9, .5);
    });
    k.sleeves(c.top, 'twill', { cuff: '#d8d2c4' });
    k.legs(c.low, 'twill', '#201b1a');
    k.paint('clothA', (g, w, h) => cloth(g, w, h, c.top, 'twill', .45));
    k.paint('clothB', (g, w, h) => cloth(g, w, h, c.hat, null, .5));
    both(s => t.add(block(.155, .55, .03, { r: .012, grow: [1.1, 1] }),
      { at: [s * .222, .276, .163], turn: [-.03, s * .12, s * -.02], on: 'clothA' }));
    lapels(k, 'clothA', '#e2dcd6', { low: .25, z: .185, w: .085 });
    shirtCollar(k, 'plain', '#ddd7c9');
    t.add(block(.05, .042, .03, { r: .014 }), { at: [0, .523, .16], on: 'plain', tint: '#7a3432' });
    t.add(sweep([[-.012, .235, .172], [-.05, .182, .179], [-.09, .178, .180], [-.128, .222, .180]],
      { w: .010, t: .008, around: 5, steps: 4 }), { on: 'metal', gloss: .9 });
    t.add(block(.05, .02, .012, { r: .004 }), { at: [.215, .455, .187], turn: [0, 0, .12], on: 'plain', tint: '#d9d2c2' });
    bowler(k, 'clothB', c.hat);
    const h = k.head;
    hairCap(h, { low: -.10, side: -.045, top: .004, grow: .016 });
    both(s => {
      for (let i = 0; i < 4; i++) lock(h, [s * .182, .08, .11 - i * .05], [s * .205, .02, .11 - i * .05],
        [s * .192, -.07 + r.span(-.01, .02), .10 - i * .05], .068, .034, { look: [s, 0, .1], u: r.span(.2, .8), blunt: 3 });
    });
    both(s => lock(h, [s * .002, -.082, .182], [s * .05, -.078, .207], [s * .102, -.112, .186], .046, .036,
      { look: [0, .1, 1], u: .5, blunt: 1.7 }));
    both(s => lock(h, [s * .075, -.10, .186], [s * .105, -.108, .184], [s * .118, -.078, .176], .024, .02,
      { look: [0, .1, 1], u: .4, blunt: 1.4 }));
    glasses(h, { frame: '#d8b25e', w: .108, h: .1, gap: .0665, y: 0 });
  };

  // --- butcher: bald and wide, apron with old stains, a rag on the shoulder ---
  LOOKS.butcher.body = { w: .66, d: .36, arm: 1.12, noNeck: true, head: { w: .375, h: .35, d: .355, r: .08, t: .05, b: .04 } };
  LOOKS.butcher.dress = k => {
    const c = k.c, t = k.torso, h = k.head, r = k.dice;
    k.coat(c.top, 'twill', (g, w, h2) => {
      fold(g, [[20, 40], [60, 80], [46, 130]], 13, .6);
      fold(g, [[236, 40], [196, 80], [210, 130]], 13, .6);
      g.fillStyle = blend(c.skin, '#2a0c0a', .3);
      g.beginPath();
      trace(g, [[92, 0], [164, 0], [128, 46]]);
      g.closePath();
      g.fill();
    });
    k.sleeves(c.top, 'twill', { until: .5, skin(g, w, h2, name) { hairyArm(g, w, h2, c.hair); if (name !== 'armB') tattoo(g, 56, 182); } });
    k.legs(c.low, 'twill', '#2b2826');
    k.paint('clothA', (g, w, h2) => cloth(g, w, h2, shade(c.top, .06), 'twill', .5));
    k.paint('clothB', (g, w, h2) => {
      cloth(g, w, h2, '#cbbfa8', 'weave', .6);
      for (let y = 10; y < h2; y += 26) { g.fillStyle = 'rgba(150,44,36,.75)'; g.fillRect(0, y, w, 8); }
    });
    k.paint('deco', (g, w, h2) => apron(g, w, h2, c.apron, r));
    t.add(block(.4, .09, .27, { r: .1, t: .055, b: 0, half: 2 }), { at: [0, .585, -.012], on: 'skin', tint: '#dccfca' });
    t.add(block(.44, .47, .026, { r: .02, t: .02, b: .006 }),
      { at: [0, .235, .192], on: { front: 'deco', rest: 'plain' }, tint: '#ffffff' });
    t.add(block(.52, .3, .024, { r: .02, t: 0, b: .008 }),
      { at: [0, -.12, .188], on: { front: 'deco', rest: 'plain' }, window: [0, 1, 0, .3], tint: '#e6e0d4' });
    straps(k, 'plain', shade(c.apron, -.12), { x: .165, x0: .185, y0: .45, w: .05, dz: .012 });
    t.add(block(.668, .034, .368, { r: .052, t: .004, b: .004, n: 1 }), { at: [0, .022, 0], on: 'plain', tint: shade(c.apron, -.25) });
    cuffs(k, .055, 'clothA', '#e8e8e8', .03, .03);
    t.add(sweep([[-.23, .30, .212], [-.235, .5, .205], [-.23, .615, .06], [-.225, .6, -.1], [-.22, .4, -.2]],
      { w: .14, t: .02, boxy: true, around: 8, steps: 4, look: [0, .3, 1] }), { on: 'clothB' });
    both(s => h.add(block(.045, .088, .055, { r: .02 }), { at: [s * .195, .0, -.01], turn: [0, s * -.3, 0], on: 'skin', tint: '#f0d8d0' }));
    both(s => h.add(block(.012, .03, .014, { r: .005 }), { at: [s * .212, -.05, .0], on: 'metal', gloss: .9 }));
  };

  // --- nurse: old cap, cardigan, no sleep ---
  LOOKS.nurse.body = { w: .51, d: .275, arm: .93 };
  LOOKS.nurse.dress = k => {
    const c = k.c, t = k.torso, h = k.head, r = k.dice;
    k.coat(c.dress, null, (g, w, h2) => {
      brush(g, [[128, 0], [128, 256]], 2, 'rgba(30,24,24,.35)');
      for (let i = 0; i < 6; i++) button(g, 128, 58 + i * 34, 5, '#8fc0ae');
      for (const s of [-1, 1]) {
        g.save();
        g.translate(128, 0);
        g.scale(s, 1);
        g.fillStyle = c.top;
        g.beginPath();
        trace(g, [[30, 0], [140, 0], [140, 256], [52, 256], [46, 130]]);
        g.closePath();
        g.fill();
        g.clip();
        lay(g, w, h2, 'knit', .8);
        g.restore();
      }
      edges(g, w, h2, .3); fold(g, [[20, 60], [50, 110], [40, 170]], 12, .5); fold(g, [[236, 60], [206, 110], [216, 170]], 12, .5);
    }, (g, w, h2) => cloth(g, w, h2, c.top, 'knit'));
    k.paint('side', (g, w, h2) => cloth(g, w, h2, shade(c.top, -.1), 'knit'));
    k.sleeves(c.top, 'knit', { cuff: shade(c.top, -.22) });
    k.legs(c.low, null, '#d3cdbf');
    k.paint('clothA', (g, w, h2) => cloth(g, w, h2, c.top, 'knit', .45));
    k.paint('clothB', (g, w, h2) => { cloth(g, w, h2, '#d9d5c8', null, .5); });
    both(s => t.add(sweep([[s * .06, .575, .10], [s * .072, .5, .147], [s * .098, .27, .15], [s * .108, .02, .148]],
      { w: .038, t: .026, boxy: true, around: 8 }), { on: 'clothA', tint: '#d0d0d0', window: [0, .3, 0, 1] }));
    both(s => t.add(block(.1, .062, .022, { r: .01, grow: [.75, 1] }),
      { at: [s * .056, .535, .143], turn: [-.2, 0, s * -.35], on: 'clothB' }));
    t.add(block(.19, .05, .18, { r: .06, t: .02, b: 0 }), { at: [0, .568, -.01], on: 'clothB' });
    t.add(plate(.024, .014), { at: [-.155, .37, .15], turn: [PI / 2, 0, 0], on: 'metal', gloss: .9 });
    t.add(plate(.018, .002), { at: [-.155, .37, .164], turn: [PI / 2, 0, 0], on: 'plain', tint: '#efe9da' });
    t.add(block(.012, .05, .008, { r: .003 }), { at: [-.155, .415, .15], on: 'plain', tint: '#8fc0ae' });
    hairCap(h, { low: -.13, side: -.08, top: .024, grow: .02 });
    both(s => {
      lock(h, [s * .01, .178, .14], [s * .10, .165, .212], [s * .180, .02, .176], .10, .036, { look: [0, .3, 1], u: .4, blunt: 3 });
      lock(h, [s * .03, .18, .08], [s * .17, .18, .14], [s * .206, .04, .11], .11, .042, { look: [s * .6, .6, .5], u: .6, blunt: 3 });
      lock(h, [s * .185, .10, .13], [s * .212, .0, .15], [s * .182, -.145, .145], .075, .036, { look: [s, 0, .5], u: .3 });
      lock(h, [s * .19, .10, .05], [s * .216, -.03, .06], [s * .195, -.16, .07], .085, .038, { look: [s, 0, .1], u: .7 });
      lock(h, [s * .06, .17, .16], [s * .10, .11, .20], [s * .085, .075, .19], .022, .014, { u: .5 });
    });
    h.add(ball(.085, { half: 2, n: 5, tall: .9 }), { at: [0, .05, -.215], on: 'hair' });
    backHair(h, r, { n: 5, low: -.12 });
    const cap = k.hat, tilt = [-.16, 0, .06];
    cap.add(block(.30, .115, .15, { r: .03, t: .012, b: .01, grow: [1.2, .8] }), { at: [.008, .252, .055], turn: tilt, on: 'clothB' });
    cap.add(block(.315, .055, .165, { r: .03, t: .006, b: .008, grow: [1.08, .96] }),
      { at: [.008, .222, .064], turn: tilt, on: 'clothB', tint: '#f2efe8' });
    cap.add(block(.319, .013, .169, { r: .03, t: .002, b: .002, grow: [1.02, 1] }),
      { at: [.008, .231, .063], turn: tilt, on: 'plain', tint: '#5f9c88' });
  };

  // --- mechanic: cap, goggles, overalls, oil everywhere ---
  LOOKS.mechanic.body = { handTint: '#b9aca4' };
  LOOKS.mechanic.dress = k => {
    const c = k.c, t = k.torso, h = k.head, r = k.dice, oil = '#14100e';
    k.coat(c.top, 'weave', (g, w, h2) => {
      fold(g, [[14, 60], [40, 100], [30, 160]], 12, .6);
      fold(g, [[242, 60], [216, 100], [226, 160]], 12, .6);
      g.fillStyle = blend(c.skin, '#2a0c0a', .35);
      g.beginPath();
      g.ellipse(128, 0, 44, 26, 0, 0, 7);
      g.fill();
      g.strokeStyle = shade(c.top, -.35);
      g.lineWidth = 7;
      g.stroke();
      smudge(g, 60, 90, 50, 22, .6, oil, .4);
    });
    k.sleeves(c.top, 'weave', { until: .47, skin(g, w, h2) {
      smudge(g, 40, 170, 60, 24, 1.1, oil, .55);
      smudge(g, 84, 214, 44, 16, .3, oil, .5);
      smudge(g, 60, 140, 30, 12, 0, oil, .3);
    }, extra(g) { smudge(g, 70, 40, 46, 20, .5, oil, .35); } });
    k.paint('hand', (g, w, h2) => { smudge(g, 30, 30, 60, 26, .4, oil, .6); smudge(g, 66, 70, 50, 20, -.3, oil, .55); });
    k.legs(c.low, 'twill', '#33291f');
    k.paint('clothA', (g, w, h2) => cloth(g, w, h2, c.over, 'twill', .6));
    k.paint('clothB', (g, w, h2) => { cloth(g, w, h2, c.cap, 'twill', .7); smudge(g, 90, 40, 50, 20, .3, oil, .4); });
    k.paint('deco', (g, w, h2) => overalls(g, w, h2, c.over, r));
    t.add(block(.39, .36, .024, { r: .022, t: .016, b: 0 }), { at: [0, .255, .160], on: { front: 'deco', rest: 'clothA' } });
    t.add(block(.575, .15, .315, { r: .05, t: .012, b: .01 }), { at: [0, .07, 0], on: 'clothA' });
    straps(k, 'clothA', '#d8d8d8', { x: .155, x0: .150, y0: .40, w: .058, dz: .018 });
    both(s => {
      t.add(hoop(.062, .045, .01, .011), { at: [s * .150, .415, .186], on: 'metal', tint: '#b9b2a6', gloss: .9 });
      buttons(t, [[s * .150, .385, .178]], .017, '#d0b27a');
    });
    t.add(block(.02, .13, .014, { r: .005 }), { at: [.07, .415, .180], turn: [0, 0, -.1], on: 'shiny', gloss: .9 });
    t.add(hoop(.05, .04, .016, .014), { at: [.077, .487, .181], turn: [0, 0, -.1], on: 'shiny', gloss: .9 });
    cuffs(k, .05, 'plain', shade(c.top, -.1), .045, .026);
    hairCap(h, { low: -.11, side: -.04, top: .004, grow: .015 });
    both(s => sideHair(h, r, s, { n: 4, low: -.04, ragged: .03, top: .09, w: .06 }));
    backHair(h, r, { n: 5, low: -.13 });
    const H = k.hat, cap = turned([[.200, .06], [.206, .10], [.207, .15], [.196, .20], [.168, .236], [.11, .256], [0, .263]],
      { round: .62, deep: .98, half: 3, lids: false });
    H.add(cap, { at: [0, .012, -.004], turn: [-.05, 0, 0], on: { rest: 'clothB' }, reach: { b: [-.1, .3] } });
    H.add(ball(.016), { at: [0, .262, -.02], on: 'clothB' });
    H.add(warp(block(.31, .020, .13, { r: .06, t: .008, b: .008, half: 3 }), (x, y, z) => [x, y - x * x * 1.3, z]),
      { at: [0, .108, .208], turn: [.22, 0, 0], on: 'clothB', tint: '#c4bcb4' });
    band(H, .42, .04, .413, .170, { on: 'plain', tint: '#2c2624', r: .13 });
    goggles(H, { at: [0, .172, .212], frame: '#8f8a80', glass: '#c9b48a', w: .118, h: .094, gap: .068, tilt: -.14, wrap: .16 });
  };

  // --- magician: top hat, white gloves, a grin that is a little too wide ---
  LOOKS.magician.body = { w: .54, d: .28 };
  LOOKS.magician.dress = k => {
    const c = k.c, t = k.torso, h = k.head, r = k.dice;
    k.coat(c.vest, null, (g, w, h2) => {
      for (let y = 0; y < h2; y += 18) for (let x = (y / 18 % 2) * 9; x < w; x += 18) {
        g.fillStyle = 'rgba(255,230,255,.09)';
        g.beginPath();
        trace(g, [[x, y - 5], [x + 4, y], [x, y + 5], [x - 4, y]]);
        g.fill();
      }
      g.fillStyle = '#dcd6ca'; g.beginPath(); trace(g, [[66, 0], [190, 0], [150, 112], [128, 126], [106, 112]]); g.closePath(); g.fill();
      for (const x of [104, 116, 140, 152])
        brush(g, [[x, 26], [x + (x < 128 ? 4 : -4), 70], [128 + (x - 128) * .5, 116]], [2, 4, 1], 'rgba(90,76,84,.4)');
      for (let i = 0; i < 3; i++) button(g, 128, 46 + i * 26, 4, '#1d1a20');
      for (let i = 0; i < 3; i++) button(g, 128, 146 + i * 32, 5.5, shade(c.satin, .3));
    });
    k.sleeves(c.top, 'weave', { cuff: '#dcd6ca' });
    k.paint('hand', (g, w, h2) => {
      g.fillStyle = '#dedad0';
      g.fillRect(0, 0, w, h2);
      lay(g, w, h2, 'stain', .45);
      for (const x of [32, 48, 64]) brush(g, [[x, 16], [x, 40], [x, 66]], [1, 3.4, 1], 'rgba(40,34,44,.6)');
    });
    k.legs(c.low, 'twill', '#17151a');
    k.paint('clothA', (g, w, h2) => cloth(g, w, h2, c.top, 'weave', .4));
    k.paint('clothB', (g, w, h2) => {
      cloth(g, w, h2, c.satin, null, .5);
      ramp(g, 0, 0, w, 0, w, h2, [[0, '#ffffff', .0], [.4, '#ffffff', .22], [.6, '#ffffff', 0]]);
    });
    both(s => t.add(block(.135, .55, .03, { r: .012, grow: [1.25, 1] }),
      { at: [s * .205, .276, .138], turn: [-.03, s * .12, s * -.015], on: 'clothA' }));
    lapels(k, 'clothB', '#ffffff', { low: .2, z: .163, w: .1, gloss: .5 });
    both(s => t.add(block(.07, .075, .02, { r: .008, grow: [.5, 1] }),
      { at: [s * .055, .575, .118], turn: [-.12, s * .3, s * .42], on: 'plain', tint: '#e4dfd3' }));
    t.add(block(.2, .06, .18, { r: .07, t: .015, b: 0 }), { at: [0, .575, -.01], on: 'plain', tint: '#ded9cd' });
    bowTie(k, 'clothB', '#ffffff', 1.15, .4);
    rose(t, [-.178, .425, .166], .021, '#7a4a94');
    both(s => k.low[s > 0 ? 1 : 0].add(block(.246, .034, .256, { r: .045, t: .012, b: .012, n: 1 }), { at: [0, -.172, 0], on: 'hand' }));
    hairCap(h, { low: -.10, side: -.05, top: .004, grow: .014 });
    both(s => sideHair(h, r, s, { n: 4, low: -.05, ragged: .015, top: .09, w: .07 }));
    backHair(h, r, { n: 5, low: -.12 });
    topHat(k, 'clothA', c.top, 'clothB');
  };

  // --- crate: a cardboard box, a borrowed sweater ---
  LOOKS.crate.body = { headOn: 'hatB', head: { w: .45, h: .42, d: .42, r: .014, t: .014, b: .012 } };
  LOOKS.crate.dress = k => {
    const c = k.c, t = k.torso, h = k.head, r = k.dice;
    k.coat(c.top, 'knit', (g, w, h2) => {
      patch(g, 176, 118, 58, 50, .12, blend(c.top, '#8a5a3a', .55), r);
      g.fillStyle = '#17120f';
      g.beginPath();
      g.ellipse(62, 150, 11, 7, .4, 0, 7);
      g.fill();
      fold(g, [[24, 60], [60, 110], [40, 180]], 13, .6);
      fold(g, [[232, 70], [200, 130], [214, 200]], 12, .5);
      ribs(g, 0, 228, w, 28, shade(c.top, -.25));
    });
    k.sleeves(c.top, 'knit', { cuff: shade(c.top, -.25), extra(g, w, h2, name) {
      if (name === 'armS') patch(g, 58, 128, 50, 44, -.1, blend(c.top, '#54606a', .5), r);
    } });
    k.legs(c.low, 'twill', '#3a2f27');
    k.paint('hand', (g, w, h2) => {
      g.fillStyle = '#5a4a3c';
      g.fillRect(0, 0, w, h2);
      lay(g, w, h2, 'knit', .7);
      lay(g, w, h2, 'stain', .5);
    });
    k.paint('hatB', (g, w, h2) => g.drawImage(paintBox(c.skin), 0, 34, 256, 222, 0, 0, w, h2));
    k.paint('clothA', (g, w, h2) => { cloth(g, w, h2, blend(c.top, '#2a2622', .35), 'knit', .5); });
    k.paint('hatA', (g, w, h2) => boxSide(g, w, h2, c.skin));
    t.add(block(.33, .1, .27, { r: .1, t: .045, b: .03, half: 2 }), { at: [0, .575, 0], on: 'clothA' });
    t.add(block(.29, .06, .24, { r: .09, t: .025, b: .02, half: 2 }), { at: [0, .625, 0], on: 'clothA', tint: '#c9c9c9' });
    const flap = (w, d, at, turn) => k.hat.add(block(w, .008, d, { r: .006, t: .002, b: .002, n: 1 }),
      { at, turn, on: { top: 'hatB', rest: 'hatB' }, tint: '#e9dccb' });
    flap(.44, .20, [0, .252, .285], [-.62, 0, 0]);
    flap(.44, .20, [0, .285, -.245], [.95, 0, 0]);
    flap(.19, .40, [-.285, .278, .0], [0, 0, -.75]);
    flap(.19, .40, [.292, .262, .0], [0, 0, .55]);
    both(s => h.add(block(.004, .30, .36, { r: 0, t: 0, b: 0 }),
      { at: [s * .2255, -.02, 0], on: { left: 'hatA', right: 'hatA', rest: 'hatB' } }));
    h.add(block(.456, .045, .426, { r: .014, t: 0, b: 0, n: 1 }), { at: [0, -.186, 0], on: 'plain', tint: '#c2a878' });
  };
  function boxSide(g, w, h, colour) {
    g.drawImage(paintBox(colour), 0, 40, 256, 180, 0, 0, w, h);
    g.strokeStyle = 'rgba(30,18,12,.7)'; g.lineWidth = 5; g.strokeRect(150, 14, 84, 62);
    g.lineWidth = 6;
    for (const x of [172, 212]) {
      g.beginPath();
      g.moveTo(x, 66);
      g.lineTo(x, 30);
      g.moveTo(x - 10, 42);
      g.lineTo(x, 26);
      g.lineTo(x + 10, 42);
      g.stroke();
    }
    g.fillStyle = 'rgba(30,18,12,.7)'; g.font = '700 38px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText('No. 21', 22, 60);
  }

  // --- boxer: taped hands, one eye shut, blue corner ---
  LOOKS.boxer.body = { w: .60, d: .30, arm: 1.08, noNeck: true, headTop: 'spare', headSides: 'spare', chest: { grow: [1.06, 1.04] } };
  LOOKS.boxer.dress = k => {
    const c = k.c, t = k.torso, h = k.head, deep = blend(c.skin, '#1a0806', .5);
    const muscles = (g, w, h2) => { g.fillStyle = c.skin; g.fillRect(0, 0, w, h2); lay(g, w, h2, 'stain', .3); edges(g, w, h2, .3); };
    k.paint('chest', (g, w, h2) => {
      muscles(g, w, h2);
      soft(g, [[40, 84], [84, 104], [126, 92]], 10, deep, .5); soft(g, [[216, 84], [172, 104], [130, 92]], 10, deep, .5);
      g.save();
      g.beginPath();
      g.moveTo(52, 0);
      g.quadraticCurveTo(56, 66, 14, 104);
      g.lineTo(8, 256);
      g.lineTo(248, 256);
      g.lineTo(242, 104);
      g.quadraticCurveTo(200, 66, 204, 0);
      g.lineTo(166, 0);
      g.quadraticCurveTo(164, 62, 128, 64);
      g.quadraticCurveTo(92, 62, 90, 0);
      g.closePath();
      g.clip();
      cloth(g, w, h2, c.top, 'cord', .7);
      for (const x of [70, 128, 186]) fold(g, [[x, 110], [x + 6, 170], [x - 4, 236]], 9, .4);
      blob(g, 128, 110, 50, 60, '#6b5a3a', .22);
      smudge(g, 176, 176, 50, 22, .8, '#6a2a22', .28);
      g.restore();
      g.strokeStyle = 'rgba(30,18,14,.5)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(52, 0);
      g.quadraticCurveTo(56, 66, 14, 104);
      g.moveTo(242, 104);
      g.quadraticCurveTo(200, 66, 204, 0);
      g.moveTo(166, 0);
      g.quadraticCurveTo(164, 62, 128, 64);
      g.quadraticCurveTo(92, 62, 90, 0);
      g.stroke();
      g.fillStyle = c.trunks; g.fillRect(0, 226, w, 30); g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(0, 226, w, 5);
    });
    k.paint('back', (g, w, h2) => { cloth(g, w, h2, c.top, 'cord', .6); });
    k.paint('side', (g, w, h2) => {
      muscles(g, w, h2);
      g.save();
      g.beginPath();
      g.rect(0, 70, w, h2);
      g.clip();
      cloth(g, w, h2, c.top, 'cord');
      g.restore();
      g.fillStyle = c.trunks;
      g.fillRect(0, 141, w, 20);
    });
    k.sleeves(c.top, null, { until: 0, under: c.skin, skin(g, w, h2, name) {
      armShade(g, w, h2, deep);
      if (name !== 'armB') band2(g, w, 66, '#1b1a20');
      wraps(g, w, h2, 150, name.length * 3 + name.charCodeAt(3));
    } });
    k.paint('hand', (g, w, h2) => wraps(g, w, h2, 0, 5));
    k.legs(c.low, null, '#1f1c1e');
    k.paint('spare', (g, w, h2) => {
      plainSkin(g, w, h2, c.skin);
      ramp(g, 0, 0, 0, h2 * .62, w, h2 * .62, [[0, c.hair, .95], [.55, c.hair, .8], [1, c.hair, 0]]);
      dotsOn(g, c.hair, .35, 160, [0, 0, w, h2 * .6], 1);
    });
    k.paint('clothB', (g, w, h2) => {
      cloth(g, w, h2, '#c9c4b6', 'weave', .6);
      g.fillStyle = '#3f6fa6';
      g.fillRect(0, 12, w, 9);
      g.fillRect(0, 26, w, 4);
      g.fillRect(0, 98, w, 4);
      g.fillRect(0, 106, w, 9);
    });
    t.add(block(.36, .085, .25, { r: .1, t: .05, b: 0, half: 2 }), { at: [0, .58, -.012], on: 'skin', tint: '#d8c6c0' });
    t.add(sweep([[-.115, .30, .175], [-.125, .47, .168], [-.135, .60, .06], [-.08, .63, -.10], [.08, .63, -.10], [.135, .60, .06],
      [.12, .46, .170], [.105, .24, .172]], { w: .085, t: .03, boxy: true, around: 8, steps: 4, look: [0, 1, .6] }), { on: 'clothB' });
    h.add(block(.335, .05, .325, { r: .07, t: .02, b: .012, n: 2, half: 2 }),
      { at: [0, .176, -.006], on: { rest: 'hair' }, reach: { b: [-.1, .1] }, lid: [.2, .7] });
    both(s => h.add(block(.042, .08, .05, { r: .018 }), { at: [s * .186, .0, -.01], turn: [0, s * -.3, 0], on: 'skin', tint: '#e6d2ca' }));
  };

  // --- usher: pillbox hat, brass buttons, a smile that was in the contract ---
  LOOKS.usher.body = { w: .53, d: .28, arm: .96 };
  LOOKS.usher.dress = k => {
    const c = k.c, t = k.torso, h = k.head, r = k.dice, gold = '#c79c46';
    k.coat(c.top, 'twill', (g, w, h2) => {
      for (const s of [-1, 1]) {
        g.save();
        g.translate(128, 0);
        g.scale(s, 1);
        brush(g, [[58, 0], [66, 40], [54, 150], [30, 256]], [5, 5, 5], shade(gold, -.1));
        g.restore();
      }
      brush(g, [[128, 0], [128, 256]], 2.4, 'rgba(10,4,6,.6)');
      for (let i = 0; i < 5; i++) {
        const y = 46 + i * 36, x = 44 - i * 4;
        brush(g, [[128 - x, y], [128, y + 6], [128 + x, y]], 3, shade(gold, -.15));
      }
    });
    k.sleeves(c.top, 'twill', { cuff: shade(c.top, -.35), extra(g, w) {
      g.fillStyle = gold;
      g.fillRect(0, 180, w, 4);
      g.fillRect(0, 170, w, 2.4);
    } });
    k.legs(c.low, 'twill', '#17151a');
    k.paint('legS', (g, w, h2) => { g.fillStyle = gold; g.fillRect(w * .44, 0, 8, h2 * .8); });
    k.paint('clothA', (g, w, h2) => cloth(g, w, h2, c.top, 'twill', .4));
    k.paint('clothB', (g, w, h2) => cloth(g, w, h2, c.hat, 'weave', .4));
    for (const s of [-1, 1]) buttons(t, [0, 1, 2, 3].map(i => [s * (.092 - i * .009), .455 - i * .079, .150]), .0165, '#ffdf9a');
    t.add(block(.235, .075, .215, { r: .075, t: .008, b: 0, half: 2 }), { at: [0, .575, .005], on: 'clothA' });
    t.add(block(.242, .014, .222, { r: .078, t: .004, b: .004, half: 2, n: 1 }), { at: [0, .608, .005], on: 'metal', gloss: .6 });
    both(s => {
      const up = k.up[s > 0 ? 1 : 0];
      up.add(block(.25, .03, .22, { r: .07, t: .012, b: .006, half: 2 }), { at: [s * .012, .108, 0], on: 'clothA', tint: '#c8c8c8' });
      up.add(block(.256, .012, .226, { r: .072, t: .003, b: .003, half: 2, n: 1 }), { at: [s * .012, .098, 0], on: 'metal', gloss: .6 });
      for (let i = 0; i < 6; i++) up.add(block(.016, .05, .02, { r: .005, n: 1 }),
        { at: [s * .137, .072, -.085 + i * .034], on: 'metal', tint: i % 2 ? '#d8d0c0' : '#ffffff' });
    });
    hairCap(h, { low: -.09, side: -.05, top: .014, grow: .015 });
    for (let i = 0; i < 6; i++) lock(h, [-.085 + i * .012, .180, .155 - i * .035], [.05 + i * .02, .196 - i * .002, .200 - i * .032],
      [.178 + i * .004, .105 - i * .014, .168 - i * .035], .085, .026, { look: [0, .5, 1], u: r.span(.2, .8), blunt: 3 });
    for (let i = 0; i < 3; i++) lock(h, [-.08, .180, .15 - i * .04], [-.145, .176, .182 - i * .04], [-.186, .07 - i * .02, .15 - i * .045],
      .075, .026, { look: [-.4, .5, 1], u: r.span(.2, .8), blunt: 3 });
    both(s => sideHair(h, r, s, { n: 5, low: -.06, ragged: .008, w: .072, top: .12, inward: .010, blunt: 2.4 }));
    backHair(h, r, { n: 5, low: -.11 });
    const H = k.hat, turn = [-.05, 0, -.15], at = [.028, .236, .035];
    H.add(turned([[.158, -.055], [.158, .052], [.158, .052], [.150, .064], [.0, .067]], { half: 3, lids: false }),
      { at, turn, on: 'clothB' });
    H.add(turned([[.15, -.060], [.1635, -.060], [.1635, -.034], [.15, -.034]], { half: 3, lids: false }),
      { at, turn, on: 'metal', gloss: .6 });
    H.add(turned([[.15, .040], [.1618, .040], [.1618, .051], [.15, .051]], { half: 3, lids: false }), { at, turn, on: 'metal', gloss: .6 });
    H.add(plate(.024, .014), { at: [.030, .240, .192], turn: [PI / 2 - .05, 0, 0], on: 'metal', gloss: .9 });
    H.add(sweep([[-.11, .21, .06], [-.182, .11, .07], [-.194, -.03, .10], [-.150, -.165, .13], [0, -.19, .165], [.150, -.165, .13],
      [.194, -.03, .10], [.186, .10, .07], [.17, .19, .06]], { w: .016, t: .008, boxy: true, around: 6, steps: 4, look: [0, .2, 1] }),
      { on: 'plain', tint: '#241f22' });
  };

  // --- mime: white paint that starts to crack ---
  LOOKS.mime.body = { w: .52, d: .28, arm: .95 };
  LOOKS.mime.dress = k => {
    const c = k.c, t = k.torso, h = k.head, r = k.dice;
    const stripes = (g, w, h2, step) => {
      cloth(g, w, h2, c.top, 'weave', .5);
      for (let y = step * .5; y < h2; y += step) { g.fillStyle = rgba(c.stripe, .94); g.fillRect(0, y, w, step * .5); }
      edges(g, w, h2, .28);
    };
    k.paint('chest', (g, w, h2) => {
      stripes(g, w, h2, 36);
      fold(g, [[24, 60], [58, 110], [40, 170]], 12, .55);
      fold(g, [[232, 60], [200, 110], [216, 170]], 12, .55);
      g.fillStyle = blend(c.skin, '#2a1a18', .3);
      g.beginPath();
      g.ellipse(128, 0, 58, 20, 0, 0, 7);
      g.fill();
    });
    k.paint('back', (g, w, h2) => stripes(g, w, h2, 22.5)); k.paint('side', (g, w, h2) => stripes(g, w, h2, 22.5));
    k.sleeves(c.top, 'weave', { until: .86, under: c.skin, extra(g, w) {
      for (let y = 18; y < 176; y += 36) { g.fillStyle = rgba(c.stripe, .92); g.fillRect(0, y, w, 18); }
      edges(g, w, 176, .2);
      fold(g, [[4, 118], [w * .5, 132], [w - 6, 122]], 8, .8);
    } });
    k.legs(c.low, 'twill', '#1a181b');
    k.paint('clothA', (g, w, h2) => cloth(g, w, h2, blend(c.stripe, '#17151a', .6), null, .5));
    straps(k, 'clothA', '#ffffff', { x: .135, x0: .125, y0: .02, w: .042 });
    both(s => t.add(hoop(.05, .03, .008, .01), { at: [s * .13, .2, .160], on: 'shiny', gloss: .9 }));
    t.add(block(.25, .06, .215, { r: .08, t: .02, b: .02, half: 2 }), { at: [0, .572, .004], on: 'clothA', tint: '#d8d4d0' });
    both(s => t.add(block(.075, .05, .024, { r: .01, grow: [1, 1] }), { at: [s * .05, .53, .160], turn: [-.1, 0, s * -.5], on: 'clothA' }));
    t.add(block(.036, .036, .034, { r: .01 }), { at: [0, .55, .152], on: 'clothA', tint: '#e8e4e0' });
    hairCap(h, { low: -.10, side: -.03, top: .012, grow: .016 });
    both(s => sideHair(h, r, s, { n: 5, low: -.06, ragged: .012, w: .075, inward: .012 }));
    fringe(h, r, { n: 7, low: .096, ragged: .034, push: .045, w: .074, t: .028, droop: .02 });
    backHair(h, r, { n: 5, low: -.12 });
    const H = k.hat, turn = [-.12, 0, -.2], at = [.03, .185, -.01];
    H.add(warp(turned([[.182, -.012], [.215, .010], [.240, .045], [.225, .085], [.165, .112], [.08, .122], [0, .122]],
      { half: 3, lids: false, round: .85 }), (x, y, z) => [x + y * .35, y - Math.max(0, x) * .22, z]),
      { at, turn, on: { rest: 'clothA' }, reach: { b: [-.05, .15] }, tint: '#f2eeee' });
    band(H, .388, .035, .378, 0, { at, turn, r: .12, on: 'clothA', tint: '#b9b4b4' });
    H.add(block(.014, .04, .014, { r: .006 }), { at: [at[0] + .068, at[1] + .13, -.02], turn: [0, 0, -.4], on: 'clothA' });
  };

  // --- pilot: leather, sheepskin and a yellow scarf ---
  LOOKS.pilot.body = { w: .55, d: .30, handTint: '#ffffff' };
  LOOKS.pilot.dress = k => {
    const c = k.c, t = k.torso, h = k.head, r = k.dice;
    k.coat(c.top, 'leather', (g, w, h2) => {
      brush(g, [[128, 0], [132, 120], [128, 256]], 5, '#8f8a80');
      for (let y = 0; y < h2; y += 5) { g.fillStyle = 'rgba(16,12,10,.7)'; g.fillRect(125, y, 8, 1.8); }
      for (const s of [-1, 1]) {
        g.save();
        g.translate(128, 0);
        g.scale(s, 1);
        g.fillStyle = shade(c.top, -.14);
        g.beginPath();
        trace(g, [[34, 96], [98, 88], [98, 146], [66, 158], [34, 150]]);
        g.closePath();
        g.fill();
        stitch(g, [[34, 102], [98, 94]], '#d8b98a', .6);
        fold(g, [[34, 114], [66, 118], [98, 108]], 6, .5);
        brush(g, [[10, 0], [70, 40], [116, 50]], [1, 2, 1], 'rgba(255,220,170,.22)');
        button(g, 66, 112, 4.5, '#a88a4a');
        g.restore();
      }
      smudge(g, 60, 206, 60, 30, .3, '#d8b48a', .14); ribs(g, 0, 232, w, 24, shade(c.top, -.4));
    });
    k.sleeves(c.top, 'leather', { cuff: shade(c.top, -.4), extra(g, w) {
      stitch(g, [[w * .5, 0], [w * .5, 176]], '#d8b98a', .4);
      smudge(g, 60, 128, 60, 30, .2, '#d8b48a', .16);
    } });
    k.paint('hand', (g, w, h2) => {
      g.fillStyle = shade(c.cap, -.2);
      g.fillRect(0, 0, w, h2);
      lay(g, w, h2, 'leather', .8);
      lay(g, w, h2, 'stain', .6);
      for (const x of [32, 48, 64]) stitch(g, [[x, 10], [x, 70]], '#c9a878', .5);
    });
    k.legs(c.low, 'twill', '#3a2a1e');
    k.paint('clothA', (g, w, h2) => fleece(g, w, h2, c.fur, r));
    k.paint('clothB', (g, w, h2) => {
      cloth(g, w, h2, c.scarf, 'weave', .6);
      for (const y of [14, 24, 102, 112]) { g.fillStyle = rgba(shade(c.scarf, -.6), .7); g.fillRect(0, y, w, 5); }
    });
    k.paint('hatB', (g, w, h2) => {
      g.fillStyle = c.cap;
      g.fillRect(0, 0, w, h2);
      lay(g, w, h2, 'leather', .8);
      lay(g, w, h2, 'stain', .7);
      blob(g, 64, 30, 60, 26, '#ffe0b0', .16);
      for (const x of [22, 64, 106]) {
        stitch(g, [[x - 2, 0], [x - 2, 128]], '#e0c090', .55);
        stitch(g, [[x + 3, 0], [x + 3, 128]], '#e0c090', .4);
      }
      ramp(g, 0, 0, 0, h2, w, h2, [[.5, '#0a0608', 0], [1, '#0a0608', .4]]);
    });
    both(s => curve([[s * .05, .575, -.17], [s * .17, .590, -.13], [s * .215, .588, .0], [s * .175, .560, .12], [s * .105, .475, .175],
      [s * .085, .40, .172]], 2).forEach((p, i) => {
      const q = 1 - Math.max(0, i - 6) * .07, underScarf = s > 0 && i > 5;
      if (underScarf && i > 7) return;
      t.add(ball(.5, { n: 5 }), {
        at: [p[0] + r.span(-.006, .006), p[1] + r.span(-.006, .006), p[2] - (underScarf ? .025 : 0)],
        size: [.135 * q, .10 * q, .112 * q],
        turn: [r.span(-.3, .3), s * (1.1 - i * .12), s * r.span(-.5, .1)],
        on: 'clothA', reach: { b: [-.6, .6] }, tint: i % 2 ? '#e6e2da' : '#ffffff'
      });
    }));
    t.add(block(.32, .085, .29, { r: .11, t: .035, b: .035, half: 2 }), { at: [.004, .572, .018], turn: [.1, 0, .03], on: 'clothB' });
    t.add(block(.30, .06, .27, { r: .1, t: .025, b: .02, half: 2 }),
      { at: [-.004, .618, .012], turn: [.04, 0, -.05], on: 'clothB', tint: '#dedede' });
    t.add(block(.085, .085, .055, { r: .026 }), { at: [.075, .545, .175], turn: [0, 0, .3], on: 'clothB', tint: '#e8e8e8' });
    t.add(sweep([[.075, .53, .19], [.105, .41, .215], [.12, .27, .205]],
      { w: v => mix(.085, .11, v), t: .026, boxy: true, around: 8, look: [0, 0, 1] }), { on: 'clothB' });
    t.add(sweep([[.06, .53, .185], [.035, .43, .212], [.03, .34, .20]],
      { w: v => mix(.07, .095, v), t: .024, boxy: true, around: 8, look: [0, 0, 1] }), { on: 'clothB', tint: '#d0d0d0' });
    both(s => {
      lock(h, [s * .165, .06, .158], [s * .186, -.02, .172], [s * .166, -.115, .168], .05, .024, { look: [s * .6, 0, 1], u: .6 });
      lock(h, [s * .18, .06, .13], [s * .20, -.04, .14], [s * .186, -.15, .145], .055, .028, { look: [s, 0, .6], u: .4 });
    });
    const H = k.hat;
    H.add(block(.40, .20, .385, { r: .10, t: .085, b: .02, n: 4, half: 3 }),
      { at: [0, .125, -.008], turn: [-.05, 0, 0], on: { rest: 'hatB' }, reach: { b: [-.14, .1] } });
    H.add(block(.396, .20, .26, { r: .08, t: 0, b: .03, half: 2 }), { at: [0, -.02, -.07], on: { rest: 'hatB' }, reach: { b: [-.1, .3] } });
    both(s => {
      H.add(block(.05, .19, .145, { r: .024, t: .02, b: .045, half: 2 }),
        { at: [s * .19, -.045, .045], turn: [0, 0, s * -.03], on: 'hatB', tint: '#e8e0d8' });
      H.add(plate(.036, .016), { at: [s * .212, -.03, .045], turn: [0, 0, s * -PI / 2], on: 'hatB', tint: '#b8aca0' });
    });
    H.add(block(.41, .034, .40, { r: .105, t: .01, b: .01, n: 1, half: 3 }),
      { at: [0, .062, -.004], turn: [-.05, 0, 0], on: 'hatB', tint: '#a89a8c' });
    goggles(h, { at: [0, .0, .182], frame: '#8a7450', w: .124, h: .112, gap: .0655, wrap: .06 });
    both(s => h.add(sweep([[s * .128, 0, .184], [s * .175, 0, .16], [s * .194, 0, .09], [s * .20, 0, .03]],
      { w: .036, t: .010, boxy: true, around: 6, look: [s, 0, 1] }), { on: 'plain', tint: '#2a211c' }));
  };

  // --- widow: wide black hat, veil, pearls ---
  LOOKS.widow.body = { w: .50, d: .27, arm: .92 };
  LOOKS.widow.dress = k => {
    const c = k.c, t = k.torso, h = k.head;
    k.coat(c.top, null, (g, w, h2) => {
      g.save();
      g.beginPath();
      g.moveTo(40, 0);
      g.quadraticCurveTo(60, 92, 128, 112);
      g.quadraticCurveTo(196, 92, 216, 0);
      g.closePath();
      g.fillStyle = blend(c.skin, c.top, .55);
      g.fill();
      g.clip();
      lace(g, w, 120, c.top, 15);
      g.restore();
      for (let i = 0; i <= 14; i++) {
        const a = i / 14 * PI;
        g.fillStyle = c.trim;
        g.beginPath();
        g.arc(128 + Math.cos(a) * 88, 4 + Math.sin(a) * 106, 6.5, 0, 7);
        g.fill();
      }
      for (const x of [70, 128, 186]) brush(g, [[x + (x - 128) * .3, 130], [x, 190], [x + (x - 128) * .2, 256]], [1, 2.4, 1],
        rgba(c.trim, .9));
      for (let i = 0; i < 6; i++) button(g, 128, 126 + i * 22, 4, c.trim);
      ramp(g, 0, 0, w, 0, w, h2, [[.1, '#fff0ff', 0], [.3, '#fff0ff', .1], [.45, '#fff0ff', 0], [.7, '#fff0ff', .07], [.85, '#fff0ff', 0]]);
    });
    k.sleeves(c.top, null, { cuff: c.trim, extra(g, w, h2) {
      g.save();
      g.beginPath();
      g.rect(0, 120, w, 60);
      g.clip();
      lace(g, w, 200, shade(c.trim, .15), 13, .35);
      g.restore();
    } });
    k.paint('hand', (g, w, h2) => {
      g.fillStyle = blend(c.skin, c.top, .72);
      g.fillRect(0, 0, w, h2);
      lace(g, w, h2, shade(c.top, -.35), 9, .8);
    });
    k.legs(c.low, null, '#151317');
    k.paint('clothA', (g, w, h2) => { cloth(g, w, h2, c.top, 'weave', .5); });
    k.paint('clothB', (g, w, h2) => { g.fillStyle = blend(c.skin, c.top, .5); g.fillRect(0, 0, w, h2); lace(g, w, h2, c.top, 12); });
    t.add(block(.215, .085, .2, { r: .08, t: .012, b: 0, half: 2 }), { at: [0, .578, .0], on: 'clothB' });
    t.add(block(.224, .018, .209, { r: .084, t: .006, b: .006, n: 1, half: 2 }), { at: [0, .617, .0], on: 'clothA', tint: '#d8c8d8' });
    pearls(t, .112, .565, .118, .105, 15); pearls(t, .135, .565, .124, .175, 19);
    both(s => k.up[s > 0 ? 1 : 0].add(block(.275, .17, .275, { r: .09, t: .07, b: .06, n: 3, half: 2 }),
      { at: [s * .012, .045, 0], on: 'clothA' }));
    hairCap(h, { low: -.13, side: -.08, top: -.002, grow: .018 });
    both(s => {
      lock(h, [s * .006, .115, .165], [s * .09, .095, .206], [s * .178, -.03, .176], .085, .03, { look: [0, .2, 1], u: .4, blunt: 3 });
      lock(h, [s * .19, .06, .12], [s * .214, -.05, .13], [s * .175, -.165, .135], .085, .036, { look: [s, 0, .4], u: .35 });
      lock(h, [s * .19, .06, .02], [s * .216, -.06, .03], [s * .192, -.175, .05], .09, .04, { look: [s, 0, .1], u: .7 });
    });
    h.add(sweep([[.02, .118, .186], [.10, .086, .214], [.176, -.02, .192]], { w: .02, t: .01, around: 5, steps: 4, look: [0, .2, 1] }),
      { on: 'plain', tint: '#8f8890' });
    h.add(ball(.09, { half: 2, n: 5, tall: .85 }), { at: [0, -.06, -.215], on: 'hair' });
    const H = k.hat, turn = [.02, 0, .085], y = .125;
    H.add(brim(.66, .62, .15, { curl: -.018, dip: .02, t: .014 }), { at: [0, y, .0], turn, on: { rest: 'clothA' } });
    H.add(turned([[.205, -.01], [.205, .05], [.196, .085], [.17, .10], [0, .105]], { half: 3, round: .7, lids: false }),
      { at: [0, y, 0], turn, on: { rest: 'clothA' } });
    H.add(turned([[.19, .004], [.211, .004], [.211, .040], [.19, .040]], { half: 3, round: .7, lids: false }),
      { at: [0, y, 0], turn, on: 'plain', tint: c.trim });
    rose(H, [-.155, y + .05, .175], .052, c.rose); rose(H, [-.07, y + .034, .222], .036, shade(c.rose, -.25));
    lock(H, [-.17, y + .06, .13], [-.27, y + .10, .10], [-.33, y + .05, .02], .06, .014, { look: [0, 1, .4], u: .5 });
    k.paint('deco', (g, w, h2) => net(g, w, h2));
    const veil = [[.242, -.185], [.250, -.10], [.246, 0]].map(([q, v], i) => ({ y: v, w: q * 2, d: q * 1.9, r: .17, nr: 1, ny: 0 }));
    k.clear.add(loft(veil, 3, { sides: [FRONT, LEFT, RIGHT], lids: false }), { at: [0, y - .004, .012], turn, on: { rest: 'deco' } });
  };

  // --- rabbit: a plaster mask, half of it gone ---
  LOOKS.rabbit.body = { w: .55, d: .29, headTop: 'clothB', head: { w: .37, h: .35, d: .35, r: .085, t: .055, b: .045 } };
  LOOKS.rabbit.dress = k => {
    const c = k.c, t = k.torso, h = k.head, r = k.dice;
    k.coat(c.vest, 'weave', (g, w, h2) => {
      g.fillStyle = '#cfc8b8'; g.beginPath(); trace(g, [[74, 0], [182, 0], [128, 84]]); g.closePath(); g.fill();
      brush(g, [[128, 84], [128, 256]], 2.4, 'rgba(10,6,6,.6)'); for (let i = 0; i < 5; i++) button(g, 121, 104 + i * 30, 5.4, '#4a3a2c');
    });
    k.sleeves(c.top, 'cord', { cuff: '#c4bcab', extra(g, w, h2, name) {
      if (name === 'armB') {
        g.fillStyle = shade(c.top, -.3);
        g.beginPath();
        g.ellipse(56, 128, 32, 38, 0, 0, 7);
        g.fill();
        g.strokeStyle = 'rgba(230,200,150,.5)';
        g.setLineDash([4, 4]);
        g.lineWidth = 1.6;
        g.stroke();
        g.setLineDash([]);
      }
    } });
    k.legs(c.low, 'cord', '#2e2420');
    k.paint('clothA', (g, w, h2) => cloth(g, w, h2, c.top, 'cord', .5));
    k.paint('clothB', (g, w, h2) => {
      g.fillStyle = c.mask;
      g.fillRect(0, 0, w, h2);
      lay(g, w, h2, 'stain', .3);
      dotsOn(g, '#5a4a40', .35, 40, [0, 0, w, h2], 1.2);
    });
    k.paint('hatA', (g, w, h2) => {
      g.fillStyle = c.mask;
      g.fillRect(0, 0, w, h2);
      lay(g, w, h2, 'stain', .45);
      ramp(g, 0, 0, 0, h2, w, h2, [[0, '#ffffff', .12], [1, '#4a3a34', .4]]);
      g.fillStyle = '#c98088';
      g.beginPath();
      g.ellipse(64, 52, 24, 48, 0, 0, 7);
      g.fill();
      blob(g, 64, 70, 26, 40, '#5a2a30', .5);
      crack(g, [[30, 60], [52, 70], [70, 60], [100, 74]], 2, '#3a2c28');
      crack(g, [[150, 10], [176, 34], [168, 60], [190, 88]], 2, '#3a2c28');
    });
    k.paint('spare', (g, w, h2) => {
      cloth(g, w, h2, c.bow, 'weave', .7);
      for (let i = 0; i < 40; i++) {
        g.fillStyle = 'rgba(244,236,218,.6)';
        g.beginPath();
        g.arc(12 + i % 8 * 19 + (i >> 3) % 2 * 9, 10 + (i >> 3) * 19, 5, 0, 7);
        g.fill();
      }
      edges(g, w, h2, .3);
    });
    both(s => t.add(block(.15, .55, .03, { r: .012, grow: [1.15, 1] }),
      { at: [s * .207, .276, .145], turn: [-.03, s * .12, s * -.02], on: 'clothA' }));
    lapels(k, 'clothA', '#e2dcd4', { low: .23, z: .168, w: .085 });
    shirtCollar(k, 'plain', '#d2cab8');
    bowTie(k, { rest: 'spare' }, '#ffffff', 1.5);
    hairCap(h, { low: -.12, side: -.06, top: -.03, grow: .014 });
    backHair(h, r, { n: 6, low: -.14 });
    h.add(block(.385, .245, .09, { r: .05, t: .03, b: .012, half: 2 }), { at: [0, .058, .118], on: { rest: 'clothB' } });
    both(s => h.add(sweep([[s * .188, .05, .11], [s * .196, .04, 0], [s * .18, .03, -.12]],
      { w: .012, t: .008, around: 5, look: [s, 0, 0] }), { on: 'plain', tint: '#2a2220' }));
    const H = k.hat, on = { front: 'hatA', rest: 'clothB' };
    H.add(block(.115, .20, .055, { r: .024, t: .01, b: .02, n: 2, half: 2, grow: [1.05, 1] }),
      { at: [-.088, .245, .11], turn: [-.12, .06, .12], on, window: [0, .5, 0, .8] });
    H.add(block(.112, .17, .05, { r: .024, t: .046, b: .012, n: 4, half: 2, grow: [.86, .9] }),
      { at: [-.142, .395, .125], turn: [.14, .06, .52], on, window: [0, .5, .3, 1] });
    H.add(jag(block(.115, .22, .055, { r: .024, t: .0, b: .02, n: 2, half: 2, grow: [1.02, 1] }), .11),
      { at: [.09, .255, .11], turn: [-.10, -.06, -.13], on, window: [0, .5, 0, .85] });
  };
  function jag(part, top) {                 // breaks the top edge of a block
    return warp(part, (x, y, z) => [x, y > top - .02 ? y - .05 * Math.abs(Math.sin(x * 61 + 1)) - (x > 0 ? .02 : 0) : y, z]);
  }

  // --- dealer: green visor, sleeve garters, nothing to smile about ---
  LOOKS.dealer.body = { w: .54, d: .28, headTop: 'hair' };
  LOOKS.dealer.dress = k => {
    const c = k.c, t = k.torso, h = k.head, r = k.dice, green = '#2fa866';
    const pin = (g, w, h2) => { for (let x = 4; x < w; x += 12) { g.fillStyle = 'rgba(60,70,90,.22)'; g.fillRect(x, 0, 1.8, h2); } };
    k.coat(c.vest, 'twill', (g, w, h2) => {
      g.save();
      g.beginPath();
      trace(g, [[56, 0], [200, 0], [146, 118], [128, 134], [110, 118]]);
      g.closePath();
      g.fillStyle = c.top;
      g.fill();
      g.clip();
      pin(g, w, h2);
      brush(g, [[128, 0], [128, 130]], 2, 'rgba(40,34,34,.4)');
      for (let i = 0; i < 3; i++) button(g, 128, 52 + i * 26, 3.6, '#efe9da');
      g.restore();
      brush(g, [[56, 0], [110, 118], [128, 134], [146, 118], [200, 0]], 3, 'rgba(255,248,240,.16)');
      brush(g, [[128, 134], [128, 256]], 2.6, 'rgba(0,0,0,.7)'); for (let i = 0; i < 4; i++) button(g, 120, 150 + i * 26, 5, '#8f8a80');
      for (const s of [-1, 1]) {
        g.save();
        g.translate(128, 0);
        g.scale(s, 1);
        g.fillStyle = 'rgba(0,0,0,.35)';
        g.fillRect(44, 176, 56, 5);
        g.fillStyle = 'rgba(255,255,255,.12)';
        g.fillRect(44, 181, 56, 2);
        g.restore();
      }
    }, (g, w, h2) => cloth(g, w, h2, blend(green, '#1a2a22', .55), null));
    k.sleeves(c.top, null, { cuff: shade(c.top, .1), extra(g, w, h2) {
      pin(g, w, 208);
      fold(g, [[8, 78], [w * .5, 90], [w - 8, 80]], 9, .8);
      fold(g, [[10, 96], [w * .5, 104], [w - 12, 94]], 8, .5);
      fold(g, [[14, 30], [w * .5, 40], [w - 10, 28]], 8, .5);
    } });
    k.legs(c.low, 'twill', '#141216');
    k.paint('clothA', (g, w, h2) => cloth(g, w, h2, c.vest, 'twill', .4));
    shirtCollar(k, 'plain', shade(c.top, .06), .066);
    bowTie(k, 'plain', '#1d1b20', 1.1, .3);
    both(s => t.add(sweep([[s * .185, .575, .10], [s * .16, .5, .149], [s * .10, .36, .152], [s * .022, .24, .150]],
      { w: v => mix(.05, .026, v), t: .018, boxy: true, around: 8 }), { on: 'clothA', tint: '#ffffff' }));
    [[-.012, '#d8d2c2', .10], [.012, '#e8e2d2', -.05]].forEach(([x, tint, turn], i) => {
      t.add(block(.066, .092, .005, { r: .006, t: .002, b: .002, n: 1 }),
        { at: [.165 + x, .40, .150 + i * .005], turn: [-.05, 0, turn], on: 'plain', tint });
    });
    t.add(block(.1, .055, .016, { r: .005 }), { at: [.165, .355, .152], on: 'clothA', tint: '#e8e8e8' });
    for (const up of k.up) {
      up.add(block(.254, .036, .264, { r: .046, t: .008, b: .008, n: 1 }), { at: [0, -.045, 0], on: 'plain', tint: '#1c1a1f' });
      up.add(block(.257, .010, .267, { r: .047, t: .003, b: .003, n: 1 }), { at: [0, -.045, 0], on: 'plain', tint: green });
    }
    hairCap(h, { low: -.11, side: -.05, top: .014, grow: .016 });
    for (let i = 0; i < 8; i++) {
      const x = -.147 + i * .042;
      lock(h, [x, .118, .182], [x * 1.02, .222 - Math.abs(x) * .12, .10], [x * 1.05, .196, -.16], .062, .026,
        { look: [0, 1, .6], u: r.span(.2, .8), blunt: 6 });
    }
    both(s => sideHair(h, r, s, { n: 5, low: -.075, ragged: .02, w: .07 }));
    backHair(h, r, { n: 6, low: -.15 });
    const H = k.hat;
    band(H, .398, .048, .388, .098, { on: 'plain', tint: '#17161a', r: .095 });
    H.add(block(.401, .011, .391, { r: .097, t: .003, b: .003, n: 1, half: 2 }), { at: [0, .082, 0], on: 'plain', tint: green });
    k.paint('deco', (g, w, h2) => {
      ramp(g, 0, 0, 0, h2, w, h2, [[0, '#9dffce', .9], [.06, '#2fd17c', .62], [.7, '#1f9a5c', .6], [1, '#0f5a35', .8]]);
      for (const x of [30, 90]) {
        g.fillStyle = 'rgba(220,255,236,.2)';
        g.beginPath();
        trace(g, [[x, 0], [x + 26, 0], [x + 14, h2], [x - 8, h2]]);
        g.fill();
      }
    });
    k.clear.add(visor({ x: .197, z: .188, x1: .240, z1: .325, arch: .8 }),
      { at: [0, .094, .0], turn: [.115, 0, 0], on: { rest: 'deco' }, gloss: 1 });
  };

  // ===== 8. Material =====

  // The standard material with four extras: shine per point, soot that spares the eyes, a faint life in the eyes, and an X-ray flash.
  function makeMaterial(map, own) {
    const m = LL.Kit.shaded(new T.MeshStandardMaterial({ map, vertexColors: true, roughness: .84, metalness: 0 }));
    m.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, own);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float gloss;\nvarying float vGloss;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGloss = gloss;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vGloss;\nuniform float uBurn;\nuniform float uFlash;\nuniform float uEyes;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float stays = clamp((1.0 - diffuseColor.a) * 2.0, 0.0, 1.0);
          diffuseColor.a = 1.0;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.010, 0.009, 0.008) + diffuseColor.rgb * 0.03, uBurn * (1.0 - stays));
          vec3 plainColor = diffuseColor.rgb;
          diffuseColor.rgb *= 1.0 - uFlash * 0.96;`)
        .replace('#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.26, vGloss * (1.0 - uBurn));')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vGloss * 0.45 * (1.0 - uBurn);')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float facing = saturate(dot(normal, normalize(vViewPosition)));
          totalEmissiveRadiance += plainColor * stays * (uEyes + uBurn * 0.3);
          totalEmissiveRadiance += uFlash * (vec3(0.10, 0.22, 0.30) * pow(1.0 - facing, 2.0) + vec3(0.62, 0.82, 0.92) * plainColor * stays);`);
    };
    m.customProgramCacheKey = () => 'avatar';
    return m;
  }

  // ===== 9. Moving =====
  // Every joint value follows its goal like a damped spring: it starts softly, goes a little too far, and settles.

  class Spring {
    constructor(x, speed, calm) { this.x = this.to = x; this.v = 0; this.w = speed; this.z = calm; }
    step(dt) {                          // exact solution, so long frames can't make it explode
      const wd = this.w * Math.sqrt(1 - this.z * this.z), zw = this.z * this.w, e = Math.exp(-zw * dt);
      const c = Math.cos(wd * dt), s = Math.sin(wd * dt), d = this.x - this.to, v = this.v;
      this.x = this.to + e * (d * c + (v + zw * d) / wd * s);
      this.v = e * (v * c - (zw * v + this.w * this.w * d) / wd * s);
    }
    snap(x) { this.x = this.to = x; this.v = 0; }
  }

  // Body values: lean (forward), turn, tilt, sink, slide (forward), shrug, and for the head nod, yaw, roll. Angles in radians.
  // Hands: [out, height, forward, palm down 0..1, elbow lift]. Seated hands are placed in the room, standing ones on the chest.
  const BODY_KEYS = { lean: [7.5, .62], turn: [6.5, .66], tilt: [6.5, .62], sink: [9, .6], slide: [8, .7], shrug: [11, .55], nod: [12, .62],
    yaw: [12.5, .64], roll: [10.5, .56] };
  const HAND_KEYS = ['out', 'y', 'z', 'palm', 'elbow'];
  const POSES = {
    rest: { lean: .17, nod: .07, R: [.24, .915, .405, 1, 1.05], L: [.29, .915, .39, 1, 1.05] },
    think: { lean: .20, nod: .10, roll: -.17, yaw: -.08, turn: .05, R: [.115, .985, .30, .1, .35], L: [.17, .915, .385, 1, .95] },
    read: { lean: .27, nod: .40, shrug: .012, R: [.17, .915, .40, 1, 1.1], L: [.19, .915, .405, 1, 1.1] },
    stare: { lean: .30, nod: -.03, shrug: .016, R: [.27, .915, .41, 1, 1.15], L: [.27, .915, .41, 1, 1.15] },
    smug: { lean: -.03, nod: -.12, roll: .13, turn: .10, shrug: -.012, R: [.10, .925, .335, .75, .8], L: [.05, .945, .37, .75, .8] },
    slump: { lean: .37, nod: .56, sink: -.02, shrug: -.035, roll: .07, R: [.29, .915, .40, 1, 1.2], L: [.31, .915, .41, 1, 1.2] },
    scared: { lean: -.12, nod: -.05, shrug: .05, sink: -.012, R: [.145, .975, .235, .35, .6], L: [.12, 1.005, .25, .35, .6] },
    reach: { lean: .36, nod: .24, turn: .20, yaw: .05, R: [.1, .925, .53, 1, 1.35], L: [.32, .915, .38, 1, 1.05] },
    tap: { lean: .21, nod: .05, turn: .03, R: [.20, .915, .42, 1, .9], L: [.29, .915, .39, 1, 1.05] },
    strapped: { lean: -.03, nod: -.09, shrug: .024, R: [.41, .79, .205, 1, .25], L: [.41, .79, .205, 1, .25] },
    choke: { lean: -.07, nod: -.30, shrug: .045, sink: .01, R: [.10, .985, .185, .15, .95], L: [.10, 1.0, .18, .15, .95] },
    stand: { lean: 0, nod: 0, standing: true, R: [.415, .052, .02, 0, .3], L: [.415, .052, .02, 0, .3] },
    hold: { lean: -.02, nod: -.01, standing: true, R: [.36, .27, .25, 0, .75], L: [.36, .27, .25, 0, .75] }
  };
  const TABLE = { top: .80, edge: .32 };                     // where the table is for somebody seated at it

  const rise = (u, a, b) => smooth((u - a) / (b - a));
  const hump = (u, a, b, c, d) => rise(u, a, b) * (1 - rise(u, c, d));

  // Emotes add to the pose they start from. u runs from 0 to 1, go holds the goals of the pose, r is the person.
  // r.rival is the side where the other one stands: +1 or -1.
  const EMOTES = {
    crackneck: {
      time: 1.55, eyes: u => u < .62 ? 'focus' : 'smirk',
      move(u, go, r) {
        go.roll += .44 * hump(u, .02, .2, .36, .5) - .46 * hump(u, .4, .56, .74, .95);
        go.nod += .08 * hump(u, .02, .2, .74, .95); go.shrug += .014 * hump(u, .1, .25, .7, .9);
        go.tilt += .05 * hump(u, .02, .2, .36, .5) - .05 * hump(u, .4, .56, .74, .95);
        r.once(u, .27, () => { r.kick('roll', 5.2); r.kick('shrug', .35); });
        r.once(u, .63, () => { r.kick('roll', -5.6); r.kick('shrug', .35); });
      }
    },
    point: {
      time: 1.45, eyes: u => u < .7 ? 'angry' : 'smirk', mouth: () => 'smirk',
      move(u, go, r) {
        const k = hump(u, .06, .24, .7, .92), jab = Math.max(0, Math.sin((u - .34) * 22)) * hump(u, .34, .36, .58, .62), s = r.rival;
        if (r.seated) {                                       // across the table, at the player
          r.reach(0, k, [.10, .56 + jab * .02, .47 + jab * .03, .8, 1.1]);
          go.lean += .1 * k; go.turn += .12 * k; go.nod += .04 * k;
          return;
        }
        r.reach(s > 0 ? 1 : 0, k, [.76 + jab * .03, .53 + jab * .02, .13, .4, .9]);
        go.yaw += s * .52 * k; go.turn += s * .1 * k; go.tilt -= s * .035 * k; go.nod += .05 * k; go.lean += .05 * k;
      }
    },
    shrug: {
      time: 1.3, eyes: () => 'smirk',
      move(u, go, r) {
        const k = hump(u, .05, .26, .58, .86);
        go.shrug += .075 * k; go.roll += .24 * k; go.nod -= .07 * k; go.lean -= .03 * k;
        r.reach(0, k, [.60, .36, .20, -.8, .3]);
      }
    },
    laugh: {
      time: 1.5, eyes: u => u > .1 && u < .84 ? 'blink' : 'smirk', mouth: u => u > .1 && u < .84 ? 'shout' : 'smirk',
      move(u, go) {
        const k = hump(u, .04, .2, .66, .94), hop = Math.abs(Math.sin(u * PI * 6.5)) * k;
        go.lean -= .13 * k - .035 * hop; go.nod -= .3 * k - .13 * hop; go.shrug += .034 * hop; go.sink += .012 * hop; go.roll += .06 * k;
      }
    },
    salute: {
      time: 1.45, eyes: () => 'smirk',
      move(u, go, r) {
        const k = hump(u, .05, .24, .66, .92), out = hump(u, .5, .57, .7, .9);
        r.reach(0, k, [.215 + out * .2, .74 + out * .05, .2 + out * .12, .85, 1.35]);
        go.roll -= .13 * k; go.nod += .07 * k - .16 * out; go.shrug += .012 * k; go.tilt += .035 * k;
      }
    },
    lean: {
      time: 1.6, eyes: () => 'angry', mouth: () => 'focus',
      move(u, go) {
        const k = hump(u, .04, .36, .66, .95);
        go.lean += .26 * k; go.slide += .045 * k; go.nod -= .03 * k; go.shrug += .02 * k; go.roll += .07 * k;
      }
    },
    nod: {
      time: 1.35, eyes: u => u < .55 ? 'focus' : 'calm',
      move(u, go) {
        go.nod += .3 * hump(u, .04, .3, .4, .66) + .1 * hump(u, .62, .74, .78, .96);
        go.lean += .035 * hump(u, .04, .3, .5, .9);
      }
    }
  };

  // The outermost points of an arm in four slices along its length: enough to keep it on the table instead of in it.
  function rimPoints(mesh) {
    const a = mesh.geometry.attributes.position.array, best = [];
    for (let i = 0; i < a.length; i += 3) {
      const slice = clamp(Math.floor((.06 - a[i + 1]) / .09), 0, 3);
      for (let way = 0; way < 8; way++) {
        const far = a[i] * Math.cos(way * PI / 4) + a[i + 2] * Math.sin(way * PI / 4), k = slice * 8 + way;
        if (!best[k] || far > best[k].far) best[k] = { far, at: new T.Vector3(a[i], a[i + 1], a[i + 2]) };
      }
    }
    return best.filter(Boolean).map(b => b.at);
  }

  let born = 0;

  class Rig {
    constructor(lookId, tone, kit) {
      this.lookId = lookId; this.tone = tone; this.fear = 0;
      this.random = dice(lookId.length * 37 + tone * 11 + born++ * 101);
      this.body = kit.body;
      this.assemble(kit);
      this.springs = {};
      for (const k of Object.keys(BODY_KEYS)) this.springs[k] = new Spring(0, ...BODY_KEYS[k]);
      this.hands = [0, 1].map(() => {
        const h = {};
        for (const k of HAND_KEYS) h[k] = new Spring(0, k === 'elbow' || k === 'palm' ? 10 : 11, .66);
        return h;
      });
      this.gaze = [0, 0]; this.breath = this.random.span(0, 6); this.clock = this.random.span(0, 50);
      this.nextBlink = this.random.span(1, 4); this.closed = 0; this.alive = 1;
      this.mood = 'calm'; this.shown = ''; this.seated = false; this.pose = 'stand';
      this.snap('stand');
      this.update(0, 0);
    }

    // --- putting the pieces together ---

    assemble(kit) {
      const map = new T.CanvasTexture(kit.sheet), node = (parent, x, y, z) => {
        const o = new T.Object3D();
        o.position.set(x || 0, y || 0, z || 0);
        parent.add(o);
        return o;
      };
      map.encoding = T.sRGBEncoding; map.anisotropy = 4;
      this.uniforms = { uBurn: { value: 0 }, uFlash: { value: 0 }, uEyes: { value: .05 } };
      this.material = makeMaterial(map, this.uniforms); this.map = map;
      this.group = new T.Group(); this.group.name = 'avatar ' + this.lookId;
      this.hips = node(this.group, 0, HIP); this.chest = node(this.hips); this.neck = node(this.chest, 0, NECK);
      this.head = node(this.neck, 0, .172); this.hat = node(this.head);
      const wide = kit.body.w / 2 + .118 * kit.body.arm;
      this.shoulders = [-wide, wide].map(x => node(this.chest, x, SHOULDER));
      this.elbows = this.shoulders.map(s => node(s, 0, -UPPER));
      this.legNodes = [-.134, .134].map(x => node(this.hips, x));
      this.sign = node(this.chest, 0, .27, .3);
      const put = (sculpt, parent, name) => {
        if (sculpt.empty) return null;
        const m = sculpt.mesh(this.material);
        m.name = name;
        parent.add(m);
        return m;
      };
      this.torso = put(kit.torso, this.chest, 'torso'); this.face3d = put(kit.head, this.head, 'head'); put(kit.hat, this.hat, 'hat');
      this.armRims = [0, 1].map(i => {
        put(kit.up[i], this.shoulders[i], 'arm');
        return rimPoints(put(kit.low[i], this.elbows[i], 'forearm'));
      });
      const leg = put(kit.leg, this.legNodes[0], 'leg');
      const other = new T.Mesh(leg.geometry, this.material);
      other.castShadow = other.receiveShadow = true;
      other.name = 'leg';
      this.legNodes[1].add(other);
      if (!kit.clear.empty) {
        this.clearMaterial = new T.MeshStandardMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide,
          roughness: .35, alphaTest: .02 });
        const c = kit.clear.mesh(this.clearMaterial); c.name = 'see-through'; c.castShadow = false; c.renderOrder = 3; this.hat.add(c);
      }
      this.spots = kit.faceSpots; this.faceUV = this.face3d.geometry.attributes.uv; this.faceUV.usage = T.DynamicDrawUsage;
    }

    sit() {
      this.seated = true;
      for (const l of this.legNodes) l.rotation.x = -1.32;          // knees a little lower than the hips, so the shoes stay under the table
      this.leanLimits = [this.leanLimit(0), this.leanLimit(.2)];
      this.snap('rest');
      return this;
    }
    stand() {
      this.seated = false;
      for (const l of this.legNodes) l.rotation.x = 0;
      this.snap('stand');
      return this;
    }
    get rival() { return this.group.position.x > .02 ? -1 : this.group.position.x < -.02 ? 1 : this.side || 1; }

    // --- poses ---

    set(name) { if (POSES[name]) { this.pose = name; this.poseAge = 0; this.dead = false; this.slack = null; } }
    get stance() { return this.slack || POSES[this.pose]; }
    snap(name) {
      this.rebuild(); this.set(name);
      const go = this.goals(0);
      for (const k of Object.keys(this.springs)) this.springs[k].snap(go[k]);
      this.hands.forEach((h, i) => HAND_KEYS.forEach((k, j) => h[k].snap(go.hands[i][j])));
    }
    look(yaw, pitch) { this.gaze = [clamp(yaw || 0, -1.1, 1.1), clamp(pitch || 0, -.7, .7)]; }
    face(name) { if (FACES.includes(name)) this.mood = name; }
    jolt(k) {
      const p = k == null ? 1 : k, s = this.random.sign();
      this.kick('lean', -3.1 * p);
      this.kick('nod', -4.4 * p);
      this.kick('shrug', .75 * p);
      this.kick('roll', 1.5 * p * s);
      this.kick('sink', .3 * p);
      for (const h of this.hands) { h.y.v += .75 * p; h.z.v -= .55 * p; }
    }
    kick(name, v) { this.springs[name].v += v; }

    // What every joint should be doing now: the pose, where he looks, and the emote on top.
    goals(dt) {
      const P = this.stance, go = {};
      for (const k of Object.keys(BODY_KEYS)) go[k] = P[k] || 0;
      go.hands = [P.R.slice(), P.L.slice()];
      if (this.pose === 'hold' && !this.slack) this.gripSign(go);
      go.yaw += this.gaze[0] * .8; go.turn += this.gaze[0] * .2; go.nod += this.gaze[1];
      if (this.pose === 'tap' && !this.slack) {
        const a = this.poseAge;
        go.hands[0][1] += .13 * Math.max(0, Math.sin(clamp(a / .2, 0, 2) * PI)) * (a < .4 ? 1 : 0) * (a < .2 ? 1 : .7);
      }
      if (this.seated && !this.slack) go.lean = Math.min(go.lean,
        mix(this.leanLimits[0], this.leanLimits[1], clamp(Math.abs(go.turn) * 5, 0, 1)));
      this.goal = go;
      if (this.act) this.runEmote(dt, go);
      return go;
    }

    // --- emotes ---

    emote(name) {
      const E = EMOTES[name];
      if (this.act) this.endEmote();
      if (!E) return Promise.resolve();
      return new Promise(done => { this.act = { E, age: 0, done, fired: {} }; });
    }
    runEmote(dt, go) {
      const a = this.act;
      a.age += dt;
      const u = clamp(a.age / a.E.time, 0, 1);
      a.u = u;
      a.E.move(u, go, this);
      if (a.age >= a.E.time) this.endEmote();
    }
    endEmote() { const a = this.act; this.act = null; a.done(); }
    once(u, at, f) { const a = this.act; if (u >= at && !a.fired[at]) { a.fired[at] = true; f(); } }
    // Moves a hand towards a place on the chest. Seated hands are measured in the room, so they need the height of the chair.
    reach(i, k, hand) {
      const h = this.goal.hands[i], up = this.stance.standing ? 0 : HIP;
      for (let j = 0; j < 5; j++) h[j] = mix(h[j], hand[j] + (j === 1 ? up : 0), k);
    }

    // --- a sign in both hands ---

    hold(thing) {
      while (this.sign.children.length) this.sign.remove(this.sign.children[0]);
      this.grip = null;
      if (thing) {
        if (thing.parent) thing.parent.remove(thing);
        thing.updateMatrixWorld(true);
        const box = new T.Box3().setFromObject(thing), size = box.getSize(new T.Vector3());
        thing.position.sub(box.getCenter(new T.Vector3()));
        this.sign.add(thing);
        this.grip = { x: size.x / 2, y: size.y / 2, z: size.z / 2 };
        this.sign.position.set(0, clamp(NECK - .05 - size.y / 2, .2, .34), this.body.d / 2 + .135);
      }
      this.set('hold');
    }
    gripSign(go) {
      const g = this.grip || { x: .36, y: .2, z: .01 }, p = this.sign.position;
      for (const h of go.hands) { h[0] = clamp(g.x + .015, .3, .56); h[1] = p.y - g.y * .42; h[2] = p.z - .022 - .105 * this.body.arm; }
    }

    // --- one frame ---

    update(t, dt) {
      dt = clamp(dt || 0, 0, .1);
      this.clock += dt; this.poseAge = (this.poseAge || 0) + dt;
      if (this.pieces) { this.tumble(dt); this.faceNow(dt); return; }
      const go = this.goals(dt), S = this.springs;
      const pace = this.slack ? .5 : 1;                     // a body without strength falls more slowly than it moves
      for (const k of Object.keys(S)) { S[k].to = go[k]; S[k].step(dt * pace); }
      if (this.slack && this.slack.stops) this.landOn(this.slack.stops);
      this.hands.forEach((h, i) => HAND_KEYS.forEach((k, j) => { h[k].to = go.hands[i][j]; h[k].step(dt * pace); }));
      const idle = this.idle(dt);
      this.placeBody(S, idle);
      for (const i of [0, 1]) this.placeArm(i, idle);
      this.faceNow(dt);
    }

    // A falling body stops where the table is, with a small bounce.
    landOn(stops) {
      for (const k of Object.keys(stops)) {
        const s = this.springs[k];
        if (s.x > stops[k]) { s.x = stops[k]; s.v *= -.24; }
      }
    }

    // Breathing, small shifts of weight, trembling, and the current of the electric chair.
    idle(dt) {
      const c = this.clock, f = clamp(this.fear || 0, 0, 1), calm = LL.calm ? .25 : 1, o = {};
      this.alive = mix(this.dead ? 0 : 1, this.alive, Math.exp(-dt * 6));
      this.breath += dt * (1.45 + f * 4.2);
      const b = Math.sin(this.breath), deep = .7 + f * .9, sway = this.seated ? .6 : 1;
      o.lean = b * .011 * deep + Math.sin(c * .37) * .007; o.shrug = (b * .5 + .5) * .0065 * deep; o.sink = b * .0016 * deep;
      o.tilt = Math.sin(c * .29 + 1) * .013 * sway;
      o.turn = Math.sin(c * .21) * .022 * sway;
      o.sway = Math.sin(c * .29) * .010 * (this.seated ? 0 : 1);
      o.nod = -b * .008 * deep + Math.sin(c * .43 + 2) * .012;
      o.yaw = Math.sin(c * .33) * .03 + Math.sin(c * .77 + 1) * .014;
      o.roll = Math.sin(c * .27 + 3) * .018;
      for (const k of Object.keys(o)) o[k] *= this.alive;
      o.hand = [[0, 0, 0], [0, 0, 0]];
      const shake = f * calm;
      if (shake > .01) {
        const w = (a, p) => Math.sin(c * a + p) * Math.sin(c * a * .37 + p * 2);
        o.nod += w(41, 0) * .022 * shake;
        o.roll += w(47, 1) * .026 * shake;
        o.yaw += w(37, 2) * .02 * shake;
        o.shrug += w(39, 3) * .005 * shake;
        o.tilt += w(33, 4) * .008 * shake;
        for (const i of [0, 1]) o.hand[i] = [w(53, i) * .007 * shake, Math.abs(w(59, i + 2)) * .007 * shake, w(49, i + 4) * .006 * shake];
      }
      if (this.live) this.current(o, calm, dt);
      return o;
    }
    current(o, calm, dt) {
      const r = this.random, k = (this.live.age += dt) < .12 ? 1.6 : 1, j = a => r.span(-a, a) * calm * k;
      o.nod += j(.13) - .16;
      o.roll += j(.16);
      o.yaw += j(.15);
      o.lean += j(.06) - .05;
      o.tilt += j(.05);
      o.turn += j(.06);
      o.shrug += .03 + Math.abs(j(.022));
      o.sink += Math.abs(j(.014));
      for (const i of [0, 1]) o.hand[i] = [j(.02), Math.abs(j(.02)), j(.018)];
    }

    placeBody(S, o) {
      this.hips.position.set(o.sway, HIP + S.sink.x + o.sink, S.slide.x);
      this.hips.rotation.z = -o.sway * 1.6;
      this.chest.rotation.set(S.lean.x + o.lean, S.turn.x + o.turn, S.tilt.x + o.tilt, 'YXZ');
      this.raise = S.shrug.x + o.shrug;
      const nod = S.nod.x + o.nod, lean = S.lean.x + o.lean;
      this.neck.rotation.set(nod - lean, S.yaw.x + o.yaw, S.roll.x + o.roll - S.tilt.x * .6, 'YXZ');
      // so the chin does not sink into the chest
      this.neck.position.set(0, NECK + .02 * Math.abs(nod - lean), .035 * Math.max(0, nod - lean));
      this.shoulders.forEach(s => { s.position.y = SHOULDER + this.raise; });
      this.neck.position.y -= this.raise * .25;
    }

    // Two straight bones to a point: shoulder, elbow, hand. Above the table an arm that would sink in is lifted by that much.
    placeArm(i, o) {
      const h = this.hands[i], s = i ? 1 : -1, extra = o.hand[i];
      const goal = V[0].set(s * h.out.x + extra[0], h.y.x + extra[1], h.z.x + extra[2]);
      if (this.stance.standing) { this.bendArm(i, goal); return; }
      this.chest.updateMatrix(); this.hips.updateMatrix();
      const body = M4B.multiplyMatrices(this.hips.matrix, this.chest.matrix), back = M4.copy(body).invert();
      this.bendArm(i, V[7].copy(goal).applyMatrix4(back));
      for (let again = 0; again < 2; again++) {
        const sunk = this.sunk(i, body);
        if (sunk < .003) return;
        goal.y += sunk;
        this.bendArm(i, V[7].copy(goal).applyMatrix4(M4.copy(body).invert()));
      }
    }
    // How deep the lower arm is inside the table top.
    sunk(i, body) {
      const shoulder = this.shoulders[i], elbow = this.elbows[i], p = V[8];
      shoulder.updateMatrix(); elbow.updateMatrix();
      const m = M4.multiplyMatrices(body, shoulder.matrix).multiply(elbow.matrix);
      let deep = 0;
      for (const q of this.armRims[i]) {
        p.copy(q).applyMatrix4(m);
        if (p.z > TABLE.edge) deep = Math.max(deep, Math.min(TABLE.top - p.y, (p.z - TABLE.edge) * 2));
      }
      return deep;
    }
    // goal: where the middle of the hand should be, measured on the chest.
    bendArm(i, goal) {
      const h = this.hands[i], s = i ? 1 : -1, shoulder = this.shoulders[i];
      const to = V[1].copy(goal).sub(shoulder.position), far = clamp(to.length(), .09, UPPER + GRIP - .002), dir = to.normalize();
      const lift = h.elbow.x, pole = V[2].set(s * Math.sin(lift), -Math.cos(lift), -.35);
      pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      const cosA = clamp((UPPER * UPPER + far * far - GRIP * GRIP) / (2 * UPPER * far), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
      const elbow = V[3].copy(dir).multiplyScalar(UPPER * cosA).addScaledVector(pole, UPPER * sinA);
      const fore = V[4].copy(dir).multiplyScalar(far).sub(elbow).normalize();
      // The upper arm swings without twisting; the forearm is turned so the thumb points up, or inwards when the palm is down.
      shoulder.quaternion.setFromUnitVectors(DOWN, V[5].copy(elbow).normalize());
      const palm = h.palm.x, y = V[5].copy(fore).negate(), z = V[6].set(-s * palm, 1 - Math.abs(palm), .02);
      if (this.stance.standing) z.set(-s * palm, .2 * (1 - Math.abs(palm)), 1 - Math.abs(palm) * .8);
      const x = V[9].crossVectors(y, z).normalize();
      z.crossVectors(x, y);
      this.elbows[i].quaternion.setFromRotationMatrix(M4.makeBasis(x, y, z)).premultiply(Q.copy(shoulder.quaternion).invert());
    }

    // --- the face ---

    faceNow(dt) {
      let eyes = this.mood, mouth = this.mood;
      const a = this.act;
      if (a && a.E.eyes) { eyes = a.E.eyes(a.u || 0); mouth = a.E.mouth ? a.E.mouth(a.u || 0) : eyes; }
      if (this.dead) eyes = mouth = 'dead';
      if (this.live) [eyes, mouth] = this.chairFace(dt);
      this.nextBlink -= dt;
      if (this.nextBlink < 0) {
        this.closed = .12;
        this.nextBlink = this.random.next() < .2 ? .22 : this.random.span(1.8, 5.5) * (1 - .45 * clamp(this.fear || 0, 0, 1));
      }
      this.closed -= dt;
      if (this.closed > 0 && !['pain', 'dead', 'skull'].includes(eyes)) eyes = 'blink';
      this.show(eyes, mouth);
    }
    chairFace(dt) {
      const L = this.live, r = this.random;
      L.turn -= dt;
      if (L.turn < 0) { L.shout = !L.shout; L.turn = r.span(.12, .4); }
      L.next -= dt;
      if (L.next < 0) { L.ray = .07; L.next = LL.calm ? r.span(1.2, 2) : r.span(.25, .75); }
      L.ray -= dt;
      const on = L.ray > 0;
      this.uniforms.uFlash.value = on ? (LL.calm ? .25 : 1) : 0;
      if (on && !LL.calm) return ['skull', 'skull'];
      return [L.shout ? 'shout' : 'pain', L.shout ? 'shout' : 'pain'];
    }
    // Point the front of the head at other pictures on the sheet: a few dozen numbers, no new picture is uploaded.
    show(eyes, mouth) {
      if (this.shown === eyes + mouth) return;
      this.shown = eyes + mouth;
      const name = n => n === 'skull' ? 'skull' : 'face-' + n, a = this.faceUV.array;
      let low = 1e9, high = 0;
      for (const p of this.spots) {
        const uv = sheetUV(name(p.band === 'eyes' ? eyes : mouth), p.u, p.v);
        a[p.i * 2] = uv[0]; a[p.i * 2 + 1] = uv[1]; low = Math.min(low, p.i); high = Math.max(high, p.i);
      }
      this.faceUV.updateRange.offset = low * 2; this.faceUV.updateRange.count = (high - low + 1) * 2;
      this.faceUV.needsUpdate = true;
    }

    // --- bad ends ---

    shock(on) {
      if (on && !this.live) this.live = { age: 0, turn: 0, next: .15, ray: 0, shout: false };
      if (!on && this.live) { this.live = null; this.uniforms.uFlash.value = 0; }
    }
    burn(k) {
      this.uniforms.uBurn.value = clamp(k || 0, 0, 1) * .97;
      if (this.clearMaterial) this.clearMaterial.color.setScalar(1 - .9 * clamp(k || 0, 0, 1));
    }

    dispose() {
      this.group.traverse(o => {
        if (o.isMesh && o.material !== undefined && (o.material === this.material || o.material === this.clearMaterial))
          o.geometry.dispose();
      });
      this.material.dispose(); if (this.clearMaterial) this.clearMaterial.dispose();
      this.map.dispose(); this.map.image.width = this.map.image.height = 0;
      if (this.group.parent) this.group.parent.remove(this.group);
      if (this.act) this.endEmote();
    }
  }
  let V = null, M4 = null, M4B = null, Q = null, DOWN = null, NO_TURN = null;      // scratch vectors, made when three.js is there

  // ===== 10. Bad ends =====

  let WAYS = null;                    // many directions around a point, made in begin()

  const meshesOf = node => { const out = []; node.traverse(o => { if (o.isMesh) out.push(o); }); return out; };

  // Calls f(point) for every corner point of the meshes under a node, measured in the space of the rig.
  function eachPoint(rig, node, f) {
    const back = new T.Matrix4().copy(rig.group.matrixWorld).invert(), m = new T.Matrix4(), p = new T.Vector3();
    for (const mesh of meshesOf(node)) {
      const a = mesh.geometry.attributes.position.array;
      m.multiplyMatrices(back, mesh.matrixWorld);
      for (let i = 0; i < a.length; i += 3) f(p.set(a[i], a[i + 1], a[i + 2]).applyMatrix4(m));
    }
  }

  // --- going slack ---

  // onTable: true falls forward onto the table edge, false hangs in the chair. Without it the pose decides:
  // somebody tied to the chair or held by the throat stays where he is.
  Rig.prototype.limp = function (onTable) {
    if (this.pieces) return;
    const held = this.pose === 'strapped' || this.pose === 'choke';
    const forward = this.seated && (onTable == null ? !held : onTable);
    this.shock(false);
    if (this.act) this.endEmote();
    this.fear = 0; this.look(0, 0);
    this.slack = forward ? this.slumpForward() : Object.assign({}, this.seated ? SLACK.chair : SLACK.standing);
    if (this.pose === 'strapped') { this.slack.R = POSES.strapped.R; this.slack.L = POSES.strapped.L; }
    this.dead = true;
  };
  const SLACK = {
    chair: { lean: .10, nod: .80, roll: .16, tilt: -.05, sink: -.015, shrug: -.03, R: [.40, .62, .12, .3, .2], L: [.41, .60, .10, .3, .2] },
    standing: { lean: .24, nod: .95, roll: .12, shrug: -.035, sink: -.01, standing: true, R: [.38, .055, .14, 0, .2],
    L: [.37, .05, .15, 0, .2] }
  };

  // Bends a pose further and further, up to a limit, until a part of the body touches the table.
  Rig.prototype.bendUntil = function (pose, key, limit, node) {
    for (; pose[key] < limit; pose[key] += .03) {
      this.placeBody(asSprings(pose), STILL);
      this.group.updateMatrixWorld(true);
      let free = true;
      eachPoint(this, node, p => { if (p.z > TABLE.edge && p.y < TABLE.top + .002) free = false; });
      if (!free) { pose[key] -= .03; return; }
    }
  };
  // How far this body can lean before its chest is in the table, looking straight ahead or turned aside.
  Rig.prototype.leanLimit = function (turn) {
    const pose = { lean: .12, turn };
    this.bendUntil(pose, 'lean', .45, this.torso);
    return pose.lean;
  };
  // As far down as the table allows: first the chest to its edge, then the head to its top. Hats and big bodies stop earlier.
  Rig.prototype.slumpForward = function () {
    const pose = { lean: .2, nod: .3, roll: .10, turn: -.05, sink: -.035, shrug: -.02, R: [.36, .90, .56, 1, 1.0],
      L: [.40, .60, .15, .2, .2] };
    this.bendUntil(pose, 'lean', .56, this.torso);
    this.bendUntil(pose, 'nod', 1.5, this.head);
    pose.stops = { lean: pose.lean, nod: pose.nod };       // he lands on these, so nothing sinks into the table
    pose.lean += .12; pose.nod += .3;
    return pose;
  };
  const STILL = { lean: 0, shrug: 0, sink: 0, tilt: 0, turn: 0, sway: 0, nod: 0, yaw: 0, roll: 0, hand: [[0, 0, 0], [0, 0, 0]] };
  const asSprings = pose => { const S = {}; for (const k of Object.keys(BODY_KEYS)) S[k] = { x: pose[k] || 0 }; return S; };

  // --- coming apart ---
  // Every piece is a solid body with a few dozen outer points. A point inside the table or the floor pushes its piece out again.
  // The head never gives way to the other pieces, so its path can be tried out beforehand: it has to stop on the table.
  // It counts as a cube, and a cube looks the same from six sides. So the last moments decide which side is in front,
  // and the head turns that way while it is still in the air: the player always gets to see the face.

  const TICK = 1 / 240, GRAVITY = 9.4;
  const SLAB = { side: 1.15, near: 1.80, under: .68 };     // the rest of the table, measured from his chair
  const EYES = [0, 1.42, 2.12];                            // where the player looks from, measured from his chair
  const KINDS = {
    head: { mass: 4, grip: .5, bounce: .40, drag: .25 },
    hat: { mass: .5, grip: .5, bounce: .24, drag: 1.5 },
    torso: { mass: 13, grip: .65, bounce: .10, drag: .5 },
    arm: { mass: 2.6, grip: .55, bounce: .24, drag: .5 },
    leg: { mass: 4, grip: .7, bounce: .12, drag: .6 }
  };

  class Piece {
    // node: what is drawn. box: its size in its own space. points: outer points, measured from the middle of the box.
    constructor(kind, node, box, points) {
      const K = KINDS[kind], size = box.getSize(new T.Vector3());
      Object.assign(this, { kind, node, points, grip: K.grip, bounce: K.bounce, drag: K.drag, inverse: 1 / K.mass });
      this.middle = box.getCenter(new T.Vector3());
      this.spin = new T.Vector3(size.y * size.y + size.z * size.z, size.x * size.x + size.z * size.z, size.x * size.x + size.y * size.y)
        .multiplyScalar(K.mass / 12);
      this.spin.set(1 / this.spin.x, 1 / this.spin.y, 1 / this.spin.z);
      this.reach = Math.max(...points.map(p => p.length()));
      this.balls = ballsIn(size);
      this.v = new T.Vector3(); this.w = new T.Vector3();
      this.turn = node.quaternion.clone();
      this.place = this.middle.clone().applyQuaternion(this.turn).add(node.position);
      this.quiet = 0;
    }
    get asleep() { return this.quiet > .22; }
    rest() { this.quiet = 1; this.v.set(0, 0, 0); this.w.set(0, 0, 0); }
    save() { return { place: this.place.clone(), turn: this.turn.clone() }; }
    load(s) { this.place.copy(s.place); this.turn.copy(s.turn); this.quiet = 0; }

    // What a push at a point does to the turning.
    twist(at, push, out) {
      return out.crossVectors(at, push).applyQuaternion(Q.copy(this.turn).conjugate()).multiply(this.spin).applyQuaternion(this.turn);
    }
    push(at, push) { this.v.addScaledVector(push, this.inverse); this.w.add(this.twist(at, push, V[8])); }
    speedAt(at, out) { return out.crossVectors(this.w, at).add(this.v); }
    // How easily the point moves in direction n.
    give(at, n) { return this.inverse + V[9].crossVectors(this.twist(at, n, V[8]), at).dot(n); }

    step(room) {
      this.v.y -= GRAVITY * TICK;
      this.place.addScaledVector(this.v, TICK);
      const w = this.w, q = this.turn, half = TICK / 2;
      Q.set(w.x * half, w.y * half, w.z * half, 0).multiply(q);
      q.set(q.x + Q.x, q.y + Q.y, q.z + Q.z, q.w + Q.w).normalize();
      this.touching = false;
      if (this.place.y - this.reach < (room.table ? TABLE.top : room.floor)) this.land(room);
      const slow = this.touching ? 1 - this.drag * 3 * TICK : 1 - .1 * TICK;
      this.w.multiplyScalar(slow); this.v.multiplyScalar(this.touching ? 1 - this.drag * TICK : 1);
      const still = this.touching && this.v.lengthSq() < .004 && this.w.lengthSq() < .06;
      this.quiet = still ? this.quiet + TICK : 0;
      if (this.asleep) this.rest();
    }
    land(room) {
      const at = V[0], spot = V[1], n = V[2], u = V[3], out = V[4].set(0, 0, 0);
      let hit = 0;
      for (const p of this.points) {
        at.copy(p).applyQuaternion(this.turn);
        const deep = depthAt(spot.copy(at).add(this.place), room, n);
        if (deep <= 0) continue;
        this.touching = true;
        if (deep > out.length()) out.copy(n).multiplyScalar(deep);
        const into = this.speedAt(at, u).dot(n);
        if (into >= 0) continue;
        hit = Math.max(hit, -into);
        this.strike(at, n, u, into);
      }
      if (out.length() > .0015) this.place.addScaledVector(out, .22);
      if (hit > .7 && room.onHit) room.onHit(this.kind, hit);
    }
    // One point hits something: it bounces, and rubs against the sideways movement.
    strike(at, n, u, into) {
      const force = -(1 + (into < -.45 ? this.bounce : 0)) * into / this.give(at, n);
      this.push(at, V[5].copy(n).multiplyScalar(force));
      this.speedAt(at, u);
      u.addScaledVector(n, -u.dot(n));
      const slide = u.length();
      if (slide < 1e-4) return;
      u.multiplyScalar(-1 / slide);
      this.push(at, V[5].copy(u).multiplyScalar(Math.min(this.grip * force, slide / this.give(at, u))));
    }
    draw() {
      this.node.quaternion.copy(this.turn);
      this.node.position.copy(this.middle).negate().applyQuaternion(this.turn).add(this.place);
    }
  }

  // How deep a point is inside the table or the floor; n becomes the way out.
  function depthAt(p, room, n) {
    n.set(0, 1, 0);
    const over = room.table && Math.abs(p.x) < SLAB.side && p.z > TABLE.edge && p.z < SLAB.near;
    if (!over || p.y > TABLE.top || p.y < SLAB.under) return room.floor - p.y;
    const top = TABLE.top - p.y, back = p.z - TABLE.edge, side = SLAB.side - Math.abs(p.x), under = p.y - SLAB.under;
    const least = Math.min(top, back, side, under);
    if (least === back) n.set(0, 0, -1);
    else if (least === side) n.set(Math.sign(p.x), 0, 0);
    else if (least === under) n.set(0, -1, 0);
    return least;
  }

  // A few balls that fill a box: enough to keep the pieces out of each other.
  function ballsIn(size) {
    const s = [size.x, size.y, size.z], r = Math.min(...s) / 2, out = [];
    const n = s.map(v => Math.max(1, Math.round(v / (r * 1.5))));
    const at = (i, k) => n[k] === 1 ? 0 : mix(-s[k] / 2 + r, s[k] / 2 - r, i / (n[k] - 1));
    for (let x = 0; x < n[0]; x++) for (let y = 0; y < n[1]; y++)
      for (let z = 0; z < n[2]; z++) out.push({ at: new T.Vector3(at(x, 0), at(y, 1), at(z, 2)), r });
    return out;
  }
  // Pushes two pieces out of each other. The head does not give way.
  function keepApart(a, b) {
    const far = a.reach + b.reach;
    if (a.place.distanceToSquared(b.place) > far * far || a.asleep && b.asleep) return;
    const pa = V[0], pb = V[1], n = V[2];
    for (const p of a.balls) for (const q of b.balls) {
      pa.copy(p.at).applyQuaternion(a.turn); pb.copy(q.at).applyQuaternion(b.turn);
      n.copy(pb).add(b.place).sub(pa).sub(a.place);
      const d = n.length(), deep = p.r + q.r - d;
      if (deep <= .012 || d < 1e-5) continue;                 // the balls are only roughly the shape, so a light touch is fine
      n.multiplyScalar(1 / d);
      pa.addScaledVector(n, p.r); pb.addScaledVector(n, -q.r);
      const away = b.speedAt(pb, V[3]).sub(a.speedAt(pa, V[4])).dot(n), want = Math.min(.9, deep * 9);
      if (away >= want) continue;
      const strong = a.kind === 'head', force = (want - away) / (b.give(pb, n) + (strong ? 0 : a.give(pa, n))) * .6;
      b.push(pb, V[5].copy(n).multiplyScalar(force));
      b.quiet = 0;
      if (strong) continue;
      a.push(pa, V[5].copy(n).multiplyScalar(-force));
      a.quiet = 0;
    }
  }

  // Points spread over the surface of a box, measured from its middle.
  function boxPoints(box, gap) {
    const s = box.getSize(new T.Vector3()), n = [s.x, s.y, s.z].map(v => Math.max(1, Math.ceil(v / gap))), out = [];
    for (let i = 0; i <= n[0]; i++) for (let j = 0; j <= n[1]; j++) for (let k = 0; k <= n[2]; k++) {
      if (i % n[0] && j % n[1] && k % n[2]) continue;         // inside the box
      out.push(new T.Vector3((i / n[0] - .5) * s.x, (j / n[1] - .5) * s.y, (k / n[2] - .5) * s.z));
    }
    return out;
  }
  // A cube with well rounded corners, so it rolls like a die. half: half its size, r: how round.
  function dicePoints(half, r) {
    const out = [], d = Math.SQRT1_2, t = 1 / Math.sqrt(3), flat = half - r;
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      for (const way of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [t, t, t], [d, d, 0], [0, d, d], [d, 0, d]]) {
        out.push(new T.Vector3(x * (flat + way[0] * r), y * (flat + way[1] * r), z * (flat + way[2] * r)));
      }
    }
    return out;
  }
  // The outermost points of a node's meshes in many directions, measured from the middle of its box.
  function outerPoints(node, box) {
    const middle = box.getCenter(new T.Vector3()), best = WAYS.map(() => -1e9), at = WAYS.map(() => new T.Vector3()), p = new T.Vector3();
    for (const mesh of meshesOf(node)) {
      const a = mesh.geometry.attributes.position.array;
      for (let i = 0; i < a.length; i += 3) {
        p.set(a[i], a[i + 1], a[i + 2]).sub(middle);
        for (let j = 0; j < WAYS.length; j++) { const far = p.dot(WAYS[j]); if (far > best[j]) { best[j] = far; at[j].copy(p); } }
      }
    }
    return at.filter((q, i) => at.findIndex(o => o.distanceToSquared(q) < 1e-6) === i);
  }
  // The size of a node in its own space.
  function boxOf(node) {
    const box = new T.Box3(), m = new T.Matrix4(), back = new T.Matrix4();
    node.updateMatrixWorld(true);
    back.copy(node.matrixWorld).invert();
    for (const mesh of meshesOf(node)) {
      mesh.geometry.computeBoundingBox();
      box.union(mesh.geometry.boundingBox.clone().applyMatrix4(m.multiplyMatrices(back, mesh.matrixWorld)));
    }
    return box;
  }

  // power: 1 is one good cut, .5 falls to bits quietly, 1.6 is an explosion. floorY: height of the floor in the room.
  // rig.onHit(kind, speed), if it is set, is called whenever a piece lands: head, hat, arm, torso or leg, for the sound.
  // sit(), stand() and snap() put the person together again.
  Rig.prototype.fallApart = function (power, floorY) {
    if (this.pieces) return;
    const k = clamp(power == null ? 1 : power, .3, 2), r = this.random;
    this.shock(false);
    if (this.act) this.endEmote();
    this.dead = true; this.fear = 0;
    this.group.updateMatrixWorld(true);
    this.room = { table: this.seated, floor: (floorY || 0) - this.group.getWorldPosition(new T.Vector3()).y, onHit: this.onHit };
    this.homes = []; this.pieces = []; this.late = 0; this.apartAge = 0;

    const hat = meshesOf(this.hat).length ? this.breakOff('hat', this.hat, outerPoints) : null;
    const half = (this.body.head.h + this.body.head.d) / 4 + .003, cube = new T.Vector3(half, half, half);
    const head = this.breakOff('head', this.head, () => dicePoints(half, .10), new T.Box3(cube.clone().negate(), cube));
    const arms = [0, 1].map(i => this.breakArm(i));
    const legs = this.legNodes.map(n => this.breakOff('leg', n, (_, box) => boxPoints(box, .3)));
    const torso = this.breakOff('torso', this.chest, (_, box) => boxPoints(box, .15));
    this.pieces = [head, torso, ...arms, ...legs].concat(hat || []);

    torso.v.set(r.span(-.15, .15), .75, .3).multiplyScalar(k); torso.w.set(r.span(-.4, .9), r.span(-.7, .7), r.span(-.5, .5));
    arms.forEach((a, i) => {
      const s = i ? 1 : -1;
      a.v.set(s * r.span(.8, 1.3), r.span(1.3, 2.0), r.span(.35, .9)).multiplyScalar(k);
      a.w.set(r.span(-4, 4), r.span(-2, 2), -s * r.span(2, 5)).multiplyScalar(k);
    });
    legs.forEach((l, i) => l.v.set((i ? .3 : -.3) * k, .3, .1));
    const side = this.throwHead(head, k) > 0 ? -1 : 1;
    if (hat) {                                             // to the other side, so it does not end up in front of the face
      hat.v.set(side * r.span(.8, 1.15), r.span(2.3, 2.8), r.span(.12, .42)).multiplyScalar(Math.sqrt(k));
      hat.w.set(r.span(-3, 3), r.span(-6, 6), r.span(-3, 3));
    }
  };

  // Takes a joint off the body and makes a loose piece of it. rebuild() puts it back.
  Rig.prototype.breakOff = function (kind, node, pointsFor, size) {
    this.homes.push({ node, parent: node.parent, position: node.position.clone(), quaternion: node.quaternion.clone() });
    this.group.attach(node);
    const box = size || boxOf(node);
    return new Piece(kind, node, box, pointsFor(node, box));
  };
  // An arm becomes one straight block along the line from the shoulder to the hand. It is drawn straightening out.
  Rig.prototype.breakArm = function (i) {
    const shoulder = this.shoulders[i], elbow = this.elbows[i];
    const hand = this.group.worldToLocal(elbow.localToWorld(new T.Vector3(0, -GRIP, 0)));
    const thumb = new T.Vector3(0, 0, 1).transformDirection(elbow.matrixWorld);
    this.homes.push({ node: shoulder, parent: shoulder.parent, position: shoulder.position.clone(),
      quaternion: shoulder.quaternion.clone() });
    this.group.attach(shoulder);
    const bent = shoulder.quaternion.clone(), y = shoulder.position.clone().sub(hand).normalize();
    const x = new T.Vector3().crossVectors(y, thumb).normalize(), z = new T.Vector3().crossVectors(x, y);
    shoulder.quaternion.setFromRotationMatrix(M4.makeBasis(x, y, z));
    const from = shoulder.quaternion.clone().invert().multiply(bent), elbowFrom = elbow.quaternion.clone();
    elbow.quaternion.identity();
    const box = boxOf(shoulder), piece = new Piece('arm', shoulder, box, boxPoints(box, .15));
    piece.straighten = k => {
      shoulder.quaternion.multiply(Q.copy(from).slerp(NO_TURN, k));
      elbow.quaternion.copy(elbowFrom).slerp(NO_TURN, k);
    };
    return piece;
  };

  // Tries a few throws and keeps the one that ends best. Returns on which side of the table the head will lie.
  Rig.prototype.throwHead = function (head, k) {
    const r = this.random, start = head.save(), room = Object.assign({}, this.room, { onHit: null });
    let best = null;
    for (let n = 0; n < 14 && (!best || best.score < 1); n++) {
      const v = new T.Vector3(r.span(-.35, .35), r.span(1.8, 2.4), r.span(.75, 1.35)).multiplyScalar(Math.sqrt(k));
      const w = new T.Vector3(r.span(2, 9), r.span(-3, 3), r.span(-3, 3)).multiplyScalar(k);
      head.load(start); head.v.copy(v); head.w.copy(w);
      let near = 0, air = 0;
      for (let t = 0; t < 3.5 && !head.asleep; t += TICK) {
        head.step(room);
        near = Math.max(near, head.place.z);
        if (!air && head.touching) air = t;
        if (this.seated && head.place.y < TABLE.top) break;       // it fell off
      }
      const score = this.judge(head.place, near);
      if (!best || score > best.score) best = { score, v, w, air, side: sideToShow(head), x: head.place.x };
    }
    head.load(start); head.v.copy(best.v); head.w.copy(best.w);
    head.show = best.side; head.air = clamp(best.air * .95, .15, .6);
    return best.x;
  };
  // 1 is good: on the table, in the middle, not in the player's lap.
  Rig.prototype.judge = function (p, near) {
    if (!this.seated) return 1;
    if (p.y < TABLE.top) return -2;
    return 1 - Math.max(0, near - 1.45) * 4 - Math.max(0, Math.abs(p.x) - .40) * 2 - Math.max(0, .84 - p.z) * 2;
  };
  // How the head has to be turned inside its cube so that, once it lies still, the face looks at the player.
  // Upright or on its side, whichever is the smaller turn; upside down only if there is no other way.
  function sideToShow(head) {
    const eye = V[0].set(...EYES).sub(head.place).normalize(), axes = [], best = { cost: 1e9, turn: new T.Quaternion() };
    for (const [x, y, z] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) axes.push(new T.Vector3(x, y, z), new T.Vector3(-x, -y, -z));
    const front = axes.reduce((a, b) => V[1].copy(b).applyQuaternion(head.turn).dot(eye) > V[2].copy(a).applyQuaternion(head.turn).dot(eye)
      ? b : a);
    for (const up of axes) {
      if (Math.abs(up.dot(front)) > .5) continue;
      const turn = new T.Quaternion().setFromRotationMatrix(M4.makeBasis(V[3].crossVectors(up, front), up, front));
      const upright = V[4].copy(up).applyQuaternion(head.turn).y, cost = turn.angleTo(NO_TURN) + (upright < -.5 ? 3 : 0);
      if (cost < best.cost) { best.cost = cost; best.turn = turn; }
    }
    return best.turn;
  }

  Rig.prototype.tumble = function (dt) {
    const P = this.pieces;
    this.apartAge += dt;
    for (this.late += dt; this.late >= TICK; this.late -= TICK) {
      for (const p of P) if (!p.asleep) p.step(this.room);
      for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) keepApart(P[i], P[j]);
    }
    if (this.apartAge > 4.5) for (const p of P) if (p.touching && p.v.lengthSq() < .06) p.rest();      // whatever still trembles
    const k = smooth(this.apartAge / .22);
    for (const p of P) {
      p.draw();
      if (p.straighten && k < 1) p.straighten(k);
      if (p.show) p.node.quaternion.multiply(Q.copy(NO_TURN).slerp(p.show, smooth(this.apartAge / p.air)));
    }
  };
  Rig.prototype.rebuild = function () {
    if (!this.pieces) return;
    for (const h of this.homes.reverse()) { h.parent.add(h.node); h.node.position.copy(h.position); h.node.quaternion.copy(h.quaternion); }
    this.pieces = this.homes = null;
  };

  // The X-ray picture of the head. Its alpha of a half means "keeps its light when the rest goes dark".
  function paintSkull(g, w, h) {
    const box = (x0, y0, x1, y1, r) => {
      g.beginPath(); g.moveTo(x0 + r, y0);
      g.arcTo(x1, y0, x1, y1, r); g.arcTo(x1, y1, x0, y1, r); g.arcTo(x0, y1, x0, y0, r); g.arcTo(x0, y0, x1, y0, r);
      g.closePath();
    };
    const bone = g.createRadialGradient(w / 2, h * .42, 6, w / 2, h * .42, w * .56);
    bone.addColorStop(0, '#8d959a'); bone.addColorStop(.7, '#c9d1d4'); bone.addColorStop(1, '#ffffff');
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.fillStyle = bone;
    box(12, 3, 116, 88, 26); g.fill();                      // the skull
    box(20, 60, 108, 96, 12); g.fill();                     // cheeks
    box(30, 84, 98, 125, 12); g.fill();                     // jaw
    g.fillStyle = '#000';
    for (const s of [-1, 1]) { g.save(); g.translate(64 + s * 25, 56); g.rotate(s * .16); box(-15, -13, 15, 14, 9); g.fill(); g.restore(); }
    g.beginPath(); g.moveTo(64, 68); g.lineTo(72, 84); g.lineTo(64, 81); g.lineTo(56, 84); g.closePath(); g.fill();
    g.fillRect(34, 91, 60, 24);
    for (let i = 0; i < 7; i++) for (const [y, tall] of [[91, 11], [104, 11]]) {
      g.fillStyle = i % 3 ? '#eef3f4' : '#cfd7da';
      box(36 + i * 8.1, y, 42.8 + i * 8.1, y + tall, 2); g.fill();
    }
    g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(84, 6); g.lineTo(80, 18); g.lineTo(87, 26); g.lineTo(83, 36); g.stroke();
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, 0, w, h);
  }

  // ===== 11. What the game uses =====

  function begin() {
    T = root.THREE;
    if (V) return;
    V = Array.from({ length: 12 }, () => new T.Vector3());
    M4 = new T.Matrix4(); M4B = new T.Matrix4(); Q = new T.Quaternion(); NO_TURN = new T.Quaternion(); DOWN = new T.Vector3(0, -1, 0);
    WAYS = [];
    for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++) {
      if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) === 2) WAYS.push(new T.Vector3(x, y, z).normalize());
    }
  }
  function makeKit(lookId, tone, only) {
    const look = LOOKS[lookId] || LOOKS.you, k = new Kit(look, clamp(tone || 0, 0, look.tones.length - 1), only);
    k.stuffs();
    buildHead(k);
    look.dress(k);
    buildBody(k);
    paintFaces(k.g, k.face, k.c.skin, only);
    if (!only) k.paint('skull', paintSkull);
    return k;
  }
  function build(lookId, tone) {
    begin();
    return new Rig(LOOKS[lookId] ? lookId : 'you', tone || 0, makeKit(lookId, tone));
  }

  // --- a photograph of the head and shoulders ---

  const photos = {};                  // finished pictures by look, tone and size

  function portrait(renderer, lookId, tone, size) {
    const px = Math.round(size || 128), key = [lookId, tone || 0, px].join('/');
    if (photos[key]) return photos[key];
    begin();
    const rig = new Rig(LOOKS[lookId] ? lookId : 'you', tone || 0, makeKit(lookId, tone, ['calm']));
    const scene = studio(rig);
    rig.nextBlink = 99; rig.update(0, 0);
    photos[key] = develop(renderer, scene, headCamera(rig), px);
    scene.lights.forEach(l => { if (l.shadow && l.shadow.map) l.shadow.map.dispose(); });
    rig.dispose();
    return photos[key];
  }
  // Looks at the head from a little to the side. Tall hats get a slightly wider picture.
  function headCamera(rig) {
    let top = 0;
    rig.group.updateMatrixWorld(true);
    eachPoint(rig, rig.head, p => { top = Math.max(top, p.y); });
    const tall = clamp(top + .06 - .86, .66, .84), middle = Math.min(top + .05, 1.70) - tall / 2, away = 2.4;
    const camera = new T.PerspectiveCamera(2 * Math.atan(tall / 2 / away) * 180 / PI, 1, .1, 12);
    camera.position.set(-.42, middle + .12, away); camera.lookAt(0, middle, 0);
    return camera;
  }
  // One warm lamp from the front right, a cold edge from behind, almost black behind the shoulders.
  function studio(rig) {
    const scene = new T.Scene();
    scene.background = new T.Color('#0b0a0b');
    const lamp = new T.SpotLight('#ffe2bd', 2.5, 6, .5, .8, 1.1), edge = new T.PointLight('#c9d6df', 1.5, 4, 1.3),
      fill = new T.HemisphereLight('#6a6f78', '#1c1613', .5);
    lamp.position.set(1.0, 2.35, 2.0); lamp.target.position.set(0, 1.15, 0); edge.position.set(-.95, 1.65, -.85);
    lamp.castShadow = true; lamp.shadow.mapSize.set(512, 512); lamp.shadow.bias = -.0008; lamp.shadow.normalBias = .012;
    scene.lights = [lamp, edge, fill];
    scene.add(lamp, lamp.target, edge, fill, rig.group);
    return scene;
  }
  // Renders at twice the size away from the screen, puts the renderer back as it was, and returns a JPEG.
  function develop(renderer, scene, camera, px) {
    const big = px * 2, target = new T.WebGLRenderTarget(big, big), before = renderer.getRenderTarget(), auto = renderer.autoClear;
    const tone = renderer.toneMapping, light = renderer.toneMappingExposure;
    target.texture.encoding = T.sRGBEncoding;
    renderer.autoClear = true; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    const raw = new Uint8Array(big * big * 4);
    renderer.readRenderTargetPixels(target, 0, 0, big, big, raw);
    renderer.setRenderTarget(before);
    renderer.autoClear = auto; renderer.toneMapping = tone; renderer.toneMappingExposure = light;
    target.dispose();

    const wide = canvas(big, big), g = wide.getContext('2d'), image = g.createImageData(big, big), row = big * 4;
    // WebGL starts at the bottom
    for (let y = 0; y < big; y++) image.data.set(raw.subarray((big - 1 - y) * row, (big - y) * row), y * row);
    g.putImageData(image, 0, 0);
    const small = canvas(px, px), s = small.getContext('2d');
    s.imageSmoothingEnabled = true; s.imageSmoothingQuality = 'high';
    s.drawImage(wide, 0, 0, px, px);
    return small.toDataURL('image/jpeg', .88);
  }

  const ORDER = ['you', 'banker', 'butcher', 'nurse', 'mechanic', 'magician', 'crate', 'boxer', 'usher', 'mime', 'pilot', 'widow',
    'rabbit', 'dealer'];
  LL.LOOKS = {};
  for (const id of ORDER) {
    const { name, accent, tones } = LOOKS[id];
    LL.LOOKS[id] = { id, name, accent, tones: tones.length };
  }
  LL.Avatar = { build, portrait, FACES, POSES: Object.keys(POSES), EMOTES: Object.keys(EMOTES) };
})(typeof globalThis !== 'undefined' ? globalThis : this);
