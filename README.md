# Cinderwood — Survive the Long Night

[![Cinderwood](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/picusoi466-bit/survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/picusoi466-bit/survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A 2D survival game for the make.fun bounty "Make the best survival game". You wake in a pine clearing with a campfire, an axe, and five nights ahead of you.

**Gather by day.** Chop pines for wood, break rocks for stone, pick berries, mushrooms and fiber. **Craft by the fire.** Torches to hold the dark back, a spear to fight with, palisade walls and spike traps around your camp, bandages from fiber and berries, and meat roasted over the fire. **Hold the light at night.** Gloomwolves hunt after dark, murk bats from the second night, and an alpha stalks the clearing from the third. Warmth drains away from the fire — stoke it with wood or freeze. Survive all five nights and the dawn is yours.

## How to play

- **WASD / arrows** — move · **Click / Space** — chop, mine, fight (click aims the swing)
- **E** — gather berries, fiber, mushrooms · **Q** — eat · **H** — bandage · **F** — stoke the campfire
- **1–6** — craft torch, spear, palisade, trap, bandage, roast meat · **C** — craft panel · **P** — pause

## Run it

```sh
node serve.ts   # then open http://localhost:8080
```

The game is plain static files under `game/` — no build step, no network requests. `main.ts` (Node 22) hands the entry in: it copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the vendored make.fun library.
