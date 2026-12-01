// Emberfall Vale — rendering: the canvas, the HUD and the screens.
// One clear job: draw the world the way it looks (day light, night dark
// with campfire glow), the health/hunger bars, the hotbar, the crafting
// menu, and the title / pause / game-over screens. No game logic here.
import { CONFIG, HOTBAR } from './config.js';
import { darknessAt, timeLabel, campfires, groundShade } from './world.js';

const TAU = Math.PI * 2;

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mixColor(c1, c2, t) {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
  ];
}

function css(rgb, a = 1) {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
}

const GRASS_DAY = [93, 155, 74];
const GRASS_DUSK = [74, 107, 63];
const GRASS_NIGHT = [26, 42, 32];

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  const lightCtx = lightCanvas.getContext('2d');
  return { canvas, ctx, lightCanvas, lightCtx };
}

function resize(renderer) {
  const { canvas, lightCanvas } = renderer;
  const w = canvas.clientWidth || CONFIG.VIEW_W;
  const h = canvas.clientHeight || CONFIG.VIEW_H;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
    lightCanvas.width = w;
    lightCanvas.height = h;
  }
  return { w, h };
}

// Camera follows the player, clamped to the world edge.
export function cameraFor(player, w, h) {
  return {
    x: Math.max(0, Math.min(CONFIG.WORLD_W - w, player.x - w / 2)),
    y: Math.max(0, Math.min(CONFIG.WORLD_H - h, player.y - h / 2)),
  };
}

