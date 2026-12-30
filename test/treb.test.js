import test from 'node:test';
import assert from 'node:assert/strict';
import { elevationAt, progressFor, throwAt, speedFor, powerFor, pose, LATEST } from '../src/game/treb.js';
import { initPhysics, World } from '../src/sim/world.js';

await initPhysics();

test('loosing later throws flatter, and each angle has its moment', () => {
  for (let s = 0.05; s <= LATEST; s += 0.05) assert.ok(elevationAt(s) <= elevationAt(s - 0.05));
  for (const e of [1.35, 0.9, 0.6, 0.2]) assert.ok(Math.abs(elevationAt(progressFor(e)) - e) < 1e-9);
  assert.ok(Math.abs(powerFor(speedFor(0.6)) - 0.6) < 1e-9);
});

test('both sides throw toward each other from above the ground', () => {
  const w = new World({ gap: 24 });
  for (const side of [-1, 1]) {
    const t = throwAt(w, side, 0.78, 0.7);
    assert.ok(t.vx * side < 0 && t.vy > 0);
    assert.ok(t.from.y > w.ground(side) + 2);
  }
});

test('the stone never sinks into the ground during a swing', () => {
  for (let s = 0; s <= LATEST; s += 0.02) assert.ok(pose(s).stone.y >= 0.5);
});

test('a fresh throw passes the thrower\'s own wall, then behaves like any other stone', () => {
  const w = new World({ gap: 24 });
  w.releaseAt = { ahead: 0, up: 3 };
  const wall = [0, 1, 2, 3, 4].map((i) => w.addPiece('stone', w.at(-1, 5), 0.5 + i, 1, 1));
  w.settle(1);
  const shot = w.launch(-1, 'stone', 25, 4, { x: w.at(-1, 8), y: 3 });
  for (let t = 0; t < 0.4; t += 1 / 60) w.step();
  assert.ok(wall.every((p) => !p.gone && p.dmg === 0));
  assert.ok(shot.gone || shot.x > w.at(-1, 4));
});

test('never loosing drops the stone on your own land', () => {
  const w = new World({ gap: 24 });
  for (const side of [-1, 1]) {
    const t = throwAt(w, side, LATEST, 1);
    assert.ok(t.vy < 0 && Math.abs(t.vx) < 4 && t.from.x * side > w.gap / 2 + 1);
  }
});
