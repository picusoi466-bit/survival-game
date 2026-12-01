// The screenshot scenes behind ?shot=title|day|night|base. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered by
// a simple autopilot (gather by day, fight by the fire at night, craft when it
// can), so the frame is what a real game looks like and the same seed always
// gives the same frame.
import { CYCLE_SECONDS, DAY_SECONDS, PLAYER, STEP } from './config.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE = STEP;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Where the autopilot wants to go and do, from the world as it stands. When
 * `passive` is true it holds by the fire and only swings at what is already
 * on top of it — the night scene's stance, so the wolves stay visible. */
function autopilot(world, passive) {
  const s = world.state;
  const p = s.player;
  const input = { move: { x: 0, y: 0 }, attack: false, interact: false, craft: 0, eat: false, bandage: false, stoke: false };
  const fire = s.structures.find((st) => st.kind === 'fire');
  const fireDist = fire ? dist(p.x, p.y, fire.x, fire.y) : 9999;
  const range = p.hasSpear ? PLAYER.spearRange : PLAYER.axeRange;

  const go = (x, y) => {
    const d = dist(p.x, p.y, x, y);
    if (d < 4) return { x: 0, y: 0 };
    return { x: (x - p.x) / d, y: (y - p.y) / d };
  };

  // Eat and heal before anything else.
  if (p.hunger < 80 && (p.inv.cooked > 0 || p.inv.berry > 0 || p.inv.mushroom > 0 || p.inv.meat > 0)) input.eat = true;
  if (p.hp < 60 && p.inv.bandage > 0) input.bandage = true;

  // A threat close by: walk at it and swing.
  let threat = null;
  let threatDist = Infinity;
  for (const e of [...s.wolves, ...s.bats]) {
    const d = dist(p.x, p.y, e.x, e.y);
    if (d < threatDist) {
      threatDist = d;
      threat = e;
    }
  }
  if (threat && threatDist < (passive ? 70 : 260)) {
    if (passive) {
      if (threatDist < range) {
        input.attack = true;
        p.face = Math.atan2(threat.y - p.y, threat.x - p.x);
      }
      return input;
    }
    input.move = go(threat.x, threat.y);
    if (threatDist < range) {
      input.attack = true;
      p.face = Math.atan2(threat.y - p.y, threat.x - p.x);
    }
    return input;
  }
  if (passive) {
    if (fire && fireDist > 70) {
      input.move = go(fire.x, fire.y);
      return input;
    }
    if (fire && fire.fuel < 35 && p.inv.wood >= 1) input.stoke = true;
    return input;
  }

  // Cold or a dying fire: get to the fire, then feed it.
  if (world.phase() === 'night' && p.warmth < 50 && fireDist > 90) {
    input.move = go(fire.x, fire.y);
    return input;
  }
  if (fire && fire.fuel < 35 && p.inv.wood >= 1) {
    if (fireDist > 80) {
      input.move = go(fire.x, fire.y);
      return input;
    }
    input.stoke = true;
    return input;
  }

  // Craft when the pantry allows and nothing is chasing us.
  const walls = s.structures.filter((st) => st.kind === 'wall').length;
  const torches = s.structures.filter((st) => st.kind === 'torch').length;
  const traps = s.structures.filter((st) => st.kind === 'trap').length;
  if (p.inv.meat > 0 && fireDist < 100) {
    input.craft = 6;
    return input;
  }
  if (!p.hasSpear && p.inv.wood >= 3 && p.inv.stone >= 2) {
    input.craft = 2;
    return input;
  }
  if (walls < 4 && p.inv.wood >= 5) {
    input.craft = 3;
    return input;
  }
  if (torches < 3 && p.inv.wood >= 2 && p.inv.fiber >= 1) {
    input.craft = 1;
    return input;
  }
  if (p.inv.fiber >= 2 && p.inv.berry >= 1 && p.inv.bandage < 2) {
    input.craft = 5;
    return input;
  }
  if (traps < 2 && p.inv.wood >= 3 && p.inv.stone >= 2) {
    input.craft = 4;
    return input;
  }

  // Day work: the nearest thing worth gathering.
  let target = null;
  let targetKind = '';
  let best = Infinity;
  const consider = (list, kind) => {
    for (const e of list) {
      if (e.done || e.amount === 0) continue;
      const d = dist(p.x, p.y, e.x, e.y);
      if (d < best) {
        best = d;
        target = e;
        targetKind = kind;
      }
    }
  };
  consider(s.trees, 'chop');
  consider(s.rocks, 'mine');
  consider(s.bushes, 'pick');
  consider(s.fibers, 'pick');
  consider(s.mushrooms, 'pick');
  if (target) {
    if (targetKind === 'chop' || targetKind === 'mine') {
      if (best < range) {
        input.attack = true;
        p.face = Math.atan2(target.y - p.y, target.x - p.x);
      } else {
        input.move = go(target.x, target.y);
      }
    } else if (best < PLAYER.gatherRange) {
      input.interact = true;
    } else {
      input.move = go(target.x, target.y);
    }
    return input;
  }

  // Nothing left nearby: drift back to the fire and wait for night.
  if (fireDist > 60) input.move = go(fire.x, fire.y);
  return input;
}

function simulate(world, seconds, passive) {
  const steps = Math.round(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    if (world.state.over || world.state.won) break;
    world.step(SAMPLE, autopilot(world, passive));
  }
}

/**
 * Set `world` to the named scene (title, day, night or base; any other name is
 * title) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'day') {
    simulate(world, 46);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'night') {
    // Day of gathering, then the first night: the survivor holds by the fire
    // while the first wolves close in through the firelight.
    simulate(world, DAY_SECONDS);
    simulate(world, 13, true);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'base') {
    // Play until day 3 in daylight, with the crafting panel open.
    let guard = 0;
    while (guard < 420) {
      simulate(world, 10);
      guard += 10;
      if (world.state.day >= 3 && world.phase() === 'day' && world.timeOfDay() > 12 && world.timeOfDay() < 55) break;
      if (world.state.over || world.state.won) break;
    }
    // Walk home so the camera frames the camp: fire, palisade ring, torches.
    const fire = world.state.structures.find((st) => st.kind === 'fire');
    if (fire && !world.state.over && !world.state.won) {
      for (let i = 0; i < Math.round(9 / SAMPLE); i += 1) {
        const p = world.state.player;
        const d = Math.hypot(fire.x - p.x, fire.y - p.y);
        const move = d < 50 ? { x: 0, y: 0 } : { x: (fire.x - p.x) / d, y: (fire.y - p.y) / d };
        world.step(SAMPLE, { move, attack: false, interact: false, craft: 0, eat: false, bandage: false, stoke: false });
      }
    }
    world.state.showCraft = true;
    return { screen: SCREEN_PLAY };
  }
  // The title is a calm morning: the world idles, nothing is gathered.
  const idle = { move: { x: 0, y: 0 }, attack: false, interact: false, craft: 0, eat: false, bandage: false, stoke: false };
  for (let i = 0; i < Math.round(6 / SAMPLE); i += 1) world.step(SAMPLE, idle);
  return { screen: SCREEN_TITLE };
}
