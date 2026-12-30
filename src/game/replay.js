// Records the last few seconds of a battle so the deciding blow can be watched again in slow motion.
const KEEP = 8; // seconds of tape
const BEFORE = 1.5, AFTER = 1.1; // shown around the moment the king fell
const SPEED = 0.42;
const FX = ['break', 'explosion', 'firebomb', 'splash', 'ability', 'balloon', 'kingdown'];

export class Tape {
  constructor() { this.frames = []; this.killAt = null; this.spot = null; this.t = 0; }

  record(world, events) {
    const t = world.time;
    this.frames.push({
      t,
      objects: world.objects.filter((o) => !o.gone).map((o) => [o, o.x, o.y, o.angle, o.dmg, o.burn, o.dead, o.hp, o.hurtT]),
      events: events.filter((e) => FX.includes(e.type)),
    });
    while (this.frames.length && this.frames[0].t < t - KEEP) this.frames.shift();
    const down = events.find((e) => e.type === 'kingdown');
    if (down) { this.killAt = t; this.spot = { x: down.x, y: down.y }; }
  }

  // ready once enough has happened after the fall to be worth showing
  start() {
    if (this.killAt == null || !this.frames.length || this.frames.at(-1).t - this.killAt < 0.3) return null;
    const from = this.killAt - BEFORE, to = Math.min(this.killAt + AFTER, this.frames.at(-1).t);
    const i = this.frames.findIndex((f) => f.t >= from);
    return { i: Math.max(0, i), t: this.frames[Math.max(0, i)].t, to, spot: this.spot };
  }

  // Moves playback on and returns the frame to show plus the effects that fire in this step; null when finished.
  advance(play, dt) {
    play.t += dt * SPEED;
    const events = [];
    while (play.i < this.frames.length && this.frames[play.i].t <= play.t) events.push(...this.frames[play.i++].events);
    if (play.t >= play.to) return null;
    return { frame: this.frames[Math.max(0, play.i - 1)], events };
  }
}
