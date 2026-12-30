import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics } from '../src/sim/world.js';
import { Match, campaignConfig, FOE } from '../src/game/match.js';
import { LEVELS } from '../src/game/levels.js';
import { DT } from '../src/sim/defs.js';

await initPhysics();
const run = (m, secs) => { for (let i = 0; i < secs / DT && m.phase !== 'over'; i++) m.step(); };

test('a campaign siege is lost as soon as the last shot is spent, even if the enemy could keep firing', () => {
  const lv = LEVELS.find((l) => l.enemy);
  const m = new Match(campaignConfig({ ...lv, ammo: { stone: 1 } }));
  m.fire(10, 2);
  run(m, 14);
  assert.equal(m.phase, 'over');
  assert.equal(m.winner, FOE);
  assert.equal(m.sides[FOE].shots, 0);
});
