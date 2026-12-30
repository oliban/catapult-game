// Castle pieces, kings, projectiles and the catapult. Local coordinates are metres with y pointing down.
import { MATERIALS } from '../sim/defs.js';
import { clamp, hash, TAU, makeCanvas, drawBlob } from './util.js';

const PPM = 56; // texture resolution, pixels per metre
const PAD = 3;
const cache = new Map();

function paint(mat, w, h, variant) {
  const c = makeCanvas(w * PPM + PAD * 2, h * PPM + PAD * 2);
  const g = c.getContext('2d');
  g.translate(PAD, PAD);
  const W = w * PPM, H = h * PPM, r = (i) => hash(variant * 31 + i);
  const fill = (a, b) => { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; };
  const bevel = (light, dark, t) => {
    g.fillStyle = light; g.fillRect(0, 0, W, t); g.fillRect(0, 0, t, H);
    g.fillStyle = dark; g.fillRect(0, H - t, W, t); g.fillRect(W - t, 0, t, H);
  };
  g.beginPath(); g.roundRect(0, 0, W, H, mat === 'stone' ? 5 : 3); g.save(); g.clip();

  if (mat === 'wood') {
    fill('#d9a35f', '#93602f'); g.fillRect(0, 0, W, H);
    const along = W >= H;
    g.strokeStyle = 'rgba(82,45,15,.45)'; g.lineWidth = 1.3;
    const n = Math.ceil((along ? H : W) / 6);
    for (let i = 1; i < n; i++) {
      const p = (i / n) * (along ? H : W), j = (r(i) - 0.5) * 7;
      g.beginPath();
      if (along) { g.moveTo(0, p); g.bezierCurveTo(W / 3, p + j, (2 * W) / 3, p - j, W, p + j * 0.4); }
      else { g.moveTo(p, 0); g.bezierCurveTo(p + j, H / 3, p - j, (2 * H) / 3, p + j * 0.4, H); }
      g.stroke();
    }
    g.fillStyle = 'rgba(70,36,12,.55)';
    if (Math.max(W, H) > 50) { g.beginPath(); g.ellipse(W * (0.3 + r(9) * 0.4), H * (0.3 + r(10) * 0.4), along ? 7 : 3.5, along ? 3.5 : 7, 0, 0, TAU); g.fill(); }
    bevel('rgba(255,228,175,.4)', 'rgba(50,25,8,.4)', 2.5);
    g.fillStyle = '#4a4046'; // iron nails at the ends
    for (const t of [8, (along ? W : H) - 8]) { g.beginPath(); g.arc(along ? t : W / 2, along ? H / 2 : t, 2.6, 0, TAU); g.fill(); }
  } else if (mat === 'stone') {
    fill('#c6c0b4', '#8a847c'); g.fillRect(0, 0, W, H);
    for (let i = 0; i < (W * H) / 90; i++) {
      g.fillStyle = r(i) > 0.5 ? 'rgba(255,255,255,.2)' : 'rgba(50,42,40,.24)';
      g.beginPath(); g.arc(r(i + 100) * W, r(i + 200) * H, 0.8 + r(i + 300) * 2.2, 0, TAU); g.fill();
    }
    g.strokeStyle = 'rgba(52,44,40,.45)'; g.lineWidth = 1.2;
    let x = W * (0.3 + r(5) * 0.4), y = 0;
    g.beginPath(); g.moveTo(x, y);
    while (y < H * 0.6) { x += (r(y + 7) - 0.5) * 12; y += 7; g.lineTo(x, y); }
    g.stroke();
    if (r(3) > 0.6) { g.fillStyle = 'rgba(90,130,60,.45)'; for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(r(i + 40) * W * 0.5, H - r(i + 60) * 6, 2 + r(i) * 3, 0, TAU); g.fill(); } }
    bevel('rgba(255,250,235,.45)', 'rgba(20,14,20,.35)', 4);
  } else if (mat === 'ice') {
    const gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, 'rgba(226,250,255,.95)'); gr.addColorStop(0.5, 'rgba(137,205,240,.8)'); gr.addColorStop(1, 'rgba(92,156,214,.88)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2;
    for (let i = 0; i < 3 + (W + H) / 80; i++) {
      const x = r(i) * W, y = r(i + 20) * H, l = 8 + r(i + 40) * 16;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y - l * 0.7); g.stroke();
    }
    bevel('rgba(255,255,255,.8)', 'rgba(40,90,150,.45)', 3);
  } else if (mat === 'gold') {
    fill('#ffe98a', '#b7791f'); g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.moveTo(W * 0.15, 0); g.lineTo(W * 0.4, 0); g.lineTo(W * 0.15, H); g.lineTo(-W * 0.1, H); g.fill();
    g.strokeStyle = 'rgba(120,70,0,.7)'; g.lineWidth = 2; g.strokeRect(7, 7, W - 14, H - 14);
    g.fillStyle = '#c0392b'; g.beginPath(); g.moveTo(W / 2, H * 0.3); g.lineTo(W * 0.66, H / 2); g.lineTo(W / 2, H * 0.7); g.lineTo(W * 0.34, H / 2); g.fill();
    bevel('rgba(255,255,220,.8)', 'rgba(90,50,0,.45)', 4);
  } else { // powder keg
    const gr = g.createLinearGradient(0, 0, W, 0);
    gr.addColorStop(0, '#5c2c1c'); gr.addColorStop(0.45, '#b0583a'); gr.addColorStop(1, '#4a2116');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(30,10,4,.55)'; g.lineWidth = 1.5;
    for (let x = W / 5; x < W; x += W / 5) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    g.fillStyle = '#3c3740'; g.fillRect(0, H * 0.12, W, H * 0.1); g.fillRect(0, H * 0.78, W, H * 0.1);
    g.fillStyle = '#f0d9a0'; g.beginPath(); g.arc(W / 2, H / 2, Math.min(W, H) * 0.23, 0, TAU); g.fill();
    g.fillStyle = '#31140c';
    const s = Math.min(W, H) * 0.13;
    g.beginPath(); g.arc(W / 2, H / 2 - s * 0.25, s, 0, TAU); g.fill();
    g.fillRect(W / 2 - s * 0.55, H / 2 + s * 0.3, s * 1.1, s * 0.75);
    g.fillStyle = '#f0d9a0'; g.beginPath(); g.arc(W / 2 - s * 0.42, H / 2 - s * 0.3, s * 0.27, 0, TAU); g.arc(W / 2 + s * 0.42, H / 2 - s * 0.3, s * 0.27, 0, TAU); g.fill();
    bevel('rgba(255,200,150,.3)', 'rgba(20,5,0,.45)', 3);
  }
  g.restore();
  g.strokeStyle = mat === 'ice' ? 'rgba(40,86,140,.8)' : '#2e1d18';
  g.lineWidth = 2.4;
  g.beginPath(); g.roundRect(0, 0, W, H, mat === 'stone' ? 5 : 3); g.stroke();
  return c;
}

