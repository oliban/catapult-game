// Owns the canvases, the camera and the effects, and turns a Match into pictures and sound.
import { Camera } from '../render/camera.js';
import { Scenery } from '../render/scenery.js';
import { Fx } from '../render/fx.js';
import { Post } from '../render/post.js';
import { THEMES } from '../render/themes.js';
import { drawPiece, drawKing, drawShot, drawCatapult, TEAM } from '../render/sprites.js';
import { clamp, rnd, TAU, makeCanvas, drawBlob } from '../render/util.js';
import { GRAVITY, DT, GORGE_DEPTH, AMMO } from '../sim/defs.js';
import { sfx } from '../audio/index.js';
import { PLAYER, FOE, RELOAD } from './match.js';
import { Tape } from './replay.js';
import { Town } from '../render/props.js';
import { drawTrebuchet } from '../render/trebuchet.js';
import { powerFor, RELEASE } from './treb.js';

export class View {
  constructor(canvas) {
    this.post = new Post(canvas);
    this.scene = this.post.gl ? makeCanvas(2, 2) : canvas;
    this.glow = makeCanvas(2, 2);
    this.ctx = this.scene.getContext('2d', { alpha: false });
    this.gctx = this.glow.getContext('2d');
    this.cam = new Camera();
    this.scenery = new Scenery();
    this.scenery.onThunder = () => setTimeout(sfx.thunder, 400);
    this.fx = new Fx();
    this.now = 0;
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize() {
    const W = innerWidth, H = innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.6);
    this.cam.W = W; this.cam.H = H;
    this.scene.width = Math.round(W * this.dpr); this.scene.height = Math.round(H * this.dpr);
    this.glow.width = Math.round(W / 4); this.glow.height = Math.round(H / 4);
    this.post.resize(this.scene.width, this.scene.height);
  }

  attach(match, theme, { quiet = false } = {}) {
    this.match = match;
    this.theme = THEMES[theme] || THEMES.noon;
    this.quiet = quiet;
    this.fx.clear();
    this.waves = [];
    this.slow = 0;
    this.hold = null;
    this.manual = 0;
    this.swing = { '-1': 0, 1: 0 };
    this.armed = { '-1': 1, 1: 1 };
    this.wobble = { '-1': 0, 1: 0 };
    this.paths = { '-1': [], 1: [] };
    this.combo = 0;
    this.booms = 0;
    this.praise = null;
    this.machine = null; // what the player's hands are doing: { side, phase: 'load' | 'swing', load, s }
    this.loosed = { '-1': null, 1: null };
    this.aim = null;
    this.lastPull = { '-1': null, 1: null };
    this.ghost = null;
    this.town = new Town(THEMES[theme] ? theme : 'noon', match.world.gap);
    this.tape = new Tape();
    this.playback = null;
    this.frameOverview();
    this.cam.snap();
  }

  play(fn, ...a) { if (!this.quiet) sfx[fn](...a); }

  // ---------- camera ----------
  bounds() {
    const w = this.match.world;
    let x0 = w.launchPoint(PLAYER).x - (this.trebuchet ? 6 : 3.5), x1 = w.launchPoint(FOE).x + (this.trebuchet ? 6 : 3.5), top = 12;
    for (const o of w.objects) {
      if (o.type === 'shot') continue;
      x0 = Math.min(x0, o.x - 1.6); x1 = Math.max(x1, o.x + 1.6);
      top = Math.max(top, o.y - w.ground(Math.sign(o.x) || 1) + 4);
    }
    return { x0, x1, top };
  }
  frameOverview() {
    const w = this.match.world, { x0, x1, top } = this.bounds();
    this.cam.frame(x0, x1, Math.min(w.ground(-1), w.ground(1)), top);
    this.base = { ...this.cam.t };
  }

  updateCamera(dt) {
    const m = this.match, w = m.world, cam = this.cam;
    this.manual = Math.max(0, this.manual - dt);
    if (this.manual > 0) return;
    const shots = w.shots();
    if (this.hold) {
      this.hold.t -= dt;
      const z = clamp(cam.W / 24, this.base.z, 46);
      cam.t.x = this.hold.x; cam.t.z = z; cam.t.y = this.hold.y + (cam.H * 0.06) / z;
      if (this.hold.t <= 0) this.hold = null;
      return;
    }
    if (m.phase === 'flight' && shots.length) {
      const s = shots.reduce((a, b) => (b.y > a.y ? b : a));
      const floor = Math.min(w.ground(-1), w.ground(1));
      const inward = Math.abs(s.x) < w.gap / 2;
      let z = this.base.z * (inward ? 1.22 : 1.4);
      z = Math.min(z, (cam.H * 0.58) / Math.max(10, s.y - floor + 4));
      const half = cam.W / 2 / z, b = this.bounds();
      const lo = Math.min(b.x0 + half, 0), hi = Math.max(b.x1 - half, 0);
      cam.t.z = z;
      cam.t.x = clamp(s.x + Math.sign(s.pvx) * half * 0.22, lo, hi);
      cam.t.y = floor + (0.22 * cam.H) / z + Math.min(0, s.y - floor + 6) * 0.5;
      return;
    }
    if (m.phase === 'flight') return; // linger on the wreckage
    this.frameOverview();
  }

