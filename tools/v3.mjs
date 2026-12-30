import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 850 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack));
await page.goto('http://localhost:5188');
await page.waitForFunction(() => window.__kf);
await page.evaluate(() => localStorage.clear());
const wait = (ms) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: `shots/v${n}.png` });
await wait(800); await shot(1);
await page.evaluate(() => window.__kf.playLevel(0)); await wait(3100); await shot(2);
await page.evaluate(() => window.__kf.playLevel(7)); await wait(1500); await shot(3);
for (const [i, s] of [[4, 11], [5, 23]]) { await page.evaluate((s) => window.__kf.startConquest(s), s); await wait(1500); await shot(i); }
// win a conquest castle and look at the spoils screen
await page.evaluate(() => { const m = window.__kf.match; m.fire(20, 20); for (const k of m.world.kings[1]) m.world._hurt(k, 200); });
await wait(9000); await shot(6);
console.log(errors.join('\n') || 'no errors');
await browser.close();
