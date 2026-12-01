// Emberfall Vale — creatures: wolves, boars and crows.
// One clear job: spawn the threats, steer them (hunt, wander, charge, flee
// the campfire light) and resolve their bites and deaths. No drawing here.
import { CONFIG } from './config.js';
import { nearestCampfire } from './world.js';
import { createRng, randRange } from './random.js';

export function createCreature(kind, x, y, rng) {
  const base = {
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    facing: randRange(rng, 0, Math.PI * 2),
    state: 'wander', // wander | hunt | charge | flee | dead
    stateTime: 0,
    wanderTarget: null,
    biteCooldown: 0,
    flash: 0, // white flash on hit
    walkPhase: randRange(rng, 0, 6),
  };
  if (kind === 'wolf') {
    base.health = CONFIG.WOLF_HEALTH;
    base.speed = CONFIG.WOLF_SPEED;
    base.radius = 17;
  } else if (kind === 'boar') {
    base.health = CONFIG.BOAR_HEALTH;
    base.speed = CONFIG.BOAR_SPEED;
    base.radius = 20;
  } else {
    // crow: ambient, flies, never attacks
    base.health = 1;
    base.speed = 90;
    base.radius = 10;
    base.alt = randRange(rng, 0, 26);
  }
  return base;
}

export function spawnNightWolves(world, player, rng, count) {
  const wolves = [];
  for (let i = 0; i < count; i++) {
    const angle = randRange(rng, 0, Math.PI * 2);
    const dist = randRange(rng, 620, 780);
    const x = Math.max(60, Math.min(CONFIG.WORLD_W - 60, player.x + Math.cos(angle) * dist));
    const y = Math.max(60, Math.min(CONFIG.WORLD_H - 60, player.y + Math.sin(angle) * dist));
    const wolf = createCreature('wolf', x, y, rng);
    wolf.state = 'hunt';
    wolves.push(wolf);
  }
  return wolves;
}

export function spawnDayAnimals(world, rng) {
  const animals = [];
  for (let i = 0; i < 3; i++) {
    animals.push(createCreature('boar', randRange(rng, 200, CONFIG.WORLD_W - 200), randRange(rng, 200, CONFIG.WORLD_H - 200), rng));
  }
  for (let i = 0; i < 4; i++) {
    animals.push(createCreature('crow', randRange(rng, 200, CONFIG.WORLD_W - 200), randRange(rng, 200, CONFIG.WORLD_H - 200), rng));
  }
  return animals;
}

function moveToward(c, tx, ty, speed, dt) {
  const dx = tx - c.x;
  const dy = ty - c.y;
  const d = Math.hypot(dx, dy) || 1;
  c.x += (dx / d) * speed * dt;
  c.y += (dy / d) * speed * dt;
  c.facing = Math.atan2(dy, dx);
  c.walkPhase += dt * 10;
}

function pickWanderTarget(c, rng) {
  c.wanderTarget = {
    x: Math.max(60, Math.min(CONFIG.WORLD_W - 60, c.x + randRange(rng, -320, 320))),
    y: Math.max(60, Math.min(CONFIG.WORLD_H - 60, c.y + randRange(rng, -320, 320))),
  };
}