  // ---------- events from the simulation ----------
  handleEvents() {
    const m = this.match, w = m.world, fx = this.fx;
    for (const e of w.events) {
      this.town.react(w, e);
      switch (e.type) {
        case 'launch':
          this.swing[e.side] = 1; this.wobble[e.side] = 1;
          if (!this.loosed[e.side]?.fresh) {
            const plan = m.realtime ? m.sides[e.side].plan : m.plan;
            this.loosed[e.side] = { s: RELEASE, load: plan ? powerFor(plan.speed) : 0.7 };
          }
          this.loosed[e.side].fresh = false; this.combo = 0; this.hold = null; if (!m.realtime) this.manual = 0;
          this.paths[e.side] = [];
          this.booms = 0;
          fx.dust(e.x, w.ground(e.side) + 0.3, 8, 0.8);
          fx.shake = Math.max(fx.shake, 0.18);
          this.play('launch');
          if (e.kind === 'cow') { this.play('moo', 1.15); if (!this.quiet) this.shout('MOOOOO!', '#ffffff', 1); }
          break;
        case 'impact':
          this.play('thud', e.power);
          if (e.power > 3) fx.dust(e.x, e.y - 0.3, Math.min(7, 1 + e.power / 5) | 0, 0.4);
          fx.shake = Math.max(fx.shake, Math.min(e.power, 60) * 0.006);
          break;
        case 'firsthit':
          if (e.kind === 'cow') { this.play('moo', 0.8); fx.dust(e.x, e.y, 14, 1.1); fx.shake = Math.max(fx.shake, 0.5); }
          if (!this.quiet && !m.sides[e.shot.side].gunner && (w.kings[-e.shot.side] || []).some((k) => !k.gone && Math.hypot(k.x - e.x, k.y - e.y) < 1.3)) this.shout('BULLSEYE!', '#8dffb0', 2);
          this.scar(e.x, e.y, e.kind === 'ember' ? 0.4 : 0.9, e.kind === 'ember' || e.kind === 'fire');
          if (e.kind === 'stone' || e.kind === 'iron') { fx.dust(e.x, e.y, 10, 0.9); fx.shake = Math.max(fx.shake, 0.35); }
          break;
        case 'break':
          fx.debris(e.x, e.y, e.mat, e.w, e.h, e.angle);
          this.play(e.mat === 'powder' ? 'wood' : e.mat);
          fx.shake = Math.max(fx.shake, 0.16);
          if (Math.sign(e.x) === FOE && !this.quiet) fx.tally(e.x, e.y, e.score);
          if (++this.combo === 7 && !this.quiet) this.shout('DEVASTATION!', '#ffb347', 1);
          break;
        case 'explosion':
        case 'firebomb':
          fx.explosion(e.x, e.y, e.r, e.type === 'firebomb');
          this.scar(e.x, e.y, e.r * 0.55, true);
          this.waves.push({ x: e.x, y: e.y, r: 0, a: clamp(e.r / 5, 0.25, 1) });
          if (e.r > 2) this.play('explosion', e.r); else this.play('crackle');
          if (e.type === 'explosion' && e.r > 2 && ++this.booms === 3 && !this.quiet) this.shout('CHAIN REACTION!', '#ff9a4a', 3);
          break;
        case 'ignite': this.play('ignite'); break;
        case 'splash': fx.splash(e.x, e.y); this.play('splash'); break;
        case 'ability':
          fx.spray('spark', e.x, e.y, 20, 9, { decay: 2, size: 0.09, g: 4 });
          fx.rings.push({ x: e.x, y: e.y, r: 0.2, max: 2.6, life: 1 });
          this.play('ability');
          break;
        case 'balloon': {
          fx.confetti(e.x, e.y, 30);
          fx.spray('chip', e.x, e.y, 16, 8, { color: '#c9a06a', size: 0.18 });
          fx.text(e.x, e.y + 1.5, `+1 ${AMMO[e.reward].name}!`, '#8dffb0', 1.2);
          this.play('gold');
          break;
        }
        case 'fizzle': fx.dust(e.x, e.y, 6, 0.6); break;
        case 'hurt':
          if (e.power >= 3) { fx.text(e.x, e.y + 1.6, `-${Math.round(Math.min(e.power, 100))}`, '#ff6b5e', 1.2); this.play('hurt'); fx.spray('spark', e.x, e.y, 8, 5, { decay: 1.6, size: 0.1 }); }
          break;
        case 'swarm':
          this.play('buzz');
          fx.dust(e.x, e.y, 6, 0.6);
          if (!this.quiet) this.shout('BEES!', '#ffd23f', 2);
          break;
        case 'helm':
          if (!this.quiet) fx.text(e.x, e.y + 2.6, 'THE HELM HOLDS!', '#cfe0ff', 1.1);
          this.play('stone');
          break;
        case 'kingdown': {
          fx.crown(e.x, e.y);
          this.play('kingdown');
          // praise only a person who finished it with their very first stone
          if (!this.quiet && !m.sides[-e.side].gunner && m.sides[-e.side].shots === 1 && !m.aliveKings(e.side)) this.shout('ONE SHOT, ONE CROWN!', '#ffd23f', 4);
          if (e.side === FOE || m.sides[FOE].gunner == null) fx.confetti(e.x, e.y);
          this.hold = { x: e.x, y: Math.max(e.y, w.ground(e.side) + 2), t: 1.9 };
          this.manual = 0;
          this.slow = 1.5;
          fx.flashA = 0.25;
          this.onKingDown?.(e.side);
          break;
        }
      }
    }
    w.events.length = 0;
  }

