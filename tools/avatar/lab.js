/* Test page for the avatars. Every function draws one picture on the 960 x 540 canvas.
   Several small views share one renderer; each view has its own room, camera and people. */
(function () {
  const W = 960, H = 540;
  const T = THREE;
  const ren = new T.WebGLRenderer({ canvas: document.getElementById('view'), antialias: true, preserveDrawingBuffer: true });
  ren.setPixelRatio(1); ren.setSize(W, H, false);
  ren.outputEncoding = T.sRGBEncoding; ren.toneMapping = T.ACESFilmicToneMapping; ren.toneMappingExposure = 1.15;
  ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; ren.autoClear = false;

  const add = (scene, light, at, target, shadow) => {
    light.position.set(...at);
    if (target) { light.target.position.set(...target); scene.add(light.target); }
    if (shadow) {
      light.castShadow = true;
      light.shadow.mapSize.set(1024, 1024);
      light.shadow.bias = -.0008;
      light.shadow.normalBias = .012;
      light.shadow.camera.near = .3;
      light.shadow.camera.far = 8;
    }
    scene.add(light);
    return light;
  };
  function planks() {                      // the wall for police photographs
    const c = document.createElement('canvas'); c.width = 512; c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = '#7b7468'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = Math.sin(i * 91.7) > 0 ? 'rgba(255,240,215,.05)' : 'rgba(20,14,10,.08)';
      g.fillRect((i * 137) % 512, (i * 71) % 512, 30 + i % 90, 1 + i % 3);
    }
    for (let y = 0; y < 512; y += 36) { g.fillStyle = 'rgba(12,8,6,.9)'; g.fillRect(0, y, 512, 4); }
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t;
  }
  let wall;

  // People standing for a police photograph, warm light from above.
  function lineup() {
    const s = new T.Scene(); s.background = new T.Color('#0a0807');
    const back = new T.Mesh(new T.PlaneGeometry(7, 2.6), new T.MeshStandardMaterial({ map: wall = wall || planks(), roughness: 1 }));
    back.position.set(0, 1.2, -.75);
    back.receiveShadow = true;
    s.add(back);
    add(s, new T.SpotLight('#ffe0b8', 2.1, 7, .62, .85, 1.2), [.15, 2.9, 1.7], [0, 1.0, 0], true);
    add(s, new T.PointLight('#d8c8b8', .28, 4, 1.4), [-1.0, 1.25, 1.6]);
    s.add(new T.HemisphereLight('#7d7468', '#17120f', .34));
    return s;
  }
  // The card room: lamp from the front right, cold televisions behind him.
  function room() {
    const s = new T.Scene(); s.background = new T.Color('#050505');
    const felt = new T.Mesh(new T.BoxGeometry(2.3, .06, 1.48), new T.MeshStandardMaterial({ color: '#4f5e40', roughness: .95 }));
    felt.position.set(0, .77, .04);
    felt.receiveShadow = true;
    s.add(felt);
    const wood = new T.MeshStandardMaterial({ color: '#2a1a12', roughness: .6 });
    for (const [w, d, x, z] of [[2.36, .04, 0, -.71], [2.36, .04, 0, .79], [.04, 1.5, -1.16, .04], [.04, 1.5, 1.16, .04]]) {
      const r = new T.Mesh(new T.BoxGeometry(w, .08, d), wood);
      r.position.set(x, .765, z);
      r.receiveShadow = r.castShadow = true;
      s.add(r);
    }
    const card = new T.MeshStandardMaterial({ color: '#b9b4a6', roughness: .8 });
    for (let i = 0; i < 3; i++) for (const z of [-.40, .42]) {
      const c = new T.Mesh(new T.BoxGeometry(.2, .003, .28), card);
      c.position.set((i - 1) * .23, .802, z);
      c.receiveShadow = true;
      s.add(c);
    }
    const chair = new T.Mesh(new T.BoxGeometry(.62, .95, .06), new T.MeshStandardMaterial({ color: '#2b211c', roughness: .8 }));
    chair.position.set(0, .72, -1.27);
    s.add(chair);
    const tv = new T.MeshBasicMaterial({ color: '#9aa4a8' });
    for (const [x, y, z, w, h, r] of [[.95, 1.55, -1.9, .62, .5, -.35], [-.75, 1.72, -1.9, .5, .36, .3], [-.62, 1.2, -1.75, .3, .24, .2]]) {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), tv);
      m.position.set(x, y, z);
      m.rotation.y = r;
      s.add(m);
    }
    add(s, new T.SpotLight('#ffe6c0', 2.6, 5, .85, .6, 1.1), [1.15, 1.75, .95], [-.05, .95, -.75], true);
    add(s, new T.PointLight('#c9d2d6', .9, 3.2, 1.3), [.85, 1.55, -1.7]);
    add(s, new T.PointLight('#c9d2d6', .8, 3.2, 1.3), [-.7, 1.7, -1.7]);
    s.add(new T.HemisphereLight('#59626a', '#1a1612', .42));
    return s;
  }
  const cameras = {
    hips(aspect) { const c = new T.PerspectiveCamera(26, aspect, .1, 20); c.position.set(0, 1.06, 2.9); c.lookAt(0, 1.02, 0); return c; },
    match(aspect) {
      const c = new T.PerspectiveCamera(58, aspect, .05, 20);
      c.position.set(0, 1.42, 1.10);
      c.rotation.x = -18 * Math.PI / 180;
      return c;
    },
    close(aspect) {
      const c = new T.PerspectiveCamera(20, aspect, .1, 20);
      c.position.set(.25, 1.32, 1.9);
      c.lookAt(0, 1.22, 0);
      return c;
    },
    rival(aspect) {
      const c = new T.PerspectiveCamera(24, aspect, .05, 20);
      c.position.set(0, 1.42, 1.10);
      c.lookAt(0, 1.12, -.9);
      return c;
    },
    whole(aspect) { const c = new T.PerspectiveCamera(30, aspect, .1, 20); c.position.set(1.2, 1.3, 3.0); c.lookAt(0, .75, 0); return c; },
    behind(aspect) {
      const c = new T.PerspectiveCamera(30, aspect, .1, 20);
      c.position.set(-1.4, 1.5, -2.8);
      c.lookAt(0, .8, 0);
      return c;
    },
    side(aspect) { const c = new T.PerspectiveCamera(26, aspect, .1, 20); c.position.set(3.0, 1.3, -.5); c.lookAt(0, .98, -.75); return c; }
  };
  function board(name) {                  // the sign people hold for the photograph
    const c = document.createElement('canvas'); c.width = 370; c.height = 200;
    const g = c.getContext('2d');
    g.fillStyle = '#060606'; g.fillRect(0, 0, 370, 200); g.fillStyle = '#d9d6cc'; g.textAlign = 'center';
    g.font = '30px "Share Tech Mono", monospace';
    g.fillText('[' + name + ']', 185, 48);
    g.font = '22px "Share Tech Mono", monospace';
    g.fillText('1132099319', 185, 86);
    g.fillText('DEC 23 2026', 185, 114);
    g.fillText('TABLE 21', 185, 166);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding;
    return new T.Mesh(new T.BoxGeometry(.74, .40, .015),
      [0, 0, 0, 0, 1, 0].map(f => new T.MeshStandardMaterial(f ? { map: t, roughness: .6 } : { color: '#0a0a0a', roughness: .6 })));
  }

  // Draws one view into a tile of the canvas: { x, y, w, h } in pixels from the top left.
  function tile(scene, camera, x, y, w, h) {
    ren.setScissorTest(true); ren.setViewport(x, H - y - h, w, h); ren.setScissor(x, H - y - h, w, h);
    ren.clear(); ren.render(scene, camera);
  }
  const step = (rig, seconds, act) => { for (let t = 0; t < seconds - 1e-6; t += 1 / 60) { rig.update(t, 1 / 60); if (act) act(t); } };

  const Lab = window.Lab = { T, ren, tile, lineup, room, cameras, board, step, W, H };

  // People next to each other. list: [look, tone]. view: stand (with sign), plain, seat, close, whole, behind, side
  Lab.row = (list, view, act) => {
    const n = list.length, w = Math.floor(W / n), out = [];
    ren.setScissorTest(false); ren.clear();
    list.forEach(([look, tone, face, pose], i) => {
      const t0 = performance.now(), rig = LL.Avatar.build(look, tone || 0), ms = performance.now() - t0;
      const seated = ['seat', 'side', 'match'].includes(view), scene = seated ? room() : lineup();
      if (seated) { rig.sit(); rig.group.position.z = -1.02; }
      if (pose) rig.snap(pose);
      if (view === 'stand') { rig.hold(board(look.toUpperCase())); rig.snap('hold'); }
      if (face) rig.face(face);
      if (act) act(rig, i);
      scene.add(rig.group); rig.nextBlink = 99; step(rig, .1);
      const cam = cameras[{ stand: 'hips', plain: 'hips', seat: 'rival', match: 'match' }[view] || view](w / H);
      tile(scene, cam, i * w, 0, w, H);
      let meshes = 0, tris = 0;
      rig.group.traverse(o => { if (o.isMesh && !(o.parent === rig.sign)) { meshes++; tris += o.geometry.index.count / 3; } });
      out.push(look + ' ' + ms.toFixed(0) + 'ms ' + meshes + ' draws ' + tris + ' tris');
      rig.dispose();
    });
    return out;
  };
})();

