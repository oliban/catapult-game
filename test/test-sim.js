// Headless check: does the town stand still, and does the ready-made lever throw?
import { initPhysics, Sim } from '../src/sim.js';
await initPhysics();

function settle(sim, secs) { for (let i = 0; i < secs * 120; i++) sim.step(); }

{
  const sim = new Sim({ gap: 30 });
  const start = sim.objects.map((o) => [o.x, o.y]);
  settle(sim, 4);
  let moved = 0, worst = 0;
  sim.objects.forEach((o, i) => { const d = Math.hypot(o.x - start[i][0], o.y - start[i][1]); if (d > 0.3) moved++; worst = Math.max(worst, d); });
  for (const o of sim.objects.filter((o) => o.x < 0 && o.x > -23)) console.log('  ', o.kind, o.x.toFixed(2), o.y.toFixed(2), (o.angle * 57.3).toFixed(0) + 'deg');
  console.log(`settle: ${sim.objects.length} objects, ${moved} moved >0.3m, worst ${worst.toFixed(2)}m, kings hp ${sim.kings[-1].hp} / ${sim.kings[1].hp}`);
}

for (const [what, speed] of [['rock', 12], ['rock', 20], ['rock', 30], ['stub', 20], ['block', 15], ['boulder', 12]]) {
  const sim = new Sim({ gap: 16, empty: true });
  const king = sim.spawn('king', -20, 0.75, 0, -1);
  settle(sim, 1);
  const shot = sim.spawn(what, -24, 1.0);
  shot.body.setLinvel({ x: speed, y: 1 }, true);
  settle(sim, 3);
  console.log(`direct hit by ${what} at ${speed} m/s: king hp ${king.hp.toFixed(0)}`);
}
{
  const sim = new Sim({ gap: 16, empty: true });
  const king = sim.spawn('king', -20, 0.75, 0.5, -1); settle(sim, 3);
  console.log(`king simply toppling over: hp ${king.hp.toFixed(0)}`);
}
for (const DROP of [6, 9, 12, 15]) { // carry a boulder by hand the way the mouse does, then let go above the short end of the lever
  const sim = new Sim({ gap: 16 });
  settle(sim, 3);
  const g = 8, rock = sim.objects.filter((o) => o.kind === 'rock' && o.x < 0).sort((a, b) => Math.abs(a.x + g + 7.7) - Math.abs(b.x + g + 7.7))[0];
  const b = sim.grab(-g - 11.2, 0.55);
  let maxCarry = 0;
  const go = (x, y, secs) => { for (let i = 0; i < secs * 120; i++) { sim.moveDrag(-1, x, y); sim.step(); const v = b.body.linvel(); maxCarry = Math.max(maxCarry, Math.hypot(v.x, v.y)); } };
  sim.release(-1); sim.grab(-g - 11.2, 0.55); go(-g - 11.2, DROP, 2); go(-g - 3.9, DROP, 2);
  console.log(`carried ${b.kind} to x=${b.x.toFixed(2)} y=${b.y.toFixed(2)} (wanted ${-g - 3.9}, ${DROP}), top carry speed ${maxCarry.toFixed(1)} m/s`);
  sim.release(-1);
  let peak = 0;
  for (let i = 0; i < 120 * 10 && !rock.gone; i++) { sim.step(); peak = Math.max(peak, rock.y); }
  console.log(`hand-dropped shot: peak ${peak.toFixed(1)}m, rock ${rock.gone ? 'fell in gorge at x=' + rock.x.toFixed(1) : 'came to rest at x=' + rock.x.toFixed(1)} (enemy town x 8..34, king at 30.3), red king hp ${sim.kings[1].hp.toFixed(0)}`);
}

