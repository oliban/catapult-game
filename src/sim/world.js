// The physics world: terrain, castle pieces, kings, projectiles, damage, fire and explosions.
// No DOM in this file, so it runs headless in tests.
import RAPIER from '@dimforge/rapier2d-compat';
import {
  DT, GRAVITY, TOWN_W, GORGE_DEPTH, KING_DMG_PER_KJ, LAUNCH_H, CATAPULT_D, MATERIALS, AMMO, toughness,
} from './defs.js';

let ready;
export function initPhysics() { return (ready ||= RAPIER.init()); }

const BURN_DPS = 0.22; // share of a piece's toughness that fire eats per second
const SPREAD_EVERY = 1.1;
// collision bits: each side's castle has its own, so a fresh throw can be let past the thrower's walls
const SIDE_BIT = { '-1': 2, 1: 4 };
const GHOST = 0.5; // seconds a trebuchet stone takes to clear its own town
const FUSE = 0.6;
const SWARM = { life: 5, speed: 5, sting: 15 }; // seconds, m/s, damage per second // seconds a powder keg lasts once the flames reach it

export class World {
  constructor({ gap = 30, heights = [0, 0], obstacles = [], wind = 0, seed = 1 } = {}) {
    this.gap = gap;
    this.heights = { '-1': heights[0], 1: heights[1] };
    this.obstacles = obstacles;
    this.wind = wind;
    this.rw = new RAPIER.World({ x: 0, y: -GRAVITY });
    this.rw.timestep = DT;
    this.rw.integrationParameters.numSolverIterations = 8;
    this.eq = new RAPIER.EventQueue(true);
    this.objects = [];
    this.balloons = [];
    this.swarms = [];
    this.byCollider = new Map();
    this.lastHit = new Map();
    this.events = [];
    this.kings = {};
    this.time = 0;
    this.nextId = 1;
    this.armed = false; // no damage until the castles have settled
    this.drag = null;
    this._seed = seed;
    this._terrain();
  }

  rand() { this._seed = (this._seed * 16807) % 2147483647; return this._seed / 2147483647; }

  // ---------- terrain ----------
  edge(side) { return side * (this.gap / 2); }
  at(side, d) { return side * (this.gap / 2 + d); } // d metres back from the gorge edge
  ground(side) { return this.heights[side]; }
  townRange(side) {
    const a = this.gap / 2 + 0.4, b = this.gap / 2 + TOWN_W - 0.6;
    return side < 0 ? [-b, -a] : [a, b];
  }
  launchPoint(side) {
    const m = this.releaseAt; // set when the machines are trebuchets: their slings are higher than a catapult's spoon
    return { x: this.at(side, CATAPULT_D) - side * (m?.ahead || 0), y: this.ground(side) + (m?.up ?? LAUNCH_H) };
  }

