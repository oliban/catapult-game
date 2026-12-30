// The computer opponent: picks a target, solves the ballistic arc and then misses a bit, less each turn.
import { GRAVITY, MAX_SPEED, MIN_SPEED, DT, AMMO } from './defs.js';

// Height of the path when it reaches x = tx, or null if it hits something on the way.
export function flyTo(world, x, y, vx, vy, tx, ignore) {
  const dir = Math.sign(tx - x);
  const step = DT * 3;
  for (let i = 0; i < 700; i++) {
    vx += world.wind * step;
    x += vx * step;
    y += vy * step;
    vy -= GRAVITY * step;
    if ((x - tx) * dir >= 0) return { y, t: i * step };
    if (y < -20 || (i > 8 && world.solidAt(x, y))) return null;
    if (ignore && i % 3 === 0 && ignore(x, y)) return null;
  }
  return null;
}

// Speed needed to pass through (tx, ty) at the given elevation, or null.
export function solve(world, side, tx, ty, elevation, ignore) {
  const p = world.launchPoint(side);
  const dir = -side;
  const vel = (v) => [dir * v * Math.cos(elevation), v * Math.sin(elevation)];
  let lo = MIN_SPEED, hi = MAX_SPEED;
  for (let i = 0; i < 18; i++) {
    const v = (lo + hi) / 2;
    const r = flyTo(world, p.x, p.y, ...vel(v), tx);
    if (!r || r.y < ty) lo = v;
    else hi = v;
  }
  const v = (lo + hi) / 2;
  const r = flyTo(world, p.x, p.y, ...vel(v), tx, ignore);
  if (!r || Math.abs(r.y - ty) > 1.2) return null;
  return { speed: v, elevation, vx: vel(v)[0], vy: vel(v)[1], t: r.t };
}

export class Gunner {
  // skill 0..1
  constructor(side, skill = 0.5, rand = Math.random) {
    this.side = side;
    this.skill = skill;
    this.rand = rand;
    this.turns = 0;
  }

  chooseAmmo(ammo) {
    const specials = Object.keys(ammo).filter((k) => k !== 'stone' && ammo[k] > 0);
    if (specials.length && this.rand() < 0.35 + this.skill * 0.4) return specials[(this.rand() * specials.length) | 0];
    return ammo.stone > 0 ? 'stone' : specials[0];
  }

  aim(world, ammo) {
    const kind = this.chooseAmmo(ammo);
    const foe = -this.side;
    const kings = (world.kings[foe] || []).filter((k) => !k.dead);
    const kegs = world.objects.filter((o) => o.mat === 'powder' && Math.sign(o.x) === foe);
    let target = kings[(this.rand() * kings.length) | 0] || { x: world.at(foe, 15), y: world.ground(foe) + 2 };
    if (kegs.length && this.rand() < this.skill * 0.4) target = kegs[(this.rand() * kegs.length) | 0];
    const tx = target.x, ty = target.y + 0.4;

    // don't shoot into our own walls
    const own = world.objects.filter((o) => o.type !== 'shot' && Math.sign(o.x) === this.side);
    const blocked = (x, y) => own.some((o) => Math.abs(o.x - x) < o.w / 2 + 0.6 && Math.abs(o.y - y) < o.h / 2 + 0.6);
    const options = [];
    for (let deg = 26; deg <= 68; deg += 6) {
      const s = solve(world, this.side, tx, ty, (deg * Math.PI) / 180, blocked);
      if (s) options.push(s);
    }
    let shot = options[(this.rand() * options.length) | 0];
    if (!shot) shot = { speed: 28, elevation: 0.85, t: 2.5 };

    const miss = (1 - this.skill) * Math.pow(0.78, this.turns) + 0.012;
    this.turns++;
    const speed = shot.speed * (1 + (this.rand() * 2 - 1) * miss * 0.22);
    const elevation = shot.elevation + (this.rand() * 2 - 1) * miss * 0.1;
    const vx = -this.side * speed * Math.cos(elevation), vy = speed * Math.sin(elevation);

    // when to use the mid-air trick, in seconds after launch
    const at = { split: 0.62, rain: 0.7, detonate: 0.985, boost: 0.55, slam: 0.86 }[AMMO[kind].ability];
    const abilityAt = at && this.rand() < 0.25 + this.skill * 0.6 ? shot.t * at : null;
    return { kind, vx, vy, speed, elevation, abilityAt, flightTime: shot.t, target };
  }
}