  // one line of praise at a time; a better feat replaces a lesser one
  shout(text, color, rank) {
    if (this.praise && this.praise.t > 0.4 && this.praise.rank > rank) return;
    this.praise = { text, color, rank, t: 1.9 };
  }

  drawPraise(dt) {
    const p = this.praise;
    if (!p || p.t <= 0 || this.playback) return;
    p.t -= dt;
    const { ctx, cam } = this, age = 1.9 - p.t;
    const size = clamp(cam.W * 0.032, 20, 46) * (1 + Math.max(0, 0.18 - age) * 3);
    ctx.globalAlpha = clamp(p.t * 3, 0, 1);
    ctx.font = `900 ${size}px Cinzel, Georgia, serif`; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.18; ctx.strokeStyle = 'rgba(30,15,10,.85)';
    ctx.strokeText(p.text, cam.W / 2, cam.H * 0.34);
    ctx.fillStyle = p.color; ctx.fillText(p.text, cam.W / 2, cam.H * 0.34);
    ctx.globalAlpha = 1;
  }

  // leave a mark if this happened at ground level
  scar(x, y, r, burnt) {
    const w = this.match.world, side = Math.sign(x), d = Math.abs(x) - w.gap / 2;
    if (d > r * 0.5 && y - w.ground(side) < 1.6) this.fx.mark(x, w.ground(side), Math.min(r, d), burnt);
  }

  timeScale() { return this.slow > 0 ? 0.25 : 1; }

  // ---------- instant replay ----------
  startReplay() {
    const m = this.match, loser = -m.winner;
    const decided = m.phase === 'over' && m.hasKing(loser) && !m.aliveKings(loser);
    const play = this.quiet || !decided ? null : this.tape.start();
    if (!play) return false;
    this.playback = { ...play, frame: this.tape.frames[play.i] };
    this.scorch = [...this.fx.scorch];
    this.fx.clear();
    this.waves = [];
    this.slow = 0;
    this.hold = null;
    for (const f of this.town.folk) { f.fear = 0; f.joy = 0; f.d = f.target = f.home; }
    return true;
  }

  stopReplay() {
    if (!this.playback) return;
    this.playback = null;
    this.fx.clear();
    this.fx.scorch = this.scorch;
  }

  updateReplay(dt) {
    const p = this.playback, step = this.tape.advance(p, dt);
    if (!step) { this.stopReplay(); this.onReplayEnd?.(); return; }
    p.frame = step.frame;
    this.town.update(dt * 0.42);
    for (const e of step.events) {
      this.town.react(this.match.world, e);
      if (e.type === 'break') { this.fx.debris(e.x, e.y, e.mat, e.w, e.h, e.angle); this.play(e.mat === 'powder' ? 'wood' : e.mat); }
      if (e.type === 'explosion' || e.type === 'firebomb') {
        this.fx.explosion(e.x, e.y, e.r, e.type === 'firebomb');
        this.waves.push({ x: e.x, y: e.y, r: 0, a: clamp(e.r / 5, 0.25, 1) });
        this.play('explosion', e.r);
      }
      if (e.type === 'splash') this.fx.splash(e.x, e.y);
      if (e.type === 'kingdown') { this.fx.crown(e.x, e.y); this.fx.confetti(e.x, e.y); this.play('kingdown'); }
      if (e.type === 'ability') this.fx.rings.push({ x: e.x, y: e.y, r: 0.2, max: 2.6, life: 1 });
    }
    for (const [o, x, y] of p.frame.objects) if (o.type === 'shot') this.fx.track({ ...o, x, y });
    for (const wv of this.waves) { wv.r += dt * 0.35; wv.a -= dt * 0.7; }
    this.waves = this.waves.filter((wv) => wv.a > 0);
    this.fx.update(dt * 0.42);
    const cam = this.cam, z = clamp(cam.W / 30, this.base.z, 40);
    cam.t.z = z; cam.t.x = p.spot.x; cam.t.y = Math.max(p.spot.y, this.match.world.ground(Math.sign(p.spot.x) || 1) + 2) + (cam.H * 0.08) / z;
    cam.update(dt, 3.5, this.fx.shake);
  }

