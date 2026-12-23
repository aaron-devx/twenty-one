# Twenty-One

A 1v1 card duel in the dark. You and a rival share one deck with the cards 1 to 11. Whoever gets closer to 21 wins the round, and a machine punishes the loser.

**[Play it](https://aaron-devx.github.io/twenty-one/)**

## On your phone, without internet

- **iPhone:** open the game in Safari, tap Share, then Add to Home Screen. Start it once from the new icon while you are online.
- **Android:** open the game in Chrome and tap Install, or download the [APK](https://aaron-devx.github.io/twenty-one/Twenty-One.apk).

## How it is made

Plain JavaScript and [three.js](https://threejs.org), without a framework.

| Folder | What is in it |
| --- | --- |
| `js`, `css`, `snd` | the game |
| `app` | what only the website needs: icon, install, offline |
| `android` | the Android app around the same files |
| `tools` | the build, the sound workshop and the tests (`tools/tests/README.md`) |
| `docs/ARCHITECTURE.md` | how the parts fit together |

```sh
node tools/build.js                                        # dist/web is the website, dist/www the files for the Android app
KEY=my.jks KEY_PASS=password.txt android/build.sh 1.2      # the Android app, signed with your own key
```

Every push to `main` puts the website online again.

## Thanks

- three.js, MIT licence
- Barlow Condensed, Chakra Petch and Share Tech Mono, SIL Open Font License (`css/FONTS.txt`)
- the people who recorded the sounds (`snd/CREDITS.txt`)
