// THROWAWAY SPIKE: physics world for the catapult game. No DOM in this file.
import RAPIER from '../node_modules/@dimforge/rapier2d-compat/dist/rapier.mjs';

export const DT = 1 / 120;
export const IMPACT_SCALE = 6; // multiplies the damage every impact does to parts
export const KING_DMG_PER_KJ = 28;
export const GROUND_SOFT = 0.3; // share of a fall's energy that hurts the falling part (soft ground takes the rest)
export const OVERKILL = 0.7;
export const JOLT = 1; // how much of a knock-on jolt counts as damage // king health lost per kJ of impact energy
export const RELEASE_MAX = 5; // fastest an object can leave your hand, so you can't just throw across the gorge
export const TOWN_W = 26;
export const GORGE_DEPTH = 45;
export const WALL_H = 60;
export const REACH_H = 16; // how high a player can lift things

// tough: impact energy (kJ) the object soaks up, added over every hit, before it breaks into `into`.
// accel / vmax: how hard and how fast the player's hand can move it.
export const KINDS = {
  plank:     { shape: 'box', hx: 1.5, hy: 0.1, density: 40, friction: 0.75, rest: 0.08, into: ['stub', 'stub'], tough: 2.5, accel: 220, vmax: 18 },
  longplank: { shape: 'box', lips: true, hx: 2.2, hy: 0.11, density: 22, friction: 0.75, rest: 0.08, into: ['plank', 'stub'], tough: 240, accel: 220, vmax: 18 },
  stub:      { shape: 'box', hx: 0.72, hy: 0.1, density: 40, friction: 0.75, rest: 0.08, tough: 1.5, into: [], accel: 220, vmax: 18 },
  stave:     { shape: 'box', hx: 0.4, hy: 0.06, density: 40, friction: 0.75, rest: 0.08, tough: 0.8, crumble: 4, into: [], accel: 220, vmax: 18 },
  block:     { shape: 'box', hx: 0.5, hy: 0.35, density: 150, friction: 0.85, rest: 0.03, into: ['halfblock', 'halfblock'], tough: 7, accel: 140, vmax: 14 },
  halfblock: { shape: 'box', hx: 0.24, hy: 0.35, density: 150, friction: 0.85, rest: 0.03, tough: 8, into: ['pebble', 'pebble'], accel: 180, vmax: 16 },
  boulder:   { shape: 'ball', r: 0.55, density: 520, friction: 0.8, rest: 0.03, into: ['rock', 'rock', 'rock'], tough: 1600, accel: 100, vmax: 11 },
  rock:      { shape: 'poly', r: 0.26, pts: [0.26,0.02, 0.15,0.2, -0.08,0.24, -0.25,0.08, -0.22,-0.14, -0.02,-0.23, 0.2,-0.16], density: 80, friction: 0.8, rest: 0.05, tough: 2.5, into: ['pebble', 'pebble'], accel: 220, vmax: 18 },
  pebble:    { shape: 'poly', r: 0.14, pts: [0.13,0.01, 0.07,0.1, -0.04,0.12, -0.12,0.04, -0.11,-0.07, -0.01,-0.11, 0.1,-0.08], density: 80, friction: 0.8, rest: 0.05, tough: 0.6, crumble: 4, into: [], accel: 220, vmax: 18 },
  barrel:    { shape: 'ball', r: 0.45, density: 60, friction: 0.8, rest: 0.1, into: ['stave', 'stave', 'stave'], tough: 1.5, accel: 200, vmax: 16 },
  wedge:     { shape: 'tri', hx: 0.7, hy: 0.4, density: 150, friction: 0.9, rest: 0.03, into: ['pebble', 'pebble', 'pebble'], tough: 20, accel: 140, vmax: 14 },
  king:      { shape: 'box', hx: 0.4, hy: 0.75, density: 50, friction: 0.8, rest: 0.02, accel: 80, vmax: 7 },
};

export async function initPhysics() { await RAPIER.init(); }

