import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics } from '../src/sim/world.js';
import { Match, campaignConfig } from '../src/game/match.js';
import { LEVELS, PER_ACT, ACT_NAMES } from '../src/game/levels.js';
import { DT } from '../src/sim/defs.js';

await initPhysics();

test('the campaign is three full acts with no repeated ids or names', () => {
  assert.equal(LEVELS.length, PER_ACT * ACT_NAMES.length);
  assert.equal(new Set(LEVELS.map((l) => l.id)).size, LEVELS.length);
  assert.equal(new Set(LEVELS.map((l) => l.name)).size, LEVELS.length);
});

// a castle that falls down or hurts its king unaided would be a free win
test('every siege stands quietly until it is shot at', () => {
  const bad = [];
  for (const [i, lv] of LEVELS.entries()) {
    const m = new Match(campaignConfig(lv));
    const before = m.world.objects.map((o) => [o, o.x, o.y]);
    for (let s = 0; s < 6 / DT; s++) { m.step(); m.world.events.length = 0; }
    const moved = before.filter(([o, x, y]) => o.gone || Math.hypot(o.x - x, o.y - y) > 0.25);
    const hurt = Object.values(m.world.kings).flat().filter((k) => k.hp < 100);
    if (moved.length || hurt.length) bad.push(`${i + 1} ${lv.name}: ${moved.map(([o]) => o.mat || o.type).join(',')} moved, ${hurt.length} king(s) hurt`);
    m.dispose();
  }
  assert.deepEqual(bad, []);
});

// pieces built inside one another fly apart or jitter, so measure the settled result against the plan too
test('settling does not throw any castle apart', () => {
  const bad = [];
  for (const [i, lv] of LEVELS.entries()) {
    const m = new Match(campaignConfig(lv));
    const pieces = m.world.objects.filter((o) => o.type === 'piece');
    const over = [];
    for (let a = 0; a < pieces.length; a++) for (let b = a + 1; b < pieces.length; b++) {
      const p = pieces[a], q = pieces[b];
      const x = (p.w + q.w) / 2 - Math.abs(p.x - q.x), y = (p.h + q.h) / 2 - Math.abs(p.y - q.y);
      if (x > 0.12 && y > 0.12 && Math.abs(p.angle) < 0.05 && Math.abs(q.angle) < 0.05) over.push(`${p.mat}/${q.mat}@${p.x.toFixed(1)},${p.y.toFixed(1)}`);
    }
    if (over.length) bad.push(`${i + 1} ${lv.name}: ${over.join(' ')}`);
    m.dispose();
  }
  assert.deepEqual(bad, []);
});
