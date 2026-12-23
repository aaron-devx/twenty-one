# Checks for Twenty-One

They need Playwright: `npm install --no-save playwright && npx playwright install chromium`. CHROME=/path/to/chrome picks another browser.

Run from the game folder: `KIND=saw node tools/shot.js index.html shots tools/tests/i1.js 1280x720`
(add `touch` at the end for a phone, for example `844x390 touch`). KIND is saw, chair or water. Pictures land in the output folder.
Each takes under a minute with software graphics; up to four can run side by side.

- `i1.js` a match with a real mouse and keyboard: Draw?, Stay?, Space panel, timer, pause
- `p1.js` the same on a phone (844x390 or 390x844, touch), with swiping and a simulated phone movement
- `p2.js` the question about phone movement, with a simulated page around the game (TOUCH=1 for a phone)
- `m1.js` pictures of the menu, the battle intro, the machine's demo and its hits
- `k1.js`, `k2.js` the death scenes (WHO=0 me, WHO=1 the rival)
- `b1.js` menu pages, buying and wearing a skin, resuming, old saves
- `coins.js` 20,000 coins from the start: new games, games begun with 200, saves without coins
- `auto.js` whole duels played by the computer (SECS=45)
- `leak.js` graphics memory over many matches
- `boot.js` how long the start takes
- `flash.js` how often the screen flashes (WHAT=me, him, hit or intro; the limit is 3 a second)
- `sheet.py out.jpg columns width files...` puts pictures on one sheet

The finished versions (run `node tools/build.js` and `android/build.sh` first):

- `offline.js web` the website version: first visit, then the server is gone and it still starts and plays
- `offline.js apk` the files inside the APK as Android's web view gets them, the back button, kept progress
- `webkit.js` the website version in WebKit, the engine of Safari (needs webkit2gtk-driver and xvfb)
- `real.js` the APK's files in real time, as on a slow phone with its movement sensor on, from the menu to my first turn
- `cost.js` how heavy one picture is, part by part (software graphics: only the proportions count)
- `phone.js` the APK itself on an Android emulator: start, a match by touch, the home screen and back, and a picture taken away on purpose, which has to come back. It looks at the real screen: the page's own answers don't show a frozen picture. GitHub runs it under Actions > Android
