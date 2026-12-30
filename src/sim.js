// Physics world for the catapult game: towns, levers, damage, explosions, shot prediction. No DOM in this file.
import RAPIER from '../node_modules/@dimforge/rapier2d-compat/dist/rapier.mjs';

export const DT = 1 / 120;
export const PILLAR_W = 2.2;
export const SHOT_POWER = 3; // a thrown shot hits this many times harder than its weight alone
export const FIRE_R = 2.4;
export const SMASH_R = 2.2; // a landing shot breaks masonry within this distance
export const SHOCK_R = 4.2; // a shot landing within this distance of the enemy king hurts him
export const IMPACT_SCALE = 10; // multiplies the damage every impact does to parts
export const KING_DMG_PER_KJ = 28;
export const GROUND_SOFT = 0.3; // share of a fall's energy that hurts the falling part (soft ground takes the rest)
export const OVERKILL = 0.7;
export const JOLT = 1; // how much of a knock-on jolt counts as damage // king health lost per kJ of impact energy
export const RELEASE_MAX = 5; // fastest an object can leave your hand, so you can't just throw across the gorge
export const TOWN_W = 19.5;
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
  block:     { shape: 'box', hx: 0.5, hy: 0.35, density: 150, friction: 0.85, rest: 0.03, into: ['halfblock', 'halfblock'], tough: 5, accel: 140, vmax: 14 },
  halfblock: { shape: 'box', hx: 0.24, hy: 0.35, density: 150, friction: 0.85, rest: 0.03, tough: 5, into: ['pebble', 'pebble'], accel: 180, vmax: 16 },
  boulder:   { shape: 'ball', r: 0.55, density: 110, friction: 0.8, rest: 0.03, into: ['rock', 'rock', 'rock'], tough: 1600, accel: 100, vmax: 11 },
  rock:      { shape: 'poly', r: 0.26, pts: [0.26,0.02, 0.15,0.2, -0.08,0.24, -0.25,0.08, -0.22,-0.14, -0.02,-0.23, 0.2,-0.16], density: 80, friction: 0.8, rest: 0.05, tough: 2.5, into: ['pebble', 'pebble'], accel: 220, vmax: 18 },
  pebble:    { shape: 'poly', r: 0.14, pts: [0.13,0.01, 0.07,0.1, -0.04,0.12, -0.12,0.04, -0.11,-0.07, -0.01,-0.11, 0.1,-0.08], density: 80, friction: 0.8, rest: 0.05, tough: 0.6, crumble: 4, into: [], accel: 220, vmax: 18 },
  barrel:    { shape: 'ball', r: 0.45, density: 60, friction: 0.8, rest: 0.1, into: ['stave', 'stave', 'stave'], tough: 1.5, accel: 200, vmax: 16 },
  keg:       { shape: 'ball', r: 0.42, density: 27, friction: 0.8, rest: 0.1, into: [], tough: 2, explode: true, accel: 200, vmax: 16 },
  firepot:   { shape: 'ball', r: 0.34, density: 42, friction: 0.8, rest: 0.05, into: [], tough: 0.5, fire: true, accel: 200, vmax: 16 },
  crate:     { shape: 'box', hx: 0.5, hy: 0.35, density: 45, friction: 0.8, rest: 0.05, into: ['stave', 'stave'], tough: 2.2, accel: 200, vmax: 16 },
  anvil:     { shape: 'box', hx: 0.32, hy: 0.22, density: 52, friction: 0.8, rest: 0.02, into: [], tough: 1e9, heavy: 1.3, accel: 200, vmax: 16 },
  bell:      { shape: 'ball', r: 0.33, density: 44, friction: 0.8, rest: 0.25, into: [], tough: 1e9, bell: true, accel: 200, vmax: 16 },
  wedge:     { shape: 'tri', hx: 0.7, hy: 0.4, density: 150, friction: 0.9, rest: 0.03, into: ['pebble', 'pebble', 'pebble'], tough: 20, accel: 140, vmax: 14 },
  king:      { shape: 'box', hx: 0.4, hy: 0.75, density: 50, friction: 0.8, rest: 0.02, accel: 80, vmax: 7 },
};

