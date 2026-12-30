// THROWAWAY SPIKE: drawing, camera and mouse input for the catapult physics test.
import { initPhysics, Sim, DT, TOWN_W, GORGE_DEPTH, WALL_H, REACH_H } from './sim.js';

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);
const TEAM = { '-1': { main: '#2f5fb3', dark: '#1d3d78', name: 'blue' }, 1: { main: '#b3352f', dark: '#74201c', name: 'red' } };
const hash = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

let W = 0, H = 0, dpr = 1;
let sim, gap = 16, gravity = 15, timeScale = 1, follow = true;
const cam = { x: 0, y: 0, z: 10 }, tgt = { x: 0, y: 0, z: 10 };
let saved = null, lastFlight = -9, shake = 0, now = 0;
let particles = [], trail = [];
const mouse = { x: 0, y: 0, mode: null, spin: 0 };

function resize() {
  dpr = window.devicePixelRatio || 1; W = innerWidth; H = innerHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
}
const toWorld = (sx, sy, c = cam) => ({ x: (sx - W / 2) / c.z + c.x, y: (H / 2 - sy) / c.z + c.y });
const toScreen = (wx, wy) => ({ x: (wx - cam.x) * cam.z + W / 2, y: H / 2 - (wy - cam.y) * cam.z });

function fit() { tgt.z = W / (gap + 2 * TOWN_W + 6); tgt.x = 0; tgt.y = (0.22 * H) / tgt.z; }
function focusTown(s) { tgt.z = W / (TOWN_W + 8); tgt.x = s * (gap / 2 + TOWN_W / 2 - 1); tgt.y = (0.22 * H) / tgt.z; saved = null; }
function reset() { sim = new Sim({ gap, gravity }); lastMachine = null; particles = []; trail = []; saved = null; $('banner').style.display = 'none'; fit(); }

// ---------- input ----------
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  mouse.x = e.clientX; mouse.y = e.clientY;
  const p = toWorld(e.clientX, e.clientY);
  if (e.button === 0 && sim.grab(p.x, p.y)) { mouse.mode = 'obj'; canvas.style.cursor = 'grabbing'; }
  else { mouse.mode = 'pan'; saved = null; }
});
canvas.addEventListener('pointermove', (e) => {
  if (mouse.mode === 'pan') {
    tgt.x -= (e.clientX - mouse.x) / cam.z; tgt.y += (e.clientY - mouse.y) / cam.z;
    cam.x = tgt.x; cam.y = tgt.y;
  }
  mouse.x = e.clientX; mouse.y = e.clientY;
});
const endDrag = () => { sim.release(); mouse.mode = null; canvas.style.cursor = 'grab'; };
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const before = toWorld(e.clientX, e.clientY, tgt);
  const minZ = (W / (gap + 2 * TOWN_W + 6)) * 0.6;
  tgt.z = clamp(tgt.z * Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0016)), minZ, 110);
  tgt.x = before.x - (e.clientX - W / 2) / tgt.z; tgt.y = before.y - (H / 2 - e.clientY) / tgt.z;
  saved = null;
}, { passive: false });
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'q') mouse.spin = 1; if (k === 'e') mouse.spin = -1;
  if (k === '1') focusTown(-1); if (k === '2') focusTown(1);
  if (k === 'f') { fit(); saved = null; }
});
addEventListener('keyup', (e) => { const k = e.key.toLowerCase(); if (k === 'q' || k === 'e') mouse.spin = 0; });
addEventListener('resize', resize);

$('gap').oninput = (e) => { gap = +e.target.value; $('gapv').textContent = gap; reset(); };
$('grav').oninput = (e) => { gravity = +e.target.value; $('gravv').textContent = gravity; sim.setGravity(gravity); };
$('slow').onclick = (e) => { timeScale = timeScale === 1 ? 0.2 : 1; e.target.classList.toggle('on', timeScale !== 1); };
$('follow').onclick = (e) => { follow = !follow; e.target.classList.toggle('on', follow); };
$('fit').onclick = () => { fit(); saved = null; };
$('reset').onclick = reset;
for (const b of document.querySelectorAll('#spawn button')) b.onclick = () => {
  const s = cam.x < 0 ? -1 : 1, [a, c] = sim.townRange(s);
  sim.spawn(b.dataset.k, clamp(cam.x + (Math.random() - 0.5) * 2, a + 2, c - 2), 5 + Math.random() * 2);
};

