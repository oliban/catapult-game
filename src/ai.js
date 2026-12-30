// The enemy gunner. It plays with the same hand the player has: it carries a rock onto the arm,
// looks ahead to choose a drop height, then lifts a boulder and lets go.
import { REACH_H } from './sim.js';

const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.15;

export class Gunner {
  // assist: a squire who only keeps the cradle loaded and never fires; it uses its own hand.
  constructor(sim, side, skill, delay = 3, assist = false) {
    Object.assign(this, { sim, side, skill, assist, key: assist ? side * 2 : side, state: 'wait', timer: delay, stateT: 0, way: [], fails: 0, rebuildAt: 0, shots: 0, cands: null, gh: null });
  }
  at(d) { return this.side * (this.sim.gap / 2 + d); }
  mine(o) { return !o.gone && Math.sign(o.x) === this.side && !this.sim.held(o); }
  go(state, wait = 0) { this.state = state; this.stateT = 0; this.timer = wait; this.way = []; }
  drop() { this.sim.release(this.key); }
  hand() { return this.sim.hands[this.key]; }
  grab(o) { return this.sim.grabObj(o, 0, 0, this.key); }

  // Follow waypoints with the held object; true once the last one is reached and steady.
  follow(dt) {
    const h = this.hand();
    if (!h) return true;
    const [x, y, tol = 0.5] = this.way[0];
    this.sim.moveDrag(this.key, x, y);
    const o = h.obj, d = Math.hypot(o.x - x, o.y - y), sp = Math.hypot(o.vx, o.vy);
    if (this.way.length > 1) { if (d < 1.2) this.way.shift(); return false; }
    this.steady = d < tol && sp < 0.35 ? (this.steady || 0) + dt : 0; // hold still for a moment before letting go
    if (this.steady > 0.35) { this.way.shift(); this.steady = 0; return true; }
    return false;
  }

