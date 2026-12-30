// Plays the other build as a visitor: screenshots and visible text only.
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 850 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:5391');
await page.waitForTimeout(2500);
await page.screenshot({ path: 'shots/r1.png' });
console.log(await page.evaluate(() => document.body.innerText.slice(0, 1500)));
const snap = async (n) => { await page.screenshot({ path: `shots/${n}.png` }); console.log('--', n, (await page.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ').slice(0, 700)); };
await page.getByRole('button', { name: 'How to play' }).click(); await page.waitForTimeout(600); await snap('r2');
await page.reload(); await page.waitForTimeout(1500);
await page.getByRole('button', { name: 'Campaign' }).click(); await page.waitForTimeout(800); await snap('r3');
const b = page.locator('button:visible').first(); await b.click(); await page.waitForTimeout(2500); await snap('r4');
console.log(errors.slice(0, 5).join('\n') || 'no errors');
await browser.close();
