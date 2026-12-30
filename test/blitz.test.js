import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics } from '../src/sim/world.js';
import { Match, PLAYER, FOE } from '../src/game/match.js';
import { DT } from '../src/sim/defs.js';

await initPhysics();
const cfg = (ai = 0.6) => ({
  gap: 34, realtime: true, seed: 4,
  sides: { '-1': { castle: 'keep', ammo: { stone: 99, cluster: 2 } }, 1: { castle: 'keep', ammo: { stone: 99 }, ai } },
});
const run = (m, secs) => { for (let i = 0; i < secs / DT && m.phase !== 'over'; i++) { m.step(); m.world.events.length = 0; } };

test('blitz: you must reload between shots, but never wait for the enemy', () => {
  const m = new Match(cfg(null));
  assert.equal(m.fire(15, 15), true);
  assert.equal(m.fire(15, 15), false, 'still reloading');
  run(m, 4.6);
  assert.equal(m.ready(PLAYER), true);
  assert.equal(m.fire(15, 15), true);
  m.dispose();
});

test('blitz: the computer fires on its own clock and can win', () => {
  const m = new Match(cfg());
  run(m, 180);
  assert.ok(m.sides[FOE].shots >= 2);
  assert.equal(m.phase, 'over');
  assert.equal(m.winner, FOE);
  m.dispose();
});

test('blitz: the trick goes to your own newest shot, not the enemy boulder', () => {
  const m = new Match(cfg(0.9));
  run(m, 4.2); // the computer winds up first
  assert.ok(m.sides[FOE].shots >= 1, 'enemy shot in the air');
  m.select('cluster');
  m.fire(16, 20);
  run(m, 0.4);
  assert.equal(m.ability(), true);
  assert.ok(m.world.shots().filter((s) => s.side === PLAYER && s.kind === 'shard').length === 3);
  m.dispose();
});
