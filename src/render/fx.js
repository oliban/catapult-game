// Particles, trails, shockwaves and floating text. Everything here lives in world space.
import { clamp, rnd, TAU, drawBlob } from './util.js';
import { drawCrown } from './sprites.js';

const CHIP = {
  wood: ['#d9a35f', '#93602f', '#6b4020'],
  stone: ['#c6c0b4', '#8a847c', '#5f5a55'],
  ice: ['#e8fbff', '#9fd4f2', '#6aaede'],
  gold: ['#ffe98a', '#e0a422', '#fff6c0'],
  powder: ['#b0583a', '#5c2c1c', '#3c3740'],
  king: ['#f6f1e4', '#e8b83a', '#f3c9a1'],
};
const MAX = 1400;

export class Fx {
  constructor() { this.clear(); }
  clear() { this.parts = []; this.rings = []; this.texts = []; this.tallyText = null; this.trails = new Map(); this.scorch = []; this.shake = 0; this.flashA = 0; }

  add(p) { if (this.parts.length < MAX) this.parts.push({ life: 1, decay: 1, g: 15, vx: 0, vy: 0, rot: rnd(TAU), spin: rnd(8, -8), size: 0.2, drag: 0.4, ...p }); }

  spray(type, x, y, n, speed, extra = {}) {
    for (let i = 0; i < n; i++) {
      const a = rnd(TAU), v = speed * rnd(1.2, 0.2);
      this.add({ type, x: x + rnd(0.3, -0.3), y: y + rnd(0.3, -0.3), vx: Math.cos(a) * v, vy: Math.sin(a) * v + speed * 0.25, ...extra });
    }
  }

  dust(x, y, n = 6, size = 0.5) {
    for (let i = 0; i < n; i++) this.add({ type: 'smoke', color: '200,180,150', x: x + rnd(0.6, -0.6), y: y + rnd(0.4, -0.3), vx: rnd(3, -3), vy: rnd(2.2, 0), g: -0.3, drag: 2.2, decay: rnd(1.2, 0.7), size: size * rnd(1.4, 0.7), alpha: 0.55 });
  }

  debris(x, y, mat, w, h, angle) {
    const cols = CHIP[mat] || CHIP.stone, c = Math.cos(angle), s = Math.sin(angle);
    const n = Math.round(clamp(w * h * 14, 8, 34));
    for (let i = 0; i < n; i++) {
      const lx = rnd(w / 2, -w / 2), ly = rnd(h / 2, -h / 2);
      this.add({ type: mat === 'ice' ? 'shard' : 'chip', color: cols[i % 3], x: x + lx * c - ly * s, y: y + lx * s + ly * c, vx: rnd(6, -6), vy: rnd(8, -2), size: rnd(0.24, 0.07), decay: rnd(0.8, 0.4), drag: 0.5 });
    }
    this.dust(x, y, mat === 'stone' ? 9 : 5, mat === 'stone' ? 0.8 : 0.55);
  }

  explosion(x, y, r, fire) {
    this.rings.push({ x, y, r: 0.3, max: r * 1.5, life: 1 });
    // chained blasts share one flash, or they wipe out the whole screen
    if (!this.parts.some((p) => p.type === 'flash' && p.life > 0.4 && Math.hypot(p.x - x, p.y - y) < r * 2)) this.add({ type: 'flash', x, y, size: r * 0.55, decay: 16, g: 0 });
    for (let i = 0; i < r * 9; i++) {
      const a = rnd(TAU), v = rnd(r * 3.2, 1);
      this.add({ type: 'flame', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: -3, drag: 3.2, decay: rnd(2.2, 0.9), size: rnd(r * 0.24, r * 0.09) });
    }
    for (let i = 0; i < r * 4; i++) {
      const a = rnd(TAU), v = rnd(r * 1.6, 0.5);
      this.add({ type: 'smoke', color: fire ? '90,60,50' : '60,52,56', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 1.5, g: -1.6, drag: 1.8, decay: rnd(0.6, 0.35), size: rnd(r * 0.38, r * 0.18), alpha: 0.65 });
    }
    this.spray('spark', x, y, r * 8, r * 4.5, { decay: 1.1, size: 0.08 });
    this.shake = Math.max(this.shake, 0.18 + r * 0.09);
    this.flashA = Math.max(this.flashA, r * 0.025);
  }

  // burnt and churned earth that stays for the rest of the battle
  mark(x, top, r, burnt) {
    this.scorch.push({ x, top, r, burnt, seed: rnd(100) });
    if (this.scorch.length > 40) this.scorch.shift();
  }

