import { clamp, rnd } from './util.js';

export class Camera {
  constructor() {
    this.x = 0; this.y = 10; this.z = 14;
    this.t = { x: 0, y: 10, z: 14 };
    this.W = 1; this.H = 1; this.ox = 0; this.oy = 0;
  }
  screenX(wx) { return (wx - this.x - this.ox) * this.z + this.W / 2; }
  screenY(wy) { return this.H / 2 - (wy - this.y - this.oy) * this.z; }
  worldX(sx) { return (sx - this.W / 2) / this.z + this.x + this.ox; }
  worldY(sy) { return (this.H / 2 - sy) / this.z + this.y + this.oy; }

  // show x0..x1 with the ground `floor` near the bottom and at least `top` metres above it
  frame(x0, x1, floor, top = 16, groundAt = 0.74) {
    const z = clamp(Math.min(this.W / (x1 - x0), (this.H * (groundAt - 0.14)) / top), 4, 60);
    this.t.z = z;
    this.t.x = (x0 + x1) / 2;
    this.t.y = floor + ((groundAt - 0.5) * this.H) / z;
  }
  snap() { Object.assign(this, this.t); }
  update(dt, speed, shake) {
    const e = 1 - Math.exp(-dt * speed);
    this.x += (this.t.x - this.x) * e;
    this.y += (this.t.y - this.y) * e;
    this.z *= Math.pow(this.t.z / this.z, e);
    this.ox = rnd(shake, -shake) * 0.5;
    this.oy = rnd(shake, -shake) * 0.5;
  }
  apply(ctx, dpr) {
    const z = this.z * dpr;
    ctx.setTransform(z, 0, 0, -z, dpr * (this.W / 2) - (this.x + this.ox) * z, dpr * (this.H / 2) + (this.y + this.oy) * z);
  }
}
