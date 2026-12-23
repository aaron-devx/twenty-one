/* Twenty-One: tools for building things in 3D. Boxes with soft edges, many parts in one mesh, cables, textures, and particles. */
(function (root) {
  const LL = root.LL = root.LL || {};
  const T = root.THREE;

  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const near = (speed, dt) => 1 - Math.exp(-speed * dt);            // share of the way to go this frame, the same at any frame rate
  const v3 = (x, y, z) => new T.Vector3(x, y, z);

  const ink = hex => new T.Color(hex).convertSRGBToLinear();            // a colour as it looks on a page, for materials

  function texture(canvas, across, down) {
    const t = new T.CanvasTexture(canvas);
    t.encoding = T.sRGBEncoding;
    t.anisotropy = LL.Room && LL.Room.plain ? 2 : 8;
    if (across) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(across, down || across); }
    return t;
  }

  // A box whose edges are rounded a little, so that they catch the light.
  function box(w, h, d, r) {
    const round = Math.min(r === undefined ? .008 : r, w / 2, h / 2, d / 2), g = new T.BoxGeometry(1, 1, 1, 3, 3, 3);
    const p = g.attributes.position, n = g.attributes.normal, half = [w / 2 - round, h / 2 - round, d / 2 - round], out = v3(0, 0, 0);
    for (let i = 0; i < p.count; i++) {
      const q = [p.getX(i), p.getY(i), p.getZ(i)];
      out.set(...q.map(x => Math.abs(x) > .4 ? Math.sign(x) : 0)).normalize();
      p.setXYZ(i, ...q.map((x, k) => Math.sign(x) * half[k] + out.getComponent(k) * round));
      n.setXYZ(i, out.x, out.y, out.z);
    }
    return g;
  }
  const plain = (w, h, d) => new T.BoxGeometry(w, h, d);
  const rod = (r, h, sides) => new T.CylinderGeometry(r, r, h, sides || 10);
  const cone = (top, bottom, h, sides, open) => new T.CylinderGeometry(top, bottom, h, sides || 12, 1, !!open);

  // A cable through some points.
  function cable(points, r, sides) {
    const path = new T.CatmullRomCurve3(points.map(p => v3(...p)));
    return new T.TubeGeometry(path, points.length * 6, r, sides || 6, false);
  }

  // Collects many parts, each with its own place and colour, into one mesh: one draw call.
  class Bag {
    constructor() { this.list = []; }
    add(geometry, o) {
      const s = o || {}, m = new T.Matrix4();
      m.compose(v3(...(s.at || [0, 0, 0])), new T.Quaternion().setFromEuler(new T.Euler(...(s.turn || [0, 0, 0]))), v3(...(s.size || [1, 1, 1])));
      if (s.under) m.premultiply(s.under);
      const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
      g.applyMatrix4(m);
      this.list.push({ g, color: s.color && s.color.isColor ? s.color : ink(s.color || '#888888'), uv: s.uv || 1 });
      return this;
    }
    geometry() {
      const total = this.list.reduce((n, x) => n + x.g.attributes.position.count, 0), out = new T.BufferGeometry();
      const P = new Float32Array(total * 3), N = new Float32Array(total * 3), C = new Float32Array(total * 3), U = new Float32Array(total * 2);
      let at = 0;
      for (const x of this.list) {
        const n = x.g.attributes.position.count, uv = x.g.attributes.uv;
        P.set(x.g.attributes.position.array, at * 3); N.set(x.g.attributes.normal.array, at * 3);
        for (let i = 0; i < n; i++) {
          C[(at + i) * 3] = x.color.r; C[(at + i) * 3 + 1] = x.color.g; C[(at + i) * 3 + 2] = x.color.b;
          if (uv) { U[(at + i) * 2] = uv.getX(i) * x.uv; U[(at + i) * 2 + 1] = uv.getY(i) * x.uv; }
        }
        at += n;
        x.g.dispose();
      }
      out.setAttribute('position', new T.BufferAttribute(P, 3)); out.setAttribute('normal', new T.BufferAttribute(N, 3));
      out.setAttribute('color', new T.BufferAttribute(C, 3)); out.setAttribute('uv', new T.BufferAttribute(U, 2));
      return out;
    }
    mesh(material, shadows) {
      const m = new T.Mesh(this.geometry(), material);
      m.castShadow = m.receiveShadow = shadows !== false;
      return m;
    }
  }
  const paint = o => new T.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: .7, metalness: 0 }, o || {}));
  const shaded = m => { m.defines.SHADED = ''; return m; };          // on phones only these show the shadows that fall on them (plain.js)

  // Sparks, smoke, drops and dust. All of one kind are one draw call.
  class Bits {
    constructor(count, o) {
      const s = this.o = Object.assign({ glow: false, gravity: 0, drag: 0, floor: null, bounce: .3, soft: .5, grow: 0 }, o || {});
      this.n = count; this.next = 0; this.live = 0;
      this.pos = new Float32Array(count * 3); this.vel = new Float32Array(count * 3); this.col = new Float32Array(count * 4);
      this.size = new Float32Array(count); this.life = new Float32Array(count); this.age = new Float32Array(count).fill(9); this.wide = new Float32Array(count); this.alpha = new Float32Array(count);
      const g = this.g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(this.pos, 3)); g.setAttribute('aColor', new T.BufferAttribute(this.col, 4)); g.setAttribute('aSize', new T.BufferAttribute(this.size, 1));
      this.material = new T.ShaderMaterial({
        transparent: true, depthWrite: false, blending: s.glow ? T.AdditiveBlending : T.NormalBlending, uniforms: { uScale: { value: 500 } },
        vertexShader: 'attribute vec4 aColor; attribute float aSize; varying vec4 vC; uniform float uScale; void main(){ vC=aColor; vec4 e=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*e; gl_PointSize=aSize*uScale/max(.05,-e.z); }',
        fragmentShader: 'varying vec4 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC.rgb,vC.a*smoothstep(1.,' + (1 - s.soft).toFixed(2) + ',d)); }'
      });
      this.mesh = new T.Points(g, this.material);
      this.mesh.frustumCulled = false;
      this.color = new T.Color();
    }
    emit(at, speed, life, size, color, alpha) {
      const i = this.next; this.next = (i + 1) % this.n;
      this.pos.set(at, i * 3); this.vel.set(speed, i * 3);
      this.life[i] = life; this.age[i] = 0; this.wide[i] = size; this.alpha[i] = alpha === undefined ? 1 : alpha;
      this.color.set(color); this.col[i * 4] = this.color.r; this.col[i * 4 + 1] = this.color.g; this.col[i * 4 + 2] = this.color.b;
    }
    // n of them from one place in all directions; push adds a direction.
    burst(at, n, o) {
      const s = Object.assign({ speed: 1, push: [0, 0, 0], life: .6, size: .01, color: '#ffffff', spread: .02, alpha: 1 }, o), R = Math.random;
      for (let i = 0; i < n; i++) {
        const a = R() * 6.283, u = R() * 2 - 1, q = Math.sqrt(1 - u * u), v = s.speed * (.3 + R() * .7);
        this.emit([at[0] + (R() - .5) * s.spread, at[1] + (R() - .5) * s.spread, at[2] + (R() - .5) * s.spread],
          [Math.cos(a) * q * v + s.push[0], u * v + s.push[1], Math.sin(a) * q * v + s.push[2]], s.life * (.5 + R() * .7), s.size * (.5 + R()), Array.isArray(s.color) ? s.color[Math.floor(R() * s.color.length)] : s.color, s.alpha);
      }
    }
    tick(dt) {
      const o = this.o, P = this.pos, V = this.vel, slow = Math.exp(-o.drag * dt);
      this.live = 0;
      for (let i = 0; i < this.n; i++) {
        if (this.age[i] >= this.life[i]) { this.size[i] = 0; continue; }
        this.live++;
        this.age[i] += dt;
        const k = i * 3, u = this.age[i] / this.life[i];
        V[k + 1] -= o.gravity * dt; V[k] *= slow; V[k + 1] *= slow; V[k + 2] *= slow;
        P[k] += V[k] * dt; P[k + 1] += V[k + 1] * dt; P[k + 2] += V[k + 2] * dt;
        const floor = o.floor === null ? -9 : Math.abs(P[k]) < 1.15 && P[k + 2] > -.7 && P[k + 2] < .78 ? o.floor : .01;
        if (P[k + 1] < floor && V[k + 1] < 0) { P[k + 1] = floor; V[k + 1] *= -o.bounce; V[k] *= .5; V[k + 2] *= .5; }
        this.size[i] = this.wide[i] * (1 + o.grow * u);
        this.col[i * 4 + 3] = this.alpha[i] * Math.min(1, u * 12) * (1 - u * u);
      }
      this.mesh.visible = this.live > 0;
      if (this.live) for (const name of ['position', 'aColor', 'aSize']) this.g.attributes[name].needsUpdate = true;
    }
  }

  // Frees everything under an object. Textures given in keep stay.
  function dispose(thing) {
    thing.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      for (const m of [].concat(o.material || [])) { for (const k of ['map', 'emissiveMap', 'bumpMap', 'alphaMap']) if (m[k] && !m[k].shared) m[k].dispose(); m.dispose(); }
    });
    if (thing.parent) thing.parent.remove(thing);
  }

  LL.Kit = { lerp, clamp, near, v3, ink, texture, box, plain, rod, cone, cable, Bag, paint, shaded, Bits, dispose };
})(typeof globalThis !== 'undefined' ? globalThis : this);
