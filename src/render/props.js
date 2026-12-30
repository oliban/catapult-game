// Life around each town: trees, tents, braziers and townsfolk. Scenery only - none of it takes part in the physics.
import { TEAM } from './sprites.js';
import { drawBlob, hash, clamp, TAU } from './util.js';

const FOLIAGE = {
  dawn: ['#4f7244', '#6f9455'], noon: ['#4d8a34', '#74b047'], sunset: ['#5a4a2c', '#80662f'],
  snow: ['#3f6258', '#5c8578'], storm: ['#2e4634', '#45604a'], night: ['#1c3430', '#2a4a41'], dusk: ['#31423c', '#4a6050'],
};

const poly = (ctx, pts, fill) => {
  ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.stroke();
};
const disc = (ctx, x, y, r, fill) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = fill; ctx.fill(); };

export class Town {
  constructor(name, seed = 1) {
    this.name = name;
    this.things = [];
    this.folk = [];
    let n = seed * 17;
    const r = (a, b) => a + hash(++n) * (b - a);
    for (const side of [-1, 1]) {
      // the skyline behind everything, then camp clutter
      for (let d = r(1.5, 4); d < 30; d += r(2.6, 6)) this.things.push({ side, d, type: 'tree', s: r(0.8, 1.45), pine: name === 'snow' || name === 'night' || hash(++n) > 0.6, phase: r(0, 6) });
      this.things.push({ side, d: r(15, 19), type: 'tent', s: r(0.9, 1.15) });
      this.things.push({ side, d: r(22, 27), type: 'tent', s: r(0.75, 0.95) });
      this.things.push({ side, d: r(7.5, 9), type: 'brazier', phase: r(0, 6) });
      this.things.push({ side, d: r(12, 14), type: 'brazier', phase: r(0, 6) });
      for (let i = 0; i < 6; i++) {
        const home = r(5, 24);
        this.folk.push({ side, home, d: home, target: home, wait: r(0, 3), fear: 0, joy: 0, dir: 1, step: r(0, 6), skin: hash(++n) > 0.5 ? '#f0c29a' : '#c98e66', hat: hash(++n) });
      }
    }
  }

  // blasts send people running; the fall of a king has one side cheering and the other wailing
  react(world, e) {
    if (e.type === 'explosion' || e.type === 'firebomb' || e.type === 'break') {
      const reach = e.type === 'break' ? 4 : e.r + 7;
      for (const f of this.folk) {
        const x = world.at(f.side, f.d);
        if (Math.abs(x - e.x) > reach) continue;
        f.fear = 2.2 + Math.random();
        f.target = clamp(f.d + (Math.sign((x - e.x) * f.side) || 1) * (4 + Math.random() * 5), 1, 29);
      }
    } else if (e.type === 'kingdown') {
      for (const f of this.folk) {
        if (f.side === e.side) { f.fear = 6; f.joy = 0; f.target = 29; } else { f.joy = 8; f.fear = 0; }
      }
    }
  }

  update(dt) {
    for (const f of this.folk) {
      f.fear = Math.max(0, f.fear - dt);
      f.joy = Math.max(0, f.joy - dt);
      if (f.joy > 0) { f.step += dt * 9; continue; }
      const gap = f.target - f.d, speed = f.fear > 0 ? 5 : 1.1;
      if (Math.abs(gap) > 0.1) {
        f.dir = Math.sign(gap);
        f.d += f.dir * Math.min(Math.abs(gap), speed * dt);
        f.step += dt * speed * 4;
      } else if ((f.wait -= dt) <= 0) {
        f.wait = 1 + Math.random() * 4;
        f.target = clamp(f.home + (Math.random() - 0.5) * 6, 1, 28);
      }
    }
  }

