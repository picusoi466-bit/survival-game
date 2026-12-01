// Cinderwood's world: the clearing, its resources, its creatures, the fire, and
// the day-night clock. Everything advances in fixed 1/60 s steps from a seed,
// so the same seed and the same inputs always grow the same game.
import {
  ALPHA, BAT, BANDAGE_HEAL, COSTS, CYCLE_SECONDS, DAY_SECONDS, EVENT_CHOP, EVENT_CRAFT,
  EVENT_HIT, EVENT_NONE, EVENT_OVER, EVENT_PICKUP, EVENT_WIN, FIRE_FUEL_DAY, FIRE_FUEL_MAX,
  FIRE_FUEL_NIGHT, FIRE_LIGHT_RADIUS, FOOD, FREEZE_DPS, HUNGER_DRAIN, PLAYER, STARVE_DPS,
  STOKE_FUEL, STOKE_WOOD, TORCH_LIGHT_RADIUS, WARMTH_FIRE_RESTORE, WARMTH_NIGHT_DRAIN,
  WARMTH_RAIN_MULT, WIN_NIGHTS, WOLF, WORLD_H, WORLD_W,
} from './config.js';
import { createRandom } from './random.js';

const FIRE_POS = { x: WORLD_W / 2, y: WORLD_H / 2 };
const CRAFTS = ['torch', 'spear', 'wall', 'trap', 'bandage', 'cooked'];
const CRAFT_LABELS = {
  torch: 'Torch', spear: 'Spear', wall: 'Palisade', trap: 'Spike trap', bandage: 'Bandage', cooked: 'Cooked meat',
};

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clampToWorld(p, radius) {
  p.x = Math.min(WORLD_W - radius, Math.max(radius, p.x));
  p.y = Math.min(WORLD_H - radius, Math.max(radius, p.y));
}

export function craftList() {
  return CRAFTS.map((key) => ({ key, label: CRAFT_LABELS[key], cost: COSTS[key] }));
}