  drawMarks(ctx) {
    for (const m of this.scorch) {
      ctx.fillStyle = m.burnt ? 'rgba(20,12,10,.6)' : 'rgba(74,52,34,.75)';
      ctx.beginPath(); ctx.ellipse(m.x, m.top - 0.08, m.r, m.r * 0.16, 0, 0, TAU); ctx.fill();
      for (let i = 0; i < 6; i++) {
        const dx = Math.cos(m.seed + i * 2.4) * m.r * 1.2;
        ctx.fillRect(m.x + dx, m.top - 0.14, 0.18 + (i % 3) * 0.07, 0.16);
      }
    }
  }

  splash(x, y) {
    for (let i = 0; i < 40; i++) this.add({ type: 'drop', x: x + rnd(1, -1), y, vx: rnd(5, -5), vy: rnd(18, 5), size: rnd(0.3, 0.1), decay: rnd(0.8, 0.5) });
    this.rings.push({ x, y, r: 0.2, max: 6, life: 1, flat: true });
  }

  confetti(x, y, n = 90) {
    const cols = ['#ffd23f', '#ff5964', '#3bceac', '#4ea8ff', '#fff'];
    for (let i = 0; i < n; i++) this.add({ type: 'confetti', color: cols[i % 5], x: x + rnd(2, -2), y: y + rnd(2, 0), vx: rnd(10, -10), vy: rnd(19, 6), g: 9, drag: 1.3, decay: rnd(0.4, 0.22), size: rnd(0.26, 0.14) });
  }

  crown(x, y) { this.add({ type: 'crown', x, y: y + 1, vx: rnd(3, -3), vy: 11, spin: rnd(7, 3), decay: 0.28, size: 1.6, drag: 0.2 }); }

  text(x, y, str, color = '#fff', size = 1) { this.texts.push({ x, y, str, color, size, life: 1 }); }

  // one running total per blow instead of a pile of little numbers
  tally(x, y, points) {
    let t = this.tallyText;
    if (!t || t.life < 0.45) {
      t = this.tallyText = { x, y: y + 1.2, sum: 0, color: '#fff', size: 1, life: 1 };
      this.texts.push(t);
    }
    t.sum += points;
    t.str = `+${t.sum.toLocaleString('en-US')}`;
    t.life = 1;
    t.size = Math.min(1.7, 0.85 + t.sum / 4000);
    if (t.sum >= 1000) t.color = '#ffd23f';
  }

  // ribbon behind a flying shot
  track(shot) {
    let t = this.trails.get(shot.id);
    if (!t) { t = { pts: [], kind: shot.kind, r: shot.r, live: true }; this.trails.set(shot.id, t); }
    const last = t.pts[t.pts.length - 1];
    if (!last || Math.hypot(shot.x - last.x, shot.y - last.y) > 0.35) t.pts.push({ x: shot.x, y: shot.y, a: 1 });
    t.live = true;
    const v = Math.hypot(shot.pvx, shot.pvy);
    if (shot.kind === 'fire' || shot.kind === 'ember') {
      this.add({ type: 'flame', x: shot.x, y: shot.y, vx: rnd(1, -1), vy: rnd(1.5, 0), g: -4, decay: 2.6, size: shot.r * rnd(1.1, 0.6) });
    } else if (shot.boosted) {
      for (let i = 0; i < 3; i++) this.add({ type: 'flame', x: shot.x, y: shot.y, vx: rnd(2, -2), vy: rnd(2, -2), g: 0, decay: 3, size: rnd(0.8, 0.35) });
    } else if (shot.kind === 'bomb' && Math.random() < 0.6) {
      this.add({ type: 'spark', x: shot.x, y: shot.y + shot.r, vx: rnd(3, -3), vy: rnd(4, 0), decay: 2.4, size: 0.06 });
    }
    if (v > 18 && Math.random() < 0.25 && !shot.hit) this.add({ type: 'smoke', color: '255,255,255', x: shot.x, y: shot.y, g: 0, decay: 1.4, size: shot.r * 0.8, alpha: 0.25 });
  }