  draw(ctx, gctx, world, theme, now) {
    const leaf = FOLIAGE[this.name] || FOLIAGE.noon;
    ctx.lineJoin = 'round';
    for (const t of this.things) {
      if (t.type === 'brazier') continue;
      const x = world.at(t.side, t.d), y = world.ground(t.side);
      ctx.save(); ctx.translate(x, y); ctx.scale(t.s, t.s);
      ctx.strokeStyle = 'rgba(20,12,16,.35)'; ctx.lineWidth = 0.07;
      if (t.type === 'tree') {
        // washed toward the sky colour so it reads as distance, not as something to hit
        ctx.globalAlpha = 0.82;
        const sway = Math.sin(now * 0.9 + t.phase) * 0.07;
        poly(ctx, [-0.16, 0, -0.1, 1.3, 0.1, 1.3, 0.16, 0], '#4a3326');
        if (t.pine) {
          for (let i = 0; i < 3; i++) {
            const by = 0.8 + i * 0.85, w = 1.15 - i * 0.27, k = sway * (i + 1) * 0.5;
            poly(ctx, [-w, by, k, by + 1.45, w, by], leaf[i % 2]);
            if (this.name === 'snow') poly(ctx, [-w * 0.45, by + 0.8, k, by + 1.45, w * 0.45, by + 0.8], '#eef6fb');
          }
        } else {
          for (const [dx, dy, rr, c] of [[-0.65, 1.7, 0.75, 0], [0.65, 1.75, 0.7, 0], [0, 2.35, 0.95, 0], [-0.2, 2.55, 0.6, 1], [0.5, 2.1, 0.45, 1]]) disc(ctx, dx + sway * dy * 0.4, dy, rr, leaf[c]);
        }
      } else {
        const c = TEAM[t.side];
        poly(ctx, [-1.5, 0, 0, 2.1, 1.5, 0], c.dark);
        poly(ctx, [-0.75, 0, 0, 2.1, 0.1, 2.1, 0.35, 0], '#e8d6ae');
        poly(ctx, [-0.35, 0, 0.02, 1.15, 0.4, 0], '#2a1a14');
        ctx.strokeStyle = '#3a2616'; ctx.lineWidth = 0.08;
        ctx.beginPath(); ctx.moveTo(0, 2.05); ctx.lineTo(0, 2.8); ctx.stroke();
        const wave = Math.sin(now * 3 + t.d) * 0.1;
        ctx.strokeStyle = 'rgba(20,12,16,.35)';
        poly(ctx, [0, 2.8, 0.8, 2.6 + wave, 0, 2.4], c.main);
      }
      ctx.restore();
    }
    for (const t of this.things) {
      if (t.type !== 'brazier') continue;
      const x = world.at(t.side, t.d), y = world.ground(t.side);
      const f = 1 + Math.sin(now * 13 + t.phase) * 0.13 + Math.sin(now * 29 + t.phase) * 0.08;
      ctx.strokeStyle = '#1d1410'; ctx.lineWidth = 0.09;
      ctx.beginPath(); ctx.moveTo(x - 0.3, y); ctx.lineTo(x + 0.1, y + 0.7); ctx.moveTo(x + 0.3, y); ctx.lineTo(x - 0.1, y + 0.7); ctx.stroke();
      poly(ctx, [x - 0.22, y + 0.65, x - 0.34, y + 0.95, x + 0.34, y + 0.95, x + 0.22, y + 0.65], '#3b3438');
      drawBlob(ctx, '255,150,45', x, y + 1.2, 0.42 * f, 0.95);
      drawBlob(ctx, '255,235,160', x, y + 1.08, 0.2 * f, 1);
      drawBlob(gctx, '255,140,45', x, y + 1.15, (theme.torches ? 1.4 : 0.9) * f, 0.35);
    }
    for (const p of this.folk) this.person(ctx, p, world);
  }

  person(ctx, p, world) {
    const x = world.at(p.side, p.d), moving = Math.abs(p.target - p.d) > 0.1;
    const hop = p.joy > 0 ? Math.abs(Math.sin(p.step)) * 0.35 : 0;
    const y = world.ground(p.side) + hop;
    const stride = moving && !hop ? Math.sin(p.step) * 0.16 : 0.08;
    const up = p.fear > 0 || p.joy > 0;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#2a1a12'; ctx.lineWidth = 0.11;
    ctx.beginPath(); ctx.moveTo(x - stride, y); ctx.lineTo(x, y + 0.28); ctx.lineTo(x + stride, y); ctx.stroke();
    ctx.lineWidth = 0.05;
    poly(ctx, [x - 0.21, y + 0.22, x - 0.1, y + 0.62, x + 0.1, y + 0.62, x + 0.21, y + 0.22], TEAM[p.side].main);
    const wave = up ? Math.sin(p.step * 2) * 0.08 : 0;
    ctx.lineWidth = 0.08; ctx.strokeStyle = p.skin;
    ctx.beginPath();
    ctx.moveTo(x - 0.11, y + 0.54); ctx.lineTo(x - 0.27 - wave, y + (up ? 0.86 : 0.33));
    ctx.moveTo(x + 0.11, y + 0.54); ctx.lineTo(x + 0.27 - wave, y + (up ? 0.86 : 0.33));
    ctx.stroke();
    disc(ctx, x, y + 0.75, 0.145, p.skin);
    ctx.strokeStyle = '#2a1a12'; ctx.lineWidth = 0.04;
    if (p.hat > 0.66) poly(ctx, [x - 0.17, y + 0.83, x, y + 1.06, x + 0.17, y + 0.83], TEAM[p.side].dark);
    else if (p.hat > 0.33) { ctx.beginPath(); ctx.arc(x, y + 0.8, 0.155, 0, Math.PI); ctx.fillStyle = '#9aa0ab'; ctx.fill(); ctx.stroke(); }
    ctx.lineCap = 'butt';
  }
}
