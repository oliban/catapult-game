// Random shots and random ability timing across every mode, looking for crashes, stuck turns and runaway physics.
import { initPhysics } from '../src/sim/world.js';
import { Match, campaignConfig } from '../src/game/match.js';
import { LEVELS } from '../src/game/levels.js';
import { conquestConfig, seeded } from '../src/game/conquest.js';
import { DT } from '../src/sim/defs.js';
await initPhysics();
const games = +(process.argv[2] || 120);
const rand = seeded(+(process.argv[3] || 1));
let shots = 0, longest = 0, problems = 0, maxObjects = 0;
for (let g = 0; g < games; g++) {
  const ammo = { stone: 4, cluster: 3, fire: 3, bomb: 3, iron: 3 };
  const lv = LEVELS[g % LEVELS.length];
  const cfg = g % 2 ? conquestConfig(g % 12, { ...ammo }, g) : campaignConfig({ ...lv, ammo });
  let m;
  try {
    m = new Match(cfg);
    while (m.phase !== 'over') {
      if (m.phase === 'aim' && !m.shooter.gunner) {
        const kinds = Object.keys(m.shooter.ammo).filter((k) => m.shooter.ammo[k] > 0);
        const a = rand() * 1.6 - 0.1, v = 12 + rand() * 28;
        m.fire(Math.cos(a) * v, Math.sin(a) * v, kinds[(rand() * kinds.length) | 0]);
        shots++;
      }
      let t = 0; const at = rand() * 3, turn = m.turn, phase = m.phase;
      while (m.phase === phase && m.turn === turn && m.phase !== 'over') {
        m.step(); t += DT;
        if (at && Math.abs(t - at) < DT / 2) m.ability();
        if (t > 20) throw new Error(`stuck in ${m.phase}`);
        m.world.events.length = 0;
      }
      if (phase === 'flight') longest = Math.max(longest, t);
      maxObjects = Math.max(maxObjects, m.world.objects.length);
      for (const o of m.world.objects) if (!Number.isFinite(o.x + o.y) || Math.abs(o.y) > 400) throw new Error('runaway object');
    }
    m.dispose();
  } catch (e) {
    problems++;
    console.log(`game ${g} (${cfg.campaign?.name || 'conquest'}):`, e.stack.split('\n').slice(0, 4).join(' | '));
    if (problems > 4) break;
  }
}
console.log({ games, shots, longestTurn: +longest.toFixed(1), maxObjects, problems });