  update(dt) {
    for (const p of this.parts) {
      p.life -= dt * p.decay;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy = p.vy * k - p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.spin * dt;
    }
    this.parts = this.parts.filter((p) => p.life > 0);
    for (const r of this.rings) { r.life -= dt * 2.2; r.r += (r.max - r.r) * Math.min(1, dt * 9); }
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const t of this.texts) { t.life -= dt * 0.75; t.y += dt * (t.sum ? 0.6 : 2.2) * t.life; }
    this.texts = this.texts.filter((t) => t.life > 0);
    for (const [id, t] of this.trails) {
      for (const p of t.pts) p.a -= dt * (t.live ? 0.55 : 0.3);
      t.pts = t.pts.filter((p) => p.a > 0);
      if (!t.pts.length && !t.live) this.trails.delete(id);
      t.live = false;
    }
    this.shake *= Math.exp(-dt * 7);
    this.flashA *= Math.exp(-dt * 8);
  }

  drawTrails(ctx) {
    const col = { fire: '255,150,60', ember: '255,150,60', iron: '150,200,255', bomb: '210,190,220', cluster: '210,240,160', shard: '210,240,160' };
    ctx.lineCap = 'round';
    for (const t of this.trails.values()) {
      for (let i = 1; i < t.pts.length; i++) {
        const a = t.pts[i - 1], b = t.pts[i];
        if (Math.hypot(b.x - a.x, b.y - a.y) > 6) continue;
        ctx.strokeStyle = `rgba(${col[t.kind] || '255,255,255'},${b.a * b.a * 0.65})`;
        ctx.lineWidth = t.r * 1.3 * b.a;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
  }

  draw(ctx, glow) {
    for (const p of this.parts) {
      const a = clamp(p.life * 1.6, 0, 1);
      if (p.type === 'smoke') { drawBlob(ctx, p.color, p.x, p.y, p.size * (2.3 - p.life * 1.3), p.life * p.alpha); continue; }
      if (p.type === 'flame') {
        const col = p.life > 0.82 ? '255,226,130' : p.life > 0.5 ? '255,132,28' : '176,40,16';
        drawBlob(ctx, col, p.x, p.y, p.size * (0.5 + p.life), a * 0.85);
        if (p.spin > 4) drawBlob(glow, col, p.x, p.y, p.size * (1 + p.life), a * 0.3);
        continue;
      }
      if (p.type === 'flash') {
        drawBlob(ctx, '255,244,210', p.x, p.y, p.size * (1.3 - p.life * 0.3), p.life * 0.8);
        drawBlob(glow, '255,190,110', p.x, p.y, p.size * 1.5, p.life * 0.55);
        continue;
      }
      if (p.type === 'spark') {
        ctx.strokeStyle = `rgba(255,${180 + p.life * 70},90,${a})`; ctx.lineWidth = p.size;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04); ctx.stroke();
        if (p.spin > 2) drawBlob(glow, '255,170,60', p.x, p.y, p.size * 5, a * 0.6);
        continue;
      }
      if (p.type === 'drop') { ctx.fillStyle = `rgba(220,242,255,${a})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill(); continue; }
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = a;
      if (p.type === 'crown') { ctx.scale(1, -1); drawCrown(ctx, 0, 0, p.size); drawBlob(glow, '255,210,90', p.x, p.y, 1.2, 0.5); }
      else {
        ctx.fillStyle = p.color;
        if (p.type === 'shard') { ctx.beginPath(); ctx.moveTo(-p.size, -p.size * 0.5); ctx.lineTo(p.size * 1.3, 0); ctx.lineTo(-p.size * 0.4, p.size * 0.8); ctx.fill(); }
        else if (p.type === 'confetti') ctx.fillRect(-p.size, -p.size * 0.4 * Math.abs(Math.cos(p.rot * 2)), p.size * 2, p.size * 0.8 * Math.abs(Math.cos(p.rot * 2)) + 0.03);
        else ctx.fillRect(-p.size, -p.size * 0.4, p.size * 2, p.size * 0.8);
      }
      ctx.restore();
    }
    for (const r of this.rings) {
      ctx.strokeStyle = `rgba(255,240,215,${r.life * 0.8})`; ctx.lineWidth = 0.35 * r.life + 0.05;
      ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.flat ? r.r * 0.25 : r.r, 0, 0, TAU); ctx.stroke();
    }
  }

  // text is drawn in screen space so it stays crisp
  drawTexts(ctx, cam) {
    ctx.textAlign = 'center';
    for (const t of this.texts) {
      const px = clamp(cam.z * 1.1 * t.size, 15 * t.size, 34 * t.size);
      ctx.font = `800 ${px}px Cinzel, Georgia, serif`;
      ctx.globalAlpha = clamp(t.life * 2, 0, 1);
      ctx.lineWidth = px * 0.2; ctx.strokeStyle = 'rgba(30,15,10,.85)'; ctx.lineJoin = 'round';
      const x = cam.screenX(t.x), y = cam.screenY(t.y);
      ctx.strokeText(t.str, x, y);
      ctx.fillStyle = t.color; ctx.fillText(t.str, x, y);
      ctx.globalAlpha = 1;
    }
  }
}
