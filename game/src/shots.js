// Emberfall Vale — screenshot scenes: deterministic, playable moments.
// One clear job: build each named shot (?shot=day|night|craft|threat) from a
// fixed seed, then drive it forward with a small autopilot that plays the
// real rules (walk, gather, craft, fight) for a fixed number of ticks, so
// the frame a screenshot takes is what real play looks like — and the same
// seed always gives the same frame.
import { CONFIG } from './config.js';
import { createWorld, advanceTime, nearestResource, addCampfire } from './world.js';
import { createPlayer, movePlayer, updateGathering, eatBerry } from './player.js';
import { createCreature, spawnNightWolves, spawnDayAnimals, swingAt } from './creatures.js';
import { craft } from './crafting.js';
import { createRng, randRange } from './random.js';

const SHOT_TICKS = 60 * 7; // 7 seconds of play at 60 ticks a second

export const SHOT_CAPTIONS = {
  day: 'DAY 1 — MORNING · GATHER WOOD BEFORE NIGHTFALL',
  night: 'NIGHT 1 — THE CAMPFIRE HOLDS THE WOLVES BACK',
  craft: 'DAY 1 — AFTERNOON · CRAFTING BEFORE DARK',
  threat: 'NIGHT 1 — A WOLF ATTACKS · SPEAR UP!',
};

// Place the player in a clearing with the named resources close by, so the
// autopilot never has to walk far. Returns the placed player.
function stageClearing(game, wanted) {
  const { world, player } = game;
  const cx = CONFIG.WORLD_W / 2;
  const cy = CONFIG.WORLD_H / 2;
  player.x = cx;
  player.y = cy;
  // Nudge the nearest resources of each wanted kind into a ring around the
  // player, so the scene always reads: trees, rocks, bushes in view.
  const ring = { tree: 0, rock: 1, bush: 2, fibre: 3 };
  const counts = {};
  for (const r of world.resources) {
    if (!wanted.includes(r.kind)) continue;
    const n = counts[r.kind] ?? 0;
    if (n >= 4) continue;
    counts[r.kind] = n + 1;
    const slot = ring[r.kind] + n * 1.7;
    const a = (slot * Math.PI * 2) / 6.4;
    const d = 150 + (n % 2) * 130;
    r.x = cx + Math.cos(a) * d;
    r.y = cy + Math.sin(a) * d;
  }
  return player;
}

// An autopilot that walks to the nearest wanted resource and gathers it,
// then moves on to the next kind. Pure function of the game state.
function gatherAutopilot(game, kinds, dt) {
  const { world, player } = game;
  const target = nearestResource(world, player.x, player.y, 4000, kinds);
  if (!target) return;
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const d = Math.hypot(dx, dy);
  if (d > CONFIG.GATHER_RANGE * 0.8) {
    movePlayer(player, dx, dy, dt);
  } else {
    updateGathering(player, world, true, dt);
  }
}

