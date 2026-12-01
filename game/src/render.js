// Cinderwood's renderer: one canvas, painted in layers — ground, pond and
// clearing, resources and buildings, creatures and the player, then the light
// of the day or the night, weather, and the HUD. All motion reads the world's
// own clock, so a staged scene always paints the same frame.
import { CYCLE_SECONDS, DAY_SECONDS, FIRE_LIGHT_RADIUS, PLAYER, TORCH_LIGHT_RADIUS, VIEW_H, VIEW_W, WORLD_H, WORLD_W } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const CRAFT_NAMES = { torch: 'Torch', spear: 'Spear', wall: 'Palisade', trap: 'Spike trap', bandage: 'Bandage', cooked: 'Cooked meat' };
const CRAFT_KEYS = ['torch', 'spear', 'wall', 'trap', 'bandage', 'cooked'];
const INV_ORDER = ['wood', 'stone', 'fiber', 'berry', 'mushroom', 'meat', 'cooked', 'bandage'];
const INV_LABELS = { wood: 'Wood', stone: 'Stone', fiber: 'Fiber', berry: 'Berry', mushroom: 'Shroom', meat: 'Meat', cooked: 'Cooked', bandage: 'Bandage' };
const INV_COLORS = { wood: '#b07a3e', stone: '#9aa0a8', fiber: '#c9d66b', berry: '#d94f70', mushroom: '#e2574c', meat: '#e08a5a', cooked: '#f2b04d', bandage: '#f2f2f2' };

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

