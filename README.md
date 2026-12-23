# LANTERN GP — Sunset Kart Cup

[![make.fun bounty](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/arayautis/best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/arayautis/best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

Eight karts, three laps, one lantern-lit island at sunset. Drift the
hairpins until the sparks turn orange and release for boost, grab a
glowing item lantern for a Turbo Star, a homing Rocket Lantern, a Peel
or a Bubble Shield, hit the blue chevron pads, and mind the sand —
unless you have found the harbour shortcut. Seven rivals race their own
lines, drift the tight bends, fire rockets at the kart ahead and drop
peels when they lead; items are weighted so trailers draw comebacks and
the leader draws defence.

The title screen is the cup already racing itself. Press Enter for the
grid, hold the throttle through the countdown for a rocket start, and
cross the checker first. HUD shows place, lap, race time, item slot,
live standings, speed, drift charge and a minimap with every kart.

Controls: ↑/W drive, ↓/S brake and reverse, ←→/AD steer, Shift drift,
Space use item, R restart, M mute. Touch pedals appear on touch
screens. Every sound — engine, drift sparks, item chimes, marimba loop —
is synthesised with WebAudio; all art is drawn in code. No assets, no
network, no build step.

## Run it

Serve `game/` with any static HTTP server and open it in desktop Chrome:

```sh
npx serve game
```

or open `game/index.html` directly. To hand the entry in (copy `game/`
+ `screenshots/` out and write `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Source layout: `game/src/track.js` (circuit spline), `karts.js`
(physics + rival AI), `items.js` (lanterns, rockets, peels, shields),
`render.js` (island, karts, HUD), `input.js`, `audio.js`, `main.js`
(race direction). MIT licensed; see `LICENSE`.
