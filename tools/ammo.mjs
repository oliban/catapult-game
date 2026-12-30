import { chromium } from 'playwright-core';
import { readdirSync } from 'node:fs';
import { homedir } from 'node:os';
const cache = homedir() + '/Library/Caches/ms-playwright';
const dir = readdirSync(cache).filter((d) => d.startsWith('chromium_headless_shell-')).sort().pop();
const browser = await chromium.launch({ executablePath: `${cache}/${dir}/chrome-headless-shell-mac-arm64/chrome-headless-shell` });
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));
await page.goto(`http://localhost:5391/?level=${process.argv[2] || 2}`);
await page.waitForTimeout(4500);
const at = (x, y) => page.evaluate(([x, y]) => window.__game.toScreen(x, y), [x, y]);
const st = () => page.evaluate(() => { const g = window.__game, s = g.sim; return { loaded: s.loaded(-1).map(o => o.kind), hp: [s.kings[-1].hp | 0, s.kings[1].hp | 0], blocks: s.objects.filter(o => o.kind === 'block' && o.x > 0).length, phase: g.phase }; });
let i = 0; const H = +(process.argv[3] || 11.5);
for (const [key, h, trick] of [['1', H, 0], ['2', H, 0], ['4', H, 0], ['3', H, 0], ['1', H + 3, 1], ['4', H + 3, 1]]) {
  await page.keyboard.press(key);
  // wait until loaded and boulder free
  for (let t = 0; t < 40; t++) { const s = await st(); if (s.loaded.length) break; await page.waitForTimeout(400); }
  await page.waitForTimeout(1200);
  console.log('before shot', key, JSON.stringify(await st()));
  const b = await page.evaluate(() => { const s = window.__game.sim; const sp = s.leverSpots(-1); const b = s.objects.filter(o => o.kind === 'boulder' && o.x < 0 && Math.abs(o.x - sp.strike.x) > 0.8).sort((a, c) => Math.abs(a.x - sp.strike.x) - Math.abs(c.x - sp.strike.x))[0]; return { bx: b.x, by: b.y, sx: sp.strike.x }; });
  const p0 = await at(b.bx, b.by), p1 = await at(b.sx, h);
  await page.mouse.move(p0.x, p0.y); await page.mouse.down(); await page.mouse.move(p0.x, p1.y, { steps: 10 }); await page.mouse.move(p1.x, p1.y, { steps: 15 });
  await page.waitForTimeout(1500); await page.screenshot({ path: `/tmp/am-${++i}-aim.png` });
  await page.mouse.up();
  if (trick) { await page.waitForTimeout(1500); await page.keyboard.press(' '); await page.waitForTimeout(250); await page.screenshot({ path: `/tmp/am-${i}-trick.png` }); await page.waitForTimeout(700); }
  else await page.waitForTimeout(2600);
  await page.screenshot({ path: `/tmp/am-${i}-hit.png` });
  await page.waitForTimeout(3500);
  console.log('after', JSON.stringify(await st()));
  if ((await st()).phase !== 'play') break;
}
await browser.close();
