/* Twenty-One: the three machines that punish whoever loses a round. One of them hangs over the table in every match.
   saw:   a chainsaw on a rail. It moves towards the loser, so what one loses the other gains.
   chair: both seats are wired. Only the loser is shocked, stronger with every bet.
   water: a glass box over each head. The loser's box fills, the winner's drains.
   Each has: set(left, now), demo(), hit(who, n, left), kill(who), tick(t, dt), dispose(). who: 0 is me, 1 is the rival. */
(function (root) {
  const LL = root.LL = root.LL || {};
  const T = root.THREE, K = LL.Kit, C = LL.Clock;
  const { lerp, clamp, near, v3 } = K;
  const S = LL.Sound, snd = (n, o) => S.play(n, o), rand = (a, b) => a + Math.random() * (b - a);
  const RED = ['#8d0b12', '#b3141f', '#5e060b'];
  const HIS_HEAD = [0, 1.27, -1.02];

  // A flash of lightning between two points: a white core in a blue glow, new shape several times a second.
  class Bolt {
    constructor(scene, steps) {
      this.n = steps || 12; this.scene = scene; this.next = 0;
      const g = this.g = new T.BufferGeometry(), v = (this.n + 1) * 4;
      this.p = new Float32Array(v * 3); this.c = new Float32Array(v * 3); const I = [];
      for (let i = 0; i <= this.n; i++) for (let k = 0; k < 4; k++) { const q = (i * 4 + k) * 3, core = k > 1; this.c[q] = core ? 1 : .10; this.c[q + 1] = core ? 1 : .22; this.c[q + 2] = core ? 1 : .55; }
      for (let i = 0; i < this.n; i++) for (const k of [0, 2]) { const a = i * 4 + k; I.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); }
      g.setAttribute('position', new T.BufferAttribute(this.p, 3)); g.setAttribute('color', new T.BufferAttribute(this.c, 3)); g.setIndex(I);
      this.mesh = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, blending: T.AdditiveBlending, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false })); this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh);
    }
    // wild: how far it strays from the straight line. thick: width of the glow.
    strike(a, b, wild, thick) {
      this.mesh.visible = true; const eye = LL.Room.cam.position, d = v3(...b).sub(v3(...a)), long = d.length(), e = v3(...a).sub(eye).normalize(), side = d.clone().cross(e).normalize(), P = this.p, w = thick || .02; let x = 0, y = 0, z = 0;
      for (let i = 0; i <= this.n; i++) {
        const u = i / this.n, free = Math.sin(u * Math.PI), s = wild * long / this.n * 2.2; x += rand(-s, s); y += rand(-s, s); z += rand(-s, s);
        const at = [a[0] + d.x * u + x * free, a[1] + d.y * u + y * free, a[2] + d.z * u + z * free], end = .35 + .65 * free;
        for (let k = 0; k < 4; k++) { const o = (k % 2 ? 1 : -1) * (k > 1 ? w * .16 : w) * end, q = (i * 4 + k) * 3; P[q] = at[0] + side.x * o; P[q + 1] = at[1] + side.y * o; P[q + 2] = at[2] + side.z * o; }
      }
      this.g.attributes.position.needsUpdate = true;
    }
    off() { this.mesh.visible = false; }
    dispose() { this.scene.remove(this.mesh); this.g.dispose(); this.mesh.material.dispose(); }
  }

  const metal = o => K.paint(Object.assign({ roughness: .42, metalness: .65 }, o || {}));
  function red(at, n, speed, push) { LL.Room.chips.burst(at, n, { speed: speed || 1.4, push: push || [0, .8, 0], life: 1.1, size: .013, color: RED, spread: .12 }); }

  // ================================================================== the chainsaw

  const BAR = { long: .47, half: .040 };
  function saw(room) {
    const o = new T.Group(), rail = new K.Bag(), car = new K.Bag(), tool = new K.Bag(), scene = room.scene, steel = '#8c8b87', dark = '#1c1b1a', orange = '#b8481c';
    // two rails under the ceiling, and what carries them
    for (const x of [-.15, .15]) { rail.add(K.box(.035, .07, 3.3, .004), { at: [x, 2.42, .10], color: '#3d3a36' }); rail.add(K.plain(.06, .008, 3.3), { at: [x, 2.385, .10], color: steel }); }
    for (const z of [-1.4, -.6, .2, 1.0]) { rail.add(K.box(.42, .05, .06, .006), { at: [0, 2.475, z], color: '#2c2a27' }); for (const x of [-.15, .15]) rail.add(K.rod(.012, .5, 8), { at: [x, 2.72, z], color: dark }); }
    // the carriage: a frame on four wheels with a winch
    car.add(K.box(.36, .05, .26, .008), { at: [0, 2.33, 0], color: '#2b2d2b' }); car.add(K.rod(.055, .20, 14), { at: [.0, 2.27, .06], turn: [0, 0, Math.PI / 2], color: '#5a5650' }); car.add(K.box(.12, .11, .12, .01), { at: [.16, 2.26, .05], color: '#7a2a16' });
    for (const x of [-.15, .15]) for (const z of [-.10, .10]) car.add(K.rod(.032, .022, 14), { at: [x, 2.375, z], turn: [0, 0, Math.PI / 2], color: steel });
    // two round work lights, like eyes
    for (const x of [-1, 1]) { car.add(K.cone(.030, .058, .07, 16, true), { at: [x * .235, 2.24, .02], turn: [-.5, 0, x * .3], color: '#31302d' }); }
    const arm = new T.Mesh(K.rod(.021, 1, 12), new T.MeshStandardMaterial({ color: K.ink('#6f6d68'), roughness: .35, metalness: .8 })); arm.castShadow = true;
    // the saw itself: hangs from its handle, bar down. The flat side of the bar faces z before it is turned.
    tool.add(K.box(.20, .17, .13, .022), { at: [0, .10, 0], color: orange }); tool.add(K.box(.12, .10, .15, .016), { at: [.055, .13, 0], color: '#26221f' }); tool.add(K.rod(.050, .02, 20), { at: [-.045, .11, .072], turn: [Math.PI / 2, 0, 0], color: '#2c2826' });
    for (let k = 0; k < 6; k++) tool.add(K.plain(.006, .055, .006), { at: [-.045 + (k - 2.5) * .013, .11, .083], color: '#0d0c0b' });
    tool.add(K.box(.075, .06, .09, .01), { at: [0, .0, 0], color: '#3a3733' }); tool.add(K.box(.05, .035, .05, .006), { at: [.105, .06, .03], color: '#4a4641' });
    tool.add(K.cable([[-.10, .17, -.05], [-.155, .20, -.05], [-.155, .20, .06], [-.10, .17, .06]], .011, 8), { color: dark }); tool.add(K.cable([[.09, .19, 0], [.16, .24, 0], [.15, .30, 0], [0, .31, 0], [-.05, .25, 0], [-.05, .18, 0]], .015, 8), { color: dark });
    const shape = new T.Shape(), { long, half } = BAR; shape.moveTo(-half, 0); shape.lineTo(-half, -long + half); shape.absarc(0, -long + half, half, Math.PI, Math.PI * 2, false); shape.lineTo(half, 0); shape.closePath();
    tool.add(new T.ExtrudeGeometry(shape, { depth: .009, bevelEnabled: false, curveSegments: 10 }), { at: [0, 0, -.0045], color: '#8f8c84' });
    const body = tool.mesh(metal({ metalness: .35, roughness: .38 })), carriage = car.mesh(metal()), rails = rail.mesh(metal({ roughness: .6 }));
    const hang = new T.Group(), head = new T.Group(); head.add(body); hang.add(carriage, arm, head);
    const lamp = new T.MeshBasicMaterial({ color: "#fff2d2" }); for (const x of [-1, 1]) { const m = new T.Mesh(new T.SphereGeometry(.021, 10, 8), lamp); m.position.set(x * .245, 2.215, .035); hang.add(m); }
    // the chain: teeth that run around the bar
    const TEETH = 46, tooth = new T.BoxGeometry(.011, .017, .013), chain = new T.InstancedMesh(tooth, new T.MeshStandardMaterial({ color: K.ink('#4b4944'), roughness: .35, metalness: .8 }), TEETH), m4 = new T.Matrix4(), quat = new T.Quaternion(), one = v3(1, 1, 1), round = Math.PI * half, straight = long - half, loop = straight * 2 + round * 2, zed = v3(0, 0, 1), sway = new T.Euler(), nose = v3(0, 0, 0);
    chain.castShadow = true; chain.frustumCulled = false; head.add(chain); o.add(rails, hang); scene.add(o);
    function runChain(offset) {
      for (let i = 0; i < TEETH; i++) {
        let d = ((i / TEETH + offset) % 1) * loop, x, y, a; const out = i % 2 ? .003 : .0065;
        if (d < straight) { x = -half - out; y = -d; a = 0; } else if (d < straight + round) { const q = (d - straight) / half; x = -Math.cos(q) * (half + out); y = -straight - Math.sin(q) * (half + out); a = q; } else if (d < straight * 2 + round) { d -= straight + round; x = half + out; y = -straight + d; a = Math.PI; } else { const q = (d - straight * 2 - round) / half; x = Math.cos(q) * (half + out); y = Math.sin(q) * (half + out) * .6; a = Math.PI + q; }
        m4.compose(v3(x, y, 0), quat.setFromAxisAngle(zed, a), one); chain.setMatrixAt(i, m4);
      }
      chain.instanceMatrix.needsUpdate = true;
    }

    // k: -1 is at his face, +1 at mine, 0 over the middle of the table
    const at = { k: 0, up: 1.1, rev: 0, wantRev: .10, run: 0, swing: 0, push: 0 }; let left = [7, 7], cutting = 0;
    // Where the saw hangs and which way its bar points: level and in full view over the middle, at the face of whoever it comes for.
    const pointed = (from, to, roll) => { const y = v3(...from).sub(v3(...to)).normalize(), x = v3(0, 1, 0).cross(y).normalize(), z = x.clone().cross(y), m = new T.Matrix4().makeBasis(x, y, z); return new T.Quaternion().setFromRotationMatrix(m).multiply(new T.Quaternion().setFromAxisAngle(v3(0, 1, 0), roll)); };
    const MID = { p: v3(-.11, 1.605, -.50), q: new T.Quaternion().setFromEuler(new T.Euler(-.12, .10, Math.PI / 2 - .10)) }, ME = { p: v3(.17, 1.53, .42), q: pointed([.17, 1.53, .42], [.0, 1.38, 1.0], .75) }, HIM = { p: v3(.09, 1.60, -.42), q: pointed([.09, 1.60, -.42], [.0, 1.27, -.95], .75) };
    const point = v3(0, 0, 0), aimed = new T.Quaternion();
    function place(k) {
      const end = k >= 0 ? ME : HIM, u = Math.min(1, Math.abs(k)), e = u * u * (3 - 2 * u), turn = Math.min(1, u * 1.5);
      point.lerpVectors(MID.p, end.p, lerp(u, e, .5)); if (Math.abs(k) > 1) point.lerpVectors(end.p, v3(end.p.x * .2, end.p.y - .10, end.p.z + (k > 0 ? .45 : -.45)), Math.min(1, Math.abs(k) - 1) * 1.0 + 0);
      aimed.copy(MID.q).slerp(end.q, turn * turn * (3 - 2 * turn)); return point;
    }
    const want = () => (7 - left[0]) / 7;
    const rev = (to, v) => { at.wantRev = to; S.loop('saw_rev', to > .3, { v: v === undefined ? to * .8 : v, rate: .85 + to * .25, fade: .25 }); };
    const go = (to, secs, ease) => { const from = at.k; return C.tween(secs, x => { at.k = lerp(from, to, x); }, ease || 'both'); };
    const near01 = () => 1 - Math.min(left[0], left[1]) / 7;
    const idle = () => { rev(.10); S.loop('saw_idle', true, { v: .5 + near01() * .7 }); };

    return {
      kind: 'saw', word: 'CHAINSAW',
      set(l, now) { left = l.slice(); if (now) { at.k = want(); at.up = 0; idle(); } },
      async demo() {
        room.watch([0, 1.55, -.2], .55); snd('winch', { secs: 1.6 }); await C.tween(1.5, x => { at.up = 1.1 * (1 - x); }, 'both'); snd('saw_start'); await C.wait(1.15);
        rev(1); room.shake(.35); await C.wait(.55); rev(.25); await C.wait(.25); rev(1); room.shake(.45); await C.wait(.5); idle(); room.watch(null); await C.wait(.3);
      },
      async hit(who, n, l) {
        const to = (7 - l[0]) / 7, secs = 1.1 + Math.min(1.2, n * .16), z = place(clamp(to, -.9, .9)).z; left = l.slice();
        room.watch(who ? [0, 1.36, -.8] : [.06, 1.42, z], who ? .5 : .45, 4); snd('saw_move', { secs, far: who ? .5 : 0 }); rev(.95); snd('clank', { v: .5 }); if (!who) room.shake(.4);
        await go(clamp(to, -.93, .93), secs); room.shake(who ? .3 : .8); at.swing = .16; if (!who) { room.fx.wantSplat = 0; room.flash(.10); }
        await C.wait(.35); idle(); room.watch(null, 0, 2.4); await C.wait(.25);
      },
      async kill(who) {
        rev(1.1); room.shake(.5);
        if (who === 1) {
          const r = room.rival; room.watch(HIS_HEAD, .85, 5); room.lean(-.22, 2); r.face('shout'); r.set('scared'); r.fear = 1; snd('scream', { far: .6 });
          await go(-1.12, .55, 'in'); snd('saw_cut', { secs: 1.5, far: .35 }); cutting = 1.45; r.fallApart(1); red([0, 1.2, -.9], 60, 1.9, [0, .9, .6]); room.fx.wantSplat = .32; room.light('#ff5a3a', 2.2, [0, 1.5, -.6], 3); room.shake(1.1);
          await go(-1.45, 1.3, 'line'); rev(.1); S.loop('saw_idle', false, { fade: .6 }); snd('saw_stop', { far: .4 }); await C.wait(.4); at.wantRev = 0; await C.wait(.7);
        } else {
          room.watch([.02, 1.40, .4], .75, 6); snd('scream'); await go(1.12, .55, 'in'); snd('saw_cut', { secs: 1.6 }); cutting = 1.5; room.flash(.5, 4); room.fx.splat = .55; room.fx.wantSplat = 1.15; room.fx.wantRed = .8; room.shake(2.2);
          C.wait(.35).then(() => room.shake(2)); C.wait(.8).then(() => room.shake(1.6)); await C.wait(.75); room.watch(null, 0, 9); at.push = 1; await room.drop(1.25, 1); rev(.1); S.loop('saw_idle', false, { fade: 1 }); snd('saw_stop'); at.wantRev = 0; room.shake(.7); await C.wait(.5);
        }
      },
      tick(t, dt) {
        at.rev += (at.wantRev - at.rev) * near(6, dt); at.run = (at.run + dt * at.rev * 5.2) % 1; runChain(at.run);
        const p = place(at.k), shake = at.rev * .0035 * (LL.calm ? .4 : 1); at.swing *= Math.exp(-dt * 2.2);
        hang.position.set(p.x, 0, p.z); head.position.set(rand(-shake, shake), p.y + at.up, rand(-shake, shake)); head.quaternion.copy(aimed); sway.set(Math.sin(t * 1.7) * .02 + at.swing * Math.sin(t * 9), Math.sin(t * 1.1) * .03, Math.sin(t * 1.4) * .018); head.quaternion.premultiply(quat.setFromEuler(sway));
        const top = p.y + at.up + .16, high = 2.30 - top; arm.position.y = top + high / 2; arm.scale.y = Math.max(.02, Math.abs(high)); arm.visible = high > .01; carriage.position.y = 0;
        const tip = nose.set(0, -BAR.long, 0).applyQuaternion(head.quaternion).add(head.position).add(hang.position);
        if (at.rev > .7 && Math.random() < dt * 26) room.sparks.burst([tip.x, tip.y, tip.z], 2, { speed: .9, push: [0, -.4, 0], life: .4, size: .006, color: ['#ffd38a', '#ff9a3a'] });
        if (cutting > 0) { cutting -= dt; if (at.k < 0) { red([rand(-.15, .15), rand(1.0, 1.3), -.88], 5, 1.5, [0, .7, .5]); if (Math.random() < .5) room.sparks.burst([tip.x, tip.y, tip.z], 3, { speed: 1.6, life: .4, size: .007, color: '#ffc36a' }); room.shake(.45); } }
      },
      dispose() { S.loop('saw_idle', false, { fade: .3 }); S.loop('saw_rev', false, { fade: .2 }); K.dispose(o); }
    };
  }

  // ================================================================== the electric chair

  function chair(room) {
    const o = new T.Group(), bag = new K.Bag(), scene = room.scene, copper = '#b0602c', iron = '#3a3936', clay = '#d8d2c4', dark = '#171614';
    // the transformer over his head: a tank, three insulators, and two horns between which the spark climbs
    bag.add(K.box(.46, .30, .30, .02), { at: [0, 2.30, -.98], color: '#39423b' }); for (let k = 0; k < 7; k++) bag.add(K.plain(.012, .27, .33), { at: [-.18 + k * .06, 2.30, -.98], color: '#2b332d' });
    for (const x of [-.13, 0, .13]) for (let k = 0; k < 4; k++) bag.add(K.cone(.026 - (k % 2) * .008, .032 - (k % 2) * .008, .022, 14), { at: [x, 2.13 - k * .022, -.98], color: clay });
    for (const x of [-.18, .18]) bag.add(K.rod(.012, .6, 8), { at: [x, 2.72, -.98], color: dark });
    const horn = s => [[s * .13, 2.05, -.98], [s * .045, 1.98, -.90], [s * .055, 1.86, -.86], [s * .11, 1.74, -.84]]; for (const s of [-1, 1]) bag.add(K.cable(horn(s), .006, 6), { color: '#c8c6bf' });
    // coils and electrodes on his chair
    for (const s of [-1, 1]) {
      bag.add(K.rod(.05, .30, 16), { at: [s * .47, .98, -1.24], color: clay }); for (let k = 0; k < 11; k++) bag.add(new T.TorusGeometry(.054, .007, 6, 18), { at: [s * .47, .86 + k * .024, -1.24], turn: [Math.PI / 2, 0, 0], color: copper }); bag.add(K.rod(.062, .02, 16), { at: [s * .47, 1.14, -1.24], color: iron });
      bag.add(K.cable([[s * .47, 1.15, -1.24], [s * .46, 1.30, -1.22], [s * .37, 1.36, -1.10], [s * .315, 1.30, -1.03]], .010, 7), { color: iron }); bag.add(new T.SphereGeometry(.026, 12, 10), { at: [s * .30, 1.285, -1.02], color: copper });
      bag.add(K.cable([[s * .13, 2.06, -1.0], [s * .34, 1.9, -1.16], [s * .54, 1.5, -1.26], [s * .47, 1.17, -1.25]], .011, 7), { color: dark });
      bag.add(K.box(.125, .035, .07, .008), { at: [s * .42, .69, -.86], color: '#4a2d1c' });                                             // straps on the arm rests
    }
    // the same wires run over the ceiling to my seat: two of them hang at the edge of my sight
    for (const s of [-1, 1]) { bag.add(K.cable([[s * .2, 2.35, -.85], [s * .5, 2.62, -.2], [s * .62, 2.5, .6], [s * .50, 1.95, 1.0], [s * .44, 1.62, 1.12]], .012, 7), { color: dark }); bag.add(new T.SphereGeometry(.03, 12, 10), { at: [s * .43, 1.58, 1.12], color: copper }); }
    // a voltmeter on the wall of the tank
    bag.add(K.rod(.075, .03, 24), { at: [0, 2.31, -.815], turn: [Math.PI / 2, 0, 0], color: iron }); bag.add(K.rod(.064, .032, 24), { at: [0, 2.31, -.8135], turn: [Math.PI / 2, 0, 0], color: '#cfc9b8' });
    const needle = new T.Mesh(K.plain(.005, .056, .004), new T.MeshBasicMaterial({ color: K.ink('#a01018') })); needle.geometry.translate(0, .024, 0); needle.position.set(0, 2.29, -.792);
    o.add(bag.mesh(metal({ metalness: .4, roughness: .4 })), needle); scene.add(o);
    const bolts = Array.from({ length: 7 }, () => new Bolt(scene, 13)), climb = new Bolt(scene, 8); let left = [7, 7], volt = 0, wantVolt = 0, mode = null, clock = 0, arc = -1, power = 0;
    const hum = () => { const k = 1 - Math.min(...left) / 7; S.loop('chair_hum', true, { v: .30 + k * .5, rate: .9 + k * .15 }); wantVolt = .15 + k * .4; };
    async function charge(who) { S.loop('chair_hum', true, { v: 1.1, rate: 1.2 }); snd('chair_charge'); wantVolt = 1; room.power(.45, 1.2); arc = 0; if (who) { room.rival.set('strapped'); room.rival.face('scared'); room.rival.fear = 1; } await C.wait(1.35); }
    function let_go() { mode = null; arc = -1; power = 0; bolts.forEach(b => b.off()); room.fx.zapHold = false; room.power(1, .5); }

    return {
      kind: 'chair', word: ['ELECTRIC', 'CHAIR'],
      set(l, now) { left = l.slice(); if (now) hum(); },
      async demo() {
        room.watch([0, 1.72, -1.0], .7); snd('clank'); room.flicker(.5); await C.wait(.4); arc = 0; wantVolt = 1; snd('chair_charge', { secs: 1.6 }); await C.wait(1.25);
        mode = 'demo'; power = .6; snd('chair_arc'); room.light('#9cc6ff', 2.2, [0, 1.7, -.7], 4); room.flicker(.6); await C.wait(.3); snd('chair_arc', { rate: 1.2 }); room.rival.jolt(.6); await C.wait(.35); let_go(); hum(); room.watch(null); await C.wait(.35);
      },
      async hit(who, n, l) {
        const secs = .75 + Math.min(1.1, n * .14); left = l.slice();
        if (who) { room.watch(HIS_HEAD, .55, 4); await charge(1); mode = 'him'; power = 1; const r = room.rival; r.shock(true); r.face('pain'); snd('chair_zap', { secs, far: .35 }); snd('hurt', { far: .6, at: .1 }); room.shake(.4); await C.wait(secs); r.shock(false); r.jolt(1); let_go(); room.smoke.burst([0, 1.5, -1.0], 9, { speed: .12, push: [0, .25, 0], life: 2.2, size: .10, color: '#8d8f8e', alpha: .22, spread: .3 }); } else {
          await charge(0); mode = 'me'; power = 1; room.fx.zapHold = true; room.fx.zap = .55 + n * .06; room.flash(.75, 5); room.light('#a9ccff', 3, [0, 1.6, .4], 2); snd('chair_zap', { secs }); snd('hurt', { at: .08 }); room.shake(1.2 + n * .1); room.fx.soft = 1;
          for (let t = 0; t < secs; t += .18) { room.shake(1); await C.wait(.18); } let_go(); room.fx.soft = 1; room.flash(.3, 3);
        }
        hum(); await C.wait(.3); room.watch(null, 0, 2.6); await C.wait(.2);
      },
      async kill(who) {
        if (who) {
          const r = room.rival; room.watch(HIS_HEAD, .85, 5); room.lean(-.2, 2); await charge(1); mode = 'him'; power = 1.5; r.shock(true); r.face('shout'); snd('chair_zap', { secs: 2.5, far: .3 }); snd('scream', { far: .55 });
          await C.tween(2.4, x => { r.burn(x); if (Math.random() < .35) room.smoke.burst([0, 1.45, -1.0], 1, { speed: .15, push: [0, .3, 0], life: 2.2, size: .13, color: '#6d6e6d', alpha: .3, spread: .4 }); if (Math.random() < .4) room.sparks.burst([rand(-.25, .25), 1.35, -.9], 3, { speed: 1.5, life: .5, size: .007, color: '#cfe2ff' }); room.shake(.35); }, 'line');
          r.shock(false); let_go(); r.face('dead'); r.limp(true); snd('chair_die', { far: .3 }); S.loop('chair_hum', false, { fade: .8 }); room.smoke.burst([0, 1.35, -.95], 16, { speed: .14, push: [0, .3, 0], life: 3, size: .14, color: '#777a79', alpha: .3, spread: .4 }); await C.wait(1.2);
        } else {
          await charge(0); mode = 'me'; power = 1.6; room.fx.zapHold = true; room.fx.zap = 1.2; room.flash(1, 1.6); room.fx.soft = 1; room.fx.wantSoft = .8; room.light('#bcd8ff', 4, [0, 1.6, .4], .8); snd('chair_zap', { secs: 2.2 }); snd('scream', { at: .1 });
          for (let i = 0; i < 9; i++) { room.shake(2); if (i % 3 === 1) room.flash(.6, 4); await C.wait(.22); } room.flash(1, .9); let_go(); snd('chair_die'); S.loop('chair_hum', false, { fade: .8 }); await room.drop(1.3, -1); await C.wait(.5);
        }
      },
      tick(t, dt) {
        clock += dt; volt += (wantVolt - volt) * near(4, dt); needle.rotation.z = 1.1 - volt * 2.2 + Math.sin(t * 31) * .02 * volt; const fresh = clock > .045; if (fresh) clock = 0;
        if (arc >= 0) { arc = (arc + dt * 1.15) % 1; const u = arc, a = horn(1), p = q => [0, 1, 2].map(i => { const f = u * 3, k = Math.min(2, Math.floor(f)); return lerp(q[k][i], q[k + 1][i], f - k); }); if (fresh) climb.strike(p(horn(-1)), p(a), .16, .018); room.light('#7fb0ff', .5 + Math.random() * .4, [0, 1.9, -.8], 9); } else climb.off();
        if (!mode || !fresh) return;
        const strong = power * (.7 + Math.random() * .6), head = [rand(-.17, .17), rand(1.12, 1.44), -.86];
        bolts.forEach((b, i) => {
          if (Math.random() < .25) return b.off();
          if (mode === 'me') { const s = i % 2 ? 1 : -1, eye = room.cam.position; b.strike([s * .43, 1.58, 1.02], [eye.x + rand(-.2, .2), eye.y + rand(-.14, .12), eye.z - .30], .30, .010 * strong); } else { const s = i % 2 ? 1 : -1; b.strike([s * .30, 1.285, -1.0], i < 4 ? head : [s * rand(.1, .4), rand(.8, 1.05), -.72], .22, .022 * strong); }
        });
        if (mode !== 'me') { room.light('#8fbcff', 2.6 * strong, [rand(-.3, .3), 1.5, -.6], 7); if (Math.random() < .5) room.sparks.burst([rand(-.3, .3), 1.28, -.95], 2, { speed: 1.3, life: .4, size: .006, color: '#dbe9ff' }); if (Math.random() < .2) room.flicker(.12); }
      },
      dispose() { S.loop('chair_hum', false, { fade: .3 }); bolts.forEach(b => b.dispose()); climb.dispose(); K.dispose(o); room.fx.zapHold = false; }
    };
  }

  // ================================================================== the glass boxes

  const BOX = { w: .86, d: .74, low: 1.00, high: 1.80 };
  function water(room) {
    const o = new T.Group(), scene = room.scene, iron = '#43474a', dark = '#1a1c1d';
    const frame = z => {
      const b = new K.Bag(), { w, d, low, high } = BOX, mid = (low + high) / 2, tall = high - low;
      for (const x of [-1, 1]) for (const q of [-1, 1]) b.add(K.box(.026, tall, .026, .004), { at: [x * w / 2, mid, z + q * d / 2], color: iron });
      for (const y of [low, high]) { for (const q of [-1, 1]) b.add(K.box(w + .03, .032, .032, .005), { at: [0, y, z + q * d / 2], color: iron }); for (const x of [-1, 1]) b.add(K.box(.032, .032, d, .005), { at: [x * w / 2, y, z], color: iron }); }
      b.add(K.plain(w, .012, d), { at: [0, high + .01, z], color: dark }); b.add(K.rod(.05, .07, 14), { at: [.22, high + .04, z], color: '#6a3a1e' }); for (const x of [-.34, .34]) b.add(K.rod(.007, 1.3, 6), { at: [x, high + .66, z], color: dark });
      b.add(K.cable([[.22, high + .07, z], [.24, high + .4, z], [.5, high + .7, z - .1], [.7, 2.9, z - .3]], .028, 8), { color: '#26282a' });
      return b.mesh(metal());
    };
    const pane = new T.MeshStandardMaterial({ color: '#bcd6d8', transparent: true, opacity: .07, roughness: .06, metalness: .2, depthWrite: false, envMapIntensity: 1.6, side: T.DoubleSide });
    const his = new T.Group(), mine = new T.Group(), glass = z => { const m = new T.Mesh(new T.BoxGeometry(BOX.w, BOX.high - BOX.low, BOX.d), pane); m.position.set(0, (BOX.low + BOX.high) / 2, z); m.renderOrder = 6; return m; };
    his.add(frame(-1.02), glass(-1.02)); mine.add(frame(1.14)); o.add(his, mine); scene.add(o);
    // his water: a tinted body and a bright surface with ripples
    const uni = { uT: { value: 0 }, uTop: { value: 1 } }, tint = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: uni, vertexShader: 'varying vec3 vP; void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }',
      fragmentShader: 'varying vec3 vP; uniform float uT,uTop; void main(){ float d=uTop-vP.y; float w=sin(vP.x*19.+uT*2.1)*sin(vP.x*7.-uT*1.3+vP.z*9.); vec3 c=mix(vec3(.20,.42,.44),vec3(.035,.13,.15),smoothstep(0.,.5,d)); c+=vec3(.25,.42,.42)*pow(max(0.,w),6.)*.35; c+=vec3(.65,.85,.85)*smoothstep(.012,.0,d); gl_FragColor=vec4(c,mix(.50,.72,smoothstep(0.,.5,d))); }' });
    const body = new T.Mesh(new T.BoxGeometry(BOX.w - .03, 1, BOX.d - .03), tint); body.renderOrder = 4; his.add(body);
    const skin = new T.Mesh(new T.PlaneGeometry(BOX.w - .03, BOX.d - .03), new T.MeshStandardMaterial({ color: '#9cc4c6', transparent: true, opacity: .42, roughness: .08, metalness: .3, depthWrite: false })); skin.rotation.x = -Math.PI / 2; skin.renderOrder = 5; his.add(skin);
    const stream = new T.Mesh(new T.CylinderGeometry(.020, .028, 1, 10, 1, true), new T.MeshStandardMaterial({ color: '#cfe6e8', transparent: true, opacity: .55, roughness: .1, depthWrite: false })); stream.visible = false; his.add(stream);
    const drops = new K.Bits(160, { gravity: 5.5, drag: .2, soft: .5 }), bubbles = new K.Bits(90, { gravity: -1.1, drag: 2.4, soft: .3 }); drops.mesh.renderOrder = 7; bubbles.mesh.renderOrder = 7; o.add(drops.mesh, bubbles.mesh);
    const eyeLevel = l => l >= 7 ? -.3 : l <= 0 ? 1.3 : [0, .43, .33, .25, .17, .10, .04][l], chin = l => l >= 7 ? BOX.low - .02 : l <= 0 ? 1.70 : 1.215 - (l - 1) * .034;
    let left = [7, 7], level = BOX.low - .02, wantLevel = level, pour = 0, up = 1.1, drown = 0, running = false;
    const aim = l => { wantLevel = chin(l[1]); room.fx.wantLevel = eyeLevel(l[0]); };
    const lower = () => { his.position.y = mine.position.y = up; };
    return {
      kind: 'water', word: 'DROWNING',
      set(l, now) { left = l.slice(); if (now) { up = 0; aim(l); level = wantLevel; room.fx.level = room.fx.wantLevel; lower(); } },
      async demo() { room.watch([0, 1.5, -1.0], .6); snd('box_down', { secs: 1.9 }); await C.tween(1.9, x => { up = 1.1 * (1 - x); lower(); }, 'both'); room.shake(.7); room.rival.jolt(.5); snd('water_valve'); await C.wait(.45); pour = .7; await C.wait(.8); room.watch(null); await C.wait(.3); },
      async hit(who, n, l) {
        const secs = 1.2 + Math.min(1.3, n * .17); left = l.slice(); snd('water_valve', { v: .8, far: who ? .5 : 0 }); if (who) room.watch(HIS_HEAD, .5, 4); await C.wait(.35);
        snd('water_pour', { secs: secs + .4, far: who ? .5 : 0 }); snd('water_drain', { v: .35, far: who ? 0 : .6 }); aim(l);
        if (who) { pour = secs; room.rival.face('scared'); room.rival.fear = 1; } else { room.fx.slosh = 1; room.fx.bubbles = 1; room.shake(.7); } await C.wait(secs); if (!who && l[0] <= 3) snd('gasp'); await C.wait(.25); room.watch(null, 0, 2.6);
      },
      async kill(who) {
        if (who) {
          const r = room.rival; room.watch(HIS_HEAD, .85, 4); room.lean(-.2, 1.6); snd('water_pour', { secs: 2, far: .4 }); pour = 1.6; wantLevel = 1.70; r.set('scared'); r.face('shout'); r.fear = 1; await C.wait(1.0); snd('drown', { far: .35 }); r.set('choke'); r.face('pain'); drown = 1;
          for (let i = 0; i < 7; i++) { r.jolt(.7); await C.wait(.36); } r.face('dead'); r.fear = 0; r.limp(false); Object.assign(r.slack, { lean: -.10, nod: .40, roll: .27, turn: .10 });               /* still inside the glass */ drown = .25; await C.wait(1.4); drown = 0;
        } else {
          snd('water_pour', { secs: 2 }); room.fx.slosh = 1.4; room.fx.bubbles = 1.4; room.fx.wantLevel = 1.15; await C.wait(1.1); room.fx.wantUnder = 1; S.under(1); snd('drown'); snd('scream', { v: .35 }); for (let i = 0; i < 6; i++) { room.shake(.9); room.fx.bubbles = 1.3; await C.wait(.4); }
          room.fx.wantSoft = .9; await C.tween(1.8, x => { room.head.roll = x * .3; room.fx.dark = x * .22; }, 'both');
        }
      },
      tick(t, dt) {
        uni.uT.value = t % 600; level += (wantLevel - level) * near(1.5, dt); const w = level + Math.sin(t * 2.3) * .003; uni.uTop.value = w + up; const h = Math.max(.001, w - BOX.low); body.visible = skin.visible = h > .004; body.scale.y = h; body.position.set(0, BOX.low + h / 2, -1.02); skin.position.set(0, w, -1.02); skin.rotation.z = Math.sin(t * 1.1) * .01;
        pour = Math.max(0, pour - dt); stream.visible = pour > 0; if (pour > 0) { const from = BOX.high - .01, to = Math.max(BOX.low, w); stream.scale.set(1 + Math.sin(t * 40) * .12, from - to, 1); stream.position.set(.22, (from + to) / 2, -1.02); if (Math.random() < .8) drops.burst([.22, to + .01, -1.02], 2, { speed: .6, push: [0, .6, 0], life: .5, size: .010, color: '#cfe8ea', alpha: .7, spread: .05 }); }
        if (drown > 0 && Math.random() < drown * .7) bubbles.burst([rand(-.09, .09), 1.18, -.84], 2, { speed: .18, push: [0, .2, 0], life: .7, size: .014, color: '#d8f0f0', alpha: .55, spread: .04 });
        drops.material.uniforms.uScale.value = bubbles.material.uniforms.uScale.value = room.sparks.material.uniforms.uScale.value; drops.tick(dt); bubbles.tick(dt);
        if (running !== pour > 0) { running = pour > 0; S.loop('water_run', running, { v: .3, fade: .5 }); }
      },
      dispose() { S.loop('water_run', false, { fade: .2 }); S.under(0); K.dispose(o); room.fx.wantLevel = -.3; }
    };
  }

  const KINDS = { saw, chair, water };
  LL.Machines = { kinds: Object.keys(KINDS), shared: { saw: true, chair: false, water: true }, create: (kind, room) => (KINDS[kind] || saw)(room) };
})(typeof globalThis !== 'undefined' ? globalThis : this);