let lastMachine = null;
const viewSide = () => (cam.x < 0 ? -1 : 1);
for (const b of document.querySelectorAll('#machines button[data-m]')) b.onclick = () => {
  const s = viewSide();
  sim.clearTown(s);
  lastMachine = sim.buildMachine(b.dataset.m, s, 8);
};
$('droph').oninput = (e) => { $('drophv').textContent = e.target.value; };
$('drop').onclick = () => { if (lastMachine) sim.spawn('boulder', lastMachine.strike, +$('droph').value); };
$('clear').onclick = () => { sim.clearTown(viewSide()); lastMachine = null; };

// ---------- particles ----------
function burst(x, y, n, type, speed) {
  if (particles.length > 500) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random());
    particles.push({ type, x, y, vx: Math.cos(a) * v, vy: Math.abs(Math.sin(a)) * v + (type === 'dust' ? 0.3 : 2), life: 1, rot: a, size: 0.08 + Math.random() * 0.14, hue: Math.random() });
  }
}
function handleEvents() {
  for (const ev of sim.events) {
    if (ev.type === 'impact') { burst(ev.x, ev.y - 0.2, Math.min(6, ev.power / 2.5) | 0, 'dust', 1.5); shake = Math.max(shake, Math.min(ev.power, 25) * 0.006); }
    if (ev.type === 'break' && (ev.kind === 'pebble' || ev.kind === 'stave')) { burst(ev.x, ev.y, 3, 'dust', 1); continue; }
    if (ev.type === 'break') { burst(ev.x, ev.y, 10, ['plank', 'longplank', 'barrel', 'stub', 'stave'].includes(ev.kind) ? 'wood' : 'stone', 5); shake = Math.max(shake, 0.12); }
    if (ev.type === 'splash') burst(ev.x, ev.y, 14, 'water', 7);
    if (ev.type === 'hurt') burst(ev.x, ev.y + 0.5, 8, 'star', 4);
  }
  sim.events.length = 0;
}

// ---------- background ----------
function ridge(x) { return 0.55 * (1 - Math.abs(Math.sin(x * 0.045 + 1.3))) + 0.3 * (1 - Math.abs(Math.sin(x * 0.11 + 4))) + 0.15 * Math.sin(x * 0.37); }
function drawSky() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#5d9bd0'); g.addColorStop(0.5, '#c4dde6'); g.addColorStop(0.8, '#f6dcae'); g.addColorStop(1, '#eec489');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const sx = W * 0.7 - cam.x * 0.4, sy = H * 0.2;
  const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 220);
  sg.addColorStop(0, 'rgba(255,250,220,1)'); sg.addColorStop(0.12, 'rgba(255,244,190,.9)'); sg.addColorStop(0.2, 'rgba(255,236,170,.35)'); sg.addColorStop(1, 'rgba(255,236,170,0)');
  ctx.fillStyle = sg; ctx.fillRect(sx - 220, sy - 220, 440, 440);
  for (let i = 0; i < 7; i++) { // clouds
    const cx = ((hash(i) * 2400 + now * (4 + hash(i + 9) * 5) - cam.x * 1.5) % (W + 500) + W + 500) % (W + 500) - 250;
    const cy = H * (0.08 + hash(i + 3) * 0.3), s = 40 + hash(i + 5) * 50;
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    for (let j = 0; j < 5; j++) { ctx.beginPath(); ctx.ellipse(cx + (j - 2) * s * 0.55, cy + (j % 2) * s * 0.12, s * (0.5 + hash(i * 7 + j) * 0.3), s * 0.3, 0, 0, 7); ctx.fill(); }
  }
  const horizon = Math.min(H, toScreen(0, 0).y + 10), zs = Math.pow(cam.z / 12, 0.4);
  for (const [f, amp, col, off] of [[0.12, 230, '#9db9c9', 0], [0.25, 150, '#7f9f9f', 300], [0.45, 85, '#63836f', 700]]) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W + 8; x += 8) ctx.lineTo(x, horizon - (25 + ridge((x - W / 2) / (zs * 3) + cam.x * f * 2 + off) * amp) * zs);
    ctx.lineTo(W, H); ctx.fill();
  }
}

