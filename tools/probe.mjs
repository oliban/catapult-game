// Logs what a solved shot actually does: node tools/probe.mjs level kind degrees
import { initPhysics } from '../src/sim/world.js';
import { Match, campaignConfig } from '../src/game/match.js';
import { LEVELS } from '../src/game/levels.js';
import { solve } from '../src/sim/ai.js';
await initPhysics();
const [level = 2, kind = 'stone', deg = 40] = process.argv.slice(2);
const m = new Match(campaignConfig({ ...LEVELS[level], ammo: { [kind]: 3 } }));
const w = m.world, k = w.kings[1][0];
const s = solve(w, -1, k.x, k.y, (deg * Math.PI) / 180);
const t0 = w.time;
m.fire(s.vx, s.vy, kind);
for (let i = 0; i < 2000 && m.phase === 'flight'; i++) {
  const shot = m.shot;
  m.step();
  for (const e of w.events) if (['impact', 'break', 'explosion', 'hurt', 'firsthit', 'kingdown'].includes(e.type)) {
    console.log((w.time - t0).toFixed(3), e.type, e.mat || '', (e.power || 0).toFixed(1), 'at', e.x.toFixed(1), e.y.toFixed(1), shot.gone ? '' : `shot v=${Math.hypot(shot.pvx, shot.pvy).toFixed(1)}`);
  }
  w.events.length = 0;
}
console.log('king', k.hp.toFixed(0), 'pieces', w.objects.filter((o) => o.type === 'piece' && o.x > 0).map((o) => `${o.mat[0]}${Math.round((100 * o.dmg) / o.tough)}`).join(' '));
