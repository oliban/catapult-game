// Zooms in on the player's catapult at several pull strengths.
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 850 } });
page.on('pageerror', (e) => console.log(e.stack));
await page.goto('http://localhost:5188');
await page.waitForFunction(() => window.__kf);
await page.evaluate(() => window.__kf.playLevel(1));
await page.waitForTimeout(2600);
let i = 0;
for (const [power, swing] of [[0, 0], [0.5, 0], [1, 0], [0, 0.7], [0, 0.15]]) {
  await page.evaluate(([power, swing]) => {
    const { view, match } = window.__kf, p = match.world.launchPoint(-1);
    view.manual = 1e9; Object.assign(view.cam.t, { x: p.x, y: 3.2, z: 70 }); view.cam.snap();
    view.aim = power ? { side: -1, power, vx: 1, vy: 1 } : null;
    view.swing[-1] = swing; view.armed[-1] = swing ? 0 : 1;
    if (swing) match.sides[-1].ammo.stone = 5;
  }, [power, swing]);
  await page.waitForTimeout(30);
  await page.screenshot({ path: `shots/c${i++}.png`, clip: { x: 440, y: 180, width: 560, height: 420 } });
}
await browser.close();
