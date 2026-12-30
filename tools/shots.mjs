// Drives the game in a real browser and saves screenshots: node tools/shots.mjs [url] [outdir]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] || 'http://localhost:5188';
const out = process.argv[3] || 'shots';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 850 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.stack || e.message));
await page.goto(url);
await page.waitForFunction(() => window.__kf, null, { timeout: 30000 });
const shot = async (name) => { await page.screenshot({ path: `${out}/${name}.png` }); };
const wait = (ms) => page.waitForTimeout(ms);

await wait(2500); await shot('01-menu');
await page.getByText('Campaign').click(); await wait(600); await shot('02-levels');
await page.getByText('First Light').click(); await wait(1200);
// drag to aim
await page.mouse.move(500, 500); await page.mouse.down(); await page.mouse.move(330, 640, { steps: 8 }); await wait(300); await shot('03-aim');
await page.mouse.up(); await wait(900); await shot('04-flight'); await wait(900); await shot('05-impact'); await wait(3000); await shot('06-after');
for (let i = 0; i < 8; i++) {
  await page.evaluate((i) => window.__kf.playLevel(i), i); await wait(1400); await shot(`1${i}-level${i + 1}`);
}
const fps = await page.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { if (++n < 60) requestAnimationFrame(f); else res((60000 / (performance.now() - t0)).toFixed(1)); }; requestAnimationFrame(f); }));
console.log('fps', fps);
console.log(errors.length ? errors.slice(0, 10).join('\n') : 'no console errors');
await browser.close();