function drawCastle(s) {
  const t = TEAM[s], cx = s * (gap / 2 + TOWN_W * 0.6) + (cam.x - s * (gap / 2 + TOWN_W * 0.6)) * 0.12;
  ctx.save(); ctx.translate(cx, 0);
  const wall = '#c2cbcc', shade = '#b0bbbd';
  const cren = (x0, x1, y, w = 1, h = 0.9) => { for (let x = x0; x < x1 - 0.01; x += w * 2) ctx.fillRect(x, y, w, h); };
  ctx.fillStyle = shade; ctx.fillRect(-13, 0, 26, 7.5); cren(-13, 13, 7.5);
  ctx.fillStyle = wall; ctx.fillRect(-4.5, 0, 9, 17); cren(-4.5, 4.5, 17);
  for (const tx of [-13, 11]) {
    ctx.fillStyle = wall; ctx.fillRect(tx - 1, 0, 4, 12.5);
    ctx.fillStyle = s < 0 ? '#8fa6c9' : '#cf9d98'; ctx.beginPath(); ctx.moveTo(tx - 1.7, 12.5); ctx.lineTo(tx + 3.7, 12.5); ctx.lineTo(tx + 1, 17.5); ctx.fill();
  }
  ctx.fillStyle = 'rgba(90,100,110,.5)';
  for (const [wx, wy] of [[-0.4, 12], [-2.6, 8.5], [1.8, 8.5], [-12.4, 8.5], [11.6, 8.5], [-8, 3.5], [6.5, 3.5]]) { ctx.fillRect(wx, wy, 0.8, 1.8); }
  ctx.beginPath(); ctx.arc(0, 2.2, 1.7, 0, Math.PI); ctx.fillRect(-1.7, 0, 3.4, 2.2); ctx.fill();
  ctx.strokeStyle = '#8a8f93'; ctx.lineWidth = 0.15; ctx.beginPath(); ctx.moveTo(0, 17.9); ctx.lineTo(0, 23); ctx.stroke();
  ctx.fillStyle = t.main; ctx.beginPath();
  const fl = Math.sin(now * 3 + s) * 0.3;
  ctx.moveTo(0, 23); ctx.quadraticCurveTo(1.5, 23.4 + fl, 3.2, 22.4 + fl); ctx.quadraticCurveTo(1.5, 22 - fl, 0, 21); ctx.fill();
  ctx.restore();
}