(function () {
  const Lab = window.Lab, { ren, tile, lineup, room, cameras, board, step, W, H } = Lab;
  const clear = () => { ren.setScissorTest(false); ren.clear(); };

  // Every face of some looks, on the real head. size: width of one head picture in pixels.
  Lab.faces = (looks, size, tone) => {
    clear();
    const cols = LL.Avatar.FACES.length;
    looks.forEach((look, j) => {
      const rig = LL.Avatar.build(look, tone || 0), scene = lineup();
      scene.add(rig.group); rig.nextBlink = 99;
      const cam = new Lab.T.PerspectiveCamera(8.6, 1, .1, 20); cam.position.set(0, 1.27, 2.9); cam.lookAt(0, 1.265, 0);
      LL.Avatar.FACES.forEach((name, i) => {
        rig.face(name);
        step(rig, .05);
        tile(scene, cam, i * size + 2, j * (size + 4) + 2, size - 4, size);
      });
      rig.dispose();
    });
    return cols;
  };
  // Poses of one look, seated or standing.
  Lab.poses = (look, names, view, tone, face) => {
    clear();
    const cols = Math.min(4, names.length), rows = Math.ceil(names.length / cols), w = Math.floor(W / cols), h = Math.floor(H / rows);
    names.forEach((name, i) => {
      const rig = LL.Avatar.build(look, tone || 0), seated = view !== 'stand', scene = seated ? room() : lineup();
      if (seated) { rig.sit(); rig.group.position.z = -1.02; }
      if (name === 'hold') rig.hold(board(look.toUpperCase()));
      rig.snap(name); if (face) rig.face(face); rig.nextBlink = 99; scene.add(rig.group); step(rig, .5);
      const c = cameras[view === 'stand' ? 'hips' : view](w / h);
      if (view === 'rival') { c.fov = 34; c.lookAt(0, 1.07, -.9); c.updateProjectionMatrix(); }
      tile(scene, c, i % cols * w + 1, Math.floor(i / cols) * h + 1, w - 2, h - 2); rig.dispose();
    });
  };
  // One emote in stills. from: where he stands (the rival is on the other side).
  Lab.emotes = (look, names, times, x, tone) => {
    clear();
    const w = Math.floor(W / times.length), h = Math.floor(H / names.length);
    names.forEach((name, j) => {
      const rig = LL.Avatar.build(look, tone || 0), scene = lineup();
      rig.group.position.x = x || 0;
      rig.hold(board(look.toUpperCase()));
      rig.snap('hold');
      rig.nextBlink = 99;
      scene.add(rig.group);
      step(rig, .2);
      rig.emote(name);
      let now = 0;
      times.forEach((t, i) => {
        step(rig, t - now);
        now = t;
        const c = cameras.hips(w / h);
        c.fov = 31;
        c.position.x += x || 0;
        c.updateProjectionMatrix();
        tile(scene, c, i * w + 1, j * h + 1, w - 2, h - 2);
      });
      rig.dispose();
    });
  };
})();

