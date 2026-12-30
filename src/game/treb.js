// The trebuchet: load the counterweight, let the arm go, loose the sling at the right instant.
// Pure maths, so that what is drawn, previewed and thrown always agree.
import { MIN_SPEED, MAX_SPEED, CATAPULT_D } from '../sim/defs.js';

export const LOAD_TIME = 1.7; // seconds of holding to fill the counterweight
export const SWING_TIME = 1.55; // seconds from letting go to the arm standing upright
export const SIZE = 1.45; // how much bigger than life the machine is drawn and measured
export const LATEST = 1.15;
const DUD = 1.1;
export const RELEASE = 0.75; // the point in the swing the computer's throws leave from // past this the sling empties itself into the ground
export const PIVOT_H = 2.6, LONG = 2.6, SHORT = 1.0, SLING = 1.45;
export const PIVOT_AHEAD = 1.4; // the axle stands this far nearer the gorge than the catapult spot

// elevation of the throw against progress through the swing: early goes up (or back!), late goes flat
const CURVE = [[0, 2.5], [0.3, 1.75], [0.45, 1.35], [0.78, 0.75], [1, 0.05], [LATEST, -0.6]];
export function elevationAt(s) {
  for (let i = 1; i < CURVE.length; i++) {
    const [s1, e1] = CURVE[i], [s0, e0] = CURVE[i - 1];
    if (s <= s1) return e0 + ((e1 - e0) * Math.max(0, s - s0)) / (s1 - s0);
  }
  return CURVE.at(-1)[1];
}
// the moment in the swing that throws at this elevation
export function progressFor(elevation) {
  for (let i = 1; i < CURVE.length; i++) {
    const [s1, e1] = CURVE[i], [s0, e0] = CURVE[i - 1];
    if (elevation >= e1) return s0 + ((e0 - elevation) / (e0 - e1)) * (s1 - s0);
  }
  return LATEST;
}

export const speedFor = (power) => MIN_SPEED + power * (MAX_SPEED - MIN_SPEED);
export const powerFor = (speed) => Math.min(1, Math.max(0, (speed - MIN_SPEED) / (MAX_SPEED - MIN_SPEED)));
export const loadAfter = (seconds) => Math.min(1, 0.18 + (0.82 * seconds) / LOAD_TIME);

// Where the parts are at progress s, in the machine's own frame: +x toward the enemy, y above the ground.
export function pose(s) {
  const k = Math.min(1, Math.max(0, s)) ** 1.6 + Math.max(0, s - 1) * 0.9;
  const arm = (222 - 160 * k) * (Math.PI / 180); // long arm sweeps from back-and-down, over the top
  const tip = { x: Math.cos(arm) * LONG, y: PIVOT_H + Math.sin(arm) * LONG };
  const end = { x: -Math.cos(arm) * SHORT, y: PIVOT_H - Math.sin(arm) * SHORT };
  // the sling starts in its trough and whips round behind until the stone travels the way it will be thrown
  const whip = elevationAt(Math.max(s, 0.45)) + Math.PI / 2 - Math.PI * 2;
  const t = Math.min(1, Math.max(0, s / 0.45));
  const sling = whip * t * t;
  const stone = { x: tip.x + Math.cos(sling) * SLING, y: Math.max(0.5, tip.y + Math.sin(sling) * SLING) };
  return { arm, tip, end, stone };
}

// The throw you would get by loosing now: velocity and the point the stone leaves from.
// where a well-timed throw leaves from, relative to the catapult spot: the computer aims from here
export function releasePoint() {
  const { stone } = pose(RELEASE);
  return { ahead: PIVOT_AHEAD + stone.x * SIZE, up: stone.y * SIZE };
}

export function throwAt(world, side, s, power) {
  const dir = -side, { stone } = pose(s);
  const from = { x: world.at(side, CATAPULT_D) + dir * (PIVOT_AHEAD + stone.x * SIZE), y: world.ground(side) + stone.y * SIZE };
  // never loosed: the sling just dumps the stone on your own doorstep
  const late = s >= DUD;
  const e = late ? -1.4 : elevationAt(s), v = late ? 14 : speedFor(power);
  if (late) from.x = side * Math.max(Math.abs(from.x), world.gap / 2 + 1.6);
  return { vx: dir * v * Math.cos(e), vy: v * Math.sin(e), from, deg: (e * 180) / Math.PI, power };
}
