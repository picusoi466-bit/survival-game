# Emberfall Vale — a survival game

[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/picusoi466-bit/survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/picusoi466-bit/survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A 2D top-down survival game that runs entirely from static files in a desktop browser. You are the last keeper of Emberfall Vale: gather by day, craft before dark, and keep the campfire lit — because when night falls, the wolves hunt.

## How to play

- **Gather** — walk up to a pine, rock, berry bush or flax plant and hold **E** (or hold the mouse) to collect wood, stone, berries and fibre.
- **Eat** — hunger drains over time; press **Q** to eat berries. Starving drains health.
- **Craft** — press **C** and then **1–4**: a campfire (5 wood + 3 stone), a wooden spear (3 wood + 2 fibre), a palisade wall (4 wood), a torch (1 wood + 1 fibre).
- **Fight** — click or press **Space** to swing your spear. Wolves circle outside the campfire's light; boars charge if you get too close.
- **Survive** — each dawn starts a new day. Your score grows with days survived, resources gathered, wolves driven off and things crafted.

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | Move |
| E (hold) / mouse hold | Gather |
| Click / Space | Attack |
| Q | Eat berries |
| C, then 1–4 | Crafting menu |
| P / Esc | Pause |
| M | Mute sound |
| R | Restart after game over |

## Day and night

One day lasts 150 seconds. Daylight is for gathering; at dusk the light fades, and at night wolves spawn and hunt you. A lit campfire keeps them at the edge of its glow — build one before dark, and stay near it.

## Sound

Tiny WebAudio synth beeps only (chop, pickup, craft, hurt, wolf howl). No audio files, no network requests.

## Play locally

```sh
node serve.ts
# open http://localhost:8080
```

## Screenshots

The four screenshots in `screenshots/` are deterministic renders of the game's own code (`game/src/shots.js` drives each scene from a fixed seed): a bright morning of gathering, a night by the campfire with wolves closing in, the crafting menu in the afternoon, and a spear fight with a wolf.

## Entry

Built for the make.fun bounty [best-survival-game-20261130-2200](https://make.fun/bounty/best-survival-game-20261130-2200). `main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the vendored `vendor/makefun-game.ts`.
