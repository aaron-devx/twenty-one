# Architecture

A first-person 1v1 card duel in a dark room full of old televisions. Two people share one deck of 1 to 11, whoever is closest to 21 wins the round, and a machine punishes the loser.

The tone is a thriller: tense, dirty, a little theatrical. No ghosts, and nothing worse than blocks coming apart and red paint. Everything you see is painted in code, and every sound was cut and mixed for this game (`snd/CREDITS.txt`).

## Files

Every file adds one part to the global `LL`. `index.html` loads them in this order.

| File | Role |
| --- | --- |
| `js/clock.js` | One clock for every wait and every movement |
| `js/gear.js` | The trump cards: name, icon, how often each one turns up |
| `js/rules.js` | The rules. No drawing, no sound, and it runs in Node |
| `js/bots.js` | How a rival thinks: it guesses the hidden cards many times and picks the best move |
| `js/cast.js` | The rivals, strongest first |
| `js/skins.js` | The twelve card skins, painted in code |
| `js/ladder.js` | Elo, ranks, coins, owned skins, and what is remembered between visits |
| `js/sound.js` | Cues, loops, voices, music |
| `js/art.js`, `js/kit.js` | Painted surfaces and icons, and tools for building meshes |
| `js/plain.js` | A lighter way of drawing, for phones |
| `js/avatar.js` | The people |
| `js/tv.js` | The televisions and the counter box |
| `js/cards.js` | What lies on the table |
| `js/machines.js` | The saw, the chair and the water |
| `js/intro.js` | The police photographs before a duel |
| `js/room.js` | The room, the lamps, my eyes, and the picture itself |
| `js/look.js` | Turning my head with the mouse, a finger or the phone |
| `js/ui.js` | Everything flat on the screen |
| `js/game.js` | The running order, from the menu to the end of a duel |

`app/` holds what only the installed versions need: the icon, the manifest, the service worker and full screen. `android/` wraps the same files in a small Android app.

## Rules for the code

- Plain scripts: no modules, no bundler, no network. Each file is `(function (root) { const LL = root.LL = root.LL || {}; ... })(globalThis);`
- three.js r128 is the global `THREE`, so it is `encoding` and `sRGBEncoding`, not `colorSpace`.
- Every wait or movement goes through `LL.Clock` (`wait(s)`, `tween(s, f, ease)`) or through a `tick(t, dt)`. Never `setTimeout`, never a second `requestAnimationFrame`. The tests step this clock.
- `LL.calm` is true when the player asked for less shaking and flashing. Both then stay under a quarter of their strength.
- It has to run on a mid-range phone: a whole match stays under 200 draw calls and 160,000 triangles, and uses nothing that iOS Safari 15 lacks.

## Space

Units are about metres. y is up, +z points towards me, -z towards the rival, +x to my right. The floor is y = 0.

- The top of the table is at y = 0.80, x from -1.15 to 1.15, z from -0.70 to 0.78.
- My eyes are at (0, 1.42, 1.10) and look about 18 degrees down. The vertical field of view is about 58 degrees at 16:9.
- The rival sits at (0, 0, -1.02) and faces +z. The middle of the head is at y = 1.27.
- Number cards are 0.20 wide and 0.28 deep. My row is at z = 0.42, the rival's at z = -0.40.
- The space above the table, x -0.6 to 0.6, y 1.35 to 2.3, z -1.0 to 0.9, belongs to the machine. It never covers the rival's face or the cards while both sides are safe.

## Palette

| Where | Colour |
| --- | --- |
| Felt | `#4a5a3c` to `#586344`, stained |
| Wood | `#2a1a12` |
| Paper | `#b9b4a6` |
| Back of a card | `#14181b` |
| Static | `#49484a` |
| Lamp | `#ffe6c0` |
| Television light | `#c9d2d6` |
| Danger | `#b3141f` |
| Good | `#5ec55a` |

## People

Blocky, toy-like people: a big soft-edged head, a boxy body, painted clothes and a painted face. One texture and at most 12 draw calls for each person. The origin is on the floor between the feet.

