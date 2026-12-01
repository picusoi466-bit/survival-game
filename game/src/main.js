// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens: title,
// play, paused, game over and win.
//
// ?seed=N fixes the forest. ?shot=title|day|night|base (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, EVENT_CHOP, EVENT_CRAFT, EVENT_HIT, EVENT_OVER, EVENT_PICKUP, EVENT_WIN, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION_ATTACK, ACTION_BANDAGE, ACTION_CONFIRM, ACTION_CRAFT_MENU, ACTION_EAT, ACTION_INTERACT, ACTION_PAUSE, ACTION_STOKE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function craftInfo() {
  return world.craftList().map((c) => ({
    ...c,
    afford: world.canAfford(c.cost),
    text: Object.entries(c.cost).map(([k, v]) => `${v} ${k}`).join(' · '),
  }));
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, readBest(), craftInfo());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const audioUnlocked = () => audio.unlock();
  window.addEventListener('pointerdown', audioUnlocked, { once: true });
  window.addEventListener('keydown', audioUnlocked, { once: true });
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let showCraft = false;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    showCraft = false;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Gather wood and stone before dark.');
  }

  function endGame(won) {
    const nights = world.state.day - 1;
    if (nights > best) {
      best = nights;
      saveBest(best);
    }
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (won) audio.win();
    else audio.lose();
    announce(won ? `You survived ${nights} nights!` : `Game over. You survived ${nights} nights. Best ${best}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_CHOP) {
      const lastMsg = world.state.messages[world.state.messages.length - 1];
      if (lastMsg && lastMsg.text.includes('Tree')) audio.chop();
      else if (lastMsg && lastMsg.text.includes('Rock')) audio.mine();
      else audio.chop();
    }
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_CRAFT) audio.craft();
    if (events & EVENT_HIT) audio.hurt();
  }

  function stepGame(direction, actions, craft, click) {
    const p = world.state.player;
    const inputState = {
      move: direction,
      attack: Boolean(actions & ACTION_ATTACK) || (click && screen === SCREEN_PLAY && !showCraft),
      interact: Boolean(actions & ACTION_INTERACT),
      craft: craft || 0,
      eat: Boolean(actions & ACTION_EAT),
      bandage: Boolean(actions & ACTION_BANDAGE),
      stoke: Boolean(actions & ACTION_STOKE),
      toggleCraft: undefined,
    };
    // Clicking aims the swing at the mouse (mouse is already in canvas pixels).
    if (inputState.attack && click) {
      const camX = Math.min(Math.max(p.x - 640, 0), 1700 - 1280);
      const camY = Math.min(Math.max(p.y - 400, 0), 1250 - 800);
      p.face = Math.atan2(click.y + camY - p.y, click.x + camX - p.x);
    }
    const events = world.step(STEP, inputState);
    handleEvents(events);
    if (events & EVENT_OVER) endGame(false);
    else if (events & EVENT_WIN) endGame(true);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const { actions, craft, click, mouse } = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      startGame();
      return;
    }
    if (actions & ACTION_CRAFT_MENU && screen === SCREEN_PLAY) {
      showCraft = !showCraft;
      world.state.showCraft = showCraft;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen === SCREEN_TITLE) {
      // The world lives behind the title; restart it if the idle survivor starves.
      if (world.state.over || world.state.won) world.reset();
      else world.step(STEP, { move: { x: 0, y: 0 } });
    } else if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        stepGame(input.direction(), actions, craft, click ? mouse : null);
        accumulator -= STEP;
        if (screen !== SCREEN_PLAY) break;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, craftInfo());
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Cinderwood. Press Enter to play.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