(function () {
  const Lab = window.Lab, { ren, tile, lineup, room, cameras, step, W, H } = Lab;
  const clear = () => { ren.setScissorTest(false); ren.clear(); };
  // Somebody at the table, or standing for the photograph when the view is hips or whole.
  const person = (look, tone, view) => {
    const rig = LL.Avatar.build(look, tone || 0), standing = view === 'hips' || view === 'whole', scene = standing ? lineup() : room();
    if (!standing) { rig.sit(); rig.group.position.z = -1.02; }
    scene.add(rig.group); rig.nextBlink = 99; step(rig, .3);
    return { rig, scene };
  };
  const grid = (n, cols) => {
    const rows = Math.ceil(n / cols), w = Math.floor(W / cols), h = Math.floor(H / rows);
    return { w, h, at: i => [i % cols * w + 1, Math.floor(i / cols) * h + 1, w - 2, h - 2] };
  };

  // Something that takes time, in stills. what: a line of code with rig in it, such as "rig.fallApart(1, 0)".
  Lab.film = (look, what, times, view, tone, before) => {
    clear();
    const g = grid(times.length, 3), { rig, scene } = person(look, tone, view);
    if (before) { new Function('rig', before)(rig); step(rig, 1); }
    new Function('rig', what)(rig);
    let now = 0;
    times.forEach((t, i) => { step(rig, t - now); now = t; tile(scene, cameras[view || 'match'](g.w / g.h), ...g.at(i)); });
    rig.dispose();
  };
  // One moment of several people. list: [look, tone, what, seconds]
  Lab.moments = (list, view, cols) => {
    clear();
    const g = grid(list.length, cols || Math.min(4, list.length));
    list.forEach(([look, tone, what, secs], i) => {
      const { rig, scene } = person(look, tone, view);
      if (what) new Function('rig', what)(rig);
      step(rig, secs || .5);
      const c = cameras[view || 'rival'](g.w / g.h);
      if (view === 'rival' || !view) { c.fov = 34; c.lookAt(0, 1.07, -.9); c.updateProjectionMatrix(); }
      tile(scene, c, ...g.at(i)); rig.dispose();
    });
  };
  // Standing people, all tones of some looks.
  Lab.tones = looks => {
    clear();
    const g = grid(looks.length * 4, 8);
    looks.forEach((look, j) => [0, 1, 2, 3].forEach(tone => {
      const rig = LL.Avatar.build(look, tone), scene = lineup(); scene.add(rig.group); rig.nextBlink = 99; step(rig, .1);
      const c = cameras.hips(g.w / g.h); c.fov = 25; c.position.y = 1.1; c.lookAt(0, 1.06, 0); c.updateProjectionMatrix();
      tile(scene, c, ...g.at(j * 4 + tone)); rig.dispose();
    }));
  };
  // The photographs, put on the page over the canvas.
  Lab.portraits = (list, size) => {
    clear();
    const old = document.getElementById('photos'); if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'photos';
    box.style.cssText = 'position:absolute;left:0;top:0;width:960px;line-height:0';
    document.body.append(box);
    const t0 = performance.now(), out = [];
    return Promise.all(list.map(([look, tone]) => {
      const t = performance.now(), im = new Image();
      im.src = LL.Avatar.portrait(ren, look, tone, size);
      out.push(look + ' ' + (performance.now() - t).toFixed(0) + 'ms ' + Math.round(im.src.length * .75 / 1024) + 'kB');
      im.style.margin = '1px';
      box.append(im);
      return im.decode();
    }))
      .then(() => out.concat('all ' + (performance.now() - t0).toFixed(0) + 'ms'));
  };

  // --- numbers, without pictures ---

  // How the pieces end up: time spent, when the head stops, where, and how well its face is seen.
  Lab.fallTest = (looks, powers, pose) => {
    const out = [];
    for (const look of looks) for (const power of powers) {
      const { rig } = person(look, 0); if (pose) rig.snap(pose);
      step(rig, .2);
      const t0 = performance.now(); rig.fallApart(power, 0); const plan = performance.now() - t0;
      const stops = {}; let t1 = 0, worst = 0, near = -9;
      for (let t = 0; t < 5; t += 1 / 60) {
        const a = performance.now(); rig.update(t, 1 / 60); const ms = performance.now() - a; t1 += ms; worst = Math.max(worst, ms);
        rig.pieces.forEach((p, i) => { if (!p.asleep) stops[p.kind + i] = t; });
        near = Math.max(near, rig.pieces[0].place.z - 1.02);
      }
      const head = rig.pieces[0], face = new THREE.Vector3(0, 0, 1).applyQuaternion(head.node.quaternion),
        eye = new THREE.Vector3(0, 1.42, 2.12).sub(head.place).normalize();
      out.push([look, power, 'plan ' + plan.toFixed(0) + 'ms', 'run ' + t1.toFixed(0) + 'ms worst ' + worst.toFixed(1),
        'head ' + head.place.toArray().map((v, i) => (v - (i === 2 ? 1.02 : 0)).toFixed(2)).join(' '), 'seen ' + face.dot(eye).toFixed(2),
        'near ' + near.toFixed(2),
        'stops ' + rig.pieces.map((p, i) => p.kind + ' ' + (stops[p.kind + i] || 0).toFixed(1) + '@' + p.place.y.toFixed(2) + ','
        + (p.place.z - 1.02).toFixed(2)).join(' | ')].join('  '));
      rig.dispose();
    }
    return out;
  };
})();

