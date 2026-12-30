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
  delete m.sides[-1].ammo.cow;
  delete m.sides[-1].ammo.bees; // leave exactly one shot
  m.fire(10, 2);
  run(m, 14);
  assert.equal(m.phase, 'over');
  assert.equal(m.winner, FOE);
  assert.equal(m.sides[FOE].shots, 0);
});

test('nothing can be dragged off the cliff while fortifying, and a king who falls anyway still counts', () => {
  const m = new Match({ gap: 27, sides: { '-1': { castle: 'keep', ammo: { stone: 9 } }, 1: { castle: 'keep', ammo: { stone: 9 } } } });
  const w = m.world, k = w.kings[-1][0];
  m.startBuild();
  w.grab(k.x - 0.4, k.y, -1);
  assert.equal(w.drag?.obj, k);
  for (let i = 0; i < 6 / DT; i++) { w.moveDrag(0, k.y + 3); m.step(); }
  w.release();
  for (let i = 0; i < 4 / DT; i++) m.step();
  assert.equal(k.gone, false, 'dragged into the gorge');
  k.body.setTranslation({ x: 0, y: -30 }, true); // however he got there, he is put back
  for (let i = 0; i < 4 / DT; i++) m.step();
  assert.equal(k.gone, false);
  assert.ok(k.x < -13 && k.y > -1 && k.hp === 100, `at ${k.x}, ${k.y}`);
  m.finishBuild();
  k.body.setTranslation({ x: 0, y: -30 }, true);
  for (let i = 0; i < 3 / DT && m.phase !== 'over'; i++) m.step();
  assert.equal(k.dead, true);
});

test('your last shot gets to finish burning before the siege counts as lost', () => {
  const m = new Match(campaignConfig({ ...LEVELS[0], ammo: { stone: 1 } }));
  delete m.sides[-1].ammo.cow;
  delete m.sides[-1].ammo.bees; // leave exactly one shot
  const k = m.world.kings[FOE][0];
  m.fire(10, 2);
  const beam = m.world.addPiece('wood', k.x + 1.2, k.y, 0.42, 6);
  beam.tough = 1e9;
  for (let i = 0; i < 40 / DT && m.phase !== 'over'; i++) {
    m.world.ignite(beam);
    m.step();
  }
  assert.equal(m.phase, 'over');
  assert.ok(m.world.time > 2 + 12, `gave up after ${m.world.time.toFixed(1)}s`);
});