function faceNearestWolf(game) {
  const { player, creatures } = game;
  let best = null;
  let bestD = Infinity;
  for (const c of creatures) {
    if (c.kind !== 'wolf') continue;
    const d = Math.hypot(c.x - player.x, c.y - player.y);
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  if (best) player.facing = Math.atan2(best.y - player.y, best.x - player.x);
  return best;
}

// Build the named scene on a fresh game object. Returns { ticks, step }:
// `step(game, dt)` runs one autopilot tick; after `ticks` ticks main.js
// freezes the frame for the screenshot.
export function setupShot(game, name, seed) {
  const rng = createRng(seed * 7919 + 13);
  game.shot = name;
  game.shotCaption = SHOT_CAPTIONS[name] ?? '';
  game.mode = 'playing';
  game.world = createWorld(seed);
  game.creatures = spawnDayAnimals(game.world, rng);
  const { world, player } = game;
  player.x = CONFIG.WORLD_W / 2;
  player.y = CONFIG.WORLD_H / 2;

  if (name === 'day') {
    world.time = 0.16; // bright morning
    stageClearing(game, ['tree', 'rock', 'bush', 'fibre']);
    return {
      ticks: SHOT_TICKS,
      step: (g, dt) => gatherAutopilot(g, ['tree', 'bush', 'fibre'], dt),
    };
  }

  if (name === 'night') {
    world.time = 0.8; // deep night
    game.nightSpawnedDay = world.day; // wolves are placed by hand below
    stageClearing(game, ['tree', 'rock']);
    player.inv = { wood: 9, stone: 6, berries: 5, fibre: 4 };
    addCampfire(world, player.x + 70, player.y - 40);
    // Wolves closing in from the dark, held at the fire's edge — close
    // enough to be seen in the firelight.
    const wolves = spawnNightWolves(world, player, rng, 4);
    wolves[0].x = player.x + 240;
    wolves[0].y = player.y - 150;
    wolves[1].x = player.x - 250;
    wolves[1].y = player.y - 110;
    wolves[2].x = player.x + 190;
    wolves[2].y = player.y + 220;
    wolves[3].x = player.x - 200;
    wolves[3].y = player.y + 210;
    game.creatures.push(...wolves);
    return {
      ticks: 60 * 5,
      step: (g, dt) => {
        // The survivor tends the fire, watching the wolves circle.
        g.player.facing = Math.atan2(
          g.creatures[0].y - g.player.y,
          g.creatures[0].x - g.player.x,
        );
      },
    };
  }

  if (name === 'craft') {
    world.time = 0.38; // golden afternoon
    stageClearing(game, ['tree', 'rock', 'bush']);
    player.inv = { wood: 12, stone: 8, berries: 6, fibre: 6 };
    player.hasSpear = true;
    // A campfire built moments ago, smoke still rising.
    addCampfire(world, player.x + 80, player.y + 30);
    game.craftOpen = true;
    game.message = 'Campfire built — its light holds the wolves back.';
    game.messageTime = 999;
    return {
      ticks: 60 * 2,
      step: (g, dt) => gatherAutopilot(g, ['tree'], dt),
    };
  }

  // threat
  world.time = 0.76; // night falling, moon up
  game.nightSpawnedDay = world.day; // wolves are placed by hand below
  stageClearing(game, ['tree']);
  player.inv = { wood: 4, stone: 2, berries: 3, fibre: 2 };
  player.hasSpear = true;
  player.health = 85;
  player.hunger = 48;
  addCampfire(world, player.x - 120, player.y + 90);
  const wolves = spawnNightWolves(world, player, rng, 3);
  wolves[0].x = player.x + 150;
  wolves[0].y = player.y - 60;
  wolves[1].x = player.x + 280;
  wolves[1].y = player.y + 170;
  wolves[2].x = player.x - 320;
  wolves[2].y = player.y - 220;
  // The lead wolf is an alpha: tough enough to still be fighting when the
  // frame freezes, so the shot shows combat, not an empty field.
  wolves[0].health = 9;
  wolves[1].health = 6;
  game.creatures.push(...wolves);
  return {
    ticks: 60 * 4,
    step: (g, dt) => {
      const wolf = faceNearestWolf(g);
      if (wolf && g.player.swingCooldown <= 0) {
        const d = Math.hypot(wolf.x - g.player.x, wolf.y - g.player.y);
        if (d < CONFIG.SPEAR_RANGE + 20) {
          g.player.swing = 1;
          g.player.swingCooldown = CONFIG.SPEAR_COOLDOWN;
          const hit = swingAt(g.player, g.creatures);
          for (const c of hit) {
            if (c.health <= 0) g.player.kills += 1;
          }
        }
      }
      // Step back toward the fire while fighting.
      const fire = g.world.structures.find((s) => s.kind === 'campfire');
      if (fire) {
        const dx = fire.x - g.player.x;
        const dy = fire.y - g.player.y;
        if (Math.hypot(dx, dy) > 130) movePlayer(g.player, dx, dy, dt);
      }
    },
  };
}
