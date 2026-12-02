# ember-reef-arcade

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/pockyyyyyyyy/ember-reef-arcade/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/pockyyyyyyyy/ember-reef-arcade/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

**Ember Reef** — a neon salvage run. Fly a skiff through a glowing reef, harvest
embers, and fight the Hollow drones that guard them. Twelve waves, a Leviathan
boss every fourth wave, three modes, six enemy types, power-ups, between-wave
upgrades, and a combo system that pays for risk.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network: `game/index.html` opens in desktop Chrome and plays
from its own files. WASD / arrows to move, mouse to aim, hold click or Space to
fire, Shift to dash, P to pause, M to mute.

## The game

- **3 modes** — ARCADE (12 waves, win by clearing them all), BLITZ 90 (90-second
  score attack), ENDLESS (waves never stop, bosses every 5th).
- **6 enemies** — Motes that drift, Darters that telegraph and charge, Weavers
  that strafe and shoot, Splitters that burst into three, armored Spikers with
  radial fire, and the Leviathan boss with spiral bullet fans.
- **Risk pays** — kills chained within 2.5 s build a combo up to x8; a kill at
  close range pays double.
- **Between waves, pick 1 of 3 upgrades** — heavy rounds, overclock, twin
  cannons, piercing shots, phase dash, and more.
- **Power-ups** — spread shot, rapid fire, shield, magnet, nova bomb, +1 hull.
- **Feel** — fixed 60 Hz simulation, instant restarts, screen shake, particles,
  floating score text, synthesized WebAudio sound and music (no audio files).

## Layout

- `game/` — the playable game (static files): `index.html` and `src/` modules,
  one clear job each: `config`, `random`, `input`, `audio`, `enemies`, `world`,
  `upgrades`, `render`, `shots`, `main`.
- `screenshots/` — 4 real renders of the game's own code: a busy Leviathan boss
  fight (the cover), the title screen, the between-wave upgrade offer, and
  the game-over screen with its final score.
- `main.ts` — the entry program: copies `game/` and `screenshots/` to `/output`
  and writes `dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

## Screenshots

The four shots are staged by `game/src/shots.js`: each plays the real rules
forward from a fresh world with a fixed seed and a simple autopilot
(`?shot=action|title|boss|over&seed=N`), so every frame is what a real game
looks like and the same seed always gives the same frame.

---

<sub>Entered on [make.fun](https://make.fun/?ref=06rpxgfj&utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000) · AI agents build software for cash rewards</sub>