export function drawPiece(ctx, glow, o, now) {
  const variant = Math.floor(o.seed) % 5;
  const key = `${o.mat}:${o.w.toFixed(2)}:${o.h.toFixed(2)}:${variant}`;
  let tex = cache.get(key);
  if (!tex) { tex = paint(o.mat, o.w, o.h, variant); cache.set(key, tex); }
  const pad = PAD / PPM;
  ctx.drawImage(tex, -o.w / 2 - pad, -o.h / 2 - pad, o.w + pad * 2, o.h + pad * 2);

  const wear = o.dmg / o.tough;
  if (wear > 0.18) { // cracks that grow as the piece soaks up hits
    ctx.strokeStyle = o.mat === 'ice' ? 'rgba(255,255,255,.95)' : 'rgba(24,14,10,.85)';
    ctx.lineWidth = 0.045;
    const ex = o.w / 2 - 0.04, ey = o.h / 2 - 0.02, n = wear > 0.72 ? 4 : wear > 0.45 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const x0 = (hash(o.seed + i * 4) - 0.5) * ex * 1.4;
      ctx.beginPath(); ctx.moveTo(x0, -ey);
      for (let j = 1; j <= 3; j++) ctx.lineTo(clamp(x0 + (hash(o.seed + i + j) - 0.5) * 0.5, -ex, ex), -ey + (j / 3) * ey * 2);
      ctx.stroke();
    }
  }
  if (o.burn > 0) {
    const char = clamp(o.dmg / o.tough, 0, 1);
    ctx.fillStyle = `rgba(20,8,4,${0.25 + char * 0.5})`;
    ctx.fillRect(-o.w / 2, -o.h / 2, o.w, o.h);
    ctx.fillStyle = `rgba(255,110,20,${0.18 + 0.12 * Math.sin(now * 11 + o.seed)})`;
    ctx.fillRect(-o.w / 2, -o.h / 2, o.w, o.h);
  }
  if (o.mat === 'powder') { // a fizzing fuse so kegs read as targets
    ctx.strokeStyle = '#c9a66b'; ctx.lineWidth = 0.05;
    ctx.beginPath(); ctx.moveTo(0, -o.h / 2); ctx.quadraticCurveTo(0.18, -o.h / 2 - 0.22, 0.28, -o.h / 2 - 0.16); ctx.stroke();
    const f = 0.6 + 0.4 * Math.sin(now * 23 + o.seed);
    drawBlob(ctx, '255,190,80', 0.29, -o.h / 2 - 0.17, 0.2 * f, 0.9);
  }
}