(function () {
  const Lab = window.Lab, { ren, tile, lineup, cameras, board, step } = Lab;

  // How deep each part of a seated person is inside the table, in centimetres. Good is 0; a hand may press in by half a centimetre.
  Lab.tableTest = (looks, poses, tone) => {
    const out = [], p = new THREE.Vector3();
    for (const look of looks) {
      const rig = LL.Avatar.build(look, tone || 0); rig.sit(); rig.group.position.z = -1.02; const row = [];
      for (const pose of poses) {
        rig.snap(pose);
        const worst = {};
        for (let n = 0; n < 40; n++) {
          rig.update(0, 1 / 20); rig.group.updateMatrixWorld(true);
          if (n % 8) continue;
          rig.group.traverse(o => {
            if (!o.isMesh) return;
            const a = o.geometry.attributes.position.array;
            for (let i = 0; i < a.length; i += 3) {
              p.set(a[i], a[i + 1], a[i + 2]).applyMatrix4(o.matrixWorld);
              if (p.z > -.70 && p.y < .80 && p.y > .68) worst[o.name] = Math.max(worst[o.name] || 0, Math.min(.80 - p.y, p.z + .70));
            }
          });
        }
        const bad = Object.entries(worst).filter(([, v]) => v > .004).map(([k, v]) => k + ' ' + (v * 100).toFixed(1));
        row.push(pose + (bad.length ? ': ' + bad.join(', ') : ' ok'));
      }
      out.push(look + '  ' + row.join(' | ')); rig.dispose();
    }
    return out;
  };

  // Heights and places other parts of the game may need, in room coordinates.
  Lab.places = looks => looks.map(look => {
    const rig = LL.Avatar.build(look, 0), box = new THREE.Box3(), p = new THREE.Vector3(),
      show = v => v.toArray().map(n => n.toFixed(2)).join(' '), out = [look];
    rig.sit(); rig.group.position.z = -1.02; step(rig, .5); rig.group.updateMatrixWorld(true);
    out.push('head ' + show(rig.head.getWorldPosition(p)), 'top ' + box.setFromObject(rig.head).max.y.toFixed(2),
      'head box ' + show(box.getSize(p)));
    rig.snap('strapped'); step(rig, .5); rig.group.updateMatrixWorld(true);
    const low = box.setFromObject(rig.elbows[1]); out.push('strapped forearm ' + show(low.min) + ' to ' + show(low.max));
    rig.dispose();
    return out.join(' | ');
  });

  // The promises, the cost of a frame, and whether everything is given back.
  Lab.lifeTest = async () => {
    const out = [], scene = lineup(), cam = cameras.hips(1);
    tile(scene, cam, 0, 0, 100, 100);
    const base = Object.assign({}, ren.info.memory);
    for (const look of Object.keys(LL.LOOKS)) {
      const rig = LL.Avatar.build(look, 1); scene.add(rig.group);
      rig.hold(board('X')); rig.snap('hold'); step(rig, .3); tile(scene, cam, 0, 0, 100, 100);
      for (const name of LL.Avatar.EMOTES) {
        let ended = false; rig.emote(name).then(() => { ended = true; });
        let t = 0; while (rig.act && t < 5) { rig.update(t, 1 / 60); t += 1 / 60; }
        await null; await null;
        if (!ended || t > 1.75 || rig.pose !== 'hold')
          out.push(look + ' ' + name + ' ended ' + ended + ' after ' + t.toFixed(2) + ' in ' + rig.pose);
      }
      rig.fallApart(1, 0); step(rig, .5); tile(scene, cam, 0, 0, 100, 100);
      rig.sign.traverse(o => {
        if (o.isMesh) { o.geometry.dispose(); o.material.forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); }
      });
      rig.dispose();
    }
    tile(scene, cam, 0, 0, 100, 100);
    out.push('memory at the start ' + JSON.stringify(base) + ', at the end ' + JSON.stringify(ren.info.memory));
    const rig = LL.Avatar.build('pilot', 0); rig.sit(); rig.fear = 1;
    const t0 = performance.now(); for (let i = 0; i < 2000; i++) rig.update(i / 60, 1 / 60);
    out.push('one frame of movement ' + ((performance.now() - t0) / 2000).toFixed(3) + ' ms');
    let blinks = 0, was = '';
    rig.fear = 0;
    for (let i = 0; i < 3600; i++) {
      rig.update(i / 60, 1 / 60);
      if (rig.shown !== was && rig.shown.startsWith('blink')) blinks++;
      was = rig.shown;
    }
    out.push('blinks in a minute ' + blinks);
    rig.face('nonsense'); rig.set('nonsense'); rig.update(0, 1 / 60); out.push('unknown names are ignored: ' + rig.mood + ' ' + rig.pose);
    await rig.emote('nonsense'); out.push('an unknown emote ends at once');
    rig.dispose();
    return out;
  };
})();