export class Sim {
  constructor({ gap = 30, gravity = 15, empty = false } = {}) {
    this.gap = gap;
    this.world = new RAPIER.World({ x: 0, y: -gravity });
    this.world.timestep = DT;
    this.world.integrationParameters.numSolverIterations = 8;
    this.objects = [];
    this.eq = new RAPIER.EventQueue(true);
    this.byCollider = new Map();
    this.lastHit = new Map();
    this.events = []; // {type:'impact'|'break'|'splash'|'hurt', x, y, power, kind}
    this.nextId = 1;
    this.time = 0;
    this.drag = null; // {obj, lx, ly, tx, ty, spin}
    this.kings = {};
    this._terrain();
    if (!empty) { this._town(-1); this._town(1); }
  }

  setGravity(g) { this.world.gravity = { x: 0, y: -g }; }

  _static(x, y, hx, hy) {
    const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y));
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy).setFriction(0.9).setRestitution(0.02), b);
  }

  _terrain() {
    const g = this.gap / 2;
    for (const s of [-1, 1]) {
      this._static(s * (g + TOWN_W / 2), -GORGE_DEPTH / 2 - 5, TOWN_W / 2, GORGE_DEPTH / 2 + 5); // plateau
      this._static(s * (g + TOWN_W + 5), WALL_H / 2 - 10, 5, WALL_H / 2 + 10); // mountain wall behind town
    }
  }

  spawn(kind, x, y, angle = 0, side = 0) {
    const k = KINDS[kind];
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y).setRotation(angle).setCcdEnabled(true)
        .setAngularDamping(k.shape === 'ball' ? 0.5 : 0.1).setLinearDamping(0.02));
    let desc;
    if (k.shape === 'box') desc = RAPIER.ColliderDesc.cuboid(k.hx, k.hy);
    else if (k.shape === 'ball') desc = RAPIER.ColliderDesc.ball(k.r);
    else if (k.shape === 'poly') desc = RAPIER.ColliderDesc.convexHull(new Float32Array(k.pts));
    else desc = RAPIER.ColliderDesc.convexHull(new Float32Array([-k.hx, -k.hy, k.hx, -k.hy, 0, k.hy]));
    const cols = [this.world.createCollider(desc.setDensity(k.density).setFriction(k.friction).setRestitution(k.rest)
      .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(1500), body)];
    if (k.lips) for (const sx of [-1, 1]) // raised end stops so ammo stays on a tilted arm
      cols.push(this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.06, 0.12).setTranslation(sx * (k.hx - 0.06), k.hy + 0.12)
        .setDensity(k.density).setFriction(k.friction).setRestitution(k.rest), body));
    const obj = {
      id: this.nextId++, kind, k, body, side, born: this.time, seed: Math.random() * 1000,
      x, y, angle, pvx: 0, pvy: 0, pw: 0, dmg: 0, mass: body.mass(), cols: cols.map((c) => c.handle), hp: 100, hurtT: 0, dead: false, gone: false,
    };
    for (const h of obj.cols) this.byCollider.set(h, obj);
    this.objects.push(obj);
    if (kind === 'king') this.kings[side] = obj;
    return obj;
  }

  _town(s) {
    const at = (d) => s * (this.gap / 2 + d);
    // A ready-made lever near the gorge: drop something heavy on the end nearest the gorge.
    this.spawn('wedge', at(5), 0.4);
    this.spawn('longplank', at(6), 0.67, -s * 0.253); // off-centre: short arm takes the weight, long arm throws
    this.spawn('rock', at(7.7), 0.6);
    for (const d of [8.6, 9.2, 9.8, 9.5]) this.spawn('rock', at(d), d === 9.5 ? 0.75 : 0.24);
    this.spawn('boulder', at(11.2), 0.55);
    this.spawn('boulder', at(12.4), 0.55);
    this.spawn('barrel', at(13.6), 0.45);
    this.spawn('barrel', at(14.6), 0.45);
    this.spawn('wedge', at(15.9), 0.4);
    for (let i = 0; i < 4; i++) this.spawn('plank', at(18.5), 0.1 + i * 0.2);
    this.spawn('longplank', at(18.5), 0.91);
    for (const d of [21.2, 23.4]) for (let i = 0; i < 3; i++) this.spawn('block', at(d), 0.35 + i * 0.7); // hut walls
    this.spawn('plank', at(22.3), 2.2); // hut roof
    this.spawn('king', at(22.3), 0.75, 0, s);
    for (let i = 0; i < 3; i++) this.spawn('block', at(24.7), 0.35 + i * 0.7);
  }

  // Remove every loose object in one town except its king.
  clearTown(s) {
    for (const o of this.objects) if (Math.sign(o.x) === s && o.kind !== 'king') { o.gone = true; this._drop(o); }
    this.objects = this.objects.filter((o) => !o.gone);
    if (this.drag && this.drag.obj.gone) this.drag = null;
  }

  // Pre-assembled throwing machines. P = how far the pivot is from the gorge edge.
  // Returns where to drop the weight (strike) and the objects loaded as ammunition.
  buildMachine(name, s, P) {
    const at = (d) => s * (this.gap / 2 + d), HX = 2.2, HY = 0.11;
    const lever = (A, f, loads) => { // A = pivot height, f = how far the arm's centre sits behind the pivot
      const th = Math.asin(Math.min(0.95, A / (HX + f))), c = Math.cos(th), sn = Math.sin(th);
      this.spawn('longplank', at(P + f * c), A + HY + 0.02 - f * sn, -s * th);
      const payload = loads.map(([kind, r]) => {
        const k = KINDS[kind], half = k.r || k.hy;
        return this.spawn(kind, at(P + r * c + (half + HY + 0.03) * sn), A + HY + 0.02 - r * sn + (half + HY + 0.03) * c, -s * th);
      });
      return { strike: at(P - (HX - f) * c + 0.3), payload };
    };
    switch (name) {
      case 'classic': this.spawn('wedge', at(P), 0.4); return lever(0.8, 1.0, [['rock', 2.8]]);
      case 'longarm': this.spawn('wedge', at(P), 0.4); return lever(0.8, 1.4, [['rock', 3.2]]);
      case 'scatter': this.spawn('wedge', at(P), 0.4); return lever(0.8, 1.0, [['rock', 2.85], ['rock', 2.3], ['rock', 1.75]]);
      case 'heavy': this.spawn('wedge', at(P), 0.4); return lever(0.8, 1.0, [['halfblock', 2.75]]);
      case 'highpivot': this.spawn('block', at(P), 0.35); this.spawn('wedge', at(P), 1.1); return lever(1.5, 0.3, [['rock', 2.15]]);
      case 'barrel':
        this.spawn('barrel', at(P), 0.45); this.spawn('halfblock', at(P - 0.7), 0.35); this.spawn('halfblock', at(P + 0.7), 0.35);
        return lever(0.9, 1.0, [['rock', 2.8]]);
      case 'tower': { // self-armed: nudge the boulder off the tower, away from the gorge
        this.spawn('wedge', at(P), 0.4);
        const m = lever(0.8, 1.0, [['rock', 2.8]]);
        const td = Math.abs(m.strike) - this.gap / 2 - 1.4;
        for (let i = 0; i < 9; i++) this.spawn('block', at(td), 0.35 + i * 0.7);
        m.trigger = this.spawn('boulder', at(td), 9 * 0.7 + 0.55);
        return m;
      }
    }
    return null;
  }

  townRange(s) {
    const a = this.gap / 2 + 0.4, b = this.gap / 2 + TOWN_W - 0.6;
    return s < 0 ? [-b, -a] : [a, b];
  }

  pick(wx, wy) {
    for (let i = this.objects.length - 1; i >= 0; i--) {
      const o = this.objects[i];
      if (o.gone) continue;
      const dx = wx - o.x, dy = wy - o.y, c = Math.cos(-o.angle), sn = Math.sin(-o.angle);
      const lx = dx * c - dy * sn, ly = dx * sn + dy * c, k = o.k, pad = 0.12;
      let hit;
      if (k.r) hit = lx * lx + ly * ly <= (k.r + pad) ** 2;
      else hit = Math.abs(lx) <= k.hx + pad && Math.abs(ly) <= k.hy + pad;
      if (hit) return { obj: o, lx, ly };
    }
    return null;
  }

  grab(wx, wy) {
    const p = this.pick(wx, wy);
    if (!p || Math.abs(p.obj.x) < this.gap / 2) return null;
    this.drag = { obj: p.obj, lx: p.lx, ly: p.ly, tx: wx, ty: wy, spin: 0, side: Math.sign(p.obj.x) };
    return p.obj;
  }
  moveDrag(wx, wy) {
    if (!this.drag) return;
    const [a, b] = this.townRange(this.drag.side);
    this.drag.tx = Math.min(b, Math.max(a, wx));
    this.drag.ty = Math.min(REACH_H, Math.max(0, wy));
  }
  release() {
    const d = this.drag; this.drag = null;
    if (!d || d.obj.gone) return;
    const v = d.obj.body.linvel(), sp = Math.hypot(v.x, v.y);
    if (sp > RELEASE_MAX) d.obj.body.setLinvel({ x: (v.x * RELEASE_MAX) / sp, y: (v.y * RELEASE_MAX) / sp }, true);
    d.obj.letGo = this.time;
  }

  _applyDrag() {
    const d = this.drag;
    if (!d) return;
    const o = d.obj;
    if (o.gone) { this.drag = null; return; }
    const b = o.body, p = b.translation(), a = b.rotation(), v = b.linvel(), w = b.angvel();
    const c = Math.cos(a), s = Math.sin(a);
    const rx = d.lx * c - d.ly * s, ry = d.lx * s + d.ly * c;
    const gx = p.x + rx, gy = p.y + ry;
    let wantX = (d.tx - gx) * 18, wantY = (d.ty - gy) * 18;
    const sp = Math.hypot(wantX, wantY);
    if (sp > o.k.vmax) { wantX *= o.k.vmax / sp; wantY *= o.k.vmax / sp; }
    let dvx = wantX - (v.x - w * ry), dvy = wantY - (v.y + w * rx);
    const max = o.k.accel * DT, m = Math.hypot(dvx, dvy);
    if (m > max) { dvx *= max / m; dvy *= max / m; }
    const mass = b.mass();
    b.applyImpulseAtPoint({ x: dvx * mass, y: dvy * mass }, { x: gx, y: gy }, true);
    b.setAngvel(d.spin ? d.spin * 2.5 : b.angvel() * 0.92, true);
  }

  step() {
    this._applyDrag();
    for (const o of this.objects) { const v = o.body.linvel(); o.pvx = v.x; o.pvy = v.y; o.pw = o.body.angvel(); }
    this.world.step(this.eq);
    this.time += DT;
    const broken = [], held = this.drag && this.drag.obj;
    const safe = (o) => o === held || this.time - (o.letGo ?? -9) < 0.4 || this.time - o.born < 0.25;
    // Two ways a part gets hurt in a step, and we take the larger:
    //  hit  - something struck it: energy of the approach speed at the point of contact;
    //  jolt - it was knocked into motion (or stopped dead), which also catches blows passed on through a pile.
    this.eq.drainContactForceEvents((ev) => {
      const a = this.byCollider.get(ev.collider1()), b = this.byCollider.get(ev.collider2());
      if (!a && !b) return;
      for (const o of [a, b]) if (o) { if (a && b) o.touchedPart = true; else o.touchedGround = true; }
      // A throwing arm never hurts what it throws: whatever is touching an arm ignores jolts this step.
      const arm = a && a.k.lips ? a : b && b.k.lips ? b : null, rider = arm && (arm === a ? b : a);
      if (rider) rider.onArm = true;
      const n = ev.maxForceDirection();
      const c = !b || (a && a.mass <= b.mass) ? a : b; // contact is roughly at the lighter object's centre
      const at = (o) => (o ? [o.pvx - o.pw * (c.y - o.y), o.pvy + o.pw * (c.x - o.x)] : [0, 0]);
      const va = at(a), vb = at(b);
      const vn = Math.abs((va[0] - vb[0]) * n.x + (va[1] - vb[1]) * n.y);
      if (vn < 3) return;
      const key = ev.collider1() + ':' + ev.collider2(); // one blow per pair, not one per step while they stay pressed together
      if (this.time - (this.lastHit.get(key) ?? -9) < 0.3) return;
      this.lastHit.set(key, this.time);
      const mu = a && b ? (a.mass * b.mass) / (a.mass + b.mass) : (a || b).mass;
      const E = ((0.5 * mu * vn * vn) / 1000) * (a && b ? 1 : GROUND_SOFT);
      for (const o of [a, b]) if (o && o !== rider) o.hitE = Math.max(o.hitE || 0, E);
    });
    for (const o of this.objects) {
      const b = o.body, p = b.translation(), v = b.linvel();
      o.x = p.x; o.y = p.y; o.angle = b.rotation();
      if (o.hurtT > 0) o.hurtT -= DT;
      const dv = Math.hypot(v.x - o.pvx, v.y - o.pvy);
      if (o.y < -GORGE_DEPTH + 2) {
        o.gone = true;
        this.events.push({ type: 'splash', x: o.x, y: -GORGE_DEPTH + 2 });
        if (o.kind === 'king') this._hurt(o, 1000);
        continue;
      }
      if (dv > 2.5) this.events.push({ type: 'impact', x: o.x, y: o.y, power: dv, kind: o.kind });
      let E = o.hitE || 0;
      if (dv > 3 && !o.onArm && (o.touchedPart || o.touchedGround)) E = Math.max(E, ((0.5 * o.mass * dv * dv) / 1000) * JOLT * (o.touchedPart ? 1 : GROUND_SOFT));
      o.hitE = 0; o.touchedPart = o.touchedGround = o.onArm = false;
      if (E >= 0.15 && !safe(o)) {
        if (o.k.tough) o.dmg += E * IMPACT_SCALE;
        if (o.kind === 'king' && !o.dead) this._hurt(o, E * KING_DMG_PER_KJ);
      }
      if (o.k.crumble && this.time - o.born > o.k.crumble && o !== held) o.dmg = o.k.tough; // small debris turns to dust so it can't pile up as a shield
      if (o.k.tough && o.dmg >= o.k.tough) broken.push(o);
    }
    for (const o of broken) this._break(o);
    if (broken.length || this.objects.some((o) => o.gone)) {
      for (const o of this.objects) if (o.gone) this._drop(o);
      this.objects = this.objects.filter((o) => !o.gone);
    }
  }

  _drop(o) { for (const h of o.cols) this.byCollider.delete(h); this.world.removeRigidBody(o.body); }

  _hurt(o, dmg) {
    o.hp = Math.max(0, o.hp - dmg);
    o.hurtT = 0.35; o.lastHurt = this.time;
    this.events.push({ type: 'hurt', x: o.x, y: o.y, power: dmg, side: o.side });
    if (o.hp <= 0) o.dead = true;
  }

  _break(o) {
    o.gone = true;
    const v = o.body.linvel(), w = o.body.angvel(), n = o.k.into.length;
    const c = Math.cos(o.angle), s = Math.sin(o.angle);
    const span = o.k.shape === 'box' ? o.k.hx : (o.k.r || o.k.hx) * 0.6;
    o.k.into.forEach((kind, i) => {
      const t = n === 1 ? 0 : (i / (n - 1)) * 2 - 1; // -1..1 along the object
      const off = t * span * 0.55;
      let piece;
      if (o.k.shape === 'box') piece = this.spawn(kind, o.x + off * c, o.y + off * s, o.angle, 0);
      else {
        const a = (i / n) * Math.PI * 2 + o.angle;
        piece = this.spawn(kind, o.x + Math.cos(a) * span * 0.9, o.y + Math.sin(a) * span * 0.9, a, 0);
      }
      piece.dmg = (o.dmg - o.k.tough) * OVERKILL; // a blow far beyond what the part could take carries on into its pieces
      piece.body.setLinvel({ x: v.x + t * 1.2 * c, y: v.y + t * 1.2 * s + 0.5 }, true);
      piece.body.setAngvel(w + t * 2, true);
    });
    this.events.push({ type: 'break', x: o.x, y: o.y, kind: o.kind });
  }
}
