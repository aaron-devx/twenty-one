/* Twenty-One: the room. The table, the lamp, the walls, my eyes, and what happens to my sight (water, shocks, paint).
   People are in avatar.js, cards in cards.js, televisions in tv.js, machines in machines.js, the photographs in intro.js. */
(function (root) {
  const LL = root.LL = root.LL || {};
  const T = root.THREE, K = LL.Kit, A = LL.Art, C = LL.Clock;
  const { lerp, clamp, near, v3 } = K;
  const TABLE = { y: .80, x: 1.15, back: -.70, front: .78 };
  const Room = LL.Room = { ready: false, t: 0, mode: 'menu', phone: false, TABLE, W: 1280, H: 720 };

  let ren, scene, cam, target, half, blurred, post, calmPost, bright, blur, flat, flatCam, px = 1;
  const lights = {};

  // ------------------------------------------------------------------ building

  function buildTable(o) {
    const w = TABLE.x * 2, d = TABLE.front - TABLE.back, mid = (TABLE.front + TABLE.back) / 2;
    const felt = K.shaded(new T.MeshStandardMaterial({ map: K.texture(A.Paint.felt()), roughness: .96, envMapIntensity: .25 }));
    if (!Room.plain) { const bump = felt.bumpMap = K.texture(A.Paint.feltBump(), 5, 3.2); bump.encoding = T.LinearEncoding; felt.bumpScale = .0009; }
    const top = new T.Mesh(new T.PlaneGeometry(w, d), felt);
    top.rotation.x = -Math.PI / 2; top.position.set(0, TABLE.y, mid); top.receiveShadow = true;
    const bag = new K.Bag(), wood = '#f0b090';
    const rim = (sx, sz, x, z) => bag.add(K.box(sx, .10, sz, .014), { at: [x, TABLE.y - .034, z], color: wood });
    rim(w + .13, .065, 0, TABLE.back - .03); rim(w + .13, .065, 0, TABLE.front + .03); rim(.065, d, -TABLE.x - .03, mid); rim(.065, d, TABLE.x + .03, mid);
    bag.add(K.plain(w - .1, .16, d - .1), { at: [0, TABLE.y - .13, mid], color: '#7a5040' });
    for (const x of [-1, 1]) for (const z of [TABLE.back + .12, TABLE.front - .12]) bag.add(K.box(.1, .7, .1, .01), { at: [x * (TABLE.x - .12), .35, z], color: '#4a3022' });
    o.add(top, bag.mesh(new T.MeshStandardMaterial({ vertexColors: true, map: K.texture(A.Paint.wood()), roughness: .5, envMapIntensity: .6 })));
  }

  function buildShell(o) {
    const wall = K.texture(A.Paint.wall(), 2.2, 1.1), side = (w, h, x, y, z, ry, rx, color, map) => {
      // almost black behind everything, yet as wide as the picture: on a phone their light is worked out at the corners of a coarse net
      const m = new T.Mesh(Room.plain ? new T.PlaneGeometry(w, h, 14, 8) : new T.PlaneGeometry(w, h), Room.plain ? new T.MeshLambertMaterial({ map, color: K.ink(color) }) : new T.MeshStandardMaterial({ map, color: K.ink(color), roughness: .92, envMapIntensity: .3 }));
      m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, 0); m.receiveShadow = !Room.plain; o.add(m);
    };
    side(6.8, 3.1, 0, 1.55, -2.75, 0, 0, '#a9a69b', wall); side(6.6, 3.1, -3.0, 1.55, .4, Math.PI / 2, 0, '#96938a', wall); side(6.6, 3.1, 3.0, 1.55, .4, -Math.PI / 2, 0, '#96938a', wall); side(6.8, 3.1, 0, 1.55, 3.3, Math.PI, 0, '#85827a', wall);
    const floor = K.texture(A.Paint.wall(), 2.6, 2.6); side(6.8, 6.8, 0, 0, .3, 0, -Math.PI / 2, '#7a6d5c', floor);
  }

  // Everything that doesn't move: the rival's chair, a suitcase, crates, pipes and cables.
  function buildThings(o) {
    const bag = new K.Bag(), put = (g, at, color, turn) => bag.add(g, { at, color, turn });
    // chair
    put(K.box(.70, .80, .07, .02), [0, .90, -1.30], '#5a3323'); put(K.box(.58, .62, .04, .03), [0, .92, -1.262], '#6d3f2a'); put(K.box(.64, .07, .5, .02), [0, .49, -1.02], '#5a3323');
    for (const x of [-1, 1]) {
      put(K.box(.05, .92, .06, .012), [x * .365, .86, -1.30], '#2c1b13'); put(K.box(.10, .05, .50, .016), [x * .42, .64, -1.03], '#2c1b13'); put(K.box(.05, .64, .05, .01), [x * .42, .32, -.83], '#2c1b13'); put(K.box(.05, .5, .05, .01), [x * .34, .25, -1.26], '#2c1b13');
      for (let k = 0; k < 6; k++) put(K.rod(.007, .01, 8), [x * .32, .60 + k * .125, -1.262], '#a58a5a', [Math.PI / 2, 0, 0]);
    }
    // suitcase on a crate, in front of the small television
    put(K.box(.62, .64, .42, .01), [-.86, .32, -1.42], '#2e2319'); for (const y of [.12, .32, .52]) put(K.plain(.63, .012, .43), [-.86, y, -1.42], '#0c0907');
    put(K.box(.46, .30, .13, .022), [-.84, .79, -1.38], '#17181a', [0, .12, 0]); put(K.plain(.462, .008, .134), [-.84, .80, -1.38], '#3c3d3e', [0, .12, 0]);
    for (const x of [-.12, .12]) put(K.box(.036, .03, .012, .003), [-.84 + x, .865, -1.312 - x * .12], '#8e8c84', [0, .12, 0]);
    put(new T.TorusGeometry(.045, .009, 6, 14, Math.PI), [-.84, .945, -1.38], '#242526', [0, .12, 0]);
    // crates and pipes along the walls
    put(K.box(.8, .5, .6, .01), [-2.0, .25, -2.3], '#2b2118'); put(K.box(.6, .46, .5, .01), [-1.95, .73, -2.35], '#33271c', [0, .3, 0]); put(K.box(.7, .8, .6, .01), [2.35, .4, -2.25], '#2b2118', [0, -.2, 0]);
    for (const [x, r] of [[-2.55, .05], [-2.38, .03], [2.1, .045], [2.72, .06], [.12, .035]]) { put(K.rod(r, 3.1, 12), [x, 1.55, -2.66], '#3b3a36'); put(K.rod(r * 1.35, .06, 12), [x, 1.1, -2.66], '#45433e'); }
    put(K.rod(.05, 5.8, 12), [0, 2.72, -2.55], '#34332f', [0, 0, Math.PI / 2]); put(K.rod(.035, 5.8, 12), [0, 2.55, -2.60], '#3d3a33', [0, 0, Math.PI / 2]);
    // beams under the ceiling, and cables
    for (const z of [-1.7, -.2, 1.3]) put(K.box(6, .12, .12, .008), [0, 2.96, z], '#191716');
    const sag = (a, b, low, r) => bag.add(K.cable([a, [(a[0] * 2 + b[0]) / 3, lerp(a[1], b[1], .33) - low * .85, (a[2] * 2 + b[2]) / 3], [(a[0] + b[0] * 2) / 3, lerp(a[1], b[1], .66) - low, (a[2] + b[2] * 2) / 3], b], r || .009, 5), { color: '#0d0d0d' });
    sag([-1.5, 1.95, -1.9], [-.5, 2.9, -1.7], .5); sag([-.74, 1.78, -1.8], [.1, 2.9, -1.7], .45); sag([1.3, 1.86, -2.2], [.3, 2.9, -1.7], .55); sag([1.2, 1.9, -2.2], [2.6, 2.8, -1.8], .3); sag([-.6, 2.4, -1.0], [-1.9, 2.9, -.3], .25); sag([-.55, 2.4, -1.0], [.2, 2.9, -.2], .3); sag([-2.3, 1.8, -.7], [-1.4, 2.9, -.2], .5); sag([2.4, 1.9, -.7], [1.2, 2.9, -.2], .5);
    o.add(bag.mesh(K.paint({ roughness: .62, envMapIntensity: .5 })));
  }

  // The lamp clamped to the right edge of the table. Its glare is what blinds you when you look that way.
  const BULB = v3(1.44, 1.30, .10);
  function buildLamp(o) {
    const bag = new K.Bag(), dir = v3(.02, TABLE.y, .10).sub(BULB).normalize(), q = new T.Quaternion().setFromUnitVectors(v3(0, -1, 0), dir), e = new T.Euler().setFromQuaternion(q), back = p => BULB.clone().addScaledVector(dir, p).toArray();
    bag.add(K.cone(.045, .125, .13, 24, true), { at: back(-.02), turn: [e.x, e.y, e.z], color: '#2f3a33' }); bag.add(K.cone(.043, .123, .128, 24, true), { at: back(-.019), turn: [e.x, e.y, e.z], size: [-1, 1, 1], color: '#cfc9b8' });
    bag.add(K.rod(.045, .07, 16), { at: back(-.115), turn: [e.x, e.y, e.z], color: '#26302a' }); bag.add(K.box(.09, .07, .09, .01), { at: [1.24, .80, .10], color: '#222222' });
    bag.add(K.cable([[1.24, .84, .10], [1.33, 1.0, .10], [1.66, 1.18, .10], [1.64, 1.40, .10], back(-.15)], .013, 8), { color: '#2a2a29' });
    o.add(bag.mesh(K.paint({ roughness: .4, metalness: .3, side: T.DoubleSide })));
    const bulb = new T.Mesh(new T.SphereGeometry(.034, 16, 12), new T.MeshBasicMaterial({ color: '#fff3da' })); bulb.position.copy(BULB).addScaledVector(dir, .02); o.add(bulb); lights.bulb = bulb;
    const glare = new T.Sprite(new T.SpriteMaterial({ map: K.texture(A.Paint.glare()), blending: T.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, toneMapped: false })); glare.position.copy(BULB).addScaledVector(dir, .05); glare.scale.set(1.5, .75, 1); o.add(glare); lights.glare = glare;
    const key = lights.key = new T.SpotLight('#fbe8c6', 4.9, 4.2, .60, .34, 1.7); key.position.copy(BULB); key.target.position.set(.05, TABLE.y, .13); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -.0009; key.shadow.normalBias = .012; key.shadow.camera.near = .12; key.shadow.camera.far = 5; key.shadow.radius = 2; o.add(key, key.target);
  }
  function buildLights(o) {
    const face = lights.face = new T.SpotLight('#dfe4e2', .6, 5, .40, .85, 1.1); face.position.set(.55, 2.2, .55); face.target.position.set(0, 1.12, -1.02);
    const tvR = lights.tvR = new T.PointLight('#c6d3da', 1.15, 4.4, 1.5), tvL = lights.tvL = new T.PointLight('#c6d3da', 1.0, 4.2, 1.5); tvR.position.set(.84, 1.45, -1.42); tvL.position.set(-1.0, 1.52, -1.24);
    const flash = lights.flash = new T.PointLight('#ff2a2a', 0, 5, 1.2); flash.position.set(0, 1.9, -.2);
    lights.sky = Room.plain ? new T.HemisphereLight('#5c686c', '#b4b0a2', .9) : new T.HemisphereLight('#46525a', '#15100c', .30); lights.sky.full = lights.sky.intensity;      // without mirrors it has to give their light too
    o.add(face, face.target, tvR, tvL, flash, lights.sky);
  }

  // A few bright shapes in the dark, for shiny things to mirror.
  function mirrorOf() {
    const s = new T.Scene(), glow = (color, w, h, x, y, z, k) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    s.background = new T.Color('#060708');
    glow('#cfdce2', 2, 1.7, 2.2, 1.2, -4, 1.5); glow('#cfdce2', 1.2, 1.2, -3.4, 1.8, -3.6, 1.2); glow('#cfdce2', 1.6, 1, -1.6, 1.6, -4, 1); glow('#ffe2b4', .9, .9, 3.4, 1.4, .2, 5); glow('#cfdce2', 1.4, 1.2, -4.5, 1, .2, 1); glow('#cfdce2', 1.4, 1.2, 4.4, 1.6, -1.4, 1); glow('#5b6a4d', 5, 5, 0, -2.4, 0, .28); glow('#9a9a94', 3, .3, 0, 4, 0, .5);
    const maker = new T.PMREMGenerator(ren), out = maker.fromScene(s, .035).texture; maker.dispose(); return out;
  }

  // ------------------------------------------------------------------ my sight

  const QUAD = 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }';
  // Edges without steps. On a computer the graphics card does it with four samples for every point. Copying those together makes some phones stutter
  // (three.js issue 34599), so there it is done in the finished picture: along an edge to both of its ends, and then as far beside it as the step is off (FXAA).
  const SAMPLES = `
      #define clean(v) texture2D(tS,v).rgb
      `, SMOOTH = `
      float lum(vec2 v){ return dot(texture2D(tS,v).rgb,vec3(.299,.587,.114)); }
      vec3 clean(vec2 v){
        vec2 s=1./uRes; float m=lum(v), n=lum(v+vec2(0.,s.y)), o=lum(v-vec2(0.,s.y)), e=lum(v+vec2(s.x,0.)), w=lum(v-vec2(s.x,0.));
        float range=max(m,max(max(n,o),max(e,w)))-min(m,min(min(n,o),min(e,w))); if(range<max(.03,max(m,max(max(n,o),max(e,w)))*.10)) return texture2D(tS,v).rgb;
        float ne=lum(v+s), sw=lum(v-s), nw=lum(v+vec2(-s.x,s.y)), se=lum(v+vec2(s.x,-s.y));
        bool lies=abs(nw+sw-2.*w)+2.*abs(n+o-2.*m)+abs(ne+se-2.*e)>=abs(nw+ne-2.*n)+2.*abs(w+e-2.*m)+abs(sw+se-2.*o);
        float l1=lies?o:w, l2=lies?n:e, g1=abs(l1-m), g2=abs(l2-m), over=.25*max(g1,g2), st=lies?s.y:s.x, mid; if(g1>=g2){ st=-st; mid=.5*(l1+m); } else mid=.5*(l2+m);
        vec2 p=v; if(lies) p.y+=st*.5; else p.x+=st*.5; vec2 d=lies?vec2(s.x,0.):vec2(0.,s.y), p1=p-d, p2=p+d; float a=lum(p1)-mid, b=lum(p2)-mid, k=1.5; bool x1=abs(a)>=over, x2=abs(b)>=over;
        for(int i=0;i<8;i++){ if(!x1){ p1-=d*k; a=lum(p1)-mid; x1=abs(a)>=over; } if(!x2){ p2+=d*k; b=lum(p2)-mid; x2=abs(b)>=over; } if(x1&&x2) break; k=i<2?2.:i<4?3.:6.; }
        float t1=lies?v.x-p1.x:v.y-p1.y, t2=lies?p2.x-v.x:p2.y-v.y, off=((t1<t2?a:b)<0.)!=(m-mid<0.)?.5-min(t1,t2)/(t1+t2):0., one=clamp(abs((2.*(n+o+e+w)+nw+ne+sw+se)/12.-m)/range,0.,1.);
        one=(3.-2.*one)*one*one; off=max(off,one*one*.6); if(lies) v.y+=off*st; else v.x+=off*st; return texture2D(tS,v).rgb; }
      `;
  function buildPost(waves, splat) {
    flat = new T.Scene(); flatCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); const sight = Room.plain ? SMOOTH : SAMPLES;
    const pass = (uniforms, fragmentShader) => new T.ShaderMaterial({ uniforms, vertexShader: QUAD, fragmentShader, depthTest: false, depthWrite: false });
    bright = pass({ tS: { value: null }, uStep: { value: new T.Vector2() } }, `varying vec2 vU; uniform sampler2D tS; uniform vec2 uStep; void main(){ vec3 c=vec3(0.); for(int x=0;x<2;x++) for(int y=0;y<2;y++) c+=texture2D(tS,vU+(vec2(float(x),float(y))-.5)*uStep*2.).rgb; c*=.25; float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(.62,1.0,l),1.); }`);
    blur = pass({ tS: { value: null }, uDir: { value: new T.Vector2() } }, `varying vec2 vU; uniform sampler2D tS; uniform vec2 uDir; void main(){ vec3 c=texture2D(tS,vU).rgb*.19; float w[5]; w[0]=.165;w[1]=.115;w[2]=.07;w[3]=.036;w[4]=.019; for(int i=0;i<5;i++){ vec2 d=uDir*(float(i)*1.7+1.2); c+=(texture2D(tS,vU+d).rgb+texture2D(tS,vU-d).rgb)*w[i]; } gl_FragColor=vec4(c,1.); }`);
    const num = v => ({ value: v });
    post = pass({ tS: num(null), tB: num(null), tW: num(waves), tP: num(splat), uRes: num(new T.Vector2(1, 1)), uT: num(0), uLevel: num(-.3), uUnder: num(0), uSlosh: num(0), uBub: num(0), uFlash: num(0), uRed: num(0), uDark: num(0), uShake: num(0), uZap: num(0), uSplat: num(0), uSoft: num(0), uGrey: num(.24) }, `
      varying vec2 vU; uniform sampler2D tS,tB,tW,tP; uniform vec2 uRes; uniform float uT,uLevel,uUnder,uSlosh,uBub,uFlash,uRed,uDark,uShake,uZap,uSplat,uSoft,uGrey;${sight}
      float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      void main(){
        vec2 uv=vU; float asp=uRes.x/uRes.y; vec2 p=vec2(uv.x*asp,uv.y), off=vec2(0.); float edge=smoothstep(.22,.78,length((uv-.5)*vec2(1.,.92)));
        // water in the glass box around my head
        float line=uLevel+(texture2D(tW,vec2(p.x*.32+uT*.03,uT*.021)).b-.5)*(.05+uSlosh*.35)+sin(p.x*6.+uT*2.1)*(.003+uSlosh*.02); line=mix(line,1.4,uUnder);
        float below=uLevel<-.15&&uUnder<.001?0.:smoothstep(.0022,-.0022,uv.y-line);
        if(below>.001){ vec2 w1=texture2D(tW,p*.7+vec2(uT*.02,uT*.035)).rg-.5, w2=texture2D(tW,p*1.5+vec2(-uT*.03,uT*.02)).rg-.5; off+=(w1+w2*.6)*.055*below; }
        // electricity tears the picture into strips
        if(uZap>.001){ float row=floor(uv.y*70.); off.x+=(h(vec2(row,floor(uT*34.)))-.5)*.10*uZap*step(.60,h(vec2(row*.31,floor(uT*22.)))); }
        off+=(vec2(h(vec2(uT,1.)),h(vec2(uT,2.)))-.5)*uShake*.018;
        vec2 q=clamp(uv+off,.001,.999); float ca=.0004+.0019*edge+uShake*.003+uZap*.008+uSoft*.006;
        vec3 c=vec3(clean(q+vec2(ca,0.)).r,clean(q).g,clean(q-vec2(ca,0.)).b), b=texture2D(tB,q).rgb;
        if(uSoft>.01){ vec2 r=vec2(.006,.010)*uSoft; c=(c+texture2D(tS,q+r).rgb+texture2D(tS,q-r).rgb+texture2D(tS,q+vec2(r.x,-r.y)).rgb+texture2D(tS,q-vec2(r.x,-r.y)).rgb)*.2; }
        c=1.-(1.-c)*(1.-b*.85);
        float l=dot(c,vec3(.3,.59,.11)); c=mix(c,vec3(l),uGrey); c*=vec3(1.,1.,.94); c=mix(c,c*c*(3.-2.*c),.35);
        // below the waterline
        if(below>.001){ float d=line-uv.y; vec3 wa=mix(c*vec3(.55,.85,.86)+vec3(.012,.045,.050),vec3(.018,.075,.082)+c*(.22+.24*uUnder),smoothstep(0.,.6,d)); float k1=texture2D(tW,p*1.1+vec2(uT*.03,uT*.05)).b,k2=texture2D(tW,p*1.6+vec2(-uT*.04,uT*.03)).b; wa+=vec3(.62,.95,.92)*pow(clamp(1.-abs(k1-k2)*3.2,0.,1.),8.)*.16*exp(-max(d,0.)*3.);
          if(uBub>.01){ vec2 g=vec2(p.x*30.+sin(uT*2.+p.y*14.)*.3,p.y*24.-uT*7.), i=floor(g), f=fract(g)-.5, cc=vec2(h(i+5.)-.5,h(i+6.)-.5)*.5; float s=.05+.16*h(i+9.)*h(i+4.), o=smoothstep(s,s*.2,length(f-cc))*.35+smoothstep(s*.5,0.,length(f-cc-vec2(-.3,.35)*s))*.8; wa+=vec3(.75,.96,.95)*o*step(h(i+2.),uBub*.6)*.6; }
          c=mix(c,wa,below); }
        c+=vec3(.75,.95,.95)*exp(-abs(uv.y-line)*250.)*.5*step(-.05,uLevel)*(1.-uUnder);
        c=mix(c,vec3(l*1.25+.10,l*.10,l*.10),uRed*(.35+.65*edge));
        if(uSplat>.001){ vec4 s=texture2D(tP,uv); c=mix(c,s.rgb*.8,s.a*smoothstep(1.-uSplat,1.35-uSplat,s.a*.6+edge*.75)); }
        c+=vec3(.55,.75,1.)*uZap*.22*h(vec2(floor(uT*26.),3.));
        c*=mix(1.,smoothstep(1.06,.26,length((uv-.5)*vec2(1.10,1.02))),.86);
        c=mix(c,vec3(1.),uFlash); c*=1.-uDark;
        c+=(h(uv*uRes+fract(uT)*91.)-.5)*(.032+uFlash*.02); gl_FragColor=vec4(c,1.); }`);
    // The same without water, electricity and torn colours: enough for most of a match, and much less work. Phones use it whenever they can.
    calmPost = pass(post.uniforms, `
      varying vec2 vU; uniform sampler2D tS,tB; uniform vec2 uRes; uniform float uT,uFlash,uRed,uDark,uGrey;${sight}
      float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      void main(){
        vec2 m=vU-.5; vec3 c=clean(vU); c=1.-(1.-c)*(1.-texture2D(tB,vU).rgb*.85);
        float l=dot(c,vec3(.3,.59,.11)); c=mix(c,vec3(l),uGrey); c*=vec3(1.,1.,.94); c=mix(c,c*c*(3.-2.*c),.35);
        c=mix(c,vec3(l*1.25+.10,l*.10,l*.10),uRed*(.35+.65*smoothstep(.22,.78,length(m*vec2(1.,.92)))));
        c*=mix(1.,smoothstep(1.06,.26,length(m*vec2(1.10,1.02))),.86); c=mix(c,vec3(1.),uFlash)*(1.-uDark);
        c+=(h(vU*uRes+fract(uT)*91.)-.5)*(.032+uFlash*.02); gl_FragColor=vec4(c,1.); }`);
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), post); quad.frustumCulled = false; flat.add(quad); flat.quad = quad;
  }

  // Everything below decays or moves by itself. Set it and forget it.
  const fx = Room.fx = { shake: 0, flash: 0, red: 0, dark: 1, zap: 0, splat: 0, soft: 0, level: -.3, wantLevel: -.3, under: 0, slosh: 0, bubbles: 0, hold: {} };
  Room.shake = k => { fx.shake = Math.max(fx.shake, k * (LL.calm ? .25 : 1)); };
  Room.flash = (k, slow) => { fx.flash = Math.max(fx.flash, k * (LL.calm ? .25 : 1)); fx.flashSpeed = slow || 3; };
  Room.light = (color, k, at, speed) => { lights.flash.color.set(color); fx.lamp = k * (LL.calm ? .35 : 1); fx.lampSpeed = speed || 6; lights.flash.position.set(...(at || [0, 1.9, -.2])); };
  Room.flicker = s => { fx.flick = s; };
  Room.fade = (to, secs) => { const from = fx.dark; return C.tween(secs || .4, x => { fx.dark = lerp(from, to, x); }, 'line'); };
  Room.power = (to, secs) => { const from = Room.lamps; return C.tween(secs || .3, x => { Room.lamps = lerp(from, to, x); }, 'line'); };      // the lights of the room
  Room.lamps = 1;

  // ------------------------------------------------------------------ my head

  const VIEWS = {
    match: { at: [0, 1.42, 1.10], to: [0, .90, -.50], wide: 89, tall: [56, 66] },
    menu: { at: [.50, 1.30, .62], to: [.02, 1.27, -1.40], wide: 72, tall: [38, 62] }
  };
  const head = { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, z: 0, pull: 0, zoom: 0, spot: v3(0, 1, -1), base: null };
  Room.head = head;
  Room.gaze = { yaw: 0, pitch: 0 };                // where the mouse or the phone points, in radians. + is right and down
  Room.reach = 1;                                  // how far I may look around (less while the trump panel is open)
  // Turns my head to a point by itself: at a machine, at the rival, at the counter. k is how much of my own looking around is taken over.
  Room.watch = (point, k, speed) => { head.wantPull = point ? (k === undefined ? .8 : k) : 0; head.speed = speed || 3.2; if (point) head.goal = v3(...point); };
  Room.lean = (z, speed) => { head.wantZ = z; head.zSpeed = speed || 3; };
  // My end: the head tips over to the side and comes to lie on the table.
  Room.drop = (secs, side) => {
    const s = side || 1; head.fallen = 0;
    return C.tween(secs || 1.5, (e, x) => { const y = x < .72 ? Math.pow(x / .72, 2) : 1 - Math.sin((x - .72) / .28 * Math.PI) * .06; head.fallen = y; head.side = s; }, 'line');
  };

  function moveHead(t, dt) {
    const v = VIEWS[Room.mode] || VIEWS.match, calm = LL.calm ? .3 : 1, g = Room.gaze, k = near(7, dt);
    head.yaw += (g.yaw * Room.reach - head.yaw) * k; head.pitch += (g.pitch * Room.reach - head.pitch) * k;
    head.pull += ((head.wantPull || 0) - head.pull) * near(head.speed || 3, dt); if (head.goal) head.spot.lerp(head.goal, near(head.speed || 3, dt));
    head.z += ((head.wantZ || 0) - head.z) * near(head.zSpeed || 3, dt);
    const at = v3(...v.at), to = v3(...v.to), dir = to.clone().sub(at); let yaw = Math.atan2(dir.x, -dir.z), pitch = Math.asin(dir.y / dir.length());
    const s = head.spot.clone().sub(at), sy = Math.atan2(s.x, -s.z), sp = Math.asin(s.y / s.length());
    const alive = Room.mode === 'match' && !head.fallen ? 1 : Room.mode === 'menu' ? .8 : 0;
    yaw = lerp(yaw + head.yaw, sy + head.yaw * .25, head.pull) + Math.sin(t * .37) * .006 * alive; pitch = lerp(pitch - head.pitch, sp - head.pitch * .25, head.pull) + Math.sin(t * 1.3) * .0035 * alive;
    const q = fx.shake * .045, r = () => (Math.random() - .5) * q;
    cam.position.set(at.x + Math.sin(yaw) * .07 + Math.sin(t * .5) * .006 * alive + r(), at.y + Math.sin(t * 1.3) * .004 * alive + r(), at.z + head.z + (1 - Math.cos(yaw)) * .05);
    let roll = Math.sin(t * .41) * .003 * alive - head.yaw * .035 * calm + r() * .5 + head.roll;
    if (Room.mode === 'menu') cam.position.x += Math.sin(t * .11) * .10;
    if (head.fallen) { const f = head.fallen, e = head.side; cam.position.x += e * .30 * f; cam.position.y = lerp(cam.position.y, TABLE.y + .10, f); cam.position.z -= .10 * f; roll -= e * 1.32 * f; pitch = lerp(pitch, .10, f); yaw = lerp(yaw, -e * .10, f); }
    cam.rotation.set(pitch, -yaw, roll, 'YXZ'); cam.updateMatrixWorld();                 // so that signs on the cards don't lag a frame behind
  }
  function frame() {
    const v = VIEWS[Room.mode] || VIEWS.match, aspect = Room.W / Room.H, tall = 2 * Math.atan(Math.tan(v.wide * Math.PI / 360) / aspect) * 180 / Math.PI;
    cam.aspect = aspect; cam.fov = clamp(tall, v.tall[0], v.tall[1]) * (1 - head.zoom); cam.updateProjectionMatrix();
  }

  // ------------------------------------------------------------------ the rival

  Room.seat = (look, tone) => {
    if (Room.rival) Room.rival.dispose();
    const r = Room.rival = LL.Avatar.build(look, tone || 0);
    r.sit(); r.group.position.set(0, 0, -1.02); scene.add(r.group);
    return r;
  };
  Room.clearSeat = () => { if (Room.rival) Room.rival.dispose(); Room.rival = null; };
  const faces = {};
  Room.portrait = (look, tone) => { const key = look + (tone || 0); if (!faces[key] && Room.ready) faces[key] = LL.Avatar.portrait(ren, look, tone || 0, 160); return faces[key] || ''; };
  Room.portraitReady = (look, tone) => !!faces[look + (tone || 0)];

  // ------------------------------------------------------------------ start, size, draw

  const STEPS = [.6, .75, .9, 1, 1.2, 1.5, 1.8], times = []; let level = 5, top = 5;      // how many points of the picture for one of the page
  Room.init = canvas => {
    if (!T) return false;
    try { ren = new T.WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }); } catch (e) { return false; }
    // the finished picture takes only the colours from the one with all the samples, not the depths. (Throwing the rest away with
    // invalidateFramebuffer would be cheaper still, but it breaks the picture on some phones: three.js issue 22967.)
    if (ren.capabilities.isWebGL2) { const gl = ren.getContext(), blit = gl.blitFramebuffer; gl.blitFramebuffer = (a, b, c, d, e, f, g, h, mask, how) => blit.call(gl, a, b, c, d, e, f, g, h, gl.COLOR_BUFFER_BIT, how); }
    ren.outputEncoding = T.LinearEncoding; ren.toneMapping = T.ACESFilmicToneMapping; ren.toneMappingExposure = 1.12;
    const plain = Room.plain = root.PLAIN === undefined ? Room.phone : root.PLAIN; if (plain) LL.Plain.on();      // PLAIN: a test asks for one of the two
    ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; ren.autoClear = true; ren.info.autoReset = false;
    scene = new T.Scene(); scene.background = new T.Color('#030303'); scene.fog = new T.Fog('#020202', 2.2, 5.2);
    cam = new T.PerspectiveCamera(58, 1, .03, 14);
    const waves = new T.CanvasTexture(A.Paint.waves()); waves.wrapS = waves.wrapT = T.RepeatWrapping;
    buildPost(waves, new T.CanvasTexture(A.Paint.splat()));
    buildShell(scene); buildThings(scene); buildTable(scene); buildLamp(scene); buildLights(scene); LL.TV.build(scene); LL.Cards.build(scene);
    if (!plain) scene.environment = mirrorOf();
    Room.sparks = new K.Bits(420, { glow: true, gravity: 4.6, drag: .5, floor: TABLE.y + .004, bounce: .4, soft: .8 }); Room.smoke = new K.Bits(60, { gravity: -.16, drag: 1.1, grow: 2.4, soft: 1 }); Room.chips = new K.Bits(220, { gravity: 6.5, drag: .3, floor: TABLE.y + .004, bounce: .1, soft: .25 }); Room.motes = new K.Bits(46, { glow: true, soft: 1 });
    scene.add(Room.sparks.mesh, Room.smoke.mesh, Room.chips.mesh, Room.motes.mesh);
    // things that never move don't have to be worked out every frame
    scene.traverse(o => { if (o.isMesh && !o.parent.parent) { o.updateMatrix(); o.matrixAutoUpdate = false; } });
    canvas.addEventListener('webglcontextrestored', () => { dot.sent = null; if (!plain) scene.environment = mirrorOf(); Room.resize(); });
    if (Room.phone) { const was = LL.Ladder.load().set.sharp; level = was >= 1 && was < STEPS.length ? was : 3; top = STEPS.length - 1; }
    Object.assign(Room, { scene, cam, ren, lights, canvas, ready: true });
    Room.resize();
    return true;
  };
  Room.resize = (w, h) => {
    if (w) { Room.W = w; Room.H = h; }
    if (!Room.ready) return;
    px = Math.min(root.devicePixelRatio || 1, Room.sharp || STEPS[level]);
    Room.px = px; ren.setPixelRatio(px); ren.setSize(Room.W, Room.H, false);
    for (const t of [target, half, blurred]) if (t) t.dispose();
    const o = { minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat }, W = Math.max(2, Math.round(Room.W * px)), H = Math.max(2, Math.round(Room.H * px));
    target = ren.capabilities.isWebGL2 && !Room.plain ? new T.WebGLMultisampleRenderTarget(W, H, o) : new T.WebGLRenderTarget(W, H, o);
    if (target.samples) target.samples = Room.samples === undefined ? 4 : Room.samples;
    target.texture.encoding = T.sRGBEncoding;                        // the scene arrives ready to be shown
    const small = Room.plain ? 3 : 2; o.depthBuffer = false; half = new T.WebGLRenderTarget(W >> small, H >> small, o); blurred = new T.WebGLRenderTarget(W >> small, H >> small, o);
    post.uniforms.uRes.value.set(W, H); for (const b of ['sparks', 'smoke', 'chips', 'motes']) Room[b].material.uniforms.uScale.value = H * .9;
    frame();
  };

  Room.setMode = mode => {
    Room.mode = mode;
    Object.assign(head, { pull: 0, wantPull: 0, roll: 0, z: 0, wantZ: 0, zoom: 0, fallen: 0 });
    Object.assign(fx, { shake: 0, flash: 0, red: 0, wantRed: 0, zap: 0, splat: 0, wantSplat: 0, soft: 0, wantSoft: 0, level: -.3, wantLevel: -.3, under: 0, wantUnder: 0, slosh: 0, bubbles: 0, lamp: 0 });
    Room.lamps = 1; Room.reach = 1; LL.TV.on = 1; if (LL.Count.box) LL.Count.box.visible = mode === 'match';
    if (Room.ready) frame();
  };

  Room.tick = dt => {
    if (!Room.ready) return;
    dt = Math.min(dt, .1); const t = Room.t += dt, u = post.uniforms;
    // light: the lamp hums, now and then it flickers; the televisions waver and turn red
    fx.flick = Math.max(0, (fx.flick || 0) - dt); let on = .97 + Math.sin(t * 17) * .012 + Math.sin(t * 5.3) * .018; if (fx.flick > 0 && !LL.calm) on *= Math.random() < .45 ? .22 : .95;
    on *= Room.lamps; Room.lit = lerp(Room.lit === undefined ? 1 : Room.lit, on, near(fx.flick > 0 ? 60 : 12, dt));
    const L = Room.lit, red = LL.TV.redness, wave = (.9 + Math.sin(t * 11.3) * .05 + Math.sin(t * 29) * .04 + LL.TV.burst * .5) * LL.TV.on, back = Room.mode === 'menu' ? .55 : 1;
    lights.key.intensity = 4.9 * L * back; lights.bulb.material.color.setRGB(lerp(.05, 1, L), lerp(.03, .95, L), lerp(.02, .85, L)); lights.glare.material.opacity = L * back; lights.face.intensity = .6 * lerp(.35, 1, Room.lamps) * back; lights.sky.intensity = lights.sky.full * lerp(.5, 1, Room.lamps);
    for (const k of ['tvR', 'tvL']) { lights[k].color.setRGB(lerp(.776, 1, red), lerp(.827, .10, red), lerp(.855, .09, red)); lights[k].intensity = (k === 'tvR' ? 1.15 : 1) * wave * (1 + red * .9); }
    fx.lamp = Math.max(0, (fx.lamp || 0) - dt * (fx.lampSpeed || 6)); lights.flash.intensity = fx.lamp * (.7 + Math.random() * .5);
    // sight
    const toward = (name, want, speed) => { fx[name] += ((fx[want] || 0) - fx[name]) * near(speed, dt); };
    toward('red', 'wantRed', 5); toward('splat', 'wantSplat', fx.wantSplat ? 9 : 1.2); toward('soft', 'wantSoft', 4); toward('level', 'wantLevel', 1.7); toward('under', 'wantUnder', 3);
    fx.flash = Math.max(0, fx.flash - dt * (fx.flashSpeed === undefined ? 3 : fx.flashSpeed)); fx.shake *= Math.exp(-dt * 4.4); fx.zap *= Math.exp(-dt * (fx.zapHold ? 0 : 5)); fx.slosh *= Math.exp(-dt * .9); fx.bubbles *= Math.exp(-dt * .75);
    u.uT.value = t % 1000; u.uFlash.value = clamp(fx.flash, 0, 1); u.uRed.value = fx.red; u.uDark.value = fx.dark; u.uShake.value = fx.shake; u.uZap.value = fx.zap * (LL.calm ? .25 : 1); u.uSplat.value = fx.splat; u.uSoft.value = fx.soft; u.uLevel.value = fx.level; u.uUnder.value = fx.under; u.uSlosh.value = fx.slosh; u.uBub.value = fx.bubbles; u.uGrey.value = Room.mode === 'menu' ? .4 : .24;
    LL.TV.tick(t, dt); LL.Count.tick(dt); LL.Cards.tick(t, dt);
    if (Room.mode !== 'versus') { if (Room.rival) Room.rival.update(t, dt); if (Room.machine) Room.machine.tick(t, dt); }
    if (LL.Intro) LL.Intro.tick(t, dt);
    if (Math.random() < dt * 7) Room.motes.emit([Math.random() * 2 - .8, TABLE.y + Math.random() * .7, Math.random() * 1.3 - .6], [Math.random() * .04 - .02, .012, Math.random() * .04 - .02], 5, .0035, '#ffe6bd', .34 * L);
    for (const b of ['sparks', 'smoke', 'chips', 'motes']) Room[b].tick(dt);
    moveHead(t, dt);
    if (head.zoomWas !== head.zoom) { head.zoomWas = head.zoom; frame(); }
    ease(dt);
  };

  // As sharp as this machine can keep up with: softer when it falls behind, and on a phone sharper again when it has time to spare.
  // It goes by the middle one of many frames, so a short stop for loading doesn't count.
  let easy = 0, trial = false, first = null, rest = 0;              // first: how it was before the picture got softer
  function ease(dt) {
    if (Room.testing || document.hidden || times.push(dt) < 40) return;
    const mid = Room.mid = times.sort((a, b) => a - b)[20], most = root.devicePixelRatio || 1; times.length = 0;
    if (rest > 0) { rest--; return; }
    const go = to => { level = to; easy = 0; Room.resize(); if (Room.phone) { LL.Ladder.load().set.sharp = level; LL.Ladder.save(); } };
    if (trial) { trial = false; if (mid > .0185) { top = level - 1; return go(top); } }                      // one step sharper was too much
    if (mid > (Room.phone ? .0215 : .034)) {
      if (first && level <= first.level - 2 && mid > first.mid * .9) { rest = 25; go(first.level); first = null; return; }      // softer didn't help: something else is slow
      if (!level) return; first = first || { mid, level };
      let to = level - (mid > .045 && level > 1 ? 2 : 1); while (to > 0 && STEPS[to] >= most) to--; return go(to);
    }
    first = null;
    if (Room.phone && mid < .0185 && ++easy >= 4 && level < top && STEPS[level] < most) { trial = true; go(level + 1); }
  }

  // Draws what comes next once in the dark, so that all of it is ready before it is seen.
  Room.warm = () => {
    if (!Room.ready) return;
    const intro = Room.mode === 'versus', s = intro ? LL.Intro.scene : scene, hidden = [];
    ren.setRenderTarget(target); ren.compile(s, intro ? LL.Intro.cam : cam);
    s.traverse(o => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; hidden.push(o); } });       // also what is out of sight now
    nth |= 1; Room.draw(); for (const o of hidden) o.frustumCulled = true;                                    // with the shadows
  };
  // Some graphics lose the picture that the room is drawn into, and then the last one stays on the screen while the match goes on (seen on Android 14 with
  // an old web view). So on a phone a dark dot in its corner changes its shade every second and is read back a moment later, without waiting for it.
  // If it isn't there, the pictures are made anew. Where it was never seen at all, reading is what doesn't work, and I soon stop asking.
  const dot = { due: 0, shade: 12, buffer: null, sent: null, read: new Uint8Array(4), seen: false }; Room.lost = 0;      // lost: how often that happened
  function leaveDot(gl) {
    if (dot.sent || Room.t < dot.due) return;
    dot.due = Room.t + 1; dot.shade = dot.shade > 40 ? 12 : dot.shade + 16;
    target.scissor.set(0, 0, 1, 1); target.scissorTest = true; ren.setRenderTarget(target); ren.setClearColor(dot.shade * 0x10101); ren.clear(true, false, false); target.scissorTest = false;
    dot.buffer = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, dot.buffer); gl.bufferData(gl.PIXEL_PACK_BUFFER, 4, gl.STREAM_READ); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); dot.sent = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  }
  function findDot(gl) {
    if (!dot.sent || gl.getSyncParameter(dot.sent, gl.SYNC_STATUS) !== gl.SIGNALED) return;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, dot.buffer); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, dot.read); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(dot.buffer); gl.deleteSync(dot.sent); dot.sent = null;
    if (Math.abs(dot.read[0] - dot.shade) < 5) dot.seen = true; else if (Room.lost < (dot.seen ? 40 : 3)) { Room.lost++; Room.resize(); }
  }
  let nth = 0, known = 0;
  Room.draw = () => {
    if (!Room.ready) return;
    nth++; ren.info.reset(); const gl = Room.plain && ren.capabilities.isWebGL2 ? ren.getContext() : null; if (gl) findDot(gl);
    const intro = Room.mode === 'versus' && LL.Intro && LL.Intro.scene;
    ren.shadowMap.autoUpdate = !Room.phone || nth % 2 === 0 || !!Room.testing;
    ren.setRenderTarget(target); ren.render(intro ? LL.Intro.scene : scene, intro ? LL.Intro.cam : cam);
    ren.shadowMap.autoUpdate = false; if (gl) leaveDot(gl);
    const pass = (material, from, to) => { flat.quad.material = material; material.uniforms.tS.value = from.texture; ren.setRenderTarget(to); ren.render(flat, flatCam); };
    bright.uniforms.uStep.value.set(1 / half.width / 2, 1 / half.height / 2); pass(bright, target, half);
    for (let i = 0; i < (Room.plain ? 1 : 2); i++) { const s = 1 + i * 1.6; blur.uniforms.uDir.value.set(s / half.width, 0); pass(blur, half, blurred); blur.uniforms.uDir.value.set(0, s / half.height); pass(blur, blurred, half); }
    const wild = fx.zap > .002 || fx.shake > .02 || fx.soft > .01 || fx.splat > .001 || fx.under > .001 || fx.level > -.2;
    post.uniforms.tB.value = half.texture; pass(Room.plain && !wild ? calmPost : post, target, null);
    const all = ren.info.programs; if (all.length !== known) { for (const p of all) if (!p.stays) { p.stays = true; p.usedTimes++; } known = all.length; }      // the next match needs them again
  };
  // Where a point of the room is on the screen, in pixels of the page.
  Room.where = (x, y, z) => { const p = v3(x, y, z).project(cam); return { x: (p.x + 1) / 2 * Room.W, y: (1 - p.y) / 2 * Room.H, front: p.z < 1 }; };
})(typeof globalThis !== 'undefined' ? globalThis : this);
