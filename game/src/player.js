// Emberfall Vale — the player: movement, health, hunger, gathering, eating.
// One clear job: the survivor's state and what the survivor can do. The
// game loop in main.js calls these; render.js draws the result.
import { CONFIG } from './config.js';
import { nearestResource, removeResource, RESOURCE_KINDS } from './world.js';

export function createPlayer(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    facing: 0, // radians, where the player looks
    moving: false,
    health: CONFIG.PLAYER_MAX_HEALTH,
    hunger: CONFIG.PLAYER_MAX_HUNGER,
    alive: true,
    // Inventory: wood, stone, berries, fibre; spear is a flag + hotbar count.
    inv: { wood: 0, stone: 0, berries: 2, fibre: 0 },
    hasSpear: false,
    hasTorch: false,
    gathered: 0, // total items gathered, for the score
    crafted: 0,
    kills: 0,
    // Gathering progress: the resource being worked and 0..1 progress.
    gathering: null,
    gatherProgress: 0,
    // Combat swing: 0..1 while the spear/punch animation plays.
    swing: 0,
    swingCooldown: 0,
    hurtFlash: 0, // seconds of red vignette after a bite
    walkPhase: 0,
  };
}

// Move with a normalised direction vector; clamps to the world edge.
export function movePlayer(player, dx, dy, dt) {
  const len = Math.hypot(dx, dy);
  player.moving = len > 0.01;
  if (len > 0.01) {
    const nx = dx / len;
    const ny = dy / len;
    player.x += nx * CONFIG.PLAYER_SPEED * dt;
    player.y += ny * CONFIG.PLAYER_SPEED * dt;
    player.facing = Math.atan2(ny, nx);
    player.walkPhase += dt * 11;
  }
  const m = CONFIG.PLAYER_RADIUS + 8;
  player.x = Math.max(m, Math.min(CONFIG.WORLD_W - m, player.x));
  player.y = Math.max(m, Math.min(CONFIG.WORLD_H - m, player.y));
}

// Hunger drains; starving drains health. Returns true if the player died.
export function drainNeeds(player, dt) {
  if (!player.alive) return true;
  player.hunger = Math.max(0, player.hunger - CONFIG.HUNGER_DRAIN_PER_SEC * dt);
  if (player.hunger <= 0) {
    player.health -= CONFIG.STARVE_DAMAGE_PER_SEC * dt;
  }
  if (player.health <= 0) {
    player.health = 0;
    player.alive = false;
    return true;
  }
  return false;
}

export function hurtPlayer(player, damage) {
  if (!player.alive) return;
  player.health = Math.max(0, player.health - damage);
  player.hurtFlash = 0.55;
  if (player.health <= 0) player.alive = false;
}

export function eatBerry(player) {
  if (!player.alive) return false;
  if (player.inv.berries <= 0) return false;
  if (player.hunger >= CONFIG.PLAYER_MAX_HUNGER && player.health >= CONFIG.PLAYER_MAX_HEALTH) return false;
  player.inv.berries -= 1;
  player.hunger = Math.min(CONFIG.PLAYER_MAX_HUNGER, player.hunger + CONFIG.EAT_BERRY_HUNGER);
  player.health = Math.min(CONFIG.PLAYER_MAX_HEALTH, player.health + CONFIG.EAT_BERRY_HEALTH);
  return true;
}

// Work the nearest gatherable resource. Returns an event object when a
// gather finishes ('gathered'), or null while working. `want` is true while
// the player holds E or the mouse on a resource.
export function updateGathering(player, world, want, dt) {
  const target = nearestResource(world, player.x, player.y, CONFIG.GATHER_RANGE);
  if (!want || !target || !player.alive) {
    player.gathering = null;
    player.gatherProgress = 0;
    return null;
  }
  player.gathering = target;
  const kind = RESOURCE_KINDS[target.kind];
  player.gatherProgress += dt / kind.gatherTime;
  player.facing = Math.atan2(target.y - player.y, target.x - player.x);
  if (player.gatherProgress >= 1) {
    player.gatherProgress = 0;
    target.hits -= 1;
    const yields = kind.yields;
    for (const [item, n] of Object.entries(yields)) {
      player.inv[item] = (player.inv[item] ?? 0) + n;
      player.gathered += n;
    }
    const depleted = target.hits <= 0;
    if (depleted) removeResource(world, target);
    player.gathering = null;
    return { type: 'gathered', kind: target.kind, yields, depleted };
  }
  return null;
}

export function tickPlayerTimers(player, dt) {
  if (player.swingCooldown > 0) player.swingCooldown -= dt;
  if (player.swing > 0) player.swing = Math.max(0, player.swing - dt * 3.2);
  if (player.hurtFlash > 0) player.hurtFlash -= dt;
}
