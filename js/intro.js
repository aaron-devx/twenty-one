/* Twenty-One: before the duel. Both players stand against a wall of boards for a police photograph, signs in their hands.
   The camera hangs crooked and turns level while each of them shows off. Then the white flash, and the game begins. */
(function (root) {
  const LL = root.LL = root.LL || {};
  const T = root.THREE, K = LL.Kit, A = LL.Art, C = LL.Clock;
  const { lerp, v3 } = K;
  const Intro = LL.Intro = { scene: null, cam: null };
  const FONT = '"Share Tech Mono", monospace', snd = (n, o) => LL.Sound.play(n, o);
  const SHOWS = { you: ['crackneck', 'point'], banker: ['nod', 'salute'], butcher: ['crackneck', 'point'], nurse: ['shrug', 'lean'], mechanic: ['salute', 'shrug'], magician: ['laugh', 'salute'], crate: ['shrug', 'lean'], boxer: ['crackneck', 'point'], usher: ['salute', 'nod'], mime: ['shrug', 'lean'], pilot: ['salute', 'point'], widow: ['nod', 'laugh'], rabbit: ['lean', 'laugh'], dealer: ['laugh', 'point'] };
  let people = [], letters, bulb, words = [], run = 0;

  function build() {
    const s = Intro.scene = new T.Scene(); s.background = new T.Color('#050403'); s.environment = LL.Room.scene.environment;
    const boards = K.texture(A.Paint.planks(), 2, .76); boards.offset.x = .5;                       // no seam between the two
    const wall = new T.Mesh(new T.PlaneGeometry(9, 3.4), K.shaded(new T.MeshStandardMaterial({ map: boards, roughness: .95, envMapIntensity: .2 }))); wall.position.set(0, 1.35, -.62); wall.receiveShadow = true; s.add(wall);
    letters = new T.Mesh(new T.PlaneGeometry(.52, .39), new T.MeshBasicMaterial({ map: K.texture(A.Paint.versus()), transparent: true, depthWrite: false })); letters.position.set(0, 1.42, -.40); s.add(letters);
    const key = new T.SpotLight('#fff0d8', 2.5, 9, .52, .75, 1.1); key.position.set(-.7, 3.3, 3.0); key.target.position.set(0, 1.05, -.2); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -.0008; key.shadow.normalBias = .015; key.shadow.camera.near = 1; key.shadow.camera.far = 7; bulb = key;
    const low = new T.PointLight('#c7b299', .5, 6, 1.2); low.position.set(1.6, .9, 2.2); s.add(key, key.target, low, LL.Room.plain ? new T.HemisphereLight('#4a463f', '#b0a896', .6) : new T.HemisphereLight('#8a8276', '#1a120c', .34));
    Intro.cam = new T.PerspectiveCamera(30, 1, .1, 20);
  }
  const number = name => { let h = 7; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0; return String(1000000000 + h % 8999999999).slice(0, 10); };
  function sign(p) {
    const c = A.canvas(620, 350, (g, w, h) => {
      g.fillStyle = '#070707'; g.fillRect(0, 0, w, h); A.dirt(g, w, h, 'screen', .05, 500); g.textAlign = 'center'; g.fillStyle = '#e9e6dc';
      const line = (text, y, px) => { g.font = px + 'px ' + FONT; const wide = g.measureText(text).width, k = Math.min(1, (w - 40) / wide); g.save(); g.translate(w / 2, y); g.scale(k, 1); g.fillText(text, 0, 0); g.restore(); };
      const day = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); line('[' + p.name + ']', 78, 58); line(number(p.name), 142, 40); line(day, 194, 40); line(p.rank, 296, 46);
    });
    const black = new T.MeshStandardMaterial({ color: '#030303', roughness: .7 }), face = K.texture(c), front = new T.MeshStandardMaterial({ map: face, roughness: .7, emissive: '#ffffff', emissiveMap: face, emissiveIntensity: .25 });
    return new T.Mesh(K.plain(.74, .42, .014), [black, black, black, black, front, black]);
  }
  function title(p, x) {
    const c = A.canvas(700, 120, (g, w) => { g.font = '76px ' + FONT; g.textAlign = 'center'; g.fillStyle = '#f2efe6'; g.shadowColor = '#000'; g.shadowBlur = 14; const wide = g.measureText(p.name).width, k = Math.min(1, (w - 30) / wide); g.translate(w / 2, 84); g.scale(k, 1); g.fillText(p.name, 0, 0); });
    const m = new T.Mesh(new T.PlaneGeometry(.90, .155), new T.MeshBasicMaterial({ map: K.texture(c), transparent: true, depthWrite: false })); m.position.set(x, 1.90, -.30); Intro.scene.add(m); return m;
  }
  function clear() { people.forEach(r => r.dispose()); people = []; words.forEach(m => K.dispose(m)); words = []; }

  const shot = { x: 0, y: 1.1, z: 2.5, roll: 0, look: 0, aim: 1.33 };
  function aim() {
    const c = Intro.cam, room = LL.Room, wide = room.W / room.H; c.aspect = wide; c.fov = 2 * Math.atan(Math.tan(15.4 * Math.PI / 180) * Math.max(1, 1.72 / wide)) * 180 / Math.PI; c.updateProjectionMatrix();
    c.position.set(shot.x, shot.y, shot.z); c.lookAt(shot.look, shot.aim, 0); c.rotateZ(shot.roll);
  }

  // me and foe: { name, look, tone, rank }. Ends in the white of the flash; the caller fades in the match from there.
  Intro.play = async (me, foe) => {
    const room = LL.Room, my = ++run, live = () => my === run; if (!Intro.scene) build(); clear();
    [me, foe].forEach((p, i) => { const r = LL.Avatar.build(p.look, p.tone || 0); r.group.position.set(i ? .66 : -.66, 0, 0); r.group.rotation.y = i ? -.10 : .10; r.stand(); const s = sign(p); r.hold(s); words.push(s); r.snap('hold'); r.face(i ? 'smirk' : 'calm'); Intro.scene.add(r.group); people.push(r); words.push(title(p, i ? .74 : -.74)); });
    const [a, b] = people, tilt = LL.calm ? .08 : .235; Object.assign(shot, { x: -.95, y: 1.10, z: 1.78, roll: tilt, look: -.46, aim: 1.24 }); letters.material.opacity = 0; bulb.intensity = 0;
    room.setMode('versus'); aim(); room.warm(); await C.wait(.05); if (!live()) return;
    room.fx.dark = 0; LL.Sound.music('versus'); snd('vs_in');
    // the lamp comes on in jerks
    for (const [k, s] of [[1, .07], [.1, .09], [1.2, .05], [.3, .10]]) { bulb.intensity = 2.5 * k; await C.wait(s); if (!live()) return; } bulb.intensity = 2.5;
    // one long turn from crooked to level
    const from = Object.assign({}, shot), turning = C.tween(3.7, x => { shot.roll = lerp(from.roll, 0, x); shot.x = lerp(from.x, 0, x); shot.look = lerp(from.look, 0, x); shot.z = lerp(from.z, 2.46, x); shot.y = lerp(from.y, 1.30, x); shot.aim = lerp(from.aim, 1.345, x); }, 'both');
    const show = (r, look) => { const list = SHOWS[look] || SHOWS.you; snd('vs_pose', { pan: r === a ? -.4 : .4 }); return r.emote(list[Math.floor(Math.random() * list.length)]); };
    await C.wait(.35); if (!live()) return; show(a, me.look);
    await C.wait(1.15); if (!live()) return; for (const k of [.9, .1, 1, .3, 1]) { letters.material.opacity = k; await C.wait(.045); } snd('trump_break', { v: .5 });
    await C.wait(.15); if (!live()) return; show(b, foe.look);
    await turning; if (!live()) return; a.look(.5, 0); b.look(-.5, 0); a.face('focus'); b.face(foe.look === 'mime' ? 'calm' : 'angry'); await C.wait(.62); if (!live()) return; a.look(0, 0); b.look(0, 0); await C.wait(.28); if (!live()) return;
    await Intro.flash();
  };
  // The camera's flash. The picture stays white until the caller lets it go.
  Intro.flash = async () => { const room = LL.Room; if (bulb) bulb.intensity = 9; snd('flash'); room.flash(1); room.fx.flashSpeed = 0; await C.wait(.34); };
  Intro.stop = () => { run++; };
  Intro.clear = () => { run++; if (Intro.scene) clear(); };
  Intro.tick = (t, dt) => { if (LL.Room.mode !== 'versus' || !Intro.scene) return; people.forEach(r => r.update(t, dt)); aim(); };
})(typeof globalThis !== 'undefined' ? globalThis : this);
