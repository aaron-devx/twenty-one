/* Card skins: twelve materials, each with eleven faces and one back, all painted in code.
   A face is one huge hand-made number and nothing else. */
(function (root) {
  const LL = root.LL = root.LL || {};
  const W = 320, H = 448, TAU = Math.PI * 2;

  // ==== small tools =======================================================================

  // Seeded dice, so a card looks the same every time it is painted.
  function dice(seed) {
    let a = seed | 0;
    const roll = () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return { roll, span: (lo, hi) => lo + roll() * (hi - lo), chance: p => roll() < p };
  }

  function seedOf(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return h;
  }

  const clamp = (x, lo, hi) => x < lo ? lo : x > hi ? hi : x;
  const mix = (a, b, k) => a + (b - a) * k;
  const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const parts = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const rgba = (hex, a) => 'rgba(' + parts(hex).join(',') + ',' + a + ')';
  const blend = (a, b, k) => 'rgb(' + parts(a).map((v, i) => Math.round(mix(v, parts(b)[i], k))).join(',') + ')';

  function canvas(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    if (draw) draw(c.getContext('2d'), w, h);
    return c;
  }

  // Shared scratch sheets the size of a card, wiped each time one is asked for.
  const sheets = [];
  function sheet(i) {
    const c = sheets[i] || (sheets[i] = canvas(W, H)), g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.clearRect(0, 0, W, H);
    return g;
  }

  function fill(g, colour) { g.fillStyle = colour; g.fillRect(0, 0, W, H); }

  // Draws a picture over the whole card with a blend mode.
  function lay(g, picture, how, alpha, dx, dy) {
    g.save();
    g.globalCompositeOperation = how || 'source-over';
    g.globalAlpha = alpha === undefined ? 1 : alpha;
    g.drawImage(picture, dx || 0, dy || 0, W, H);
    g.restore();
  }

  // Recolours everything already painted on a sheet.
  function tint(g, colour) {
    g.globalCompositeOperation = 'source-in';
    fill(g, colour);
    g.globalCompositeOperation = 'source-over';
  }

  // Blur without ctx.filter: shrink in halves, then grow back in halves.
  const halves = [];
  function half(i) {
    const c = halves[i] || (halves[i] = canvas(Math.ceil(W / 2 ** (i + 1)), Math.ceil(H / 2 ** (i + 1))));
    const g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    return g;
  }

  function blur(picture, times) {
    let from = picture;
    for (let i = 0; i < times; i++) { const g = half(i); g.drawImage(from, 0, 0, g.canvas.width, g.canvas.height); from = g.canvas; }
    for (let i = times - 2; i >= 0; i--) { const g = half(i); g.drawImage(from, 0, 0, g.canvas.width, g.canvas.height); from = g.canvas; }
    return from;
  }

  // ==== shared noise ======================================================================

  const N = 256, MASK = N - 1, kept = {};
  const once = (name, make) => kept[name] || (kept[name] = make());

  // Soft clouds, 0 to 1, that repeat every 256 steps.
  function cloudField() {
    return once('field', () => {
      const d = dice(11), out = new Float32Array(N * N);
      for (const [cells, strength] of [[4, .42], [8, .26], [16, .17], [32, .1], [64, .05]]) addNoise(out, cells, strength, d);
      let lo = 1, hi = 0;
      for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; }
      return out.map(v => (v - lo) / (hi - lo));
    });
  }

  function addNoise(out, cells, strength, d) {
    const grid = new Float32Array(cells * cells).map(d.roll), step = cells / N;
    for (let y = 0; y < N; y++) {
      const gy = y * step, y0 = gy | 0, fy = gy - y0, ky = fy * fy * (3 - 2 * fy);
      const r0 = y0 * cells, r1 = ((y0 + 1) % cells) * cells;
      for (let x = 0; x < N; x++) {
        const gx = x * step, x0 = gx | 0, fx = gx - x0, kx = fx * fx * (3 - 2 * fx), x1 = (x0 + 1) % cells;
        const top = grid[r0 + x0] + (grid[r0 + x1] - grid[r0 + x0]) * kx;
        const low = grid[r1 + x0] + (grid[r1 + x1] - grid[r1 + x0]) * kx;
        out[y * N + x] += (top + (low - top) * ky) * strength;
      }
    }
  }

  const cloudAt = (f, x, y) => f[((y & MASK) << 8) | (x & MASK)];

  function pixels(w, h, each) {
    return canvas(w, h, g => {
      const image = g.createImageData(w, h), p = image.data;
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) each(p, i, x, y);
      g.putImageData(image, 0, 0);
    });
  }

  function grey(p, i, v) { p[i] = p[i + 1] = p[i + 2] = v; p[i + 3] = 255; }

  const clouds = () => once('clouds', () => {
    const f = cloudField();
    return pixels(N, N, (p, i) => grey(p, i, f[i >> 2] * 255));
  });

  // The same clouds as a hole pattern: opaque where they are dense.
  const patches = () => once('patches', () => {
    const f = cloudField();
    return pixels(N, N, (p, i) => { p[i + 3] = smooth(.35, .75, f[i >> 2]) * 255; });
  });

  const grain = () => once('grain', () => {
    const d = dice(5);
    return pixels(N, N, (p, i) => grey(p, i, 128 + (d.roll() + d.roll() - 1) * 110));
  });

  // Opaque where a dry tool misses the ground: small clumps, used to rub paint away.
  const holes = () => once('holes', () => {
    const d = dice(9), v = new Float32Array(N * N);
    addNoise(v, 128, .42, d); addNoise(v, 64, .24, d); addNoise(v, 16, .1, d);
    return pixels(N, N, (p, i) => { p[i + 3] = smooth(.42, .64, v[i >> 2] + d.roll() * .28) * 255; });
  });

  // Much finer: takes the evenness out of ink and paint.
  const dust = () => once('dust', () => {
    const d = dice(13);
    return pixels(N, N, (p, i) => { p[i + 3] = d.roll() ** 3 * 150; });
  });

  // Covers the card with a repeating tile, shifted so that no two cards match.
  function tile(g, picture, how, alpha, d, size) {
    const s = size || N, ox = -d.roll() * s, oy = -d.roll() * s;
    g.save();
    g.globalCompositeOperation = how; g.globalAlpha = alpha;
    for (let y = oy; y < H; y += s) for (let x = ox; x < W; x += s) g.drawImage(picture, x, y, s, s);
    g.restore();
  }

  // ==== wear ==============================================================================

  // Painted light comes from the upper right, where the lamp of the room hangs.
  const LIGHT = [.66, -.75];

  // Thin short lines: fibres, scratches, brushing. turn is their direction, stray how much it varies.
  // They are stroked in a dozen bundles, each with its own strength, because one by one is slow.
  function hairs(g, d, n, colour, alpha, len, thick, turn, stray) {
    const bundles = Math.min(n, 12);
    g.save();
    g.strokeStyle = colour; g.lineCap = 'butt';
    for (let b = 0; b < bundles; b++) {
      g.globalAlpha = mix(.3, 1, (b + d.roll()) / bundles) * alpha; g.lineWidth = d.span(.5, 1) * thick;
      g.beginPath();
      for (let i = b; i < n; i += bundles) {
        const a = turn + d.span(-stray, stray), l = d.span(.3, 1) * len / 2, x = d.span(-10, W + 10), y = d.span(-10, H + 10);
        const cx = Math.cos(a) * l, cy = Math.sin(a) * l, bend = d.span(-.12, .12);
        g.moveTo(x - cx, y - cy); g.quadraticCurveTo(x - cy * bend, y + cx * bend, x + cx, y + cy);
      }
      g.stroke();
    }
    g.restore();
  }

  function specks(g, d, n, colour, alpha, r0, r1) {
    g.save();
    g.fillStyle = colour;
    for (let i = 0; i < n; i++) {
      const r = mix(r0, r1, d.roll() ** 3);
      g.globalAlpha = d.span(.3, 1) * alpha;
      g.beginPath(); g.ellipse(d.roll() * W, d.roll() * H, r, r * d.span(.5, 1), d.span(0, 3), 0, TAU); g.fill();
    }
    g.restore();
  }

  // Dirt or wear that creeps in from the edges, broken up by clouds.
  function rim(g, d, colour, alpha, deep, how) {
    const s = sheet(3);
    for (const [x0, y0, x1, y1] of [[0, 0, deep, 0], [W, 0, W - deep, 0], [0, 0, 0, deep], [0, H, 0, H - deep]]) {
      const q = s.createLinearGradient(x0, y0, x1, y1);
      q.addColorStop(0, rgba(colour, 1)); q.addColorStop(.35, rgba(colour, .4)); q.addColorStop(1, rgba(colour, 0));
      fill(s, q);
    }
    tile(s, patches(), 'destination-out', .8, d, 190);
    lay(g, s.canvas, how || 'source-over', alpha);
  }

  // Small bites along the edges, where a card gets knocked.
  function nicks(g, d, n, colour, alpha, size) {
    g.save();
    g.fillStyle = colour;
    for (let i = 0; i < n; i++) {
      const along = d.roll(), side = Math.floor(d.roll() * 4), r = d.span(.3, 1) * size;
      const x = side === 0 ? 0 : side === 1 ? W : along * W, y = side === 2 ? 0 : side === 3 ? H : along * H;
      g.globalAlpha = d.span(.4, 1) * alpha;
      g.beginPath();
      for (let k = 0; k < 7; k++) {
        const a = k / 7 * TAU, cx = Math.cos(a) * r * d.span(.4, 1.1), cy = Math.sin(a) * r * d.span(.4, 1.1);
        g.lineTo(x + cx, y + cy);
      }
      g.fill();
    }
    g.restore();
  }

  // Shallow dents in something soft: dark on the side of the lamp, bright on the far side.
  function dents(g, d, n, r0, r1, dark, light, alpha) {
    for (let i = 0; i < n; i++) {
      const x = d.span(0, W), y = d.span(0, H), r = d.span(r0, r1);
      for (const [colour, side] of [[dark, .45], [light, -.45]]) {
        const cx = x + LIGHT[0] * r * side, cy = y + LIGHT[1] * r * side;
        const q = g.createRadialGradient(cx, cy, 0, cx, cy, r);
        q.addColorStop(0, rgba(colour, alpha)); q.addColorStop(1, rgba(colour, 0));
        g.fillStyle = q; g.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
    }
  }

  // Knocks in a hard plate: small crisp hollows, lit the same way.
  function dings(g, d, n, r0, r1) {
    for (let i = 0; i < n; i++) {
      const x = d.span(0, W), y = d.span(0, H), r = d.span(r0, r1), dx = LIGHT[0] * r, dy = LIGHT[1] * r;
      const q = g.createLinearGradient(x + dx, y + dy, x - dx, y - dy);
      q.addColorStop(0, 'rgba(10,8,6,.6)'); q.addColorStop(.55, 'rgba(10,8,6,.08)'); q.addColorStop(1, 'rgba(255,255,255,.75)');
      g.fillStyle = q;
      g.beginPath(); g.ellipse(x, y, r, r * d.span(.5, .9), d.span(0, 3), 0, TAU); g.fill();
    }
  }

  // A fold: a pale broken line with a dark one beside it.
  function crease(g, d, x0, y0, x1, y1, light, dark, alpha) {
    const l = Math.hypot(x1 - x0, y1 - y0), n = Math.max(3, Math.round(l / 14)), at = [];
    for (let i = 0; i <= n; i++) at.push([mix(x0, x1, i / n) + d.span(-1.5, 1.5), mix(y0, y1, i / n) + d.span(-1.5, 1.5)]);
    g.save();
    g.lineCap = 'butt';
    for (const [colour, off, thick] of [[dark, 1.3, 1.6], [light, 0, 1.3]]) {
      g.strokeStyle = colour;
      for (let i = 0; i < n; i++) {
        g.globalAlpha = alpha * d.span(.25, 1); g.lineWidth = thick * d.span(.5, 1.2);
        g.beginPath(); g.moveTo(at[i][0] + off, at[i][1] + off); g.lineTo(at[i + 1][0] + off, at[i + 1][1] + off); g.stroke();
      }
    }
    g.restore();
  }

  // ==== the hand ==========================================================================
  // Each digit is a few strokes. A stroke is a list of points [x, y, pressure, corner] around
  // the middle of the card; a corner is where the hand turns without lifting.
  // 6 is round with a bent back, 9 has corners and a straight post that sticks out over them:
  // so they stay apart when a card is seen upside down from across the table.
  const DIGITS = {
    0: [[
      [30, -146, .8], [-36, -134, .95], [-88, -52, 1.1], [-86, 58, 1.15], [-34, 138, 1],
      [40, 134, .95], [90, 52, 1.05], [84, -62, 1.05], [30, -146, .8]
    ]],
    1: [
      [[-66, -80, .6], [-28, -110, .8], [14, -152, 1, 1], [8, -40, 1.12], [4, 60, 1.05], [6, 146, .95]],
      [[-64, 148, .75], [6, 144, 1], [76, 152, .6]]
    ],
    I: [[[-58, -80, .6], [-26, -108, .8], [12, -152, 1, 1], [6, -40, 1.12], [2, 60, 1.05], [6, 154, .85]]],
    2: [[
      [-80, -80, .6], [-62, -128, .85], [4, -150, 1], [68, -118, 1.1], [68, -48, 1.12], [8, 38, 1],
      [-80, 140, .95, 1], [0, 134, .95], [96, 142, .65]
    ]],
    3: [[
      [-76, -116, .65], [-14, -150, .95], [62, -116, 1.05], [52, -46, 1.05], [-18, -12, .8, 1],
      [58, 10, 1], [86, 78, 1.15], [42, 138, 1.1], [-38, 146, .95], [-88, 106, .55]
    ]],
    4: [
      [[-18, -150, .8], [-54, -54, 1], [-92, 42, 1, 1], [0, 40, 1], [100, 32, .65]],
      [[46, -70, .8], [40, 40, 1.12], [36, 152, .85]]
    ],
    5: [[
      [86, -150, .7], [20, -140, .95], [-54, -138, 1, 1], [-60, -80, 1], [-66, -22, .95, 1],
      [0, -52, .9], [68, -14, 1.05], [84, 60, 1.18], [38, 130, 1.15], [-40, 144, 1], [-90, 100, .6]
    ]],
    6: [
      [
        [64, -154, .6], [-4, -122, .9], [-64, -44, 1.12], [-80, 32, 1.15], [-46, 102, 1.1], [22, 115, 1],
        [78, 66, 1.05], [68, -8, .95], [14, -35, .85], [-44, -12, .8], [-80, 24, .55]
      ],
      [[-60, 164, .5], [0, 161, .62], [66, 164, .36]]
    ],
    7: [
      [[-84, -106, .6], [-80, -142, .85, 1], [0, -138, 1], [88, -146, 1, 1], [42, -40, 1.12], [8, 60, 1.05], [-14, 154, .7]],
      [[-46, 8, .6], [20, 0, .95], [80, -6, .5]]
    ],
    8: [[
      [74, -94, .8], [38, -128, .85], [-6, -154, 1, 1], [-42, -122, 1], [-66, -86, .95, 1],
      [-22, -34, 1], [36, 18, 1.05], [78, 74, 1, 1], [50, 116, .95], [2, 152, .9, 1],
      [-44, 120, 1], [-80, 72, 1.1, 1], [-40, 20, 1.15], [28, -34, 1], [74, -94, .8]
    ]],
    9: [
      [
        [66, -114, .7], [28, -131, .85], [-16, -145, .95, 1], [-54, -114, 1.05], [-84, -73, 1, 1],
        [-68, -34, 1], [-44, 3, .95, 1], [8, -14, .9], [64, -38, .65]
      ],
      [[76, -168, .9], [68, -20, 1.15], [54, 126, .85]],
      [[-62, 164, .5], [0, 161, .62], [64, 164, .36]]
    ]
  };

  // The hook of the penalty card: an eye and a shank that bends round, both done with the brush.
  const HOOK = [
    [[-30, -100, .9], [-52, -122, 1], [-30, -146, 1.05], [-8, -122, 1], [-28, -98, .9]],
    [
      [-29, -102, 1], [-33, -20, 1.05], [-31, 62, 1.15], [-16, 116, 1.25],
      [24, 144, 1.25], [66, 128, 1.1], [90, 82, .95], [92, 46, .8]
    ]
  ];

  // Its point and its barb, which run out to nothing.
  const HOOK_TIPS = [
    [[91, 78, 1], [93, 34, .82], [82, -20, 0]],
    [[88, 0, .1], [76, 30, .85], [46, 58, 0]]
  ];

  // Which digits stand on a card, how far from the middle and how narrow.
  const LAYOUT = {
    10: [['I', -86, .64], [0, 42, .66]],
    11: [['I', -48, .74], ['I', 62, .74]]
  };

  // A smooth line through the points, cut into even steps.
  function curve(points) {
    const last = points.length - 1, x = [], y = [], p = [], loop = last > 2 && same(points[0], points[last]);
    const at = (i, k) => points[loop ? (i + last) % last : clamp(i, 0, last)][k];
    for (let i = 0; i < last; i++) {
      const far = Math.hypot(at(i + 1, 0) - at(i, 0), at(i + 1, 1) - at(i, 1)), n = Math.max(2, Math.round(far / 4));
      for (let j = i ? 1 : 0; j <= n; j++) {
        const t = j / n;
        x.push(spline(at(i - 1, 0), at(i, 0), at(i + 1, 0), at(i + 2, 0), t));
        y.push(spline(at(i - 1, 1), at(i, 1), at(i + 1, 1), at(i + 2, 1), t));
        p.push(mix(at(i, 2), at(i + 1, 2), t));
      }
    }
    return measure({ x, y, p, n: x.length });
  }

  const same = (a, b) => a[0] === b[0] && a[1] === b[1];

  function spline(a, b, c, d, t) {
    const m0 = (c - a) / 2, m1 = (d - b) / 2, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c + (t3 - t2) * m1;
  }

  // Adds to a line how far along each step is, and which way is sideways.
  function measure(line) {
    const { x, y, n } = line, s = [0], nx = [], ny = [];
    for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]));
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = x[b] - x[a], dy = y[b] - y[a], l = Math.hypot(dx, dy) || 1;
      nx.push(-dy / l); ny.push(dx / l);
    }
    return Object.assign(line, { s, nx, ny, len: s[n - 1] });
  }

  // Cuts a stroke at its corners.
  function pieces(points) {
    const out = [];
    for (let i = 1, from = 0; i < points.length; i++) {
      if (!points[i][3] && i < points.length - 1) continue;
      const piece = curve(points.slice(from, i + 1));
      piece.first = from === 0; piece.last = i === points.length - 1;
      out.push(piece);
      from = i;
    }
    return out;
  }

  // The strokes of a number in card pixels, a little different for every card.
  function handOf(what, d, loose) {
    const out = [], tilt = d.span(-.035, .035) * loose;
    for (const [name, ox, narrow] of LAYOUT[what] || [[what, 0, 1]]) {
      for (const stroke of DIGITS[name]) out.push(place(stroke, ox, narrow, tilt, d, loose));
    }
    return out;
  }

  function place(stroke, ox, narrow, tilt, d, loose) {
    const out = stroke.map(([x, y, p, corner]) => {
      const px = x * narrow + ox + d.span(-4, 4) * loose, py = y + d.span(-4, 4) * loose;
      return [W / 2 + px - py * tilt, H / 2 + py + px * tilt, p * (1 + d.span(-.08, .08) * loose), corner];
    });
    if (same(stroke[0], stroke[stroke.length - 1])) out[out.length - 1] = out[0];
    return out;
  }

  // The whole stroke as one line, corners and all. trim shortens its open ends.
  function trace(g, stroke, trim) {
    const loop = same(stroke[0], stroke[stroke.length - 1]), skip = loop ? 0 : trim || 0;
    g.beginPath();
    for (const { x, y, s, n, len, first, last } of pieces(stroke)) {
      for (let i = first ? 0 : 1; i < n; i++) {
        if ((first && s[i] < skip) || (last && s[i] > len - skip)) continue;
        g.lineTo(x[i], y[i]);
      }
    }
    if (loop) g.closePath();
  }

  // Tools that draw an even line still give the short line under 6 and 9 half the weight.
  const weight = stroke => stroke[stroke.length >> 1][2] < .7 ? .5 : 1;

  function lines(g, strokes, thick) {
    for (const stroke of strokes) { g.lineWidth = thick * weight(stroke); trace(g, stroke); g.stroke(); }
  }

  // The outline of a piece: at step i it reaches wide(i) to one side and other(i), or as much, to the other.
  function ribbon(g, piece, wide, other) {
    const { x, y, nx, ny, n } = piece, back = other || wide;
    g.beginPath();
    for (let i = 0; i < n; i++) { const w = wide(i); g.lineTo(x[i] + nx[i] * w, y[i] + ny[i] * w); }
    for (let i = n - 1; i >= 0; i--) { const w = back(i); g.lineTo(x[i] - nx[i] * w, y[i] - ny[i] * w); }
    g.closePath();
  }

  // Fills every stroke with its own swelling and thinning, round at ends and corners.
  function bodies(g, strokes, width) {
    for (const stroke of strokes) for (const piece of pieces(stroke)) {
      const wide = i => width / 2 * piece.p[i];
      ribbon(g, piece, wide); g.fill();
      for (const i of [0, piece.n - 1]) { g.beginPath(); g.arc(piece.x[i], piece.y[i], wide(i), 0, TAU); g.fill(); }
    }
  }

  // ==== relief ============================================================================
  // For every pixel near a line: how far inside the stroke it lies (in pixels), how deep that is
  // (0 at the edge, 1 on the middle line) and which way the middle line is. That is enough to
  // light a cut by its own shape, with clean corners where cuts meet.
  const cut = {};

  // all is a list of lines {x, y, p, n}; tag, if given, is a number per step that each pixel remembers.
  function carve(all, width) {
    if (!cut.inside) for (const k of ['inside', 'depth', 'ux', 'uy', 'tag']) cut[k] = new Float32Array(W * H);
    cut.inside.fill(-9); cut.depth.fill(-9); cut.tag.fill(0);
    for (const line of all) for (let i = 1; i < line.n; i++) carveStep(line, i, width / 2);
  }

  // One short segment of a line: every pixel in reach looks for the point on it that it lies deepest under.
  // Where the line swells, that point is a little further along than the nearest one (lean).
  function carveStep({ x, y, p, tag }, i, mid) {
    const { inside, depth, ux, uy } = cut;
    const ax = x[i - 1], ay = y[i - 1], bx = x[i] - ax, by = y[i] - ay, long = Math.hypot(bx, by) || 1;
    const ra = mid * p[i - 1], rb = mid * p[i], reach = Math.max(ra, rb) + 1, mark = tag ? tag[i] : 0;
    const slope = clamp((rb - ra) / long, -.8, .8), lean = slope / Math.sqrt(1 - slope * slope) / long;
    const y0 = Math.max(0, Math.ceil(Math.min(ay, y[i]) - reach)), y1 = Math.min(H - 1, Math.max(ay, y[i]) + reach);
    const x0 = Math.max(0, Math.ceil(Math.min(ax, x[i]) - reach)), x1 = Math.min(W - 1, Math.max(ax, x[i]) + reach);
    for (let py = y0; py <= y1; py++) for (let px = x0, k = py * W + x0; px <= x1; px++, k++) {
      const qx = px - ax, qy = py - ay, aside = Math.abs(qx * by - qy * bx) / long;
      const along = (qx * bx + qy * by) / long / long + aside * lean, t = along < 0 ? 0 : along > 1 ? 1 : along;
      const dx = bx * t - qx, dy = by * t - qy, far = Math.sqrt(dx * dx + dy * dy), r = ra + (rb - ra) * t, deep = r - far;
      if (deep < -1 || deep <= inside[k]) continue;
      inside[k] = deep; depth[k] = deep / r; cut.tag[k] = mark;
      ux[k] = dx / (far || 1); uy[k] = dy / (far || 1);
    }
  }

  // Paints the carved shape: each(p, i, k) sets the colour of one pixel. Its outline and its seams are smoothed here.
  function relief(g, each) {
    const image = cut.image || (cut.image = g.createImageData(W, H)), p = image.data, { inside } = cut;
    p.fill(0);
    for (let k = 0, i = 0; k < W * H; k++, i += 4) {
      if (inside[k] < -.5) continue;
      each(p, i, k);
      p[i + 3] = clamp((inside[k] + .5) * 255, 0, 255);
    }
    softenSeams(p);
    g.putImageData(image, 0, 0);
  }

  // Where two walls meet, the light jumps from one pixel to the next. There a pixel takes the average
  // of its neighbours, or the seam would be a staircase.
  function softenSeams(p) {
    const { inside, ux, uy } = cut, was = cut.was || (cut.was = new Uint8ClampedArray(p.length)), row = W * 4;
    was.set(p);
    for (let k = W; k < W * (H - 1); k++) {
      if (inside[k] < .5) continue;
      const x = ux[k], y = uy[k];
      if (x * ux[k + 1] + y * uy[k + 1] > .7 && x * ux[k - 1] + y * uy[k - 1] > .7
        && x * ux[k + W] + y * uy[k + W] > .7 && x * ux[k - W] + y * uy[k - W] > .7) continue;
      for (let c = k * 4; c < k * 4 + 3; c++) p[c] = (was[c] * 2 + was[c - 4] + was[c + 4] + was[c - row] + was[c + row]) / 6;
    }
  }

  const litAt = k => cut.ux[k] * LIGHT[0] + cut.uy[k] * LIGHT[1];
  // ==== the emblem: a diamond holding a keyhole ===========================================

  const DX = 72, DY = 94, HOLE = 19;      // half sizes of the diamond, and the keyhole's round part

  // Its four sides, each from corner to corner, going round.
  const sidesOf = (x, y) => [[0, -y, x, 0], [x, 0, 0, y], [0, y, -x, 0], [-x, 0, 0, -y]];

  function diamond(g, k) {
    g.beginPath(); g.moveTo(0, -DY * k);
    for (const [x0, y0, x1, y1] of sidesOf(DX * k, DY * k)) g.quadraticCurveTo((x0 + x1) * .4, (y0 + y1) * .4, x1, y1);
    g.closePath();
  }

  function keyhole(g, k) {
    g.beginPath();
    g.arc(0, -HOLE * .82 * k, HOLE * k, Math.PI * .64, Math.PI * 2.36);
    g.lineTo(HOLE * k, HOLE * 2.1 * k); g.lineTo(-HOLE * k, HOLE * 2.1 * k);
    g.closePath();
  }

  // Runs draw() with 0,0 in the middle of the card.
  function centred(g, draw) { g.save(); g.translate(W / 2, H / 2); draw(g); g.restore(); }

  function emblem(g, thick) {
    centred(g, () => { g.lineJoin = 'miter'; g.lineWidth = thick; diamond(g, 1); g.stroke(); keyhole(g, 1); g.fill(); });
  }

  // The same sides as lines in card pixels.
  function sides(k, press) {
    return sidesOf(DX * k, DY * k).map(([x0, y0, x1, y1]) => curve([
      [W / 2 + x0, H / 2 + y0, press],
      [W / 2 + (x0 + x1) * .45, H / 2 + (y0 + y1) * .45, press],
      [W / 2 + x1, H / 2 + y1, press]
    ]));
  }

  // ==== the brush =========================================================================

  // Lets a piece run on past its ends, as a quick hand does. thin is how much of its width it loses on the way out.
  function overshoot(piece, before, after, thin) {
    const { x, y, p, n } = piece, i = n - 1;
    const out = { x: x.slice(), y: y.slice(), p: p.slice() };
    for (let k = 4; k <= after; k += 4) {
      out.x.push(x[i] + (x[i] - x[i - 1]) / 4 * k); out.y.push(y[i] + (y[i] - y[i - 1]) / 4 * k);
      out.p.push(p[i] * (1 - thin * k / after));
    }
    for (let k = 4; k <= before; k += 4) {
      out.x.unshift(x[0] + (x[0] - x[1]) / 4 * k); out.y.unshift(y[0] + (y[0] - y[1]) / 4 * k);
      out.p.unshift(p[0] * (1 - .5 * k / before));
    }
    out.n = out.x.length;
    return measure(out);
  }

  // One stroke of a half-dry brush: a wet body, and many bristles that each run out of ink on their own.
  function brush(g, piece, width, d, dry, inks) {
    const f = cloudField(), ox = (d.roll() * N) | 0, oy = (d.roll() * N) | 0, { p, s, len } = piece;
    const dryFrom = Math.max(len * .35, len - 170), count = Math.round(width * .85);
    const ink = {
      dry, count, mid: width / 2,
      swell: i => p[i] * (.93 + .16 * cloudAt(f, ox, (oy + s[i] * .7) | 0)),
      spent: i => smooth(dryFrom, len * 1.02, s[i]) * dry,                     // 0 wet, 1 used up
      lift: (b, i) => cloudAt(f, ox + b * 11, (oy + s[i] * .3) | 0)            // how far bristle b is off the paper
    };
    g.fillStyle = inks[0];
    wetBody(g, piece, ink);
    for (let b = 0; b < count; b++) bristle(g, piece, ink, b, d, inks);
  }

  // The solid part, a little narrower than the brush, that ends before the ink does.
  function wetBody(g, { x, y, s, nx, ny, n, len }, { mid, swell, spent }) {
    const left = [], right = [];
    for (let i = 0; i < n && spent(i) < .3; i++) {
      const round = Math.sqrt(clamp(Math.min(s[i] + 1, len - s[i] + 1) / mid, 0, 1)), w = mid * swell(i) * .84 * round;
      left.push([x[i] + nx[i] * w, y[i] + ny[i] * w]);
      right.unshift([x[i] - nx[i] * w, y[i] - ny[i] * w]);
    }
    g.beginPath();
    for (const q of left.concat(right)) g.lineTo(q[0], q[1]);
    g.fill();
  }

  // One bristle, from its own start to its own end, broken wherever it lifts off.
  function bristle(g, { x, y, s, nx, ny, n, len }, { dry, count, mid, swell, spent, lift }, b, d, inks) {
    const u = (b + .5) / count * 2 - 1, edge = 1 - Math.sqrt(1 - u * u);
    const start = edge * mid * .9 + d.span(0, 3), end = len - edge * mid * .7 + d.span(-26, 10) * dry;
    const load = 1.04 - Math.abs(u) * .2 + d.span(-.1, .1), drift = d.span(-.03, .03);
    g.lineWidth = mid * 2 / count * d.span(1.1, 2.4);
    g.strokeStyle = inks[d.chance(.3) ? 1 : 0];
    g.beginPath();
    let down = false;
    for (let i = 0; i < n; i++) {
      const wet = s[i] >= start && s[i] <= end && lift(b, i) < load - spent(i) * .74;
      if (!wet) { down = false; continue; }
      const off = (u + drift * s[i] / len) * mid * swell(i), px = x[i] + nx[i] * off, py = y[i] + ny[i] * off;
      if (down) g.lineTo(px, py); else { g.moveTo(px, py); down = true; }
    }
    g.stroke();
  }

  // inks: the colour of the stroke and a second one for a few of its bristles.
  function brushwork(strokes, width, d, inks, dry) {
    const s = sheet(0);
    for (const stroke of strokes) {
      for (const piece of pieces(stroke)) {
        brush(s, overshoot(piece, piece.first ? 0 : 4, 16, piece.last ? .15 : .7), width, d, piece.last ? dry : .3, inks);
      }
    }
    return s;
  }

  // ==== the twelve ========================================================================
  // Each has two cached grounds (face, back) and paints a number and an emblem on top.
  // number() and emblem() return the glow picture, if the skin has one.
  const MAKE = {};
  const slim = what => what > 9 ? .86 : 1;      // two digits need a thinner tool

  MAKE.paper = {
    loose: 1,
    face(g, d) {
      fill(g, '#cdc8b9');
      tile(g, clouds(), 'overlay', .2, d, 560);
      tile(g, clouds(), 'multiply', .12, d, 240);
      smears(g, d, '#6f6b5e', .24);
      for (let i = 0; i < 2; i++) tideMark(g, d, '#7a6a48', .15);
      hairs(g, d, 520, '#fffef6', .27, 24, 1, 0, 3.2);
      hairs(g, d, 520, '#5d5340', .26, 24, .9, 0, 3.2);
      crease(g, d, W * d.span(.55, .8), -4, W + 4, H * d.span(.2, .4), '#f4f0e2', '#857c66', .6);
      crease(g, d, -4, H * d.span(.6, .75), W + 4, H * d.span(.55, .8), '#f0ecdd', '#8f8670', .4);
      tile(g, grain(), 'overlay', .3, d);
      specks(g, d, 70, '#4b3a22', .5, .5, 2.4);
      rim(g, d, '#5d5038', .5, 34, 'multiply');
    },
    back(g, d) {
      fill(g, '#14181b');
      tile(g, clouds(), 'overlay', .4, d, 420);
      hairs(g, d, 90, '#aeb6ba', .12, 90, .9, .5, 1.2);
      hairs(g, d, 300, '#8d979c', .1, 16, .8, 0, 3.2);
      tile(g, grain(), 'overlay', .22, d);
      rim(g, d, '#59615f', .55, 14);
    },
    number(g, strokes, d, what) {
      const ink = brushwork(strokes, 39 * slim(what), d, ['#15110d', '#241e18'], .8);
      tile(ink, clouds(), 'source-atop', .08, d, 170);
      tile(ink, dust(), 'destination-out', .2, d);
      lay(g, ink.canvas, 'multiply', .97);
    },
    emblem(g, d) {
      const s = sheet(0);
      s.strokeStyle = s.fillStyle = '#e3e1d8';
      emblem(s, 11);
      s.globalCompositeOperation = 'destination-out';
      hairs(s, d, 70, '#000', .6, 70, 1, .5, 1.2);
      specks(s, d, 260, '#000', .5, .4, 1.6);
      tile(s, dust(), 'destination-out', .8, d);
      lay(g, s.canvas);
    },
    wear(g, d) { nicks(g, d, 16, '#efebdd', .5, 4); }
  };

  // ---- slate: chalk on split stone ----

  MAKE.slate = {
    loose: 1.2,
    face(g, d) { stone(g, d, '#454d54', '#cdd3d3', .16); },
    back(g, d) { stone(g, d, '#262c33', '#9aa4a8', .05); },
    number(g, strokes, d, what) { chalk(g, d, '#eceae1', (s, k) => bodies(s, strokes, 34 * slim(what) * k)); },
    emblem(g, d) { chalk(g, d, '#dcdcd4', (s, k) => emblem(s, 15 * k)); },
    wear(g, d) { nicks(g, d, 12, '#1c2126', .8, 8); nicks(g, d, 12, '#8b969c', .6, 3); }
  };

  // Stone that splits in sheets: long ridges, broken steps, and powder from old writing, more or less of it.
  function stone(g, d, base, powder, much) {
    fill(g, base);
    tile(g, clouds(), 'overlay', .5, d, 600);
    tile(g, clouds(), 'soft-light', .5, d, 200);
    for (let i = 0; i < 5; i++) step(g, d, H * (i + d.span(.1, .9)) / 5, d.span(-60, 60));
    hairs(g, d, 260, '#0d1114', .3, 120, 1.1, -.16, .12);
    hairs(g, d, 200, '#c5d0d6', .14, 100, .9, -.16, .12);
    const s = sheet(3);
    hairs(s, d, 26, powder, .9, 260, 46, .35, .5);
    tile(s, patches(), 'destination-out', .9, d, 210);
    tile(s, holes(), 'destination-out', .6, d);
    lay(g, s.canvas, 'source-over', much);
    hairs(g, d, 26, '#dfe6e8', .3, 70, .8, .7, 1.2);
    tile(g, grain(), 'overlay', .42, d);
    rim(g, d, '#0c0f12', .6, 26);
  }

  // The broken edge of one layer of stone, running across the card.
  function step(g, d, y, fall) {
    const waves = [[150, 260, 16, 35], [50, 90, 5, 11], [17, 30, 1.6, 3.8]]
      .map(([l0, l1, t0, t1]) => [d.span(l0, l1), d.span(t0, t1), d.span(0, TAU)]);
    const rough = Array.from({ length: 60 }, () => d.span(-1.6, 1.6));
    const line = up => {
      g.beginPath();
      rough.forEach((off, i) => {
        const x = i * 5.6 - 4, bumps = waves.reduce((sum, [long, tall, from]) => sum + Math.abs(Math.sin(x / long * 3.1 + from)) * tall, 0);
        g.lineTo(x, y + fall * x / W + off - up + bumps);
      });
    };
    g.save();
    line(0); g.lineTo(W, H + 80); g.lineTo(0, H + 80); g.fillStyle = 'rgba(0,0,0,.08)'; g.fill();
    g.lineWidth = 2.4; g.strokeStyle = 'rgba(0,0,0,.32)'; line(0); g.stroke();
    g.lineWidth = 1; g.strokeStyle = 'rgba(215,228,235,.24)'; line(1.9); g.stroke();
    g.restore();
  }

  // Chalk: a crumbling edge, a denser heart, and dust around both. shape(s, k) paints the form k times as wide.
  function chalk(g, d, colour, shape) {
    const s = sheet(0);
    for (const [k, rubs, a] of [[1.06, 2, .9], [.94, 1, .95], [.78, 0, .62]]) {
      const part = sheet(1);
      part.fillStyle = part.strokeStyle = '#fff';
      shape(part, k);
      for (let i = 0; i < rubs; i++) tile(part, holes(), 'destination-out', 1, d, 150 + i * 45);
      lay(s, part.canvas, 'source-over', a);
    }
    tile(s, holes(), 'destination-out', .3, d, 170);
    tint(s, colour);
    lay(g, blur(s.canvas, 3), 'source-over', .22, 2, 3);
    lay(g, s.canvas);
  }

  // ---- cardboard: red marker on a torn box ----

  MAKE.cardboard = {
    loose: 1.2,
    face(g, d) { box(g, d, '#c39c6c'); torn(g, d, W + 6, H - 20, 62); },
    back(g, d) { box(g, d, '#a07848'); torn(g, d, -8, 30, 54); },
    number(g, strokes, d, what) {
      for (const stroke of strokes) marker(g, stroke, 40 * slim(what), d);
    },
    emblem(g, d) {
      const s = sheet(0);
      s.fillStyle = s.strokeStyle = '#a80f1a';
      emblem(s, 13);
      lay(g, s.canvas, 'multiply', .95);
    },
    wear(g, d) { nicks(g, d, 14, '#e2c296', .6, 5); nicks(g, d, 8, '#4a3018', .5, 5); }
  };

  function box(g, d, base) {
    fill(g, base);
    tile(g, clouds(), 'overlay', .3, d, 560);
    flutes(g, 0, 0, W, H, .06, .07);
    hairs(g, d, 700, '#5b3a1c', .3, 13, 1.1, 0, .9);
    hairs(g, d, 500, '#f3dcb4', .28, 13, 1, 0, .9);
    tile(g, grain(), 'overlay', .28, d);
    specks(g, d, 40, '#3c2411', .4, .5, 1.8);
    dents(g, d, 4, 16, 44, '#4a2a0e', '#ffeecb', .2);
    crease(g, d, -5, d.span(90, 160), W + 5, d.span(60, 130), '#ecd0a2', '#6b4623', .5);
    rim(g, d, '#4d3015', .5, 30, 'multiply');
  }

  // The waves of the inner paper showing through as bands.
  function flutes(g, x, y, w, h, light, dark) {
    for (let i = 0; i * 11 < h; i++) {
      g.fillStyle = 'rgba(255,238,205,' + light + ')'; g.fillRect(x, y + i * 11, w, 4);
      g.fillStyle = 'rgba(60,32,10,' + dark + ')'; g.fillRect(x, y + i * 11 + 6, w, 4);
    }
  }

  // A place at the edge where the top sheet has been ripped off.
  function torn(g, d, x, y, r) {
    const rough = Array.from({ length: 26 }, () => d.span(-.2, .16));
    const shape = k => {
      g.beginPath();
      rough.forEach((off, i) => { const a = i / 26 * TAU, q = r * (k + off); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * 1.3); });
      g.closePath();
    };
    g.save();
    shape(1.09); g.fillStyle = '#dcbf93'; g.fill();
    shape(1); g.fillStyle = '#8d6539'; g.fill(); g.clip();
    flutes(g, x - r * 1.4, y - r * 1.8, r * 2.8, r * 3.6, .32, .5);
    hairs(g, d, 500, '#e9cfa2', .4, 16, 1, 0, 1.6);
    g.restore();
  }

  // A felt pen: one even coat for the whole stroke, then a second that shows where it stopped and turned.
  function marker(g, stroke, width, d) {
    const all = pieces(stroke), wide = piece => i => width / 2 * clamp(piece.p[i], .74, 1.1);
    const s = sheet(0);
    s.fillStyle = '#a90f1b';
    for (const piece of all) {
      ribbon(s, piece, wide(piece)); s.fill();
      for (const i of [0, piece.n - 1]) nib(s, piece, i, wide(piece)(i), i ? 1 : -1);
    }
    streaks(s, d, all, width);
    lay(g, s.canvas, 'multiply', .92);
    g.save();
    g.globalCompositeOperation = 'multiply'; g.fillStyle = '#b3202a'; g.globalAlpha = .34;
    for (const piece of all) {
      const run = overshoot(piece, piece.first ? 8 : 0, piece.last ? 8 : 6, .7), shift = d.span(-3, 3);
      ribbon(g, run, i => width / 2 * .84 * clamp(run.p[i], .74, 1.1) + shift); g.fill();
    }
    g.restore();
  }

  // The worn tip of the pen, half round, at the end of a line.
  function nib(g, piece, i, r, way) {
    const turn = Math.atan2(-piece.nx[i] * way, piece.ny[i] * way);
    g.beginPath(); g.ellipse(piece.x[i], piece.y[i], r * .42, r, turn, 0, TAU); g.fill();
  }

  // Lighter and darker threads along the stroke, on the ink only.
  function streaks(g, d, all, width) {
    g.save();
    g.globalCompositeOperation = 'source-atop'; g.lineCap = 'butt';
    for (const { x, y, nx, ny, n, p } of all) for (let b = 0; b < 14; b++) {
      const u = d.span(-.95, .95), from = (d.span(0, .6) * n) | 0, to = (d.span(.4, 1) * n) | 0;
      g.strokeStyle = b % 3 ? '#7d0712' : '#cf4048'; g.globalAlpha = d.span(.08, .4); g.lineWidth = d.span(.7, 2.8);
      g.beginPath();
      for (let i = from; i < to; i++) { const w = width / 2 * u * clamp(p[i], .74, 1.1); g.lineTo(x[i] + nx[i] * w, y[i] + ny[i] * w); }
      g.stroke();
    }
    g.restore();
  }

  // ---- blueprint: white drafting lines on blue paper ----

  MAKE.blueprint = {
    loose: .35,
    face(g, d) { bluePaper(g, d, '#1f55a0'); },
    back(g, d) { bluePaper(g, d, '#143a72'); },
    number(g, strokes, d, what) {
      const wide = 40 * slim(what);
      construction(g, strokes);
      draft(g, d, (s, inset) => {
        s.lineJoin = 'miter'; s.miterLimit = 2.4; s.lineCap = 'butt';
        for (const stroke of strokes) { s.lineWidth = wide * weight(stroke) - inset * 2; trace(s, stroke, inset); s.stroke(); }
      });
    },
    emblem(g, d) {
      centred(g, () => {
        g.strokeStyle = 'rgba(214,232,255,.4)'; g.lineWidth = 1;
        for (const r of [44, 112]) { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }
        for (const [x, y] of [[140, 0], [0, 170], [100, 131], [-100, 131]]) { g.beginPath(); g.moveTo(-x, -y); g.lineTo(x, y); g.stroke(); }
      });
      draft(g, d, (s, inset) => centred(s, () => {
        s.lineJoin = 'miter'; s.lineWidth = 20 - inset * 2; diamond(s, 1); s.stroke();
        keyhole(s, 1); s.fill();
        if (inset) { s.globalCompositeOperation = 'destination-out'; s.lineWidth = inset * 1.6; s.stroke(); }
      }));
    },
    wear(g, d) { nicks(g, d, 14, '#dfe9f5', .6, 4); }
  };

  function bluePaper(g, d, base) {
    fill(g, base);
    tile(g, clouds(), 'overlay', .4, d, 620);
    tile(g, clouds(), 'soft-light', .4, d, 170);
    for (const [gap, a] of [[16, .1], [80, .16]]) {
      g.fillStyle = 'rgba(205,226,255,' + a + ')';
      for (let x = gap; x < W; x += gap) g.fillRect(x - .5, 0, 1, H);
      for (let y = gap - 8; y < H; y += gap) g.fillRect(0, y - .5, W, 1);
    }
    hairs(g, d, 500, '#dbe9ff', .12, 18, .9, 0, 3.2);
    crease(g, d, W / 2 + 4, -4, W / 2 - 3, H + 4, '#d7e6fb', '#0b2450', .55);
    crease(g, d, -4, H / 2 - 3, W + 4, H / 2 + 4, '#d7e6fb', '#0b2450', .55);
    tile(g, grain(), 'overlay', .25, d);
    rim(g, d, '#bcd2ee', .42, 14);
    rim(g, d, '#08204a', .5, 44);
  }

  // Thin lines that run on past every stroke, as a draftsman leaves them.
  function construction(g, strokes) {
    g.save();
    g.strokeStyle = 'rgba(214,232,255,.42)'; g.lineWidth = 1; g.lineCap = 'butt';
    for (const stroke of strokes) for (const { x, y, n } of pieces(stroke)) {
      for (const [a, b] of [[0, 1], [n - 1, n - 2]]) {
        const dx = x[a] - x[b], dy = y[a] - y[b], l = Math.hypot(dx, dy) || 1;
        g.beginPath(); g.moveTo(x[a], y[a]); g.lineTo(x[a] + dx / l * 46, y[a] + dy / l * 46); g.stroke();
      }
    }
    g.restore();
  }

  // Ruled lines at 45 degrees over a thin wash of white.
  const hatching = () => once('hatching', () => canvas(W, H, g => {
    fill(g, 'rgba(255,255,255,.34)');
    g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = 2.1;
    g.beginPath();
    for (let x = -H; x < W; x += 7) { g.moveTo(x, H); g.lineTo(x + H, 0); }
    g.stroke();
  }));

  // An outlined shape with hatching inside. shape(s, inset) paints it, inset pixels smaller all round.
  function draft(g, d, shape) {
    const s = sheet(0), inner = sheet(1);
    s.strokeStyle = s.fillStyle = inner.strokeStyle = inner.fillStyle = '#fff';
    shape(s, 0);
    shape(inner, 3.6);
    lay(s, inner.canvas, 'destination-out');
    lay(inner, hatching(), 'source-in');
    lay(s, inner.canvas);
    tint(s, '#f3f8ff');
    tile(s, dust(), 'destination-out', .8, d);
    lay(g, s.canvas, 'source-over', .97);
  }

  // ---- ticket: stamped ink on pulp ----

  MAKE.ticket = {
    loose: .6,
    face(g, d) { pulp(g, d, '#d99a80', '#a8503c', .22); bites(g); },
    back(g, d) { pulp(g, d, '#2b2450', '#8177b8', .5); bites(g); },
    number(g, strokes, d, what) {
      stamp(g, d, '#1a1236', s => { s.lineCap = 'butt'; s.lineJoin = 'miter'; s.miterLimit = 2.2; lines(s, strokes, 42 * slim(what)); });
    },
    emblem(g, d) { stamp(g, d, '#e6ab8d', s => emblem(s, 14)); },
    wear(g, d) { nicks(g, d, 10, '#f0c4a8', .5, 4); }
  };

  // Cheap coloured paper printed with a pale net of waves.
  function pulp(g, d, base, line, strong) {
    fill(g, base);
    tile(g, clouds(), 'overlay', .26, d, 560);
    g.save();
    g.strokeStyle = line; g.globalAlpha = strong; g.lineWidth = 1;
    for (const side of [1, -1]) for (let y = -20; y < H + 20; y += 9) {
      g.beginPath();
      for (let x = 0; x <= W; x += 8) g.lineTo(x, y + side * Math.sin(x / 38 + y * .011) * 13);
      g.stroke();
    }
    g.restore();
    hairs(g, d, 500, '#fff1e2', .25, 14, 1, 0, 3.2);
    hairs(g, d, 400, '#54281b', .24, 14, 1, 0, 3.2);
    tile(g, grain(), 'overlay', .3, d);
    specks(g, d, 40, '#4b2216', .45, .5, 2);
    crease(g, d, -4, H * .7, W * .5, H + 4, '#ffe2cd', '#6b3322', .55);
    rim(g, d, '#5a2a1c', .4, 26, 'multiply');
  }

  // Half holes along the top and bottom, where it was torn off the roll.
  function bites(g) {
    g.fillStyle = '#10130e';
    for (const y of [0, H]) for (let x = 8; x < W; x += 19) { g.beginPath(); g.arc(x, y, 5.6, 0, TAU); g.fill(); }
  }

  // A rubber stamp: a little blotchy inside, darker where the ink was squeezed to the edge.
  function stamp(g, d, ink, shape) {
    const s = sheet(0), edge = sheet(1);
    for (const q of [s, edge]) { q.strokeStyle = q.fillStyle = ink; shape(q); }
    tile(s, patches(), 'destination-out', .24, d, 210);
    tile(s, dust(), 'destination-out', .6, d);
    s.globalCompositeOperation = 'destination-out';
    specks(s, d, 420, '#000', .6, .4, 1.7);
    // the edge: the form minus a soft copy of itself
    lay(edge, blur(edge.canvas, 3), 'destination-out', .92);
    lay(g, s.canvas, 'source-over', .13, 5, 4);
    lay(g, s.canvas, 'source-over', .96);
    lay(g, edge.canvas, 'source-over', .9);
  }

  // ---- xray: finger bones on film ----

  MAKE.xray = {
    loose: .5,
    face(g, d) { film(g, d, '#0a1a28'); },
    back(g, d) { film(g, d, '#060d15'); },
    number(g, strokes, d, what) {
      const all = [];
      for (const stroke of strokes) all.push(...pieces(stroke));
      bones(g, d, all, 46 * slim(what));
    },
    emblem(g, d) {
      bones(g, d, sides(1.04, .95), 40);
      // the keyhole is a piece of metal, so it shows solid white
      const s = sheet(0);
      s.fillStyle = '#eefaff';
      centred(s, () => { keyhole(s, 1); s.fill(); });
      lay(g, blur(s.canvas, 2), 'screen', .5);
      lay(g, s.canvas, 'source-over', .95);
    }
  };

  function film(g, d, base) {
    fill(g, base);
    tile(g, clouds(), 'screen', .09, d, 600);
    rim(g, d, '#5f9fc0', .34, 64, 'screen');
    hairs(g, d, 60, '#cfeaf5', .22, 90, .8, 1.1, .8);
    hairs(g, d, 200, '#cfeaf5', .1, 14, .8, 0, 3.2);
    specks(g, d, 50, '#d8f0fa', .35, .4, 1.4);
    tile(g, grain(), 'overlay', .5, d);
  }

  // Lines turned into chains of small bones, with a shadow of flesh around them.
  function bones(g, d, all, width) {
    const flesh = sheet(1);
    flesh.strokeStyle = '#5f9dbb'; flesh.lineWidth = width * 1.6;
    for (const piece of all) { flesh.beginPath(); for (let i = 0; i < piece.n; i++) flesh.lineTo(piece.x[i], piece.y[i]); flesh.stroke(); }
    lay(g, blur(flesh.canvas, 3), 'screen', .26);
    const chain = [];
    for (const piece of all) {
      const count = Math.max(1, Math.round(piece.len / 100));
      for (let b = 0; b < count; b++) chain.push(...bone(piece, piece.len * b / count, piece.len * (b + 1) / count, width));
    }
    carve(chain, width);
    const s = sheet(0), f = cloudField(), o = (d.roll() * N) | 0;
    relief(s, (p, i, k) => {
      const deep = cut.inside[k], knob = cut.tag[k], x = k % W, y = (k / W) | 0;
      const shell = Math.exp(-(((deep - 3) / 3) ** 2)), sponge = cloudAt(f, x * 6 + o, y * 6) - .5;
      const v = clamp(.5 + .42 * shell + knob * (.2 + sponge * .5) - (1 - knob) * .24 * smooth(4, 12, deep) + sponge * .1, 0, 1);
      p[i] = mix(40, 232, v); p[i + 1] = mix(74, 247, v); p[i + 2] = mix(96, 255, v);
    });
    lay(g, blur(s.canvas, 1), 'screen', .55);
    lay(g, s.canvas, 'screen', .8);
  }

  // One bone between s0 and s1 of a line: two knuckles at each end of a thin shaft.
  // The tag tells the solid ends (1) from the hollow shaft (0).
  function bone(line, s0, s1, width) {
    const { x, y, nx, ny, s, n, p } = line, shaft = { x: [], y: [], p: [], tag: [] }, inset = width * .3 + 1.5, knuckles = [];
    const from = s0 + inset, to = Math.max(from + 2, s1 - inset);
    let first = -1, last = -1;
    for (let i = 0; i < n; i++) {
      if (s[i] < from || s[i] > to) continue;
      if (first < 0) first = i;
      last = i;
      const near = Math.max(Math.exp(-(((s[i] - from) / (width * .34)) ** 2)), Math.exp(-(((to - s[i]) / (width * .34)) ** 2)));
      shaft.x.push(x[i]); shaft.y.push(y[i]); shaft.tag.push(near);
      shaft.p.push((.56 + .26 * near) * clamp(p[i], .85, 1.1));
    }
    if (first < 0) return [];
    shaft.n = shaft.x.length;
    for (const i of [first, last]) for (const side of [-1, 1]) {
      const off = side * width * .2, cx = x[i] + nx[i] * off, cy = y[i] + ny[i] * off, size = .56 * clamp(p[i], .85, 1.1);
      knuckles.push({ x: [cx, cx + .1], y: [cy, cy], p: [size, size], tag: [1, 1], n: 2 });
    }
    return [shaft, ...knuckles];
  }

  // ---- velvet: gold foil on cloth ----

  MAKE.velvet = {
    loose: .35,
    face(g, d) { nap(g, d, '#451766'); },
    back(g, d) { nap(g, d, '#29114d'); },
    number(g, strokes, d, what) { foil(g, d, s => bodies(s, strokes, 40 * slim(what))); },
    emblem(g, d) {
      foil(g, d, s => { emblem(s, 10); centred(s, () => { s.lineWidth = 2.6; s.lineJoin = 'miter'; diamond(s, 1.22); s.stroke(); }); });
    }
  };

  // Pile that lies this way and that, darker where a hand has brushed it.
  function nap(g, d, base) {
    fill(g, base);
    tile(g, clouds(), 'overlay', .42, d, 700);
    tile(g, clouds(), 'soft-light', .4, d, 340);
    hairs(g, d, 2400, '#e2bcff', .13, 8, 1.1, 1.25, .3);
    hairs(g, d, 2400, '#08020f', .3, 8, 1.1, 1.25, .3);
    tile(g, grain(), 'overlay', .5, d);
    rim(g, d, '#c79df0', .3, 8);
  }

  // Foil pressed into cloth: a dent around it, creased gold inside, a few flakes missing.
  function foil(g, d, shape) {
    const s = sheet(0);
    s.fillStyle = s.strokeStyle = '#fff';
    shape(s);
    const dent = sheet(1);
    dent.drawImage(s.canvas, 0, 0);
    tint(dent, '#080110');
    lay(g, blur(dent.canvas, 2), 'source-over', .95, 0, 1);
    tint(dent, '#fff2bd');
    lay(g, dent.canvas, 'source-over', .5, -.8, .9);
    s.globalCompositeOperation = 'destination-out';
    specks(s, d, 150, '#000', .5, .3, 1.2);
    s.globalCompositeOperation = 'source-atop';
    s.drawImage(leaf(), -d.roll() * 120, -d.roll() * 120);
    lay(g, s.canvas);
  }

  // A sheet of crinkled gold leaf, larger than a card so that each cuts another part of it.
  // Its soft waves are worked out at half size.
  const leaf = () => once('leaf', () => canvas(W + 124, H + 124, (g, w, h) => {
    const f = cloudField(), d = dice(21);
    const waves = pixels(w / 2, h / 2, (p, i, x, y) => {
      const wave = .5 + .5 * Math.sin((x * 1.2 + y * 2) / 27 + cloudAt(f, x, y) * 2.2);
      ramp(p, i, GOLD, clamp(.16 + wave ** 1.3 * .8 + (cloudAt(f, x * 4, y * 4) - .5) * .12, 0, 1));
    });
    g.drawImage(waves, 0, 0, w, h);
    for (let k = 0; k < 90; k++) {
      let x = d.roll() * w, y = d.roll() * h, a = d.span(0, 3.2);
      g.strokeStyle = k % 2 ? 'rgba(255,250,220,.42)' : 'rgba(110,62,10,.3)'; g.lineWidth = d.span(.5, 1.3);
      g.beginPath(); g.moveTo(x, y);
      for (let j = 0; j < 4; j++) { a += d.span(-.7, .7); x += Math.cos(a) * 16; y += Math.sin(a) * 16; g.lineTo(x, y); }
      g.stroke();
    }
  }));

  // Colours along a scale from 0 to 1: [where, red, green, blue].
  const GOLD = [[0, 128, 76, 18], [.3, 188, 126, 38], [.62, 232, 180, 78], [.84, 250, 220, 138], [1, 255, 247, 214]];
  function ramp(p, i, stops, v) {
    let k = 1;
    while (k < stops.length - 1 && v > stops[k][0]) k++;
    const a = stops[k - 1], b = stops[k], t = clamp((v - a[0]) / (b[0] - a[0]), 0, 1);
    p[i] = mix(a[1], b[1], t); p[i + 1] = mix(a[2], b[2], t); p[i + 2] = mix(a[3], b[3], t); p[i + 3] = 255;
  }

  // ---- steel: milled into brushed plate ----

  MAKE.steel = {
    loose: .15, metal: true,
    face(g, d) { plate(g, d, '#a6aeb4'); },
    back(g, d) { plate(g, d, '#565e65'); },
    number(g, strokes, d, what) {
      const all = [];
      for (const stroke of strokes) for (const piece of pieces(stroke)) all.push(steady(piece, weight(stroke)));
      milled(g, all, 38 * slim(what));
    },
    emblem(g) { milled(g, [...sides(1, 1), ...keyLines()], 15, HOLE * 2.1); },
    wear(g, d) { nicks(g, d, 6, '#e3eaee', .8, 4); nicks(g, d, 6, '#1d2226', .8, 3); }
  };

  function plate(g, d, base) {
    fill(g, base);
    const q = g.createLinearGradient(0, 0, 0, H);
    for (let i = 0; i <= 8; i++) q.addColorStop(i / 8, rgba(i % 2 ? '#ffffff' : '#000000', d.span(.03, .13)));
    fill(g, q);
    hairs(g, d, 1300, '#ffffff', .2, 380, 1, 0, .008);
    hairs(g, d, 1300, '#1b2227', .2, 380, 1, 0, .008);
    tile(g, clouds(), 'soft-light', .35, d, 600);
    hairs(g, d, 16, '#f4fbff', .7, 120, 1, .6, 1.5);
    hairs(g, d, 16, '#10151a', .5, 120, 1, .6, 1.5);
    dings(g, d, 7, 2, 5.5);
    chamfer(g, 5, 'rgba(244,250,255,.5)', 'rgba(8,12,16,.5)');
  }

  // A cut edge all round a metal plate: the sides that face the lamp are bright.
  function chamfer(g, wide, light, dark) {
    const inner = [[wide, wide], [W - wide, wide], [W - wide, H - wide], [wide, H - wide]], outer = [[0, 0], [W, 0], [W, H], [0, H]];
    [light, light, dark, dark].forEach((colour, i) => {
      const j = (i + 1) % 4;
      g.beginPath();
      for (const q of [outer[i], outer[j], inner[j], inner[i]]) g.lineTo(q[0], q[1]);
      g.closePath(); g.fillStyle = colour; g.fill();
    });
  }

  // The same line pressed evenly, as a machine does.
  function steady(piece, press) { piece.p.fill(press); return piece; }

  // The keyhole as lines for carving: a round head and a foot that widens. Widths are for a 15 px tool.
  // The foot is tagged so that squareFoot() finds it again.
  function keyLines() {
    const k = HOLE / 7.5, x = W / 2, top = H / 2 - HOLE * .82;
    return [
      { x: [x, x], y: [top, top + .1], p: [k, k], n: 2 },
      { x: [x, x], y: [H / 2, H / 2 + 33.6], p: [k * .42, k], tag: [1, 1], n: 2 }
    ];
  }

  // A flat pocket cut into metal: a shaded wall towards the light, a bright one across from it, a dark floor.
  function milled(g, all, width, foot) {
    carve(all, width);
    if (foot) squareFoot(H / 2 + foot);
    const s = sheet(0), f = cloudField(), wall = 4.5;
    relief(s, (p, i, k) => {
      const lit = litAt(k), deep = cut.inside[k];
      const side = 14 + 14 * (1 + lit) + 215 * smooth(0, 1, lit) ** 1.4;
      const shade = lit < 0 ? 1 + .7 * lit * (1 - smooth(wall, 15, deep)) : 1 + .5 * lit * (1 - smooth(wall, 11, deep));
      const floor = (30 + (cloudAt(f, k % W, ((k / W) | 0) * 7) - .5) * 16) * shade;
      const v = mix(side, floor, smooth(wall - .8, wall + .8, deep));
      p[i] = v * .93; p[i + 1] = v; p[i + 2] = v * 1.07;
    });
    lip(g, s.canvas, 'rgba(255,255,255,.9)', 'rgba(0,0,0,.45)');
    lay(g, s.canvas);
  }

  // Cuts the rounded end of the keyhole's foot straight at row y.
  function squareFoot(y) {
    for (let k = W * (H / 2 | 0); k < W * H; k++) {
      const left = y - ((k / W) | 0);
      if (!cut.tag[k] || left >= cut.inside[k]) continue;
      cut.depth[k] *= clamp(left / cut.inside[k], 0, 1);
      cut.inside[k] = left; cut.ux[k] = 0; cut.uy[k] = -1;
    }
  }

  // The burr around a cut: bright on the side away from the lamp, dark on the near side.
  function lip(g, shape, light, dark) {
    const s = sheet(1);
    s.drawImage(shape, 0, 0);
    tint(s, light);
    lay(g, s.canvas, 'source-over', 1, -LIGHT[0] * 2.1, -LIGHT[1] * 2.1);
    tint(s, dark);
    lay(g, s.canvas, 'source-over', 1, LIGHT[0] * 1.6, LIGHT[1] * 1.6);
  }

  // ---- neon: glass tubes on a black board ----

  const PINK = ['#ff2673', '#ff86b4', '#fff0f6'], BLUE = ['#12c4ff', '#8ce9ff', '#f2fdff'];

  MAKE.neon = {
    loose: .4,
    face(g, d) { board(g, d); },
    back(g, d) { board(g, d); },
    number(g, strokes, d, what) {
      const s = sheet(2), holders = sheet(4), thick = 19 * slim(what), all = strokes.map(pieces);
      for (const stroke of strokes) { trace(s, stroke); glass(s, thick * mix(1, weight(stroke), .5), PINK); }
      strokes.forEach((stroke, i) => fittings(holders, all, i, thick, same(stroke[0], stroke[stroke.length - 1])));
      return glowing(g, s, holders);
    },
    emblem(g) {
      const s = sheet(2);
      centred(s, () => {
        diamond(s, 1); glass(s, 15, BLUE);
        keyhole(s, .92); glass(s, 10, PINK);
      });
      return glowing(g, s, sheet(4));
    }
  };

  function board(g, d) {
    fill(g, '#121017');
    tile(g, clouds(), 'overlay', .5, d, 500);
    hairs(g, d, 200, '#b9a8c9', .13, 40, .8, 0, 3.2);
    specks(g, d, 90, '#cbbfd6', .22, .4, 1.3);
    tile(g, grain(), 'overlay', .35, d);
    rim(g, d, '#5a4a6b', .4, 7);
  }

  // Strokes the current path as lit glass: from the coloured wall through bright gas to a white heart.
  function glass(g, thick, [wall, gas, heart]) {
    g.lineCap = 'round'; g.lineJoin = 'round';
    const coat = (k, colour) => { g.lineWidth = thick * k; g.strokeStyle = colour; g.stroke(); };
    coat(1, wall); coat(.84, blend(wall, gas, .3)); coat(.7, blend(wall, gas, .7));
    coat(.56, blend(gas, heart, .1)); coat(.42, blend(gas, heart, .6)); coat(.28, heart);
  }

  // The hardware on stroke number who: a black cap on each end that stands alone, and thin wire clips.
  function fittings(g, all, who, thick, loop) {
    const own = all[who], end = own[own.length - 1];
    g.lineCap = 'butt';
    if (!loop) for (const [q, i, way] of [[own[0], 0, 1], [end, end.n - 1, -1]]) {
      if (standsAlone(all, q, i, thick * 1.5)) cap(g, q.x[i], q.y[i], q.ny[i] * way, -q.nx[i] * way, thick);
    }
    for (const q of own) {
      const i = Math.round(q.n * .55), nx = q.nx[i] * thick * .68, ny = q.ny[i] * thick * .68;
      if (q.len > 100) bar(g, q.x[i] - nx, q.y[i] - ny, q.x[i] + nx, q.y[i] + ny, 2.6, 'rgba(26,20,30,.85)');
    }
  }

  // Whether no tube comes close to step i of piece q, apart from the stretch it belongs to.
  function standsAlone(all, q, i, close) {
    const meets = (p, k) => Math.hypot(p.x[k] - q.x[i], p.y[k] - q.y[i]) < close && !(p === q && Math.abs(p.s[k] - q.s[i]) < 60);
    return !all.some(stroke => stroke.some(p => p.x.some((_, k) => meets(p, k))));
  }

  function bar(g, x0, y0, x1, y1, wide, colour) {
    g.strokeStyle = colour; g.lineWidth = wide;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  }

  // A rubber cap over the end of a tube that runs off in the direction tx, ty: body, a glint along it, a ring.
  function cap(g, x, y, tx, ty, thick) {
    const side = thick * .3, r = thick * .7;
    bar(g, x - tx * 11, y - ty * 11, x + tx * 9, y + ty * 9, thick * 1.25, '#0e0b12');
    bar(g, x - tx * 10 + ty * side, y - ty * 10 - tx * side, x + tx * 7 + ty * side, y + ty * 7 - tx * side, 2.2, 'rgba(214,196,224,.4)');
    bar(g, x + tx * 9 - ty * r, y + ty * 9 + tx * r, x + tx * 9 + ty * r, y + ty * 9 - tx * r, 2.4, '#4c4354');
  }

  // Lays lit tubes on the board with their halo, hardware on top, and returns the glow picture.
  function glowing(g, tubes, holders) {
    const halo = (q, k) => {
      lay(q, blur(tubes.canvas, 5), 'lighter', .6 * k);
      lay(q, blur(tubes.canvas, 3), 'lighter', .7 * k);
      lay(q, tubes.canvas);
      lay(q, holders.canvas);
    };
    halo(g, 1);
    return canvas(W, H, q => { fill(q, '#000'); halo(q, .8); deepen(q, '#ff8fb8'); });
  }

  // Glow is added to a card the lamp already lights, so it is kept darker and richer than the card itself.
  function deepen(g, colour) {
    g.globalCompositeOperation = 'multiply';
    fill(g, colour);
    g.globalCompositeOperation = 'source-over';
  }

  // ---- molten: lava in cracked rock ----

  MAKE.molten = {
    loose: .9,
    face(g, d) { g.drawImage(rock(), 0, 0); rim(g, d, '#000000', .6, 40); },
    back(g, d) { g.drawImage(rock(), 0, 0); lay(g, clouds(), 'multiply', .5); rim(g, d, '#000000', .7, 50); },
    number(g, strokes, d, what) {
      return lava(g, d, (s, k) => {
        for (const stroke of strokes) for (const piece of pieces(stroke)) fissure(s, piece, 38 * slim(what) * k);
      });
    },
    emblem(g, d) { return lava(g, d, (s, k) => emblem(s, 17 * (.35 + .65 * k))); }
  };

  // The plates of the rock: scattered middles, each with its own tone. Gives back a function that tells
  // for a pixel the tone of its plate, and how far it is from the crack to the next one (gap).
  function plates() {
    const cell = 50, cols = 9, rows = 12, sx = [], sy = [], tone = [], q = dice(41), f = cloudField();
    for (let i = 0; i < cols * rows; i++) {
      sx.push(((i % cols) - 1 + q.span(.12, .88)) * cell);
      sy.push((((i / cols) | 0) - 1 + q.span(.12, .88)) * cell);
      tone.push(q.span(.72, 1.18));
    }
    const out = { gap: 0, tone: 0 };
    return (x, y) => {
      const wx = x + (cloudAt(f, x * 2, y * 2) - .5) * 26, wy = y + (cloudAt(f, x * 2 + 99, y * 2 + 31) - .5) * 26;
      const cx = (wx / cell | 0) + 1, cy = (wy / cell | 0) + 1;
      let a = 1e9, b = 1e9, who = 0;
      for (let r = cy - 1; r <= cy + 1; r++) for (let c = cx - 1; c <= cx + 1; c++) {
        const k = clamp(r, 0, rows - 1) * cols + clamp(c, 0, cols - 1), dx = sx[k] - wx, dy = sy[k] - wy, far = dx * dx + dy * dy;
        if (far < a) { b = a; a = far; who = k; } else if (far < b) b = far;
      }
      out.gap = Math.sqrt(b) - Math.sqrt(a); out.tone = tone[who];
      return out;
    };
  }

  // Rock in one go, together with the picture of its cracks when they glow.
  function layRock() {
    const at = plates(), f = cloudField();
    kept.hotCracks = canvas(W, H);
    const hot = kept.hotCracks.getContext('2d'), image = hot.createImageData(W, H), h = image.data;
    const stone = pixels(W, H, (p, i, x, y) => {
      const { gap, tone } = at(x, y), core = 1 - smooth(0, 3, gap);
      h[i] = 255; h[i + 1] = 60 + core * 130; h[i + 2] = 8 + core * 50; h[i + 3] = (1 - smooth(1, 7, gap)) * 255;
      const u = x * 2 + y, v = y * 2 - x;      // turned, so that the noise has no upright weave
      const bump = (cloudAt(f, u, v) - cloudAt(f, u - 5, v + 6)) * 150 + (cloudAt(f, u * 3, v * 3) - .5) * 24;
      const light = (52 * tone + bump) * smooth(1, 6, gap) + 5;
      p[i] = light * 1.02; p[i + 1] = light * .92; p[i + 2] = light * .88; p[i + 3] = 255;
    });
    hot.putImageData(image, 0, 0);
    return stone;
  }

  const rock = () => once('rock', layRock);
  const hotCracks = () => { rock(); return kept.hotCracks; };

  // A ragged split along a line.
  function fissure(g, piece, width) {
    const f = cloudField(), { s, p, x, y, n } = piece;
    const edge = (i, side) => width / 2 * p[i] * (.72 + .62 * cloudAt(f, (s[i] * 3.2 + side * 90 + 17) | 0, side * 40));
    ribbon(g, piece, i => edge(i, 0), i => edge(i, 1));
    g.fill();
    for (const i of [0, n - 1]) { g.beginPath(); g.arc(x[i], y[i], edge(i, 0) * .9, 0, TAU); g.fill(); }
  }

  // Lava in a split: the rock around it glows in its cracks, its edge is burnt, and crust drifts on it.
  // shape(s, k) paints the split k times as wide.
  function lava(g, d, shape) {
    const mask = sheet(0);
    mask.fillStyle = mask.strokeStyle = '#ff5a0a';
    shape(mask, 1);
    const heat = sheet(4).canvas;
    lay(heat.getContext('2d'), blur(mask.canvas, 5));
    const cracks = sheet(1);
    cracks.drawImage(hotCracks(), 0, 0);
    lay(cracks, heat, 'destination-in'); lay(cracks, heat, 'destination-in');
    lay(g, heat, 'lighter', .5);
    lay(g, cracks.canvas, 'lighter');
    const burnt = sheet(3);
    burnt.drawImage(mask.canvas, 0, 0); tint(burnt, '#0a0302');
    for (const [dx, dy] of [[-3, -3], [3, 3], [3, -3], [-3, 3]]) lay(g, burnt.canvas, 'source-over', .7, dx, dy);
    const flow = melt(d, shape);
    lay(g, flow);
    return canvas(W, H, q => {
      fill(q, '#000');
      lay(q, heat, 'lighter', .35);
      lay(q, cracks.canvas, 'lighter', .8);
      lay(q, flow);
      deepen(q, '#ff8a4a');
    });
  }

  // The melt itself, from the outside in: red, orange, yellow, nearly white, then crust.
  function melt(d, shape) {
    const flow = sheet(2);
    flow.fillStyle = flow.strokeStyle = '#d42c04';
    shape(flow, 1);
    for (const [k, colour, soft] of [[.78, '#ff6a10', 2], [.5, '#ffb52e', 2], [.24, '#fff0a0', 1]]) {
      const inner = sheet(3);
      inner.fillStyle = inner.strokeStyle = colour;
      shape(inner, k);
      lay(flow, blur(inner.canvas, soft), 'source-atop');
    }
    flow.globalCompositeOperation = 'source-atop'; flow.globalAlpha = .9;
    flow.drawImage(crust(), -d.roll() * 100, -d.roll() * 100);
    return flow.canvas;
  }

  const crust = () => once('crust', () => {
    const f = cloudField();
    return pixels(W + 100, H + 100, (p, i, x, y) => {
      const u = x * 2 + y, w = y * 2 - x, v = cloudAt(f, u, w) * .62 + cloudAt(f, u * 3 + 50, w * 3) * .38;
      p[i] = 44; p[i + 1] = 11; p[i + 2] = 5; p[i + 3] = smooth(.55, .66, v) * 245;
    });
  });

  // ---- gold: cut deep into a solid plate ----

  MAKE.gold = {
    loose: .12, metal: true,
    face(g, d) { bullion(g, d, ['#b07a1c', '#cc942c', '#efc452', '#fff3bf'], H * 1.35); },
    back(g, d) { bullion(g, d, ['#946010', '#b07a1e', '#d8a53a', '#fbe297'], H / 2); },
    number(g, strokes, d, what) {
      const all = [];
      for (const stroke of strokes) all.push(...pieces(stroke));
      return chiselled(g, all, 46 * slim(what));
    },
    emblem(g) { return chiselled(g, [...sides(1, 1.2), ...keyLines()], 15, HOLE * 2.1); }
  };

  // Polished plate: broad soft reflections, and fine rays cut into it from one point below or in the middle.
  function bullion(g, d, tones, from) {
    const q = g.createLinearGradient(-30, H, W + 30, 0);
    [0, .16, .27, .38, .55, .7, .8, .9, 1].forEach((at, i) => q.addColorStop(at, tones[[0, 2, 3, 2, 1, 2, 3, 2, 0][i]]));
    fill(g, q);
    tile(g, clouds(), 'soft-light', .4, d, 700);
    const below = from > H, n = below ? 700 : 260;
    g.save();
    g.translate(W / 2, from);
    g.lineWidth = 1;
    for (let i = 0; i < n; i++) {
      const x = Math.cos(i / n * TAU), y = Math.sin(i / n * TAU);
      if (below && y > -.5) continue;
      g.strokeStyle = i % 2 ? 'rgba(255,250,214,' + d.span(.1, .32) + ')' : 'rgba(120,72,6,' + d.span(.06, .2) + ')';
      g.beginPath(); g.moveTo(0, 0); g.lineTo(x * 640, y * 640); g.stroke();
    }
    g.restore();
    hairs(g, d, 26, '#fffbe0', .6, 90, .9, .6, 1.5);
    hairs(g, d, 20, '#6b4208', .4, 90, .9, .6, 1.5);
    chamfer(g, 7, 'rgba(255,250,222,.7)', 'rgba(92,52,4,.55)');
  }

  const GROOVE = [[0, 34, 15, 1], [.28, 84, 44, 6], [.55, 158, 98, 18], [.8, 224, 160, 50], [1, 255, 226, 132]];

  // A V-shaped cut: each wall is lighter or darker by the way it faces, and they meet in a dark line.
  function chiselled(g, all, width, foot) {
    carve(all, width);
    if (foot) squareFoot(H / 2 + foot);
    const s = sheet(0), f = cloudField();
    relief(s, (p, i, k) => {
      const lit = litAt(k), deep = cut.depth[k], x = k % W, y = (k / W) | 0;
      const toLine = deep > .1 ? cut.inside[k] / deep - cut.inside[k] : 9;      // pixels to the bottom of the cut
      let v = .37 + .37 * lit + (cloudAt(f, x * 3, y * 3) - .5) * .14 - deep * .1;
      if (lit > 0) v += .55 * lit * (1 - smooth(1.4, 3.4, cut.inside[k]));
      v = mix(.03, v, smooth(-.4, 2.6, toLine));
      ramp(p, i, GROOVE, clamp(v, 0, 1));
    });
    lip(g, s.canvas, 'rgba(255,250,222,1)', 'rgba(82,44,2,.75)');
    lay(g, s.canvas);
    // the plate gives back a little warmth of its own
    return canvas(W, H, q => { q.drawImage(g.canvas, 0, 0); deepen(q, '#8a5c14'); });
  }

  // ---- static: a live television picture ----

  MAKE.static = {
    loose: .3,
    face(g) { fill(g, '#0a0c0e'); },
    back(g) { fill(g, '#0a0c0e'); },
    number(g, strokes, d, what) {
      return broadcast(g, s => { s.lineCap = 'butt'; lines(s, strokes, 40 * slim(what)); }, 1, seedOf('tv' + what));
    },
    emblem(g) { return broadcast(g, s => emblem(s, 14), .62, 5); }
  };

  // Snow on a dead channel, with a little colour noise in it.
  const snow = () => once('snow', () => {
    const d = dice(3);
    let run = 0, v = 0, warm = 0;
    return pixels(N, N, (p, i) => {
      if (run-- <= 0) { run = d.roll() * 4; v = d.roll() ** 1.6 * 225; warm = d.span(-22, 22); }
      p[i] = v + warm; p[i + 1] = v; p[i + 2] = v - warm + 6; p[i + 3] = 255;
    });
  });

  // A test card far behind the snow, so the picture has colour in it.
  const testCard = () => once('testCard', () => canvas(W, H, g => {
    const colours = ['#b9bcc0', '#b8b21c', '#12b3b6', '#14a83a', '#b21cb0', '#b81d24', '#2230c0'];
    colours.forEach((colour, i) => { g.fillStyle = colour; g.fillRect(i * W / 7, 0, W / 7 + 1, H); });
  }));

  // Dark lines and dark corners of the tube, laid over every picture.
  const tubeGlass = () => once('tubeGlass', () => canvas(W, H, g => {
    g.fillStyle = 'rgba(0,0,0,.26)';
    for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1.2);
    const q = g.createRadialGradient(W / 2, H / 2, 130, W / 2, H / 2, 296);
    q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(.7, 'rgba(0,0,0,.4)'); q.addColorStop(1, 'rgba(0,0,0,.95)');
    fill(g, q);
  }));

  // The sign as it is sent out: white, with red and blue beside it that do not quite meet.
  function signal(shape) {
    const s = sheet(0);
    s.fillStyle = s.strokeStyle = '#fff';
    shape(s);
    return canvas(W, H, g => {
      const part = sheet(1);
      part.drawImage(s.canvas, 0, 0); tint(part, '#000');
      lay(g, blur(part.canvas, 3), 'source-over', .95);
      for (const [colour, off] of [['#ff1f45', -6], ['#12dcff', 6], ['#f6fbff', 0]]) {
        tint(part, colour);
        lay(g, part.canvas, off ? 'lighter' : 'source-over', .92, off);
      }
      lay(g, blur(s.canvas, 4), 'lighter', .22);
    });
  }

  // Paints the picture, and hands back a function that paints it again for another moment.
  function broadcast(g, shape, bright, seed) {
    const sign = signal(shape);
    let shown = -1;
    const show = t => {
      const rate = LL.calm ? 3 : 14, now = Math.floor(t * rate);
      if (now === shown) return false;
      shown = now;
      picture(g, sign, bright, dice(seed + now * 131), t, (seed >>> 0) % 173);
      return true;
    };
    show(0);
    return { same: true, show };
  }

  // Bands where the test card breaks through, drifting down and jumping now and then.
  function colourBursts(g, bright, d, t, shift) {
    for (let i = 0; i < 3; i++) {
      const y = ((i * 171 + shift + t * (31 + i * 17)) % (H + 60)) - 60 + d.span(-3, 3);
      const tall = 16 + (i * 23) % 40 + d.span(-4, 4), off = d.span(-14, 14);
      g.globalAlpha = bright * d.span(.5, .72);
      g.drawImage(testCard(), 0, 0, W, 40, off - 14, y, W + 28, tall);
    }
    g.globalAlpha = 1;
  }

  // Broad pale bands that roll slowly up the screen.
  function rollBars(g, bright, t) {
    const span = H + 90;
    for (let i = 0; i < 5; i++) {
      const y = ((i * 131 + 60 - t * 46) % span + span) % span - 90, tall = 24 + (i * 37) % 60;
      const q = g.createLinearGradient(0, y, 0, y + tall);
      q.addColorStop(0, rgba('#cedce6', 0)); q.addColorStop(.5, rgba('#cedce6', .17 * bright)); q.addColorStop(1, rgba('#cedce6', 0));
      g.fillStyle = q; g.fillRect(0, y, W, tall);
    }
  }

  // The sign in slices, some of them knocked sideways. Now and then they fly further, but never in the first
  // picture, which is the one that stays if nobody asks for another.
  function tornSign(g, sign, d, t) {
    const far = d.chance(LL.calm ? .04 : .3) && t > 0 ? 20 : 7;
    for (let y = 0; y < H;) {
      const tall = Math.min(H - y, Math.ceil(d.span(8, 60))), off = d.chance(.2) ? d.span(-far, far) : d.span(-1.2, 1.2);
      g.drawImage(sign, 0, y, W, tall, off, y, W, tall);
      y += tall;
    }
  }

  function picture(g, sign, bright, d, t, shift) {
    fill(g, '#0c0e11');
    lay(g, testCard(), 'source-over', .1 * bright);
    colourBursts(g, bright, d, t, shift);
    tile(g, snow(), 'lighter', .52 * bright, d, 320);
    rollBars(g, bright, t);
    tornSign(g, sign, d, t);
    tile(g, snow(), 'overlay', .16, d, 300);
    g.drawImage(tubeGlass(), 0, 0);
  }

  // ==== stains, for the paper ==============================================================

  // The outline a spill leaves when it dries.
  function tideMark(g, d, colour, alpha) {
    const x = d.chance(.5) ? d.span(-20, 50) : W - d.span(-20, 50), y = d.span(0, H), r = d.span(90, 150);
    const waves = [3, 5, 9].map(n => [n, d.span(.04, .18) * 3 / n, d.span(0, TAU)]);
    g.save();
    g.globalCompositeOperation = 'multiply';
    g.beginPath();
    for (let i = 0; i < 60; i++) {
      const a = i / 60 * TAU, q = r * waves.reduce((sum, [n, tall, from]) => sum + tall * Math.sin(a * n + from), 1);
      g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    g.closePath();
    g.fillStyle = g.strokeStyle = colour;
    g.globalAlpha = alpha * .3; g.fill();
    g.globalAlpha = alpha * .4; g.lineWidth = 5; g.stroke();
    g.globalAlpha = alpha; g.lineWidth = 1.2; g.stroke();
    g.restore();
  }

  // Broad horizontal smears, as wet hands leave.
  function smears(g, d, colour, alpha) {
    const s = sheet(3);
    for (let i = 0; i < 4; i++) {
      const y = d.span(0, H), tall = d.span(12, 46), q = s.createLinearGradient(0, y - tall, 0, y + tall);
      q.addColorStop(0, rgba(colour, 0)); q.addColorStop(.5, rgba(colour, d.span(.5, 1))); q.addColorStop(1, rgba(colour, 0));
      s.fillStyle = q; s.fillRect(0, y - tall, W, tall * 2);
    }
    tile(s, patches(), 'destination-out', .8, d, 300);
    lay(g, s.canvas, 'multiply', alpha);
  }

  // ==== the penalty card ==================================================================

  function overGround(g, d) {
    fill(g, '#4d1018');
    tile(g, clouds(), 'overlay', .5, d, 420);
    tile(g, clouds(), 'multiply', .3, d, 210);
    hairs(g, d, 260, '#c98a80', .1, 18, .9, 0, 3.2);
    hairs(g, d, 60, '#1b0306', .4, 90, 1, 1.2, .8);
    tile(g, grain(), 'overlay', .28, d);
    rim(g, d, '#160205', .75, 40);
  }

  // The hook is gone over three times in a hurry, so its lines never quite meet.
  function paintOver() {
    const d = dice(77), map = canvas(W, H), g = map.getContext('2d'), s = sheet(2), pale = '#eadfce';
    overGround(g, d);
    for (const [width, loose, dry] of [[18, .4, .3], [7, 1.6, .8], [4, 2.6, 1]]) {
      const strokes = HOOK.map(stroke => place(stroke, 0, 1, .03, d, loose));
      s.drawImage(brushwork(strokes, width, d, [pale, '#c9b7a6'], dry).canvas, 0, 0);
    }
    s.fillStyle = pale;
    for (const tip of HOOK_TIPS) {
      const line = curve(place(tip, 0, 1, .03, d, .2));
      ribbon(s, line, i => 8.5 * line.p[i]); s.fill();
    }
    s.globalCompositeOperation = 'destination-out';
    hairs(s, d, 260, '#000', .5, 26, 1, 1.4, .5);
    tile(s, dust(), 'destination-out', .5, d);
    lay(g, s.canvas, 'source-over', .95);
    nicks(g, d, 14, '#8d3a3e', .5, 4);
    return { map, glow: null, frame: null };
  }

  // ==== the calls =========================================================================

  const grounds = {};
  function groundOf(id, side) {
    const name = id + side;
    return grounds[name] || (grounds[name] = canvas(W, H, g => MAKE[id][side](g, dice(seedOf(name)))));
  }

  // Turns the ground over at random so that a hand of cards does not repeat itself.
  // Metal stays as it is: its bevels are lit from one side.
  function layGround(g, ground, d, fixed) {
    const sx = d.chance(.5) && !fixed ? -1 : 1, sy = d.chance(.5) && !fixed ? -1 : 1;
    centred(g, () => { g.scale(sx, sy); g.drawImage(ground, -W / 2, -H / 2); });
  }

  function paint(id, what) {
    if (what === 'over') return paintOver();
    const name = MAKE[id] ? id : 'paper', skin = MAKE[name], d = dice(seedOf(name + what));
    const back = what === 'back', map = canvas(W, H), g = map.getContext('2d');
    g.lineCap = 'round'; g.lineJoin = 'round';
    layGround(g, groundOf(name, back ? 'back' : 'face'), d, skin.metal);
    const lit = back ? skin.emblem(g, d) : skin.number(g, handOf(what, d, skin.loose), d, what);
    if (skin.wear) skin.wear(g, d);
    if (lit && lit.same) return { map, glow: map, frame: lit.show };
    return { map, glow: lit || null, frame: null };
  }

  LL.TIERS = {
    common: { name: 'Common', ink: '#a9a59a' },
    rare: { name: 'Rare', ink: '#5aa5e6' },
    premium: { name: 'Premium', ink: '#b57bf0' },
    legendary: { name: 'Legendary', ink: '#f2a93b' },
    mythic: { name: 'Mythic', ink: '#ff4664' }
  };

  // rough and metal are for MeshStandardMaterial, edge is the colour of the card's side,
  // glowK is how strongly the glow picture shines (times live()).
  const OVER = { rough: .9, metal: 0, edge: '#2b090d', glowK: 0 };      // the penalty card, whatever the skin
  LL.SKINS = [
    { id: 'paper', name: 'Paper', tier: 'common', price: 0, rough: .95, metal: 0, edge: '#a8a28f', glowK: 0 },
    { id: 'slate', name: 'Slate', tier: 'common', price: 150, rough: .85, metal: 0, edge: '#2b3136', glowK: 0 },
    { id: 'cardboard', name: 'Cardboard', tier: 'common', price: 250, rough: .95, metal: 0, edge: '#8b6a42', glowK: 0 },
    { id: 'blueprint', name: 'Blueprint', tier: 'rare', price: 500, rough: .85, metal: 0, edge: '#a9c3e4', glowK: 0 },
    { id: 'ticket', name: 'Ticket', tier: 'rare', price: 600, rough: .9, metal: 0, edge: '#c48a72', glowK: 0 },
    { id: 'xray', name: 'X-Ray', tier: 'rare', price: 750, rough: .45, metal: 0, edge: '#0c1a26', glowK: 0 },
    { id: 'velvet', name: 'Velvet', tier: 'premium', price: 1200, rough: .8, metal: .05, edge: '#c79a3e', glowK: 0 },
    { id: 'steel', name: 'Steel', tier: 'premium', price: 1500, rough: .42, metal: .45, edge: '#b4bcc2', glowK: 0 },
    { id: 'neon', name: 'Neon', tier: 'premium', price: 1800, rough: .6, metal: 0, edge: '#2a1a2a', glowK: 1 },
    { id: 'molten', name: 'Molten', tier: 'legendary', price: 3200, rough: .8, metal: 0, edge: '#7a2408', glowK: 1 },
    { id: 'gold', name: 'Gold', tier: 'legendary', price: 4000, rough: .36, metal: .45, edge: '#e2b24a', glowK: .3 },
    { id: 'static', name: 'Static', tier: 'mythic', price: 8000, rough: .35, metal: 0, edge: '#101416', glowK: .8 }
  ];

  // ---- how strongly a skin glows at time t ----

  // A fixed random number for step n of a skin's flicker.
  const chanceAt = (n, salt) => dice(Math.imul(n | 0, 7919) + salt).roll();

  const LIVE = {
    // now and then the tube stutters for a third of a second
    neon(t) {
      const spell = Math.floor(t / 7), into = t - spell * 7 - 1 - chanceAt(spell, 3) * 5;
      const hum = 1 + .02 * Math.sin(t * 47);
      if (into < 0 || into > .34) return hum;
      return hum * mix(1, [.35, .9, .2, 1, .5, .95][Math.floor(into / .06)] || 1, LL.calm ? .25 : 1);
    },
    // it breathes slowly
    molten: t => 1 + (LL.calm ? .6 : 1) * (.2 * Math.sin(t * 1.15) + .08 * Math.sin(t * 2.7 + 1)),
    gold: () => 1,
    static(t) {
      const swing = LL.calm ? .07 : .2;
      return 1 - swing + swing * 2 * chanceAt(Math.floor(t * (LL.calm ? 4 : 16)), 8);
    }
  };

  const live = (id, t) => LIVE[id] ? clamp(LIVE[id](t), 0, 1.5) : 0;

  // ==== the store picture =================================================================
  // A back and two faces (10 and 11 make 21) fanned out on felt under one warm lamp.
  const PW = 480, PH = 320;

  // How each skin answers the lamp: strength of the sheen, how sharp its edge is (0 soft, 1 like glass),
  // and how it mixes. 'overlay' brightens polished metal but leaves the cuts in it dark.
  const SHEEN = {
    paper: [.05, 0, 'screen'], slate: [.09, .1, 'screen'], cardboard: [.05, 0, 'screen'],
    blueprint: [.08, 0, 'screen'], ticket: [.07, 0, 'screen'], xray: [.26, .8, 'screen'],
    velvet: [.16, .1, 'screen'], steel: [.75, .5, 'overlay'], neon: [.14, .8, 'screen'],
    molten: [.07, .1, 'screen'], gold: [.9, .6, 'overlay'], static: [.24, .95, 'screen']
  };

  const feltTop = () => once('feltTop', () => canvas(PW, PH, g => {
    const d = dice(31);
    g.fillStyle = '#3d4d33'; g.fillRect(0, 0, PW, PH);
    g.globalCompositeOperation = 'overlay';
    g.globalAlpha = .55; g.drawImage(clouds(), -40, -60, 620, 620);
    g.globalAlpha = .5; for (let x = 0; x < PW; x += N) for (let y = 0; y < PH; y += N) g.drawImage(grain(), x, y);
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 1500; i++) {
      const x = d.roll() * PW, y = d.roll() * PH, a = d.span(0, 3.2);
      g.globalAlpha = d.span(.04, .16); g.strokeStyle = i % 2 ? '#9fb286' : '#10160c'; g.lineWidth = .8;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5); g.stroke();
    }
  }));

  function rounded(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  // Half size first: a card shrunk in one go would shimmer in browsers that do not smooth well.
  const halfSize = picture => canvas(W / 2, H / 2, g => g.drawImage(picture, 0, 0, W / 2, H / 2));

  // The three cards: what, where its middle lies, and how it is turned.
  const FAN = [['back', 112, 172, -.2], [10, 240, 160, -.015], [11, 368, 171, .19]], CW = 143, CH = CW * H / W;

  function preview(id) {
    const skin = LL.SKINS.find(s => s.id === id) || LL.SKINS[0];
    const cards = FAN.map(([what, x, y, turn]) => {
      const { map, glow } = paint(skin.id, what);
      return { x, y, turn, map: halfSize(map), glow: glow && halfSize(glow) };
    });
    return canvas(PW, PH, g => {
      g.imageSmoothingQuality = 'high';
      g.drawImage(feltTop(), 0, 0);
      for (const card of cards) if (card.glow) turned(g, card, () => spill(g, card.glow, skin.glowK));
      for (const card of cards) turned(g, card, () => lieDown(g, card, skin));
      lamplight(g);
      for (const card of cards) if (card.glow) turned(g, card, () => shine(g, card.glow, skin.glowK));
    });
  }

  function turned(g, card, draw) { g.save(); g.translate(card.x, card.y); g.rotate(card.turn); draw(); g.restore(); }

  // One card on the felt: shadow, thickness, picture, sheen, and a hair of light round its edge.
  function lieDown(g, card, skin) {
    shadow(g);
    rounded(g, -CW / 2 - .6, -CH / 2 + 2.6, CW, CH, 7); g.fillStyle = skin.edge; g.fill();
    rounded(g, -CW / 2, -CH / 2, CW, CH, 7);
    g.save(); g.clip();
    g.drawImage(card.map, -CW / 2, -CH / 2, CW, CH);
    sheen(g, ...SHEEN[skin.id]);
    g.restore();
    g.strokeStyle = 'rgba(255,240,210,.22)'; g.lineWidth = .8; g.stroke();
  }

  // Two soft shadows away from the lamp: a tight dark one and a wide faint one.
  function shadow(g) {
    for (const [far, soft, dark] of [[3, 5, .55], [11, 24, .6]]) {
      g.save();
      g.shadowColor = 'rgba(4,7,2,' + dark + ')'; g.shadowBlur = soft;
      g.shadowOffsetX = -far * .8; g.shadowOffsetY = far;
      rounded(g, -CW / 2, -CH / 2, CW, CH, 7); g.fillStyle = '#000'; g.fill();
      g.restore();
    }
  }

  function sheen(g, strength, hard, how) {
    const q = g.createLinearGradient(-CW * .5, CH * .5, CW * .6, -CH * .5), edge = .2 * (1 - hard);
    const steps = [[0, 0], [.56 - edge, 0], [.58, .55], [.74, 1], [.76 + edge, .2], [1, .3]];
    for (const [at, k] of steps) q.addColorStop(at, rgba('#fff2da', strength * k));
    g.globalCompositeOperation = how;
    g.fillStyle = q; g.fillRect(-CW / 2, -CH / 2, CW, CH);
    g.globalCompositeOperation = 'source-over';
  }

  // One warm lamp above the right half: everything darkens away from it.
  function lamplight(g) {
    const q = g.createRadialGradient(318, 100, 20, 258, 150, 330);
    for (const [at, colour] of [[0, '#fff6e6'], [.4, '#f2dcb9'], [.74, '#907a56'], [1, '#1f1910']]) q.addColorStop(at, colour);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = q; g.fillRect(0, 0, PW, PH);
    g.globalCompositeOperation = 'source-over';
  }

  // The light a glowing card throws on the felt around it, laid down before the cards.
  function spill(g, glow, strength) {
    const small = sheet(0), k = .5, w = CW / k * 1.3, h = CH / k * 1.3;
    small.drawImage(glow, W * (1 - k) / 2, H * (1 - k) / 2, W * k, H * k);
    const soft = blur(small.canvas, 6);
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.min(1, strength);
    for (let i = 0; i < 3; i++) g.drawImage(soft, -w / 2, -h / 2, w, h);
  }

  // Its glow on the card itself, over the lamplight.
  function shine(g, glow, strength) {
    rounded(g, -CW / 2, -CH / 2, CW, CH, 7); g.clip();
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = .6 * strength;
    g.drawImage(glow, -CW / 2, -CH / 2, CW, CH);
  }

  LL.Skins = { paint, live, preview, over: OVER };
})(typeof globalThis !== 'undefined' ? globalThis : this);