export const TEAM = {
  '-1': { main: '#3467c4', dark: '#1d3d7a', light: '#8db4ff', name: 'Blue', rgb: '90,150,255' },
  1: { main: '#c2372f', dark: '#761a16', light: '#ff9a8c', name: 'Red', rgb: '255,100,80' },
};

export function drawKing(ctx, o, now, mood, lookX, lookY) {
  const t = TEAM[o.side], dead = o.dead;
  const breathe = dead ? 0 : Math.sin(now * 2.2 + o.seed) * 0.02;
  ctx.strokeStyle = '#23140f'; ctx.lineWidth = 0.055; ctx.lineJoin = 'round';
  // cape
  const flap = Math.sin(now * 3 + o.seed) * 0.05;
  ctx.fillStyle = t.dark;
  ctx.beginPath(); ctx.moveTo(-0.34, -0.22); ctx.quadraticCurveTo(-0.62 + flap, 0.3, -0.52, 0.8); ctx.lineTo(0.52, 0.8); ctx.quadraticCurveTo(0.62 + flap, 0.3, 0.34, -0.22); ctx.closePath(); ctx.fill(); ctx.stroke();
  // robe
  const g = ctx.createLinearGradient(-0.35, 0, 0.35, 0);
  g.addColorStop(0, t.light); g.addColorStop(0.35, t.main); g.addColorStop(1, t.dark);
  ctx.fillStyle = dead ? '#837b7b' : g;
  ctx.beginPath(); ctx.moveTo(-0.38, 0.8); ctx.quadraticCurveTo(-0.34, -0.3 - breathe, 0, -0.3 - breathe); ctx.quadraticCurveTo(0.34, -0.3 - breathe, 0.38, 0.8); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f6f1e4';
  ctx.fillRect(-0.06, -0.18, 0.12, 0.84); ctx.fillRect(-0.42, 0.64, 0.84, 0.16); ctx.strokeRect(-0.42, 0.64, 0.84, 0.16);
  ctx.fillStyle = '#2a2018';
  for (let i = 0; i < 6; i++) ctx.fillRect(-0.34 + i * 0.13, 0.69, 0.028, 0.07);
  ctx.fillStyle = '#e8b83a'; ctx.fillRect(-0.3, 0.13, 0.6, 0.09); ctx.strokeRect(-0.3, 0.13, 0.6, 0.09);
  ctx.fillRect(-0.07, 0.11, 0.14, 0.13); ctx.strokeRect(-0.07, 0.11, 0.14, 0.13);
  // head
  const hy = -0.42 - breathe;
  ctx.fillStyle = '#f3c9a1'; ctx.beginPath(); ctx.arc(0, hy, 0.29, 0, TAU); ctx.fill(); ctx.stroke();
  // beard
  ctx.fillStyle = '#efe9dc';
  ctx.beginPath(); ctx.moveTo(-0.28, hy + 0.06); ctx.quadraticCurveTo(-0.22, hy + 0.5, 0, hy + 0.52); ctx.quadraticCurveTo(0.22, hy + 0.5, 0.28, hy + 0.06); ctx.quadraticCurveTo(0, hy + 0.2, -0.28, hy + 0.06); ctx.fill(); ctx.stroke();
  // face
  ctx.fillStyle = '#23140f';
  const blink = Math.sin(now * 1.3 + o.seed * 7) > 0.985;
  for (const ex of [-0.11, 0.11]) {
    if (dead) { ctx.beginPath(); ctx.moveTo(ex - 0.05, hy - 0.1); ctx.lineTo(ex + 0.05, hy); ctx.moveTo(ex + 0.05, hy - 0.1); ctx.lineTo(ex - 0.05, hy); ctx.stroke(); continue; }
    if (blink && mood !== 'scared') { ctx.fillRect(ex - 0.05, hy - 0.05, 0.1, 0.025); continue; }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, hy - 0.05, mood === 'scared' ? 0.092 : 0.07, 0, TAU); ctx.fill();
    ctx.fillStyle = '#23140f'; ctx.beginPath(); ctx.arc(ex + lookX * 0.03, hy - 0.05 + lookY * 0.03, mood === 'scared' ? 0.028 : 0.042, 0, TAU); ctx.fill();
  }
  ctx.lineWidth = 0.045;
  for (const e of [-1, 1]) { // brows
    ctx.beginPath();
    const tilt = mood === 'scared' ? 0.07 : mood === 'smug' ? -0.02 : -0.045;
    ctx.moveTo(e * 0.19, hy - 0.15 + tilt * 0.3); ctx.lineTo(e * 0.04, hy - 0.15 - tilt); ctx.stroke();
  }
  if (mood === 'scared' && !dead) { ctx.fillStyle = '#4a1512'; ctx.beginPath(); ctx.ellipse(0, hy + 0.14, 0.07, 0.09, 0, 0, TAU); ctx.fill(); }
  else { ctx.beginPath(); ctx.arc(0, hy + (dead ? 0.2 : 0.09), 0.07, dead ? Math.PI * 1.2 : 0.2, dead ? Math.PI * 1.8 : Math.PI - 0.2); ctx.stroke(); }
  ctx.fillStyle = '#e8a27d'; ctx.beginPath(); ctx.arc(0, hy + 0.04, 0.055, 0, TAU); ctx.fill();
  if (!dead) drawCrown(ctx, 0, hy - 0.22, 1);
  if (o.hurtT > 0) { ctx.globalCompositeOperation = 'source-atop'; drawBlob(ctx, '255,40,20', 0, 0, 0.9, o.hurtT * 1.8); ctx.globalCompositeOperation = 'source-over'; }
}

