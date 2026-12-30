// Screenshots chosen levels: node tools/levels.mjs 3 5 ...
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 850 } });
page.on('pageerror', (e) => console.log(e.stack));
await page.goto('http://localhost:5188');
await page.waitForFunction(() => window.__kf);
for (const i of process.argv.slice(2)) {
  await page.evaluate((i) => window.__kf.playLevel(i), +i);
  await page.waitForTimeout(2700);
  await page.screenshot({ path: `shots/lv${i.padStart(2, '0')}.png` });
}
await page.evaluate(() => window.__kf.levelSelect());
await page.waitForTimeout(500);
await page.screenshot({ path: 'shots/lvsel.png' });
await browser.close();
