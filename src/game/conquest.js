// Conquest: an endless march. Every round a new castle is raised, a little nastier than the last.
import { builder } from '../sim/castles.js';

export function seeded(seed) {
  let s = (seed % 2147483646) + 1;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

// Raises a random but always stable castle and puts the king somewhere inside it.
export function raise(world, side, round, rand) {
  const b = builder(world, side);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const mats = round < 2 ? ['wood'] : round < 4 ? ['wood', 'wood', 'ice', 'stone'] : ['wood', 'ice', 'stone', 'stone'];
  const towers = Math.min(3, 1 + Math.floor((round + 1) / 2));
  const kingTower = Math.floor(rand() * towers);
  if (round >= 2) b.stack('stone', 9, 0, Math.min(6, 1 + Math.floor(round / 2) + Math.floor(rand() * 2)), 1.1, 0.7);
  for (let t = 0; t < towers; t++) {
    const d = 13.5 + t * 5.2;
    const floors = 1 + Math.floor(rand() * Math.min(3, 1 + round / 2));
    const kingFloor = t === kingTower ? Math.floor(rand() * floors) : -1;
    let y = 0, width = 3.8;
    for (let f = 0; f < floors; f++) {
      const mat = pick(mats), top = y;
      y = b.room(mat, d, y, width, 2.2, rand() < 0.3 ? 'wood' : mat);
      if (f === kingFloor) b.king(d, top);
      else if (rand() < 0.3) b.keg(d, top);
      width = Math.max(2.4, width - 0.5);
    }
    if (rand() < 0.35) b.put('gold', d, y, 0.8, 0.8);
    else if (rand() < 0.6) b.battlements('stone', d, y, width);
  }
}

export function conquestConfig(round, ammo, seed) {
  const rand = seeded(seed * 31 + round * 977);
  const gap = 22 + Math.min(18, round * 2.2) + Math.floor(rand() * 5);
  const rise = round < 2 ? 0 : Math.round(rand() * 6 - 3);
  const specials = ['cluster', 'fire', 'bomb', 'iron'];
  return {
    gap,
    heights: [0, rise],
    wind: round < 3 ? 0 : Math.round((rand() * 6 - 3) * 10) / 10,
    obstacles: round >= 4 && rand() < 0.35 ? [{ x: 0, y: -15, w: 5 + rand() * 3, h: 40 + rand() * 8 }] : [],
    balloons: [[(rand() - 0.5) * gap * 0.6, 12 + rand() * 10, specials[Math.floor(rand() * 4)]]],
    seed: 1 + Math.floor(rand() * 1e6),
    endless: true,
    build: (world) => raise(world, 1, round, rand),
    sides: { '-1': { castle: null, ammo }, 1: { castle: null, ammo: {} } },
  };
}
