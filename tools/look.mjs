import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 850 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack));
await page.goto('http://localhost:5188');
await page.waitForFunction(() => window.__kf);
const wait = (ms) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: `shots/l${n}.png` });
for (const [n, lv] of [[1, 5], [2, 0]]) { await page.evaluate((i) => window.__kf.playLevel(i), lv); await wait(2800); await shot(n); }
// a big fiery hit on the Powder Works
await page.evaluate(async () => {
  window.__kf.playLevel(2);
  const { solve } = await import('/src/sim/ai.js');
  const m = window.__kf.match, k = m.world.kings[1][0];
  m.sides[-1].ammo.bomb = 1;
  const s = solve(m.world, -1, k.x - 2, k.y, 0.75);
  m.fire(s.vx, s.vy, 'bomb');
});
await page.waitForFunction(() => window.__kf.match.world.shots().length === 0, null, { timeout: 15000 });
await wait(120); await shot(3); await wait(500); await shot(4);
const fps = await page.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { if (++n < 60) requestAnimationFrame(f); else res((60000 / (performance.now() - t0)).toFixed(1)); }; requestAnimationFrame(f); }));
console.log('fps during collapse', fps);
await wait(5000); await shot(5);
console.log(errors.join('\n') || 'no errors');
await browser.close();