// 0 in full daylight, 1 in the deep night, eased over 8 s at dusk and dawn.
function nightFactorOf(time) {
  const t = time % CYCLE_SECONDS;
  if (t < DAY_SECONDS - 8) return 0;
  if (t < DAY_SECONDS) return (t - (DAY_SECONDS - 8)) / 8;
  if (t < CYCLE_SECONDS - 8) return 1;
  return (CYCLE_SECONDS - t) / 8;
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

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;

  function camera(state) {
    const p = state.player;
    return {
      x: clamp(p.x - VIEW_W / 2, 0, WORLD_W - VIEW_W),
      y: clamp(p.y - VIEW_H / 2, 0, WORLD_H - VIEW_H),
    };
  }

  function drawGround(state, cam) {
    ctx.fillStyle = '#4d8a45';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    for (const g of state.ground) {
      const x = g.x - cam.x;
      const y = g.y - cam.y;
      if (x < -80 || x > VIEW_W + 80 || y < -80 || y > VIEW_H + 80) continue;
      ctx.fillStyle = g.tone;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.ellipse(x, y, g.r, g.r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Pond.
    const pond = state.pond;
    ctx.fillStyle = '#3f7fb8';
    ctx.beginPath();
    ctx.ellipse(pond.x - cam.x, pond.y - cam.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5da3d6';
    ctx.beginPath();
    ctx.ellipse(pond.x - cam.x - 20, pond.y - cam.y - 12, pond.rx * 0.7, pond.ry * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    // Trampled dirt around the campfire.
    ctx.fillStyle = '#8a6f4d';
    ctx.beginPath();
    ctx.ellipse(WORLD_W / 2 - cam.x, WORLD_H / 2 - cam.y, 175, 135, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a08055';
    ctx.beginPath();
    ctx.ellipse(WORLD_W / 2 - cam.x, WORLD_H / 2 - cam.y, 120, 88, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawTree(ctx2, t, cam, time) {
    const x = t.x - cam.x + (t.shake > 0 ? Math.sin(time * 40) * 3 : 0);
    const y = t.y - cam.y;
    if (x < -60 || x > VIEW_W + 60 || y < -90 || y > VIEW_H + 60) return;
    ctx2.fillStyle = '#6b4a2b';
    ctx2.fillRect(x - 5, y - 6, 10, 26);
    if (t.pine) {
      ctx2.fillStyle = '#2c6e33';
      ctx2.beginPath();
      ctx2.moveTo(x, y - 62);
      ctx2.lineTo(x - 26, y - 8);
      ctx2.lineTo(x + 26, y - 8);
      ctx2.closePath();
      ctx2.fill();
      ctx2.fillStyle = '#35853d';
      ctx2.beginPath();
      ctx2.moveTo(x, y - 78);
      ctx2.lineTo(x - 19, y - 34);
      ctx2.lineTo(x + 19, y - 34);
      ctx2.closePath();
      ctx2.fill();
    } else {
      ctx2.fillStyle = '#3f8a3a';
      ctx2.beginPath();
      ctx2.arc(x, y - 34, 26, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.fillStyle = '#4da34a';
      ctx2.beginPath();
      ctx2.arc(x - 14, y - 22, 16, 0, Math.PI * 2);
      ctx2.arc(x + 14, y - 22, 16, 0, Math.PI * 2);
      ctx2.fill();
    }
    if (t.hp < 3) {
      ctx2.fillStyle = '#ffe9a8';
      ctx2.font = 'bold 13px sans-serif';
      ctx2.textAlign = 'center';
      ctx2.fillText('×'.repeat(Math.max(0, t.hp)), x, y - 84);
    }
  }

  function drawRock(ctx2, r, cam, time) {
    const x = r.x - cam.x + (r.shake > 0 ? Math.sin(time * 40) * 2 : 0);
    const y = r.y - cam.y;
    if (x < -50 || x > VIEW_W + 50 || y < -50 || y > VIEW_H + 50) return;
    ctx2.fillStyle = '#8b9096';
    ctx2.beginPath();
    ctx2.moveTo(x - 22, y + 8);
    ctx2.lineTo(x - 12, y - 16);
    ctx2.lineTo(x + 10, y - 20);
    ctx2.lineTo(x + 22, y + 6);
    ctx2.closePath();
    ctx2.fill();
    ctx2.fillStyle = '#aab0b6';
    ctx2.beginPath();
    ctx2.moveTo(x - 12, y - 16);
    ctx2.lineTo(x + 10, y - 20);
    ctx2.lineTo(x + 4, y - 4);
    ctx2.lineTo(x - 10, y - 2);
    ctx2.closePath();
    ctx2.fill();
  }

  function drawBush(ctx2, b, cam) {
    const x = b.x - cam.x;
    const y = b.y - cam.y;
    if (x < -40 || x > VIEW_W + 40 || y < -40 || y > VIEW_H + 40) return;
    ctx2.fillStyle = '#2f7a2e';
    ctx2.beginPath();
    ctx2.arc(x, y, 18, 0, Math.PI * 2);
    ctx2.arc(x - 12, y + 4, 11, 0, Math.PI * 2);
    ctx2.arc(x + 12, y + 4, 11, 0, Math.PI * 2);
    ctx2.fill();
    if (b.amount > 0) {
      ctx2.fillStyle = '#ff5f7e';
      for (const [dx, dy] of [[-8, -6], [6, -8], [0, 2], [12, 4], [-13, 3]]) {
        ctx2.beginPath();
        ctx2.arc(x + dx, y + dy, 3.5, 0, Math.PI * 2);
        ctx2.fill();
      }
    }
  }

  function drawFiber(ctx2, f, cam) {
    const x = f.x - cam.x;
    const y = f.y - cam.y;
    if (x < -30 || x > VIEW_W + 30 || y < -30 || y > VIEW_H + 30) return;
    ctx2.strokeStyle = '#d7e36b';
    ctx2.lineWidth = 2.5;
    for (const [dx, h] of [[-8, 16], [-3, 22], [3, 20], [8, 15]]) {
      ctx2.beginPath();
      ctx2.moveTo(x + dx, y + 6);
      ctx2.quadraticCurveTo(x + dx * 1.4, y - h / 2, x + dx * 1.8, y - h);
      ctx2.stroke();
    }
  }

  function drawMushroom(ctx2, m, cam) {
    const x = m.x - cam.x;
    const y = m.y - cam.y;
    if (x < -30 || x > VIEW_W + 30 || y < -30 || y > VIEW_H + 30) return;
    ctx2.fillStyle = '#f2ead8';
    ctx2.fillRect(x - 2, y - 2, 4, 10);
    ctx2.fillStyle = '#e2574c';
    ctx2.beginPath();
    ctx2.arc(x, y - 2, 9, Math.PI, 0);
    ctx2.fill();
    ctx2.fillStyle = '#fff';
    ctx2.beginPath();
    ctx2.arc(x - 3, y - 6, 1.8, 0, Math.PI * 2);
    ctx2.arc(x + 4, y - 4, 1.5, 0, Math.PI * 2);
    ctx2.fill();
  }

  function flame(ctx2, x, y, size, time) {
    const flick = Math.sin(time * 11) * 0.12 + Math.sin(time * 23 + 1.7) * 0.08;
    const s = size * (1 + flick);
    ctx2.fillStyle = '#ff7a1a';
    ctx2.beginPath();
    ctx2.moveTo(x, y - s * 1.5);
    ctx2.quadraticCurveTo(x + s * 0.75, y - s * 0.4, x + s * 0.4, y);
    ctx2.quadraticCurveTo(x, y + s * 0.35, x - s * 0.4, y);
    ctx2.quadraticCurveTo(x - s * 0.75, y - s * 0.4, x, y - s * 1.5);
    ctx2.fill();
    ctx2.fillStyle = '#ffd23e';
    ctx2.beginPath();
    ctx2.moveTo(x, y - s * 0.95);
    ctx2.quadraticCurveTo(x + s * 0.45, y - s * 0.2, x + s * 0.22, y);
    ctx2.quadraticCurveTo(x, y + s * 0.2, x - s * 0.22, y);
    ctx2.quadraticCurveTo(x - s * 0.45, y - s * 0.2, x, y - s * 0.95);
    ctx2.fill();
  }

  function drawStructure(ctx2, s, cam, time) {
    const x = s.x - cam.x;
    const y = s.y - cam.y;
    if (x < -260 || x > VIEW_W + 260 || y < -260 || y > VIEW_H + 260) return;
    if (s.kind === 'fire') {
      ctx2.fillStyle = '#7d7468';
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        ctx2.beginPath();
        ctx2.arc(x + Math.cos(a) * 24, y + Math.sin(a) * 18, 6, 0, Math.PI * 2);
        ctx2.fill();
      }
      ctx2.strokeStyle = '#5a3d22';
      ctx2.lineWidth = 5;
      ctx2.beginPath();
      ctx2.moveTo(x - 14, y + 6);
      ctx2.lineTo(x + 14, y - 4);
      ctx2.moveTo(x - 14, y - 4);
      ctx2.lineTo(x + 14, y + 6);
      ctx2.stroke();
      if (s.fuel > 0) flame(ctx2, x, y - 2, 20, time);
      else {
        ctx2.fillStyle = '#5a5a5a';
        ctx2.font = 'bold 12px sans-serif';
        ctx2.textAlign = 'center';
        ctx2.fillText('OUT — press F', x, y - 34);
      }
    } else if (s.kind === 'torch') {
      ctx2.fillStyle = '#6b4a2b';
      ctx2.fillRect(x - 3, y - 2, 6, 22);
      flame(ctx2, x, y - 4, 11, time + s.x);
    } else if (s.kind === 'wall') {
      ctx2.fillStyle = '#8a6a3f';
      for (let i = -1; i <= 1; i += 1) {
        ctx2.beginPath();
        ctx2.moveTo(x + i * 11 - 5, y + 14);
        ctx2.lineTo(x + i * 11 - 5, y - 14);
        ctx2.lineTo(x + i * 11 + 5, y - 14);
        ctx2.lineTo(x + i * 11 + 5, y + 14);
        ctx2.closePath();
        ctx2.fill();
      }
      ctx2.fillStyle = '#a3804f';
      ctx2.fillRect(x - 18, y - 8, 36, 5);
    } else if (s.kind === 'trap') {
      ctx2.fillStyle = '#c8ccd2';
      for (let i = -1; i <= 1; i += 1) {
        ctx2.beginPath();
        ctx2.moveTo(x + i * 12 - 5, y + 8);
        ctx2.lineTo(x + i * 12, y - 12);
        ctx2.lineTo(x + i * 12 + 5, y + 8);
        ctx2.closePath();
        ctx2.fill();
      }
    }
  }

  function drawWolf(ctx2, e, cam, time) {
    const x = e.x - cam.x;
    const y = e.y - cam.y;
    if (x < -60 || x > VIEW_W + 60 || y < -60 || y > VIEW_H + 60) return;
    const flash = e.flash > 0;
    ctx2.fillStyle = flash ? '#e8e8e8' : '#3a3f4a';
    ctx2.beginPath();
    ctx2.ellipse(x, y, 20, 12, 0, 0, Math.PI * 2);
    ctx2.fill();
    const dir = e.x < WORLD_W / 2 ? -1 : 1;
    ctx2.beginPath();
    ctx2.arc(x + dir * 18, y - 6, 10, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.beginPath();
    ctx2.moveTo(x + dir * 14, y - 14);
    ctx2.lineTo(x + dir * 18, y - 22);
    ctx2.lineTo(x + dir * 22, y - 13);
    ctx2.closePath();
    ctx2.fill();
    ctx2.fillStyle = '#ffb02e';
    ctx2.beginPath();
    ctx2.arc(x + dir * 21, y - 8, 2.4, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.strokeStyle = flash ? '#e8e8e8' : '#3a3f4a';
    ctx2.lineWidth = 3;
    const wag = Math.sin(time * 10 + e.flap) * 4;
    ctx2.beginPath();
    ctx2.moveTo(x - dir * 18, y);
    ctx2.lineTo(x - dir * 28, y - 6 + wag);
    ctx2.stroke();
    if (e.kind === 'alpha') {
      ctx2.fillStyle = '#5a5f6e';
      ctx2.beginPath();
      ctx2.arc(x + dir * 10, y - 10, 12, 0, Math.PI * 2);
      ctx2.fill();
    }
    if (e.hp < (e.kind === 'alpha' ? 6 : 3)) {
      ctx2.fillStyle = '#222';
      ctx2.fillRect(x - 16, y - 30, 32, 5);
      ctx2.fillStyle = '#ff4d4d';
      ctx2.fillRect(x - 16, y - 30, 32 * (e.hp / (e.kind === 'alpha' ? 6 : 3)), 5);
    }
  }

  function drawBat(ctx2, e, cam, time) {
    const x = e.x - cam.x;
    const y = e.y - cam.y + Math.sin(time * 6 + e.flap) * 6;
    if (x < -50 || x > VIEW_W + 50 || y < -50 || y > VIEW_H + 50) return;
    const flap = Math.sin(e.flap) * 10;
    ctx2.fillStyle = e.flash > 0 ? '#e8e8e8' : '#4a3a5e';
    ctx2.beginPath();
    ctx2.moveTo(x, y);
    ctx2.quadraticCurveTo(x - 18, y - 12 - flap, x - 26, y + 2 - flap);
    ctx2.quadraticCurveTo(x - 12, y + 4, x, y);
    ctx2.quadraticCurveTo(x + 12, y + 4, x + 26, y + 2 - flap);
    ctx2.quadraticCurveTo(x + 18, y - 12 - flap, x, y);
    ctx2.fill();
    ctx2.fillStyle = '#ff5f7e';
    ctx2.beginPath();
    ctx2.arc(x - 3, y - 2, 1.8, 0, Math.PI * 2);
    ctx2.arc(x + 3, y - 2, 1.8, 0, Math.PI * 2);
    ctx2.fill();
  }

  function drawPlayer(ctx2, state, cam) {
    const p = state.player;
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    const bob = p.moving ? Math.sin(p.walkPhase) * 2 : 0;
    // Shadow.
    ctx2.fillStyle = 'rgba(0,0,0,0.3)';
    ctx2.beginPath();
    ctx2.ellipse(x, y + 14, 14, 5, 0, 0, Math.PI * 2);
    ctx2.fill();
    // Cloak.
    ctx2.fillStyle = '#2e7d6b';
    ctx2.beginPath();
    ctx2.moveTo(x, y - 22 + bob);
    ctx2.quadraticCurveTo(x - 13, y + 2, x - 11, y + 14);
    ctx2.lineTo(x + 11, y + 14);
    ctx2.quadraticCurveTo(x + 13, y + 2, x, y - 22 + bob);
    ctx2.fill();
    // Hood + face.
    ctx2.fillStyle = '#256b5c';
    ctx2.beginPath();
    ctx2.arc(x, y - 20 + bob, 10, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.fillStyle = '#f2c9a0';
    ctx2.beginPath();
    ctx2.arc(x + Math.cos(p.face) * 3, y - 19 + bob + Math.sin(p.face) * 3, 6, 0, Math.PI * 2);
    ctx2.fill();
    // Axe or spear in hand.
    const hx = x + Math.cos(p.face) * 16;
    const hy = y - 6 + bob + Math.sin(p.face) * 16;
    ctx2.strokeStyle = '#6b4a2b';
    ctx2.lineWidth = 3;
    ctx2.beginPath();
    ctx2.moveTo(x, y - 4 + bob);
    ctx2.lineTo(hx, hy);
    ctx2.stroke();
    if (p.hasSpear) {
      ctx2.fillStyle = '#c8ccd2';
      ctx2.beginPath();
      ctx2.moveTo(hx + Math.cos(p.face) * 12, hy + Math.sin(p.face) * 12);
      ctx2.lineTo(hx + Math.cos(p.face + 2.6) * 7, hy + Math.sin(p.face + 2.6) * 7);
      ctx2.lineTo(hx + Math.cos(p.face - 2.6) * 7, hy + Math.sin(p.face - 2.6) * 7);
      ctx2.closePath();
      ctx2.fill();
    } else {
      ctx2.fillStyle = '#9aa0a8';
      ctx2.beginPath();
      ctx2.arc(hx, hy, 6, 0, Math.PI * 2);
      ctx2.fill();
    }
    // Swing arc.
    if (p.swing > 0) {
      const prog = 1 - p.swing / PLAYER.swingSeconds;
      ctx2.strokeStyle = 'rgba(255, 230, 150, 0.85)';
      ctx2.lineWidth = 4;
      ctx2.beginPath();
      ctx2.arc(x, y - 4, p.hasSpear ? 62 : 46, p.face - 1.1 + prog * 1.4, p.face - 0.2 + prog * 1.4);
      ctx2.stroke();
    }
  }

  function drawParticles(ctx2, state, cam) {
    for (const pt of state.particles) {
      const a = clamp(pt.life / pt.max, 0, 1);
      ctx2.globalAlpha = a;
      ctx2.fillStyle = pt.color;
      ctx2.beginPath();
      ctx2.arc(pt.x - cam.x, pt.y - cam.y, pt.size, 0, Math.PI * 2);
      ctx2.fill();
    }
    ctx2.globalAlpha = 1;
  }

  function drawLighting(state, cam, night) {
    const time = state.time;
    if (night <= 0.01) {
      // Warm daylight wash.
      ctx.fillStyle = 'rgba(255, 214, 130, 0.05)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      return;
    }
    ctx.fillStyle = `rgba(8, 14, 42, ${0.58 * night})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Cut warm pools of light out of the dark.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = (x, y, r, color, alpha) => {
      const g = ctx.createRadialGradient(x, y, 6, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = alpha;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const s of state.structures) {
      if (s.kind === 'fire' && s.fuel > 0) {
        glow(s.x - cam.x, s.y - cam.y, FIRE_LIGHT_RADIUS * 1.15, 'rgba(255, 150, 40, 0.55)', 0.9);
      } else if (s.kind === 'torch') {
        glow(s.x - cam.x, s.y - cam.y, TORCH_LIGHT_RADIUS, 'rgba(255, 170, 60, 0.5)', 0.85);
      }
    }
    glow(state.player.x - cam.x, state.player.y - cam.y, 90, 'rgba(255, 220, 150, 0.28)', 0.8);
    ctx.restore();
    ctx.globalAlpha = 1;
    // Fireflies.
    if (night > 0.4) {
      for (const f of state.fireflies) {
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 1.4 + f.phase));
        ctx.fillStyle = `rgba(190, 255, 120, ${0.75 * tw})`;
        ctx.beginPath();
        ctx.arc(f.x - cam.x + Math.sin(time * 0.7 + f.phase) * 14, f.y - cam.y + Math.cos(time * 0.9 + f.phase) * 10, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawRain(state, cam) {
    if (!state.rain) return;
    ctx.strokeStyle = 'rgba(180, 200, 230, 0.4)';
    ctx.lineWidth = 1.5;
    const t = state.time * 900;
    for (let i = 0; i < 60; i += 1) {
      const x = ((i * 173 + t) % (VIEW_W + 40)) - 20;
      const y = ((i * 97 + t * 1.6) % (VIEW_H + 40)) - 20;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 4, y + 16);
      ctx.stroke();
    }
  }

  function bar(x, y, w, h, frac, color, label, text) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, x, y, w, h, 5);
    ctx.fill();
    ctx.fillStyle = color;
    roundRect(ctx, x + 2, y + 2, Math.max(0, (w - 4) * clamp(frac, 0, 1)), h - 4, 4);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 6, y + h - 5);
    if (text !== undefined) {
      ctx.textAlign = 'right';
      ctx.fillText(text, x + w - 6, y + h - 5);
    }
  }

  function drawHUD(state, screen, craftInfo) {
    const p = state.player;
    const night = nightFactorOf(state.time);
    // Top-left: day + clock + objective.
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, 12, 12, 268, 92, 10);
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`DAY ${state.day} / 5`, 24, 40);
    // Sun/moon dial.
    const dialX = 246;
    const dialY = 40;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dialX, dialY, 16, Math.PI, 0);
    ctx.stroke();
    const frac = (state.time % CYCLE_SECONDS) / CYCLE_SECONDS;
    const ang = Math.PI + frac * Math.PI;
    const sx = dialX + Math.cos(ang) * 16;
    const sy = dialY - Math.sin(ang) * 16;
    ctx.fillStyle = night > 0.5 ? '#e8ecff' : '#ffd23e';
    ctx.beginPath();
    ctx.arc(sx, sy, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(night > 0.5 ? 'NIGHT — wolves hunt' : state.rain ? 'Rain — stay warm' : 'Daylight — gather!', 24, 66);
    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText('Goal: survive 5 nights', 24, 88);
    // Fire fuel row, under the day panel.
    const fire = state.structures.find((s) => s.kind === 'fire');
    if (fire) {
      ctx.fillStyle = '#ff7a1a';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('🔥 Fuel', 14, 122);
      bar(64, 110, 168, 12, fire.fuel / 100, '#ff7a1a', '', `${Math.round(fire.fuel)}`);
    }
    // Vitals.
    bar(12, 132, 220, 20, p.hp / 100, '#e5484d', '♥ HP', `${Math.ceil(p.hp)}`);
    bar(12, 158, 220, 20, p.hunger / 100, '#f2994a', '🍖 Hunger', `${Math.ceil(p.hunger)}`);
    bar(12, 184, 220, 20, p.warmth / 100, '#4aa8ff', '🔥 Warmth', `${Math.ceil(p.warmth)}`);
    // Inventory bar (bottom centre).
    const slotW = 62;
    const totalW = INV_ORDER.length * slotW + 10;
    const ix = (VIEW_W - totalW) / 2;
    const iy = VIEW_H - 62;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, ix - 5, iy - 8, totalW + 10, 62, 10);
    ctx.fill();
    INV_ORDER.forEach((key, i) => {
      const x = ix + i * slotW;
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      roundRect(ctx, x, iy, 54, 46, 6);
      ctx.fill();
      ctx.fillStyle = INV_COLORS[key];
      ctx.beginPath();
      ctx.arc(x + 12, iy + 14, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(String(p.inv[key]), x + 24, iy + 18);
      ctx.font = '10px sans-serif';
      ctx.fillStyle = '#ddd';
      ctx.fillText(INV_LABELS[key], x + 4, iy + 38);
    });
    // Craft panel (right side).
    const cw = 196;
    const ch = 30 + CRAFT_KEYS.length * 30;
    const cx = VIEW_W - cw - 12;
    const cy = 12;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, cx, cy, cw, ch, 10);
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('CRAFT  [C]  — keys 1-6', cx + 10, cy + 20);
    (craftInfo || []).forEach((item, i) => {
      const y = cy + 30 + i * 30;
      ctx.fillStyle = item.afford ? 'rgba(120, 220, 120, 0.25)' : 'rgba(255,255,255,0.07)';
      roundRect(ctx, cx + 6, y, cw - 12, 26, 5);
      ctx.fill();
      ctx.fillStyle = item.afford ? '#b6ffb6' : '#eee';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`${i + 1}  ${item.label}`, cx + 12, y + 17);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffd9a0';
      ctx.font = '11px sans-serif';
      ctx.fillText(item.text, cx + cw - 12, y + 17);
      ctx.textAlign = 'left';
    });
    // Messages.
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    state.messages.slice(-3).forEach((m, i) => {
      const age = state.time - m.t;
      ctx.globalAlpha = clamp(1.4 - age / 6, 0.25, 1);
      ctx.fillStyle = '#fff';
      ctx.fillText(m.text, 16, VIEW_H - 84 - (2 - i) * 20);
    });
    ctx.globalAlpha = 1;
    // Controls hint (top centre, clear of the inventory bar).
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    roundRect(ctx, (VIEW_W - 452) / 2, 12, 452, 22, 6);
    ctx.fill();
    ctx.fillStyle = '#eee';
    ctx.font = '11px sans-serif';
    ctx.fillText('WASD move · Click attack · E gather · Q eat · H bandage · F stoke · P pause', (VIEW_W - 452) / 2 + 8, 27);
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 44px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
      ctx.font = '16px sans-serif';
      ctx.fillText('Press P to keep surviving', VIEW_W / 2, VIEW_H / 2 + 24);
    }
  }

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(6, 10, 24, 0.62)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText(title, VIEW_W / 2, VIEW_H / 2 - 70);
    ctx.fillStyle = '#fff';
    ctx.font = '18px sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, VIEW_H / 2 - 24 + i * 28));
  }

  function drawTitle(state, best) {
    // The world keeps living behind the title.
    const cam = camera(state);
    drawGround(state, cam);
    for (const t of state.trees) drawTree(ctx, t, cam, state.time);
    for (const r of state.rocks) drawRock(ctx, r, cam, state.time);
    for (const b of state.bushes) drawBush(ctx, b, cam);
    for (const s of state.structures) drawStructure(ctx, s, cam, state.time);
    drawPlayer(ctx, state, cam);
    ctx.fillStyle = 'rgba(8, 12, 30, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb02e';
    ctx.font = 'bold 84px sans-serif';
    ctx.shadowColor = '#ff7a1a';
    ctx.shadowBlur = 34;
    ctx.fillText('CINDERWOOD', VIEW_W / 2, 250);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('Survive the Long Night', VIEW_W / 2, 296);
    ctx.fillStyle = '#fff';
    ctx.font = '17px sans-serif';
    ctx.fillText('Gather by day. Craft by the fire. Hold the light when the gloomwolves come.', VIEW_W / 2, 336);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    roundRect(ctx, VIEW_W / 2 - 250, 380, 500, 118, 12);
    ctx.fill();
    ctx.fillStyle = '#eee';
    ctx.font = '15px sans-serif';
    ctx.fillText('WASD / arrows — move      Click / Space — chop, mine, fight', VIEW_W / 2, 410);
    ctx.fillText('E — gather berries & fiber      Q — eat      H — bandage', VIEW_W / 2, 438);
    ctx.fillText('1-6 — craft torch, spear, palisade, trap, bandage, roast meat', VIEW_W / 2, 466);
    ctx.fillText('F — stoke the campfire      P — pause', VIEW_W / 2, 490 - 0);
    const blink = Math.sin(state.time * 3 + 1.2) > -0.2;
    if (blink) {
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText('— PRESS ENTER TO PLAY —', VIEW_W / 2, 560);
    }
    if (best > 0) {
      ctx.fillStyle = '#fff';
      ctx.font = '15px sans-serif';
      ctx.fillText(`Best run: ${best} night${best === 1 ? '' : 's'} survived`, VIEW_W / 2, 600);
    }
  }

  function draw(state, screen, best, craftInfo) {
    const night = nightFactorOf(state.time);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
      return;
    }
    const cam = camera(state);
    drawGround(state, cam);
    for (const f of state.fibers) if (!f.done) drawFiber(ctx, f, cam);
    for (const m of state.mushrooms) if (!m.done) drawMushroom(ctx, m, cam);
    for (const b of state.bushes) drawBush(ctx, b, cam);
    for (const s of state.structures) drawStructure(ctx, s, cam, state.time);
    for (const r of state.rocks) if (!r.done) drawRock(ctx, r, cam, state.time);
    for (const t of state.trees) if (!t.done) drawTree(ctx, t, cam, state.time);
    drawParticles(ctx, state, cam);
    for (const e of state.wolves) drawWolf(ctx, e, cam, state.time);
    for (const e of state.bats) drawBat(ctx, e, cam, state.time);
    drawPlayer(ctx, state, cam);
    drawLighting(state, cam, night);
    drawRain(state, cam);
    drawHUD(state, screen, craftInfo);
    if (screen === SCREEN_OVER) {
      overlay('THE NIGHT TOOK YOU', [
        `You survived ${state.day - 1} night${state.day - 1 === 1 ? '' : 's'} in Cinderwood.`,
        `Wolves defeated: ${state.kills}   ·   Things crafted: ${state.crafted}   ·   Gathered: ${state.gathered}`,
        'Press Enter to try again — the fire is still warm.',
      ], '#ff6b5e');
    } else if (screen === SCREEN_WIN) {
      overlay('DAWN BREAKS — YOU SURVIVED', [
        'Five nights in Cinderwood, and the sun still rises for you.',
        `Wolves defeated: ${state.kills}   ·   Things crafted: ${state.crafted}   ·   Gathered: ${state.gathered}`,
        'Press Enter to play again.',
      ], '#ffd23e');
    }
  }

  return { draw };
}
