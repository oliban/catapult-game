import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const [w, h, touch] of [[1280, 720, false], [844, 390, true]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto('http://localhost:5188');
  await page.waitForFunction(() => window.__kf);
  await page.waitForTimeout(900); await page.screenshot({ path: `shots/s${w}a.png` });
  await page.evaluate(() => window.__kf.playLevel(7)); await page.waitForTimeout(2800); await page.screenshot({ path: `shots/s${w}b.png` });
  await page.evaluate(() => { window.__kf.duel.fortify = true; window.__kf.playDuel(false); }); await page.waitForTimeout(2800); await page.screenshot({ path: `shots/s${w}c.png` });
}
await browser.close();