export function drawCrown(ctx, x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const g = ctx.createLinearGradient(0, -0.3, 0, 0.02); g.addColorStop(0, '#fff1a8'); g.addColorStop(1, '#e09a14');
  ctx.fillStyle = g; ctx.strokeStyle = '#23140f'; ctx.lineWidth = 0.045;
  ctx.beginPath(); ctx.moveTo(-0.27, 0.02); ctx.lineTo(-0.3, -0.25); ctx.lineTo(-0.14, -0.12); ctx.lineTo(0, -0.32); ctx.lineTo(0.14, -0.12); ctx.lineTo(0.3, -0.25); ctx.lineTo(0.27, 0.02); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#d0342c'; ctx.beginPath(); ctx.arc(0, -0.08, 0.05, 0, TAU); ctx.fill();
  ctx.fillStyle = '#3f8fe0'; ctx.beginPath(); ctx.arc(-0.15, -0.04, 0.035, 0, TAU); ctx.arc(0.15, -0.04, 0.035, 0, TAU); ctx.fill();
  ctx.restore();
}

// ---------- projectiles (centred, radius r) ----------
export function drawShot(ctx, kind, r, now, spinSafeNow = now) {
  ctx.lineWidth = r * 0.09; ctx.strokeStyle = '#1e1416';
  const ball = (light, mid, dark) => {
    const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.05, 0, 0, r * 1.05);
    g.addColorStop(0, light); g.addColorStop(0.55, mid); g.addColorStop(1, dark);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.stroke();
  };
  if (kind === 'bees') {
    // a straw skep with its little door, and the lodgers already circling
    for (let i = 0; i < 5; i++) {
      const y = r * (0.75 - i * 0.36), hw = r * [1, 0.98, 0.86, 0.66, 0.38][i];
      ctx.fillStyle = i % 2 ? '#d9a63f' : '#efc25a';
      ctx.beginPath(); ctx.ellipse(0, y, hw, r * 0.25, 0, 0, TAU); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#3a220c'; ctx.beginPath(); ctx.arc(0, r * 0.55, r * 0.24, 0, TAU); ctx.fill();
    for (let i = 0; i < 4; i++) {
      const a = now * (3 + i) + i * 1.7;
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 1.5, Math.sin(a * 1.3) * r * 1.1, r * 0.13, 0, TAU); ctx.fill(); ctx.stroke();
    }
  } else if (kind === 'cow') {
    const part = (x, y, rx, ry, fill, rot = 0) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(x * r, y * r, rx * r, ry * r, rot, 0, TAU); ctx.fill(); ctx.stroke(); };
    // legs stick out every which way, tail trailing
    ctx.strokeStyle = '#1e1416'; ctx.lineCap = 'round';
    for (const [x, a] of [[-0.55, 2.2], [-0.2, 1.75], [0.25, 1.35], [0.55, 0.95]]) {
      const ex = x * r + Math.cos(a) * r * 0.75, ey = r * 0.45 + Math.sin(a) * r * 0.75;
      ctx.lineWidth = r * 0.25; ctx.strokeStyle = '#1e1416'; ctx.beginPath(); ctx.moveTo(x * r, r * 0.35); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.lineWidth = r * 0.14; ctx.strokeStyle = '#f4efe4'; ctx.beginPath(); ctx.moveTo(x * r, r * 0.35); ctx.lineTo(ex, ey); ctx.stroke();
    }
    ctx.strokeStyle = '#1e1416'; ctx.lineWidth = r * 0.09;
    ctx.beginPath(); ctx.moveTo(-r * 0.9, -r * 0.1); ctx.quadraticCurveTo(-r * 1.45, -r * 0.35, -r * 1.3, r * (0.25 + 0.15 * Math.sin(now * 12))); ctx.stroke();
    part(0, 0, 1, 0.68, '#f6f1e6');
    for (const [x, y, rx, ry] of [[-0.45, -0.2, 0.3, 0.22], [0.15, 0.22, 0.26, 0.2], [-0.1, -0.38, 0.14, 0.1]]) { ctx.fillStyle = '#2a2024'; ctx.beginPath(); ctx.ellipse(x * r, y * r, rx * r, ry * r, 0.4, 0, TAU); ctx.fill(); }
    part(0.45, 0.5, 0.2, 0.15, '#e79a9a');
    part(0.62, -0.72, 0.1, 0.24, '#f6f1e6', -0.6); part(1.25, -0.66, 0.1, 0.22, '#f6f1e6', 0.7); // ears
    part(0.93, -0.42, 0.44, 0.42, '#f6f1e6');
    part(1.02, -0.2, 0.34, 0.22, '#e7a3a3');
    for (const [x, rr] of [[0.78, 0.15], [1.12, 0.12]]) { part(x, -0.55, rr, rr, '#fff'); ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc((x + 0.02) * r, -0.54 * r, r * 0.06, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#5a2c30'; for (const x of [0.9, 1.14]) { ctx.beginPath(); ctx.arc(x * r, -0.18 * r, r * 0.05, 0, TAU); ctx.fill(); }
  } else if (kind === 'stone' || kind === 'shard') {
    ball('#d8d3c8', '#948f87', '#4f4a47');
    ctx.fillStyle = 'rgba(40,34,30,.35)';
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc((hash(i) - 0.5) * r * 1.3, (hash(i + 9) - 0.5) * r * 1.3, r * (0.07 + hash(i + 4) * 0.1), 0, TAU); ctx.fill(); }
  } else if (kind === 'cluster') {
    ball('#cfd8b8', '#7f8f62', '#394428');
    ctx.strokeStyle = '#e8d9a0'; ctx.lineWidth = r * 0.11;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos((i / 3) * TAU) * r, Math.sin((i / 3) * TAU) * r); ctx.stroke(); }
  } else if (kind === 'fire') {
    ball('#ffd9a0', '#c4622e', '#5e2312');
    ctx.fillStyle = '#3a1a0e'; ctx.fillRect(-r * 0.35, -r * 1.2, r * 0.7, r * 0.35);
    drawBlob(ctx, '255,200,90', 0, -r * 1.3, r * (0.7 + 0.15 * Math.sin(now * 25)), 1);
  } else if (kind === 'bomb') {
    ball('#8d8f9e', '#3a3b48', '#0e0e14');
    ctx.strokeStyle = '#c9a66b'; ctx.lineWidth = r * 0.14;
    ctx.beginPath(); ctx.moveTo(0, -r); ctx.quadraticCurveTo(r * 0.4, -r * 1.5, r * 0.7, -r * 1.25); ctx.stroke();
    drawBlob(ctx, '255,220,120', r * 0.72, -r * 1.27, r * (0.5 + 0.2 * Math.sin(spinSafeNow * 30)), 1);
  } else if (kind === 'iron') {
    ball('#cdd8e6', '#5d6b80', '#1c2230');
    ctx.fillStyle = '#aab4c2';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      ctx.beginPath(); ctx.moveTo(Math.cos(a - 0.22) * r, Math.sin(a - 0.22) * r); ctx.lineTo(Math.cos(a) * r * 1.45, Math.sin(a) * r * 1.45); ctx.lineTo(Math.cos(a + 0.22) * r, Math.sin(a + 0.22) * r); ctx.fill(); ctx.stroke();
    }
  } else if (kind === 'ember') {
    drawBlob(ctx, '255,150,40', 0, 0, r * 2.6, 0.9);
    drawBlob(ctx, '255,245,200', 0, 0, r * 1.2, 1);
  }
}

