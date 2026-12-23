/* Twenty-One as an Android app, as an icon on the home screen, or as a plain website.
   tools/build.js puts this file into those versions. The bare index.html never loads it. */
(function (root) {
  const LL = root.LL, U = LL.UI, nav = root.navigator, ua = nav.userAgent;
  const shown = m => matchMedia('(display-mode: ' + m + ')').matches;
  const phone = matchMedia('(pointer: coarse)').matches;
  const apk = / TwentyOneApp\//.test(ua);                                             // our own Android app says so
  const apple = /iPhone|iPad|iPod/.test(ua) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  const home = nav.standalone === true || shown('standalone') || shown('fullscreen');  // started from an icon
  const inside = /FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|Twitter|TikTok/i.test(ua);  // a link opened inside another app: nothing can be installed from there

  const App = LL.App = { apk, own: apk || home, news: '' };                           // own: no browser around it
  const tell = text => { App.news = text; if (U.now === 'menu') U.purse(); };

  // ------------------------------------------------------------------ installing from the website

  let offer = null;                                                                   // the browser's own offer (Chrome, Edge, Samsung Internet)
  App.canInstall = () => !App.own && (!!offer || apple || (inside && phone));
  App.install = () => {
    if (offer) { const mine = offer; offer = null; mine.prompt(); mine.userChoice.then(() => { if (U.now === 'menu') LL.Game.menu(); }); return; }
    U.choose('Install', [['OK', () => {}]], 0, (inside ? 'Open this page in ' + (apple ? 'Safari' : 'Chrome') + ' first. ' : '') + (apple || inside ? 'Tap Share, then Add to Home Screen. Start it once from the new icon while you are online. After that it needs no internet.' : ''));
  };
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; if (U.now === 'menu') LL.Game.menu(); });
  addEventListener('appinstalled', () => { offer = null; if (U.now === 'menu') LL.Game.menu(); });

  // ------------------------------------------------------------------ no internet needed

  // sw.js keeps every file of the game on the phone. In the Android app they are there from the start.
  if (!apk && nav.serviceWorker && root.isSecureContext) {
    const fresh = !nav.serviceWorker.controller;
    addEventListener('load', () => setTimeout(() => {
      nav.serviceWorker.register('sw.js').catch(() => { /* it still plays, but only online */ });
      if (fresh) nav.serviceWorker.ready.then(() => { tell('Ready to play offline'); setTimeout(() => tell(''), 15000); });
      if (App.own && nav.storage && nav.storage.persist) nav.storage.persist().catch(() => {});
    }, 1200));
  }

  // ------------------------------------------------------------------ a phone's manners

  // Another app comes to the front: the match waits.
  document.addEventListener('visibilitychange', () => { if (document.hidden && U.now === 'match') LL.Game.pause(); });
  // The screen stays on while the game is open. The Android app does that by itself.
  if (phone && !apk && nav.wakeLock) {
    const awake = () => { if (!document.hidden) nav.wakeLock.request('screen').catch(() => {}); };
    addEventListener('pointerup', awake, { once: true }); document.addEventListener('visibilitychange', awake);
  }
  // An iPhone in silent mode would mute the whole game. Its own volume settings are enough.
  try { if (nav.audioSession) nav.audioSession.type = 'playback'; } catch (e) { /* older phones */ }
  // The Android app may play sound before the first touch.
  if (apk) addEventListener('load', () => LL.Sound.start());
})(typeof globalThis !== 'undefined' ? globalThis : this);
