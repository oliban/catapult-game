import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics } from '../src/sim/world.js';
import { Match, FOE } from '../src/game/match.js';
import { fortifyFor } from '../src/game/build.js';
import { seeded } from '../src/game/conquest.js';
import { CASTLE_NAMES } from '../src/sim/castles.js';
import { DT } from '../src/sim/defs.js';

await initPhysics();

test("the computer's fortifications stand and hurt nobody, on every duel castle", () => {
  for (const castle of Object.keys(CASTLE_NAMES)) {
    const m = new Match({ gap: 27, sides: { '-1': { castle: 'keep', ammo: { stone: 9 } }, 1: { castle, ammo: { stone: 9 } } } });
    m.startBuild();
    const n = fortifyFor(m.world, FOE, 14, seeded(3));
    m.finishBuild();
    const start = m.world.objects.map((o) => [o, o.x, o.y]);
    for (let i = 0; i < 3 / DT; i++) m.step();
    assert.ok(start.every(([o, x, y]) => !o.gone && Math.hypot(o.x - x, o.y - y) < 0.35), `${castle} moved`);
    assert.ok(m.world.kings[FOE].every((k) => k.hp === 100), `${castle} hurt`);
    if (castle === 'keep') assert.ok(n >= 3, `only ${n} pieces`);
    m.dispose();
  }
});
