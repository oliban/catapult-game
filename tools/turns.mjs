// How long does the player wait between firing and being able to fire again?
import { initPhysics } from '../src/sim/world.js';
import { Match, campaignConfig } from '../src/game/match.js';
import { LEVELS } from '../src/game/levels.js';
import { DT } from '../src/sim/defs.js';
await initPhysics();
const waits = [];
for (const lv of LEVELS) for (const [vx, vy] of [[14, 14], [20, 20], [26, 22], [34, 20], [18, 30]]) {
  const m = new Match({ ...campaignConfig({ ...lv, enemy: undefined }) });
  m.fire(vx, vy);
  let t = 0;
  while (m.phase === 'flight') { m.step(); m.world.events.length = 0; t += DT; }
  waits.push(t);
  m.dispose();
}
waits.sort((a, b) => a - b);
console.log(`seconds from launch to next turn: median ${waits[waits.length >> 1].toFixed(1)}, 90th ${waits[(waits.length * 0.9) | 0].toFixed(1)}, max ${waits.at(-1).toFixed(1)}`);