export const AMMO = ['rock', 'halfblock', 'keg', 'firepot', 'anvil', 'bell', 'barrel', 'block', 'pebble', 'stub', 'plank', 'stave'];
export const BLAST_R = 4.6;
export const FORT_D = 15.2; // distance from the gorge edge to the front wall of the king's house
export const PIVOT_D = 5, PIVOT_H = 1.1, ARM_OFF = 0.5, CUP_W = 1.15; // trestle: distance from the gorge, hinge height, hinge offset from the arm's centre

export async function initPhysics() { await RAPIER.init(); }

export class Sim {
  constructor({ gap = 30, gravity = 15, empty = false, forts = {}, kegs = 0, kingHp = {}, power = null, pillar = 0 } = {}) {
    this.gap = gap; this.opts = { forts, kegs, kingHp, power, pillar };
    this.hands = {}; // side -> {obj, lx, ly, tx, ty, spin, side}: one hand per town
    this.lever = {}; // side -> {wedge, arm}: the town's main catapult
    this.world = new RAPIER.World({ x: 0, y: -gravity });
    this.world.timestep = DT;
    this.world.integrationParameters.numSolverIterations = 8;
    this.objects = [];
    this.eq = new RAPIER.EventQueue(true);
    this.byCollider = new Map();
    this.lastHit = new Map();
    this.burns = [];
    this.events = []; // {type:'impact'|'break'|'splash'|'hurt', x, y, power, kind}
    this.nextId = 1;
    this.time = 0;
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
      this._static(s * (g + 0.3), 0.35, 0.3, 0.35); // parapet: keeps rolling boulders out of the gorge
    }
    const h = this.opts.pillar; // a rock spire standing in the gorge: shots must clear it
    if (h) this._static(0, (h - GORGE_DEPTH) / 2, PILLAR_W / 2, (h + GORGE_DEPTH) / 2);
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
      x, y, angle, pvx: 0, pvy: 0, pw: 0, vx: 0, vy: 0, dmg: 0, mass: body.mass(), cols: cols.map((c) => c.handle), hp: 100, maxHp: 100, hurtT: 0, dead: false, gone: false, flying: false, from: 0,
    };
    for (const h of obj.cols) this.byCollider.set(h, obj);
    this.objects.push(obj);
    if (kind === 'king') { this.kings[side] = obj; obj.hp = obj.maxHp = this.opts.kingHp[side] || 100; }
    return obj;
  }

  _town(s) {
    const at = (d) => s * (this.gap / 2 + d);
    const col = (d, n, y0 = 0) => { for (let i = 0; i < n; i++) this.spawn('block', at(d), y0 + 0.35 + i * 0.7); };
    // A ready-made lever near the gorge: drop something heavy on the end nearest the gorge.
    this._lever(s);
    { const sp = this.leverSpots(s); this.spawn('rock', sp.seat.x, sp.seat.y + 0.02); }
    for (const d of [8.4, 9.0, 9.6, 9.3]) this.spawn('rock', at(d), d === 9.3 ? 0.75 : 0.24);
    for (let i = 0; i < this.opts.kegs; i++) this.spawn('keg', at(10.5 + i * 0.9), 0.42);
    this.spawn('boulder', at(12.3 + (this.opts.kegs > 1 ? 0.3 : 0)), 0.55);
    this.spawn('boulder', at(12.3 + (this.opts.kegs > 1 ? 0.3 : 0)) - s * 0.56, 1.5);
    const fort = this.opts.forts[s] || 'hut', F = FORT_D;
    if (fort === 'tower') { // the king stands on a tall platform: knock it out from under him
      col(F, 4); col(F + 2.2, 4); this.spawn('plank', at(F + 1.1), 2.9);
      this.spawn('king', at(F + 1.1), 3.75, 0, s);
      this.spawn('halfblock', at(F - 0.1), 3.35); this.spawn('halfblock', at(F + 2.3), 3.35);
      col(F + 3.5, 3);
    } else if (fort === 'spire') { // a taller tower with a buttress on each side
      col(F, 6); col(F + 2.2, 6); this.spawn('plank', at(F + 1.1), 4.3);
      this.spawn('king', at(F + 1.1), 5.15, 0, s);
      this.spawn('halfblock', at(F - 0.1), 4.75); this.spawn('halfblock', at(F + 2.3), 4.75);
      col(F - 1.01, 3); col(F + 3.21, 3);
    } else if (fort === 'store') { // a hut with the powder kept in the loft, right over the king's head
      col(F, 3); col(F + 2.2, 3); this.spawn('plank', at(F + 1.1), 2.2);
      this.spawn('king', at(F + 1.1), 0.75, 0, s);
      col(F + 3.5, 3); col(F - 1.01, 3);
      col(F, 2, 2.3); col(F + 2.2, 2, 2.3); this.spawn('plank', at(F + 1.1), 3.8);
      this.spawn('keg', at(F + 1.1), 2.74);
    } else if (fort === 'stockade') { // all timber: quick to knock about, quicker to burn
      const wcol = (d, n, y0 = 0) => { for (let i = 0; i < n; i++) this.spawn('crate', at(d), y0 + 0.35 + i * 0.7); };
      wcol(F, 3); wcol(F + 2.2, 3); this.spawn('plank', at(F + 1.1), 2.2);
      this.spawn('king', at(F + 1.1), 0.75, 0, s);
      wcol(F, 2, 2.3); wcol(F + 2.2, 2, 2.3); this.spawn('plank', at(F + 1.1), 3.8);
      wcol(F - 1.01, 4); wcol(F + 3.21, 4);
    } else if (fort === 'bridge') { // the king holds court on a bridge between two towers, over his own powder
      col(F - 0.6, 4); col(F + 2.8, 4); this.spawn('longplank', at(F + 1.1), 2.91);
      this.spawn('king', at(F + 1.1), 3.78, 0, s);
      this.spawn('halfblock', at(F - 0.8), 3.38); this.spawn('halfblock', at(F + 3.0), 3.38);
      this.spawn('keg', at(F + 0.65), 0.42); this.spawn('keg', at(F + 1.55), 0.42);
    } else if (fort === 'ziggurat') { // a bunker with a stepped stone cap
      col(F - 1.01, 3); col(F, 3); col(F + 2.2, 3); col(F + 3.21, 3);
      this.spawn('longplank', at(F + 1.1), 2.21);
      for (const d of [0.05, 1.1, 2.15]) this.spawn('block', at(F + d), 2.67);
      for (const d of [0.58, 1.62]) this.spawn('block', at(F + d), 3.37);
      this.spawn('block', at(F + 1.1), 4.07);
      this.spawn('king', at(F + 1.1), 0.75, 0, s);
    } else if (fort === 'bunker') { // double walls and a ballasted roof
      col(F - 1.01, 3); col(F, 3); col(F + 2.2, 3); col(F + 3.21, 3);
      this.spawn('longplank', at(F + 1.1), 2.21);
      for (const d of [-0.2, 1.1, 2.4]) this.spawn('block', at(F + d), 2.67);
      this.spawn('king', at(F + 1.1), 0.75, 0, s);
    } else {
      col(F, 3); col(F + 2.2, 3); // hut walls
      this.spawn('plank', at(F + 1.1), 2.2); // hut roof
      this.spawn('king', at(F + 1.1), 0.75, 0, s);
      col(F + 3.5, 3);
      if (fort === 'powderhut') { this.spawn('keg', at(F - 1.25), 0.42); this.spawn('keg', at(F + 1.1), 2.74); } // careless storage: a bang for a first lesson
      if (fort === 'keep') { // second storey and a curtain wall in front
        col(F, 2, 2.3); col(F + 2.2, 2, 2.3); this.spawn('plank', at(F + 1.1), 3.8);
        col(F - 1.01, 4);
      }
    }
  }

  // The town's catapult: a throwing arm hinged off-centre on a fixed trestle. Drop a weight on the short end.
  _lever(s) {
    const px = s * (this.gap / 2 + PIVOT_D), th = Math.asin((PIVOT_H - 0.11) / (2.2 + ARM_OFF));
    const post = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(px, PIVOT_H));
    const arm = this.spawn('longplank', px + s * ARM_OFF * Math.cos(th), PIVOT_H - ARM_OFF * Math.sin(th), -s * th);
    arm.pinned = true;
    // a cradle on the throwing end so the shot does not roll about during the swing
    const cup = this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.06, 0.13).setTranslation(s * (2.2 - CUP_W), 0.11 + 0.13).setDensity(22).setFriction(0.75).setRestitution(0.08), arm.body);
    arm.cols.push(cup.handle); this.byCollider.set(cup.handle, arm); arm.cup = s;
    this.world.createImpulseJoint(RAPIER.JointData.revolute({ x: 0, y: 0 }, { x: -s * ARM_OFF, y: 0 }), post, arm.body, true);
    this.lever[s] = { arm, px, py: PIVOT_H };
  }

  // Where ammunition sits on the arm, and where the weight should land.
  leverSpots(s) {
    const L = this.lever[s];
    if (!L || !L.arm || L.arm.gone) return null;
    const a = L.arm, c = Math.cos(a.angle), sn = Math.sin(a.angle), k = a.k;
    const pt = (lx, ly) => ({ x: a.x + lx * c - ly * sn, y: a.y + lx * sn + ly * c });
    return { seat: pt(s * (k.hx - 0.12 - (CUP_W - 0.18) / 2), k.hy + 0.3), strike: pt(-s * (k.hx - 0.45), k.hy), arm: a };
  }
  // Ammunition currently resting on the town's arm.
  loaded(s) {
    const L = this.lever[s];
    if (!L || !L.arm || L.arm.gone) return [];
    const a = L.arm, c = Math.cos(-a.angle), sn = Math.sin(-a.angle);
    return this.objects.filter((o) => {
      if (o.gone || o === a || !AMMO.includes(o.kind) || this.held(o)) return false;
      const dx = o.x - a.x, dy = o.y - a.y, lx = dx * c - dy * sn, ly = dx * sn + dy * c;
      return lx * s > 0.3 && Math.abs(lx) < a.k.hx && ly > 0 && ly < a.k.hy + (o.k.r || Math.max(o.k.hx, o.k.hy)) + 0.2 && Math.hypot(o.vx, o.vy) < 2.5;
    });
  }
  held(o) { for (const k in this.hands) if (this.hands[k] && this.hands[k].obj === o) return true; return false; }

  // Remove every loose object in one town except its king.
  clearTown(s) {
    for (const o of this.objects) if (Math.sign(o.x) === s && o.kind !== 'king' && !o.pinned) { o.gone = true; this._drop(o); }
    this.objects = this.objects.filter((o) => !o.gone);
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
    const a = this.gap / 2 + 1.0, b = this.gap / 2 + TOWN_W - 0.6;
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

  // side: which town's hand grabs. Leave it out to grab with the hand of whichever town the object is in.
  grab(wx, wy, side = 0, allowKing = false) {
    const p = this.pick(wx, wy);
    if (!p || p.obj.pinned || Math.abs(p.obj.x) < this.gap / 2 || this.held(p.obj)) return null;
    const s = Math.sign(p.obj.x);
    if ((side && s !== side) || (p.obj.kind === 'king' && !allowKing)) return null;
    this.hands[s] = { obj: p.obj, lx: p.lx, ly: p.ly, tx: wx, ty: wy, spin: 0, side: s, key: s };
    return p.obj;
  }
  // key: which hand. Each town has its main hand (keyed by side) and may have helpers under other keys.
  grabObj(o, lx = 0, ly = 0, key = 0) {
    const s = Math.sign(o.x);
    if (o.gone || o.pinned || this.held(o) || Math.abs(o.x) < this.gap / 2) return null;
    this.hands[key || s] = { obj: o, lx, ly, tx: o.x, ty: o.y, spin: 0, side: s, key: key || s };
    return o;
  }
  moveDrag(side, wx, wy) {
    const d = this.hands[side];
    if (!d) return;
    const [a, b] = this.townRange(d.side);
    d.tx = Math.min(b, Math.max(a, wx));
    d.ty = Math.min(REACH_H, Math.max(0, wy));
  }
  release(side) {
    const d = this.hands[side]; this.hands[side] = null;
    if (!d || d.obj.gone) return;
    const v = d.obj.body.linvel(), sp = Math.hypot(v.x, v.y);
    if (sp > RELEASE_MAX) d.obj.body.setLinvel({ x: (v.x * RELEASE_MAX) / sp, y: (v.y * RELEASE_MAX) / sp }, true);
    d.obj.letGo = this.time;
  }

  _applyDrag(d) {
    const o = d.obj;
    if (o.gone) { this.hands[d.key] = null; return; }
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

  // Start a look-ahead: a copy of the world in which the hand of `side` lets go right now
  // (or, with `hold`, lets go of its object at that spot). Step it a little each frame.
  ghost(side, hold = null, obj = null) {
    const d = this.hands[side], ho = obj || (d && d.obj);
    const w = RAPIER.World.restoreSnapshot(this.world.takeSnapshot());
    if (ho && !ho.gone) {
      const hb = w.getRigidBody(ho.body.handle);
      if (hold) { hb.setTranslation(hold, true); hb.setRotation(0, true); }
      const v = hold ? { x: 0, y: 0 } : hb.linvel(), sp = Math.hypot(v.x, v.y), f = sp > RELEASE_MAX ? RELEASE_MAX / sp : 1;
      hb.setLinvel({ x: v.x * f, y: v.y * f }, true); hb.setAngvel(0, true);
    }
    const tracks = this.objects.filter((o) => !o.gone && o !== ho && Math.sign(o.x) === side && AMMO.includes(o.kind) && Math.abs(o.x) - this.gap / 2 < 12)
      .map((o) => ({ o, b: w.getRigidBody(o.body.handle), x0: o.x, path: [], far: 0, fast: false, end: false }));
    const g = -this.world.gravity.y, SUB = 3, dt = DT * SUB, wind = this.wind || 0;
    let n = 0, done = false, best = null;
    const finish = () => {
      done = true; w.free();
      for (const t of tracks) if (t.fast && (!best || t.far > best.far)) best = t;
      if (!best || best.far < 5) return (best = null);
      const p = best.path, last = p[p.length - 1];
      best = { path: p, x: last[0], y: last[1], obj: best.o, far: best.far };
    };
    return {
      get done() { return done; },
      get result() { return best; },
      cancel() { if (!done) { done = true; w.free(); } },
      step: (steps) => {
        for (let i = 0; i < steps && !done; i++) {
          w.step(); n++;
          if (n % SUB) continue;
          let live = false;
          for (const t of tracks) {
            if (t.end) continue;
            const p = t.b.translation(), v = t.b.linvel(), sp = Math.hypot(v.x, v.y);
            if (!t.fast && sp > 8 && p.y > 1.2) t.fast = true;
            if (!t.fast) { live = true; continue; }
            if (wind) t.b.applyImpulse({ x: wind * t.b.mass() * dt, y: 0 }, true);
            if (t.pv) { // a kink in the flight path means it hit something
              const ax = (v.x - t.pv.x) / dt, ay = (v.y - t.pv.y) / dt + g;
              if ((Math.hypot(ax, ay) > 60 && t.path.length > 6) || p.y < -6) { t.end = true; continue; }
            }
            t.pv = { x: v.x, y: v.y }; t.path.push([p.x, p.y]);
            t.far = Math.max(t.far, (p.x - t.x0) * -side); live = true;
          }
          if (n > 900 || !live || (n > 200 && !tracks.some((t) => t.fast))) finish();
        }
        return done;
      },
    };
  }

  step() {
    for (const k in this.hands) if (this.hands[k]) this._applyDrag(this.hands[k]);
    for (const o of this.objects) { const v = o.body.linvel(); o.pvx = v.x; o.pvy = v.y; o.pw = o.body.angvel(); }
    this.world.step(this.eq);
    this.time += DT;
    const broken = [];
    const safe = (o) => this.held(o) || this.time - (o.letGo ?? -9) < 0.4 || this.time - o.born < 0.25;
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
      const E = ((0.5 * mu * vn * vn) / 1000) * (a && b ? 1 : GROUND_SOFT) * ((a && a.shot) || (b && b.shot) ? SHOT_POWER : 1);
      for (const o of [a, b]) if (o && o !== rider) o.hitE = Math.max(o.hitE || 0, E);
    });
    this.burnT = (this.burnT || 0) + DT;
    if (this.burnT >= 0.25) { // fires eat wood, cook kings and light powder
      this.burnT = 0;
      for (const f of this.burns) {
        f.t -= 0.25;
        for (const o of this.objects) {
          if (o.gone || o.pinned || Math.hypot(o.x - f.x, o.y - f.y) > FIRE_R) continue;
          if (o.kind === 'king') { if (!o.dead && this.time - (o.cooked ?? -9) >= 0.95) { o.cooked = this.time; this._hurt(o, 4); } }
          else if (o.k.explode) o.dmg += 0.7;
          else if (['plank', 'longplank', 'stub', 'stave', 'barrel', 'crate'].includes(o.kind)) o.dmg += o.k.tough * 0.09;
        }
      }
      this.burns = this.burns.filter((f) => f.t > 0);
    }
    for (const o of this.objects) {
      const b = o.body, p = b.translation(), v = b.linvel();
      o.x = p.x; o.y = p.y; o.angle = b.rotation(); o.vx = v.x; o.vy = v.y;
      const sp = Math.hypot(v.x, v.y);
      if (!o.flying && sp > 9 && o.y > 1.8 && (v.y > 2 || Math.abs(v.x) > 6) && !o.pinned && !this.held(o)) { o.flying = true; o.shot = true; o.from = Math.sign(o.x); this.events.push({ type: 'launch', obj: o, side: o.from, x: o.x, y: o.y }); }
      else if (o.flying && sp < 3) o.flying = false;
      if (o.hurtT > 0) o.hurtT -= DT;
      const dv = Math.hypot(v.x - o.pvx, v.y - o.pvy);
      if (o.y < -GORGE_DEPTH + 2) {
        o.gone = true;
        this.events.push({ type: 'splash', x: o.x, y: -GORGE_DEPTH + 2 });
        if (o.kind === 'king') this._hurt(o, 1000);
        continue;
      }
      if (dv > 2.5) this.events.push({ type: 'impact', x: o.x, y: o.y, power: dv, kind: o.kind, mass: o.mass, obj: o });
      if (o.shot && dv > 5 && Math.sign(o.x) !== o.from) { // a shot landing close shakes the king even through his walls
        o.shot = false;
        const pw = ((this.opts.power && this.opts.power[o.from]) || 1) * (o.k.heavy || 1), R = SMASH_R * (o.k.heavy ? 1.15 : 1);
        if (o.k.bell) this.events.push({ type: 'bell', x: o.x, y: o.y, side: -o.from });
        for (const q of this.objects) { // the blow smashes what it lands on and cracks what stands next to it
          if (q === o || q.gone || q.pinned || !q.k.tough || q.kind === 'boulder') continue;
          const dx = q.x - o.x, dy = q.y - o.y, d = Math.hypot(dx, dy), f = 1 - d / R;
          if (f <= 0) continue;
          q.dmg += q.k.tough * f * 2.4 * pw;
          const kick = f * 5 * (40 / (40 + q.mass));
          q.body.applyImpulse({ x: ((dx / (d || 1)) * 0.7 + Math.sign(v.x || -o.from) * 0.5) * kick * q.mass, y: (dy / (d || 1) + 0.5) * kick * q.mass }, true);
        }
        this.events.push({ type: 'smash', x: o.x, y: o.y });
        const k = this.kings[-o.from];
        if (k && !k.dead && !k.gone) {
          const f = Math.min(1, 1.25 * (1 - Math.hypot(k.x - o.x, k.y - o.y) / SHOCK_R));
          if (f > 0.08) { this._hurt(k, f * Math.min(48, 30 + (0.5 * o.mass * dv * dv) / 1000 * 6) * (o.weak ? 0.4 : 1) * pw); k.body.applyImpulse({ x: -o.from * f * 2.2 * k.mass, y: f * 3.6 * k.mass }, true); k.body.applyTorqueImpulse(o.from * f * 0.5 * k.mass, true); } // and knocks him off his feet
        }
      }
      if (!o.flying) o.shot = false;
      else if (this.wind) b.applyImpulse({ x: this.wind * o.mass * DT, y: 0 }, true); // wind pushes whatever is in the air
      let E = o.hitE || 0;
      if (dv > 3 && !o.onArm && (o.touchedPart || o.touchedGround)) E = Math.max(E, ((0.5 * o.mass * dv * dv) / 1000) * JOLT * (o.touchedPart ? 1 : GROUND_SOFT));
      o.hitE = 0; o.touchedPart = o.touchedGround = o.onArm = false;
      if (E >= 0.15 && !safe(o)) {
        if (o.k.tough && !o.pinned) o.dmg += E * IMPACT_SCALE; // the hinged catapult arm never wears out
        if (o.kind === 'king' && !o.dead) this._hurt(o, Math.min(45, E * KING_DMG_PER_KJ)); // no single blow kills outright
      }
      if (o.k.crumble && this.time - o.born > o.k.crumble && !this.held(o)) o.dmg = o.k.tough; // small debris turns to dust so it can't pile up as a shield
      if (o.k.tough && o.dmg >= o.k.tough) broken.push(o);
    }
    for (const o of broken) this._break(o);
    if (broken.length || this.objects.some((o) => o.gone)) {
      for (const o of this.objects) if (o.gone) this._drop(o);
      this.objects = this.objects.filter((o) => !o.gone);
    }
  }

  // The trick a gunner can play while a shot is in the air: stones slam straight down, kegs go off.
  trick(side) {
    let n = 0;
    for (const o of this.objects) {
      if (o.gone || !o.shot || o.from !== side || o.tricked || o.y < 1.5 || (Math.sign(o.x) === side && Math.abs(o.x) > this.gap / 2 + 1.5)) continue; // not over your own town
      o.tricked = true; n++;
      if (o.k.explode) { this._break(o); continue; }
      const v = o.body.linvel();
      o.body.setLinvel({ x: v.x * 0.35, y: Math.min(v.y, 0) - 24 }, true);
      this.events.push({ type: 'slam', x: o.x, y: o.y, obj: o });
    }
    if (n) this.objects = this.objects.filter((o) => { if (o.gone && !o.dropped) { o.dropped = true; this._drop(o); } return !o.gone; });
    return n;
  }
  remove(o) { if (o.gone) return; o.gone = true; o.dropped = true; this._drop(o); this.objects = this.objects.filter((x) => x !== o); }
  split(o) { // a scatter shot: two more stones fly alongside the first
    const v = o.body.linvel(), sp = Math.hypot(v.x, v.y) || 1;
    for (const k of [1, 2]) { // both fly just ahead of the first, clear of the arm
      const p = this.spawn('rock', o.x + (k * 0.64 * v.x) / sp, o.y + (k * 0.64 * v.y) / sp + 0.05);
      p.body.setLinvel({ x: v.x * (1 + k * 0.045), y: v.y * (1 + k * 0.02) }, true);
      p.flying = p.shot = true; p.from = o.from;
    }
  }
  swap(o, kind) { // change what lies in the cradle
    const n = this.spawn(kind, o.x, o.y + (KINDS[kind].r || 0.3) - (o.k.r || 0.26) + 0.02, 0, 0);
    o.gone = true; o.dropped = true; this._drop(o); this.objects = this.objects.filter((x) => x !== o);
    return n;
  }

  _drop(o) { for (const h of o.cols) this.byCollider.delete(h); this.world.removeRigidBody(o.body); }

  _hurt(o, dmg) {
    if (this.over) return; // the battle is decided
    if (dmg < 900) { // no single volley does more than 60: the king always gets a second chance
      if (this.time - (o.volT ?? -9) > 1.5) { o.volT = this.time; o.vol = 0; }
      dmg = Math.min(dmg, 60 - o.vol); if (dmg <= 0.5) return; o.vol += dmg;
    }
    o.hp = Math.max(0, o.hp - dmg);
    o.hurtT = 0.35; o.lastHurt = this.time;
    this.events.push({ type: 'hurt', x: o.x, y: o.y, power: dmg, side: o.side });
    if (o.hp <= 0 && !o.dead) { o.dead = true; this.events.push({ type: 'dead', x: o.x, y: o.y, side: o.side }); }
  }

  _explode(o) {
    this.events.push({ type: 'boom', x: o.x, y: o.y, r: BLAST_R });
    for (const p of this.objects) {
      if (p === o || p.gone) continue;
      const dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy) || 0.01;
      if (d > BLAST_R) continue;
      const f = 1 - d / BLAST_R, dv = f * 15 * (40 / (40 + p.mass)) + f * 2;
      p.body.applyImpulse({ x: (dx / d) * dv * p.mass, y: (dy / d + 0.35) * dv * p.mass }, true);
      p.body.applyTorqueImpulse((Math.random() - 0.5) * p.mass * f * 0.6, true);
      if (p.k.tough && !p.pinned) p.dmg += f * f * 14;
      if (p.kind === 'king' && !p.dead) this._hurt(p, Math.pow(f, 1.3) * 85);
    }
  }

  _break(o) {
    if (o.gone) return;
    o.gone = true;
    if (o.k.explode) this._explode(o);
    if (o.k.fire) { this.burns.push({ x: o.x, y: Math.max(0.2, o.y), t: 6 }); if (o.y > 2.4) this.burns.push({ x: o.x, y: Math.max(0.2, o.y - 2.2), t: 6 }); this.events.push({ type: 'fire', x: o.x, y: Math.max(0.2, o.y) }); }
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