// One tick of creature AI. `events` collects { type: 'bite', damage } etc.
// Returns nothing; creatures mutate in place, dead ones are filtered by caller.
export function updateCreature(c, dt, ctx, rng, events) {
  const { player, world, isNight } = ctx;
  c.stateTime += dt;
  if (c.biteCooldown > 0) c.biteCooldown -= dt;
  if (c.flash > 0) c.flash -= dt;

  const dxp = player.x - c.x;
  const dyp = player.y - c.y;
  const distPlayer = Math.hypot(dxp, dyp);
  const fire = nearestCampfire(world, c.x, c.y);
  const distFire = fire ? Math.hypot(fire.x - c.x, fire.y - c.y) : Infinity;

  if (c.kind === 'wolf') {
    // After a bite the wolf backs off to circle again, instead of piling
    // onto the player where it cannot be seen.
    if (c.state === 'retreat') {
      moveToward(c, c.x - dxp, c.y - dyp, c.speed * 0.8, dt);
      if (c.stateTime > 0.8) {
        c.state = 'hunt';
        c.stateTime = 0;
      }
      return;
    }
    // Wolves will not step into the campfire's light.
    if (fire && distFire < CONFIG.WOLF_FIRE_KEEPOUT && distPlayer > 130) {
      c.state = 'flee';
      moveToward(c, c.x + (c.x - fire.x), c.y + (c.y - fire.y), c.speed * 0.7, dt);
      return;
    }
    if (isNight && player.alive) {
      c.state = 'hunt';
      if (distPlayer < c.radius + CONFIG.PLAYER_RADIUS + 6) {
        // In bite range: bite when the cooldown is ready, else hold still
        // (never walk on top of the player).
        if (c.biteCooldown <= 0) {
          c.biteCooldown = CONFIG.WOLF_BITE_COOLDOWN;
          c.state = 'retreat';
          c.stateTime = 0;
          events.push({ type: 'bite', damage: CONFIG.WOLF_BITE_DAMAGE, from: c });
        }
      } else {
        moveToward(c, player.x, player.y, c.speed, dt);
      }
    } else {
      // Day: wolves slink away from the player.
      c.state = 'flee';
      if (distPlayer < 320) moveToward(c, c.x - dxp, c.y - dyp, c.speed * 0.6, dt);
      else if (!c.wanderTarget || c.stateTime > 5) {
        pickWanderTarget(c, rng);
        c.stateTime = 0;
      } else moveToward(c, c.wanderTarget.x, c.wanderTarget.y, c.speed * 0.35, dt);
    }
    return;
  }

  if (c.kind === 'boar') {
    if (c.state === 'charge') {
      moveToward(c, player.x, player.y, CONFIG.BOAR_CHARGE_SPEED, dt);
      if (distPlayer < c.radius + CONFIG.PLAYER_RADIUS + 4 && c.biteCooldown <= 0) {
        c.biteCooldown = 1.4;
        events.push({ type: 'bite', damage: CONFIG.BOAR_DAMAGE, from: c });
      }
      if (c.stateTime > 1.6 || distPlayer > 420) {
        c.state = 'wander';
        c.stateTime = 0;
      }
      return;
    }
    if (player.alive && distPlayer < 150) {
      c.state = 'charge';
      c.stateTime = 0;
      events.push({ type: 'boarCharge', from: c });
      return;
    }
    if (!c.wanderTarget || c.stateTime > 6) {
      pickWanderTarget(c, rng);
      c.stateTime = 0;
    }
    moveToward(c, c.wanderTarget.x, c.wanderTarget.y, c.speed * 0.5, dt);
    return;
  }

  // Crow: drifts in lazy circles, never lands, never attacks.
  c.walkPhase += dt * 2;
  c.x += Math.cos(c.walkPhase * 0.6) * c.speed * 0.4 * dt;
  c.y += Math.sin(c.walkPhase * 0.45) * c.speed * 0.4 * dt;
  c.x = Math.max(60, Math.min(CONFIG.WORLD_W - 60, c.x));
  c.y = Math.max(60, Math.min(CONFIG.WORLD_H - 60, c.y));
  c.facing = Math.atan2(Math.sin(c.walkPhase * 0.45), Math.cos(c.walkPhase * 0.6));
}

// Keep creatures from stacking on one point: push overlapping ones apart
// so a pack reads as separate animals, not one blob.
export function separateCreatures(creatures) {
  for (let i = 0; i < creatures.length; i++) {
    for (let j = i + 1; j < creatures.length; j++) {
      const a = creatures[i];
      const b = creatures[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = a.radius + b.radius + 6;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

// The player's swing: hit every creature inside range and arc. Returns the
// creatures hit (with damage applied) so the caller can play a sound.
export function swingAt(player, creatures) {
  const range = player.hasSpear ? CONFIG.SPEAR_RANGE : CONFIG.PUNCH_RANGE;
  const damage = player.hasSpear ? CONFIG.SPEAR_DAMAGE : CONFIG.PUNCH_DAMAGE;
  const hit = [];
  for (const c of creatures) {
    if (c.kind === 'crow' || c.health <= 0) continue;
    const dx = c.x - player.x;
    const dy = c.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d > range + c.radius) continue;
    const ang = Math.atan2(dy, dx);
    let diff = Math.abs(ang - player.facing);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff > CONFIG.SPEAR_ARC) continue;
    c.health -= damage;
    c.flash = 0.22;
    // Knockback so a hit reads instantly.
    c.x += Math.cos(ang) * 26;
    c.y += Math.sin(ang) * 26;
    hit.push(c);
  }
  return hit;
}