export function createWorld(random) {
  const state = {
    time: 0,
    day: 1,
    rng: random,
    player: null,
    trees: [],
    rocks: [],
    bushes: [],
    fibers: [],
    mushrooms: [],
    wolves: [],
    bats: [],
    structures: [],
    particles: [],
    fireflies: [],
    ground: [],
    pond: { x: 300, y: 980, rx: 190, ry: 110 },
    rain: false,
    rainDay: -1,
    kills: 0,
    crafted: 0,
    gathered: 0,
    swings: 0,
    over: false,
    won: false,
    messages: [],
    showCraft: false,
    nightAnnounced: false,
    spawnTimer: 0,
    batTimer: 0,
  };

  function say(text) {
    state.messages.push({ text, t: state.time });
    if (state.messages.length > 4) state.messages.shift();
  }

  function scatter(count, minR, maxR, keepClear) {
    const out = [];
    let guard = 0;
    while (out.length < count && guard < count * 40) {
      guard += 1;
      const x = random.range(60, WORLD_W - 60);
      const y = random.range(60, WORLD_H - 60);
      if (dist(x, y, FIRE_POS.x, FIRE_POS.y) < keepClear) continue;
      if (dist(x, y, state.pond.x, state.pond.y) < 220) continue;
      if (out.some((p) => dist(x, y, p.x, p.y) < minR)) continue;
      out.push({ x, y, r: random.range(minR * 0.7, maxR) });
    }
    return out;
  }

  function reset() {
    state.time = 0;
    state.day = 1;
    state.trees = scatter(26, 70, 26, 190).map((p) => ({ ...p, hp: 3, shake: 0, pine: random.next() < 0.7 }));
    state.rocks = scatter(12, 80, 22, 170).map((p) => ({ ...p, hp: 3, shake: 0 }));
    state.bushes = scatter(10, 90, 20, 150).map((p) => ({ ...p, amount: 2, regrow: 0 }));
    state.fibers = scatter(12, 80, 16, 140).map((p) => ({ ...p, amount: 1 }));
    state.mushrooms = scatter(8, 90, 12, 150).map((p) => ({ ...p, amount: 1 }));
    state.wolves = [];
    state.bats = [];
    state.structures = [{ kind: 'fire', x: FIRE_POS.x, y: FIRE_POS.y, fuel: FIRE_FUEL_MAX, hp: 999 }];
    state.particles = [];
    state.fireflies = [];
    for (let i = 0; i < 26; i += 1) {
      state.fireflies.push({ x: random.range(80, WORLD_W - 80), y: random.range(80, WORLD_H - 80), phase: random.range(0, 6.28) });
    }
    state.ground = [];
    for (let i = 0; i < 90; i += 1) {
      state.ground.push({
        x: random.range(0, WORLD_W), y: random.range(0, WORLD_H),
        r: random.range(14, 60), tone: random.pick(['#4a8a44', '#3a7038', '#55854a', '#6b8f4e', '#2f6132']),
      });
    }
    state.rain = false;
    state.rainDay = -1;
    state.kills = 0;
    state.crafted = 0;
    state.gathered = 0;
    state.swings = 0;
    state.over = false;
    state.won = false;
    state.messages = [];
    state.showCraft = false;
    state.nightAnnounced = false;
    state.spawnTimer = 0;
    state.batTimer = 0;
    state.player = {
      x: FIRE_POS.x, y: FIRE_POS.y + 84, hp: 100, hunger: 100, warmth: 100,
      face: -Math.PI / 2, swing: 0, swingCd: 0, moving: false, walkPhase: 0,
      hasSpear: false,
      inv: { wood: 0, stone: 0, fiber: 0, berry: 0, mushroom: 0, meat: 0, cooked: 0, bandage: 0 },
    };
    say('Day 1 — gather wood and stone before dark.');
  }

  function phase() {
    return (state.time % CYCLE_SECONDS) < DAY_SECONDS ? 'day' : 'night';
  }

  function timeOfDay() {
    return state.time % CYCLE_SECONDS;
  }

  function nightFactor() {
    const t = timeOfDay();
    if (t < DAY_SECONDS - 8) return 0;
    if (t < DAY_SECONDS) return (t - (DAY_SECONDS - 8)) / 8;
    if (t < CYCLE_SECONDS - 8) return 1;
    return (CYCLE_SECONDS - t) / 8;
  }

  function nearestLight(x, y) {
    let best = Infinity;
    for (const s of state.structures) {
      if (s.kind === 'fire' && s.fuel > 0) best = Math.min(best, dist(x, y, s.x, s.y) - FIRE_LIGHT_RADIUS);
      if (s.kind === 'torch') best = Math.min(best, dist(x, y, s.x, s.y) - TORCH_LIGHT_RADIUS);
    }
    return best;
  }

  function canAfford(cost) {
    const inv = state.player.inv;
    return Object.entries(cost).every(([k, v]) => (inv[k] ?? 0) >= v);
  }

  function pay(cost) {
    const inv = state.player.inv;
    for (const [k, v] of Object.entries(cost)) inv[k] -= v;
  }

  function wallSlots() {
    const slots = [];
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      slots.push({ x: FIRE_POS.x + Math.cos(a) * 190, y: FIRE_POS.y + Math.sin(a) * 190 });
    }
    return slots;
  }

  function tryCraft(index) {
    const key = CRAFTS[index - 1];
    if (!key) return EVENT_NONE;
    const p = state.player;
    if (!canAfford(COSTS[key])) {
      say(`Need more for ${CRAFT_LABELS[key]}.`);
      return EVENT_NONE;
    }
    if (key === 'cooked' && nearestLight(p.x, p.y) > 40) {
      say('Cook meat at the campfire.');
      return EVENT_NONE;
    }
    pay(COSTS[key]);
    if (key === 'torch') {
      const angle = p.face;
      state.structures.push({ kind: 'torch', x: p.x + Math.cos(angle) * 44, y: p.y + Math.sin(angle) * 44, hp: 999 });
      say('Torch planted — its light holds the dark back.');
    } else if (key === 'wall') {
      const built = state.structures.filter((s) => s.kind === 'wall').length;
      const slot = wallSlots()[built % 8];
      if (state.structures.some((s) => s.kind === 'wall' && dist(s.x, s.y, slot.x, slot.y) < 30)) {
        say('The wall ring is complete.');
        p.inv.wood += COSTS.wall.wood;
        return EVENT_NONE;
      }
      state.structures.push({ kind: 'wall', x: slot.x, y: slot.y, hp: 24 });
      say('Palisade raised around the fire.');
    } else if (key === 'trap') {
      const angle = p.face;
      state.structures.push({ kind: 'trap', x: p.x + Math.cos(angle) * 52, y: p.y + Math.sin(angle) * 52, hp: 999 });
      say('Spike trap set.');
    } else if (key === 'spear') {
      p.hasSpear = true;
      say('Spear crafted — longer reach, harder hits.');
    } else if (key === 'bandage') {
      p.inv.bandage += 1;
      say('Bandage wrapped and ready.');
    } else if (key === 'cooked') {
      p.inv.cooked += 1;
      say('Meat roasted over the fire. Smells like safety.');
    }
    state.crafted += 1;
    return EVENT_CRAFT;
  }

  function eatBest() {
    const inv = state.player.inv;
    const order = ['cooked', 'berry', 'mushroom', 'meat'];
    for (const key of order) {
      if (inv[key] > 0) {
        inv[key] -= 1;
        state.player.hunger = Math.min(100, state.player.hunger + FOOD[key]);
        say(key === 'cooked' ? 'Ate roasted meat. (+45 hunger)' : key === 'berry' ? 'Ate berries. (+20 hunger)' : key === 'mushroom' ? 'Ate a mushroom. (+12 hunger)' : 'Ate raw meat. (+10 hunger)');
        return EVENT_PICKUP;
      }
    }
    say('Nothing to eat — gather berries or hunt.');
    return EVENT_NONE;
  }

  function useBandage() {
    const p = state.player;
    if (p.inv.bandage <= 0) {
      say('No bandages — craft one from fiber and berries.');
      return EVENT_NONE;
    }
    if (p.hp >= 100) {
      say('Already at full health.');
      return EVENT_NONE;
    }
    p.inv.bandage -= 1;
    p.hp = Math.min(100, p.hp + BANDAGE_HEAL);
    say('Bandaged up. (+30 health)');
    return EVENT_PICKUP;
  }

  function stokeFire() {
    const p = state.player;
    const fire = state.structures.find((s) => s.kind === 'fire');
    if (!fire || dist(p.x, p.y, fire.x, fire.y) > 90) {
      say('Stand by the campfire to stoke it.');
      return EVENT_NONE;
    }
    if (p.inv.wood < STOKE_WOOD) {
      say('No wood to feed the fire.');
      return EVENT_NONE;
    }
    if (fire.fuel >= FIRE_FUEL_MAX) {
      say('The fire is already roaring.');
      return EVENT_NONE;
    }
    p.inv.wood -= STOKE_WOOD;
    fire.fuel = Math.min(FIRE_FUEL_MAX, fire.fuel + STOKE_FUEL);
    say('Fed the fire. (+34 fuel)');
    return EVENT_CRAFT;
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i += 1) {
      state.particles.push({
        x, y, vx: state.rng.range(-70, 70), vy: state.rng.range(-90, 20),
        life: state.rng.range(0.3, 0.7), max: 0.7, color, size: state.rng.range(2, 5),
      });
    }
  }

  function swing() {
    const p = state.player;
    if (p.swingCd > 0) return EVENT_NONE;
    p.swingCd = PLAYER.swingSeconds;
    p.swing = PLAYER.swingSeconds;
    state.swings += 1;
    const range = p.hasSpear ? PLAYER.spearRange : PLAYER.axeRange;
    const damage = p.hasSpear ? PLAYER.spearDamage : PLAYER.axeDamage;
    let event = EVENT_NONE;
    const px = p.x + Math.cos(p.face) * range * 0.6;
    const py = p.y + Math.sin(p.face) * range * 0.6;
    const hitOne = (list, isEnemy) => {
      for (const e of list) {
        if (e.dead || e.done) continue;
        const d = dist(px, py, e.x, e.y);
        if (d < range * 0.6 + (e.radius ?? 14)) {
          e.hp -= damage;
          e.flash = 0.18;
          if (isEnemy) {
            const a = Math.atan2(e.y - p.y, e.x - p.x);
            e.x += Math.cos(a) * 16;
            e.y += Math.sin(a) * 16;
            if (e.hp <= 0) {
              e.dead = true;
              state.kills += 1;
              if (e.meat > 0) {
                p.inv.meat += e.meat;
                say(`Wolf down — +${e.meat} raw meat.`);
              }
              burst(e.x, e.y, '#8a8f98', 10);
              event |= EVENT_PICKUP;
            }
          } else {
            e.shake = 0.2;
            burst(e.x, e.y, '#c9a227', 6);
            event |= EVENT_CHOP;
          }
        }
      }
    };
    hitOne(state.trees, false);
    hitOne(state.rocks, false);
    hitOne(state.wolves, true);
    hitOne(state.bats, true);
    // Harvest what the swing broke.
    for (const t of state.trees) {
      if (t.hp <= 0 && !t.done) {
        t.done = true;
        p.inv.wood += 3;
        state.gathered += 3;
        burst(t.x, t.y, '#7a5230', 12);
        say('Tree felled — +3 wood.');
        event |= EVENT_PICKUP;
      }
    }
    for (const r of state.rocks) {
      if (r.hp <= 0 && !r.done) {
        r.done = true;
        p.inv.stone += 3;
        state.gathered += 3;
        burst(r.x, r.y, '#9aa0a8', 12);
        say('Rock broken — +3 stone.');
        event |= EVENT_PICKUP;
      }
    }
    return event;
  }

  function interact() {
    const p = state.player;
    let event = EVENT_NONE;
    const near = (list) => list.find((e) => !e.done && e.amount > 0 && dist(p.x, p.y, e.x, e.y) < PLAYER.gatherRange);
    const bush = near(state.bushes);
    if (bush) {
      bush.amount = 0;
      bush.regrow = 75;
      p.inv.berry += 2;
      state.gathered += 2;
      burst(bush.x, bush.y, '#d94f70', 8);
      say('Picked berries. (+2)');
      return EVENT_PICKUP;
    }
    const fiber = near(state.fibers);
    if (fiber) {
      fiber.amount = 0;
      fiber.done = true;
      p.inv.fiber += 2;
      state.gathered += 2;
      burst(fiber.x, fiber.y, '#c9d66b', 8);
      say('Gathered fiber. (+2)');
      return EVENT_PICKUP;
    }
    const shroom = near(state.mushrooms);
    if (shroom) {
      shroom.amount = 0;
      shroom.done = true;
      p.inv.mushroom += 1;
      state.gathered += 1;
      burst(shroom.x, shroom.y, '#e2574c', 6);
      say('Picked a mushroom. (+1)');
      return EVENT_PICKUP;
    }
    return event;
  }

  function spawnEnemy(kind) {
    const angle = state.rng.range(0, Math.PI * 2);
    const x = FIRE_POS.x + Math.cos(angle) * state.rng.range(420, 560);
    const y = FIRE_POS.y + Math.sin(angle) * state.rng.range(420, 560);
    const base = kind === 'alpha' ? ALPHA : kind === 'bat' ? BAT : WOLF;
    const list = kind === 'bat' ? state.bats : state.wolves;
    list.push({
      kind, x: Math.min(WORLD_W - 30, Math.max(30, x)), y: Math.min(WORLD_H - 30, Math.max(30, y)),
      hp: base.hp, radius: base.radius, speed: base.speed, damage: base.damage, meat: base.meat,
      flash: 0, biteCd: 0, flap: state.rng.range(0, 6.28), dead: false,
    });
  }

  function collideCircle(p, radius, ignoreWalls) {
    for (const t of state.trees) {
      if (t.done) continue;
      const d = dist(p.x, p.y, t.x, t.y);
      if (d < radius + 13 && d > 0.01) {
        const push = (radius + 13 - d);
        p.x += ((p.x - t.x) / d) * push;
        p.y += ((p.y - t.y) / d) * push;
      }
    }
    for (const r of state.rocks) {
      if (r.done) continue;
      const d = dist(p.x, p.y, r.x, r.y);
      if (d < radius + 15 && d > 0.01) {
        const push = (radius + 15 - d);
        p.x += ((p.x - r.x) / d) * push;
        p.y += ((p.y - r.y) / d) * push;
      }
    }
    if (!ignoreWalls) {
      for (const s of state.structures) {
        if (s.kind !== 'wall' || s.hp <= 0) continue;
        const d = dist(p.x, p.y, s.x, s.y);
        if (d < radius + 16 && d > 0.01) {
          const push = (radius + 16 - d);
          p.x += ((p.x - s.x) / d) * push;
          p.y += ((p.y - s.y) / d) * push;
        }
      }
    }
  }

  function step(dt, input) {
    if (state.over || state.won) return EVENT_NONE;
    const p = state.player;
    const prevPhase = phase();
    state.time += dt;
    const nowPhase = phase();
    let event = EVENT_NONE;

    // Day rollover and rain.
    if (state.time >= state.day * CYCLE_SECONDS) {
      state.day += 1;
      state.nightAnnounced = false;
      state.rain = state.rng.next() < 0.35;
      state.rainDay = state.day;
      if (state.day > WIN_NIGHTS) {
        state.won = true;
        return EVENT_WIN;
      }
      say(`Day ${state.day} — the fire still burns. Keep going.`);
    }
    if (nowPhase === 'night' && !state.nightAnnounced) {
      state.nightAnnounced = true;
      say('Night falls. The gloomwolves are coming — stay in the light!');
      event |= EVENT_HIT;
    }

    // Fire fuel.
    const fire = state.structures.find((s) => s.kind === 'fire');
    if (fire && fire.fuel > 0) {
      fire.fuel = Math.max(0, fire.fuel - (nowPhase === 'night' ? FIRE_FUEL_NIGHT : FIRE_FUEL_DAY) * dt);
      if (fire.fuel === 0) say('The campfire burned out! Stoke it with wood (F).');
    }

    // Player movement.
    const mv = input.move ?? { x: 0, y: 0 };
    p.moving = mv.x !== 0 || mv.y !== 0;
    if (p.moving) {
      p.x += mv.x * PLAYER.speed * dt;
      p.y += mv.y * PLAYER.speed * dt;
      p.face = Math.atan2(mv.y, mv.x);
      p.walkPhase += dt * 11;
    }
    clampToWorld(p, PLAYER.radius);
    collideCircle(p, PLAYER.radius, false);
    if (p.swingCd > 0) p.swingCd -= dt;
    if (p.swing > 0) p.swing -= dt;

    if (input.attack) event |= swing();
    if (input.interact) event |= interact();
    if (input.craft) event |= tryCraft(input.craft);
    if (input.eat) event |= eatBest();
    if (input.bandage) event |= useBandage();
    if (input.stoke) event |= stokeFire();
    if (input.toggleCraft !== undefined) state.showCraft = input.toggleCraft;

    // Needs.
    p.hunger = Math.max(0, p.hunger - HUNGER_DRAIN * dt);
    const inLight = nearestLight(p.x, p.y) <= 0;
    if (nowPhase === 'night') {
      if (inLight) p.warmth = Math.min(100, p.warmth + WARMTH_FIRE_RESTORE * dt);
      else p.warmth = Math.max(0, p.warmth - WARMTH_NIGHT_DRAIN * (state.rain ? WARMTH_RAIN_MULT : 1) * dt);
    } else {
      p.warmth = Math.min(100, p.warmth + 6 * dt);
    }
    if (p.hunger <= 0) p.hp -= STARVE_DPS * dt;
    if (p.warmth <= 0) p.hp -= FREEZE_DPS * dt;

    // Regrowing bushes.
    for (const b of state.bushes) {
      if (b.amount === 0 && b.regrow > 0) {
        b.regrow -= dt;
        if (b.regrow <= 0) b.amount = 2;
      }
    }

    // Night spawns.
    if (nowPhase === 'night') {
      state.spawnTimer -= dt;
      const cap = 2 + state.day;
      if (state.spawnTimer <= 0 && state.wolves.length < cap) {
        spawnEnemy(state.day >= 3 && state.rng.next() < 0.25 ? 'alpha' : 'wolf');
        state.spawnTimer = 8;
      }
      state.batTimer -= dt;
      if (state.day >= 2 && state.batTimer <= 0 && state.bats.length < 2 + state.day) {
        spawnEnemy('bat');
        state.batTimer = 11;
      }
    }

    // Enemies.
    const hurtPlayer = (e, dmg) => {
      if (e.biteCd > 0) return;
      e.biteCd = 1.0;
      p.hp -= dmg;
      burst(p.x, p.y, '#d94f4f', 8);
      event |= EVENT_HIT;
      if (p.hp <= 0) {
        p.hp = 0;
        state.over = true;
        event |= EVENT_OVER;
      }
    };
    for (const list of [state.wolves, state.bats]) {
      for (const e of list) {
        if (e.dead) continue;
        if (e.flash > 0) e.flash -= dt;
        if (e.biteCd > 0) e.biteCd -= dt;
        const d = dist(e.x, e.y, p.x, p.y);
        const dir = { x: (p.x - e.x) / (d || 1), y: (p.y - e.y) / (d || 1) };
        // Wolves chew through walls that block them; bats fly over.
        if (e.kind !== 'bat') {
          let blocked = false;
          for (const s of state.structures) {
            if (s.kind !== 'wall' || s.hp <= 0) continue;
            if (dist(e.x, e.y, s.x, s.y) < e.radius + 16) {
              blocked = true;
              s.hp -= dt * 2;
              if (s.hp <= 0) {
                say('A palisade was torn down!');
                burst(s.x, s.y, '#8a6a3f', 10);
              }
              break;
            }
          }
          if (blocked) continue;
        }
        e.x += dir.x * e.speed * dt;
        e.y += dir.y * e.speed * dt;
        if (e.kind === 'bat') e.flap += dt * 14;
        clampToWorld(e, e.radius);
        if (d < e.radius + PLAYER.radius + 2) hurtPlayer(e, e.damage);
        // Spike traps.
        for (const s of state.structures) {
          if (s.kind === 'trap' && !s.used && dist(e.x, e.y, s.x, s.y) < e.radius + 14) {
            s.used = true;
            e.hp -= 2;
            e.flash = 0.2;
            burst(e.x, e.y, '#d9d9d9', 8);
            if (e.hp <= 0) {
              e.dead = true;
              state.kills += 1;
              if (e.meat > 0) {
                p.inv.meat += e.meat;
                say(`Trap caught a wolf — +${e.meat} raw meat.`);
              }
              event |= EVENT_PICKUP;
            }
          }
        }
      }
    }
    state.wolves = state.wolves.filter((e) => !e.dead);
    state.bats = state.bats.filter((e) => !e.dead);
    state.structures = state.structures.filter((s) => !(s.kind === 'trap' && s.used) && !(s.kind === 'wall' && s.hp <= 0));

    // Particles.
    for (const pt of state.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 160 * dt;
      pt.life -= dt;
    }
    state.particles = state.particles.filter((pt) => pt.life > 0);

    // Shakes decay.
    for (const t of state.trees) if (t.shake > 0) t.shake -= dt;
    for (const r of state.rocks) if (r.shake > 0) r.shake -= dt;

    return event;
  }

  function score() {
    return (state.day - 1) * 100 + state.kills * 10 + state.crafted * 5 + state.gathered;
  }

  reset();
  return {
    state,
    reset,
    step,
    phase,
    timeOfDay,
    nightFactor,
    score,
    craftList,
    canAfford,
    nearestLight,
    say,
  };
}