  _static(x, y, hx, hy) {
    const b = this.rw.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y));
    this.rw.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy).setFriction(0.9).setRestitution(0.02), b);
  }

  _terrain() {
    const depth = GORGE_DEPTH + 10;
    for (const s of [-1, 1]) {
      const top = this.ground(s);
      this._static(this.at(s, TOWN_W / 2), top - depth / 2, TOWN_W / 2, depth / 2);
      this._static(this.at(s, TOWN_W + 5), top + 8, 5, 30); // cliff behind the town
    }
    for (const o of this.obstacles) this._static(o.x, o.y, o.w / 2, o.h / 2);
  }

  // Supply balloons drift over the gorge; whoever shoots one down gets what it carries.
  addBalloon(x, y, reward) { this.balloons.push({ x, y, y0: y, r: 1.3, reward, phase: this.rand() * 7 }); }

  _balloons() {
    for (const b of this.balloons) {
      b.y = b.y0 + Math.sin(this.time * 0.9 + b.phase) * 1.2;
      for (const s of this.objects) {
        if (b.popped || s.gone || s.type !== 'shot' || Math.hypot(s.x - b.x, s.y - b.y) > b.r + s.r) continue;
        b.popped = true;
        this.events.push({ type: 'balloon', x: b.x, y: b.y, reward: b.reward, side: s.side });
      }
    }
    if (this.balloons.some((b) => b.popped)) this.balloons = this.balloons.filter((b) => !b.popped);
  }

  // True when the point is inside the ground or a fixed obstacle.
  solidAt(x, y) {
    for (const s of [-1, 1]) {
      const d = x * s - this.gap / 2;
      if (d >= 0 && y <= this.ground(s)) return true;
      if (d >= TOWN_W && y <= this.ground(s) + 38) return true;
    }
    return this.obstacles.some((o) => Math.abs(x - o.x) <= o.w / 2 && Math.abs(y - o.y) <= o.h / 2);
  }

  // ---------- spawning ----------
  _add(obj, desc, x, y, angle) {
    const body = this.rw.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y).setRotation(angle).setCcdEnabled(true)
        .setAngularDamping(obj.type === 'shot' ? 0.6 : 0.1));
    const col = this.rw.createCollider(desc.setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
      .setContactForceEventThreshold(1500), body);
    if (obj.type !== 'shot' && SIDE_BIT[Math.sign(x)]) col.setCollisionGroups((SIDE_BIT[Math.sign(x)] << 16) | 0xffff);
    Object.assign(obj, {
      collider: col, id: this.nextId++, body, handle: col.handle, x, y, angle, pvx: 0, pvy: 0, pw: 0, dmg: 0, born: this.time,
      seed: this.rand() * 1000, mass: body.mass(), gone: false, burn: 0, home: Math.sign(x),
    });
    this.byCollider.set(col.handle, obj);
    this.objects.push(obj);
    return obj;
  }

  addPiece(mat, x, y, w, h, angle = 0) {
    const m = MATERIALS[mat];
    const desc = RAPIER.ColliderDesc.cuboid(w / 2, h / 2).setDensity(m.density).setFriction(m.friction).setRestitution(m.rest);
    return this._add({ type: 'piece', mat, w, h, tough: toughness(mat, w, h) }, desc, x, y, angle);
  }

  addKing(side, x, y) {
    const desc = RAPIER.ColliderDesc.cuboid(0.45, 0.8).setDensity(50).setFriction(0.8).setRestitution(0.02);
    const k = this._add({ type: 'king', side, w: 0.9, h: 1.6, hp: 100, hurtT: 0, dead: false }, desc, x, y, 0);
    (this.kings[side] ||= []).push(k);
    return k;
  }

  addShot(kind, side, x, y, vx, vy) {
    const a = AMMO[kind];
    const desc = RAPIER.ColliderDesc.ball(a.r).setDensity(a.mass / (Math.PI * a.r * a.r)).setFriction(0.7).setRestitution(a.bounce ?? 0.12);
    const s = this._add({ type: 'shot', kind, side, r: a.r, used: false, hit: false, rest: 0, after: 0 }, desc, x, y, 0);
    s.body.setLinvel({ x: vx, y: vy }, true);
    s.body.setAngvel(-vx * 0.25, true);
    return s;
  }

  launch(side, kind, vx, vy, from) {
    for (const k of Object.values(this.kings).flat()) { k.taken = 0; k.saved = false; }
    const p = from || this.launchPoint(side);
    const s = this.addShot(kind, side, p.x, p.y, vx, vy);
    // a sling releases from over the thrower's own castle, which must not catch the stone on its way out
    if (this.releaseAt && vx * side < 0) {
      s.ghost = true;
      s.collider.setCollisionGroups((1 << 16) | (0xffff & ~SIDE_BIT[side]));
    }
    this.events.push({ type: 'launch', x: p.x, y: p.y, side, kind });
    return s;
  }

  // The player's mid-air trick. Returns true if it did something.
  ability(shot) {
    if (!shot || shot.gone || shot.used || shot.hit) return false;
    const a = AMMO[shot.kind].ability;
    if (!a) return false;
    shot.used = true;
    const v = shot.body.linvel(), { x, y } = shot.body.translation();
    this.events.push({ type: 'ability', ability: a, x, y, kind: shot.kind });
    if (a === 'slam') shot.body.setLinvel({ x: v.x * 0.15, y: -34 }, true);
    if (a === 'boost') {
      const sp = Math.hypot(v.x, v.y) || 1;
      shot.body.setLinvel({ x: (v.x / sp) * 48, y: (v.y / sp) * 48 }, true);
      shot.boosted = true;
    }
    if (a === 'split') {
      this._remove(shot);
      const sp = Math.hypot(v.x, v.y) || 1, nx = -v.y / sp, ny = v.x / sp;
      for (const t of [-1, 0, 1]) {
        const c = this.addShot('shard', shot.side, x + nx * t * 0.85, y + ny * t * 0.85, v.x + nx * t * 3.2, v.y + ny * t * 3.2);
        c.parent = shot.id;
      }
    }
    if (a === 'rain') {
      this._remove(shot);
      for (let i = 0; i < 9; i++) {
        const c = this.addShot('ember', shot.side, x + (i % 3 - 1) * 0.5, y + (Math.floor(i / 3) - 1) * 0.5,
          v.x * (0.55 + i * 0.09), v.y * 0.5 + (this.rand() - 0.5) * 4);
        c.parent = shot.id;
      }
    }
    if (a === 'detonate') this._burst(shot);
    return true;
  }

  shots() { return this.objects.filter((o) => o.type === 'shot' && !o.gone); }

  // ---------- removal ----------
  _remove(o) {
    if (o.gone) return;
    o.gone = true;
    this.byCollider.delete(o.handle);
    this.rw.removeRigidBody(o.body);
    if (this.drag?.obj === o) this.drag = null;
  }

  // ---------- explosions and fire ----------
  ignite(o) {
    if (o.gone || o.burn > 0 || !(o.type === 'piece' && MATERIALS[o.mat].burns)) return;
    o.burn = 0.001;
    this.events.push({ type: 'ignite', x: o.x, y: o.y });
  }

  explode(x, y, { r, power, push, fire = false }) {
    this.events.push({ type: fire ? 'firebomb' : 'explosion', x, y, r });
    this._cookOff(x, y, r);
    for (const o of this.objects.slice()) {
      if (o.gone) continue;
      const p = o.body.translation();
      const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy);
      const reach = r + (o.type === 'piece' ? Math.max(o.w, o.h) * 0.35 : 0.3);
      // flames find powder a little further out than the blow itself carries
      if (fire && this.armed && o.mat === 'powder' && d <= reach + 1.2) this.ignite(o);
      if (d > reach) continue;
      const f = 1 - (d / reach) * 0.75;
      const nx = d > 0.01 ? dx / d : 0, ny = d > 0.01 ? dy / d : 1;
      const imp = push * f * Math.min(1, o.mass / 60 + 0.25);
      o.body.applyImpulse({ x: nx * imp, y: (ny + 0.35) * imp }, true);
      if (!this.armed) continue;
      if (o.type === 'king') this._hurt(o, power * f * (fire ? 1.6 : 1.5));
      else if (o.type === 'piece') o.dmg += power * f;
      if (fire) this.ignite(o);
    }
  }

  // supply balloons with powder aboard, and powder bombs in flight, are set off by anything nearby that burns or bursts
  _cookOff(x, y, r) {
    if (!this.armed) return;
    const near = (o, more) => Math.hypot(o.x - x, o.y - y) <= r + more;
    for (const b of this.balloons.filter((b) => b.reward === 'bomb' && !b.popped && near(b, b.r))) {
      b.popped = true;
      this.balloons = this.balloons.filter((other) => other !== b);
      this.explode(b.x, b.y, AMMO.bomb.burst);
    }
    for (const s of this.objects.filter((o) => o.type === 'shot' && o.kind === 'bomb' && !o.gone && near(o, o.r))) if (!s.gone) this._burst(s);
  }

  _burst(shot) {
    const { x, y } = shot.body.translation();
    this._remove(shot);
    this.explode(x, y, AMMO[shot.kind].burst);
  }

  _swarms() {
    for (const z of this.swarms) {
      z.t -= DT;
      const prey = (this.kings[-z.side] || []).filter((k) => !k.dead && !k.gone)
        .sort((a, b) => Math.hypot(a.x - z.x, a.y - z.y) - Math.hypot(b.x - z.x, b.y - z.y))[0];
      if (!prey) continue;
      const dx = prey.x - z.x, dy = prey.y - z.y, d = Math.hypot(dx, dy);
      if (d > 0.3) { z.x += (dx / d) * SWARM.speed * DT; z.y += (dy / d) * SWARM.speed * DT; }
      if (d < 1.3) this._hurt(prey, SWARM.sting * DT, true);
    }
    this.swarms = this.swarms.filter((z) => z.t > 0);
  }

  _fire() {
    const burning = [];
    for (const o of this.objects) if (o.burn > 0 && !o.gone) burning.push(o);
    for (const o of burning) {
      o.burn += DT;
      o.dmg += o.tough * BURN_DPS * DT;
      if (o.mat === 'powder' && o.burn >= FUSE) o.dmg = Math.max(o.dmg, o.tough);
      // powder beside a flame needs no luck to catch
      for (const n of this.objects) if (n.mat === 'powder' && !n.gone && !n.burn && Math.hypot(n.x - o.x, n.y - o.y) < Math.max(o.w, o.h) / 2 + 1) this.ignite(n);
      this._cookOff(o.x, o.y, Math.max(o.w, o.h) / 2);
      if (o.burn < SPREAD_EVERY) continue;
      o.burn -= SPREAD_EVERY;
      if (this.rand() < 0.45) continue;
      const reach = Math.max(o.w, o.h) / 2 + 0.6;
      for (const n of this.objects) {
        if (n === o || n.gone) continue;
        if (Math.hypot(n.x - o.x, n.y - o.y) < reach + Math.max(n.w || 1, n.h || 1) * 0.3 && this.rand() < 0.5) this.ignite(n);
      }
    }
    for (const list of Object.values(this.kings)) for (const k of list) {
      if (!k.gone && !k.dead && burning.some((o) => Math.hypot(o.x - k.x, o.y - k.y) < 1.7)) this._hurt(k, 9 * DT, true);
    }
  }

  _hurt(k, dmg, quiet = false) {
    if (k.dead || !this.armed || this.decided) return;
    // falling into the gorge is beyond any helm
    if (dmg < 1000) {
      dmg /= this.armor?.[k.side] || 1;
      if (this.helm) {
        const room = this.helm - (k.taken || 0);
        if (dmg > room) {
          if (!k.saved && !quiet) this.events.push({ type: 'helm', x: k.x, y: k.y, side: k.side });
          k.saved = true;
          dmg = Math.max(0, room);
        }
        if (dmg <= 0) return;
        k.taken = (k.taken || 0) + dmg;
      }
    }
    k.hp = Math.max(0, k.hp - dmg);
    k.lastHurt = this.time;
    if (!quiet) { k.hurtT = 0.4; this.events.push({ type: 'hurt', x: k.x, y: k.y, power: dmg, side: k.side }); }
    if (k.hp <= 0) { k.dead = true; this.events.push({ type: 'kingdown', x: k.x, y: k.y, side: k.side, king: k }); }
  }

  // ---------- stepping ----------
  step() {
    this._applyDrag();
    this.objects = this.objects.filter((o) => !o.gone);
    for (const o of this.objects) {
      if (o.ghost && this.time - o.born > GHOST) { o.ghost = false; o.collider.setCollisionGroups((1 << 16) | 0xffff); }
      const v = o.body.linvel();
      o.pvx = v.x; o.pvy = v.y; o.pw = o.body.angvel();
      if (o.type === 'shot' && !o.hit && this.wind) o.body.setLinvel({ x: v.x + this.wind * DT, y: v.y }, true);
    }
    this.rw.step(this.eq);
    this.time += DT;
    const bursts = [];
    this.eq.drainContactForceEvents((ev) => {
      const a = this.byCollider.get(ev.collider1()), b = this.byCollider.get(ev.collider2());
      if (!a && !b) return;
      const n = ev.maxForceDirection();
      const c = !b || (a && a.mass <= b.mass) ? a : b;
      const at = (o) => (o ? [o.pvx - o.pw * (c.y - o.y), o.pvy + o.pw * (c.x - o.x)] : [0, 0]);
      const va = at(a), vb = at(b);
      const vn = Math.abs((va[0] - vb[0]) * n.x + (va[1] - vb[1]) * n.y);
      for (const [o, other] of [[a, b], [b, a]]) {
        if (o?.type !== 'shot') continue;
        if (!o.hit) { o.hit = true; this.events.push({ type: 'firsthit', x: o.x, y: o.y, kind: o.kind, shot: o }); }
        if (AMMO[o.kind].burst) bursts.push(o);
        if (other?.type === 'piece') o.lastPiece = other;
      }
      if (vn < 3) return;
      const key = ev.collider1() * 7919 + ':' + ev.collider2();
      if (this.time - (this.lastHit.get(key) ?? -9) < 0.25) return;
      this.lastHit.set(key, this.time);
      const mu = a && b ? (a.mass * b.mass) / (a.mass + b.mass) : (a || b).mass;
      const E = ((0.5 * mu * vn * vn) / 1000) * (a && b ? 1 : 0.3); // soft ground takes most of a fall
      for (const o of [a, b]) if (o) o.hitE = Math.max(o.hitE || 0, E);
      if (E > 0.6) this.events.push({ type: 'impact', x: c.x, y: c.y, power: E, mat: c.type === 'piece' ? c.mat : c.type });
    });
    for (const s of bursts) if (!s.gone) this._burst(s);
    // a hive breaks open on the first thing it touches
    for (const s of this.objects) if (s.kind === 'bees' && s.hit && !s.gone) {
      this.swarms.push({ x: s.body.translation().x, y: s.body.translation().y, side: s.side, t: SWARM.life });
      this.events.push({ type: 'swarm', x: s.body.translation().x, y: s.body.translation().y });
      this._remove(s);
    }
    this._swarms();

    this._fire();
    this._balloons();

    const broken = [];
    for (const o of this.objects) {
      if (o.gone) continue;
      const b = o.body, p = b.translation();
      o.x = p.x; o.y = p.y; o.angle = b.rotation();
      if (o.hurtT > 0) o.hurtT -= DT;
      if (o.y < -GORGE_DEPTH + 2 || Math.abs(o.x) > this.gap / 2 + TOWN_W + 14) {
        // while castles are being built nothing is lost: put it back on solid ground
        if (!this.armed && o.type !== 'shot') {
          const side = o.home || -1;
          if (this.drag?.obj === o) this.drag = null;
          o.body.setTranslation({ x: this.at(side, 6 + this.rand() * 4), y: this.ground(side) + 9 }, true);
          o.body.setRotation(0, true);
          o.body.setLinvel({ x: 0, y: 0 }, true);
          o.body.setAngvel(0, true);
          continue;
        }
        this.events.push({ type: 'splash', x: o.x, y: -GORGE_DEPTH + 2 });
        if (o.type === 'king') this._hurt(o, 1000);
        this._remove(o);
        continue;
      }
      let E = o.hitE || 0;
      o.hitE = 0;
      // a blow passed on through a pile: judge it by how hard this thing was jolted
      const v = b.linvel(), dv = Math.hypot(v.x - o.pvx, v.y - o.pvy);
      if (dv > 3.5 && this.time - o.born > 0.2) E = Math.max(E, (0.5 * o.mass * dv * dv) / 1000);
      // a king thrown off his feet takes it personally
      if (o.type === 'king' && !o.floored && this.armed && Math.abs(o.angle) > 1.15) { o.floored = true; this._hurt(o, 25); }
      const held = this.drag?.obj === o;
      if (this.armed && !held && E >= 0.4) {
        if (o.type === 'piece') o.dmg += E;
        else if (o.type === 'king') this._hurt(o, E * KING_DMG_PER_KJ);
      }
      if (o.type === 'piece' && o.dmg >= o.tough) broken.push(o);
      if (o.type === 'shot') {
        const v = b.linvel();
        o.rest = o.hit && Math.hypot(v.x, v.y) < 1.2 ? o.rest + DT : 0;
        if (o.hit) o.after += DT;
        // spent shots vanish quickly so the next turn isn't held up by a boulder rolling about
        if (o.rest > 0.6 || (o.after > 2.5 && Math.hypot(v.x, v.y) < 7) || o.after > 4.5 || this.time - o.born > 10) {
          this.events.push({ type: 'fizzle', x: o.x, y: o.y, kind: o.kind });
          this._remove(o);
        }
      }
    }
    for (const o of broken) if (!o.gone) this._break(o);
    this.objects = this.objects.filter((o) => !o.gone);
  }

  _break(o) {
    const m = MATERIALS[o.mat];
    const v = o.body.linvel(), w = o.body.angvel();
    const c = Math.cos(o.angle), s = Math.sin(o.angle);
    // a shot that smashes through keeps much of its speed
    for (const shot of this.objects) {
      if (shot.type !== 'shot' || shot.gone || shot.lastPiece !== o) continue;
      const sv = shot.body.linvel();
      shot.body.setLinvel({ x: sv.x * 0.15 + shot.pvx * 0.85, y: sv.y * 0.15 + shot.pvy * 0.85 }, true);
      shot.lastPiece = null;
    }
    const excess = o.dmg - o.tough, burning = o.burn > 0;
    this._remove(o);
    this.events.push({ type: 'break', x: o.x, y: o.y, mat: o.mat, w: o.w, h: o.h, angle: o.angle, score: m.score });
    if (m.blast) { this.explode(o.x, o.y, m.blast); return; }
    const long = Math.max(o.w, o.h);
    if (long < 1.3 || excess > o.tough * 1.5) return; // shattered to dust
    const wide = o.w >= o.h;
    for (const t of [-1, 1]) {
      const nw = wide ? o.w / 2 - 0.04 : o.w, nh = wide ? o.h : o.h / 2 - 0.04;
      const off = (t * long) / 4;
      const px = o.x + (wide ? off * c : -off * s), py = o.y + (wide ? off * s : off * c);
      const piece = this.addPiece(o.mat, px, py, nw, nh, o.angle);
      piece.dmg = Math.max(0, excess) * 0.6;
      piece.body.setLinvel({ x: v.x + t * c * 0.8, y: v.y + t * s * 0.8 + 0.5 }, true);
      piece.body.setAngvel(w + t * 1.5, true);
      if (burning) this.ignite(piece);
    }
  }

  // Let freshly built castles come to rest, then start counting damage.
  settle(seconds = 2) {
    this.armed = false;
    for (let i = 0; i < seconds / DT; i++) this.step();
    this.events.length = 0;
    this.lastHit.clear();
    this.armed = true;
  }

  // Is anything still happening? Used to end a turn.
  busy() {
    if (this.swarms.length) return true;
    for (const o of this.objects) {
      if (o.type === 'shot' || o.burn > 0) return true;
      const v = o.body.linvel();
      if (Math.abs(v.x) + Math.abs(v.y) > 0.9) return true;
    }
    return false;
  }

  // ---------- hand dragging (fortify phase and workshop) ----------
  pick(wx, wy) {
    for (let i = this.objects.length - 1; i >= 0; i--) {
      const o = this.objects[i];
      if (o.gone || o.type === 'shot') continue;
      const dx = wx - o.x, dy = wy - o.y, c = Math.cos(o.angle), s = Math.sin(o.angle);
      const lx = dx * c + dy * s, ly = -dx * s + dy * c;
      if (Math.abs(lx) <= o.w / 2 + 0.15 && Math.abs(ly) <= o.h / 2 + 0.15) return { obj: o, lx, ly };
    }
    return null;
  }

  grab(wx, wy, side) {
    const p = this.pick(wx, wy);
    if (!p || Math.sign(p.obj.x) !== side) return null;
    this.drag = { obj: p.obj, lx: p.lx, ly: p.ly, tx: wx, ty: wy, spin: 0, side };
    return p.obj;
  }

  moveDrag(wx, wy) {
    if (!this.drag) return;
    const d = this.drag, g = this.ground(d.side);
    let [a, b] = this.townRange(d.side);
    // the hand holds one spot, so leave room for the rest of the object on both sides of it
    const reach = Math.hypot(d.obj.w, d.obj.h) / 2 + Math.hypot(d.lx, d.ly) + 0.3;
    if (d.side < 0) b = -this.gap / 2 - reach; else a = this.gap / 2 + reach;
    this.drag.tx = Math.min(b, Math.max(a, wx));
    this.drag.ty = Math.min(g + 16, Math.max(g, wy));
  }

  release() {
    const d = this.drag;
    this.drag = null;
    if (!d || d.obj.gone) return;
    const v = d.obj.body.linvel(), sp = Math.hypot(v.x, v.y);
    if (sp > 3) d.obj.body.setLinvel({ x: (v.x * 3) / sp, y: (v.y * 3) / sp }, true);
    d.obj.body.setAngvel(0, true);
  }

  _applyDrag() {
    const d = this.drag;
    if (!d) return;
    const o = d.obj, b = o.body, p = b.translation(), a = b.rotation(), v = b.linvel(), w = b.angvel();
    const c = Math.cos(a), s = Math.sin(a);
    const rx = d.lx * c - d.ly * s, ry = d.lx * s + d.ly * c;
    let wx = (d.tx - p.x - rx) * 14, wy = (d.ty - p.y - ry) * 14;
    const sp = Math.hypot(wx, wy);
    if (sp > 14) { wx *= 14 / sp; wy *= 14 / sp; }
    let dvx = wx - (v.x - w * ry), dvy = wy - (v.y + w * rx);
    const max = 220 * DT, m = Math.hypot(dvx, dvy);
    if (m > max) { dvx *= max / m; dvy *= max / m; }
    const mass = b.mass();
    b.applyImpulseAtPoint({ x: dvx * mass, y: dvy * mass }, { x: p.x + rx, y: p.y + ry }, true);
    // rotate with the keys, otherwise ease towards upright/flat so building is painless
    const snap = Math.round(a / (Math.PI / 2)) * (Math.PI / 2);
    b.setAngvel(d.spin ? d.spin * 2.5 : (snap - a) * 6, true);
  }

  dispose() { this.rw.free(); this.eq.free(); }
}
