import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics } from '../src/sim/world.js';
import { Match } from '../src/game/match.js';
import { conquestConfig } from '../src/game/conquest.js';
import { DT } from '../src/sim/defs.js';

await initPhysics();

test('random castles stand up, always hold a king, and never hurt him by themselves', () => {
  const bad = [];
  for (let seed = 1; seed <= 25; seed++) for (const round of [0, 2, 4, 7, 10]) {
    const m = new Match(conquestConfig(round, { stone: 3 }, seed));
    const start = m.world.objects.map((o) => [o, o.x, o.y]);
    for (let i = 0; i < 3 / DT; i++) m.step();
    const moved = start.filter(([o, x, y]) => o.gone || Math.hypot(o.x - x, o.y - y) > 0.35).length;
    const kings = m.world.kings[1] || [];
    if (moved || !kings.length || kings.some((k) => k.hp < 100)) bad.push({ seed, round, moved, kings: kings.length });
    m.dispose();
  }
  assert.deepEqual(bad, []);
});

test('shooting a balloon hands out its ammunition', () => {
  const m = new Match({ ...conquestConfig(0, { stone: 3 }, 5), balloons: [[-9, 8, 'iron']] });
  const p = m.world.launchPoint(-1);
  m.fire((-9 - p.x) * 6, (8 - p.y) * 6 + 2);
  for (let i = 0; i < 2 / DT; i++) m.step();
  assert.equal(m.sides[-1].ammo.iron, 1);
});
