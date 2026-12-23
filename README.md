<div align="center">

<p>
  <img src="assets/twenty-one-banner.webp" alt="Twenty-One — 1v1 card duel" width="100%" />
</p>

### **Draw a card. Keep your nerve. Don't go over 21.**

**Twenty-One — a first-person 1v1 card duel in a dark room, in 3D, right in the browser**

<p>
  <strong>① Draw</strong> from one shared deck &nbsp;·&nbsp;
  <strong>② Stay</strong> closest to 21 &nbsp;·&nbsp;
  <strong>③ Lose</strong> → the machine comes for you
</p>

</div>

<p align="center">
  <a href="https://aaron-devx.github.io/twenty-one/"><img src="https://img.shields.io/badge/status-live-brightgreen?style=flat" alt="Status: live"></a>
  <a href="https://github.com/aaron-devx/twenty-one/actions/workflows/website.yml"><img src="https://github.com/aaron-devx/twenty-one/actions/workflows/website.yml/badge.svg" alt="Website build"></a>
  <img src="https://img.shields.io/badge/three.js-r128-111111?style=flat&logo=threedotjs&logoColor=white" alt="three.js r128">
  <img src="https://img.shields.io/badge/runtime-plain%20JavaScript-f7df1e?style=flat&logo=javascript&logoColor=black" alt="Plain JavaScript">
  <img src="https://img.shields.io/badge/offline-PWA-5a0fc8?style=flat&logo=pwa&logoColor=white" alt="Works offline">
  <img src="https://img.shields.io/badge/Android-7%2B-3ddc84?style=flat&logo=android&logoColor=white" alt="Android 7 or newer">
</p>

<p align="center">
  <a href="https://aaron-devx.github.io/twenty-one/"><strong>Play it</strong></a> ·
  <a href="#play">Phone</a> ·
  <a href="#how-a-round-works">Rules</a> ·
  <a href="#the-machines">Machines</a> ·
  <a href="#trump-cards">Trump cards</a> ·
  <a href="#get-started">Run locally</a> ·
  <a href="#verify">Tests</a> ·
  <a href="#project-layout">Layout</a>
</p>

---

> **Offline by design.** No account, no ads, no tracking. After the first visit it starts without internet, and your Elo, coins and card skins stay on your device. The other names on the leaderboard are computer rivals.

<p align="center"><strong>See it in action:</strong></p>

<p align="center">
  <img src="assets/demo.webp" alt="One round: 10 and 6, a drawn 5 makes 21, the showdown, and the chainsaw moves to the rival" width="720" />
</p>

## Play