export function render(renderer, game) {
  const { ctx, lightCanvas, lightCtx } = renderer;
  const { w, h } = resize(renderer);
  const { world, player, creatures } = game;
  const dark = darknessAt(world);
  const cam = cameraFor(player, w, h);
  const t = game.frozenTime ?? world.elapsed;

  // --- ground ---
  const grass = mixColor(mixColor(GRASS_DAY, GRASS_DUSK, Math.min(1, dark * 1.4)), GRASS_NIGHT, Math.max(0, dark - 0.4) * 1.6);
  ctx.fillStyle = css(grass);
  ctx.fillRect(0, 0, w, h);

  // Grass patches: seeded texture so the ground is never flat.
  const cell = 90;
  const x0 = Math.floor(cam.x / cell);
  const y0 = Math.floor(cam.y / cell);
  for (let gx = x0; gx <= x0 + w / cell + 1; gx++) {
    for (let gy = y0; gy <= y0 + h / cell + 1; gy++) {
      const s = groundShade(world, gx * cell + 45, gy * cell + 45);
      if (s < 0.32) continue;
      const shade = s > 0.72 ? [70, 128, 56] : [104, 168, 82];
      const mixed = mixColor(shade, GRASS_NIGHT, Math.min(1, dark * 1.2));
      ctx.fillStyle = css(mixed, 0.5);
      ctx.beginPath();
      ctx.ellipse(gx * cell + 45 - cam.x, gy * cell + 45 - cam.y, 52, 34, 0, 0, TAU);
      ctx.fill();
    }
  }

  // Pond.
  drawPond(ctx, world, cam, dark);

  // Decor, resources, structures, creatures, player — sorted by y so nearer
  // things draw over farther ones.
  const drawables = [];
  for (const d of world.decor) drawables.push({ y: d.y, draw: () => drawDecor(ctx, d, cam, dark) });
  for (const r of world.resources) drawables.push({ y: r.y, draw: () => drawResource(ctx, r, cam, dark, t) });
  for (const s of world.structures) drawables.push({ y: s.y, draw: () => drawStructure(ctx, s, cam, dark, t) });
  for (const c of creatures) drawables.push({ y: c.y, draw: () => drawCreature(ctx, c, cam, dark, t) });
  drawables.push({ y: player.y, draw: () => drawPlayer(ctx, player, cam, dark, t) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();

  // Gathering progress ring above the resource being worked.
  if (player.gathering && player.gatherProgress > 0) {
    const sx = player.gathering.x - cam.x;
    const sy = player.gathering.y - cam.y - 46;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(sx - 26, sy - 8, 52, 10);
    ctx.fillStyle = '#ffd54f';
    ctx.fillRect(sx - 24, sy - 6, 48 * player.gatherProgress, 6);
  }

  // --- night lighting: darkness with holes cut where the light is ---
  if (dark > 0.03) {
    lightCtx.clearRect(0, 0, w, h);
    lightCtx.fillStyle = `rgba(8,12,34,${Math.min(0.78, dark * 0.85)})`;
    lightCtx.fillRect(0, 0, w, h);
    lightCtx.globalCompositeOperation = 'destination-out';
    const cut = (x, y, r) => {
      const g = lightCtx.createRadialGradient(x, y, r * 0.15, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.75)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lightCtx.fillStyle = g;
      lightCtx.beginPath();
      lightCtx.arc(x, y, r, 0, TAU);
      lightCtx.fill();
    };
    cut(player.x - cam.x, player.y - cam.y, player.hasTorch ? 260 : 170);
    for (const f of campfires(world)) {
      const flick = 1 + Math.sin(t * 7 + f.x) * 0.06;
      cut(f.x - cam.x, f.y - cam.y, 330 * flick);
    }
    lightCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(lightCanvas, 0, 0);
  }

  // --- HUD ---
  drawHud(ctx, game, w, h, dark);
  if (game.craftOpen) drawCraftMenu(ctx, game, w, h);
  if (game.message) drawToast(ctx, game, w);
  if (player.hurtFlash > 0) {
    ctx.fillStyle = `rgba(200,30,20,${Math.min(0.35, player.hurtFlash * 0.5)})`;
    ctx.fillRect(0, 0, w, h);
  }

  if (game.mode === 'title') drawTitle(ctx, game, w, h);
  if (game.mode === 'paused') drawPause(ctx, w, h);
  if (game.mode === 'over') drawGameOver(ctx, game, w, h);
  if (game.shotCaption) drawShotCaption(ctx, game.shotCaption, w, h);
}

function drawPond(ctx, world, cam, dark) {
  const { pond } = world;
  const water = mixColor([63, 127, 168], [22, 50, 74], dark);
  ctx.fillStyle = css(water);
  ctx.beginPath();
  ctx.ellipse(pond.x - cam.x, pond.y - cam.y, pond.rx, pond.ry, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = css(mixColor([140, 190, 220], [40, 70, 100], dark), 0.8);
  ctx.lineWidth = 3;
  ctx.stroke();
  // Sand rim.
  ctx.strokeStyle = css(mixColor([190, 165, 110], [70, 62, 44], dark), 0.7);
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(pond.x - cam.x, pond.y - cam.y, pond.rx + 5, pond.ry + 5, 0, 0, TAU);
  ctx.stroke();
}

function drawDecor(ctx, d, cam, dark) {
  const x = d.x - cam.x;
  const y = d.y - cam.y;
  if (d.kind === 'flower') {
    const cols = ['#e86a8a', '#f2c14e', '#e8e8e8', '#b388eb'];
    ctx.fillStyle = css(mixColor([232, 106, 138], [40, 30, 50], dark * 0.8));
    ctx.fillStyle = cols[Math.floor(d.hue * cols.length) % cols.length];
    ctx.beginPath();
    ctx.arc(x, y, 4 * d.size, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath();
    ctx.arc(x, y, 1.8 * d.size, 0, TAU);
    ctx.fill();
  } else if (d.kind === 'tuft') {
    ctx.strokeStyle = css(mixColor([70, 130, 55], [24, 38, 30], dark), 0.9);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 5, y);
    ctx.lineTo(x - 7, y - 9 * d.size);
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 11 * d.size);
    ctx.moveTo(x + 5, y);
    ctx.lineTo(x + 7, y - 9 * d.size);
    ctx.stroke();
  } else {
    ctx.fillStyle = css(mixColor([150, 150, 145], [50, 52, 50], dark), 0.9);
    ctx.beginPath();
    ctx.ellipse(x, y, 5 * d.size, 3.5 * d.size, 0, 0, TAU);
    ctx.fill();
  }
}

function drawResource(ctx, r, cam, dark, t) {
  const x = r.x - cam.x;
  const y = r.y - cam.y;
  const sway = Math.sin(t * 1.4 + r.wobble) * 0.03;
  const dim = (rgb) => css(mixColor(rgb, [20, 30, 25], Math.min(1, dark * 0.85)));
  if (r.kind === 'tree') {
    ctx.fillStyle = dim([122, 84, 44]);
    ctx.fillRect(x - 5, y - 6, 10, 26);
    ctx.fillStyle = dim([46, 110, 58]);
    ctx.beginPath();
    ctx.arc(x - 16, y - 18, 20 * r.size, 0, TAU);
    ctx.arc(x + 16, y - 18, 20 * r.size, 0, TAU);
    ctx.arc(x, y - 38, 24 * r.size, 0, TAU);
    ctx.fill();
    ctx.fillStyle = dim([64, 138, 72]);
    ctx.beginPath();
    ctx.arc(x - 10, y - 30 + sway * 20, 15 * r.size, 0, TAU);
    ctx.arc(x + 10, y - 32, 15 * r.size, 0, TAU);
    ctx.fill();
  } else if (r.kind === 'rock') {
    ctx.fillStyle = dim([140, 144, 150]);
    ctx.beginPath();
    ctx.moveTo(x - 24, y + 8);
    ctx.lineTo(x - 14, y - 20);
    ctx.lineTo(x + 10, y - 24);
    ctx.lineTo(x + 26, y + 4);
    ctx.lineTo(x + 12, y + 12);
    ctx.lineTo(x - 12, y + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = dim([175, 180, 186]);
    ctx.beginPath();
    ctx.moveTo(x - 14, y - 20);
    ctx.lineTo(x + 10, y - 24);
    ctx.lineTo(x + 4, y - 8);
    ctx.lineTo(x - 8, y - 8);
    ctx.closePath();
    ctx.fill();
  } else if (r.kind === 'bush') {
    ctx.fillStyle = dim([52, 122, 62]);
    ctx.beginPath();
    ctx.arc(x - 14, y - 4, 15 * r.size, 0, TAU);
    ctx.arc(x + 14, y - 4, 15 * r.size, 0, TAU);
    ctx.arc(x, y - 14, 18 * r.size, 0, TAU);
    ctx.fill();
    ctx.fillStyle = dim([214, 48, 49]);
    for (let i = 0; i < 5; i++) {
      const a = r.wobble + (i * TAU) / 5;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 13, y - 8 + Math.sin(a) * 8, 4, 0, TAU);
      ctx.fill();
    }
  } else {
    // fibre / flax: tall green blades with blue buds
    ctx.strokeStyle = dim([96, 170, 66]);
    ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * 7, y + 6);
      ctx.quadraticCurveTo(x + i * 8 + sway * 60, y - 16, x + i * 9, y - 26);
      ctx.stroke();
    }
    ctx.fillStyle = dim([90, 140, 220]);
    ctx.beginPath();
    ctx.arc(x - 8, y - 24, 3.5, 0, TAU);
    ctx.arc(x + 8, y - 26, 3.5, 0, TAU);
    ctx.fill();
  }
  // Hits left: small ticks under a worked resource.
  if (r.hits < r.maxHits) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x - 16, y + 16, 32, 5);
    ctx.fillStyle = '#ffd54f';
    ctx.fillRect(x - 15, y + 17, 30 * (r.hits / r.maxHits), 3);
  }
}