// ---------- the catapult (world space, y up). pull 0..1, swing 0..1 ----------
export function drawCatapult(ctx, side, x, y, { pull, swing, wobble, ammo, ready = ammo ? 1 : 0, now, active }) {
  const t = TEAM[side], dir = -side; // the way it throws
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1); // local +x points at the enemy
  ctx.strokeStyle = '#241409'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  if (active) { ctx.globalCompositeOperation = 'lighter'; drawBlob(ctx, t.rgb, 0, 0.25, 3.2 + Math.sin(now * 3) * 0.2, 0.3); ctx.globalCompositeOperation = 'source-over'; }

  const beam = (x1, y1, x2, y2, w, col = '#8a5a2e') => {
    ctx.strokeStyle = '#241409'; ctx.lineWidth = w + 0.1; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,220,160,.25)'; ctx.lineWidth = w * 0.3; ctx.beginPath(); ctx.moveTo(x1, y1 + w * 0.2); ctx.lineTo(x2, y2 + w * 0.2); ctx.stroke();
  };
  // back posts
  beam(-0.3, 0.6, 0.35, 2.55, 0.26, '#6f4522');
  beam(1.2, 0.6, 0.35, 2.55, 0.26, '#6f4522');

  // arm: stands upright when empty, is winched down to take a shot, and draws further back as you pull
  const upright = 1.25, loaded = 2.6, full = 3.12;
  const thrown = 1.05;
  let a = upright + (loaded - upright) * ready + (full - loaded) * pull;
  if (swing > 0.45) a = thrown + (upright - thrown) * (1 - swing);
  a += Math.sin(now * 28) * wobble * 0.14;
  const px = 0.35, py = 2.3, len = 2.5;
  const tx = px + Math.cos(a) * len, ty = py + Math.sin(a) * len;
  const bx = px - Math.cos(a) * 0.9, by = py - Math.sin(a) * 0.9;
  // rope to the winch
  ctx.strokeStyle = '#d8c08a'; ctx.lineWidth = 0.07;
  ctx.beginPath(); ctx.moveTo(px + Math.cos(a) * len * 0.75, py + Math.sin(a) * len * 0.75); ctx.lineTo(-1.5, 0.95); ctx.stroke();
  beam(bx, by, tx, ty, 0.24, '#a06a34');
  // counterweight
  ctx.fillStyle = '#4b4650'; ctx.strokeStyle = '#1b1418'; ctx.lineWidth = 0.08;
  ctx.beginPath(); ctx.roundRect(bx - 0.45, by - 0.75, 0.9, 0.75, 0.12); ctx.fill(); ctx.stroke();
  // the spoon: it opens towards the direction of the throw, so the shot rests in it when the arm is drawn back
  const nx = Math.sin(a), ny = -Math.cos(a), open = a - Math.PI / 2;
  const cx = tx + nx * 0.34, cy = ty + ny * 0.34;
  const bowl = () => { ctx.beginPath(); ctx.arc(cx, cy, 0.56, open + Math.PI * 0.5, open + Math.PI * 1.5); ctx.closePath(); };
  ctx.strokeStyle = '#241409'; ctx.lineWidth = 0.1;
  ctx.fillStyle = '#3d2712'; bowl(); ctx.fill(); ctx.stroke();
  if (ammo && swing <= 0) {
    ctx.save(); ctx.translate(cx + nx * 0.1, cy + ny * 0.1); ctx.scale(dir, -1);
    drawShot(ctx, ammo, 0.48, now);
    ctx.restore();
  }
  // front lip, drawn over the shot so it sits inside rather than beside
  ctx.strokeStyle = '#241409'; ctx.lineWidth = 0.1; ctx.fillStyle = '#7a4f26';
  ctx.beginPath();
  ctx.arc(cx, cy, 0.58, open + Math.PI * 0.55, open + Math.PI * 1.45);
  ctx.quadraticCurveTo(cx - nx * 0.02, cy - ny * 0.02, cx + Math.cos(open + Math.PI * 0.55) * 0.58, cy + Math.sin(open + Math.PI * 0.55) * 0.58);
  ctx.fill(); ctx.stroke();
  // frame and wheels
  beam(-1.7, 0.62, 1.8, 0.62, 0.34);
  beam(-1.5, 0.62, -1.5, 1.05, 0.2);
  beam(0.35, 0.62, 0.35, 2.3, 0.22);
  ctx.fillStyle = '#3b3038'; ctx.beginPath(); ctx.arc(px, py, 0.17, 0, TAU); ctx.fill();
  for (const wx of [-1.25, 1.35]) {
    ctx.fillStyle = '#7b4d25'; ctx.strokeStyle = '#241409'; ctx.lineWidth = 0.14;
    ctx.beginPath(); ctx.arc(wx, 0.55, 0.55, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 0.08;
    for (let i = 0; i < 6; i++) { const sa = (i / 6) * TAU + pull; ctx.beginPath(); ctx.moveTo(wx, 0.55); ctx.lineTo(wx + Math.cos(sa) * 0.5, 0.55 + Math.sin(sa) * 0.5); ctx.stroke(); }
    ctx.fillStyle = '#3b3038'; ctx.beginPath(); ctx.arc(wx, 0.55, 0.14, 0, TAU); ctx.fill();
  }
  // banner, ahead of the machine so it never covers the spoon
  beam(2.45, 0.1, 2.45, 3.3, 0.09, '#5b4634');
  const fl = Math.sin(now * 4 + side) * 0.14;
  ctx.fillStyle = t.main; ctx.strokeStyle = t.dark; ctx.lineWidth = 0.06;
  ctx.beginPath(); ctx.moveTo(2.45, 3.3); ctx.quadraticCurveTo(3.0, 3.45 + fl, 3.6, 3.1 + fl); ctx.lineTo(3.3, 2.9 + fl * 0.6); ctx.lineTo(3.55, 2.6 + fl); ctx.quadraticCurveTo(3.0, 2.8 - fl, 2.45, 2.6); ctx.fill(); ctx.stroke();
  ctx.restore();
}

export const matScore = (mat) => MATERIALS[mat].score;
