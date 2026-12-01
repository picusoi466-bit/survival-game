// Emberfall Vale — the game loop: state, timing, input, sound.
// One clear job: own the game object, step it forward each frame, and wire
// the keyboard/mouse to the player's actions. The world, the creatures and
// the drawing live in their own files.
import { CONFIG } from './config.js';
import { createWorld, advanceTime, isNight, campfires } from './world.js';
import { createPlayer, movePlayer, drainNeeds, hurtPlayer, eatBerry, updateGathering, tickPlayerTimers } from './player.js';
import { spawnNightWolves, spawnDayAnimals, updateCreature, swingAt, separateCreatures } from './creatures.js';
import { craft, canAfford } from './crafting.js';
import { createInput, moveVector, wasPressed, endFrame } from './input.js';
import { createRenderer, render } from './render.js';
import { setupShot } from './shots.js';
import { createRng } from './random.js';

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const input = createInput(canvas);

// --- Sound: tiny WebAudio synth, no audio files. ---------------------------
let audioCtx = null;
function ensureAudio() {
  if (!audioCtx) {
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      audioCtx = null;
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
}
function beep(freq, dur, type = 'sine', vol = 0.12, slideTo = null) {
  if (!audioCtx || game.muted) return;
  const t0 = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}
const sfx = {
  chop() { beep(180, 0.08, 'square', 0.08, 90); },
  pickup() { beep(620, 0.09, 'sine', 0.1); setTimeout(() => beep(880, 0.12, 'sine', 0.1), 70); },
  craft() { beep(440, 0.1, 'triangle', 0.12); setTimeout(() => beep(660, 0.12, 'triangle', 0.12), 90); },
  hurt() { beep(140, 0.25, 'sawtooth', 0.14, 70); },
  eat() { beep(520, 0.1, 'sine', 0.1, 760); },
  howl() { beep(420, 0.9, 'sine', 0.06, 780); setTimeout(() => beep(520, 0.7, 'sine', 0.05, 300), 500); },
  swing() { beep(300, 0.08, 'triangle', 0.06, 180); },
  death() { beep(220, 0.5, 'sawtooth', 0.12, 55); },
};

// --- Game state ------------------------------------------------------------
function newGame(seed) {
  const world = createWorld(seed);
  const player = createPlayer(CONFIG.WORLD_W / 2, CONFIG.WORLD_H / 2);
  return {
    seed,
    world,
    player,
    creatures: spawnDayAnimals(world, createRng(seed + 101)),
    mode: 'title', // title | playing | paused | over
    score: 0,
    selectedSlot: 0,
    craftOpen: false,
    message: '',
    messageTime: 0,
    muted: false,
    rng: createRng(seed * 31 + 7),
    nightSpawnedDay: 0,
    shot: null,
    shotTicksLeft: 0,
    shotStep: null,
    shotCaption: '',
    frozen: false,
    frozenTime: null,
    time: 0,
  };
}

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? '1') || 1;
const shotName = params.get('shot');
let game = newGame(seed);

if (shotName) {
  const shot = setupShot(game, shotName, seed);
  game.shotTicksLeft = shot.ticks;
  game.shotStep = shot.step;
}

function showMessage(text, seconds = 3) {
  game.message = text;
  game.messageTime = seconds;
}

function computeScore() {
  const { player, world } = game;
  return (world.day - 1) * 100 + player.gathered * 2 + player.kills * 25 + player.crafted * 15;
}

function startNight() {
  const wolves = spawnNightWolves(game.world, game.player, game.rng, CONFIG.WOLVES_PER_NIGHT);
  game.creatures.push(...wolves);
  game.nightSpawnedDay = game.world.day;
  showMessage('🌙 Night falls — wolves hunt! Stay by the fire.', 4);
  sfx.howl();
}

function startDay() {
  showMessage(`☀ Day ${game.world.day} — gather before dark.`, 3);
}

function doAttack() {
  const { player } = game;
  if (!player.alive || player.swingCooldown > 0) return;
  player.swing = 1;
  player.swingCooldown = player.hasSpear ? CONFIG.SPEAR_COOLDOWN : CONFIG.PUNCH_COOLDOWN;
  sfx.swing();
  const hit = swingAt(player, game.creatures);
  if (hit.length > 0) {
    sfx.chop();
    for (const c of hit) {
      if (c.health <= 0) {
        player.kills += 1;
        showMessage(c.kind === 'wolf' ? '🐺 Wolf driven off!' : '🐗 Boar driven off!', 2);
      }
    }
  }
}

