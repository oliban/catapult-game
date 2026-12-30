// Dev helper: fire one aimed shot and save a burst of frames around the impact to /tmp/burst-N.png
// usage: node tools/burst.mjs [level] [ammo key 1-4] [slam 0/1]
import { chromium } from 'playwright-core';
import { readdirSync } from 'node:fs';
import { homedir } from 'node:os';
const cache = homedir() + '/Library/Caches/ms-playwright';
const dir = readdirSync(cache).filter((d) => d.startsWith('chromium_headless_shell-')).sort().pop();
const [level = '2', key = '1', slam = '0'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: `${cache}/${dir}/chrome-headless-shell-mac-arm64/chrome-headless-shell` });
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));
await page.goto(`http://localhost:${process.env.PORT || 5391}/?level=${level}`);
await page.waitForTimeout(4500);
await page.keyboard.press(key); await page.waitForTimeout(1200);
const at = (x, y) => page.evaluate(([x, y]) => window.__game.toScreen(x, y), [x, y]);
const b = await page.evaluate(() => { const s = window.__game.sim; const sp = s.leverSpots(-1); const b = s.objects.filter(o => o.kind === 'boulder' && o.x < 0).sort((a, c) => Math.abs(a.x - sp.strike.x) - Math.abs(c.x - sp.strike.x))[0]; return { bx: b.x, by: b.y, sx: sp.strike.x, kx: s.kings[1].x }; });
const p0 = await at(b.bx, b.by);
await page.mouse.move(p0.x, p0.y); await page.mouse.down();
// raise the boulder until the predicted landing reaches the king
let best = 8;
for (let h = 6; h <= 16; h += 0.5) {
  const p = await at(b.sx, h); await page.mouse.move(p.x, p.y, { steps: 4 }); await page.waitForTimeout(450);
  const ax = await page.evaluate(() => { const a = window.__game.aim; return a ? a.x : null; });
  if (ax !== null && ax >= b.kx - (slam === '1' ? -1.5 : 0.6)) { best = h; break; }
}
console.log('drop height', best);
await page.waitForTimeout(500); await page.mouse.up();
if (slam === '1') { for (let i = 0; i < 60; i++) { const over = await page.evaluate((kx) => window.__game.sim.objects.some(o => o.shot && o.x > kx - 1.2), b.kx); if (over) break; await page.waitForTimeout(50); } await page.keyboard.press(' '); }
else { for (let i = 0; i < (process.env.DBG ? 18 : 9); i++) { await page.waitForTimeout(320); if (process.env.DBG) console.log(JSON.stringify(await page.evaluate(() => ({ st: window.__game.stats.shots, dd: window.__game.dbg.dt.toFixed(1), d: window.__game.dbg.shot, fl: window.__game.sim.objects.filter(o => o.flying || o.shot).map(o => [o.kind, o.from, +o.x.toFixed(1), o.byAmmo, !!o.shot]), ld: window.__game.sim.loaded(-1).map(o => o.kind + ":" + o.byAmmo), hold: !!window.__game.sim.hands[-1] })))); } }
for (let i = 0; i < 8; i++) { await page.screenshot({ path: `/tmp/burst-${i}.png` }); await page.waitForTimeout(220); }
console.log(JSON.stringify(await page.evaluate(() => { const s = window.__game.sim; return { hp: [s.kings[-1].hp | 0, s.kings[1].hp | 0], blocks: s.objects.filter(o => o.kind === 'block' && o.x > 0).length }; })));
await browser.close();
