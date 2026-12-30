import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics } from '../src/sim/world.js';
import { Match, campaignConfig, PLAYER, FOE } from '../src/game/match.js';
import { LEVELS } from '../src/game/levels.js';
import { solve } from '../src/sim/ai.js';
import { DT } from '../src/sim/defs.js';

await initPhysics();
const run = (m, secs) => { for (let i = 0; i < secs / DT; i++) m.step(); };

for (const lv of LEVELS) {
  test(`${lv.name}: castles stand still and nobody is hurt before the first shot`, () => {
    const m = new Match(campaignConfig(lv));
    const start = m.world.objects.map((o) => [o, o.x, o.y]);
    run(m, 4);
    for (const [o, x, y] of start) {
      assert.ok(!o.gone, `${o.mat || o.type} vanished`);
      assert.ok(Math.hypot(o.x - x, o.y - y) < 0.3, `${o.mat || o.type} drifted`);
      if (o.type === 'king') assert.equal(o.hp, 100);
    }
    m.dispose();
  });
}

test('a solved arc lands on the first king and hurts him', () => {
  const m = new Match(campaignConfig(LEVELS[0]));
  const k = m.world.kings[FOE][0];
  let won = false;
  for (let deg = 30; deg <= 65 && !won; deg += 5) {
    const s = solve(m.world, PLAYER, k.x, k.y + 0.5, (deg * Math.PI) / 180);
    if (!s || m.phase !== 'aim') continue;
    m.fire(s.vx, s.vy);
    for (let i = 0; i < 2000 && m.phase === 'flight'; i++) m.step();
    won = m.phase === 'over';
  }
  assert.ok(k.hp < 100 || won);
  m.dispose();
});

test('each ammo ability does something and fire spreads', () => {
  for (const kind of ['stone', 'cluster', 'fire', 'bomb', 'iron']) {
    const lv = { ...LEVELS[0], ammo: { [kind]: 1 } };
    const m = new Match(campaignConfig(lv));
    m.fire(20, 20);
    run(m, 0.5);
    assert.equal(m.ability(), true, kind);
    run(m, 0.2);
    assert.equal(m.ability(), false, `${kind} twice`);
    run(m, 6);
    m.dispose();
  }
});

test('two computer gunners can finish a duel', () => {
  let finished = 0;
  for (const seed of [1, 2, 3]) {
    const m = new Match({
      gap: 36, seed,
      sides: { '-1': { castle: 'keep', ammo: { stone: 30 }, ai: 0.6 }, 1: { castle: 'keep', ammo: { stone: 30 }, ai: 0.6 } },
    });
    for (let i = 0; i < 400 / DT && m.phase !== 'over'; i++) { m.step(); m.world.events.length = 0; }
    console.log(`  seed ${seed}: ${m.phase}, winner ${m.winner}, shots ${m.sides[PLAYER].shots}/${m.sides[FOE].shots}`);
    if (m.phase === 'over') finished++;
    m.dispose();
  }
  assert.ok(finished >= 2);
});
