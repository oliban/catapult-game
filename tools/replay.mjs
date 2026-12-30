// Wins a siege with a real shot and photographs the replay and what follows.
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 850 } });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.stack));
await page.goto('http://localhost:5188');
await page.waitForFunction(() => window.__kf);
await page.evaluate(async () => {
  window.__kf.playLevel(2);
  const { solve } = await import('/src/sim/ai.js');
  const m = window.__kf.match, k = m.world.kings[1][0];
  const s = solve(m.world, -1, k.x, k.y, 0.75);
  m.fire(s.vx, s.vy);
});
await page.waitForFunction(() => window.__kf.view.playback, null, { timeout: 30000 });
for (const [i, ms] of [[1, 900], [2, 1800], [3, 1200]]) { await page.waitForTimeout(ms); await page.screenshot({ path: `shots/rp${i}.png` }); }
await page.waitForFunction(() => !window.__kf.view.playback, null, { timeout: 20000 });
await page.waitForTimeout(700); await page.screenshot({ path: 'shots/rp4.png' });
console.log(await page.evaluate(() => ({ screen: document.querySelector('#screen').innerText.slice(0, 40), hud: !document.querySelector('#hud').hidden })));
await browser.close();
