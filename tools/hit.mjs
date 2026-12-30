// Fires a solved shot at the enemy king and photographs the flight and the hit: node tools/hit.mjs level kind
import { chromium } from 'playwright';
const level = +(process.argv[2] || 2), kind = process.argv[3] || 'stone';
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 850 } });
page.on('pageerror', (e) => console.log(e.stack));
await page.goto('http://localhost:5188');
await page.waitForFunction(() => window.__kf);
await page.evaluate((i) => window.__kf.playLevel(i), level);
await page.waitForTimeout(800);
const info = await page.evaluate(async (kind) => {
  const { solve } = await import('/src/sim/ai.js');
  const m = window.__kf.match, k = m.world.kings[1][0];
  if (!(m.sides[-1].ammo[kind] > 0)) m.sides[-1].ammo[kind] = 1;
  for (const deg of [40, 46, 52, 58, 34, 64]) {
    const s = solve(m.world, -1, k.x, k.y, (deg * Math.PI) / 180);
    if (s) { m.fire(s.vx, s.vy, kind); return { t: s.t, deg }; }
  }
  return null;
}, kind);
console.log(info);
const at = async (ms, name) => { await page.waitForTimeout(ms); await page.screenshot({ path: `shots/${name}.png` }); };
const t = info.t * 1000;
await at(t * 0.55, 'h1');
await at(t * 0.45 + 80, 'h2');
await at(350, 'h3');
await at(900, 'h4');
await at(4000, 'h5');
console.log(await page.evaluate(() => ({ phase: window.__kf.match.phase, hp: window.__kf.match.world.kings[1].map((k) => k.hp | 0), score: window.__kf.match.score })));
await browser.close();
