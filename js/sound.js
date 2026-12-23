/* Sound for Twenty-One: one Web Audio engine for short cues, endless sounds, spoken lines, the room and the music.
   The recordings are in snd/ and are made by tools/sound/build.sh. Most files hold many cuts in a row; the list below
   says where each one is. A cue whose file is not there yet gets a plain made-up stand-in, or stays silent.
   Nothing in here throws at the game. It needs two calls: start() from the first tap, and tick(dt) every frame. */
(function (root) {
  const LL = root.LL = root.LL || {};

  /* --- list of cuts, written by tools/sound/build.py --- */
  // name: [file, [start, seconds, gain] for each take]. Names with a _ are for this file only.
  const CUTS = {
    tap: ['ui', [.075, .05, .667], [.185, .05, .491], [.295, .05, .665]],
    hover: ['ui', [.405, .016, .463], [.481, .017, .449]],
    back: ['ui', [.558, .087, .412]],
    buy: ['ui', [.705, .731, .493]],
    equip: ['ui', [1.497, .43, .677]],
    deny: ['ui', [1.987, .428, .279]],
    coin: ['ui', [2.475, .792, .402], [3.328, .735, .439], [4.123, .845, .344]],
    rank_up: ['ui', [5.027, 3.098, .422]],
    deal: ['cards', [.075, .3, .824], [.435, .29, .709], [.786, .279, .877], [1.125, .298, .72]],
    flip: ['cards', [1.482, .294, .706], [1.837, .296, .954], [2.193, .266, .878], [2.519, .275, .611]],
    draw: ['cards', [2.854, .363, .825], [3.277, .394, .933], [3.731, .369, .877]],
    stay: ['cards', [4.16, .381, .996], [4.601, .434, .823], [5.094, .248, 1.063]],
    ask: ['cards', [5.402, .106, .481]],
    flap: ['cards', [5.568, .139, .632], [5.767, .131, .599], [5.958, .147, .644], [6.166, .124, .676]],
    turn: ['time', [.075, 1.299, .464]],
    wait: ['time', [1.434, 1.017, .197]],
    tick: ['time', [2.511, .205, .7], [2.776, .194, .745], [3.03, .208, .653], [3.298, .192, .73]],
    hurry: ['time', [3.55, 1.8, .597]],
    late: ['time', [5.41, 1.231, .993]],
    vs_in: ['versus', [.075, 1.712, 1.092]],
    vs_pose: ['versus', [1.847, 1.459, 1.042], [3.367, 1.478, 1.077]],
    flash: ['versus', [4.905, 1.501, 1.097]],
    begin: ['versus', [6.466, 3.635, 1.056]],
    tv_on: ['tv', [.075, 1.418, .754]],
    tv_change: ['tv', [1.553, .344, .653], [1.957, .3, .657], [2.317, .379, .609]],
    tv_lose: ['tv', [2.755, 1.9, .869]],
    tv_win: ['tv', [4.715, 1.772, .411]],
    tv_dead: ['tv', [6.547, 2.021, .617]],
    trump_open: ['trump', [.075, .537, .392]],
    trump_close: ['trump', [.672, .404, .347]],
    trump_pick: ['trump', [1.136, .202, .379]],
    trump_play: ['trump', [1.397, 1.179, 1.068]],
    trump_get: ['trump', [2.637, .69, .984]],
    trump_break: ['trump', [3.386, .716, 1.066]],
    trump_fail: ['trump', [4.162, .706, .681]],
    goal: ['trump', [4.928, 1.568, .991]],
    bet_up: ['trump', [6.556, 1.179, .76]],
    bet_down: ['trump', [7.795, 1.046, .454]],
    bless: ['trump', [8.901, 2.1, .405]],
    over: ['round', [.075, 1.465, .829]],
    exact: ['round', [1.6, 2.389, .712]],
    showdown: ['round', [4.049, 1.779, 1.017]],
    reveal: ['round', [5.888, 1.862, 1.061]],
    round_win: ['round', [7.81, 2.8, .622]],
    round_lose: ['round', [10.67, 2.6, .557]],
    dead_sting: ['end', [.075, 4.005, .888]],
    win_sting: ['end', [4.139, 4.2, .855]],
    gasp: ['people', [.075, .514, .387], [.649, .568, .396], [1.277, .397, .38]],
    pant: ['people', [1.734, 3.975, .383]],
    hurt: ['people', [5.768, .594, .609], [6.422, .666, .481], [7.148, .575, .755], [7.784, .68, .378]],
    scream: ['people', [8.524, 2.1, .449], [10.684, 2.1, .587], [12.844, 1.95, .606]],
    sigh: ['people', [14.854, 2.115, .325]],
    laugh: ['people', [17.029, 1.428, .71], [18.517, 1.593, .643], [20.171, 1.194, .581]],
    _breathe: ['people', [21.424, .443, .281], [21.927, .443, .243], [22.43, .407, .255], [22.897, .486, .322], [23.443, .5, .314], [24.003, .514, .303]],
    _breathe_calm: ['people', [24.577, .833, .158], [25.471, .831, .134], [26.362, 1.009, .161], [27.43, 1.036, .15]],
    _heart: ['people', [28.527, .2, .436], [28.787, .178, .461]],
    saw_start: ['saw', [.075, 2.743, .822]],
    saw_move: ['saw', [2.878, 2.516, .368]],
    saw_cut: ['saw', [5.455, 3.114, .808]],
    saw_stop: ['saw', [8.628, 2.009, .706]],
    chair_charge: ['chair', [.075, 3.08, .402]],
    chair_arc: ['chair', [3.215, .475, .94], [3.75, .405, 1.075], [4.215, .585, .645]],
    chair_zap: ['chair', [4.86, 3.3, .718]],
    chair_die: ['chair', [8.22, 1.883, .572]],
    box_down: ['water', [.075, 2.8, 1.06]],
    water_valve: ['water', [2.935, 2.225, .483]],
    water_pour: ['water', [5.22, 3.355, 1.002]],
    water_drain: ['water', [8.634, 3.081, .658]],
    drown: ['water', [11.775, 4.161, .96]],
    clank: ['room', [.075, 1.344, .621], [1.479, 1.529, .603], [3.068, 1.624, .545]],
    winch: ['room', [4.752, 2.07, .592]],
    lights_out: ['room', [6.882, 2.445, 1.067]],
    _piano_lo: ['notes', [.075, 4.294, .49]],
    _piano_hi: ['notes', [4.429, 3.487, .313]],
    _bass: ['notes', [7.976, .641, .438]],
    _pluck: ['notes', [8.677, .49, .843]],
    _tock_a: ['notes', [9.227, .281, .98]],
    _tock_b: ['notes', [9.567, .357, .674]],
    _shake: ['notes', [9.985, .261, .482]],
    _drum: ['notes', [10.306, 1.61, .913]],
    _scrape: ['notes', [11.975, 4.899, .257]],
    _versus: ['drums', [.075, 6.5, .523]]
  };
  // where a cue may be made longer or shorter: from, to, and the second its action is over
  const HOLD = { saw_move: [.3, 1.05, 1.4], saw_cut: [.55, 1.6, 1.95], chair_charge: [0, 0, 2.09], chair_zap: [.6, 1.7, 2.42], box_down: [.35, 1.55, 1.82], water_pour: [0, 0, 3.1], winch: [.3, 1.32, 1.52], _versus: [4.42, 6.42] };
  // endless files: seconds of one turn, gain
  const LOOPS = { saw_idle: [8, .811], saw_rev: [3, .801], chair_hum: [4, .454], water_run: [5, 1.045], tv_hum: [4, .41], air: [9, .807], under: [5, .72], drone: [12, .378], string: [5, .351] };
  // spoken lines: [start, seconds, gain, words]
  const LINES = {
    me: {
      draw: [[.075, .46, .658, "Draw."], [.595, .664, .448, "One more."], [1.318, .911, .49, "Give me another."]],
      stay: [[2.29, .649, 1.028, "I stay."], [2.999, .699, .783, "I'll stay."], [3.758, .636, .761, "I'm good."]],
      trump: [[4.454, .76, .59, "Try this."], [5.274, .745, .583, "Now this."]],
      win: [[6.079, .812, .727, "That's mine."], [6.951, .71, .581, "Got you."]],
      lose: [[7.721, .632, .706, "Oh no."], [8.413, .746, .662, "Not good."]],
      scared: [[9.219, 1.106, .517, "No, no, no."], [10.385, 1.468, .478, ""]]
    },
    speaker: {
      start: [[.075, 1.936, .625, "The game begins."]],
      your_turn: [[2.071, 1.534, .762, "Your turn."]],
      wait: [[3.666, 1.419, .666, "Wait."]],
      hurry: [[5.144, 1.664, .725, "Hurry up."]],
      showdown: [[6.868, 1.607, .637, "Showdown."]],
      you_win: [[8.535, 1.399, .492, "You win."]],
      you_lose: [[9.994, 1.529, .527, "You lose."]],
      you_are_dead: [[11.583, 1.663, .708, "You are dead."]],
      you_survived: [[13.306, 1.83, .688, "You survived."]]
    },
    foe_dry: {
      draw: [[.075, .648, .551, "Card."], [.783, 1.048, .418, "One more."]],
      stay: [[1.892, .881, .49, "I stay."], [2.833, 1.221, .432, "That's enough."]],
      trump: [[4.113, 1.199, .445, "Look at this."], [5.372, 1.063, .45, "My trump."]],
      win: [[6.495, .948, .454, "Too bad."], [7.503, .793, .379, "Mine."]],
      lose: [[8.356, 1.643, .489, "That is not possible."], [10.06, 1.379, .476, "You got lucky."]],
      scared: [[11.498, 1.32, .4, "No, no, no!"], [12.879, 1.286, .393, "Stop the machine!"]]
    },
    foe_big: {
      draw: [[.075, .977, .565, "One more."], [1.112, 1.279, .568, "Give me a card."]],
      stay: [[2.45, .865, .53, "Enough."], [3.376, 1.006, .614, "I stay."]],
      trump: [[4.442, 1.027, .603, "Take this."], [5.529, 1.171, .543, "Now you see."]],
      win: [[6.76, .904, .491, "You are done."], [7.723, 1.023, .468, "Too easy."]],
      lose: [[8.806, 1.312, .662, "Impossible."], [10.178, .863, .706, "Again."]],
      scared: [[11.102, .993, .536, "Get it away!"], [12.155, 1.354, .498, "No, no, no!"]]
    },
    foe_old: {
      draw: [[.075, 1.353, .422, "One more card."], [1.488, 1.062, .422, "Another one."]],
      stay: [[2.61, 1.24, .517, "I am staying."], [3.91, 1.268, .397, "No more for me."]],
      trump: [[5.237, 1.349, .481, "An old trick."], [6.647, 1.298, .496, "Watch closely."]],
      win: [[8.005, 2.094, .544, "Not today, my friend."], [10.159, 1.216, .481, "I win again."]],
      lose: [[11.435, .831, .482, "Oh dear."], [12.326, 1.693, .598, "I lost count."]],
      scared: [[14.079, 1.142, .491, "Please, no!"], [15.281, 1.126, .5, "Not like this!"]]
    },
    foe_mask: {
      draw: [[.075, .708, .45, "Another."], [.843, 1.069, .442, "Give me one."]],
      stay: [[1.971, .719, .561, "Stay."], [2.751, .856, .569, "I stay."]],
      trump: [[3.666, .959, .51, "Try this."], [4.685, 1.095, .492, "Surprise."]],
      win: [[5.839, .864, .402, "You lose."], [6.763, .611, .518, "Good."]],
      lose: [[7.434, .97, .44, "Not fair."], [8.464, 1.159, .51, "That was luck."]],
      scared: [[9.683, 1.255, .583, "No! Stop!"], [10.998, .889, .442, "Turn it off!"]]
    },
    foe_nurse: {
      draw: [[.075, 1.551, .351, "One more, please."], [1.686, 1.099, .476, "Next card."]],
      stay: [[2.845, 1.242, .439, "I will stay."], [4.146, 1.069, .381, "That will do."]],
      trump: [[5.275, 1.114, .406, "This may hurt."], [6.449, 1.038, .404, "Hold still."]],
      win: [[7.548, 1.008, .396, "There we go."], [8.616, 1.001, .432, "What a pity."]],
      lose: [[9.678, 1.329, .387, "Excuse me?"], [11.067, 1.303, .431, "How strange."]],
      scared: [[12.43, 1.303, .441, "No! Please!"], [13.793, .883, .416, "Turn it off!"]]
    },
    foe_widow: {
      draw: [[.075, 1.101, .321, "Give me one."], [1.236, 1.262, .333, "Another card."]],
      stay: [[2.559, 1.268, .335, "I am fine."], [3.886, 1.073, .334, "I'll stay."]],
      trump: [[5.019, 1.395, .36, "A gift for you."], [6.474, .968, .31, "Look again."]],
      win: [[7.503, 1.035, .371, "Good night."], [8.597, 1.303, .337, "So sorry."]],
      lose: [[9.96, 1.058, .346, "How rude."], [11.078, 1.037, .346, "Not again."]],
      scared: [[12.175, .82, .356, "No, no!"], [13.055, .897, .372, "Help me!"]]
    }
  };
  const FOES = [['foe_dry', 'm'], ['foe_big', 'm'], ['foe_old', 'm'], ['foe_mask', 'm'], ['foe_nurse', 'f'], ['foe_widow', 'f']];
  /* --- end of the list --- */

  // ------------------------------------------------------------------ settings

  // The mix is right with the sliders here. Further up is louder, further down is softer.
  const SLIDER = { sound: .8, music: .6, voice: .8 };

  // Endless sounds: [file, dB against the file, where it goes]. The bed steps back for voices and hits.
  const ENDLESS = {
    saw_idle: ['saw_idle', -16, 'bed'],
    saw_rev: ['saw_rev', -6, 'cues'],
    chair_hum: ['chair_hum', -13, 'bed'],
    water_run: ['water_run', -5, 'cues'],
    tv_hum: ['tv_hum', -20, 'bed'],
    _air: ['air', -22, 'bed'],
    _sets: ['tv_hum', -27, 'bed'],
    _deep: ['under', -13, 'master']
  };
  const WIDE = { air: .24, string: .24, drone: .35 };       // these get a second side: the same turn, begun elsewhere

  // Cues that make music and bed step back: [seconds, dB].
  const BIG = {
    vs_in: [.8, -3], vs_pose: [.5, -3], flash: [.6, -4], begin: [1.4, -4], hurry: [1.1, -4], late: [.9, -4],
    tv_lose: [1, -4], tv_win: [.9, -4], tv_dead: [1.3, -4], over: [.9, -4], exact: [1, -4],
    showdown: [1.8, -8], reveal: [1, -4], round_win: [1.2, -4], round_lose: [1.2, -4],
    trump_play: [.5, -4], trump_break: [.4, -4], goal: [.8, -4], bet_up: [.6, -3],
    saw_start: [1.3, -4], saw_cut: [2.3, -4], chair_zap: [2.4, -4], box_down: [2.1, -4], drown: [3, -4],
    lights_out: [1.2, -5], scream: [1.3, -4], dead_sting: [2.4, -5], win_sting: [2.4, -5]
  };
  const GAPS = { deal: .12, flip: .1, coin: .085, clank: .24, flap: .055, tap: .09 };     // seconds between two in a row
  // How much the pitch of a cue may wander from one time to the next. Cues with a note in them stay out of this list.
  const LOOSE = {
    tap: .05, hover: .06, back: .04, deal: .06, flip: .06, draw: .04, stay: .04, ask: .04, flap: .1, tv_change: .06,
    trump_pick: .05, coin: .04, clank: .1, chair_arc: .12, gasp: .04, hurt: .05, laugh: .03, saw_move: .04, winch: .04
  };
  const BY_WHOM = { gasp: { m: [0, 1], f: [2, 2] }, hurt: { m: [0, 2], f: [3, 3] }, scream: { m: [0, 1], f: [2, 2] }, laugh: { m: [0, 1], f: [2, 2] } };

  // Which voice belongs to which body.
  const VOICE_OF = {
    banker: 'foe_dry', usher: 'foe_dry', dealer: 'foe_dry', butcher: 'foe_big', boxer: 'foe_big', magician: 'foe_old', pilot: 'foe_old',
    crate: 'foe_mask', rabbit: 'foe_mask', mechanic: 'foe_mask', mime: 'foe_mask', nurse: 'foe_nurse', widow: 'foe_widow'
  };

  // Files in the order they are fetched. The rival's voice is fetched when voiceOf() names it.
  const ORDER = ['ui', 'cards', 'time', 'air', 'drone', 'notes', 'speaker', 'versus', 'drums', 'tv', 'string', 'me', 'round', 'people', 'trump',
    'tv_hum', 'end', 'room', 'saw_idle', 'saw', 'saw_rev', 'chair_hum', 'chair', 'water', 'water_run', 'under'];
  const AT_ONCE = 4, TRIES = 4;                              // how many at a time, and how often a file is asked for before it is given up

  // ------------------------------------------------------------------ small helpers

  const NONE = {};
  const db = x => Math.pow(10, x / 20);
  const semis = n => Math.pow(2, n / 12);
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const mix = (a, b, k) => a + (b - a) * k;
  const rand = (a, b) => a + Math.random() * (b - a);
  const num = (x, otherwise) => typeof x === 'number' && isFinite(x) ? x : otherwise;

  let ctx = null, offline = false, bus = null, problem = null;
  // What the game asked for last. It is kept before the first tap too, and carried out as soon as that is possible.
  const want = { sound: SLIDER.sound, music: SLIDER.music, voice: SLIDER.voice, hush: false, tune: null, layer: 0, fear: 0, under: 0, bed: null };

  // Moves a knob without a click; it has arrived after about secs.
  function glide(param, to, secs, at) {
    const t = at === undefined ? ctx.currentTime : at;
    param.cancelScheduledValues(t);
    param.setTargetAtTime(to, t, secs / 4);
  }

  function gain(v, to) {
    const g = ctx.createGain();
    g.gain.value = v;
    if (to) g.connect(to);
    return g;
  }

  function lowpass(f, to) {
    const l = ctx.createBiquadFilter();
    l.type = 'lowpass';
    l.frequency.value = f;
    l.Q.value = -3;                       // in dB here: no bump at the edge
    l.connect(to);
    return l;
  }

  // ------------------------------------------------------------------ the desk

  /* cues, voices ---------------> world --\
     bed ----> bedDip -----------> world ---> master -> limiter -> last -> out
     music --> musicDip -> musicLow -------/
     world and musicLow close when my ears are under water; the dips step back for voices and hits. */
  const LIMIT = -5, RATIO = 20, HEAD = -3;

  function buildDesk() {
    const b = bus = {};
    b.last = ctx.createWaveShaper();
    b.last.connect(ctx.destination);
    b.limiter = ctx.createDynamicsCompressor();
    b.limiter.threshold.value = LIMIT;
    b.limiter.knee.value = 0;
    b.limiter.ratio.value = RATIO;
    b.limiter.attack.value = .002;
    b.limiter.release.value = .16;
    b.limiter.connect(b.last);
    b.last.curve = lastCurve();
    b.master = gain(0, b.limiter);
    b.world = lowpass(20000, b.master);
    b.musicLow = lowpass(20000, b.master);
    b.bedDip = gain(1, b.world);
    b.musicDip = gain(1, b.musicLow);
    b.cues = gain(1, b.world);
    b.voice = gain(1, b.world);
    b.bed = gain(1, b.bedDip);
    b.music = gain(1, b.musicDip);
    const back = gain(.5, b.world);
    b.echo = ctx.createConvolver();
    b.echo.buffer = stoneRoom();
    b.echo.connect(back);
    b.noise = whiteNoise();
    b.fixed = 13;
    setVolumes(.01);
    setUnder();
  }

  // The browser's limiter always turns its output up again. This takes that back, and rounds off what still gets past it.
  function lastCurve() {
    const lift = Math.pow(db(-(LIMIT - LIMIT / RATIO)), .6), n = 2049, curve = new Float32Array(n), soft = .7;
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1) * 2 - 1), y = Math.abs(x) / lift;
      curve[i] = Math.sign(x) * (y < soft ? y : soft + (1 - soft) * Math.tanh((y - soft) / (1 - soft)));
    }
    return curve;
  }

  // A small stone room: noise that dies away and gets darker, different on both sides.
  function stoneRoom() {
    const n = Math.floor(.55 * ctx.sampleRate), room = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let side = 0; side < 2; side++) {
      const d = room.getChannelData(side);
      let slow = 0;
      for (let i = Math.floor(.009 * ctx.sampleRate); i < n; i++) {
        const k = i / n;
        slow += (Math.random() * 2 - 1 - slow) * mix(.55, .1, Math.sqrt(k));
        d[i] = slow * Math.pow(1 - k, 3);
      }
    }
    return room;
  }

  function whiteNoise() {
    const n = ctx.sampleRate, noise = ctx.createBuffer(1, n, n), d = noise.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return noise;
  }

  function setVolumes(secs) {
    const at = k => Math.pow(want[k] / SLIDER[k], 1.5);
    glide(bus.cues.gain, at('sound'), secs);
    glide(bus.bed.gain, at('sound'), secs);
    glide(bus.voice.gain, at('voice'), secs);
    glide(bus.music.gain, at('music'), secs);
    glide(bus.master.gain, want.hush ? 0 : db(HEAD), secs);
  }

  function setUnder() {
    const k = want.under;
    glide(bus.world.frequency, 20000 * Math.pow(420 / 20000, Math.pow(k, .7)), .25);
    glide(bus.musicLow.frequency, 20000 * Math.pow(190 / 20000, Math.pow(k, .7)), .25);
    setLoop('_deep', k > .02, k, 1, .4);
  }

  // Music and bed step back for a voice or a hit. tick() lets them come forward again.
  const dip = { on: false, until: 0, depth: 0 };
  function stepBack(at, secs, depth) {
    if (dip.on && at < dip.until) depth = Math.min(depth, dip.depth);           // the deeper of two wins
    dip.depth = depth;
    dip.until = Math.max(dip.until, at + secs);
    dip.on = true;
    glide(bus.bedDip.gain, db(depth), .12, at);
    glide(bus.musicDip.gain, db(depth), .12, at);
  }
  function stepForward(now) {
    if (!dip.on || now < dip.until) return;
    dip.on = false;
    glide(bus.bedDip.gain, 1, 1.2);
    glide(bus.musicDip.gain, 1, 1.2);
  }

  // ------------------------------------------------------------------ files

  const shelf = {};                     // file: { buffer, shift }, once it is here
  const asked = {};                     // file: 'line' (waiting), 'way' (being fetched), 'none' (failed)
  const failed = {};                    // file: how often, and when it may be asked for again
  const line = [];
  let busy = 0;

  // Asks for a file. soon puts it first in line.
  function need(file, soon) {
    if (shelf[file] || asked[file] === 'way') return;
    if (failed[file] && (failed[file].times >= TRIES || ctx.currentTime < failed[file].again)) return;
    if (asked[file] === 'line') {
      if (!soon || line[0] === file) return;
      line.splice(line.indexOf(file), 1);
    }
    asked[file] = 'line';
    if (soon) line.unshift(file); else line.push(file);
    fetchNext();
  }

  function fetchNext() {
    while (ctx && busy < AT_ONCE && line.length) fetchFile(line.shift());
  }

  function fetchFile(file) {
    busy++;
    asked[file] = 'way';
    fetch('snd/' + file + '.mp3')
      .then(answer => answer.ok ? answer.arrayBuffer() : Promise.reject(new Error('no ' + file)))
      .then(decode)
      .then(buffer => {
        shelf[file] = LOOPS[file] ? { buffer: oneTurn(file, buffer), shift: 0 } : { buffer, shift: findShift(buffer) };
      })
      .catch(() => {
        const times = failed[file] ? failed[file].times + 1 : 1;
        failed[file] = { times, again: ctx.currentTime + 4 * times };
        asked[file] = 'none';
      })
      .then(() => {
        busy--;
        fetchNext();
      });
  }

  // The old form with two callbacks works everywhere, also in Safari.
  function decode(data) {
    return new Promise((done, fail) => {
      const promise = ctx.decodeAudioData(data, done, fail);
      if (promise && promise.catch) promise.catch(fail);
    });
  }

  // Every browser puts a different bit of silence before an mp3. Each packed file has one sharp click at .02 s: find it.
  function findShift(buffer) {
    const d = buffer.getChannelData(0), end = Math.min(d.length - 60, Math.floor(.11 * buffer.sampleRate));
    let i = 0;
    while (i < end && Math.abs(d[i]) < .2) i++;
    if (i >= end) return 0;
    let top = i;
    for (let j = i; j < i + 40; j++) if (Math.abs(d[j]) > Math.abs(d[top])) top = j;
    return top / buffer.sampleRate - .02;
  }

  // Exactly one turn of an endless sound. A wide one plays the same turn on the other side, begun at another place:
  // that is no larger to load, and nothing cancels on a phone with a single speaker.
  function oneTurn(file, buffer) {
    const rate = buffer.sampleRate, n = Math.round(LOOPS[file][0] * rate), from = Math.round(.06 * rate), wide = WIDE[file];
    const turn = ctx.createBuffer(wide ? 2 : 1, n, rate), d = buffer.getChannelData(0).subarray(from, from + n);
    turn.getChannelData(0).set(d);
    if (wide) {
      const k = Math.round(n * wide), other = turn.getChannelData(1);
      other.set(d.subarray(k));
      other.set(d.subarray(0, k), n - k);
    }
    return turn;
  }

  // ------------------------------------------------------------------ sounds that are playing

  /* Every sound that plays, or will in a moment, is one record in live:
     name, from, until (seconds on the audio clock), level (its volume node), sources, nodes, tune (the piece it belongs to), leaving */
  const live = [];
  const CROWD = 28;
  let early = 0;

  // May a new sound start now? While the browser still waits for the first tap, only a few may stand in line.
  function ready() {
    if (!ctx) return false;
    if (offline || ctx.state === 'running') early = 0;
    else if (++early > 4) return false;
    return true;
  }

  function keep(name, from, until, level, sources, nodes, tune) {
    const s = { name, from, until, level, sources, nodes, tune: tune || null, leaving: false };
    if (until < Infinity) for (const src of sources) src.stop(until);
    live.push(s);
    return s;
  }

  function letGo(s, at, secs) {
    s.leaving = true;
    if (s.level) glide(s.level.gain, 0, secs, at);
    s.until = Math.min(s.until, at + secs * 1.6);
    for (const src of s.sources) src.stop(s.until);
  }

  function sweep(now) {
    for (let i = live.length - 1; i >= 0; i--) {
      const s = live[i];
      if (s.until + .05 > now) continue;
      for (const n of s.sources) n.disconnect();
      for (const n of s.nodes) n.disconnect();
      live[i] = live[live.length - 1];
      live.pop();
    }
  }

  // A few of the same cue at once are enough: the oldest gives way. Two in the same moment are one.
  // Returns how many of them play already, or -1 when this one should not be played.
  function makeRoom(name, at, length) {
    const most = length < .6 ? 4 : length < 1.6 ? 3 : 2;
    let same = 0, all = 0, oldest = null, first = null;
    for (const s of live) {
      if (s.leaving || s.tune || s.until === Infinity) continue;
      if (s.name === name && Math.abs(s.from - at) < .045) return -1;
      if (s.until <= at) continue;
      all++;
      if (!first || s.from < first.from) first = s;
      if (s.name !== name) continue;
      same++;
      if (!oldest || s.from < oldest.from) oldest = s;
    }
    if (same >= most) letGo(oldest, at, .03);
    else if (all >= CROWD) letGo(first, at, .03);
    return same;
  }

  // The way from a sound to the listener: its volume, then distance (duller, softer, with an echo) and side.
  function pathTo(out, v, opt, nodes) {
    const far = clamp(num(opt.far, 0), 0, 2), pan = clamp(num(opt.pan, 0), -1, 1);
    let to = out;
    if (pan && ctx.createStereoPanner) {
      const side = ctx.createStereoPanner();
      side.pan.value = pan;
      side.connect(to);
      nodes.push(side);
      to = side;
    }
    if (far) {
      const dull = lowpass(15000 * Math.pow(.24, far), to);
      if (far > .2) dull.connect(bus.echo);
      nodes.push(dull);
      to = dull;
    }
    const level = gain(v * db(-4 * far), to);
    nodes.push(level);
    return level;
  }

  // How to make a cue last longer or shorter: jumps inside its steady middle. Returns the pieces [from, to] to play in a row.
  function piecesOf(name, length, secs) {
    const hold = HOLD[name];
    if (!hold || !secs || hold[0] === hold[1] || Math.abs(secs - hold[2]) < .04) return null;
    const a = hold[0], b = hold[1], extra = secs - hold[2];
    if (extra < 0) return [[0, a], [a + Math.min(-extra, b - a), length]];
    const times = Math.ceil(extra / (b - a)), back = b - extra / times, pieces = [[0, b]];
    for (let i = 1; i < times; i++) pieces.push([back, b]);
    pieces.push([back, length]);
    return pieces;
  }

  const MELT = .07;
  function playPieces(tape, start, pieces, at, rate, level, sources, nodes) {
    let t = at;
    pieces.forEach(([a, b], i) => {
      const more = i < pieces.length - 1, seam = gain(i ? 0 : 1, level), src = ctx.createBufferSource(), end = t + (b - a) / rate;
      if (i) {
        seam.gain.setValueAtTime(0, t);
        seam.gain.linearRampToValueAtTime(1, t + MELT);
      }
      if (more) {
        seam.gain.setValueAtTime(1, end);
        seam.gain.linearRampToValueAtTime(0, end + MELT);
      }
      src.buffer = tape.buffer;
      src.playbackRate.value = rate;
      src.connect(seam);
      src.start(t, tape.shift + start + a, b - a + (more ? MELT * rate : 0));
      sources.push(src);
      nodes.push(seam);
      t = end;
    });
    return t - at;
  }

  // Plays one cut [start, seconds, gain] of a file. Returns its record, or null when the file is not here yet.
  function playCut(name, file, cut, at, v, rate, opt, out, tune) {
    const tape = shelf[file];
    if (!tape) {
      need(file, true);
      return null;
    }
    const sources = [], nodes = [], secs = num(opt.secs, 0), hold = HOLD[name];
    if (secs && hold && hold[0] === hold[1]) rate *= clamp(hold[2] / secs, .65, 1.6);
    const level = pathTo(out, v * cut[2], opt, nodes);
    const pieces = tune ? null : piecesOf(name, cut[1], secs * rate);
    let length = cut[1] / rate;
    if (pieces) length = playPieces(tape, cut[0], pieces, at, rate, level, sources, nodes);
    else {
      const src = ctx.createBufferSource();
      src.buffer = tape.buffer;
      src.playbackRate.value = rate;
      src.connect(level);
      src.start(at, tape.shift + cut[0], cut[1]);
      sources.push(src);
    }
    const s = keep(name, at, at + length + .02, level, sources, nodes, tune);
    if (secs && !hold && secs < length) letGo(s, at + secs, .1);
    return s;
  }

  // ------------------------------------------------------------------ cues

  const lastTake = {};
  function pickTake(key, first, last) {
    let i = first + Math.floor(Math.random() * (last - first + 1));
    if (i === lastTake[key] && last > first) i = i === last ? first : i + 1;
    lastTake[key] = i;
    return i;
  }

  // My own gasp or his: things from across the table are his, and only he laughs.
  function takeOf(name, cue, opt) {
    const whom = BY_WHOM[name];
    if (!whom) return pickTake(name, 1, cue.length - 1);
    const his = name === 'laugh' || num(opt.far, 0) > .3, range = whom[his ? foe[1] : 'm'];
    return pickTake(name + his, range[0] + 1, range[1] + 1);
  }

  // One cue, once. Returns how long it lasts.
  function cueOnce(name, at, v, rate, opt) {
    const cue = CUTS[name], cut = cue[takeOf(name, cue, opt)];
    const others = makeRoom(name, at, cut[1]), loose = LOOSE[name] || 0;
    if (others < 0) return 0;
    v *= db(-1.5 * others + (loose ? rand(-.8, .8) : 0));               // many of them together must not grow into one big one
    const s = playCut(name, cue[0], cut, at, v, rate * (1 + rand(-loose, loose)), opt, bus.cues);
    const secs = s ? s.until - at : standIn(PLAIN[cue[0]], at, v, opt);
    afterCue(name, at, secs, opt);
    return secs;
  }

  // What a cue does to everything else.
  function afterCue(name, at, secs, opt) {
    const big = BIG[name];
    if (big) stepBack(at, opt.secs ? Math.max(big[0], opt.secs) : big[0], big[1]);
    if ((name === 'flash' || name === 'begin') && tune && tune.name === 'versus') endTune(at, .02);
    if (BY_WHOM[name] || name === 'pant' || name === 'sigh') if (!(num(opt.far, 0) > .3)) body.busyUntil = Math.max(body.busyUntil, at + secs + (name === 'pant' ? 1.6 : .3));
  }

  // The clock over the table. From five seconds down it gets louder, higher and heavier; the last three also tick on the half.
  function countDown(at, v, rate, opt) {
    const left = num(opt.n, 10), near = clamp((6 - left) / 5, 0, 1);
    quietTocks = at + 1.4;
    if (left <= 5) playCut('_drum', 'notes', CUTS._drum[1], at, v * mix(.25, .7, near), 1.1, opt, bus.cues);
    if (left <= 3) cueOnce('tick', at + .5, v * mix(.7, 1.1, near), rate * mix(1, 1.12, near), opt);
    return cueOnce('tick', at, v * mix(.75, 1.7, near), rate * mix(1, 1.15, near), opt);
  }

  // Several in a row: a hand of cards, a run of coins. No two are quite the same.
  function cueRow(name, at, v, rate, opt) {
    const n = Math.min(14, Math.round(opt.n));
    let t = 0, end = 0;
    for (let i = 0; i < n; i++) {
      end = Math.max(end, t + cueOnce(name, at + t, v * rand(.85, 1.1), rate * rand(.97, 1.03), opt));
      t += GAPS[name] * rand(.92, 1.08);
    }
    return end;
  }

  function play(name, given) {
    if (!CUTS[name] || name[0] === '_' || !ready()) return 0;
    const opt = given || NONE, at = ctx.currentTime + Math.max(0, num(opt.at, 0)), v = Math.max(0, num(opt.v, 1)), rate = clamp(num(opt.rate, 1), .25, 4);
    if (name === 'tick') return countDown(at, v, rate, opt);
    if (opt.n > 1 && GAPS[name]) return cueRow(name, at, v, rate, opt);
    return cueOnce(name, at, v, rate, opt);
  }

  function stop(name, secs) {
    if (!ctx) return;
    for (const s of live) if (!s.leaving && !s.tune && s.until < Infinity && (!name || s.name === name)) letGo(s, ctx.currentTime, num(secs, .08));
  }

  // ------------------------------------------------------------------ stand-ins

  // Plain made-up sounds for the first seconds, while the files are on their way. One kind for each packed file.
  const PLAIN = {
    ui: 'tick', cards: 'swish', time: 'tick', versus: 'thud', tv: 'thud', trump: 'swish', round: 'thud', end: 'thud',
    saw: 'buzz', chair: 'buzz', water: 'swish', room: 'thud'
  };
  const PLAIN_SHAPE = { tick: [.05, .1, 2600], swish: [.17, .16, 1900], thud: [.4, .5, 0], buzz: [.35, .1, 0] };       // seconds, volume, colour in Hz

  function standIn(kind, at, v, opt) {
    const shape = PLAIN_SHAPE[kind];
    if (!shape) return 0;
    const nodes = [], level = pathTo(bus.cues, 0, opt, nodes);
    level.gain.setValueAtTime(0, at);
    level.gain.linearRampToValueAtTime(v * shape[1], at + .003);
    level.gain.setTargetAtTime(0, at + .003, shape[0] / 4);
    const src = shape[2] ? plainNoise(shape[2], level, nodes) : plainTone(kind, at, level);
    src.start(at);
    keep(kind, at, at + shape[0] * 1.5, level, [src], nodes);
    return shape[0];
  }

  function plainNoise(colour, to, nodes) {
    const src = ctx.createBufferSource(), band = lowpass(colour, to);
    band.type = 'bandpass';
    band.Q.value = .7;
    src.buffer = bus.noise;
    src.connect(band);
    nodes.push(band);
    return src;
  }

  function plainTone(kind, at, to) {
    const o = ctx.createOscillator();
    o.type = kind === 'buzz' ? 'sawtooth' : 'triangle';
    o.frequency.setValueAtTime(kind === 'buzz' ? 100 : 150, at);
    if (kind === 'thud') o.frequency.exponentialRampToValueAtTime(52, at + .12);
    o.connect(to);
    return o;
  }

  // ------------------------------------------------------------------ endless sounds

  const loops = {};                     // name: what is asked of it, and the record while it runs

  function setLoop(name, on, v, rate, fade) {
    let l = loops[name];
    if (!l) {
      if (!on) return;
      l = loops[name] = { on: false, v: 1, rate: 1, fade: .4, run: null, src: null, vNow: 0, rateNow: 1, next: 0, turn: 0, lean: 1, swell: 1 };
    }
    l.on = on;
    if (v !== undefined) l.v = v;
    if (rate !== undefined) l.rate = rate;
    if (fade !== undefined) l.fade = fade;
    if (ctx) serveLoop(name, l, ctx.currentTime);
  }

  function loop(name, on, given) {
    if (!ENDLESS[name] || name[0] === '_') return;
    const opt = given || NONE, l = loops[name], same = on && l && l.on;            // what is not given stays as it is
    const v = clamp(num(opt.v, same ? l.v : 1), 0, 4), rate = clamp(num(opt.rate, same ? l.rate : 1), .25, 4);
    setLoop(name, !!on, v, rate, Math.max(.02, num(opt.fade, .4)));
  }

  function serveLoop(name, l, now) {
    if (l.on && !l.run) startLoop(name, l, now);
    if (!l.run) return;
    if (!l.on) {
      letGo(l.run, now, l.fade);
      l.run = l.src = null;
      return;
    }
    if (name === 'saw_idle') unsettle(l, now);
    if (name === 'chair_hum') spark(l, now);
    const v = l.v * l.swell * (name === 'saw_idle' ? 1 - revving() : 1), rate = l.rate * l.lean;
    if (now < l.next || (Math.abs(v - l.vNow) < .004 && Math.abs(rate - l.rateNow) < .002)) return;
    l.next = now + .05;                     // the game may move these every frame; twenty times a second is enough
    if (v !== l.vNow) glide(l.run.level.gain, v * l.unit, .24);
    if (rate !== l.rateNow) glide(l.src.playbackRate, rate, .24);
    l.vNow = v;
    l.rateNow = rate;
  }

  function startLoop(name, l, now) {
    const [file, level, out] = ENDLESS[name], tape = shelf[file];
    if (!tape) return need(file, true);
    l.unit = LOOPS[file][1] * db(level);
    l.vNow = l.v * l.swell;
    l.rateNow = l.rate;
    const g = gain(0, bus[out]), src = l.src = ctx.createBufferSource();
    src.buffer = tape.buffer;
    src.loop = true;
    src.playbackRate.value = l.rate;
    src.connect(g);
    src.start(now, Math.random() * tape.buffer.duration);
    glide(g.gain, l.vNow * l.unit, l.fade, now);
    l.next = now + l.fade * .5;
    l.run = keep(name, now, Infinity, g, [src], [g]);
  }

  // It is one engine: while it revs, its idling goes away.
  function revving() {
    const rev = loops.saw_rev;
    return rev && rev.run ? .9 * Math.min(1, rev.v * 1.5) : 0;
  }

  // The idling saw never runs quite evenly, and now and then it nearly stalls.
  function unsettle(l, now) {
    if (now < l.turn) return;
    const stall = Math.random() < .05;
    l.lean = stall ? .82 : rand(.965, 1.035);
    l.swell = stall ? .7 : rand(.8, 1.1);
    l.turn = now + (stall ? .3 : rand(.5, 1.7));
  }

  // The chair spits: rarely while it only hums, often when it is loud.
  function spark(l, now) {
    if (now < l.turn) return;
    if (l.turn && l.v > .05) cueOnce('chair_arc', now, rand(.08, .3) * Math.min(1.2, l.v), rand(.9, 1.3), { pan: rand(-.4, .4) });
    l.turn = now + rand(.3, 1) * mix(7, .9, clamp(l.v, 0, 1));
  }

  // ------------------------------------------------------------------ voices

  let foe = FOES[0];
  const speaking = { who: null, until: 0, record: null };

  // x is the rival's number in LL.RIVALS, or the name of his look.
  function voiceOf(x) {
    const rival = typeof x === 'number' && LL.RIVALS && LL.RIVALS[x] || NONE;
    const file = VOICE_OF[rival.look] || VOICE_OF[rival.body] || VOICE_OF[x] || FOES[Math.abs(Math.floor(num(x, 0))) % FOES.length][0];
    foe = FOES.find(f => f[0] === file) || FOES[0];
    if (ctx) need(foe[0], true);
    return foe[0];
  }

  // Speaks one take. The words come back even when nothing can be heard, so that the subtitle is always right.
  function say(who, what) {
    const file = who === 'me' ? 'me' : who === 'tv' ? 'speaker' : who === 'foe' ? foe[0] : null;
    const takes = file && LINES[file][what];
    if (!takes) return null;
    const cut = takes[pickTake(who + what, 0, takes.length - 1)], said = { text: cut[3], secs: cut[1] };
    if (!ready()) return said;
    const now = ctx.currentTime, wait = who === speaking.who ? 0 : clamp(speaking.until - now, 0, .35);
    if (who === speaking.who && speaking.until > now && speaking.record) letGo(speaking.record, now, .05);
    const s = playCut(file, file, cut, now + wait, 1, who === 'foe' ? rand(.985, 1.015) : 1, NONE, bus.voice);
    if (!s) return said;
    said.secs += wait;
    speaking.who = who;
    speaking.until = s.until;
    speaking.record = s;
    stepBack(now + wait, cut[1] + .1, -4);
    if (who === 'me') body.busyUntil = Math.max(body.busyUntil, s.until + .2);
    return said;
  }

  // ------------------------------------------------------------------ my own body: heart and breath

  const body = { fear: 0, beat: 0, breath: 0, inNext: true, busyUntil: 0 };

  function tickBody(now, dt) {
    body.fear += (want.fear - body.fear) * Math.min(1, dt * 1.6);
    const k = body.fear;
    if (k > .47) beatHeart(k, now); else body.beat = 0;
    if (k > .15 && now > body.busyUntil) breathe(k, now); else body.breath = 0;
  }

  function beatHeart(k, now) {
    if (now + .06 < body.beat) return;
    const hard = clamp((k - .47) / .53, 0, 1), at = Math.max(now, body.beat), v = mix(.34, .95, hard);
    playCut('_heart', 'people', CUTS._heart[1], at, v, 1, NONE, bus.cues);
    playCut('_heart', 'people', CUTS._heart[2], at + mix(.3, .19, hard), v * .8, 1, NONE, bus.cues);
    body.beat = at + 60 / mix(68, 134, hard) * rand(.97, 1.03);
  }

  // Calm air through the nose at first; from the middle on through the mouth, shorter and shorter.
  function breathe(k, now) {
    if (!body.breath) body.breath = now + rand(.1, .5);
    if (now + .06 < body.breath) return;
    const hard = k > .55, q = hard ? (k - .55) / .45 : (k - .15) / .4, name = hard ? '_breathe' : '_breathe_calm', cue = CUTS[name], half = (cue.length - 1) / 2;
    const cut = cue[body.inNext ? pickTake(name + 'in', 1, half) : pickTake(name + 'out', half + 1, half * 2)];
    const rate = (hard ? mix(.8, 1.1, q) : mix(.88, 1.02, q)) * rand(.95, 1.05), v = (hard ? mix(.45, .95, q) : mix(.5, 1, q)) * rand(.85, 1.1);
    const s = playCut(name, 'people', cut, Math.max(now, body.breath), v, rate, NONE, bus.cues);
    const length = s ? s.until - s.from : .6, rest = body.inNext ? .04 : hard ? mix(.5, .05, q) : mix(1.9, .7, q);
    const held = Math.random() < .1 ? rand(.25, .8) : 0;       // now and then the breath stops for a moment
    body.breath = Math.max(now, body.breath) + length + rest * rand(.8, 1.2) + held;
    body.inNext = !body.inNext;
  }

  // ------------------------------------------------------------------ the room

  // Now and then something far away in the building: iron, a pipe, a hoist, a door.
  const DISTANT = [['clank', .8], ['clank', .62], ['water_valve', .7], ['winch', .85], ['lights_out', .6]];
  const far = { next: 0, last: -1 };

  function setBed() {
    const full = want.bed === 'room';
    setLoop('_air', !!want.bed, full ? 1 : .6, 1, 2.5);
    setLoop('_sets', !!want.bed, full ? 1 : .45, 1, 2.5);
    far.next = 0;
  }

  function tickBed(now) {
    if (!want.bed) return;
    if (!far.next) far.next = now + rand(6, 14);
    if (now < far.next) return;
    const full = want.bed === 'room';
    let i = Math.floor(Math.random() * DISTANT.length);
    if (i === far.last) i = (i + 1) % DISTANT.length;
    far.last = i;
    far.next = now + (full ? rand(12, 35) : rand(20, 45));
    const [name, slow] = DISTANT[i], cue = CUTS[name];
    playCut('_far', cue[0], cue[pickTake('_far' + name, 1, cue.length - 1)], now, rand(.3, .6) * (full ? 1 : .7), slow * rand(.92, 1.08), { far: 1.9, pan: rand(-.8, .8) }, bus.bed);
  }

  // ------------------------------------------------------------------ music

  /* All of it is written here and played from a few single notes (notes.mp3) and two endless ones (drone, string).
     One step is an eighth of a second, so a bar of 16 steps lasts two seconds and the ticking agrees with a clock.
     Pitches are in semitones from the D below middle C. It is in D minor, over a D that never moves. */
  const STEP = .125, AHEAD = .55;
  const HOME = { _piano_lo: 0, _piano_hi: 19, _bass: -12, _pluck: 0, _tock_a: 0, _tock_b: 0, _shake: 0, _drum: 0, _scrape: 0 };     // the pitch each note was recorded at
  const LOUD = { title: 1.75, versus: 1, duel: 1.1, punish: 1, won: 1.25, dead: 1.25 };
  let tune = null, quietTocks = 0;

  function note(p, to, name, at, semi, v) {
    const cue = CUTS[name];
    return playCut(name, cue[0], cue[1], at, v, semis(semi - HOME[name]), NONE, to, p);
  }
  function piano(p, to, at, semi, v) {
    note(p, to, semi < 8 ? '_piano_lo' : '_piano_hi', at + rand(0, .018), semi, v);          // a hand, not a clock
  }
  // A low note in octaves: the lower one is for good speakers, the upper one for a phone.
  function lowPiano(p, to, at, semi, v) {
    piano(p, to, at, semi - 12, v);
    piano(p, to, at, semi, v * .8);
  }
  // A clock tick of the music. It keeps still while the real clock over the table is ticking.
  function tock(p, to, name, at, v) {
    if (at > quietTocks) note(p, to, name, at, rand(-.4, .4), v * rand(.85, 1.1));
  }

  // A held sound (string or drone): swells in, stays for secs or until the piece ends, and fades.
  function held(p, to, file, at, secs, rate, v, swell, fade) {
    const tape = shelf[file];
    if (!tape) {
      need(file, true);
      return null;
    }
    const level = gain(0, to), src = ctx.createBufferSource();
    src.buffer = tape.buffer;
    src.loop = true;
    src.playbackRate.value = rate;
    src.connect(level);
    src.start(at, Math.random() * tape.buffer.duration);
    level.gain.setTargetAtTime(v * LOOPS[file][1], at, swell / 3);
    if (secs) level.gain.setTargetAtTime(0, at + secs, fade / 4);
    return keep(file, at, secs ? at + secs + fade * 1.5 : Infinity, level, [src], [level], p);
  }
  function bow(p, to, at, secs, semi, v, swell, fade) {
    return held(p, to, 'string', at, secs, semis(semi - 7), v, swell, fade);
  }
  function drone(p, to, at, v, swell) {
    if (!p.drone) p.drone = held(p, to, 'drone', at, 0, 1, v, swell, 0);
  }

  // True on the first step of a chord, also when the steps before it were lost in a slow moment.
  function newTurn(p, turn) {
    if (turn === p.turn) return false;
    p.turn = turn;
    return true;
  }

  // --- the duel: four layers that share one clock, so they can come and go without a jump ---
  // For every chord: the bass note, then three notes for the strings. Eight chords of eight seconds.
  const CHORDS = [[0, 0, 7, 15], [0, 0, 8, 15], [0, 0, 8, 17], [0, 0, 7, 14], [0, 3, 7, 12], [0, 1, 8, 17], [2, 2, 8, 17], [-5, 2, 7, 11]];
  const SIGHS = [                       // a few high piano notes for each chord: [step, pitch]
    [[32, 19], [38, 15]], [[36, 17], [42, 15]], [[32, 20], [38, 17]], [[40, 14]],
    [[32, 19], [38, 15], [44, 14]], [[32, 20], [40, 13]], [[36, 17], [42, 14]], [[32, 11], [48, 19]]
  ];
  const RUNS = ['0.10.12.0.10.21.', '0.12.01.0.12.01.', '0.1.20.10.1.2.1.', '0.10.10.2.10.12.'];       // muted strings: which note of the chord on each step
  const BASS = { 0: 1, 6: .75, 12: .85 };
  const DRUMS = { 0: 1, 3: .4, 6: .7, 10: .6, 12: .4, 14: .55 };

  const duel = {
    begin(p) {
      p.parts = [0, 1, 2, 3].map(k => gain(k <= want.layer ? 1 : 0, p.out));
      p.nodes.push(...p.parts);
    },
    step(p, i, at) {
      const n = i % 64, turn = Math.floor(i / 64), c = turn % 8, fresh = newTurn(p, turn);
      if (fresh) {
        p.sigh = Math.random() < .75;
        p.runs = Math.floor(Math.random() * RUNS.length);
      }
      calm(p, p.parts[0], n, at, c, turn, fresh);
      if (want.layer > 0) pulse(p, p.parts[1], n, at, CHORDS[c]);
      if (want.layer > 1) chase(p, p.parts[2], n, at, CHORDS[c], turn);
      if (want.layer > 2) edge(p, p.parts[3], n, at, CHORDS[c], c);
    }
  };

  // Layer 0: the drone, one soft tock a second, a low piano note under each chord and a few high ones that sigh.
  // Every fourth chord the clock holds its breath, so that the ear can rest.
  function calm(p, to, n, at, c, turn, fresh) {
    drone(p, to, at, .33, 4);
    if (n % (turn % 4 === 3 ? 16 : 8) === 0) tock(p, to, n % 16 ? '_tock_b' : '_tock_a', at, n % 16 ? .25 : .21);
    if (fresh && turn % 3 !== 2) lowPiano(p, to, at, CHORDS[c][0], .32);
    if (p.sigh) for (const [step, semi] of SIGHS[c]) if (step === n) piano(p, to, at, semi, rand(.26, .35));
  }

  // Layer 1: a plucked bass in threes against the ticking, now twice as fast.
  function pulse(p, to, n, at, chord) {
    const s = n % 16, lead = n === 60 ? 1 : 0;              // the last note of a chord leans towards the next
    if (BASS[s]) note(p, to, '_bass', at, chord[0] - 12 + lead, BASS[s] * .3 * rand(.9, 1.05));
    if (n % 2 === 0 && n % 8) tock(p, to, '_tock_b', at, n % 4 ? .12 : .2);
    if (n % 4 === 2) note(p, to, '_shake', at, rand(-1, 1), .17);
  }

  // Layer 2: muted strings run through the chord, bowed ones hold it, and a drum marks the bar.
  function chase(p, to, n, at, chord, turn) {
    const s = n % 16, which = RUNS[(Math.floor(n / 16) * (turn % 2 ? 1 : 3) + p.runs) % 4][s];
    if (which !== '.' && n < 60) note(p, to, '_pluck', at, chord[1 + +which], (s % 8 === 0 ? .3 : .2) * rand(.85, 1.1));
    if (s === 0) note(p, to, '_drum', at, -2, .23);
    if (n % 32 === 26) note(p, to, '_drum', at, 0, .13);
    if (p.bowed !== turn) {
      p.bowed = turn;
      const left = (64 - n) * STEP;
      for (let k = 1; k < 4; k++) bow(p, to, at, left, chord[k], .15, 2, 2.4);
    }
  }

  // Layer 3: the bass runs on, the drum answers, and two high strings rub against each other.
  function edge(p, to, n, at, chord, c) {
    const s = n % 16;
    if (s % 2 === 0 && !BASS[s]) note(p, to, '_bass', at, chord[0] - 12, .16 * rand(.85, 1.05));
    if (s % 2 === 1) note(p, to, '_pluck', at, 12 + chord[1], .11 * rand(.8, 1.1));
    if (DRUMS[s]) note(p, to, '_drum', at, s === 0 ? -3 : 2, DRUMS[s] * .26);
    if (n % 32 === 0) bow(p, to, at, 3.4, n ? 25 : 24, .08, 1.4, 1.2);
    if (n === 24 && c % 4 === 3) note(p, to, '_scrape', at, 0, .35);
  }

  // --- the title: the same room before anybody sits down. Eight chords of twelve seconds ---
  const TITLE = [[0, 0, 7, 14], [-4, -4, 3, 12], [5, 5, 8, 12], [2, 2, 8, 17], [0, 3, 7, 12], [1, 1, 8, 13], [5, 5, 8, 14], [-5, 2, 7, 11]];
  const TITLE_NOTES = [
    [[24, 19], [40, 15]], [[24, 17], [44, 14]], [[32, 20]], [[24, 17], [44, 8]],
    [[24, 15], [36, 14], [58, 12]], [[28, 13], [52, 20]], [[24, 17], [40, 14]], [[32, 11], [56, 19]]
  ];
  const title = {
    step(p, i, at) {
      const n = i % 96, turn = Math.floor(i / 96), c = turn % 8, chord = TITLE[c], fresh = newTurn(p, turn);
      drone(p, p.out, at, .25, 5);
      if (p.drone && n % 32 === 0) glide(p.drone.sources[0].playbackRate, rand(.985, 1.012), 5, at);         // it drifts a little out of tune
      if (fresh) {
        lowPiano(p, p.out, at, chord[0], .3);
        for (let k = 1; k < 4; k++) if (k !== 1 + turn % 3) bow(p, p.out, at, 11.5 - n * STEP, chord[k], .17, 5, 4);
      }
      if (n % 16 === 0) tock(p, p.out, n % 32 ? '_tock_b' : '_tock_a', at, .17);
      for (const [step, semi] of TITLE_NOTES[c]) if (step === n && (turn < 8 || Math.random() < .8)) piano(p, p.out, at, semi, rand(.26, .34));
      if (n === 40 && c % 4 === 3) note(p, p.out, '_scrape', at, -2, .4);
    }
  };

  // --- the punishment: one held chord that does not belong together, creeping upwards, and a pulse that quickens ---
  const punish = {
    begin(p) {
      p.shiver = gain(.8, p.out);
      p.nodes.push(p.shiver);
    },
    step(p, i, at) {
      drone(p, p.out, at, .4, 1.5);
      if (!p.bowed && shelf.string) {
        p.bowed = true;
        this.gather(p, at);
      }
      if (i % (i < 48 ? 12 : i < 112 ? 8 : 6) === 0) note(p, p.out, '_drum', at, -4, i < 48 ? .34 : .42);
      if (i === 64) for (const semi of [24, 25]) this.creep(bow(p, p.shiver, at, 0, semi, .07, 6, 0), at, semi);
    },
    gather(p, at) {
      for (const semi of [0, 1, 7, 11]) this.creep(bow(p, p.shiver, at, 0, semi, .2, 2.4, 0), at, semi);
      const o = ctx.createOscillator(), depth = gain(.2, p.shiver.gain);          // the bows tremble, faster and faster
      o.frequency.setValueAtTime(3, at);
      o.frequency.linearRampToValueAtTime(9, at + 22);
      o.connect(depth);
      o.start(at);
      keep('shiver', at, Infinity, null, [o], [depth], p);
    },
    creep(s, at, semi) {
      if (!s) return;
      const pitch = s.sources[0].playbackRate, from = semis(semi - 7);
      pitch.setValueAtTime(from, at);
      pitch.linearRampToValueAtTime(from * semis(2.5), at + 28);
    }
  };

  // --- still alive: open, warm chords and a slow piano. No clock ---
  const WON = [[0, 0, 7, 16], [-3, 4, 9, 14], [5, 5, 9, 16], [-5, 2, 7, 14]];
  const WON_NOTES = [[[4, 19], [18, 16]], [[4, 14], [18, 16]], [[4, 21], [18, 19]], [[4, 14], [22, 12]]];
  const won = {
    step(p, i, at) {
      const n = i % 40, turn = Math.floor(i / 40), c = turn % 4, chord = WON[c], fresh = newTurn(p, turn);
      drone(p, p.out, at, .12, 3);
      if (fresh) {
        lowPiano(p, p.out, at, chord[0], .3);
        for (let k = 1; k < 4; k++) bow(p, p.out, at, 5 - n * STEP, chord[k], .27, 1.8, 2.6);
      }
      if (turn < 4 || turn % 2 === 0) for (const [step, semi] of WON_NOTES[c]) if (step === n) piano(p, p.out, at, semi, rand(.4, .48));
    }
  };

  // --- dead: everything falls an octave in nine seconds. Then a low note from time to time ---
  const dead = {
    step(p, i, at) {
      drone(p, p.out, at, .5, .3);
      if (p.drone && !p.fell) {
        p.fell = true;
        this.fall(p.drone, at, 1, .25);
        for (const semi of [0, 1, 7, 11]) this.fall(bow(p, p.out, at, 9.5, semi, .26, .4, 4), at, semis(semi - 7), 1);
      }
      if (i > 88 && i % 72 === 0) lowPiano(p, p.out, at, i % 144 ? 0 : -4, .26);
    },
    fall(s, at, from, stays) {
      if (!s) return;
      const pitch = s.sources[0].playbackRate;
      pitch.setValueAtTime(from, at);
      pitch.exponentialRampToValueAtTime(from * .5, at + 9);
      if (stays < 1) s.level.gain.setTargetAtTime(stays * LOOPS.drone[1], at + 3, 3);
    }
  };

  // --- versus: four seconds of rising drums made in one piece, then a roll that waits for the flash ---
  const versus = {
    step(p, i, at) {
      const tape = shelf.drums, cut = CUTS._versus[1], hold = HOLD._versus;
      if (p.drums || !tape) return;
      const past = i * STEP, src = ctx.createBufferSource(), zero = tape.shift + cut[0];
      p.drums = true;
      src.buffer = tape.buffer;
      src.loop = true;
      src.loopStart = zero + hold[0];
      src.loopEnd = zero + hold[1];
      src.connect(p.out);
      src.start(at, zero + (past < hold[0] ? past : hold[0] + (past - hold[0]) % (hold[1] - hold[0])));
      keep('drums', at, Infinity, null, [src], [], p);
    }
  };

  const PIECES = { title, versus, duel, punish, won, dead };
  const MAKE_WAY = { title: 2, versus: .3, duel: 1, punish: .6, won: 1, dead: .5 };          // how fast the piece before leaves when this one comes

  function setTune() {
    const name = want.tune, at = ctx.currentTime + .02;
    if (tune) endTune(at, name ? MAKE_WAY[name] : 1.8);
    if (!name) return;
    const level = CUTS._versus && name === 'versus' ? CUTS._versus[1][2] : 1;
    const out = gain(LOUD[name] * level, bus.music);
    tune = { name, out, nodes: [out], born: at, ready: false, step: 0, next: at, turn: -1, bowed: -1, drone: null };
    if (name === 'punish') tune.bowed = false;
    if (PIECES[name].begin) PIECES[name].begin(tune);
    tickTune(ctx.currentTime);
  }

  // Fades the piece that plays, and everything that belongs to it.
  function endTune(at, secs) {
    const p = tune;
    tune = null;
    if (want.tune === p.name) want.tune = null;
    glide(p.out.gain, 0, secs, at);
    const until = at + secs * 1.6;
    for (const s of live) {
      if (s.tune !== p) continue;
      s.until = Math.min(s.until, until);
      for (const src of s.sources) src.stop(s.until);
    }
    keep('ending', at, until, null, [], p.nodes, p);
  }

  // A piece waits a few seconds for its instruments, or its first chord would be lost.
  function instrumentsHere(now) {
    if (tune.ready || tune.name === 'versus') return true;
    tune.ready = !!(shelf.notes && shelf.drone && shelf.string) || now > tune.born + 5;
    if (tune.ready) return true;
    for (const file of ['string', 'notes', 'drone']) need(file, true);
    tune.next = now + .1;
    return false;
  }

  function tickTune(now) {
    if (!tune || !instrumentsHere(now)) return;
    if (tune.next < now) {                                // after a pause: go on from here, do not rush through what was missed
      const missed = Math.ceil((now - tune.next) / STEP);
      tune.next += missed * STEP;
      tune.step += missed;
    }
    while (tune.next < now + AHEAD) {
      const at = tune.next, i = tune.step++;             // counted first, so that a step that fails is not played again
      tune.next += STEP;
      PIECES[tune.name].step(tune, i, at);
    }
  }

  function setLayer() {
    if (!tune || !tune.parts) return;
    tune.parts.forEach((g, k) => glide(g.gain, k <= want.layer ? 1 : 0, k <= want.layer ? 1.8 : 2.6));
  }

  // ------------------------------------------------------------------ what the game calls

  // given is only used by the tests: another audio context to play into.
  function start(given) {
    if (given && given.createGain) forget(given);
    if (!ctx) {
      const Context = root.AudioContext || root.webkitAudioContext;
      if (!Context) return;
      ctx = new Context({ latencyHint: 'interactive' });
    }
    if (!bus) {
      buildDesk();
      for (const file of ORDER) need(file);
      need(foe[0]);
      setBed();
      if (want.tune) setTune();
    }
    wake();
  }

  function wake() {
    if (offline || !ctx || ctx.state === 'running' || (root.document && document.hidden)) return;
    const woken = ctx.resume();
    if (woken && woken.catch) woken.catch(() => {});
  }

  // Everything begins again in another context; the files that are here stay.
  function forget(given) {
    ctx = given;
    offline = !!given.startRendering;
    bus = tune = null;
    live.length = 0;
    last = quietTocks = far.next = body.beat = body.breath = body.busyUntil = body.fear = 0;
    dip.on = false;
    dip.until = speaking.until = 0;
    speaking.record = null;
    for (const name in loops) loops[name].run = loops[name].src = null;
  }

  function sleepOrWake() {
    if (!ctx || offline) return;
    if (!document.hidden) return wake();
    const asleep = ctx.suspend();
    if (asleep && asleep.catch) asleep.catch(() => {});
  }

  // Some phones let sound begin only when the finger is lifted, and any phone may take it away (a call, another app).
  // So after start() every touch and every return to the page tries to wake it.
  function listen() {
    for (const kind of ['pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(kind, safe(wake), { passive: true, capture: true });
    document.addEventListener('visibilitychange', safe(sleepOrWake));
  }

  function volume(given) {
    for (const k of ['sound', 'music', 'voice']) if (given) want[k] = clamp(num(given[k], want[k]), 0, 1);
    if (bus) setVolumes(.12);
  }

  function hush(on) {
    want.hush = !!on;
    if (bus) setVolumes(.12);
  }

  function music(name) {
    const next = PIECES[name] ? name : null;
    if (next === want.tune) return;
    want.tune = next;
    if (bus) setTune();
  }

  function layer(n) {
    want.layer = clamp(Math.round(num(n, 0)), 0, 3);
    if (bus) setLayer();
  }

  function fear(k) {
    want.fear = clamp(num(k, 0), 0, 1);
  }

  function under(k) {
    const next = clamp(num(k, 0), 0, 1);
    if (Math.abs(next - want.under) < .004 && next !== 0 && next !== 1) return;
    if (next === want.under) return;
    want.under = next;
    if (bus) setUnder();
  }

  function bed(name) {
    const next = name === 'menu' || name === 'room' ? name : null;
    if (next === want.bed) return;
    want.bed = next;
    if (bus) setBed();
  }

  // Once a frame. It goes by the audio clock, which stands still when the sound does.
  let last = 0;
  function tick() {
    if (!bus) return;
    const now = ctx.currentTime, dt = Math.min(.25, now - last);
    if (dt <= 0) return;
    last = now;
    sweep(now);
    stepForward(now);
    for (const name in loops) serveLoop(name, loops[name], now);
    tickBody(now, dt);
    tickBed(now);
    tickTune(now);
  }

  // For tests and for the curious.
  function state() {
    let nodes = bus ? bus.fixed : 0;
    for (const s of live) nodes += s.sources.length + s.nodes.length;
    if (tune) nodes += tune.nodes.length;
    return {
      running: !!ctx && (offline || ctx.state === 'running'), loaded: Object.keys(shelf), missing: Object.keys(failed).filter(f => !shelf[f]), waiting: line.length + busy,
      live: live.map(s => s.name), nodes, music: tune ? tune.name : null, layer: want.layer, bed: want.bed, fear: body.fear, under: want.under, foe: foe[0],
      loops: Object.keys(loops).filter(name => loops[name].run), problem
    };
  }

  // A mistake in here must never stop the game. The last one is kept for state().
  function safe(work, otherwise) {
    return function (a, b, c) {
      try {
        return work(a, b, c);
      } catch (e) {
        problem = e;
        return otherwise;
      }
    };
  }

  if (root.document && document.addEventListener) listen();

  const shown = list => Object.keys(list).filter(name => name[0] !== '_');
  LL.Sound = {
    start: safe(start), volume: safe(volume), hush: safe(hush), play: safe(play, 0), stop: safe(stop), loop: safe(loop), say: safe(say, null), voiceOf: safe(voiceOf),
    music: safe(music), layer: safe(layer), fear: safe(fear), under: safe(under), bed: safe(bed), tick: safe(tick), state,
    names: { play: shown(CUTS), loop: shown(ENDLESS), music: Object.keys(PIECES), say: { me: Object.keys(LINES.me), foe: Object.keys(LINES.foe_dry), tv: Object.keys(LINES.speaker) } },
    lists: { CUTS, HOLD, LOOPS, LINES, FOES, shelf }                     // for the tests
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
