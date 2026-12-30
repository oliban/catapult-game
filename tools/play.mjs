// Dev helper: plays a level with real mouse input and saves screenshots to /tmp/play-*.png
// usage: node tools/play.mjs [level] [dropHeight] [base url path]
import { chromium } from 'playwright-core';
import { readdirSync } from 'node:fs';
import { homedir } from 'node:os';
const cache = homedir() + '/Library/Caches/ms-playwright';
const dir = readdirSync(cache).filter((d) => d.startsWith('chromium_headless_shell-')).sort().pop();
const [level = '1', height = '9', base = '/'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: `${cache}/${dir}/chrome-headless-shell-mac-arm64/chrome-headless-shell` });
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));
await page.goto(`http://localhost:${process.env.PORT || 5391}${base}?level=${level}`);
await page.waitForTimeout(4500);
const at = (x, y) => page.evaluate(([x, y]) => window.__game.toScreen(x, y), [x, y]);
const info = () => page.evaluate(() => { const g = window.__game, s = g.sim, sp = s.leverSpots(-1); const b = s.objects.filter((o) => o.kind === 'boulder' && o.x < 0)[0]; return { phase: g.phase, b: [b.x, b.y], strike: sp.strike, hp: [s.kings[-1].hp, s.kings[1].hp], stats: g.stats, n: s.objects.length }; });
let i = await info(); console.log(JSON.stringify(i));
let p = await at(i.b[0], i.b[1]);
await page.mouse.move(p.x, p.y); await page.mouse.down();
p = await at(i.b[0], +height); await page.mouse.move(p.x, p.y, { steps: 10 }); await page.waitForTimeout(900);
p = await at(i.strike.x, +height); await page.mouse.move(p.x, p.y, { steps: 10 }); await page.waitForTimeout(1600);
await page.screenshot({ path: '/tmp/play-1-aim.png' });
await page.mouse.up();
await page.waitForTimeout(1500); await page.screenshot({ path: '/tmp/play-2-flight.png' });
await page.waitForTimeout(1200); await page.screenshot({ path: '/tmp/play-3-impact.png' });
await page.waitForTimeout(25000); await page.screenshot({ path: '/tmp/play-4-later.png' });
console.log(JSON.stringify(await info()));
await browser.close();