function drawTerrain() {
  const g = gap / 2, bottom = -GORGE_DEPTH - 5;
  let gr = ctx.createLinearGradient(0, 0, 0, -GORGE_DEPTH);
  gr.addColorStop(0, 'rgba(70,62,66,0)'); gr.addColorStop(0.06, 'rgba(70,62,66,.92)'); gr.addColorStop(0.3, '#3a3238'); gr.addColorStop(1, '#17141c');
  ctx.fillStyle = gr; ctx.fillRect(-g, bottom, gap, -bottom);
  const ry = -GORGE_DEPTH + 2; // river
  gr = ctx.createLinearGradient(0, ry, 0, bottom); gr.addColorStop(0, '#5aa2c8'); gr.addColorStop(1, '#234a66');
  ctx.fillStyle = gr; ctx.fillRect(-g, bottom, gap, ry - bottom);
  ctx.strokeStyle = 'rgba(220,240,250,.5)'; ctx.lineWidth = 0.12;
  for (let i = 0; i < gap / 2.5; i++) {
    const x = -g + ((i * 2.5 + now * (1.5 + hash(i) * 1.5)) % gap), y = ry - 0.3 - hash(i + 20) * 3;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 0.5, y + 0.2, x + 1, y); ctx.stroke();
  }
  gr = ctx.createLinearGradient(0, ry + 9, 0, ry); gr.addColorStop(0, 'rgba(230,240,245,0)'); gr.addColorStop(1, 'rgba(230,240,245,.45)');
  ctx.fillStyle = gr; ctx.fillRect(-g, ry, gap, 9);

  for (const s of [-1, 1]) {
    const x0 = s * g, x1 = s * (g + TOWN_W), far = s * (g + TOWN_W + 400);
    // mountain wall behind the town
    gr = ctx.createLinearGradient(0, WALL_H, 0, 0); gr.addColorStop(0, '#8e8f93'); gr.addColorStop(1, '#5d564d');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(x1, bottom);
    for (let y = 0; y <= WALL_H + 60; y += 3) ctx.lineTo(x1 + s * (hash(y + s * 5) * 1.6 + Math.max(0, y - WALL_H * 0.7) * 0.5), y);
    ctx.lineTo(far, WALL_H + 60); ctx.lineTo(far, bottom); ctx.fill();
    ctx.strokeStyle = 'rgba(30,25,20,.25)'; ctx.lineWidth = 0.12;
    for (let i = 0; i < 26; i++) {
      const y = 2 + hash(i * 3 + s) * (WALL_H - 4), x = x1 + s * (2 + hash(i + 40) * 3);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + s * (3 + hash(i) * 8), y + (hash(i + 7) - 0.3) * 3); ctx.stroke();
    }
    // plateau rock
    gr = ctx.createLinearGradient(0, 0, 0, bottom); gr.addColorStop(0, '#96805f'); gr.addColorStop(0.3, '#6e5c46'); gr.addColorStop(1, '#2f2823');
    ctx.fillStyle = gr; ctx.fillRect(Math.min(x0, far), bottom, Math.abs(far - x0), -bottom);
    ctx.strokeStyle = 'rgba(25,18,12,.22)'; ctx.lineWidth = 0.14;
    for (let i = 1; i < 15; i++) {
      const y = -i * 3.1 - hash(i + s * 9) * 1.2;
      ctx.beginPath(); ctx.moveTo(x0, y);
      for (let d = 4; d <= TOWN_W + 12; d += 4) ctx.lineTo(x0 + s * d, y + (hash(i * 13 + d) - 0.5) * 1.1);
      ctx.stroke();
    }
    gr = ctx.createLinearGradient(x0, 0, x0 + s * 5, 0); gr.addColorStop(0, 'rgba(20,14,10,.45)'); gr.addColorStop(1, 'rgba(20,14,10,0)');
    ctx.fillStyle = gr; ctx.fillRect(Math.min(x0, x0 + s * 5), bottom, 5, -bottom);
    // soil and grass
    const gx = Math.min(x0, x1 + s * 4), gw = TOWN_W + 4;
    ctx.fillStyle = '#5b4630'; ctx.fillRect(gx, -0.9, gw, 0.9);
    ctx.fillStyle = '#6fa046'; ctx.fillRect(gx, -0.38, gw, 0.38);
    ctx.fillStyle = '#8cbd58'; ctx.fillRect(gx, -0.1, gw, 0.1);
    ctx.fillStyle = '#6fa046';
    for (let i = 0; i < TOWN_W * 1.6; i++) {
      const x = x0 + s * (0.2 + (i / 1.6) + hash(i + s) * 0.4), h = 0.1 + hash(i * 3) * 0.16;
      ctx.beginPath(); ctx.moveTo(x - 0.07, 0); ctx.lineTo(x + hash(i) * 0.1 - 0.05, h); ctx.lineTo(x + 0.07, 0); ctx.fill();
    }
  }
}

