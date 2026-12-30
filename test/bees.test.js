import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics, World } from '../src/sim/world.js';
import { DT } from '../src/sim/defs.js';

await initPhysics();

test('a hive breaks where it lands and its swarm reaches a king behind a wall', () => {
  const w = new World({ gap: 24 });
  for (let i = 0; i < 4; i++) w.addPiece('stone', w.at(1, 5), 0.5 + i, 1, 1);
  const king = w.addKing(1, w.at(1, 9), 0.8);
  w.settle(1);
  w.addShot('bees', -1, w.at(1, 4), 3, 3, -3);
  for (let t = 0; t < 7; t += DT) w.step();
  assert.ok(king.hp < 80, `king has ${king.hp}`);
  assert.equal(w.swarms.length, 0);
});