function drawStructure(ctx, s, cam, dark, t) {
  const x = s.x - cam.x;
  const y = s.y - cam.y;
  const dim = (rgb) => css(mixColor(rgb, [20, 30, 25], Math.min(1, dark * 0.85)));
  if (s.kind === 'campfire') {
    // Stone ring.
    ctx.fillStyle = dim([140, 144, 150]);
    for (let i = 0; i < 7; i++) {
      const a = (i * TAU) / 7;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 22, y + Math.sin(a) * 14, 6, 0, TAU);
      ctx.fill();
    }
    // Logs.
    ctx.strokeStyle = dim([110, 72, 38]);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x - 14, y + 6);
    ctx.lineTo(x + 14, y - 4);
    ctx.moveTo(x + 14, y + 6);
    ctx.lineTo(x - 14, y - 4);
    ctx.stroke();
    // Flame: three flickering tongues.
    const fl = Math.sin(t * 9 + s.x) * 3;
    const flame = (r, col) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(x - r, y - 2);
      ctx.quadraticCurveTo(x - r * 0.7, y - r * 1.6 + fl, x, y - r * 2.1 + fl);
      ctx.quadraticCurveTo(x + r * 0.7, y - r * 1.6 + fl, x + r, y - 2);
      ctx.closePath();
      ctx.fill();
    };
    flame(23, 'rgba(255,120,20,0.9)');
    flame(15, 'rgba(255,190,60,0.95)');
    flame(8, 'rgba(255,240,160,0.95)');
    // Warm glow on the ground.
    const g = ctx.createRadialGradient(x, y, 4, x, y, 95);
    g.addColorStop(0, 'rgba(255,170,60,0.28)');
    g.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, 95, 0, TAU);
    ctx.fill();
  } else {
    // Palisade wall: three upright logs.
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(s.angle);
    ctx.fillStyle = dim([122, 84, 44]);
    for (let i = -1; i <= 1; i++) {
      ctx.fillRect(i * 16 - 7, -22, 14, 44);
      ctx.beginPath();
      ctx.moveTo(i * 16 - 7, -22);
      ctx.lineTo(i * 16, -32);
      ctx.lineTo(i * 16 + 7, -22);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawCreature(ctx, c, cam, dark, t) {
  const x = c.x - cam.x;
  const y = c.y - cam.y;
  const dim = (rgb) => css(mixColor(rgb, [18, 26, 22], Math.min(1, dark * 0.8)));
  const bob = Math.sin(c.walkPhase) * 2;
  ctx.save();
  ctx.translate(x, y + bob * 0.4);
  ctx.rotate(c.facing);
  if (c.kind === 'wolf') {
    // Wolves stay readable at night: a lighter coat than the dark ground.
    const coat = dark > 0.4 ? [148, 152, 164] : [96, 100, 110];
    ctx.fillStyle = css(mixColor(coat, [18, 26, 22], Math.min(1, dark * 0.45)));
    ctx.beginPath();
    ctx.ellipse(0, 0, 24, 13, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-22, -6);
    ctx.lineTo(-34, -12);
    ctx.lineTo(-32, 2);
    ctx.closePath();
    ctx.fill();
    // Head.
    ctx.beginPath();
    ctx.arc(20, 0, 11, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(14, -9);
    ctx.lineTo(18, -18);
    ctx.lineTo(23, -9);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(24, -8);
    ctx.lineTo(28, -17);
    ctx.lineTo(32, -8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = dim([60, 62, 70]);
    ctx.beginPath();
    ctx.moveTo(28, -4);
    ctx.lineTo(38, 0);
    ctx.lineTo(28, 5);
    ctx.closePath();
    ctx.fill();
    // Eyes glow at night, with a halo so the pack reads in the dark.
    if (dark > 0.4) {
      const halo = ctx.createRadialGradient(24, 0, 1, 24, 0, 16);
      halo.addColorStop(0, 'rgba(255,224,102,0.5)');
      halo.addColorStop(1, 'rgba(255,224,102,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(24, 0, 16, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = dark > 0.4 ? '#ffe066' : '#222';
    ctx.beginPath();
    ctx.arc(24, -4, dark > 0.4 ? 3.2 : 2.2, 0, TAU);
    ctx.arc(24, 4, dark > 0.4 ? 3.2 : 2.2, 0, TAU);
    ctx.fill();
  } else if (c.kind === 'boar') {
    ctx.fillStyle = dim([110, 78, 52]);
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 16, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(24, 0, 12, 0, TAU);
    ctx.fill();
    ctx.fillStyle = dim([240, 235, 220]);
    ctx.beginPath();
    ctx.moveTo(30, -6);
    ctx.lineTo(38, -10);
    ctx.lineTo(36, -3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1c1c1c';
    ctx.beginPath();
    ctx.arc(28, -4, 2.4, 0, TAU);
    ctx.arc(28, 4, 2.4, 0, TAU);
    ctx.fill();
    // Bristle ridge.
    ctx.strokeStyle = dim([70, 48, 30]);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-20, -12);
    ctx.lineTo(10, -14);
    ctx.stroke();
  } else {
    // Crow: small black bird, wings out.
    ctx.fillStyle = dim([28, 28, 34]);
    const flap = Math.sin(t * 10 + c.walkPhase) * 0.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 6, 0, 0, TAU);
    ctx.fill();
    ctx.save();
    ctx.rotate(-0.5 - flap * 0.4);
    ctx.beginPath();
    ctx.ellipse(-6, -8, 12, 4, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.rotate(0.5 + flap * 0.4);
    ctx.beginPath();
    ctx.ellipse(-6, 8, 12, 4, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(11, 0, 5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = dim([240, 200, 60]);
    ctx.beginPath();
    ctx.arc(13, -2, 1.6, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  // Health bar over a hurt creature.
  if (c.health < (c.kind === 'wolf' ? CONFIG.WOLF_HEALTH : CONFIG.BOAR_HEALTH) && c.kind !== 'crow') {
    const max = c.kind === 'wolf' ? CONFIG.WOLF_HEALTH : CONFIG.BOAR_HEALTH;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 18, y - 30, 36, 6);
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(x - 17, y - 29, 34 * Math.max(0, c.health / max), 4);
  }
  // Hit flash.
  if (c.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${c.flash * 2})`;
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, TAU);
    ctx.fill();
  }
}

function drawPlayer(ctx, p, cam, dark, t) {
  const x = p.x - cam.x;
  const y = p.y - cam.y;
  const bob = p.moving ? Math.sin(p.walkPhase) * 2.5 : Math.sin(t * 2) * 1;
  // Soft shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + 14, 16, 6, 0, 0, TAU);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y + bob * 0.4);
  // Cloak.
  ctx.fillStyle = '#3f6db3';
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.quadraticCurveTo(16, -6, 15, 14);
  ctx.lineTo(-15, 14);
  ctx.quadraticCurveTo(-16, -6, 0, -20);
  ctx.fill();
  // Hood + face.
  ctx.fillStyle = '#2c4f86';
  ctx.beginPath();
  ctx.arc(0, -12, 11, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath();
  ctx.arc(Math.cos(p.facing) * 3, -12 + Math.sin(p.facing) * 3, 7, 0, TAU);
  ctx.fill();
  // Spear in hand.
  if (p.hasSpear) {
    ctx.save();
    ctx.rotate(p.facing + Math.PI / 2);
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(14, 12);
    ctx.lineTo(14, -26);
    ctx.stroke();
    ctx.fillStyle = '#d8d8d8';
    ctx.beginPath();
    ctx.moveTo(14, -34);
    ctx.lineTo(10, -24);
    ctx.lineTo(18, -24);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Torch glow in hand.
  if (p.hasTorch) {
    const g = ctx.createRadialGradient(x, y, 4, x, y, 46);
    g.addColorStop(0, 'rgba(255,190,90,0.35)');
    g.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, 46, 0, TAU);
    ctx.fill();
  }
  // Swing arc.
  if (p.swing > 0) {
    ctx.strokeStyle = `rgba(255,255,255,${p.swing})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, p.hasSpear ? 62 : 42, p.facing - 0.9, p.facing + 0.9);
    ctx.stroke();
  }
  ctx.restore();
}

// --- HUD -------------------------------------------------------------------

function bar(ctx, x, y, w, h, frac, fill, label, icon) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x - 2, y - 2, w + 4, h + 4, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = fill;
  if (frac > 0) {
    roundRect(ctx, x, y, Math.max(6, w * frac), h, 4);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${icon} ${label}`, x + 8, y + h / 2 + 0.5);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawHud(ctx, game, w, h, dark) {
  const { world, player } = game;
  // Top-left: health + hunger.
  bar(ctx, 18, 16, 250, 22, player.health / CONFIG.PLAYER_MAX_HEALTH, '#e74c3c', `${Math.ceil(player.health)} / 100`, '❤');
  bar(ctx, 18, 44, 250, 22, player.hunger / CONFIG.PLAYER_MAX_HUNGER, '#e67e22', `${Math.ceil(player.hunger)} / 100`, '🍖');
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, 18, 72, 250, 24, 6);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`🌲 ${player.inv.wood}   🪨 ${player.inv.stone}   🫐 ${player.inv.berries}   🌿 ${player.inv.fibre}`, 28, 84);

  // Top-centre: day + time of day + sun/moon dial.
  const cx = w / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  roundRect(ctx, cx - 130, 14, 260, 52, 10);
  ctx.fill();
  const dayText = `DAY ${world.day} — ${timeLabel(world).toUpperCase()}`;
  ctx.fillStyle = '#ffd54f';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(dayText, cx, 34);
  // Dial: a dot travels an arc from dawn to dusk; moon at night.
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, 62, 16, Math.PI, 0);
  ctx.stroke();
  const ang = Math.PI + world.time * Math.PI;
  const dx = cx + Math.cos(ang) * 16;
  const dy = 62 - Math.sin(ang) * 16;
  ctx.fillStyle = dark > 0.45 ? '#e8e8f0' : '#ffd54f';
  ctx.beginPath();
  ctx.arc(dx, dy, 6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(dark > 0.45 ? '☾ night — stay by the fire' : '☀ gather before dark', cx, 84);

  // Top-right: score.
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  roundRect(ctx, w - 218, 14, 200, 52, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`Score ${game.score}`, w - 30, 32);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(`🐺 ${player.kills} defeated · 📦 ${player.gathered} gathered`, w - 30, 52);

  // Bottom: hotbar.
  const slot = 62;
  const gap = 8;
  const total = HOTBAR.length * slot + (HOTBAR.length - 1) * gap;
  let sx = (w - total) / 2;
  const sy = h - slot - 16;
  HOTBAR.forEach((item, i) => {
    const count = item.id === 'spear' ? (player.hasSpear ? 1 : 0) : (player.inv[item.id] ?? 0);
    const selected = game.selectedSlot === i;
    ctx.fillStyle = selected ? 'rgba(255,213,79,0.9)' : 'rgba(0,0,0,0.55)';
    roundRect(ctx, sx - 2, sy - 2, slot + 4, slot + 4, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(20,24,20,0.85)';
    roundRect(ctx, sx, sy, slot, slot, 6);
    ctx.fill();
    ctx.font = '26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(item.icon, sx + slot / 2, sy + 30);
    ctx.fillStyle = count > 0 ? '#fff' : 'rgba(255,255,255,0.4)';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(String(count), sx + slot / 2, sy + 52);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillText(item.label.toUpperCase(), sx + slot / 2, sy + 12);
    sx += slot + gap;
  });

  // Bottom-left: controls hint.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, 18, h - 40, 340, 24, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('WASD move · E gather · Click/Space attack · Q eat berry · C craft · M mute · P pause', 28, h - 28);
}

function drawCraftMenu(ctx, game, w, h) {
  const { player } = game;
  const panelW = 330;
  const panelH = 250;
  const x = w - panelW - 18;
  const y = 90;
  ctx.fillStyle = 'rgba(12,16,12,0.92)';
  roundRect(ctx, x, y, panelW, panelH, 12);
  ctx.fill();
  ctx.strokeStyle = '#ffd54f';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, panelW, panelH, 12);
  ctx.stroke();
  ctx.fillStyle = '#ffd54f';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('🔨 CRAFTING  (C to close)', x + 16, y + 26);
  let ry = y + 52;
  for (const [key, recipe] of Object.entries(CONFIG.RECIPES)) {
    const afford = player.inv.wood >= (recipe.cost.wood ?? 0)
      && player.inv.stone >= (recipe.cost.stone ?? 0)
      && player.inv.berries >= (recipe.cost.berries ?? 0)
      && player.inv.fibre >= (recipe.cost.fibre ?? 0);
    ctx.fillStyle = afford ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.04)';
    roundRect(ctx, x + 10, ry, panelW - 20, 40, 8);
    ctx.fill();
    ctx.fillStyle = afford ? '#fff' : 'rgba(255,255,255,0.55)';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(`[${recipe.key}] ${recipe.name}`, x + 22, ry + 15);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = afford ? '#ffd54f' : 'rgba(255,213,79,0.5)';
    ctx.fillText(`${craftCostLabelText(recipe)}  —  ${recipe.blurb}`, x + 22, ry + 32);
    ry += 46;
  }
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('Press 1–4 or click a recipe to craft it.', x + 16, y + panelH - 12);
}

function craftCostLabelText(recipe) {
  return Object.entries(recipe.cost).map(([item, n]) => `${n} ${item}`).join(' + ');
}

function drawToast(ctx, game, w) {
  ctx.font = 'bold 15px system-ui, sans-serif';
  const tw = ctx.measureText(game.message).width;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  roundRect(ctx, w / 2 - tw / 2 - 14, 108, tw + 28, 30, 8);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(game.message, w / 2, 124);
}

function drawTitle(ctx, game, w, h) {
  ctx.fillStyle = 'rgba(8,14,10,0.62)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd54f';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('EMBERFALL VALE', w / 2, h / 2 - 130);
  ctx.fillStyle = '#fff';
  ctx.font = '20px Georgia, serif';
  ctx.fillText('A survival game — gather by day, survive the night', w / 2, h / 2 - 88);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  const lines = [
    '🌲 Chop wood, mine stone, pick berries and flax.',
    '🔨 Craft a campfire before dark — its light keeps the wolves back.',
    '🐺 At night the wolves hunt. A spear and a palisade wall answer them.',
    '🍖 Hunger drains — eat berries (Q) or starve.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, w / 2, h / 2 - 40 + i * 28));
  ctx.fillStyle = '#ffd54f';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Press ENTER or click to play', w / 2, h / 2 + 108);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('WASD / arrows move · E gather · Space or click attack · Q eat · C craft · P pause · M mute', w / 2, h / 2 + 140);
}

function drawPause(ctx, w, h) {
  ctx.fillStyle = 'rgba(8,14,10,0.6)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText('PAUSED', w / 2, h / 2 - 10);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Press P or Esc to keep surviving', w / 2, h / 2 + 30);
}

function drawGameOver(ctx, game, w, h) {
  ctx.fillStyle = 'rgba(10,6,6,0.72)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e74c3c';
  ctx.font = 'bold 56px Georgia, serif';
  ctx.fillText('THE VALE CLAIMS YOU', w / 2, h / 2 - 60);
  ctx.fillStyle = '#fff';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(`You survived ${game.world.day - 1} day${game.world.day - 1 === 1 ? '' : 's'} · Score ${game.score}`, w / 2, h / 2 - 12);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(`🐺 ${game.player.kills} wolves defeated · 📦 ${game.player.gathered} gathered · 🔨 ${game.player.crafted} crafted`, w / 2, h / 2 + 22);
  ctx.fillStyle = '#ffd54f';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Press R to try again', w / 2, h / 2 + 70);
}

function drawShotCaption(ctx, caption, w, h) {
  ctx.font = 'bold 15px system-ui, sans-serif';
  const tw = ctx.measureText(caption).width;
  // Above the hotbar, so the hotbar counts stay readable.
  const y = h - 118;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, w / 2 - tw / 2 - 14, y - 14, tw + 28, 28, 8);
  ctx.fill();
  ctx.fillStyle = '#ffd54f';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(caption, w / 2, y);
}
