// Ammo icons are painted with the same code as the real projectiles.
import { drawShot } from '../render/sprites.js';
import { makeCanvas } from '../render/util.js';

const cache = {};
export function ammoIcon(kind) {
  if (!cache[kind]) {
    const c = makeCanvas(72, 72), g = c.getContext('2d');
    g.translate(36, kind === 'fire' || kind === 'bomb' ? 42 : 36);
    g.scale(36, 36);
    drawShot(g, kind, kind === 'iron' ? 0.55 : 0.66, 0.1);
    cache[kind] = c.toDataURL();
  }
  return cache[kind];
}