  update(dt) {
    const sim = this.sim, s = this.side;
    this.stateT += dt; this.idle = (this.idle || 0) + dt;
    if (this.assist) this.idle = 0;
    if (this.idle > 35) { this.idle = 0; this.fails = 2; this.cands = null; if (this.gh) { this.gh.cancel(); this.gh = null; } this.drop(); this.go('check', 0.5); return; }
    if (this.timer > 0) { this.timer -= dt; return; }
    if (this.stateT > (this.assist ? 7 : 14) && this.state !== 'aim') { this.drop(); this.fails++; this.go('check', this.assist ? 1.5 : 0.5); return; }
    const think = this.skill.think * (0.7 + Math.random() * 0.6);
    switch (this.state) {
      case 'wait': this.go('check'); break;
      case 'check': {
        const sp = sim.leverSpots(s);
        const weight = sim.objects.find((o) => this.mine(o) && o.mass > 90 && sp && Math.abs(o.x - sp.strike.x) < 1.6 && o.y < 2.2);
        if (this.assist) { // squire: wait for the arm to be free and at rest, then load a rock
          if (weight && !sim.loaded(s).length && Math.hypot(weight.vx, weight.vy) < 0.4 && Math.abs(sp.arm.body.angvel()) < 0.3 && this.grab(weight)) { // spent boulder: set it down by the parapet
            const busy = (d) => sim.objects.some((o) => o !== weight && !o.gone && o.mass > 90 && Math.abs(o.x - this.at(d)) < 1.25 && o.y < 2);
            const d = [1.7, 11.4, 12.7, 10.1].find((q) => !busy(q)) ?? 11.4; // never stack it on the other boulder: that jammed the catapult
            this.way = [[weight.x, 2.6], [this.at(d), 2.6], [this.at(d), 0.8, 0.7]]; this.go2('carry', 'check', 0.2); break;
          }
          if (weight || sim.loaded(s).length || sp.arm.angle * -s < 0.25 || Math.abs(sp.arm.body.angvel()) > 0.3) { this.go('check', 0.25); break; }
          this.go('load', 0.15); break;
        }
        if (weight) { this.grab(weight); this.way = [[weight.x, 2.6], [this.at(12 + Math.random() * 1.2), 2.6], [this.at(12 + Math.random() * 1.2), 0.9, 0.8]]; this.go2('carry', 'check', 1.2); break; }
        if (!sp) { this.go('check', 2); break; }
        if (this.fails >= 2) { // something is in the way: carry junk off the catapult
          this.fails = 0;
          const junk = sim.objects.find((o) => this.mine(o) && !o.pinned && o.kind !== 'king' && Math.abs(o.x - sp.arm.x) < 2.7 && o.y < 3 && !sim.loaded(s).includes(o));
          if (junk && this.grab(junk)) { this.way = [[junk.x, 3], [this.at(12 + Math.random() * 1.2), 3], [this.at(12 + Math.random() * 1.2), 1, 0.8]]; this.go2('carry', 'check', 0.8); break; }
        }
        const ammo = sim.loaded(s);
        if (!ammo.length) { this.go('load', think * 0.5); break; }
        this.unsettled = ammo.some((o) => Math.hypot(o.vx, o.vy) > 0.15) || Math.abs(sp.arm.body.angvel()) > 0.05 ? (this.unsettled || 0) + 1 : 0;
        if (this.unsettled && this.unsettled < 10) { this.go('check', 0.3); break; } // wait for the arm to settle, but not for ever
        if (!this.rolled && ammo.length === 1 && ammo[0].kind === 'rock' && this.shots > 1 && Math.random() < (this.skill.sigma < 4 ? 0.2 : this.skill.sigma < 7 ? 0.1 : 0)) { sim.swap(ammo[0], 'firepot'); this.rolled = true; this.go('check', 0.6); break; } // now and then a fire pot
        this.rolled = true;
        this.go('aim', think * 0.5);
        break;
      }
      case 'load': {
        const sp = sim.leverSpots(s);
        if (!sp) { this.go('check'); break; }
        const pool = sim.objects.filter((o) => this.mine(o) && (this.assist ? ['rock'] : ['rock', 'keg', 'halfblock']).includes(o.kind) && o.y < 1.6 && Math.hypot(o.vx, o.vy) < 1 && Math.abs(o.x) - sim.gap / 2 < 13.6 && !sim.loaded(s).includes(o));
        if (!pool.length) { this.go('check', 2); break; }
        const kegs = pool.filter((o) => o.kind === 'keg');
        const pick = kegs.length && Math.random() < 0.5 ? kegs[0] : pool.sort((a, b) => Math.abs(a.x - sp.seat.x) - Math.abs(b.x - sp.seat.x))[0];
        this.grab(pick);
        this.way = [[pick.x, 3], [sp.seat.x, 3], [sp.seat.x, sp.seat.y + 0.15, 0.35]];
        this.go2('carry', 'check', this.assist ? 0.3 : 0.9);
        break;
      }
      case 'carry':
        if (!this.hand()) { this.go('check', 0.5); break; }
        if (this.follow(dt)) { this.drop(); const n = this.next; this.go(n[0], n[1]); }
        break;
      case 'fire': { // hold the boulder over the arm, check where the shot would really go, nudge, let go
        const h = this.hand();
        if (!h) { this.go('check', 0.5); break; }
        if (this.gh) {
          if (!this.gh.step(150)) break;
          const r = this.gh.result; this.gh = null;
          const tol = 0.6 + this.skill.sigma * 0.35, max = this.skill.sigma < 2 ? 8 : this.skill.sigma < 5 ? 4 : 2;
          if ((r && Math.abs(r.x - this.tx) < tol) || ++this.tries > max) { this.drop(); this.shots++; this.rolled = false; this.fails = 0; this.idle = 0; this.lastAim = r ? { x: r.x, y: r.y, t: sim.time } : null; this.go('check', 2.6 + think); break; }
          const short = !r || (r.x - this.tx) * s > 0, w = this.way[0] || this.last;
          if (this.wasShort !== undefined && this.wasShort !== short) this.nudge = Math.max(0.12, this.nudge * 0.5); // overshot the target: take smaller steps
          this.wasShort = short;
          this.way = [[w[0], Math.min(REACH_H, Math.max(3, w[1] + (short ? this.nudge : -this.nudge))), 0.1]];
        }
        if (this.way.length) { this.last = this.way[this.way.length - 1]; if (this.follow(dt)) this.gh = sim.ghost(s); }
        break;
      }
      case 'aim': {
        const sp = sim.leverSpots(s);
        if (!this.cands) {
          this.weight = sim.objects.filter((o) => this.mine(o) && o.kind === 'boulder').sort((a, b) => Math.abs(a.x - sp.strike.x) - Math.abs(b.x - sp.strike.x))[0];
          if (!this.weight || !sp) { this.go('check', 2); break; }
          this.cands = []; this.h = 4; this.dx = 0.3; this.sx = sp.strike.x;
        }
        if (!this.gh) this.gh = sim.ghost(s, { x: this.sx + s * this.dx, y: this.h }, this.weight);
        if (this.gh.step(150)) {
          const r = this.gh.result; this.gh = null;
          if (r) this.cands.push({ h: this.h, x: r.x, y: r.y, sx: this.sx + s * this.dx });
          this.h += 1;
          if (this.h > REACH_H && this.dx > 0) { this.h = 4; this.dx = 0; }
          else if (this.h > REACH_H) {
            const c = this.cands; this.cands = null;
            if (!c.length) { this.fails++; this.go('check', 1); break; }
            const king = sim.kings[-s], tx = (king && !king.gone ? king.x : -this.at(16.3)) + gauss() * this.skill.sigma * (this.shots < 2 ? 1.5 : 1);
            const best = c.sort((a, b) => Math.abs(a.x - tx) - Math.abs(b.x - tx))[0];
            if (!this.grab(this.weight)) { this.go('check', 1); break; }
            this.way = [[this.weight.x, Math.max(best.h, 4)], [best.sx, best.h, 0.1]];
            this.tx = tx; this.tries = 0; this.nudge = 0.8; this.wasShort = undefined;
            const w = this.way; this.go('fire'); this.way = w;
          }
        }
        break;
      }
    }
  }
  go2(state, next, wait) { const w = this.way; this.go(state); this.way = w; this.next = [next, wait]; }
  dispose() { if (this.gh) this.gh.cancel(); this.gh = null; this.drop(); }
}