  // draw the past by lending the world its old positions for one frame
  draw(dt) {
    if (!this.playback) return this.render(dt);
    const w = this.match.world, live = w.objects;
    const keep = [];
    w.objects = this.playback.frame.objects.map(([o, x, y, angle, dmg, burn, dead, hp, hurtT]) => {
      keep.push([o, o.x, o.y, o.angle, o.dmg, o.burn, o.gone, o.dead, o.hp, o.hurtT]);
      Object.assign(o, { x, y, angle, dmg, burn, gone: false });
      if (o.type === 'king') Object.assign(o, { dead, hp, hurtT });
      return o;
    });
    this.render(dt);
    for (const [o, x, y, angle, dmg, burn, gone, dead, hp, hurtT] of keep) {
      Object.assign(o, { x, y, angle, dmg, burn, gone });
      if (o.type === 'king') Object.assign(o, { dead, hp, hurtT });
    }
    w.objects = live;
  }

  update(dt) {
    this.now += dt;
    const m = this.match, w = m.world;
    this.slow = Math.max(0, this.slow - dt);
    if (this.playback) return this.updateReplay(dt);
    if (!this.quiet && m.phase !== 'build') this.tape.record(w, w.events);
    this.handleEvents();
    for (const s of w.shots()) {
      this.fx.track(s);
      if (!s.hit) {
        const p = this.paths[s.side], last = p[p.length - 1];
        if (!last || Math.hypot(s.x - last.x, s.y - last.y) > 1.6) p.push({ x: s.x, y: s.y });
      }
    }
    for (const o of w.objects) {
      if (o.burn > 0 && Math.random() < dt * 14 * Math.min(3, o.w * o.h + 0.5)) {
        const c = Math.cos(o.angle), sn = Math.sin(o.angle), lx = rnd(o.w / 2, -o.w / 2), ly = rnd(o.h / 2, -o.h / 2);
        const x = o.x + lx * c - ly * sn, y = o.y + lx * sn + ly * c;
        this.fx.add({ type: 'flame', x, y, vx: rnd(0.6, -0.6) + w.wind * 0.2, vy: rnd(2.6, 0.8), g: -3, decay: rnd(2, 1.1), size: rnd(0.5, 0.25) });
        if (Math.random() < 0.25) this.fx.add({ type: 'smoke', color: '50,40,42', x, y: y + 0.6, vx: w.wind * 0.6, vy: rnd(2.5, 1.2), g: -0.4, decay: 0.45, size: 0.6, alpha: 0.45 });
        this.play('crackle');
      }
    }
    for (const s of [-1, 1]) {
      if (this.swing[s] > 0.45) this.armed[s] = 0;
      this.swing[s] = Math.max(0, this.swing[s] - dt * (this.swing[s] > 0.45 ? 5 : 0.9));
      this.wobble[s] = Math.max(0, this.wobble[s] - dt * 1.7);
    }
    for (const wv of this.waves) { wv.r += dt * 0.75; wv.a -= dt * 1.5; }
    this.waves = this.waves.filter((wv) => wv.a > 0);
    this.fx.update(dt * this.timeScale());
    this.town.update(dt * this.timeScale());
    this.updateCamera(dt);
    this.cam.update(dt, m.phase === 'flight' ? 4.5 : 3, this.fx.shake);
  }

