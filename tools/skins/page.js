/* Pictures for judging the card skins. Every helper returns a canvas.
   Open page.html#all in a browser to see all sheets, or take them with look.js. */
(function (root) {
  const LL = root.LL;
  const ALL = LL.SKINS.map(s => s.id), SIDES = ['back', 1, 5, 6, 7, 8, 9, 10, 11, 'over'];

  function canvas(w, h, colour) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = colour || '#33402a'; g.fillRect(0, 0, w, h);
    g.imageSmoothingQuality = 'high';
    return c;
  }

  // One cell for each skin and side; by default a row for each skin. part is 'map' or 'glow'.
  function grid(ids, whats, width, options) {
    const o = Object.assign({ gap: 8, part: 'map', columns: whats.length }, options), high = Math.round(width * 1.4);
    const cells = ids.flatMap(id => whats.map(what => LL.Skins.paint(id, what)[o.part])), rows = Math.ceil(cells.length / o.columns);
    const c = canvas(o.columns * (width + o.gap) + o.gap, rows * (high + o.gap) + o.gap), g = c.getContext('2d');
    cells.forEach((picture, i) => {
      const x = o.gap + (i % o.columns) * (width + o.gap), y = o.gap + Math.floor(i / o.columns) * (high + o.gap);
      if (picture) g.drawImage(picture, x, y, width, high);
    });
    return c;
  }

  // Cards side by side, 500 x 700 each: as large as anyone will ever see them. pairs: [[id, what, part], ...]
  function large(pairs) {
    const c = canvas(pairs.length * 508 - 8, 700), g = c.getContext('2d');
    pairs.forEach(([id, what, part], i) => g.drawImage(LL.Skins.paint(id, what)[part || 'map'], i * 508, 0, 500, 700));
    return c;
  }

  function stack(pictures, columns) {
    const w = pictures[0].width, h = pictures[0].height, rows = Math.ceil(pictures.length / columns);
    const c = canvas(columns * w + (columns - 1) * 4, rows * h + (rows - 1) * 4, '#000'), g = c.getContext('2d');
    pictures.forEach((p, i) => g.drawImage(p, (i % columns) * (w + 4), Math.floor(i / columns) * (h + 4)));
    return c;
  }

  const previews = (ids, columns) => stack(ids.map(id => LL.Skins.preview(id)), columns || 3);

  // The same live card at several times.
  function moments(id, what, times, width) {
    const art = LL.Skins.paint(id, what), high = width * 1.4, c = canvas(times.length * (width + 6), high), g = c.getContext('2d');
    times.forEach((t, i) => { if (art.frame) art.frame(t); g.drawImage(art.map, i * (width + 6), 0, width, high); });
    return c;
  }

  // ---- the table, seen from the player's eyes as the plan gives them ----

  const cards = [];
  let renderer, scene, camera;

  function room() {
    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(960, 540, false);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    scene = new THREE.Scene();
    scene.background = new THREE.Color('#050505');
    camera = new THREE.PerspectiveCamera(58, 960 / 540, .05, 20);
    camera.position.set(0, 1.42, 1.10);
    camera.rotation.x = -.47;
    const felt = new THREE.MeshStandardMaterial({ map: texture(canvas(8, 8, '#4a5a3c')), roughness: 1 });
    const table = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.48), felt);
    table.rotation.x = -Math.PI / 2; table.position.set(0, .8, .04); table.receiveShadow = true;
    scene.add(table);
    lights();
  }

  // The warm lamp from the right, a little of everything else.
  function lights() {
    const lamp = new THREE.SpotLight('#ffe6c0', 3.1, 6, .62, .75, 1.2), screens = new THREE.PointLight('#c9d2d6', .35, 6);
    lamp.position.set(1.15, 2.15, .15); lamp.target.position.set(-.05, .8, .1);
    lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -.0004;
    screens.position.set(-.8, 1.9, -1.6);
    scene.add(lamp, lamp.target, screens, new THREE.HemisphereLight('#c9d2d6', '#1a1f16', .28));
  }

  function texture(picture) {
    const t = new THREE.CanvasTexture(picture);
    t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    return t;
  }

  // The way the game is meant to use a skin.
  function card(id, what, x, z, turn) {
    const skin = what === 'over' ? LL.Skins.over : LL.SKINS.find(s => s.id === id), art = LL.Skins.paint(id, what);
    const top = new THREE.MeshStandardMaterial({ map: texture(art.map), roughness: skin.rough, metalness: skin.metal });
    if (art.glow) {
      top.emissive = new THREE.Color('#ffffff'); top.emissiveMap = texture(art.glow);
      top.emissiveIntensity = skin.glowK * LL.Skins.live(id, 1.3);
    }
    const side = new THREE.MeshStandardMaterial({ color: skin.edge, roughness: .8 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(.2, .004, .28), [side, side, top, side, side, side]);
    mesh.position.set(x, .8025, z); mesh.rotation.y = turn;
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh); cards.push(mesh);
  }

  // mine and his are lists of sides; light is the exposure. The picture is the player's view without its dark top.
  function table(id, mine, his, light) {
    if (!renderer) room();
    renderer.toneMappingExposure = light || 1;
    for (const old of cards.splice(0)) scene.remove(old);
    mine.forEach((what, i) => card(id, what, (i - (mine.length - 1) / 2) * .235, .42, Math.sin(i * 7 + 1) * .06));
    his.forEach((what, i) => card(id, what, ((his.length - 1) / 2 - i) * .225, -.40, Math.PI + Math.sin(i * 5 + 2) * .06));
    renderer.render(scene, camera);
    const c = canvas(960, 390);
    c.getContext('2d').drawImage(renderer.domElement, 0, -150);
    return c;
  }

  // ---- milliseconds ----

  // Reading one pixel makes the browser finish what it has been told to draw.
  const settle = picture => { if (picture) picture.getContext('2d').getImageData(0, 0, 1, 1); };
  function clock(job) {
    const from = performance.now();
    job();
    return performance.now() - from;
  }
  const middle = list => list.slice().sort((a, b) => a - b)[list.length >> 1];

  // For each skin: the back and the first face (each with its ground), a middle and the worst later face,
  // a back and all eleven faces together, one new moment of a live card, and the store picture.
  function times() {
    const out = { order: 'back, first face, middle face, worst face, whole set, live frame, store picture' };
    settle(LL.Skins.paint('paper', 1).map);
    for (const id of ALL) {
      const paint = what => clock(() => { const art = LL.Skins.paint(id, what); settle(art.map); settle(art.glow); });
      const back = paint('back'), first = paint(1), rest = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(paint);
      const set = rest.reduce((a, b) => a + b, back + first), live = LL.Skins.paint(id, 8);
      const frames = [1, 2, 3, 4, 5].map(t => clock(() => { if (live.frame) { live.frame(t); settle(live.map); } }));
      const store = clock(() => settle(LL.Skins.preview(id)));
      out[id] = [back, first, middle(rest), Math.max(...rest), set, middle(frames), store].map(n => n.toFixed(1)).join('  ');
    }
    out.over = clock(() => settle(LL.Skins.paint('paper', 'over').map)).toFixed(1);
    return out;
  }

  // ---- everything ----

  const sheets = {
    faces: () => grid(ALL, SIDES, 160),
    glows: () => grid(['neon', 'molten', 'gold', 'static'], SIDES, 160, { part: 'glow' }),
    small: () => grid(ALL, SIDES, 90),
    table: () => stack(ALL.map(id => table(id, [9, 6, 10, 4], ['back', 6, 9, 'over'])), 2),
    dim: () => stack(ALL.map(id => table(id, ['back', 5, 8, 'over'], [3, 7, 9, 'back'], .3)), 3),
    store: () => previews(ALL, 3),
    live: () => moments('static', 6, [0, .07, .14, .21, 1, 2, 3, 4], 200)
  };

  root.Look = { ALL, SIDES, canvas, grid, large, stack, previews, moments, table, times, sheets };
  if (location.hash === '#all') for (const name in sheets) document.body.append(name, sheets[name]());
})(globalThis);