| Device | How |
|--------|-----|
| Computer | Open **[aaron-devx.github.io/twenty-one](https://aaron-devx.github.io/twenty-one/)** |
| iPhone, iPad | Open it in Safari → **Share** → **Add to Home Screen**. Start it once from the new icon while you are online |
| Android | Open it in Chrome → **Install**, or download the **[APK](https://aaron-devx.github.io/twenty-one/Twenty-One.apk)** |

| Action | Mouse and keyboard | Phone |
|--------|--------------------|-------|
| Draw | Left click, then again to confirm (or `D`) | Tap the right half, then again |
| Stay | Right click, then again to confirm (or `S`) | Tap the left half, then again |
| Trump cards | `Space` | Star button |
| Look around | Move the mouse | Move the phone, or drag |
| Pause | `Esc` | Pause button |

## How a round works

1. There is **one deck** for both players, with a single card of each number from 1 to 11.
2. Each player gets two cards, one of them **face down**.
3. On your turn, **draw** or **stay**. You have 30 seconds.
4. When both stay, the cards are shown. **Closest to 21** without going over wins. If both are over, the lower total does.
5. The loser loses the bet, and the bet grows every round. Both start with **7**. At 0 you are dead.

```text
deal 2 + 2  →  draw · stay · trump card  →  both stay  →  showdown  →  the machine moves
     ↑                                                                         │
     └──────────────────────── next round, higher bet ─────────────────────────┘
```

## The machines

One of the three hangs over the table in every match, never the same one twice in a row.

| Chainsaw | Electric chair | Water box |
|:--------:|:--------------:|:---------:|
| <img src="assets/machine-saw.webp" alt="A chainsaw hangs over the table and comes nearer" width="270" /> | <img src="assets/machine-chair.webp" alt="The rival is shocked in the electric chair" width="270" /> | <img src="assets/machine-water.webp" alt="Water rises in the glass box around your head" width="270" /> |
| It comes nearer to whoever loses. What one loses, the other gains. | Both seats are wired. Each has a counter of their own. | A glass box around each head. The loser's fills, the winner's drains. |

## Trump cards

There are **25**. Every round deals two to each player, and using one does not end your turn.

| Kind | Cards | What they do |
|------|-------|--------------|
| Draw | Draw 2 to 7, Perfect Draw, Hush | Take that very card, the best one left, or one your rival can't see |
| Swap | Return, Remove, Exchange, Refresh | Put your last card back, or theirs, trade the two, or start over with a new hand |
| Trick | Disservice, Friendship | Your rival has to draw, or both of you get two trump cards |
| Break | Destroy, Reincarnation | Remove the last trump card your rival put on the table |
| Goal | Go for 17, Go for 24, Go for 27 | Change the number to reach |
| Bet | One Up, Two Up, Bloodshed | Raise what the loser pays |
| Save | Shield, Shield Plus, Bless | Lose 1 or 2 less, or let nobody die this round |

## Features

| Feature | Detail |
|---------|--------|
| **Ranked duels** | Elo from 1000, eight ranks from Rookie to The House, boards for Elo, wins and streaks |
| **44 rivals** | They see only what a person in their seat would see. They guess your hidden card many times, play each guess out, and take the best move |
| **First person** | Your head follows the mouse, a finger, or the way you hold the phone |
| **12 card skins** | Five tiers, bought with the coins you win |
| **Easy on phones** | Always landscape, and the picture gets sharper or softer with what the phone can keep up with |
| **Less flashing** | One switch in the settings calms the shaking and the flashes |

<p align="center">
  <img src="assets/card-skins.webp" alt="The twelve card skins, from Paper to Static" width="720" />
</p>

## Get started

```bash
git clone https://github.com/aaron-devx/twenty-one.git
cd twenty-one
python3 -m http.server 5500
```

| Device | URL |
|--------|-----|
| This machine | http://localhost:5500 |
| Phone (same Wi‑Fi) | `http://<your-lan-ip>:5500` |

No `npm install` and no build step. Phones only let a page read their movement over `https`, so on the Wi‑Fi address you look around by dragging.

## How it works

```text
you · bots.js   →   rules.js                →   game.js                  →   room.js    three.js scene
  (a move)          (state + move = events)     (plays events in order)      ui.js      totals, pages
                                                   ↓                         sound.js   Web Audio
                                                ladder.js
                                                (Elo, coins, skins)
```

- `rules.js` knows nothing about drawing or sound, so a whole match also runs in Node.
- Every wait and every movement goes through one clock, so a test can step the game by hand.
- Faces, clothes, felt and cards are painted in code when the game starts.

More in **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

## Build

```bash
node tools/build.js                                      # dist/web: the website, dist/www: the app's files
KEY=my.jks KEY_PASS=password.txt android/build.sh 1.4    # dist/Twenty-One.apk, signed with your own key
```

Every push to `main` builds the website again and puts it online. The Android build needs no Gradle, and the app asks for no permissions.

## Verify

```bash
npm install --no-save playwright && npx playwright install chromium

KIND=saw node tools/shot.js index.html shots tools/tests/i1.js 1280x720    # a match with mouse and keyboard
node tools/shot.js index.html shots tools/tests/p1.js 844x390 touch        # the same on a phone
node tools/build.js && node tools/tests/offline.js web                     # the website with the internet gone
```

All checks are listed in **[tools/tests/README.md](tools/tests/README.md)**. The Android workflow plays the APK on Android 14 and 16.

## Tech stack

| Layer | Technology |
|-------|------------|
| 3D | three.js r128 (WebGL), own shaders for the televisions, the water and the shocks |
| Art | Painted on canvas in code |
| Rules and rivals | Plain JavaScript without a DOM |
| Sound | Web Audio with short recordings in `snd/` |
| Offline | Service worker and web app manifest |
| Android | One WebView activity in Java |
| Tests | Playwright, Android emulator on GitHub Actions |
| Hosting | GitHub Pages |

## Project layout

| Path | Role |
|------|------|
| `index.html` | The page. It loads every script in order |
| `js/rules.js`, `js/gear.js`, `js/bots.js` | Rules, trump cards, rivals |
| `js/room.js`, `js/avatar.js`, `js/machines.js`, `js/tv.js` | What you see at the table |
| `js/game.js`, `js/ui.js` | The running order and the flat screen |
| `css/`, `snd/` | Styles, fonts, sounds |
| `app/` | Icon, install, offline |
| `android/` | The Android app |
| `tools/` | Build, sound workshop, tests |
| `assets/` | Banner and pictures of this page |
| `download/` | The APK that the website offers |

## Credits

- The rules and the mood are inspired by the Roblox game *Twenty One*. This is a fan project without any files from it, and it is not affiliated with its makers or with Roblox.
- [three.js](https://threejs.org), MIT
- Barlow Condensed, Chakra Petch and Share Tech Mono, SIL Open Font License ([`css/FONTS.txt`](css/FONTS.txt))
- The people who recorded the sounds ([`snd/CREDITS.txt`](snd/CREDITS.txt))

## License

No LICENSE file yet. Do not treat this as MIT.

---

<p align="center">
  <a href="https://aaron-devx.github.io/twenty-one/">Play</a> ·
  <a href="https://github.com/aaron-devx/twenty-one/issues">Issues</a> ·
  <a href="docs/ARCHITECTURE.md">Architecture</a>
</p>

<p align="center"><sub>© Aaron Mecate</sub></p>
