// The fortify phase and the workshop: place pieces so they rest on whatever is below the cursor.
import { CATAPULT_D } from '../sim/defs.js';

export const PIECES = {
  beam: { name: 'Beam', mat: 'wood', w: 3.2, h: 0.42, cost: 2 },
  post: { name: 'Post', mat: 'wood', w: 0.42, h: 2.2, cost: 1 },
  block: { name: 'Stone', mat: 'stone', w: 1, h: 0.7, cost: 2 },
  pillar: { name: 'Pillar', mat: 'stone', w: 0.6, h: 2.2, cost: 3 },
  slab: { name: 'Slab', mat: 'stone', w: 3, h: 0.45, cost: 4 },
  ice: { name: 'Ice', mat: 'ice', w: 1, h: 1, cost: 1 },
  keg: { name: 'Powder', mat: 'powder', w: 0.8, h: 0.95, cost: 2 },
};

const extents = (o) => {
  const c = Math.abs(Math.cos(o.angle)), s = Math.abs(Math.sin(o.angle));
  return { hx: (o.w * c + o.h * s) / 2, hy: (o.w * s + o.h * c) / 2 };
};

// Where the piece would land with the cursor at (x, y).
export function placement(world, side, piece, x, y, rotated) {
  const w = rotated ? piece.h : piece.w, h = rotated ? piece.w : piece.h;
  let support = world.ground(side);
  for (const o of world.objects) {
    if (o.type === 'shot') continue;
    const e = extents(o);
    if (Math.abs(o.x - x) >= w / 2 + e.hx - 0.04) continue;
    const top = o.y + e.hy;
    if (o.y - e.hy < y + 0.2) support = Math.max(support, top);
  }
  const cy = support + h / 2 + 0.002;
  const d = x * side - world.gap / 2;
  let ok = d - w / 2 > CATAPULT_D + 2.4 && d + w / 2 < 29.6 && cy + h / 2 < world.ground(side) + 16;
  for (const o of world.objects) {
    if (!ok || o.type === 'shot') continue;
    const e = extents(o);
    if (Math.abs(o.x - x) < w / 2 + e.hx - 0.06 && Math.abs(o.y - cy) < h / 2 + e.hy - 0.06) ok = false;
  }
  return { x, y: cy, w, h, ok };
}

// The computer spends the same budget: blocks dropped where there is room, mostly shielding its king.
export function fortifyFor(world, side, budget, rand) {
  const king = world.kings[side]?.[0];
  if (!king) return 0;
  const kingD = king.x * side - world.gap / 2;
  let placed = 0;
  for (let tries = 0; tries < 60 && budget > 0; tries++) {
    const kind = rand() < 0.7 ? 'block' : 'ice';
    const piece = PIECES[kind];
    if (piece.cost > budget) break;
    // a column or two in front of the king, on the gorge side
    const d = kingD - 2.8 - Math.floor(rand() * 2) * 1.15;
    const x = world.at(side, d);
    const at = placement(world, side, piece, x, world.ground(side) + 14, false);
    if (!at.ok || at.y > world.ground(side) + 4.5) continue;
    world.addPiece(piece.mat, at.x, at.y, piece.w, piece.h);
    budget -= piece.cost;
    placed++;
  }
  return placed;
}
