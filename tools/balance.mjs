// A bot with shaky aim plays every level many times: how often does it win, and in how many shots?
import { initPhysics } from '../src/sim/world.js';
import { Match, campaignConfig } from '../src/game/match.js';
import { LEVELS } from '../src/game/levels.js';
import { releasePoint } from '../src/game/treb.js';
import { Gunner } from '../src/sim/ai.js';
import { DT } from '../src/sim/defs.js';
await initPhysics();
const runs = +(process.argv[2] || 20), skill = +(process.argv[3] || 0.45), rank = process.argv[4] || 'knight', from = +(process.argv[5] || 1);
for (const [i, lv] of LEVELS.entries()) {
  if (i < from - 1) continue;
  let wins = 0; const shots = []; let stars = [0, 0, 0, 0];
  for (let r = 0; r < runs; r++) {
    const m = new Match({ ...campaignConfig(lv, rank), seed: 100 + r * 37, release: releasePoint() });
    m.sides[-1].gunner = new Gunner(-1, skill, () => m.world.rand());
    for (let s = 0; s < 400 / DT && m.phase !== 'over'; s++) { m.step(); m.world.events.length = 0; }
    if (m.winner === -1) { wins++; shots.push(m.sides[-1].shots); }
    stars[m.stars()]++;
    m.dispose();
  }
  shots.sort((a, b) => a - b);
  console.log(`${i + 1} ${lv.name.padEnd(20)} win ${Math.round((100 * wins) / runs)}%  shots median ${shots[shots.length >> 1] ?? '-'} [${shots[0] ?? '-'}..${shots.at(-1) ?? '-'}]  stars 0/1/2/3 ${stars.join('/')}`);
}