console.log('--- preset machines, 16 m gorge, enemy town x 8..34, king at 30.3 ---');
for (const name of ['classic', 'longarm', 'scatter', 'heavy', 'highpivot', 'barrel', 'tower']) {
  for (const drop of name === 'tower' ? [0.8] : [8, 12, 16]) {
    const sim = new Sim({ gap: 16 });
    sim.clearTown(-1);
    const m = sim.buildMachine(name, -1, 8);
    settle(sim, 3);
    const still = m.payload.every((o) => !o.gone && Math.abs(o.x - m.payload[0].x) < 3 && o.y > 0.3);
    if (m.trigger) m.trigger.body.applyImpulse({ x: -m.trigger.body.mass() * drop, y: 0 }, true); else sim.spawn('boulder', m.strike, drop);
    const peaks = m.payload.map(() => 0); let launchBreak = '';
    for (let i = 0; i < 120 * 12; i++) { sim.step(); m.payload.forEach((o, j) => { if (!o.gone) peaks[j] = Math.max(peaks[j], o.y); else if (o.x < -8 && o.y > -5 && !launchBreak) launchBreak = ' AMMO BROKE AT LAUNCH'; }); }
    const res = m.payload.map((o, j) => `${o.gone ? 'gorge/broke' : 'x=' + o.x.toFixed(0)} (peak ${peaks[j].toFixed(0)}m)`).join(', ');
    const breaks = sim.events.filter((e) => e.type === 'break').map((e) => e.kind).join(',');
    console.log(`${name.padEnd(9)} ${m.trigger ? 'nudged ' : 'drop ' + String(drop).padStart(2) + 'm'}: ammo seated ${still ? 'yes' : 'NO '} -> ${res}; broke [${breaks}]; red king hp ${sim.kings[1].hp.toFixed(0)}${launchBreak}`);
  }
}

console.log('--- what a hit does to a wall of 3 stone blocks with a plank on top ---');
for (const [what, speed, shots] of [['rock', 20, 1], ['rock', 28, 1], ['rock', 28, 2], ['rock', 28, 3], ['halfblock', 22, 1], ['boulder', 14, 1]]) {
  const sim = new Sim({ gap: 16, empty: true });
  const wall = [0, 1, 2].map((i) => sim.spawn('block', -20, 0.35 + i * 0.7));
  const roof = sim.spawn('plank', -20, 2.2);
  settle(sim, 1);
  for (let n = 0; n < shots; n++) { const p = sim.spawn(what, -26, 1.2); p.body.setLinvel({ x: speed, y: 2 }, true); settle(sim, 2); }
  const left = sim.objects.filter((o) => o.kind === 'block').length;
  const moved = wall.filter((o) => !o.gone).map((o) => Math.hypot(o.x + 20, 0).toFixed(1)).join('/');
  console.log(`${shots} x ${what} at ${speed} m/s: ${left} of 3 blocks intact (shifted ${moved || '-'} m, damage ${wall.map((o) => o.gone ? 'broke' : Math.round((100 * o.dmg) / o.k.tough) + '%').join(' ')}), roof ${roof.gone ? 'broke' : 'ok at y=' + roof.y.toFixed(1)}`);
}

console.log('--- king braced: hits from above and against a wall ---');
for (const [what, speed] of [['rock', 12], ['rock', 20], ['rock', 28], ['halfblock', 15], ['boulder', 10]]) {
  const sim = new Sim({ gap: 16, empty: true });
  const king = sim.spawn('king', -20, 0.75, 0, -1);
  for (let i = 0; i < 3; i++) sim.spawn('block', -19.05, 0.35 + i * 0.7); // wall right behind him
  settle(sim, 1);
  const top = sim.spawn(what, -20, 4); top.body.setLinvel({ x: 0, y: -speed }, true); settle(sim, 2);
  const fromAbove = king.hp; king.hp = 100; king.dead = false;
  const side = sim.spawn(what, -24, 1.0); side.body.setLinvel({ x: speed, y: 1 }, true); settle(sim, 2);
  console.log(`${what} at ${speed} m/s: from above -> hp ${fromAbove.toFixed(0)}, from the side into a walled king -> hp ${king.hp.toFixed(0)}`);
}
{
  const sim = new Sim({ gap: 16, empty: true });
  const king = sim.spawn('king', -20, 0.75, 0, -1); settle(sim, 1);
  sim.spawn('block', -20, 3.5); settle(sim, 2);
  console.log(`stone block falling 2 m onto the king: hp ${king.hp.toFixed(0)}`);
}

console.log('--- heavy shot (half stone block) into a pile of 5 rocks ---');
for (const speed of [12, 18, 25]) {
  const sim = new Sim({ gap: 16, empty: true });
  for (let i = 0; i < 5; i++) sim.spawn('rock', -20 + (i % 3) * 0.5, 0.25 + Math.floor(i / 3) * 0.45);
  settle(sim, 1);
  const p = sim.spawn('halfblock', -27, 0.8); p.body.setLinvel({ x: speed, y: 3 }, true); settle(sim, 3);
  console.log(`at ${speed} m/s: ${sim.objects.filter((o) => o.kind === 'rock').length} of 5 rocks left, ${sim.objects.filter((o) => o.kind === 'pebble').length} pebbles, shot ${p.gone ? 'broke' : 'survived'}`);
}

