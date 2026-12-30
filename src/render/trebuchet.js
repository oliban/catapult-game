// Drawing the trebuchet.
import { TEAM, drawShot } from './sprites.js';
import { pose, PIVOT_H, PIVOT_AHEAD, SIZE } from '../game/treb.js';
import { drawBlob, hash, TAU } from './util.js';

// s: progress of the swing, load: how full the counterweight is, ammo: what sits in the sling (or null)
export function drawTrebuchet(ctx, side, x, y, { s, load, ammo, now, active, shake = 0 }) {
  const t = TEAM[side], dir = -side, p = pose(s);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1); // local +x points at the enemy
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (active) { ctx.globalCompositeOperation = 'lighter'; drawBlob(ctx, t.rgb, PIVOT_AHEAD - 0.5, 0.25, 3.6 + Math.sin(now * 3) * 0.2, 0.3); ctx.globalCompositeOperation = 'source-over'; }

  const beam = (x1, y1, x2, y2, w, col = '#8a5a2e') => {
    ctx.strokeStyle = '#241409'; ctx.lineWidth = w + 0.1; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,220,160,.25)'; ctx.lineWidth = w * 0.3; ctx.beginPath(); ctx.moveTo(x1, y1 + w * 0.2); ctx.lineTo(x2, y2 + w * 0.2); ctx.stroke();
  };
  // banner behind the machine
  beam(PIVOT_AHEAD + 1.9, 0.1, PIVOT_AHEAD + 1.9, 3.2, 0.09, '#5b4634');
  const fl = Math.sin(now * 4 + side) * 0.14, bx = PIVOT_AHEAD + 1.9;
  ctx.fillStyle = t.main; ctx.strokeStyle = t.dark; ctx.lineWidth = 0.06;
  ctx.beginPath(); ctx.moveTo(bx, 3.2); ctx.quadraticCurveTo(bx + 0.55, 3.35 + fl, bx + 1.15, 3 + fl); ctx.lineTo(bx + 0.85, 2.8 + fl * 0.6); ctx.lineTo(bx + 1.1, 2.5 + fl); ctx.quadraticCurveTo(bx + 0.55, 2.7 - fl, bx, 2.5); ctx.fill(); ctx.stroke();

  ctx.translate(PIVOT_AHEAD + Math.sin(now * 40) * shake * 0.08, 0);
  ctx.scale(SIZE, SIZE);
  // the frame: two A-shaped uprights on a sledge
  beam(-1.25, 0.35, 0, PIVOT_H, 0.24, '#6f4522');
  beam(1.25, 0.35, 0, PIVOT_H, 0.24, '#6f4522');
  beam(-0.65, 1.45, 0.65, 1.45, 0.15, '#6f4522');
  beam(-4.3, 0.3, 1.9, 0.3, 0.34); // sledge, with the trough the sling slides along
  // counterweight: a great basket hung from the short arm, filling with rocks
  const hang = { x: p.end.x, y: p.end.y - 0.35 };
  beam(p.end.x, p.end.y, hang.x, hang.y, 0.1, '#4a3a2a');
  ctx.fillStyle = '#5a3a20'; ctx.strokeStyle = '#1b1008'; ctx.lineWidth = 0.09;
  const rocks = Math.round(load * 9);
  for (let i = 0; i < rocks; i++) {
    const rx = hang.x - 0.48 + (i % 3) * 0.48 + (hash(i) - 0.5) * 0.12, ry = hang.y - 0.95 + Math.floor(i / 3) * 0.34 + 0.22;
    ctx.fillStyle = i % 2 ? '#8f8a84' : '#a7a29a'; ctx.beginPath(); ctx.arc(rx, ry, 0.24, 0, TAU); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(90,58,32,.93)';
  ctx.beginPath(); ctx.moveTo(hang.x - 0.8, hang.y - 0.25); ctx.lineTo(hang.x - 0.58, hang.y - 1.1); ctx.lineTo(hang.x + 0.58, hang.y - 1.1); ctx.lineTo(hang.x + 0.8, hang.y - 0.25); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#3a2412'; ctx.lineWidth = 0.08;
  for (const dx of [-0.3, 0.3]) { ctx.beginPath(); ctx.moveTo(hang.x + dx * 1.2, hang.y - 0.27); ctx.lineTo(hang.x + dx, hang.y - 1.07); ctx.stroke(); }
  // the arm, tapering toward the tip
  beam(p.end.x, p.end.y, 0, PIVOT_H, 0.4, '#a06a34');
  beam(0, PIVOT_H, p.tip.x, p.tip.y, 0.24, '#a06a34');
  ctx.fillStyle = '#3b3038'; ctx.strokeStyle = '#241409'; ctx.lineWidth = 0.07;
  ctx.beginPath(); ctx.arc(0, PIVOT_H, 0.2, 0, TAU); ctx.fill(); ctx.stroke();
  // sling
  if (ammo) {
    ctx.strokeStyle = '#e0c88e'; ctx.lineWidth = 0.06;
    for (const off of [-0.12, 0.12]) { ctx.beginPath(); ctx.moveTo(p.tip.x, p.tip.y); ctx.lineTo(p.stone.x + off, p.stone.y); ctx.stroke(); }
    ctx.save(); ctx.translate(p.stone.x, p.stone.y); ctx.scale(dir, -1);
    drawShot(ctx, ammo, 0.42, now);
    ctx.restore();
    ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 0.14;
    ctx.beginPath(); ctx.arc(p.stone.x, p.stone.y, 0.5, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  } else {
    ctx.strokeStyle = '#e0c88e'; ctx.lineWidth = 0.06;
    ctx.beginPath(); ctx.moveTo(p.tip.x, p.tip.y); ctx.quadraticCurveTo(p.tip.x + Math.sin(now * 6) * 0.2, p.tip.y - 0.8, p.tip.x + Math.sin(now * 4) * 0.35, p.tip.y - 1.3); ctx.stroke();
  }
  // the crewman on the trigger rope
  ctx.translate(-2.9, 0); ctx.scale(1 / SIZE, 1 / SIZE); ctx.translate(2.9, 0);
  const cx = -2.9, hop = active ? 0 : Math.abs(Math.sin(now * 2 + side)) * 0.03;
  ctx.strokeStyle = '#2a1a12'; ctx.lineWidth = 0.14; ctx.beginPath(); ctx.moveTo(cx - 0.18, 0.45); ctx.lineTo(cx, 0.85 + hop); ctx.lineTo(cx + 0.18, 0.45); ctx.stroke();
  ctx.fillStyle = t.main; ctx.lineWidth = 0.06; ctx.beginPath(); ctx.moveTo(cx - 0.28, 0.78); ctx.lineTo(cx - 0.14, 1.32); ctx.lineTo(cx + 0.14, 1.32); ctx.lineTo(cx + 0.28, 0.78); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e8b48c'; ctx.beginPath(); ctx.arc(cx, 1.52, 0.19, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.restore();
}
