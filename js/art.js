/* Twenty-One: small pictures drawn by code. Icons for the trump cards, and the surfaces of the room.
   No image files: every surface is painted on a canvas once, when the game starts. */
(function (root) {
  const LL = root.LL = root.LL || {};

  // Line icons on a 64 by 64 grid, one path each, for the trump cards that aren't numbers.
  LL.ICONS = {
    best: 'M10 8 h28 v38 h-28 z M17 28 l6 7 l11 -15 M47 18 v38 h-28',
    back: 'M10 8 h22 v32 h-22 z M54 20 v20 a10 10 0 0 1 -10 10 h-18 M34 40 l-10 10 l10 10',
    toss: 'M8 26 h20 v30 h-20 z M34 32 L56 10 M40 8 h17 v17',
    swap: 'M8 22 h40 M38 10 l12 12 l-12 12 M56 44 h-40 M26 32 l-12 12 l12 12',
    hide: 'M14 6 h36 v52 h-36 z M21 32 q11 -13 22 0 q-11 13 -22 0 M22 48 L42 16',
    fresh: 'M24 21 h16 v22 h-16 z M54 34 a22 22 0 1 1 -7 -18 M49 5 v12 h-12',
    push: 'M18 31 h28 v27 h-28 z M32 25 V7 M22 16 l10 -10 l10 10',
    snap: 'M7 50 a7 7 0 1 0 14 0 a7 7 0 1 0 -14 0 M27 50 a7 7 0 1 0 14 0 a7 7 0 1 0 -14 0 M18 44 L35 14 M30 44 L13 14 M52 6 v18 M43 15 h18',
    gift: 'M6 13 h22 v38 h-22 z M36 13 h22 v38 h-22 z M17 24 l5 8 l-5 8 l-5 -8 z M47 24 l5 8 l-5 8 l-5 -8 z',
    spare: 'M32 57 C10 41 5 29 9 19 C14 8 27 8 32 20 C37 8 50 8 55 19 C59 29 54 41 32 57 z',
    snip: 'M12 47 a8 8 0 1 0 16 0 a8 8 0 1 0 -16 0 M36 47 a8 8 0 1 0 16 0 a8 8 0 1 0 -16 0 M25 40 L45 6 M39 40 L19 6'
  };
  // What stands on a trump's tile, for the page.
  LL.tile = id => {
    const g = LL.GEAR_BY_ID[id];
    if (g.face === '@') return '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="' + LL.ICONS[id] + '"/></svg>';
    return '<b class="' + g.kind + '">' + g.face + '</b>' + (LL.gearMark(g) ? '<i>' + LL.gearMark(g) + '</i>' : '');
  };

  // --- painting tools ---
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const span = (a, b) => a + rnd() * (b - a);
  function canvas(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    if (draw) draw(c.getContext('2d'), w, h);
    return c;
  }
  // Fine grey grain, one value per pixel.
  function grain(w, h, from, to) {
    return canvas(w, h, g => {
      const d = g.createImageData(w, h);
      for (let i = 0; i < w * h; i++) {
        const v = span(from, to);
        d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v;
        d.data[i * 4 + 3] = 255;
      }
      g.putImageData(d, 0, 0);
    });
  }
  // One soft cloud picture that joins at its edges, used as dirt on everything.
  let cloud;
  function clouds() {
    if (cloud) return cloud;
    return cloud = canvas(256, 256, (g, w, h) => {
      g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
      for (const [n, a] of [[4, .5], [8, .36], [16, .26], [32, .18], [64, .13]]) {
        const s = grain(n, n, 0, 255), k = w / n;
        g.globalAlpha = a;
        g.imageSmoothingQuality = 'high';
        // three copies side by side, so the seams fall outside
        const wide = canvas(n * 3, n * 3, q => { for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) q.drawImage(s, x * n, y * n); });
        g.drawImage(wide, -n * k, -n * k, n * 3 * k, n * 3 * k);
      }
    });
  }
  // Lays the cloud picture over an area. how: 'multiply', 'screen', 'overlay'. size: how large one cloud tile is.
  function dirt(g, w, h, how, alpha, size, shift) {
    const s = size || Math.max(w, h);
    g.save();
    g.globalCompositeOperation = how;
    g.globalAlpha = alpha;
    for (let x = -(shift || 0) % s; x < w; x += s) for (let y = -(shift || 0) % s; y < h; y += s) g.drawImage(clouds(), x, y, s, s);
    g.restore();
  }
  function blot(g, x, y, r, color, alpha) {
    const q = g.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, color); q.addColorStop(.6, color); q.addColorStop(1, 'transparent');
    g.save(); g.globalAlpha = alpha; g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore();
  }
  function scratches(g, w, h, n, color, len) {
    g.save(); g.strokeStyle = color; g.lineWidth = 1;
    for (let i = 0; i < n; i++) {
      const x = rnd() * w, y = rnd() * h, a = rnd() * 6.3, l = span(.2, 1) * len;
      g.globalAlpha = span(.2, 1);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    g.restore();
  }

  // Our emblem: a diamond holding a keyhole. Drawn around 0,0, about 100 high.
  function emblem(g, line) {
    g.lineWidth = line || 7; g.lineJoin = 'miter';
    g.beginPath(); g.moveTo(0, -50); g.lineTo(34, 0); g.lineTo(0, 50); g.lineTo(-34, 0); g.closePath(); g.stroke();
    g.beginPath(); g.arc(0, -8, 8.5, 0, 7); g.fill();
    g.beginPath(); g.moveTo(-4, -4); g.lineTo(4, -4); g.lineTo(8, 18); g.lineTo(-8, 18); g.closePath(); g.fill();
  }

  // --- surfaces ---
  const Paint = {
    // The table: worn green felt. The top of the picture is the rival's side.
    felt() {
      return canvas(1280, 824, (g, w, h) => {
        g.fillStyle = '#6b8069'; g.fillRect(0, 0, w, h);
        dirt(g, w, h, 'multiply', .38, 900); dirt(g, w, h, 'overlay', .24, 420, 130); dirt(g, w, h, 'multiply', .10, 150, 40);
        for (let i = 0; i < 16; i++) blot(g, rnd() * w, rnd() * h, span(40, 150), i % 3 ? '#20261a' : '#6d6a4c', span(.10, .34));
        blot(g, w * .36, h * .47, 170, '#141812', .42); blot(g, w * .30, h * .50, 90, '#141812', .3);
        // the print, almost worn away
        g.save(); g.fillStyle = g.strokeStyle = '#161b12';
        for (const [x, y, s, turn] of [[w * .80, h * .80, 1.45, .14], [w * .20, h * .20, 1.1, 3.2]]) { g.save(); g.translate(x, y); g.rotate(turn); g.scale(s, s); g.globalAlpha = .5; emblem(g, 8); g.restore(); }
        g.globalAlpha = .34; g.font = '700 74px "Barlow Condensed"'; g.textAlign = 'center';
        g.save(); g.translate(w * .70, h * .175); g.rotate(Math.PI); g.fillText('TWENTY-ONE', 0, 0); g.restore();
        g.restore();
        // wear: the print and the felt are rubbed off in patches
        g.save(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = .13; g.drawImage(grain(640, 412, 60, 200), 0, 0, w, h); g.restore();
        scratches(g, w, h, 130, 'rgba(200,205,170,.16)', 46); scratches(g, w, h, 90, 'rgba(10,12,8,.4)', 34);
        const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(0,0,0,.35)'); q.addColorStop(.12, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
      });
    },
    feltBump() { return canvas(512, 512, (g, w, h) => { g.drawImage(grain(512, 512, 40, 215), 0, 0); dirt(g, w, h, 'overlay', .8, 128); }); },
    wood() {
      return canvas(512, 128, (g, w, h) => {
        g.fillStyle = '#3c2417'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 260; i++) { g.fillStyle = rnd() < .5 ? 'rgba(18,9,5,.22)' : 'rgba(120,78,50,.10)'; g.fillRect(0, rnd() * h, w, span(.6, 2.4)); }
        dirt(g, w, h, 'multiply', .6, 256); scratches(g, w, h, 60, 'rgba(190,150,110,.25)', 30);
      });
    },
    // Walls and floor: old plaster over brick, stained from above.
    wall() {
      return canvas(1024, 1024, (g, w, h) => {
        g.fillStyle = '#5b5a55'; g.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 64) for (let x = (y / 64 % 2) * -64; x < w; x += 128) { g.fillStyle = 'rgba(0,0,0,' + span(.02, .16) + ')'; g.fillRect(x + 2, y + 2, 124, 60); }
        g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3;
        for (let y = 0; y < h; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let x = (y / 64 % 2) * 64; x < w; x += 128) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 64); g.stroke(); } }
        for (let i = 0; i < 9; i++) blot(g, rnd() * w, rnd() * h, span(120, 300), '#77746b', .5);
        dirt(g, w, h, 'multiply', .85, 1024); dirt(g, w, h, 'overlay', .6, 300, 77);
        for (let i = 0; i < 46; i++) { const x = rnd() * w, l = span(100, 600), q = g.createLinearGradient(0, 0, 0, l); q.addColorStop(0, 'rgba(0,0,0,.5)'); q.addColorStop(1, 'transparent'); g.fillStyle = q; g.fillRect(x, 0, span(2, 16), l); }
      });
    },
    metal() {
      return canvas(512, 512, (g, w, h) => {
        g.fillStyle = '#8b8a86'; g.fillRect(0, 0, w, h);
        dirt(g, w, h, 'multiply', .8, 512); dirt(g, w, h, 'overlay', .6, 170, 33);
        for (let i = 0; i < 34; i++) blot(g, rnd() * w, rnd() * h, span(6, 40), '#5a3420', span(.1, .5));
        scratches(g, w, h, 220, 'rgba(240,238,230,.3)', 40); scratches(g, w, h, 160, 'rgba(0,0,0,.45)', 60);
      });
    },
    // The board wall behind the two photographs: pale boards, black gaps, water stains, nails.
    planks() {
      return canvas(1024, 1024, (g, w, h) => {
        const n = 11, b = h / n;
        for (let i = 0; i < n; i++) {
          const tone = span(-14, 12);
          g.fillStyle = 'rgb(' + [142, 130, 114].map(v => Math.round(v + tone)).join() + ')'; g.fillRect(0, i * b, w, b);
          for (let k = 0; k < 60; k++) { g.fillStyle = rnd() < .5 ? 'rgba(30,22,16,.12)' : 'rgba(255,245,225,.07)'; g.fillRect(rnd() * w - 80, i * b + rnd() * b, span(60, 420), span(.7, 2.6)); }
          if (i % 2) { const x = rnd() * w, y = i * b + span(.3, .7) * b; for (let r = 2; r < 9; r += 2.2) { g.strokeStyle = 'rgba(40,28,20,' + span(.12, .3) + ')'; g.lineWidth = span(1, 2); g.beginPath(); g.ellipse(x + span(-1, 1), y, r * 2.4, r * .8, 0, 0, 7); g.stroke(); } }
        }
        dirt(g, w, h, 'multiply', .60, 1024, 200); dirt(g, w, h, 'overlay', .20, 512, 90); for (let i = 0; i < 14; i++) blot(g, rnd() * w, rnd() * h, span(60, 190), i % 2 ? '#2a2119' : '#d8cdb8', span(.08, .26));
        for (let i = 0; i < 26; i++) { const x = rnd() * w, y = rnd() * h * .6, l = span(80, 420), q = g.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, 'rgba(20,14,10,.42)'); q.addColorStop(1, 'transparent'); g.fillStyle = q; g.fillRect(x, y, span(3, 20), l); }
        for (let i = 0; i <= n; i++) {
          const y = i * b;
          g.fillStyle = '#080605'; g.fillRect(0, y - 4.5, w, 8 + span(-1, 2)); g.fillStyle = 'rgba(255,240,215,.16)'; g.fillRect(0, y + 5, w, 1.5);
          for (const x of [40, 470, 985]) { g.fillStyle = 'rgba(12,8,6,.85)'; g.beginPath(); g.arc(x + span(-6, 6), y + 17, 3.4, 0, 7); g.fill(); }
        }
        scratches(g, w, h, 160, 'rgba(255,245,230,.22)', 60);
      });
    },
    // Two capital letters scratched into the boards with a nail.
    versus() {
      return canvas(512, 384, g => {
        const line = pts => {
          for (let k = 0; k < 11; k++) {
            g.strokeStyle = 'rgba(255,252,244,' + span(.35, .95) + ')'; g.lineWidth = span(1.2, 5.5); g.lineCap = 'round';
            g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x + span(-9, 9), y + span(-9, 9))); g.stroke();
          }
        };
        line([[62, 52], [96, 190], [132, 330]]); line([[222, 34], [180, 180], [128, 336]]);
        line([[438, 66], [382, 40], [318, 74], [306, 130], [360, 176], [418, 206], [440, 262], [398, 318], [330, 326], [286, 290]]);
        g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 260; i++) { g.globalAlpha = span(.2, .9); g.beginPath(); g.arc(rnd() * 512, rnd() * 384, span(.6, 3), 0, 7); g.fill(); }
      });
    },
    // Red paint on the inside of my eyes: thick at the edges, thin in the middle.
    splat() {
      return canvas(1024, 576, (g, w, h) => {
        for (let i = 0; i < 260; i++) {
          const a = rnd() * 6.283, d = Math.pow(rnd(), .45), x = w / 2 + Math.cos(a) * d * w * .62, y = h / 2 + Math.sin(a) * d * h * .66, r = span(2, 46) * d * d;
          g.fillStyle = 'rgba(' + (120 + Math.round(rnd() * 60)) + ',4,8,' + span(.5, .95) + ')';
          g.beginPath(); g.ellipse(x, y, r, r * span(.6, 1.2), a, 0, 7); g.fill();
          if (rnd() < .5) g.fillRect(x - r * .16, y, r * .32, span(20, 160) * d);
          for (let k = 0; k < 4; k++) { const e = r * span(1.2, 2.4), b = rnd() * 6.283; g.beginPath(); g.arc(x + Math.cos(b) * e, y + Math.sin(b) * e, span(.6, 4), 0, 7); g.fill(); }
        }
      });
    },
    // The lamp's glare: a round glow and one long streak.
    glare() {
      return canvas(512, 256, (g, w, h) => {
        g.globalCompositeOperation = 'lighter';
        const q = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, h / 2);
        q.addColorStop(0, 'rgba(255,250,240,1)'); q.addColorStop(.12, 'rgba(255,246,230,.95)'); q.addColorStop(.24, 'rgba(255,232,200,.34)'); q.addColorStop(.55, 'rgba(255,214,170,.08)'); q.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = q; g.fillRect(0, 0, w, h);
        for (const [t, a] of [[3, .5], [9, .22]]) { const l = g.createLinearGradient(0, 0, w, 0); l.addColorStop(0, 'rgba(255,240,215,0)'); l.addColorStop(.5, 'rgba(255,240,215,' + a + ')'); l.addColorStop(1, 'rgba(255,240,215,0)'); g.fillStyle = l; g.fillRect(0, h / 2 - t / 2, w, t); }
      });
    },
    // Slopes of small waves (red, green) and their height (blue), for the water in front of my eyes.
    waves() {
      const s = 256, H = new Float32Array(s * s), W = [];
      for (let i = 0; i < 30; i++) { const k = 1 + Math.floor(rnd() * 9), m = Math.floor(span(-9, 9)); W.push([k, m, rnd() * 6.283, 1 / (k * k + m * m + 6)]); }
      for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { let v = 0; for (const q of W) v += Math.sin((q[0] * x + q[1] * y) / s * 6.2831853 + q[2]) * q[3]; H[y * s + x] = v; }
      return canvas(s, s, g => {
        const d = g.createImageData(s, s);
        for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
          const i = (y * s + x) * 4, dx = H[y * s + (x + 1) % s] - H[y * s + x], dy = H[((y + 1) % s) * s + x] - H[y * s + x];
          d.data[i] = 128 - dx * 2300; d.data[i + 1] = 128 - dy * 2300; d.data[i + 2] = 128 + H[y * s + x] * 220; d.data[i + 3] = 255;
        }
        g.putImageData(d, 0, 0);
      });
    }
  };
  LL.Art = { canvas, grain, dirt, blot, scratches, emblem, Paint, rnd, span };
})(typeof globalThis !== 'undefined' ? globalThis : this);
