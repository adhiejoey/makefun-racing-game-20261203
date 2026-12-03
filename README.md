# Midnight Harbor GP — Make the best racing game

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/adhiejoey/makefun-racing-game-20261203/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/adhiejoey/makefun-racing-game-20261203/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A 3D night racing game for the make.fun **"Make the best racing game"** bounty
($100, top 50 entries share the pool). It runs in a desktop browser from static
files with no network request, played with keyboard and mouse.

## The game

**Midnight Harbor GP** — 03:12 AM, the harbor's last courier run. Beat the dawn
ferry: 3 laps, no second chances. You drive Courier 7 (ember orange) against
three rivals — Vela, Kite and Marlowe — around a night loop through the
container harbor: down the long quay straight, over the drawbridge, through
the lighthouse hairpin and the container-yard S-curves, in the rain.

- **3D Three.js night race** (vendored `three.module.min.js`): neon skyline,
  rain, fog, headlight beams, a sweeping lighthouse, glowing boost pads.
- **Systems you can see**: lap counter (LAP 2/3), speed readout (km/h),
  live position (P3/4), race timer, minimap with all four cars, cyan boost
  pads, drift + off-track warnings, and a checkered finish line under a
  FINISH gantry that actually ends the race.
- **Real racing**: brake early for the hairpin, ride the boost pads, don't
  kiss the barriers in the rain. Rivals rubber-band so the field stays close
  for the whole race; the results screen ranks all four cars.
- **Sound**: fully synthesized Web Audio — engine hum that follows speed,
  skid, boost whoosh, countdown beeps, rain hiss, finish fanfare. No audio files.
- **Controls**: ↑/W accelerate, ←/→ or A/D steer, Space brake, hold the mouse
  and move it to steer, P pause, R restart, M mute, Enter start.

## Play it

Serve `game/` with any static server and open `index.html`, for example:

```sh
cd game && python3 -m http.server 8080
# open http://localhost:8080
```

Screenshot scenes (deterministic, same seed every time):

```sh
# ?shot=race | boost | finish | title  (with &seed=7)
```

## Files

- `main.ts` — Node 22 program: copies `game/` + `screenshots/` to
  `MAKEFUN_OUTPUT_DIR` and writes `dossier.json` via `vendor/makefun-game.ts`.
- `game/index.html` — the game page (import map → vendored Three.js).
- `game/src/` — one system per module: `config` (track + tuning), `track`
  (circuit geometry + harbor set), `car` (car meshes + arcade physics),
  `race` (phase machine, positions, results), `hud` (overlay + minimap),
  `input` (keyboard + mouse), `audio` (Web Audio synth), `shots`
  (deterministic screenshot scenes), `main` (scene, chase camera, loop).
- `game/vendor/three.module.min.js` — vendored Three.js r160 (MIT).
- `screenshots/` — 4 real renders of the game's own code (cover first).

## License

MIT — see `LICENSE`.
