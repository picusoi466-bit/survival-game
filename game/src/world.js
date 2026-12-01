// Emberfall Vale — the world: terrain, resources, structures and the day/night clock.
// One clear job: build a seeded vale (trees, rocks, berry bushes, fibre,
// flowers, a pond), track the time of day, and own the things the player
// builds (campfires, palisade walls). No drawing here — render.js draws it.
import { CONFIG } from './config.js';
import { createRng, randInt, randRange, hashNoise } from './random.js';

// Resource kinds the player can gather.
export const RESOURCE_KINDS = {
  tree: { label: 'Pine', gatherTime: CONFIG.GATHER_TIME_TREE, hits: CONFIG.TREE_HITS, yields: { wood: CONFIG.TREE_WOOD } },
  rock: { label: 'Rock', gatherTime: CONFIG.GATHER_TIME_ROCK, hits: CONFIG.ROCK_HITS, yields: { stone: CONFIG.ROCK_STONE } },
  bush: { label: 'Berry Bush', gatherTime: CONFIG.GATHER_TIME_BUSH, hits: CONFIG.BUSH_HITS, yields: { berries: CONFIG.BUSH_BERRIES } },
  fibre: { label: 'Flax', gatherTime: CONFIG.GATHER_TIME_FIBRE, hits: CONFIG.FIBRE_HITS, yields: { fibre: CONFIG.FIBRE_YIELD } },
};

export function createWorld(seed) {
  const rng = createRng(seed);
  const world = {
    seed,
    day: 1,
    time: CONFIG.DAY_START, // 0..1 across one day; 0.06 is just after dawn
    elapsed: 0,
    resources: [],
    structures: [], // { kind: 'campfire' | 'wall', x, y, hp, lit, angle }
    decor: [], // flowers, tufts, pebbles — cosmetic only
    pond: { x: 0, y: 0, rx: 0, ry: 0 },
    bounds: { w: CONFIG.WORLD_W, h: CONFIG.WORLD_H },
  };

  // A pond in the south-east corner, kept clear of resources.
  world.pond = {
    x: CONFIG.WORLD_W * 0.78,
    y: CONFIG.WORLD_H * 0.74,
    rx: 210,
    ry: 140,
  };

  const inPond = (x, y) => {
    const dx = (x - world.pond.x) / world.pond.rx;
    const dy = (y - world.pond.y) / world.pond.ry;
    return dx * dx + dy * dy < 1.15;
  };
  const clearOf = (x, y, minGap) => {
    for (const r of world.resources) {
      const dx = r.x - x;
      const dy = r.y - y;
      if (dx * dx + dy * dy < minGap * minGap) return false;
    }
    return true;
  };

  const scatter = (kind, count, minGap) => {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 40) {
      guard++;
      const x = randRange(rng, 90, CONFIG.WORLD_W - 90);
      const y = randRange(rng, 90, CONFIG.WORLD_H - 90);
      if (inPond(x, y)) continue;
      // Keep the spawn clearing open so the player is never boxed in.
      const dx = x - CONFIG.WORLD_W / 2;
      const dy = y - CONFIG.WORLD_H / 2;
      if (dx * dx + dy * dy < 170 * 170) continue;
      if (!clearOf(x, y, minGap)) continue;
      world.resources.push({
        kind,
        x,
        y,
        hits: RESOURCE_KINDS[kind].hits,
        maxHits: RESOURCE_KINDS[kind].hits,
        wobble: rng() * Math.PI * 2, // per-resource phase for sway
        size: randRange(rng, 0.85, 1.2),
      });
      placed++;
    }
  };

  scatter('tree', 74, 74);
  scatter('rock', 34, 80);
  scatter('bush', 30, 80);
  scatter('fibre', 36, 70);

  // Cosmetic decor: flowers, grass tufts, pebbles.
  for (let i = 0; i < 260; i++) {
    const x = randRange(rng, 40, CONFIG.WORLD_W - 40);
    const y = randRange(rng, 40, CONFIG.WORLD_H - 40);
    if (inPond(x, y)) continue;
    world.decor.push({
      x,
      y,
      kind: ['flower', 'tuft', 'pebble'][randInt(rng, 0, 2)],
      hue: randRange(rng, 0, 1),
      size: randRange(rng, 0.7, 1.3),
    });
  }
  return world;
}

// --- Day / night -----------------------------------------------------------

// 0 = high noon, 1 = deepest night. Smooth, so dawn and dusk are gradual.
export function darknessAt(world) {
  const t = world.time;
  const { NIGHT_START, NIGHT_END } = CONFIG;
  if (t < NIGHT_START) return 0;
  if (t < 0.72) return (t - NIGHT_START) / (0.72 - NIGHT_START) * 0.85;
  if (t < NIGHT_END) return 0.85 + (t - 0.72) / (NIGHT_END - 0.72) * 0.15;
  return 1 - ((t - NIGHT_END) / (1 - NIGHT_END)) * 1; // dawn: back to 0 at t = 1
}

export function isNight(world) {
  return darknessAt(world) > 0.45;
}

export function timeLabel(world) {
  const t = world.time;
  if (t < 0.25) return 'Morning';
  if (t < 0.5) return 'Afternoon';
  if (t < CONFIG.NIGHT_START) return 'Dusk';
  if (t < 0.9) return 'Night';
  return 'Dawn';
}

// Advance the clock by dt seconds; returns true when a new day dawns.
export function advanceTime(world, dt) {
  world.elapsed += dt;
  world.time += dt / CONFIG.DAY_LENGTH;
  if (world.time >= 1) {
    world.time -= 1;
    world.day += 1;
    return true;
  }
  return false;
}

// --- Resources -------------------------------------------------------------

export function nearestResource(world, x, y, maxDist, kinds) {
  let best = null;
  let bestD = maxDist * maxDist;
  for (const r of world.resources) {
    if (kinds && !kinds.includes(r.kind)) continue;
    const dx = r.x - x;
    const dy = r.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = r;
    }
  }
  return best;
}

export function removeResource(world, resource) {
  const i = world.resources.indexOf(resource);
  if (i !== -1) world.resources.splice(i, 1);
}

// --- Structures ------------------------------------------------------------

export function addCampfire(world, x, y) {
  const fire = { kind: 'campfire', x, y, hp: 100, lit: true, flicker: 0 };
  world.structures.push(fire);
  return fire;
}

export function addWall(world, x, y, angle) {
  const wall = { kind: 'wall', x, y, hp: 40, angle };
  world.structures.push(wall);
  return wall;
}

export function campfires(world) {
  return world.structures.filter((s) => s.kind === 'campfire');
}

export function nearestCampfire(world, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const f of campfires(world)) {
    const dx = f.x - x;
    const dy = f.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = f;
    }
  }
  return best;
}

// Ground texture value at a point, for grass patches (0..1).
export function groundShade(world, x, y) {
  return hashNoise(Math.floor(x / 90), Math.floor(y / 90), world.seed);
}
