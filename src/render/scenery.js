// Sky, weather, mountains, cliffs and the gorge.
import { TOWN_W, GORGE_DEPTH } from '../sim/defs.js';
import { clamp, hash, rnd, TAU, drawBlob } from './util.js';

const ridge = (x) => 0.55 * (1 - Math.abs(Math.sin(x * 0.011 + 1.3))) + 0.3 * (1 - Math.abs(Math.sin(x * 0.027 + 4))) + 0.1 * Math.sin(x * 0.083) + 0.04 * Math.sin(x * 0.31);

export class Scenery {
  constructor() {
    this.weather = [];
    this.flash = 0;
    this.nextFlash = 4;
    this.birds = Array.from({ length: 6 }, (_, i) => ({ x: hash(i) * 1.4, y: 0.12 + hash(i + 3) * 0.22, v: 0.012 + hash(i + 5) * 0.014 }));
  }

  // ---------- sky: drawn in screen space ----------
  sky(ctx, glow, theme, cam, W, H, now, dt) {
    const horizon = clamp(cam.screenY(0), H * 0.35, H * 1.1);
    const g = ctx.createLinearGradient(0, 0, 0, horizon);
    theme.sky.forEach((c, i) => g.addColorStop(i / (theme.sky.length - 1), c));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    if (theme.stars) {
      for (let i = 0; i < 170; i++) {
        const x = (hash(i) * W * 1.2 - cam.x * 0.3 + W * 1.2) % (W * 1.2), y = hash(i + 500) * horizon * 0.75;
        const tw = 0.45 + 0.55 * Math.sin(now * (1 + hash(i + 3) * 2) + i);
        ctx.fillStyle = `rgba(255,255,255,${tw * (0.3 + hash(i + 9) * 0.6)})`;
        const s = hash(i + 7) > 0.93 ? 2.2 : 1.2;
        ctx.fillRect(x, y, s, s);
      }
    }

    const sun = theme.sun;
    if (sun.r) {
      const sx = W * sun.x - cam.x * 0.5, sy = Math.min(H * sun.y, horizon - 40);
      ctx.globalCompositeOperation = 'lighter';
      drawBlob(ctx, sun.color, sx, sy, sun.r * 7, 0.35);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = `rgb(${sun.color})`;
      ctx.beginPath(); ctx.arc(sx, sy, sun.r, 0, TAU); ctx.fill();
      if (sun.moon) {
        ctx.fillStyle = 'rgba(150,165,205,.45)';
        for (const [dx, dy, r] of [[-0.3, -0.2, 0.22], [0.25, 0.15, 0.3], [-0.1, 0.45, 0.13], [0.4, -0.35, 0.12]]) {
          ctx.beginPath(); ctx.arc(sx + dx * sun.r, sy + dy * sun.r, r * sun.r, 0, TAU); ctx.fill();
        }
      }
      drawBlob(glow, sun.color, sx, sy, sun.r * 3, 0.9);
      // slow god rays
      if (!sun.moon) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.translate(sx, sy);
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * TAU + now * 0.015 + hash(i) * 0.5, w = 0.04 + hash(i + 2) * 0.06;
          const len = Math.max(W, H) * 0.8;
          const rg = ctx.createRadialGradient(0, 0, sun.r, 0, 0, len);
          rg.addColorStop(0, `rgba(${sun.color},${0.1 + 0.04 * Math.sin(now * 0.7 + i)})`);
          rg.addColorStop(1, `rgba(${sun.color},0)`);
          ctx.fillStyle = rg;
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, len, a - w, a + w); ctx.fill();
        }
        ctx.restore();
      }
    }

    // clouds
    for (let i = 0; i < 9; i++) {
      const span = W + 600;
      const cx = (((hash(i) * 2400 + now * (4 + hash(i + 9) * 8) - cam.x * 2) % span) + span) % span - 300;
      const cy = horizon * (0.04 + hash(i + 3) * 0.42), s = 46 + hash(i + 5) * 70;
      ctx.fillStyle = theme.clouds;
      ctx.globalAlpha = 0.5 + hash(i + 11) * 0.45;
      ctx.beginPath();
      for (let j = 0; j < 6; j++) {
        const ex = cx + (j - 2.5) * s * 0.5, ey = cy - Math.sin((j / 5) * Math.PI) * s * 0.22 * (0.6 + hash(i * 7 + j));
        ctx.moveTo(ex + s * 0.6, ey);
        ctx.ellipse(ex, ey, s * (0.42 + hash(i * 7 + j) * 0.3), s * 0.27, 0, 0, TAU);
      }
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // mountains in three layers of parallax
    const zs = Math.pow(cam.z / 14, 0.35);
    [[0.1, 260, 0, 0], [0.22, 165, 300, 1], [0.42, 70, 700, 2]].forEach(([f, amp, off, layer]) => {
      const base = horizon + layer * 14 * zs;
      const yAt = (x) => base - (20 + ridge((x - W / 2) / (zs * 3) + cam.x * f * 3 + off) * amp) * zs;
      ctx.fillStyle = theme.mountains[layer];
      ctx.beginPath(); ctx.moveTo(0, H);
      for (let x = 0; x <= W + 8; x += 6) ctx.lineTo(x, yAt(x));
      ctx.lineTo(W, H); ctx.fill();
      if (theme.snowCaps && layer < 2) {
        ctx.fillStyle = 'rgba(248,252,255,.85)';
        ctx.beginPath();
        const line = base - amp * zs * 0.6;
        for (let x = 0; x <= W + 8; x += 6) ctx.lineTo(x, Math.min(yAt(x), line));
        for (let x = W + 8; x >= 0; x -= 6) { const y = yAt(x); ctx.lineTo(x, y < line ? y + (line - y) * 0.45 + hash(x) * 4 : line); }
        ctx.fill();
      }
      if (layer === 2) { // a pine forest on the nearest ridge
        ctx.fillStyle = theme.mountains[2];
        const scroll = cam.x * f * 3 * zs * 3, step = 13 * zs;
        for (let i = Math.floor((scroll - W) / step); i * step - scroll < W; i++) {
          const x = i * step - scroll + W / 2 * 0;
          if (x < -20 || x > W + 20 || hash(i) < 0.3) continue;
          const y = yAt(x) + 5, h = (14 + hash(i + 1) * 22) * zs;
          ctx.beginPath(); ctx.moveTo(x - h * 0.28, y); ctx.lineTo(x, y - h); ctx.lineTo(x + h * 0.28, y); ctx.fill();
        }
      }
      if (layer < 2) this.landmarks(ctx, glow, theme, yAt, W, cam.x * f * 3 * zs * 3, zs, layer, now);
      // mist between layers
      const mg = ctx.createLinearGradient(0, base - 90 * zs, 0, base + 40);
      mg.addColorStop(0, `rgba(${theme.fog},0)`);
      mg.addColorStop(1, `rgba(${theme.fog},${0.38 - layer * 0.08})`);
      ctx.fillStyle = mg;
      ctx.fillRect(0, base - 90 * zs, W, H);
    });

    // birds
    if (!theme.stars) {
      ctx.strokeStyle = 'rgba(30,30,45,.55)';
      ctx.lineWidth = 2;
      for (const b of this.birds) {
        b.x = (b.x + b.v * dt) % 1.4;
        const x = (b.x - 0.2) * W - cam.x * 1.2, y = b.y * H + Math.sin(now * 0.8 + b.x * 9) * 8, f = Math.sin(now * 7 + b.v * 900) * 4;
        ctx.beginPath(); ctx.moveTo(x - 8, y - f); ctx.quadraticCurveTo(x - 3, y - 3, x, y); ctx.quadraticCurveTo(x + 3, y - 3, x + 8, y - f); ctx.stroke();
      }
    }

    // lightning
    if (theme.weather === 'rain') {
      this.nextFlash -= dt;
      if (this.nextFlash < 0) { this.flash = 1; this.nextFlash = rnd(9, 4); this.boltX = rnd(0.9, 0.1); this.onThunder?.(); }
      if (this.flash > 0) {
        this.flash -= dt * 2.6;
        const a = Math.max(0, this.flash);
        ctx.fillStyle = `rgba(200,215,255,${a * 0.28})`;
        ctx.fillRect(0, 0, W, H);
        if (a > 0.5) {
          let x = this.boltX * W, y = 0;
          for (const c of [ctx, glow]) {
            c.strokeStyle = `rgba(230,240,255,${a})`; c.lineWidth = 3;
          }
          const pts = [[x, y]];
          for (let i = 0; y < horizon - 80; i++) { x += (hash(i + this.boltX * 99) - 0.5) * 60; y += 30; pts.push([x, y]); }
          for (const c of [ctx, glow]) { c.beginPath(); pts.forEach(([px, py]) => c.lineTo(px, py)); c.stroke(); }
        }
      }
    }
  }

  // ruined towers, keeps and windmills on the far ridges
  landmarks(ctx, glow, theme, yAt, W, scroll, zs, layer, now) {
    const gap = (layer ? 560 : 760) * zs;
    for (let i = Math.floor((scroll - 300) / gap); i * gap - scroll < W + 300; i++) {
      const x = i * gap - scroll + hash(i * 7 + layer) * gap * 0.5;
      if (x < -200 || x > W + 200) continue;
      const s = (layer ? 1.15 : 0.8) * zs, y = Math.max(yAt(x - 30 * s), yAt(x), yAt(x + 30 * s)) + 4;
      ctx.fillStyle = theme.mountains[layer];
      const kind = Math.floor(hash(i * 13 + layer * 5) * 3);
      if (kind === 2) { // windmill
        ctx.beginPath(); ctx.moveTo(x - 16 * s, y); ctx.lineTo(x - 9 * s, y - 62 * s); ctx.lineTo(x + 9 * s, y - 62 * s); ctx.lineTo(x + 16 * s, y); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x - 12 * s, y - 62 * s); ctx.lineTo(x, y - 78 * s); ctx.lineTo(x + 12 * s, y - 62 * s); ctx.fill();
        ctx.strokeStyle = theme.mountains[layer]; ctx.lineWidth = 5 * s;
        for (let b = 0; b < 4; b++) {
          const a = now * 0.5 + i + (b * Math.PI) / 2;
          ctx.beginPath(); ctx.moveTo(x, y - 62 * s); ctx.lineTo(x + Math.cos(a) * 46 * s, y - 62 * s + Math.sin(a) * 46 * s); ctx.stroke();
        }
      } else {
        const towers = kind === 0 ? [[-34, 56, 16], [-10, 92, 22], [18, 70, 18], [40, 44, 14]] : [[-8, 80, 18]];
        for (const [dx, h, w] of towers) {
          ctx.fillRect(x + dx * s - (w * s) / 2, y - h * s, w * s, h * s);
          ctx.beginPath(); ctx.moveTo(x + dx * s - w * s * 0.75, y - h * s); ctx.lineTo(x + dx * s, y - (h + w * 1.5) * s); ctx.lineTo(x + dx * s + w * s * 0.75, y - h * s); ctx.fill();
        }
        if (kind === 0) ctx.fillRect(x - 36 * s, y - 34 * s, 78 * s, 34 * s);
        if (theme.stars || theme.torches) { // lit windows
          for (const [dx, h] of towers) {
            ctx.fillStyle = 'rgba(255,205,110,.85)';
            ctx.fillRect(x + dx * s - 2 * s, y - h * s * 0.72, 4 * s, 7 * s);
            drawBlob(glow, '255,190,90', x + dx * s, y - h * s * 0.72 + 3 * s, 14 * s, 0.6);
          }
        }
      }
    }
  }

  // ---------- weather: screen space, drawn over the world ----------
  drawWeather(ctx, glow, theme, W, H, dt, now, wind) {
    const kind = theme.weather;
    const want = { rain: 260, snow: 160, petals: 40, pollen: 36, embers: 50, fireflies: 34 }[kind] || 0;
    while (this.weather.length < want) this.weather.push({ x: rnd(W), y: rnd(H), s: rnd(1, 0.4), p: rnd(TAU) });
    if (this.weather.length > want) this.weather.length = want;
    const drift = wind * 14;
    for (const p of this.weather) {
      if (kind === 'rain') {
        p.y += 900 * p.s * dt; p.x += (90 + drift * 4) * dt;
        ctx.strokeStyle = `rgba(190,210,235,${0.28 * p.s})`; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 3 - wind, p.y - 18 * p.s); ctx.stroke();
      } else if (kind === 'snow') {
        p.y += 45 * p.s * dt; p.x += (Math.sin(now + p.p) * 18 + drift) * dt;
        ctx.fillStyle = `rgba(255,255,255,${0.75 * p.s})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, 2.6 * p.s, 0, TAU); ctx.fill();
      } else if (kind === 'petals') {
        p.y += 30 * p.s * dt; p.x += (28 + drift + Math.sin(now * 1.3 + p.p) * 26) * dt;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(now * p.s * 2 + p.p);
        ctx.fillStyle = 'rgba(255,190,200,.85)'; ctx.beginPath(); ctx.ellipse(0, 0, 4.5 * p.s, 2.4 * p.s, 0, 0, TAU); ctx.fill(); ctx.restore();
      } else if (kind === 'embers') {
        p.y -= 28 * p.s * dt; p.x += (Math.sin(now + p.p) * 20 + drift) * dt;
        const a = 0.4 + 0.4 * Math.sin(now * 3 + p.p);
        ctx.fillStyle = `rgba(255,170,70,${a})`; ctx.fillRect(p.x, p.y, 2.4 * p.s, 2.4 * p.s);
        drawBlob(glow, '255,140,50', p.x, p.y, 7 * p.s, a);
      } else if (kind === 'fireflies') {
        p.x += (Math.sin(now * 0.7 + p.p) * 16 + drift * 0.3) * dt; p.y += Math.cos(now * 0.9 + p.p * 2) * 12 * dt;
        const a = Math.max(0, Math.sin(now * 1.6 + p.p * 3));
        const y = H * 0.45 + (p.y % (H * 0.45));
        drawBlob(ctx, '210,255,140', p.x, y, 5 * p.s, a);
        drawBlob(glow, '190,255,110', p.x, y, 11 * p.s, a * 0.8);
      } else {
        p.x += (10 + drift + Math.sin(now + p.p) * 10) * dt; p.y += Math.sin(now * 0.6 + p.p) * 9 * dt;
        ctx.fillStyle = 'rgba(255,250,200,.45)'; ctx.beginPath(); ctx.arc(p.x, p.y, 1.8 * p.s, 0, TAU); ctx.fill();
      }
      if (p.y > H + 20) p.y = -20;
      if (p.y < -20) p.y = H + 20;
      if (p.x > W + 20) p.x = -20;
      if (p.x < -20) p.x = W + 20;
    }
  }

  // ---------- terrain: drawn in world space (y up) ----------
  terrain(ctx, glow, theme, world, now) {
    const g = world.gap / 2, bottom = -GORGE_DEPTH - 30, ry = -GORGE_DEPTH + 3;
    // depth of the gorge
    let gr = ctx.createLinearGradient(0, 4, 0, -GORGE_DEPTH);
    gr.addColorStop(0, `rgba(${theme.fog},0)`);
    gr.addColorStop(0.35, `rgba(${theme.fog},.18)`);
    gr.addColorStop(1, theme.rock[2]);
    ctx.fillStyle = gr;
    ctx.fillRect(-g - 1, bottom, world.gap + 2, -bottom + 4);

    // river
    gr = ctx.createLinearGradient(0, ry, 0, ry - 12);
    gr.addColorStop(0, theme.water[0]); gr.addColorStop(1, theme.water[1]);
    ctx.fillStyle = gr;
    ctx.fillRect(-g, bottom, world.gap, ry - bottom);
    ctx.strokeStyle = 'rgba(255,255,255,.45)';
    ctx.lineWidth = 0.14;
    for (let i = 0; i < world.gap / 2; i++) {
      const x = -g + ((i * 2.3 + now * (1.5 + hash(i) * 2)) % world.gap), y = ry - 0.4 - hash(i + 20) * 6;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 0.6, y + 0.22, x + 1.3, y); ctx.stroke();
    }

    for (const s of [-1, 1]) this.cliff(ctx, theme, world, s, now);
    for (const o of world.obstacles) this.pillar(ctx, theme, o);

    // waterfall off the right-hand cliff
    const wx = g - 0.1, top = world.ground(1) - 7;
    for (let i = 0; i < 3; i++) {
      gr = ctx.createLinearGradient(0, top, 0, ry);
      gr.addColorStop(0, 'rgba(225,245,255,.75)'); gr.addColorStop(1, 'rgba(225,245,255,.12)');
      ctx.strokeStyle = gr; ctx.lineWidth = 0.28 - i * 0.06;
      ctx.setLineDash([1.6 + i, 0.5 + i * 0.3]);
      ctx.lineDashOffset = -now * (9 + i * 3);
      ctx.beginPath(); ctx.moveTo(wx, top);
      ctx.bezierCurveTo(wx - 1.6 - i * 0.4, top - 1, wx - 2 - i * 0.3, top - 8, wx - 2.2 - i * 0.4, ry);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    for (let i = 0; i < 6; i++) drawBlob(ctx, '235,248,255', wx - 2.3 + Math.sin(now * 2 + i) * 1.2, ry + hash(i) * 1.2, 1.5 + hash(i + 3), 0.4);

    // drifting mist
    for (let i = 0; i < 16; i++) {
      const x = -g + ((hash(i) * world.gap + now * (0.4 + hash(i + 2))) % world.gap);
      const y = -12 - hash(i + 4) * (GORGE_DEPTH - 18);
      drawBlob(ctx, theme.fog, x, y, 4 + hash(i + 6) * 7, 0.13);
    }
  }

  cliff(ctx, theme, world, s, now) {
    const g = world.gap / 2, top = world.ground(s), bottom = -GORGE_DEPTH - 30;
    const x0 = s * g, far = s * (g + TOWN_W + 500), wall = s * (g + TOWN_W);
    const [hi, mid, low] = theme.rock;
    const face = (y) => x0 + s * (y > top - 1.2 ? 0 : (hash(Math.round(y / 2.6) * 3 + s * 11) - 0.35) * 0.9);

    let gr = ctx.createLinearGradient(0, top, 0, -GORGE_DEPTH);
    gr.addColorStop(0, hi); gr.addColorStop(0.35, mid); gr.addColorStop(1, low);
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.moveTo(x0, top);
    for (let y = top - 1.3; y > bottom; y -= 2.6) ctx.lineTo(face(y), y);
    ctx.lineTo(x0, bottom); ctx.lineTo(far, bottom); ctx.lineTo(far, top);
    ctx.fill();

    // strata and cracks
    ctx.strokeStyle = 'rgba(15,8,12,.3)'; ctx.lineWidth = 0.16;
    for (let i = 1; i < 17; i++) {
      const y = top - i * 2.9 - hash(i + s * 9) * 1.2;
      ctx.beginPath(); ctx.moveTo(face(y), y);
      for (let d = 4; d <= TOWN_W + 24; d += 4) ctx.lineTo(x0 + s * d, y + (hash(i * 13 + d) - 0.5) * 1.3);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,240,220,.07)';
    for (let i = 0; i < 40; i++) {
      const x = x0 + s * (0.5 + hash(i * 5 + s) * (TOWN_W + 16)), y = top - 2 - hash(i * 7) * 34, w = 0.8 + hash(i) * 2.4;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y + 0.2); ctx.lineTo(x + w * 0.7, y - 0.9); ctx.lineTo(x + 0.2, y - 0.7); ctx.fill();
    }
    gr = ctx.createLinearGradient(x0, 0, x0 + s * 6, 0);
    gr.addColorStop(0, 'rgba(10,6,14,.45)'); gr.addColorStop(1, 'rgba(10,6,14,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(Math.min(x0, x0 + s * 6), bottom, 6, top - bottom - 1);

    // cliff behind the town
    gr = ctx.createLinearGradient(0, top + 38, 0, top);
    gr.addColorStop(0, hi); gr.addColorStop(1, mid);
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.moveTo(wall, top);
    for (let y = top + 3; y <= top + 38; y += 3) ctx.lineTo(wall + s * (hash(y + s * 5) * 1.5 + Math.max(0, y - top - 24) * 0.4), y);
    for (let d = 4; d < 40; d += 4) ctx.lineTo(wall + s * (6 + d), top + 40 + hash(d + s) * 6 + d * 0.3);
    ctx.lineTo(far, top + 62); ctx.lineTo(far, top);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15,8,12,.28)';
    for (let i = 0; i < 22; i++) {
      const y = top + 2 + hash(i * 3 + s) * 34, x = wall + s * (1.5 + hash(i + 40) * 4);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + s * (3 + hash(i) * 9), y + (hash(i + 7) - 0.3) * 3); ctx.stroke();
    }

    // turf
    const gx = Math.min(x0, wall + s * 2), gw = TOWN_W + 2;
    ctx.fillStyle = '#4a3727'; ctx.fillRect(gx, top - 1, gw, 1);
    ctx.fillStyle = theme.grass[0]; ctx.fillRect(gx, top - 0.45, gw, 0.45);
    ctx.fillStyle = theme.grass[1]; ctx.fillRect(gx, top - 0.13, gw, 0.13);
    for (let i = 0; i < TOWN_W * 2.4; i++) {
      const x = x0 + s * (0.15 + i / 2.4 + hash(i + s) * 0.3), h = 0.12 + hash(i * 3) * 0.24;
      const sway = Math.sin(now * 1.7 + i * 0.7) * 0.06 + world.wind * 0.03;
      ctx.fillStyle = theme.grass[i % 3 ? 0 : 1];
      ctx.beginPath(); ctx.moveTo(x - 0.08, top - 0.03); ctx.lineTo(x + sway, top + h); ctx.lineTo(x + 0.08, top - 0.03); ctx.fill();
      if (!theme.snowCaps && i % 11 === 5) {
        ctx.fillStyle = ['#ffe36b', '#fff', '#ff8fa8'][(i % 3)];
        ctx.beginPath(); ctx.arc(x + sway, top + h + 0.04, 0.07, 0, TAU); ctx.fill();
      }
    }
    // hanging vines on the gorge face
    if (!theme.snowCaps) {
      ctx.strokeStyle = theme.grass[0]; ctx.lineWidth = 0.09;
      for (let i = 0; i < 6; i++) {
        const x = x0 - s * 0.04 + s * i * 0.02, y = top - 0.4, len = 1.2 + hash(i + s * 3) * 4;
        const sway = Math.sin(now + i) * 0.2;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x - s * (0.3 + i * 0.12), y - len * 0.5, x - s * (0.1 + i * 0.1) + sway, y - len); ctx.stroke();
      }
    } else {
      ctx.fillStyle = 'rgba(225,245,255,.85)';
      for (let i = 0; i < 12; i++) {
        const x = x0 - s * 0.02 + s * i * 0.12, len = 0.4 + hash(i + s) * 1.4;
        ctx.beginPath(); ctx.moveTo(x - 0.09, top - 0.4); ctx.lineTo(x + 0.09, top - 0.4); ctx.lineTo(x, top - 0.4 - len); ctx.fill();
      }
    }
  }

  // a rock slung on chains: clearly something you can shoot under
  hanging(ctx, theme, o) {
    const [hi, mid, low] = theme.rock;
    const hw = o.w / 2, hh = o.h / 2, top = o.y + hh, bottom = o.y - hh;
    ctx.strokeStyle = '#2b2628'; ctx.lineWidth = 0.28; ctx.setLineDash([0.55, 0.22]);
    for (const k of [-0.7, 0.7]) { ctx.beginPath(); ctx.moveTo(o.x + k * hw, top - 0.3); ctx.lineTo(o.x + k * hw * 2.2, top + 80); ctx.stroke(); }
    ctx.setLineDash([]);
    const gr = ctx.createLinearGradient(o.x - hw, top, o.x + hw, bottom);
    gr.addColorStop(0, hi); gr.addColorStop(0.5, mid); gr.addColorStop(1, low);
    ctx.fillStyle = gr; ctx.strokeStyle = 'rgba(15,8,12,.8)'; ctx.lineWidth = 0.16;
    ctx.beginPath();
    ctx.moveTo(o.x - hw, top);
    ctx.lineTo(o.x + hw, top);
    ctx.lineTo(o.x + hw + 0.3, o.y);
    ctx.lineTo(o.x + hw * 0.96, bottom);
    for (let i = 1; i < 6; i++) ctx.lineTo(o.x + hw - (i / 6) * o.w, bottom + (i % 2 ? 0.05 : 0.4));
    ctx.lineTo(o.x - hw * 0.96, bottom);
    ctx.lineTo(o.x - hw - 0.3, o.y);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(15,8,12,.35)';
    for (let y = bottom + 1.6; y < top; y += 2) { ctx.beginPath(); ctx.moveTo(o.x - hw, y); ctx.lineTo(o.x, y + hash(y) - 0.5); ctx.lineTo(o.x + hw, y + hash(y + 3) - 0.5); ctx.stroke(); }
    ctx.fillStyle = '#4b4650';
    ctx.fillRect(o.x - hw - 0.35, o.y - 0.3, o.w + 0.7, 0.6);
    for (let x = -hw; x <= hw; x += 1.4) { ctx.fillStyle = '#8a8490'; ctx.beginPath(); ctx.arc(o.x + x, o.y, 0.14, 0, TAU); ctx.fill(); }
  }

  pillar(ctx, theme, o) {
    if (o.y - o.h / 2 > 2) return this.hanging(ctx, theme, o);
    const [hi, mid, low] = theme.rock;
    const top = o.y + o.h / 2, bottom = -GORGE_DEPTH - 20, hw = o.w / 2;
    const gr = ctx.createLinearGradient(o.x - hw, 0, o.x + hw, 0);
    gr.addColorStop(0, hi); gr.addColorStop(0.55, mid); gr.addColorStop(1, low);
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.moveTo(o.x - hw, top);
    ctx.lineTo(o.x + hw, top);
    for (let y = top - 3; y > bottom; y -= 3) ctx.lineTo(o.x + hw + hash(y) * 0.7 + (top - y) * 0.03, y);
    ctx.lineTo(o.x + hw + 2, bottom); ctx.lineTo(o.x - hw - 2, bottom);
    for (let y = bottom; y < top; y += 3) ctx.lineTo(o.x - hw - hash(y + 2) * 0.7 - (top - y) * 0.03, y);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15,8,12,.3)'; ctx.lineWidth = 0.16;
    for (let y = top - 2.5; y > bottom + 10; y -= 3.2) { ctx.beginPath(); ctx.moveTo(o.x - hw, y); ctx.lineTo(o.x, y + hash(y) - 0.5); ctx.lineTo(o.x + hw, y + hash(y + 1) - 0.5); ctx.stroke(); }
    ctx.fillStyle = theme.grass[0]; ctx.fillRect(o.x - hw, top - 0.4, o.w, 0.4);
    ctx.fillStyle = theme.grass[1]; ctx.fillRect(o.x - hw, top - 0.12, o.w, 0.12);
  }
}