```text
LL.LOOKS                                  you banker butcher nurse mechanic magician crate boxer usher mime pilot widow rabbit dealer
LL.Avatar.build(look, tone) -> rig        tone 0..3 changes the colours of clothes and hair
LL.Avatar.portrait(renderer, look, tone, size) -> data URL

rig.sit()  rig.stand()
rig.set(pose)  rig.snap(pose)             seated: rest think read stare smug slump scared reach tap strapped choke; standing: stand hold
rig.emote(name) -> Promise                crackneck point shrug laugh salute lean nod
rig.face(name)                            calm smirk focus angry scared pain shout dead
rig.look(yaw, pitch)                      radians, eased
rig.fear = 0..1                           trembling and quicker breathing
rig.jolt(k)  rig.shock(on)  rig.burn(k)   a flinch, the chair, soot
rig.limp()  rig.fallApart(power, floorY)
rig.hold(object)                          a sign for both hands
rig.update(t, dt)  rig.dispose()
```

## Card skins

Each side is a canvas of 320 by 448. A face is one huge number and nothing else, so it can still be read on a card that lies flat on the table. The back carries a diamond with a keyhole.

```text
LL.SKINS                                  id, name, tier, price, rough, metal, edge, glowK
LL.Skins.paint(id, what) -> { map, glow } what: 1..11, 'back', or 'over' (the card for running out of time)
LL.Skins.live(id, t) -> 0..1.5            how strongly it glows right now
LL.Skins.preview(id) -> canvas            the picture in the store
```

## Machines

One of the three hangs over the table in every match, and never the same one twice in a row.

| Machine | What it does | Lives |
| --- | --- | --- |
| `saw` | A chainsaw on a rail comes nearer to whoever loses | Shared: what one loses, the other gains |
| `chair` | Both seats are wired, and only the loser is shocked | Each has their own |
| `water` | A glass box over each head fills or drains | Shared |

Each has `set(left, now)`, `demo()`, `hit(who, n, left)`, `kill(who)`, `tick(t, dt)` and `dispose()`. `who` is 0 for me and 1 for the rival.

## Sound

```text
LL.Sound.start()                          from the first tap or key
LL.Sound.volume({ sound, music, voice })  hush(on)
LL.Sound.play(name, { v, pan, far, rate, at, n, secs })
LL.Sound.loop(name, on, { v, rate, fade })
LL.Sound.say(who, line) -> { text, secs } who: me, foe, tv
LL.Sound.music(name)  layer(0..3)  fear(0..1)  under(0..1)  bed(name)  tick(dt)
```

`tools/sound/check.js` reads the names below and fails when one of them is missing in the engine.

One-shots: tap hover back buy equip deny | vs_in vs_pose flash begin | tv_on tv_change tv_lose tv_win tv_dead | flap deal flip draw stay ask | turn wait tick hurry late | trump_open trump_close trump_pick trump_play trump_get trump_break trump_fail goal bet_up bet_down bless | over exact | showdown reveal round_win round_lose | saw_start saw_move saw_cut saw_stop | chair_charge chair_arc chair_zap chair_die | box_down water_valve water_pour water_drain drown | clank winch lights_out | gasp pant hurt scream sigh laugh | dead_sting win_sting rank_up coin

Loops: saw_idle saw_rev chair_hum water_run tv_hum

Voice lines: me/foe: draw stay trump win lose scared ; tv (an old loudspeaker): start your_turn wait hurry showdown you_win you_lose you_are_dead you_survived

Music: title versus duel (four layers of tension) punish won dead

## Fonts

They are inside `css/fonts.css`, so the game needs no network for them.

| Font | Where |
| --- | --- |
| Barlow Condensed 600 italic, 700 | Totals, televisions, signs on the cards |
| Chakra Petch 400, 600 | Menus and the trump panel |
| Share Tech Mono 400 | Signs and small print |

Before painting text on a canvas, wait for `document.fonts.load('700 40px "Barlow Condensed"')`.
