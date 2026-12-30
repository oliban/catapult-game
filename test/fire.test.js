import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics, World } from '../src/sim/world.js';
import { DT, AMMO } from '../src/sim/defs.js';

await initPhysics();
const run = (w, secs) => { for (let t = 0; t < secs; t += DT) w.step(); };

test('a keg that catches from a burning neighbour blows within a second', () => {
  const w = new World({ gap: 24 });
  const crate = w.addPiece('wood', 19, 0.5, 1, 1), keg = w.addPiece('powder', 20, 0.475, 0.8, 0.95);
  w.settle(1); w.ignite(crate); run(w, 1);
  assert.ok(keg.gone);
});

test('flames set off the bomb hanging from a balloon, and leave other balloons be', () => {
  const w = new World({ gap: 24 });
  w.settle(1);
  w.addBalloon(0, 10, 'bomb'); w.addBalloon(3, 10, 'iron');
  w.explode(1.5, 10, AMMO.fire.burst);
  assert.deepEqual(w.balloons.map((b) => b.reward), ['iron']);
});

test('the helm caps what one shot can take, but not a fall into the gorge', () => {
  const w = new World({ gap: 24 });
  const k = w.addKing(1, 20, 0.8);
  w.settle(1);
  w.helm = 60;
  w._hurt(k, 500);
  assert.equal(k.hp, 40);
  w.launch(-1, 'stone', -5, 5);
  w._hurt(k, 500);
  assert.equal(k.dead, true);
  const other = w.addKing(1, 22, 0.8);
  w._hurt(other, 1000);
  assert.equal(other.dead, true);
});
