[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/daviddika/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/daviddika/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

# STARHAUL: The Kestrel Run

A 2D canvas space exploration game for the make.fun best-space-exploration-game bounty. Pilot the prospecting ship **Kestrel** across three star systems — **Vireo**, **Halcyon** and **Kestrel Deep** — mining ore, dodging raiders and solar flares, and warping deeper for richer finds.

## How it plays

- **Fly** with WASD / arrow keys (thrust + drift), aim with the mouse, hold click to fire.
- **Mine** asteroids with the laser: Ferrite (everywhere), Cryonite (Halcyon and deeper), Aurum (Kestrel Deep only). Green fuel crystals refill the tank. Cargo space is limited.
- **Trade** at stations: sell ore for credits, refuel, and buy upgrades — Engine, Cargo hold, Mining laser, Shields, Fuel tank.
- **Survive** raider drones that chase and shoot, asteroid collisions, and solar-flare zones that burn the hull. Shields absorb damage and slowly regenerate.
- **Missions** from the mission board: haul ore, survey planets, clear raiders, reach a new system. Completing one pays credits and writes to the ship's log.
- **Warp** between systems through warp gates (25 fuel a jump). Running dry leaves you drifting until a rescue tug hauls you in — for a fee.
- **HUD**: fuel / hull / shield bars, credits, cargo counts, current system, active mission tracker, ship's log, and a corner minimap showing planets, asteroids, stations, gates and raiders.

Everything is original: names, art (all drawn in code), and sounds (procedural WebAudio bleeps). No network, no assets — the game is plain static files under `game/`.

## Run it

```sh
node serve.ts
# open http://localhost:8080 in desktop Chrome
```

Or open `game/index.html` through any static file server. Screenshots are staged deterministically with `?shot=start|mine|battle|warp&seed=1`.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library.

## Layout

- `game/index.html` — canvas + HUD DOM
- `game/src/config.js` — systems, planets, ores, prices, upgrade costs
- `game/src/random.js` — seeded RNG
- `game/src/world.js` — world generation and the simulation (flight, mining, combat, missions, warp, rescue)
- `game/src/input.js` — keyboard + mouse
- `game/src/render.js` — canvas rendering (starfield, planets, ship, particles, minimap)
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/audio.js` — procedural WebAudio sounds
- `game/src/main.js` — game loop, state machine, HUD updates, station panel