console.log('--- 4 heavy shots (half stone blocks, 22 m/s) at a walled, roofed king, one every 3 s ---');
{
  const sim = new Sim({ gap: 16, empty: true });
  const king = sim.spawn('king', -20, 0.75, 0, -1);
  for (const x of [-21.1, -18.9]) for (let i = 0; i < 3; i++) sim.spawn('block', x, 0.35 + i * 0.7);
  sim.spawn('plank', -20, 2.2);
  settle(sim, 1);
  for (let n = 1; n <= 4; n++) {
    const p = sim.spawn('halfblock', -30, 2.1); p.body.setLinvel({ x: 22, y: 0 }, true); settle(sim, 3);
    const c = (k) => sim.objects.filter((o) => o.kind === k && o.x < -15 && o.x > -25).length;
    console.log(`after shot ${n}: king hp ${king.hp.toFixed(0)}, near him: ${c('block')} blocks, ${c('halfblock')} half blocks, ${c('rock')} rocks, ${c('pebble')} pebbles, ${c('plank') + c('stub')} wood`);
  }
}

console.log('--- look-ahead matches the real shot; forts stand; kegs explode ---');
{
  const sim = new Sim({ gap: 16 });
  settle(sim, 3);
  const b = sim.objects.find((o) => o.kind === 'boulder' && o.x < 0), spots = sim.leverSpots(-1);
  console.log(`loaded on arm: ${sim.loaded(-1).map((o) => o.kind).join(',')}`);
  const gh = sim.ghost(-1, { x: spots.strike.x, y: 10 }, b);
  const t0 = performance.now(); gh.step(9999);
  const r = gh.result, rock = r && r.obj;
  console.log(`ghost: ${(performance.now() - t0).toFixed(0)} ms, predicts ${r ? r.obj.kind + ' lands at x=' + r.x.toFixed(1) + ' y=' + r.y.toFixed(1) + ' after ' + r.path.length + ' samples' : 'nothing'}`);
  b.body.setTranslation({ x: spots.strike.x, y: 10 }, true); b.body.setLinvel({ x: 0, y: 0 }, true);
  let px = 0; for (let i = 0; i < 660 && rock && !rock.gone; i++) { sim.step(); if (rock.flying) px = rock.x; }
  console.log(`real: flew to x=${px.toFixed(1)}`);
}
for (const fort of ['hut', 'keep', 'tower', 'bunker']) {
  const sim = new Sim({ gap: 20, forts: { 1: fort, '-1': fort }, kegs: 2 });
  const start = sim.objects.map((o) => [o.x, o.y]);
  settle(sim, 5);
  let worst = 0; sim.objects.forEach((o, i) => { worst = Math.max(worst, Math.hypot(o.x - start[i][0], o.y - start[i][1])); });
  console.log(`${fort}: ${sim.objects.length} objects, worst drift ${worst.toFixed(2)} m, kings ${sim.kings[-1].hp}/${sim.kings[1].hp}, events ${sim.events.filter((e) => e.type !== 'impact').map((e) => e.type).join(',') || 'none'}`);
}
{
  const sim = new Sim({ gap: 16 }); settle(sim, 2);
  const keg = sim.spawn('keg', 29, 6); keg.body.setLinvel({ x: 6, y: -14 }, true); settle(sim, 3);
  console.log(`keg on the hut roof: king hp ${sim.kings[1].hp.toFixed(0)}, booms ${sim.events.filter((e) => e.type === 'boom').length}, blocks left ${sim.objects.filter((o) => o.kind === 'block' && o.x > 0).length}/9`);
  sim.rebuildLever(-1); settle(sim, 3);
  const sp = sim.leverSpots(-1); console.log(`rebuilt lever: arm at ${sp.arm.x.toFixed(1)},${sp.arm.y.toFixed(2)} angle ${(sp.arm.angle * 57.3).toFixed(0)}deg, king hp ${sim.kings[-1].hp}`);
}