// One fixed step of play. `dt` is seconds; input comes from the keyboard /
// mouse, or from the shot autopilot while a screenshot scene runs.
function update(dt) {
  const { player, world } = game;
  // Screenshot scenes run on a fixed clock: every tick is exactly 1/60 s,
  // so the same seed always freezes the same frame whatever the real
  // frame rate was.
  if (game.shotStep) dt = 1 / 60;
  game.time += dt;
  if (game.messageTime > 0) {
    game.messageTime -= dt;
    if (game.messageTime <= 0) game.message = '';
  }
  if (game.mode !== 'playing' || !player.alive) {
    endFrame(input);
    return;
  }

  // --- shot autopilot ------------------------------------------------------
  if (game.shotStep) {
    game.shotStep(game, dt);
    game.shotTicksLeft -= 1;
    if (game.shotTicksLeft <= 0) {
      game.frozen = true;
      game.frozenTime = world.elapsed;
      game.shotStep = null;
    }
  } else {
    // --- live input --------------------------------------------------------
    const mv = moveVector(input);
    movePlayer(player, mv.x, mv.y, dt);
    if (input.mouse.down || input.gatherHeld) {
      // Face the mouse while gathering or attacking.
      const rect = canvas.getBoundingClientRect();
      const mx = input.mouse.x - rect.width / 2;
      const my = input.mouse.y - rect.height / 2;
      if (Math.hypot(mx, my) > 30) player.facing = Math.atan2(my, mx);
    }
    const gathered = updateGathering(player, world, input.gatherHeld || input.mouse.down, dt);
    if (gathered) {
      sfx.pickup();
      showMessage(`+${Object.entries(gathered.yields).map(([k, v]) => `${v} ${k}`).join(', ')}`, 1.6);
    }
    if (input.mouse.clicked) doAttack();
    if (wasPressed(input, 'Space')) doAttack();
    if (wasPressed(input, 'KeyQ')) {
      if (eatBerry(player)) {
        sfx.eat();
        showMessage('🍖 Ate berries (+26 hunger).', 1.6);
      } else showMessage('No berries to eat — gather from bushes.', 2);
    }
    if (wasPressed(input, 'KeyC')) game.craftOpen = !game.craftOpen;
    if (game.craftOpen) {
      for (const [key, recipe] of Object.entries(CONFIG.RECIPES)) {
        if (wasPressed(input, `Digit${recipe.key}`)) {
          const result = craft(player, world, key);
          showMessage(result.message, 2.5);
          if (result.ok) sfx.craft();
        }
      }
    }
    if (wasPressed(input, 'KeyM')) {
      game.muted = !game.muted;
      showMessage(game.muted ? '🔇 Sound off.' : '🔊 Sound on.', 1.5);
    }
    if (wasPressed(input, 'KeyP') || wasPressed(input, 'Escape')) {
      game.mode = 'paused';
    }
    // Hotbar selection 1-5 (only when the craft menu is closed).
    if (!game.craftOpen) {
      for (let i = 0; i < 5; i++) {
        if (wasPressed(input, `Digit${i + 1}`)) game.selectedSlot = i;
      }
    }
  }

  // --- needs, clock, creatures ---------------------------------------------
  const died = drainNeeds(player, dt);
  if (died) {
    game.mode = 'over';
    sfx.death();
  }
  const newDay = advanceTime(world, dt);
  if (newDay) startDay();
  if (isNight(world) && game.nightSpawnedDay !== world.day) startNight();

  const events = [];
  for (const c of game.creatures) {
    updateCreature(c, dt, { player, world, isNight: isNight(world) }, game.rng, events);
  }
  separateCreatures(game.creatures);
  for (const e of events) {
    if (e.type === 'bite') {
      hurtPlayer(player, e.damage);
      sfx.hurt();
      showMessage(e.from.kind === 'wolf' ? '🐺 A wolf bites you! (-9 health)' : '🐗 The boar charges you! (-7 health)', 2);
      if (!player.alive) {
        game.mode = 'over';
        sfx.death();
      }
    }
  }
  game.creatures = game.creatures.filter((c) => c.health > 0);
  // Campfires burn down slowly at night; a spent fire goes dark.
  for (const s of world.structures) {
    if (s.kind === 'campfire' && s.lit) {
      s.flicker = Math.sin(game.time * 9 + s.x) * 0.1;
    }
  }
  tickPlayerTimers(player, dt);
  game.score = computeScore();
  endFrame(input);
}

// --- Frame loop ------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!game.frozen) update(dt);
  render(renderer, game);
  requestAnimationFrame(frame);
}

// --- Mode keys (title / pause / game over) ---------------------------------
window.addEventListener('keydown', (e) => {
  ensureAudio();
  if (game.mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
    game.mode = 'playing';
    showMessage('☀ Day 1 — gather wood, stone and berries before dark.', 4);
  } else if (game.mode === 'paused' && (e.code === 'KeyP' || e.code === 'Escape' || e.code === 'Enter')) {
    game.mode = 'playing';
  } else if (game.mode === 'over' && e.code === 'KeyR') {
    game = newGame(seed);
    game.mode = 'playing';
  }
});
canvas.addEventListener('mousedown', () => {
  ensureAudio();
  if (game.mode === 'title') {
    game.mode = 'playing';
    showMessage('☀ Day 1 — gather wood, stone and berries before dark.', 4);
  } else if (game.mode === 'paused') {
    game.mode = 'playing';
  }
});

requestAnimationFrame(frame);

// Debug hook for local play-testing only: lets a test script read the live
// game state (mode, inventory, creatures, frozen flag). Never used by the game.
window.__emberfall = { get game() { return game; } };