  // ---------- drawing ----------
  render(dt) {
    const { ctx, gctx, cam, dpr, theme, now, fx } = this;
    const m = this.match, w = m.world, W = cam.W, H = cam.H;
    gctx.setTransform(1, 0, 0, 1, 0, 0);
    gctx.globalCompositeOperation = 'source-over';
    gctx.fillStyle = '#000';
    gctx.fillRect(0, 0, this.glow.width, this.glow.height);
    gctx.setTransform(0.25, 0, 0, 0.25, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.scenery.sky(ctx, gctx, theme, cam, W, H, now, dt);

    cam.apply(ctx, dpr);
    cam.apply(gctx, 0.25);
    gctx.globalCompositeOperation = 'lighter';
    this.scenery.terrain(ctx, gctx, theme, w, now);

    this.town.draw(ctx, gctx, w, theme, now);
    fx.drawMarks(ctx);
    this.drawPaths();
    fx.drawTrails(ctx);

    // catapults
    for (const s of [PLAYER, FOE]) {
      const side = m.sides[s];
      if (s === FOE && !side.gunner && !Object.keys(side.ammo).length) continue; // nobody to man it
      const p = w.launchPoint(s);
      let mine = m.turn === s && m.phase === 'aim';
      let pull = mine ? (this.aim?.side === s ? this.aim.power : side.gunner && m.plan ? clamp((m.timer - 0.5) / 1.2, 0, 1) * clamp(m.plan.speed / 40, 0.3, 1) : 0) : 0;
      let loaded = m.ammoLeft(s) > 0 && !(m.phase === 'flight' && m.turn === s);
      if (m.realtime) {
        mine = m.ready(s);
        loaded = loaded && mine;
        pull = this.aim?.side === s ? this.aim.power : side.windup ? clamp((1.3 - side.windup) / 1.1, 0, 1) * clamp(side.plan.speed / 40, 0.3, 1) : 0;
      }
      // winch the empty arm down smoothly before the next stone appears in it
      this.armed[s] = loaded ? Math.min(1, this.armed[s] + dt * 2.2) : 0;
      if (this.trebuchet) {
        this.drawMachine(ctx, s, p.x, w.ground(s), loaded, mine);
      } else drawCatapult(ctx, s, p.x, w.ground(s), {
        pull, swing: this.swing[s], wobble: this.wobble[s], ammo: loaded && this.armed[s] > 0.85 ? side.selected : null, ready: this.armed[s], now, active: mine && !this.quiet,
      });
      if (m.realtime && side.reload > 0) this.reloadRing(ctx, p.x, w.ground(s) + 5.2, 1 - side.reload / (side.gunner ? 8.5 - side.skill * 3.5 : RELOAD));
    }

    if (theme.torches) this.torches(ctx, gctx, w, now);

    // castles
    const shots = w.shots();
    for (const o of w.objects) {
      if (o.type === 'shot') continue;
      ctx.save();
      ctx.translate(o.x, o.y);
      ctx.rotate(o.angle);
      ctx.scale(1, -1);
      if (o.type === 'piece') {
        drawPiece(ctx, gctx, o, now);
        if (o.burn > 0) drawBlob(gctx, '255,120,30', 0, 0, Math.max(o.w, o.h) * 0.9, 0.5);
        if (o.mat === 'gold') { const tw = Math.max(0, Math.sin(now * 2.2 + o.seed)); drawBlob(gctx, '255,210,80', 0, 0, 1.4, 0.3 + tw * 0.4); }
      } else {
        const near = shots.find((s) => Math.hypot(s.x - o.x, s.y - o.y) < 12 && s.side !== o.side);
        const hurt = m.world.time - (o.lastHurt ?? -9) < 2.5;
        const mood = near || hurt || o.hp < 40 ? 'scared' : m.turn === o.side && m.phase === 'flight' ? 'smug' : 'calm';
        const s = near || shots[0];
        const lx = s ? clamp((s.x - o.x) / 8, -1, 1) : -o.side * 0.6, ly = s ? clamp((o.y - s.y) / 8, -1, 1) : 0;
        ctx.translate(0, -0.14); ctx.scale(1.18, 1.18);
        drawKing(ctx, o, now, mood, lx, ly);
      }
      if (w.drag?.obj === o) { ctx.strokeStyle = '#fff3a0'; ctx.lineWidth = 0.1; ctx.strokeRect(-o.w / 2, -o.h / 2, o.w, o.h); }
      ctx.restore();
    }

    for (const b of w.balloons) this.drawBalloon(ctx, gctx, b, now);

    // projectiles
    for (const s of shots) {
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.angle); ctx.scale(1, -1);
      drawShot(ctx, s.kind, s.r, now);
      ctx.restore();
      if (s.kind === 'fire' || s.kind === 'ember') drawBlob(gctx, '255,150,50', s.x, s.y, s.r * 4, 0.8);
      if (s.boosted) drawBlob(gctx, '120,180,255', s.x, s.y, 3, 0.9);
    }

    this.drawSwarms(ctx, now);
    fx.draw(ctx, gctx);
    this.drawGhost();
    this.drawAim(gctx);

    // screen-space overlays
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    gctx.setTransform(0.25, 0, 0, 0.25, 0, 0);
    this.scenery.drawWeather(ctx, gctx, theme, W, H, dt * this.timeScale(), now, w.wind);
    this.drawKingBars();
    fx.drawTexts(ctx, cam);
    this.drawPraise(dt);
    this.drawShotPointer();
    // letterbox for the fall of a king
    this.bars = (this.bars || 0) + ((this.slow > 0 || this.hold || this.playback ? 1 : 0) - (this.bars || 0)) * Math.min(1, dt * 7);
    if (this.bars > 0.01 && !this.quiet) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H * 0.085 * this.bars);
      ctx.fillRect(0, H - H * 0.085 * this.bars, W, H * 0.085 * this.bars + 1);
    }
    if (this.playback) {
      ctx.textAlign = 'center'; ctx.fillStyle = '#ffe29a';
      ctx.font = '900 22px Cinzel, Georgia, serif';
      ctx.fillText('●  THE DECIDING BLOW', W / 2, H * 0.06);
      ctx.font = '700 13px Cinzel, Georgia, serif'; ctx.fillStyle = 'rgba(255,255,255,.75)';
      ctx.fillText('click to skip', W / 2, H - H * 0.03);
    }
    this.drawPull();
    this.drawCue();
    this.drawTutorial();

    this.post.render(this.scene, this.glow, {
      tint: theme.tint,
      waves: this.waves.map((wv) => ({ x: cam.screenX(wv.x) / W, y: 1 - cam.screenY(wv.y) / H, r: wv.r, a: clamp(wv.a, 0, 1) })),
      flash: Math.min(0.35, fx.flashA * 0.6) + Math.max(0, this.scenery.flash) * 0.05,
      time: now,
      sat: this.slow > 0 ? 0.75 : 1.1,
    });
  }

  // where this side's trebuchet is in its cycle: in the player's hands, the computer's, following through or waiting
  drawMachine(ctx, s, x, y, loaded, mine) {
    const m = this.match, side = m.sides[s], held = this.machine?.side === s ? this.machine : null;
    let swing = 0, load = 0.12, ammo = loaded && this.armed[s] > 0.85 ? side.selected : null, shake = 0;
    const plan = side.gunner ? (m.realtime ? side.windup ? side.plan : null : m.phase === 'aim' && m.turn === s ? m.plan : null) : null;
    if (held) {
      load = held.load;
      if (held.phase === 'swing') swing = held.s;
      else shake = held.load < 1 ? 0.4 : 0;
    } else if (plan) {
      const k = m.realtime ? (1.3 - side.windup) / 1.3 : clamp((m.timer - 0.5) / 1.3, 0, 1);
      load = 0.12 + (powerFor(plan.speed) - 0.12) * Math.min(1, k * 2);
      swing = Math.max(0, k * 2 - 1) * RELEASE; // its stone leaves from one fixed spot, so stop the arm there
    } else if (this.swing[s] > 0 && this.loosed[s]) {
      // follow through, then winch back down
      const l = this.loosed[s], w = this.swing[s];
      swing = w > 0.45 ? l.s + (1.2 - l.s) * Math.min(1, (1 - w) / 0.55) : 1.2 * (w / 0.45);
      load = l.load * Math.min(1, w * 2);
      ammo = null;
    }
    drawTrebuchet(ctx, s, x, y, { s: swing, load, ammo, now: this.now, active: mine && !this.quiet, shake });
  }

  drawSwarms(ctx, now) {
    for (const z of this.match.world.swarms) {
      const spread = 0.6 + Math.min(1, (5 - z.t) * 1.5) * 0.9, n = Math.ceil(40 * Math.min(1, z.t));
      for (let i = 0; i < n; i++) {
        const a = now * (5 + (i % 5)) + i * 2.4, rr = spread * (0.35 + ((i * 7) % 10) / 12);
        const x = z.x + Math.cos(a) * rr, y = z.y + Math.sin(a * 1.4 + i) * rr * 0.8;
        ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.ellipse(x, y, 0.19, 0.14, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#231608'; ctx.fillRect(x - 0.04, y - 0.13, 0.09, 0.26);
        ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(x, y + 0.18, 0.09 + 0.03 * Math.sin(now * 60 + i), 0, TAU); ctx.fill();
      }
    }
  }

  drawBalloon(ctx, gctx, b, now) {
    const { x, y } = b, sway = Math.sin(now * 1.3 + b.phase) * 0.12;
    ctx.save(); ctx.translate(x, y); ctx.rotate(sway);
    ctx.strokeStyle = '#3a2415'; ctx.lineWidth = 0.07;
    for (const dx of [-0.7, 0.7]) { ctx.beginPath(); ctx.moveTo(dx, -0.4); ctx.lineTo(dx * 0.55, -1.7); ctx.stroke(); }
    const g = ctx.createRadialGradient(-0.4, 0.7, 0.1, 0, 0.2, 1.5);
    g.addColorStop(0, '#fff0b8'); g.addColorStop(0.5, '#e8a53a'); g.addColorStop(1, '#8a4718');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0.3, 1.2, 1.35, 0, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(150,40,30,.75)'; ctx.lineWidth = 0.16;
    for (const k of [0.35, 0.82]) { ctx.beginPath(); ctx.ellipse(0, 0.3, 1.2 * k, 1.35, 0, 0, TAU); ctx.stroke(); }
    ctx.fillStyle = '#7b4d25'; ctx.strokeStyle = '#2a170a'; ctx.lineWidth = 0.08;
    ctx.fillRect(-0.5, -2.35, 1, 0.7); ctx.strokeRect(-0.5, -2.35, 1, 0.7);
    ctx.translate(0, -2); ctx.scale(1, -1);
    drawShot(ctx, b.reward, 0.27, now);
    ctx.restore();
    drawBlob(gctx, '255,200,100', x, y, 2.2, 0.3);
  }

  // over the machine: what to do with your hands right now
  drawCue() {
    const m = this.match, { ctx, cam } = this;
    if (!this.trebuchet || this.quiet || m.phase !== 'aim' || m.sides[m.turn].gunner || this.playback) return;
    const h = this.machine, taught = m.sides[m.turn].shots >= 3 && this.levelIndex !== 0;
    if (!h && (taught || (m.realtime && m.sides[m.turn].reload > 0))) return;
    const p = m.world.launchPoint(m.turn), x = cam.screenX(p.x), y = cam.screenY(m.world.ground(m.turn) + 11);
    const line = !h ? 'HOLD to load rocks' : h.phase === 'load' ? `${Math.round(h.load * 100)}%  -  LET GO to swing` : 'CLICK to loose!';
    const urgent = h?.phase === 'swing';
    ctx.font = `900 ${urgent ? 26 : 18}px Cinzel, Georgia, serif`; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(30,15,10,.85)';
    const tx = clamp(x, 170, cam.W - 170);
    ctx.strokeText(line, tx, y); ctx.fillStyle = urgent ? '#ffd23f' : '#fff'; ctx.fillText(line, tx, y);
    if (h?.phase === 'load') {
      ctx.fillStyle = 'rgba(20,10,8,.8)'; ctx.fillRect(tx - 82, y + 9, 164, 12);
      ctx.fillStyle = `hsl(${110 - h.load * 110},90%,58%)`; ctx.fillRect(tx - 80, y + 11, 160 * h.load, 8);
    }
  }

  // shows a new player how to shoot
  drawTutorial() {
    const m = this.match;
    if (this.trebuchet) return;
    if (this.quiet || this.levelIndex !== 0 || !m.cfg.campaign || m.sides[-1].shots || m.phase !== 'aim' || this.aim || m.timer < 0.5) return;
    const { ctx, cam } = this, k = (this.now % 2.4) / 2.4;
    const p = Math.min(1, Math.max(0, (k - 0.15) / 0.55)), e = p * p * (3 - 2 * p);
    const x0 = cam.W * 0.4, y0 = cam.H * 0.48, x = x0 - e * cam.W * 0.13, y = y0 + e * cam.H * 0.17;
    ctx.globalAlpha = k > 0.85 ? (1 - k) / 0.15 : Math.min(1, k / 0.15);
    ctx.setLineDash([8, 8]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x, y); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.strokeStyle = '#2a1608'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, p > 0 && p < 1 ? 16 : 20, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.font = '700 18px Cinzel, Georgia, serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 6; ctx.lineJoin = 'round';
    ctx.strokeText('Drag back, then let go', x0 - cam.W * 0.05, y0 + cam.H * 0.24);
    ctx.fillText('Drag back, then let go', x0 - cam.W * 0.05, y0 + cam.H * 0.24);
    ctx.globalAlpha = 1;
  }

  reloadRing(ctx, x, y, k) {
    ctx.lineWidth = 0.28; ctx.strokeStyle = 'rgba(20,10,20,.6)';
    ctx.beginPath(); ctx.arc(x, y, 0.75, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#ffd23f';
    ctx.beginPath(); ctx.arc(x, y, 0.75, Math.PI / 2, Math.PI / 2 - TAU * k, true); ctx.stroke();
  }

  torches(ctx, gctx, w, now) {
    for (const s of [-1, 1]) for (const d of [1.2, 7, 26]) {
      const x = w.at(s, d), y = w.ground(s);
      ctx.fillStyle = '#3a2616'; ctx.fillRect(x - 0.08, y, 0.16, 1.5);
      ctx.fillStyle = '#4b4650'; ctx.fillRect(x - 0.2, y + 1.4, 0.4, 0.25);
      const f = 1 + Math.sin(now * 13 + d * s) * 0.12 + Math.sin(now * 29 + d) * 0.08;
      drawBlob(ctx, '255,160,50', x, y + 1.95, 0.55 * f, 0.95);
      drawBlob(ctx, '255,240,170', x, y + 1.82, 0.25 * f, 1);
      drawBlob(gctx, '255,140,45', x, y + 1.9, 2.6 * f, 0.55);
    }
  }

  drawPaths() {
    const m = this.match, ctx = this.ctx;
    if (m.phase !== 'aim' || this.quiet || m.cfg.blind) return;
    const side = m.turn;
    if (m.sides[side].gunner) return;
    ctx.fillStyle = 'rgba(255,255,255,.4)';
    for (const p of this.paths[side]) { ctx.beginPath(); ctx.arc(p.x, p.y, 0.14, 0, TAU); ctx.fill(); }
  }

  // the first stretch of the arc while aiming
  drawAim(gctx) {
    const a = this.aim, ctx = this.ctx;
    if (!a) return;
    const w = this.match.world, p = a.origin || w.launchPoint(a.side);
    let x = p.x, y = p.y, vx = a.vx, vy = a.vy, travelled = 0, t = 0;
    const phase = (this.now * 2.5) % 1;
    let next = phase * 0.09;
    const reach = this.match.cfg.arc || 1.15;
    while (t < reach) {
      vx += w.wind * DT; x += vx * DT; y += vy * DT; vy -= GRAVITY * DT; t += DT;
      if (t >= next) {
        next += 0.09;
        const fade = 1 - t / reach;
        ctx.fillStyle = `rgba(255,255,255,${fade * 0.95})`;
        ctx.strokeStyle = `rgba(20,10,20,${fade * 0.6})`; ctx.lineWidth = 0.06;
        ctx.beginPath(); ctx.arc(x, y, 0.1 + fade * 0.14, 0, TAU); ctx.fill(); ctx.stroke();
        drawBlob(gctx, '255,240,200', x, y, 0.5, fade * 0.5);
      }
    }
    return travelled;
  }

  // the rubber band under your finger, with last shot's pull marked so you can repeat or adjust it
  drawPull() {
    const { ctx, cam } = this, m = this.match, a = this.aim;
    if (this.quiet || m.phase !== 'aim' || m.sides[m.turn].gunner) return;
    const text = (s, x, y, size = 15) => {
      ctx.font = `700 ${size}px Cinzel, Georgia, serif`; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(25,12,8,.85)'; ctx.strokeText(s, x, y);
      ctx.fillStyle = '#fff'; ctx.fillText(s, x, y);
    };
    const last = m.cfg.blind ? null : this.lastPull[m.turn];
    if (last) {
      const p = m.world.launchPoint(m.turn), x = cam.screenX(p.x), y = cam.screenY(m.world.ground(m.turn)) + 22;
      text(this.trebuchet ? `last throw: ${Math.round(last.power * 100)}% rocks, loosed at ${Math.round(last.deg)}°` : `last: ${Math.round(last.power * 100)}% at ${Math.round(last.deg)}°`, x, y, 13);
    }
    if (!a?.from) return;
    const { from, to } = a;
    const col = `hsl(${110 - a.power * 110},90%,60%)`;
    if (last) { // where the previous drag ended, relative to this one
      ctx.setLineDash([3, 5]); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(from.x + last.dx, from.y + last.dy, 9, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.lineCap = 'round';
    for (const [w, c] of [[9, 'rgba(25,12,8,.6)'], [5, col]]) {
      ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(from.x, from.y, 6, 0, TAU); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(to.x, to.y, 12, 0, TAU); ctx.stroke();
    text(`${Math.round(a.power * 100)}%  ${Math.round(a.deg)}°`, to.x, to.y + 34);
  }

  drawGhost() {
    const g = this.ghost, ctx = this.ctx;
    if (!g) return;
    ctx.fillStyle = g.ok ? 'rgba(140,255,160,.45)' : 'rgba(255,90,80,.45)';
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.06;
    ctx.fillRect(g.x - g.w / 2, g.y - g.h / 2, g.w, g.h);
    ctx.strokeRect(g.x - g.w / 2, g.y - g.h / 2, g.w, g.h);
  }

  drawKingBars() {
    const { ctx, cam } = this, w = this.match.world;
    if (this.quiet) return;
    for (const s of [-1, 1]) for (const k of w.kings[s] || []) {
      if (k.gone || k.dead) continue;
      const bw = clamp(cam.z * 2, 36, 80), x = cam.screenX(k.x) - bw / 2, y = cam.screenY(k.y + 1.75);
      ctx.fillStyle = 'rgba(20,10,8,.8)'; ctx.beginPath(); ctx.roundRect(x - 2, y - 2, bw + 4, 10, 4); ctx.fill();
      ctx.fillStyle = k.hp > 50 ? '#67d15a' : k.hp > 25 ? '#f0b23a' : '#e5483a';
      ctx.fillRect(x, y, (bw * k.hp) / 100, 6);
      ctx.fillStyle = TEAM[s].main;
      ctx.beginPath(); ctx.moveTo(x + bw / 2 - 5, y + 10); ctx.lineTo(x + bw / 2 + 5, y + 10); ctx.lineTo(x + bw / 2, y + 16); ctx.fill();
    }
  }

  // arrow at the top edge when a shot climbs out of view
  drawShotPointer() {
    const { ctx, cam } = this;
    for (const s of this.match.world.shots()) {
      const x = cam.screenX(s.x), y = cam.screenY(s.y);
      if (y > -5 || s.y < -GORGE_DEPTH) continue;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.moveTo(x, 96); ctx.lineTo(x - 9, 112); ctx.lineTo(x + 9, 112); ctx.fill();
      ctx.font = '700 13px Georgia'; ctx.textAlign = 'center';
      ctx.fillText(`${Math.round(-y / cam.z)} m`, x, 128);
    }
  }
}
