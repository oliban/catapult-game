// Rules: whose turn it is, what they can throw, and who has won. Headless.
import { World } from '../sim/world.js';
import { builder, CASTLES } from '../sim/castles.js';
import { Gunner } from '../sim/ai.js';
import { DT, MAX_SPEED } from '../sim/defs.js';

export const PLAYER = -1, FOE = 1;

export class Match {
  // cfg: { gap, heights, wind, obstacles, sides: { '-1': {castle, ammo, ai}, 1: {castle, ammo, ai} }, campaign, seed }
  constructor(cfg) {
    this.cfg = cfg;
    this.world = new World({ gap: cfg.gap, heights: cfg.heights, obstacles: cfg.obstacles, wind: cfg.wind, seed: cfg.seed || 7 });
    this.sides = {};
    for (const s of [PLAYER, FOE]) {
      const c = cfg.sides[s];
      if (c.castle) CASTLES[c.castle](builder(this.world, s));
      this.sides[s] = {
        ammo: { ...c.ammo },
        gunner: c.ai != null ? new Gunner(s, c.ai, () => this.world.rand()) : null,
        shots: 0,
        selected: Object.keys(c.ammo)[0],
      };
    }
    cfg.build?.(this.world);
    for (const [x, y, reward] of cfg.balloons || []) this.world.addBalloon(x, y, reward);
    this.world.settle(2);
    this.turn = PLAYER;
    this.phase = 'aim'; // build | aim | flight | over
    this.timer = 0;
    this.winner = null;
    this.score = 0;
    this.shot = null;
    this.plan = null;
  }

  // Fortify: pieces can be placed and moved, and nothing takes damage until it is done.
  startBuild() { this.phase = 'build'; this.world.armed = false; }
  finishBuild() {
    this.world.release();
    this.world.settle(1.5);
    this.phase = 'aim';
    this.timer = 0;
  }

  get shooter() { return this.sides[this.turn]; }
  aliveKings(side) { return (this.world.kings[side] || []).filter((k) => !k.dead).length; }
  hasKing(side) { return !!this.world.kings[side]?.length; }
  ammoLeft(side) { return Object.values(this.sides[side].ammo).reduce((a, b) => a + b, 0); }

  select(kind) {
    if (this.phase === 'aim' && this.shooter.ammo[kind] > 0) { this.shooter.selected = kind; return true; }
    return false;
  }

  fire(vx, vy, kind = this.shooter.selected) {
    if (this.phase !== 'aim' || !(this.shooter.ammo[kind] > 0)) return false;
    const sp = Math.hypot(vx, vy);
    if (sp > MAX_SPEED) { vx *= MAX_SPEED / sp; vy *= MAX_SPEED / sp; }
    this.shooter.ammo[kind]--;
    this.shooter.shots++;
    this.shot = this.world.launch(this.turn, kind, vx, vy);
    this.phase = 'flight';
    this.timer = 0;
    return true;
  }

  ability() { return this.phase === 'flight' && this.world.ability(this.shot); }

  _nextTurn() {
    if (this.cfg.endless && this.hasKing(FOE) && !this.aliveKings(FOE)) return this._end(PLAYER);
    if (this.cfg.campaign && this.ammoLeft(PLAYER) <= 0) return this._end(FOE);
    const other = -this.turn;
    // a side without a catapult (practice targets) never gets a turn
    if (this.ammoLeft(other) > 0) this.turn = other;
    if (this.ammoLeft(this.turn) <= 0) return this._end(-this._attacker());
    if (!(this.shooter.ammo[this.shooter.selected] > 0)) {
      this.shooter.selected = Object.keys(this.shooter.ammo).find((k) => this.shooter.ammo[k] > 0);
    }
    this.phase = 'aim';
    this.timer = 0;
    this.plan = null;
  }

  _attacker() { return this.cfg.campaign ? PLAYER : this.turn; }

  _end(winner) {
    this.phase = 'over';
    this.winner = winner;
    this.world.events.push({ type: 'over', winner });
  }

  _checkKings() {
    if (this.phase === 'over' || this.cfg.endless) return;
    const down = [PLAYER, FOE].filter((s) => this.hasKing(s) && this.aliveKings(s) === 0);
    if (down.length) this._end(down.length === 2 ? this.turn : -down[0]);
  }

  step() {
    const w = this.world;
    const before = w.events.length;
    w.step();
    this.timer += DT;
    if (this.phase === 'build') return;
    for (let i = before; i < w.events.length; i++) {
      const e = w.events[i];
      if (e.type === 'break' && Math.sign(e.x) === FOE) this.score += e.score;
      if (e.type === 'kingdown' && e.side === FOE) this.score += 5000;
      if (e.type === 'balloon') {
        const ammo = this.sides[e.side].ammo;
        ammo[e.reward] = (ammo[e.reward] || 0) + 1;
        if (e.side === PLAYER) this.score += 500;
      }
    }
    this._checkKings();
    if (this.phase === 'flight') {
      // keep a handle on a live shot so the camera and ability have something to follow
      if (this.shot?.gone) this.shot = w.shots()[0] || this.shot;
      // a settled battlefield ends the turn; so does a long tail of creaking rubble or fire
      this.calm = w.busy() ? 0 : (this.calm || 0) + DT;
      const spent = !w.shots().length;
      if (this.timer > 1 && (this.calm > 0.35 || (spent && this.timer > 7) || this.timer > 11)) this._nextTurn();
    } else if (this.phase === 'aim' && this.shooter.gunner) {
      if (!this.plan && this.timer > 0.5) this.plan = this.shooter.gunner.aim(w, this.shooter.ammo);
      if (this.plan && this.timer > 1.8) {
        const p = this.plan;
        this.fire(p.vx, p.vy, p.kind);
      }
    }
    if (this.phase === 'flight' && this.shooter.gunner && this.plan?.abilityAt && this.timer >= this.plan.abilityAt) {
      this.plan.abilityAt = null;
      this.ability();
    }
  }

  stars() {
    const lv = this.cfg.campaign;
    if (!lv || this.winner !== PLAYER) return 0;
    const n = this.sides[PLAYER].shots;
    return n <= lv.par[0] ? 3 : n <= lv.par[1] ? 2 : 1;
  }

  dispose() { this.world.dispose(); }
}

export function campaignConfig(lv) {
  return {
    gap: lv.gap,
    heights: lv.heights,
    obstacles: lv.obstacles,
    balloons: lv.balloons,
    wind: lv.wind || 0,
    campaign: lv,
    sides: {
      '-1': { castle: lv.enemy ? lv.home || 'keep' : null, ammo: lv.ammo },
      1: { castle: lv.castle, ammo: lv.enemy?.ammo || {}, ai: lv.enemy?.skill },
    },
  };
}