// ---------- objects (drawn in local metres, y pointing down) ----------
const OUT = '#3a2a1c';
function stoneFill(a, b, y0, y1) { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; }
function drawWood(hx, hy, seed, lips) {
  if (lips) for (const sx of [-1, 1]) {
    ctx.fillStyle = '#8a5a2c'; ctx.fillRect(sx * (hx - 0.06) - 0.06, -hy - 0.24, 0.12, 0.26);
    ctx.strokeRect(sx * (hx - 0.06) - 0.06, -hy - 0.24, 0.12, 0.26);
  }
  ctx.fillStyle = stoneFill('#e0b072', '#a8713a', -hy, hy);
  ctx.fillRect(-hx, -hy, hx * 2, hy * 2);
  ctx.save(); ctx.strokeStyle = 'rgba(92,56,24,.4)'; ctx.lineWidth = 0.018;
  for (let i = 0; i < 3; i++) {
    const y = -hy + ((i + 1) * hy * 2) / 4, w = (hash(seed + i) - 0.5) * hy * 0.5;
    ctx.beginPath(); ctx.moveTo(-hx + 0.08, y); ctx.bezierCurveTo(-hx / 3, y + w, hx / 3, y - w, hx - 0.08, y); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(80,45,18,.4)';
  if (hx > 0.6) { ctx.beginPath(); ctx.ellipse((hash(seed + 5) - 0.5) * hx * 1.2, 0, 0.09, hy * 0.45, 0, 0, 7); ctx.fill(); }
  ctx.fillRect(-hx, -hy, 0.06, hy * 2); ctx.fillRect(hx - 0.06, -hy, 0.06, hy * 2);
  ctx.fillStyle = 'rgba(255,240,200,.35)'; ctx.fillRect(-hx, -hy, hx * 2, hy * 0.35);
  ctx.restore();
  ctx.strokeRect(-hx, -hy, hx * 2, hy * 2);
  if (lips) { ctx.fillStyle = '#4b4b52'; for (const sx of [-1, 1]) ctx.fillRect(sx * (hx - 0.3) - 0.04, -hy, 0.08, hy * 2); }
}
function speckle(seed, n, rx, ry) {
  for (let i = 0; i < n; i++) {
    const a = hash(seed + i) * 7, d = Math.sqrt(hash(seed + i * 3 + 1));
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,.22)' : 'rgba(40,36,30,.25)';
    ctx.beginPath(); ctx.arc(Math.cos(a) * d * rx * 0.8, Math.sin(a) * d * ry * 0.8, 0.02 + hash(seed + i * 5) * 0.03, 0, 7); ctx.fill();
  }
}
function drawBlock(hx, hy, seed) {
  ctx.fillStyle = stoneFill('#cfccc0', '#8d8a80', -hy, hy);
  ctx.fillRect(-hx, -hy, hx * 2, hy * 2);
  speckle(seed, 9, hx, hy);
  ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(-hx, -hy, hx * 2, 0.06); ctx.fillRect(-hx, -hy, 0.06, hy * 2);
  ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(-hx, hy - 0.07, hx * 2, 0.07); ctx.fillRect(hx - 0.07, -hy, 0.07, hy * 2);
  ctx.save(); ctx.strokeStyle = 'rgba(40,36,30,.4)'; ctx.lineWidth = 0.02;
  const cx = (hash(seed) - 0.5) * hx;
  ctx.beginPath(); ctx.moveTo(cx, -hy); ctx.lineTo(cx + 0.08, -hy * 0.3); ctx.lineTo(cx - 0.04, hy * 0.2); ctx.stroke(); ctx.restore();
  ctx.strokeRect(-hx, -hy, hx * 2, hy * 2);
}
function roundStone(r) { const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.05, 0, 0, r * 1.05); g.addColorStop(0, '#d2cfc4'); g.addColorStop(0.6, '#98958b'); g.addColorStop(1, '#625f58'); return g; }
function drawBoulder(r, seed) {
  ctx.fillStyle = roundStone(r); ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
  speckle(seed, 12, r, r);
  ctx.save(); ctx.strokeStyle = 'rgba(40,36,30,.4)'; ctx.lineWidth = 0.025;
  for (let i = 0; i < 3; i++) {
    const a = hash(seed + i * 9) * 7, d = r * (0.25 + hash(seed + i) * 0.4);
    ctx.beginPath(); ctx.arc(Math.cos(a) * d * 0.5, Math.sin(a) * d * 0.5, d, a, a + 1.1); ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke();
}
function drawPoly(pts, r, seed) {
  ctx.beginPath(); for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], -pts[i + 1]); ctx.closePath();
  ctx.fillStyle = roundStone(r); ctx.fill(); ctx.stroke();
  speckle(seed, 4, r * 0.7, r * 0.7);
}
function drawBarrel(r) {
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r); g.addColorStop(0, '#d39a58'); g.addColorStop(1, '#8a5a2c');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
  ctx.save(); ctx.clip(); ctx.strokeStyle = 'rgba(70,40,15,.45)'; ctx.lineWidth = 0.02;
  for (let x = -r + 0.13; x < r; x += 0.15) { ctx.beginPath(); ctx.moveTo(x, -r); ctx.lineTo(x, r); ctx.stroke(); }
  ctx.restore();
  ctx.save(); ctx.strokeStyle = '#4b4b52'; ctx.lineWidth = 0.07; ctx.beginPath(); ctx.arc(0, 0, r - 0.035, 0, 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(70,40,15,.6)'; ctx.lineWidth = 0.025; ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, 7); ctx.stroke(); ctx.restore();
  ctx.fillStyle = '#5e3d1c'; ctx.beginPath(); ctx.arc(r * 0.25, -r * 0.2, 0.05, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke();
}
function drawWedge(hx, hy, seed) {
  ctx.beginPath(); ctx.moveTo(-hx, hy); ctx.lineTo(hx, hy); ctx.lineTo(0, -hy); ctx.closePath();
  ctx.fillStyle = stoneFill('#c9c6ba', '#85827a', -hy, hy); ctx.fill();
  ctx.save(); ctx.clip(); speckle(seed, 8, hx * 0.6, hy * 0.6);
  ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 0.09; ctx.beginPath(); ctx.moveTo(-hx, hy); ctx.lineTo(0, -hy); ctx.stroke(); ctx.restore();
  ctx.beginPath(); ctx.moveTo(-hx, hy); ctx.lineTo(hx, hy); ctx.lineTo(0, -hy); ctx.closePath(); ctx.stroke();
}
function drawKing(o) {
  const t = TEAM[o.side] || TEAM[1], dead = o.dead;
  const robe = () => { ctx.beginPath(); ctx.moveTo(-0.33, 0.75); ctx.lineTo(-0.22, -0.2); ctx.lineTo(0.22, -0.2); ctx.lineTo(0.33, 0.75); ctx.closePath(); };
  ctx.fillStyle = t.dark; ctx.beginPath(); ctx.moveTo(-0.4, 0.75); ctx.lineTo(-0.3, -0.22); ctx.lineTo(0.3, -0.22); ctx.lineTo(0.4, 0.75); ctx.closePath(); ctx.fill(); ctx.stroke();
  const g = ctx.createLinearGradient(-0.3, 0, 0.3, 0); g.addColorStop(0, t.main); g.addColorStop(0.5, dead ? '#8b8b8b' : t.main); g.addColorStop(1, t.dark);
  ctx.fillStyle = g; robe(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f6f1e4'; ctx.fillRect(-0.055, -0.2, 0.11, 0.82); ctx.fillRect(-0.4, 0.61, 0.8, 0.14); ctx.strokeRect(-0.4, 0.61, 0.8, 0.14);
  ctx.fillStyle = '#2a2018';
  for (let i = 0; i < 6; i++) ctx.fillRect(-0.33 + i * 0.125, 0.65, 0.025, 0.06);
  for (let i = 0; i < 4; i++) ctx.fillRect(-0.012, -0.1 + i * 0.17, 0.025, 0.05);
  ctx.fillStyle = '#e2b23a'; ctx.fillRect(-0.265, 0.1, 0.53, 0.07); ctx.strokeRect(-0.265, 0.1, 0.53, 0.07);
  ctx.fillStyle = '#f0c9a0'; ctx.beginPath(); ctx.arc(0, -0.38, 0.2, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ece6da'; ctx.beginPath(); ctx.moveTo(-0.19, -0.33); ctx.quadraticCurveTo(0, 0.02, 0.19, -0.33); ctx.quadraticCurveTo(0, -0.2, -0.19, -0.33); ctx.fill(); ctx.stroke();
  ctx.save(); ctx.strokeStyle = '#2a2018'; ctx.fillStyle = '#2a2018'; ctx.lineWidth = 0.03;
  for (const ex of [-0.075, 0.075]) {
    if (dead) { ctx.beginPath(); ctx.moveTo(ex - 0.035, -0.46); ctx.lineTo(ex + 0.035, -0.39); ctx.moveTo(ex + 0.035, -0.46); ctx.lineTo(ex - 0.035, -0.39); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(ex, -0.42, 0.028, 0, 7); ctx.fill(); }
  }
  ctx.restore();
  ctx.fillStyle = '#f2c230'; ctx.beginPath();
  ctx.moveTo(-0.19, -0.54); ctx.lineTo(-0.19, -0.7); ctx.lineTo(-0.095, -0.62); ctx.lineTo(0, -0.75); ctx.lineTo(0.095, -0.62); ctx.lineTo(0.19, -0.7); ctx.lineTo(0.19, -0.54); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.arc(0, -0.6, 0.03, 0, 7); ctx.fill();
  if (o.hurtT > 0) { ctx.fillStyle = `rgba(255,50,30,${o.hurtT * 1.6})`; robe(); ctx.fill(); ctx.beginPath(); ctx.arc(0, -0.38, 0.2, 0, 7); ctx.fill(); }
}
function drawObject(o, held) {
  const k = o.k;
  ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.angle); ctx.scale(1, -1);
  ctx.strokeStyle = OUT; ctx.lineWidth = 0.04; ctx.lineJoin = 'round';
  if (held) { ctx.shadowColor = '#fff3a0'; ctx.shadowBlur = 16 * dpr; }
  if (o.kind === 'king') drawKing(o);
  else if (o.kind === 'block' || o.kind === 'halfblock') drawBlock(k.hx, k.hy, o.seed);
  else if (o.kind === 'boulder') drawBoulder(k.r, o.seed);
  else if (k.pts) drawPoly(k.pts, k.r, o.seed);
  else if (o.kind === 'barrel') drawBarrel(k.r);
  else if (o.kind === 'wedge') drawWedge(k.hx, k.hy, o.seed);
  else drawWood(k.hx, k.hy, o.seed, k.lips);
  const wear = k.tough ? o.dmg / k.tough : 0;
  if (wear > 0.2) { // cracks that grow as the part soaks up hits
    const ex = (k.r || k.hx) * 0.85, ey = (k.r || k.hy) * 0.85, n = wear > 0.75 ? 3 : wear > 0.45 ? 2 : 1;
    ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(25,18,12,.8)'; ctx.lineWidth = 0.035;
    for (let i = 0; i < n; i++) {
      const x0 = (hash(o.seed + i * 4) - 0.5) * ex * 1.4;
      ctx.beginPath(); ctx.moveTo(x0, -ey);
      ctx.lineTo(x0 + (hash(o.seed + i + 1) - 0.5) * ex * 0.5, -ey * 0.3); ctx.lineTo(x0 + (hash(o.seed + i + 2) - 0.5) * ex * 0.5, ey * 0.3); ctx.lineTo(x0 + (hash(o.seed + i + 3) - 0.5) * ex * 0.4, ey);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawParticles() {
  for (const p of particles) {
    const a = Math.max(0, p.life);
    if (p.type === 'dust') { ctx.fillStyle = `rgba(214,198,170,${a * 0.5})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (2.4 - a * 1.4), 0, 7); ctx.fill(); continue; }
    if (p.type === 'water') { ctx.fillStyle = `rgba(215,238,250,${a})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 1.3, 0, 7); ctx.fill(); continue; }
    if (p.type === 'star') { ctx.fillStyle = `rgba(255,214,60,${a})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.7, 0, 7); ctx.fill(); continue; }
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot + p.life * 6); ctx.globalAlpha = Math.min(1, a * 2);
    ctx.fillStyle = p.type === 'wood' ? (p.hue > 0.5 ? '#c8935a' : '#8a5a2c') : (p.hue > 0.5 ? '#b8b5aa' : '#7d7a72');
    ctx.fillRect(-p.size, -p.size * 0.3, p.size * 2, p.size * 0.6); ctx.restore();
  }
}

function drawHud() { // health bar: under the king, only after a hit or when health is low
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const s of [-1, 1]) {
    const k = sim.kings[s]; if (!k || k.gone) continue;
    const since = sim.time - (k.lastHurt ?? -99);
    const a = k.hp <= 30 ? 0.7 : 0.7 * clamp(4 - since, 0, 1); // visible ~3 s after a hit, then fades over 1 s
    if (a <= 0) continue;
    const w = clamp(cam.z * 1.6, 36, 90), h = Math.max(4, w * 0.11), p = toScreen(k.x, k.y - 0.75), x = p.x - w / 2, y = p.y + 6;
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(30,22,14,.85)'; ctx.beginPath(); ctx.roundRect(x - 2, y - 2, w + 4, h + 4, 4); ctx.fill();
    ctx.fillStyle = k.hp > 50 ? '#58b84a' : k.hp > 25 ? '#e2a630' : '#d0402e';
    if (k.hp > 0) { ctx.beginPath(); ctx.roundRect(x, y, (w * k.hp) / 100, h, 2); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
}

// ---------- main loop ----------
let last = performance.now(), acc = 0, frame = 0;
function tick(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t; now += dt; frame++;
  if (mouse.mode === 'obj') {
    const p = toWorld(mouse.x, mouse.y); sim.moveDrag(p.x, p.y);
    if (sim.drag) sim.drag.spin = mouse.spin; else endDrag();
  }
  acc += dt * timeScale;
  for (let n = 0; acc >= DT && n < 8; n++, acc -= DT) sim.step();
  if (acc > DT * 8) acc = 0;
  handleEvents();

  let flying = false;
  for (const o of sim.objects) {
    const v = o.body.linvel(), sp = Math.hypot(v.x, v.y);
    if (sp > 9 && o.y > 1.5 && o !== (sim.drag && sim.drag.obj)) { flying = true; if (frame % 2 === 0) trail.push({ x: o.x, y: o.y, life: 1 }); }
  }
  if (flying) lastFlight = now;
  if (follow && mouse.mode !== 'pan') {
    if (flying && !saved) { saved = { ...tgt }; fit(); }
    else if (saved && now - lastFlight > 1.6) { Object.assign(tgt, saved); saved = null; }
  }
  for (const s of [-1, 1]) { const k = sim.kings[s]; if (k && k.dead && $('banner').style.display !== 'block') { $('banner').textContent = `The ${TEAM[s].name} king has fallen!`; $('banner').style.display = 'block'; } }

  const e = 1 - Math.exp(-dt * 7);
  cam.x += (tgt.x - cam.x) * e; cam.y += (tgt.y - cam.y) * e; cam.z += (tgt.z - cam.z) * e;
  for (const p of particles) {
    p.life -= dt * (p.type === 'dust' ? 1.3 : 0.9); p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.type === 'dust') { p.vx *= 0.94; p.vy *= 0.94; } else p.vy -= 15 * dt;
  }
  particles = particles.filter((p) => p.life > 0);
  for (const p of trail) p.life -= dt * 0.08;
  trail = trail.filter((p) => p.life > 0);
  shake *= Math.exp(-dt * 9);

  drawSky();
  const sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
  ctx.setTransform(dpr * cam.z, 0, 0, -dpr * cam.z, dpr * (W / 2 - (cam.x + sx) * cam.z), dpr * (H / 2 + (cam.y + sy) * cam.z));
  drawCastle(-1); drawCastle(1);
  drawTerrain();
  for (const p of trail) { ctx.fillStyle = `rgba(255,255,255,${p.life * 0.7})`; ctx.beginPath(); ctx.arc(p.x, p.y, 0.12, 0, 7); ctx.fill(); }
  const held = sim.drag && sim.drag.obj;
  if (held) { // reach limits for the town being built in
    const [a, b] = sim.townRange(sim.drag.side);
    ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 2 / cam.z; ctx.setLineDash([0.5, 0.5]);
    ctx.beginPath(); ctx.moveTo(a, 0); ctx.lineTo(a, REACH_H); ctx.lineTo(b, REACH_H); ctx.lineTo(b, 0); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const o of sim.objects) if (o !== held) drawObject(o, false);
  if (held) drawObject(held, true);
  drawParticles();
  drawHud();
  requestAnimationFrame(tick);
}

await initPhysics();
resize(); reset();
if (location.search.includes('left')) focusTown(-1);
const pm = new URLSearchParams(location.search).get('m'); // test hooks for screenshots
if (pm) { sim.clearTown(-1); lastMachine = sim.buildMachine(pm, -1, 8); }
if (location.search.includes('hurt')) sim._hurt(sim.kings[-1], 45);
if (location.search.includes('right')) focusTown(1);
cam.x = tgt.x; cam.y = tgt.y; cam.z = tgt.z;
window.__game = { get sim() { return sim; }, cam, tgt, focusTown, fit };
requestAnimationFrame(tick);
