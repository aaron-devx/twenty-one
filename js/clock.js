/* One clock for every wait and movement, so the game can be hurried, paused or stepped by a test. */
(function (root) {
  const LL = root.LL = root.LL || {};
  const jobs = [];
  const C = LL.Clock = {
    now: 0, rate: 1, held: false,
    ease: {
      line: x => x,
      out: x => 1 - Math.pow(1 - x, 3),
      in: x => x * x * x,
      both: x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2,
      back: x => 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2)
    },
    step(dt) {
      if (C.held) return;
      C.now += dt * C.rate;
      for (let i = 0; i < jobs.length; i++) {
        const j = jobs[i];
        if (j.off) { jobs.splice(i--, 1); continue; }
        if (j.f) { const x = Math.min(1, Math.max(0, (C.now - j.from) / (j.to - j.from))); j.f(j.ease(x), x); }
        if (C.now >= j.to) { jobs.splice(i--, 1); j.done(); }
      }
    },
    wait(s) { return new Promise(done => jobs.push({ from: C.now, to: C.now + s, done })); },
    tween(s, f, ease) { return new Promise(done => jobs.push({ from: C.now, to: C.now + Math.max(s, .0001), f, ease: C.ease[ease || 'out'], done })); },
    clear() { for (const j of jobs) j.off = true; }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
