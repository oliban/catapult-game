// Rules: whose turn it is, what they can throw, and who has won. Headless.
import { World } from '../sim/world.js';
import { builder, CASTLES } from '../sim/castles.js';
import { Gunner } from '../sim/ai.js';
import { DT, MAX_SPEED } from '../sim/defs.js';
import { LEVELS, PER_ACT } from './levels.js';

export const PLAYER = -1, FOE = 1;
export const RELOAD = 4.5; // seconds between your shots in a real-time battle

export class Match {
  // cfg: { gap, heights, wind, obstacles, sides: { '-1': {castle, ammo, ai}, 1: {castle, ammo, ai} }, campaign, seed }
  constructor(cfg) {
    this.cfg = cfg;
    this.world = new World({ gap: cfg.gap, heights: cfg.heights, obstacles: cfg.obstacles, wind: cfg.wind, seed: cfg.seed || 7 });
    this.world.releaseAt = cfg.release;
    this.sides = {};
    for (const s of [PLAYER, FOE]) {
      const c = cfg.sides[s];
      if (c.castle) CASTLES[c.castle](builder(this.world, s));
      this.sides[s] = {
        ammo: { ...c.ammo },
        gunner: c.ai != null ? new Gunner(s, c.ai, () => this.world.rand()) : null,
        shots: 0,
        selected: Object.keys(c.ammo)[0],
        reload: 0,
        skill: c.ai,
      };
    }
    this.world.helm = cfg.helm || 0;
    this.world.armor = { [PLAYER]: cfg.guard || 1, [FOE]: cfg.armor || 1 };
    cfg.build?.(this.world);
    cfg.campaign?.extra?.(this.world);
    for (const [x, y, reward] of cfg.balloons || []) this.world.addBalloon(x, y, reward);
    this.world.settle(2);
    this._gust();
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

  // In real time `turn` stays with the player; the computer fires on its own clock.
  get realtime() { return !!this.cfg.realtime; }
  ready(side) { return this.phase === 'aim' && this.sides[side].reload <= 0; }

  get shooter() { return this.sides[this.turn]; }
  aliveKings(side) { return (this.world.kings[side] || []).filter((k) => !k.dead).length; }
  hasKing(side) { return !!this.world.kings[side]?.length; }
  ammoLeft(side) { return Object.values(this.sides[side].ammo).reduce((a, b) => a + b, 0); }

  select(kind) {
    if (this.phase === 'aim' && this.shooter.ammo[kind] > 0) { this.shooter.selected = kind; return true; }
    return false;
  }

  fire(vx, vy, kind, side = this.turn, from) {
    const sd = this.sides[side];
    kind ||= sd.selected;
    if (this.phase !== 'aim' || !(sd.ammo[kind] > 0) || (this.realtime && sd.reload > 0)) return false;
    const sp = Math.hypot(vx, vy);
    if (sp > MAX_SPEED) { vx *= MAX_SPEED / sp; vy *= MAX_SPEED / sp; }
    sd.ammo[kind]--;
    sd.shots++;
    const shot = this.world.launch(side, kind, vx, vy, from);
    if (this.realtime) {
      sd.reload = sd.gunner ? 8.5 - sd.skill * 3.5 : RELOAD;
      sd.shot = shot;
      if (!(sd.ammo[sd.selected] > 0)) sd.selected = Object.keys(sd.ammo).find((k) => sd.ammo[k] > 0);
      return true;
    }
    this.shot = shot;
    this.phase = 'flight';
    this.timer = 0;
    return true;
  }

  // the newest live shot of a side, including the pieces it split into
  _liveShot(side) {
    const mine = this.world.shots().filter((s) => s.side === side && !s.used && !s.hit);
    return mine[mine.length - 1];
  }

  ability(side = this.turn) {
    if (this.realtime) return this.phase === 'aim' && this.world.ability(this._liveShot(side));
    return this.phase === 'flight' && this.world.ability(this.shot);
  }

  _stepRealtime() {
    for (const side of [PLAYER, FOE]) {
      const sd = this.sides[side];
      sd.reload = Math.max(0, sd.reload - DT);
      if (!sd.gunner || this.phase !== 'aim') continue;
      if (sd.plan?.abilityAt != null && sd.shot && !sd.shot.gone && this.world.time - sd.shot.born >= sd.plan.abilityAt) {
        sd.plan.abilityAt = null;
        this.world.ability(sd.shot);
      }
      if (sd.reload > 0 || this.timer < 2.5) continue;
      // wind up for a moment so the player can see it coming
      if (!sd.windup) { sd.plan = sd.gunner.aim(this.world, sd.ammo); sd.windup = 1.3; }
      sd.windup -= DT;
      if (sd.windup <= 0) { sd.windup = 0; this.fire(sd.plan.vx, sd.plan.vy, sd.plan.kind, side); }
    }
  }

  _nextTurn() {
    if (this.cfg.campaign && this.ammoLeft(PLAYER) <= 0) return this._end(FOE);
    const other = -this.turn;
    // a side without a catapult (practice targets) never gets a turn
    if (this.ammoLeft(other) > 0) this.turn = other;
    if (this.ammoLeft(this.turn) <= 0) return this._end(-this._attacker());
    if (!(this.shooter.ammo[this.shooter.selected] > 0)) {
      this.shooter.selected = Object.keys(this.shooter.ammo).find((k) => this.shooter.ammo[k] > 0);
    }
    this._gust();
    this.phase = 'aim';
    this.timer = 0;
    this.plan = null;
  }

  // a gale that shifts after every shot
  _gust() {
    if (this.cfg.gusts) this.world.wind = Math.round((this.world.rand() * 2 - 1) * this.cfg.gusts * 10) / 10;
  }

  _attacker() { return this.cfg.campaign ? PLAYER : this.turn; }

  _end(winner) {
    this.phase = 'over';
    this.winner = winner;
    this.world.decided = true; // nothing that happens now can take the other king too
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
      if (e.type === 'break' && e.x > -w.gap / 2) this.score += e.score;
      if (e.type === 'kingdown' && e.side === FOE) this.score += 5000;
      if (e.type === 'balloon') {
        const ammo = this.sides[e.side].ammo;
        ammo[e.reward] = (ammo[e.reward] || 0) + 1;
        if (e.side === PLAYER) this.score += 500;
      }
    }
    this._checkKings();
    if (this.realtime) return this._stepRealtime();
    if (this.phase === 'flight') {
      // keep a handle on a live shot so the camera and ability have something to follow
      if (this.shot?.gone) this.shot = w.shots()[0] || this.shot;
      // a settled battlefield ends the turn; so does a long tail of creaking rubble or fire
      this.calm = w.busy() ? 0 : (this.calm || 0) + DT;
      const spent = !w.shots().length;
      // with nothing left to throw, let the fires burn out before calling it
      const lastShot = this.ammoLeft(this.turn) <= 0;
      const limit = lastShot ? 45 : 11;
      if (this.timer > 1 && (this.calm > 0.35 || (spent && !lastShot && this.timer > 7) || this.timer > limit)) this._nextTurn();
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

// How hard the campaign hits back. A Squire is only shot at where the story calls for it.
export const RANKS = {
  squire: { name: 'Squire', ammo: 1 },
  knight: { name: 'Knight', ammo: 0.85, bonus: 0.18, armor: 1.3, helm: 60 },
  warlord: { name: 'Warlord', ammo: 0.75, bonus: 0.32, armor: 1.6, helm: 50 },
};

// seconds of flight the aiming arc shows
function arcFor(index, rank) {
  if (rank === 'squire' || index < 1) return 1.15;
  if (rank === 'warlord') return index < 8 ? 0.32 : 0.22;
  return index < 8 ? 0.55 : 0.38;
}

export function campaignConfig(lv, rank = 'knight') {
  const r = RANKS[rank] || RANKS.knight, index = LEVELS.findIndex((l) => l.id === lv.id);
  const ammo = Object.fromEntries(Object.entries(lv.ammo).map(([k, n]) => [k, Math.max(1, Math.round(n * (index < 1 ? 1 : r.ammo)))]));
  // from the second siege the royal herd lends one cow, in place of a boulder
  if (index >= 1) { ammo.cow = 1; if (ammo.stone > 1) ammo.stone--; }
  if (index >= 4) ammo.bees = 1; // and from the fifth, a hive
  // from the fourth siege on, anyone above a squire is shot back at
  let enemy = lv.enemy;
  if (rank !== 'squire' && lv.foe != null) {
    const extra = lv.foe >= 0.55 ? { cluster: 1, bomb: 1 } : lv.foe >= 0.42 ? { cluster: 2 } : lv.foe >= 0.24 ? { fire: 2 } : {};
    enemy = { skill: Math.min(0.85, lv.foe + r.bonus), ammo: { stone: 99, ...extra } };
  }
  return {
    gap: lv.gap,
    heights: lv.heights,
    obstacles: lv.obstacles,
    balloons: lv.balloons,
    wind: lv.wind || 0,
    gusts: lv.gusts,
    guard: index >= PER_ACT && rank !== 'warlord' ? 1.8 : 1, // past the first act your own king is better armoured
    arc: arcFor(index, rank),
    armor: index < 1 ? 1 : r.armor ? r.armor * (lv.helm || 1) : 1,
    helm: index < 1 ? 0 : r.helm || 0, // the most any one shot can take from a king
    blind: rank === 'warlord', // no trace of your last shot // the enemy king wears a better helm
    campaign: lv,
    sides: {
      '-1': { castle: enemy ? lv.home || 'keep' : null, ammo },
      1: { castle: lv.castle, ammo: enemy?.ammo || {}, ai: enemy?.skill },
    },
  };
}
